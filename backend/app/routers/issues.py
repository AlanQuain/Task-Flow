from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from ..sanitize import sanitize_html

router = APIRouter(prefix="/api/issues", tags=["issues"])

# 列表/详情统一预加载关联，避免逐条懒加载
_ISSUE_LOADS = (
    joinedload(models.Issue.creator),
    joinedload(models.Issue.assignee),
    joinedload(models.Issue.milestone),
    joinedload(models.Issue.project),
)


# ---------- 内部工具 ----------

def _uname(user: models.User) -> str:
    return user.display_name.strip() or user.username


def _get_issue(db: Session, issue_id: int) -> models.Issue:
    issue = db.get(models.Issue, issue_id)
    if issue is None:
        raise HTTPException(status_code=404, detail="议题不存在")
    return issue


def _get_role(db: Session, key: str) -> models.Role:
    role = db.query(models.Role).filter(models.Role.key == key).first()
    if role is None:
        raise HTTPException(status_code=400, detail="目标角色不存在或已被删除")
    return role


def _user_role(db: Session, user: models.User) -> models.Role | None:
    return db.query(models.Role).filter(models.Role.key == user.role).first()


def _is_product(user: models.User) -> bool:
    return user.role == "product"


def _is_acceptance_role(db: Session, user: models.User) -> bool:
    role = _user_role(db, user)
    return bool(role and role.can_complete)


def _can_create_for_role(db: Session, user: models.User, role_key: str) -> bool:
    if user.is_admin or _is_product(user):
        return True
    if _is_acceptance_role(db, user):
        return role_key != "product"
    return role_key == user.role


def _ensure_can_create_for_role(db: Session, user: models.User, role_key: str) -> None:
    if _can_create_for_role(db, user, role_key):
        return
    if _is_acceptance_role(db, user):
        raise HTTPException(status_code=403, detail="测试角色不能直接创建产品队列议题")
    raise HTTPException(status_code=403, detail="你只能创建自己角色队列的议题")


def _ensure_can_transfer_issue(db: Session, user: models.User, issue: models.Issue) -> None:
    if user.is_admin or _is_product(user) or _is_acceptance_role(db, user):
        return
    if issue.current_role != user.role:
        raise HTTPException(status_code=403, detail="你只能流转当前在自己角色队列中的议题")


def _role_name(db: Session, key: str | None) -> str:
    if not key:
        return "未知角色"
    role = db.query(models.Role).filter(models.Role.key == key).first()
    return role.name if role else "已删除角色"


def _reindex_role(db: Session, role: str) -> None:
    rows = (
        db.query(models.Issue)
        .filter(models.Issue.status == "open", models.Issue.current_role == role)
        .order_by(models.Issue.position, models.Issue.id)
        .all()
    )
    for i, it in enumerate(rows):
        it.position = i


def _push_to_top(db: Session, issue: models.Issue, role: str) -> None:
    """议题进入目标角色队列顶部（像新到的工单一样醒目）。"""
    db.query(models.Issue).filter(
        models.Issue.status == "open",
        models.Issue.current_role == role,
        models.Issue.id != issue.id,
    ).update({models.Issue.position: models.Issue.position + 1})
    issue.current_role = role
    issue.position = 0


def _add_event(
    db: Session,
    issue: models.Issue,
    actor: models.User,
    action: str,
    *,
    from_role: str | None = None,
    to_role: str | None = None,
    target_user_id: int | None = None,
    note: str = "",
) -> None:
    db.add(
        models.FlowEvent(
            issue_id=issue.id,
            actor_id=actor.id,
            action=action,
            from_role=from_role,
            to_role=to_role,
            target_user_id=target_user_id,
            note=note,
        )
    )


def _notify(
    db: Session,
    user_ids,
    *,
    type_: str,
    message: str,
    issue: models.Issue,
    actor: models.User,
) -> None:
    for uid in set(user_ids):
        if uid and uid != actor.id:
            db.add(
                models.Notification(
                    user_id=uid, issue_id=issue.id, type=type_, message=message
                )
            )


def _role_member_ids(db: Session, role: str) -> list[int]:  # noqa: ARG001 保留备用
    return [u.id for u in db.query(models.User).filter(models.User.role == role).all()]


def _milestone_filter(q, milestone: str):
    if milestone == "none":
        return q.filter(models.Issue.milestone_id.is_(None))
    if milestone.isdigit():
        return q.filter(models.Issue.milestone_id == int(milestone))
    return q


def _participant_ids(db: Session, issue: models.Issue) -> list[int]:
    ids = {issue.creator_id}
    if issue.assignee_id:
        ids.add(issue.assignee_id)
    rows = (
        db.query(models.FlowEvent.actor_id)
        .filter(models.FlowEvent.issue_id == issue.id)
        .distinct()
        .all()
    )
    ids.update(r[0] for r in rows)
    return list(ids)


def _validate_milestone(db: Session, milestone_id: int | None) -> models.Milestone | None:
    if milestone_id is None:
        return None
    m = db.get(models.Milestone, milestone_id)
    if m is None:
        raise HTTPException(status_code=400, detail="所选里程碑不存在")
    return m


def _validate_project(db: Session, project_id: int | None) -> models.Project | None:
    if project_id is None:
        return None
    p = db.get(models.Project, project_id)
    if p is None:
        raise HTTPException(status_code=400, detail="所选项目不存在")
    return p


def _route_notify(
    db: Session,
    issue: models.Issue,
    actor: models.User,
    to_role: str,
    assignee: models.User | None,
    prev_assignee_id: int | None,
    verb: str,
) -> None:
    """提醒只发给与议题直接相关的人（GitLab participating 级别）：
    新负责人、原负责人、创建人。不再向目标角色全组广播，
    待认领的发现交给看板横幅 / 列计数 / 轮询。"""
    role_name = _role_name(db, to_role)
    new_assignee_id = assignee.id if assignee else None
    if assignee is not None:
        _notify(
            db,
            [assignee.id],
            type_="assigned",
            message=f"{_uname(actor)} 将议题「{issue.title}」{verb}并指派给你",
            issue=issue,
            actor=actor,
        )
    if prev_assignee_id and prev_assignee_id != new_assignee_id:
        _notify(
            db,
            [prev_assignee_id],
            type_="incoming",
            message=f"{_uname(actor)} 将你负责的议题「{issue.title}」{verb}到{role_name}",
            issue=issue,
            actor=actor,
        )
    # 创建人跟踪自己提出的议题进展
    if issue.creator_id not in {actor.id, new_assignee_id, prev_assignee_id}:
        _notify(
            db,
            [issue.creator_id],
            type_="incoming",
            message=f"{_uname(actor)} 将你创建的议题「{issue.title}」{verb}到{role_name}",
            issue=issue,
            actor=actor,
        )


def _validate_assignee(
    db: Session, assignee_id: int | None, role_key: str
) -> models.User | None:
    if assignee_id is None:
        return None
    target = db.get(models.User, assignee_id)
    if target is None:
        raise HTTPException(status_code=400, detail="指派的成员不存在")
    if target.role != role_key:
        raise HTTPException(
            status_code=400,
            detail=f"{_uname(target)} 属于{_role_name(db, target.role)}，"
            f"不能负责{_role_name(db, role_key)}队列的议题",
        )
    return target


def _detail(db: Session, issue: models.Issue) -> models.Issue:
    db.refresh(issue)
    return issue


# ---------- 查询 ----------

@router.get("", response_model=list[schemas.IssueOut])
def list_issues(
    status: str = Query(default="open"),
    role: str | None = Query(default=None),
    assignee: str | None = Query(default=None),
    creator: str | None = Query(default=None),
    participated: str | None = Query(default=None),
    search: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    milestone: str | None = Query(default=None),
    project: str | None = Query(default=None),
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(models.Issue).options(*_ISSUE_LOADS)
    if status in ("open", "closed"):
        q = q.filter(models.Issue.status == status)
    if milestone:
        q = _milestone_filter(q, milestone)
    if project == "none":
        q = q.filter(models.Issue.project_id.is_(None))
    elif project and project.isdigit():
        q = q.filter(models.Issue.project_id == int(project))
    if role:
        q = q.filter(models.Issue.current_role == role)
    if assignee == "me":
        q = q.filter(models.Issue.assignee_id == user.id)
    if creator == "me":
        q = q.filter(models.Issue.creator_id == user.id)
    if participated:
        acted = (
            db.query(models.FlowEvent.issue_id)
            .filter(models.FlowEvent.actor_id == user.id)
            .distinct()
        )
        q = q.filter(
            or_(
                models.Issue.creator_id == user.id,
                models.Issue.assignee_id == user.id,
                models.Issue.id.in_(acted),
            )
        )
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                models.Issue.title.ilike(like),
                models.Issue.description.ilike(like),
                models.Issue.tags.ilike(like),
            )
        )
    if priority:
        q = q.filter(models.Issue.priority == priority)
    if tag:
        q = q.filter(models.Issue.tags.ilike(f"%{tag.strip()}%"))

    if status == "closed":
        q = q.order_by(models.Issue.completed_at.desc())
    elif status == "open":
        q = q.order_by(models.Issue.current_role, models.Issue.position, models.Issue.id)
    else:
        q = q.order_by(models.Issue.created_at.desc())
    return q.all()


@router.get("/tags", response_model=list[str])
def list_tags(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(models.Issue.tags).filter(models.Issue.tags != "").all()
    tags: list[str] = []
    for (raw,) in rows:
        for t in raw.split(","):
            t = t.strip()
            if t and t not in tags:
                tags.append(t)
    return sorted(tags)


@router.get("/{issue_id}", response_model=schemas.IssueDetail)
def issue_detail(
    issue_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_issue(db, issue_id)


# ---------- 创建 / 编辑 / 删除 ----------

@router.post("", response_model=schemas.IssueDetail, status_code=201)
def create_issue(
    payload: schemas.IssueCreate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    role = _get_role(db, payload.role)
    _ensure_can_create_for_role(db, user, role.key)
    assignee = _validate_assignee(db, payload.assignee_id, role.key)
    milestone = _validate_milestone(db, payload.milestone_id)
    project = _validate_project(db, payload.project_id)
    issue = models.Issue(
        title=payload.title.strip(),
        description=sanitize_html(payload.description),
        priority=payload.priority,
        tags=",".join(payload.tags),
        due_date=payload.due_date,
        start_date=payload.start_date,
        status="open",
        current_role=role.key,
        creator_id=user.id,
        assignee_id=assignee.id if assignee else None,
        milestone_id=milestone.id if milestone else None,
        project_id=project.id if project else None,
    )
    db.add(issue)
    db.flush()
    _push_to_top(db, issue, role.key)
    _add_event(
        db, issue, user, "created",
        to_role=role.key,
        target_user_id=assignee.id if assignee else None,
    )
    _route_notify(db, issue, user, role.key, assignee, None, "创建")
    db.commit()
    return _detail(db, issue)


@router.put("/{issue_id}", response_model=schemas.IssueDetail)
def update_issue(
    issue_id: int,
    payload: schemas.IssueUpdate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    issue = _get_issue(db, issue_id)
    data = payload.model_dump(exclude_unset=True)
    if "title" in data and data["title"] is not None:
        issue.title = data["title"].strip()
    if "description" in data and data["description"] is not None:
        issue.description = sanitize_html(data["description"])
    if "priority" in data and data["priority"] is not None:
        issue.priority = data["priority"]
    if "tags" in data and data["tags"] is not None:
        issue.tags = ",".join(data["tags"])
    if "due_date" in data:
        issue.due_date = data["due_date"]
    if "start_date" in data:
        issue.start_date = data["start_date"]
    if "milestone_id" in data:
        milestone = _validate_milestone(db, data["milestone_id"])
        issue.milestone_id = milestone.id if milestone else None
    if "project_id" in data:
        project = _validate_project(db, data["project_id"])
        issue.project_id = project.id if project else None
    db.commit()
    return _detail(db, issue)


@router.delete("/{issue_id}", status_code=204)
def delete_issue(
    issue_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    issue = _get_issue(db, issue_id)
    if issue.creator_id != user.id and not user.is_admin:
        raise HTTPException(status_code=403, detail="只有创建人或超级管理员可以删除议题")
    role = issue.current_role
    db.query(models.Notification).filter(
        models.Notification.issue_id == issue.id
    ).delete()
    db.delete(issue)
    db.flush()
    _reindex_role(db, role)
    db.commit()


# ---------- 流转 / 认领 / 完结 / 重开 / 评论 ----------

@router.post("/{issue_id}/transfer", response_model=schemas.IssueDetail)
def transfer_issue(
    issue_id: int,
    payload: schemas.TransferRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    issue = _get_issue(db, issue_id)
    if issue.status != "open":
        raise HTTPException(status_code=400, detail="议题已完结，请先重新打开")
    _ensure_can_transfer_issue(db, user, issue)

    to_role = _get_role(db, payload.role)
    from_role = issue.current_role
    same_role = from_role == to_role.key
    if same_role and payload.assignee_id == issue.assignee_id:
        raise HTTPException(status_code=400, detail="议题已在该队列中，请选择其他角色或更换负责人")

    assignee = _validate_assignee(db, payload.assignee_id, to_role.key)
    prev_assignee_id = issue.assignee_id

    if not same_role:
        _push_to_top(db, issue, to_role.key)
        _reindex_role(db, from_role)
    issue.assignee_id = assignee.id if assignee else None

    _add_event(
        db, issue, user,
        "assigned" if same_role else "transferred",
        from_role=from_role,
        to_role=to_role.key,
        target_user_id=assignee.id if assignee else None,
        note=payload.note.strip(),
    )
    _route_notify(db, issue, user, to_role.key, assignee, prev_assignee_id,
                  "改派" if same_role else "流转")
    db.commit()
    return _detail(db, issue)


@router.post("/{issue_id}/claim", response_model=schemas.IssueDetail)
def claim_issue(
    issue_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    issue = _get_issue(db, issue_id)
    if issue.status != "open":
        raise HTTPException(status_code=400, detail="议题已完结")
    if issue.current_role != user.role:
        raise HTTPException(
            status_code=400,
            detail=f"议题当前在{_role_name(db, issue.current_role)}队列，只有该角色成员可以认领",
        )
    if issue.assignee_id == user.id:
        raise HTTPException(status_code=400, detail="你已是该议题的负责人")

    issue.assignee_id = user.id
    _add_event(db, issue, user, "claimed", to_role=issue.current_role)
    _notify(
        db, [issue.creator_id],
        type_="claimed",
        message=f"{_uname(user)} 认领了议题「{issue.title}」",
        issue=issue, actor=user,
    )
    db.commit()
    return _detail(db, issue)


@router.post("/{issue_id}/complete", response_model=schemas.IssueDetail)
def complete_issue(
    issue_id: int,
    payload: schemas.CompleteRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    issue = _get_issue(db, issue_id)
    if issue.status != "open":
        raise HTTPException(status_code=400, detail="议题已完结")

    # 完结是验收动作：只有验收角色（如 测试）或超级管理员可以执行
    if not user.is_admin:
        my_role = (
            db.query(models.Role).filter(models.Role.key == user.role).first()
        )
        if my_role is None or not my_role.can_complete:
            acceptors = [
                r.name
                for r in db.query(models.Role)
                .filter(models.Role.can_complete == True)  # noqa: E712
                .order_by(models.Role.position)
                .all()
            ]
            hint = "、".join(acceptors) if acceptors else "（暂未配置，请联系管理员）"
            raise HTTPException(
                status_code=403,
                detail=f"完结议题需要验收角色操作：{hint}。请先把议题流转给验收角色",
            )

    role = issue.current_role
    issue.status = "closed"
    issue.completed_at = datetime.now()
    db.flush()
    _reindex_role(db, role)
    _add_event(db, issue, user, "completed", from_role=role, note=payload.note.strip())
    _notify(
        db, _participant_ids(db, issue),
        type_="completed",
        message=f"{_uname(user)} 完结了议题「{issue.title}」",
        issue=issue, actor=user,
    )
    db.commit()
    return _detail(db, issue)


@router.post("/{issue_id}/reopen", response_model=schemas.IssueDetail)
def reopen_issue(
    issue_id: int,
    payload: schemas.TransferRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    issue = _get_issue(db, issue_id)
    if issue.status != "closed":
        raise HTTPException(status_code=400, detail="议题尚未完结，无需重新打开")

    to_role = _get_role(db, payload.role)
    _ensure_can_create_for_role(db, user, to_role.key)
    assignee = _validate_assignee(db, payload.assignee_id, to_role.key)
    prev_assignee_id = issue.assignee_id
    issue.status = "open"
    issue.completed_at = None
    _push_to_top(db, issue, to_role.key)
    issue.assignee_id = assignee.id if assignee else None

    _add_event(
        db, issue, user, "reopened",
        to_role=to_role.key,
        target_user_id=assignee.id if assignee else None,
        note=payload.note.strip(),
    )
    _route_notify(db, issue, user, to_role.key, assignee, prev_assignee_id, "重新打开")
    db.commit()
    return _detail(db, issue)


def _mentioned_user_ids(db: Session, content: str) -> list[int]:
    """解析评论中的 @提及（匹配显示名称或用户名）。"""
    if "@" not in content:
        return []
    ids: list[int] = []
    for u in db.query(models.User).all():
        display = u.display_name.strip()
        if (display and f"@{display}" in content) or f"@{u.username}" in content:
            ids.append(u.id)
    return ids


@router.post("/{issue_id}/comments", response_model=schemas.IssueDetail)
def comment_issue(
    issue_id: int,
    payload: schemas.CommentRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    issue = _get_issue(db, issue_id)
    content = payload.content.strip()
    _add_event(db, issue, user, "commented", note=content)

    # 被 @ 的成员收到专属提醒；创建人/负责人收到普通评论提醒（去重，不重复打扰）
    mentioned = _mentioned_user_ids(db, content)
    _notify(
        db, mentioned,
        type_="mentioned",
        message=f"{_uname(user)} 在议题「{issue.title}」的评论中提到了你",
        issue=issue, actor=user,
    )
    others = [
        uid
        for uid in (issue.creator_id, issue.assignee_id)
        if uid and uid not in set(mentioned)
    ]
    _notify(
        db, others,
        type_="commented",
        message=f"{_uname(user)} 评论了议题「{issue.title}」",
        issue=issue, actor=user,
    )
    db.commit()
    return _detail(db, issue)


@router.post("/{issue_id}/move", response_model=list[schemas.IssueOut])
def move_issue(
    issue_id: int,
    payload: schemas.MoveRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """列内拖拽排序：把议题挪到当前角色队列的指定下标，返回全部 open 议题对账。"""
    issue = _get_issue(db, issue_id)
    if issue.status != "open":
        raise HTTPException(status_code=400, detail="已完结议题不支持排序")
    _ensure_can_transfer_issue(db, user, issue)

    rows = (
        db.query(models.Issue)
        .filter(
            models.Issue.status == "open",
            models.Issue.current_role == issue.current_role,
            models.Issue.id != issue.id,
        )
        .order_by(models.Issue.position, models.Issue.id)
        .all()
    )
    index = max(0, min(payload.index, len(rows)))
    rows.insert(index, issue)
    for i, it in enumerate(rows):
        it.position = i
    db.commit()
    return (
        db.query(models.Issue)
        .options(*_ISSUE_LOADS)
        .filter(models.Issue.status == "open")
        .order_by(models.Issue.current_role, models.Issue.position, models.Issue.id)
        .all()
    )
