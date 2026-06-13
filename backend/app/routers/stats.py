from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from .roles import require_admin

router = APIRouter(prefix="/api/stats", tags=["stats"])

PRIORITY_ORDER = ["urgent", "high", "medium", "low"]


@router.get("", response_model=schemas.StatsOut)
def get_stats(
    days: int = Query(default=14, ge=7, le=60),
    user: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """数据面板统计（高层视图，仅管理员）。"""
    issues = db.query(models.Issue).all()
    today = date.today()

    total = len(issues)
    open_issues = [i for i in issues if i.status == "open"]
    closed_count = total - len(open_issues)
    completion_rate = round(closed_count / total * 100, 1) if total else 0.0

    overdue = sum(
        1 for i in open_issues if i.due_date is not None and i.due_date.date() < today
    )
    due_today = sum(
        1 for i in open_issues if i.due_date is not None and i.due_date.date() == today
    )

    by_priority = Counter(i.priority for i in open_issues)
    priority_distribution = [
        schemas.PriorityCount(priority=p, count=by_priority.get(p, 0))
        for p in PRIORITY_ORDER
    ]

    by_role = Counter(i.current_role for i in open_issues)
    roles = db.query(models.Role).order_by(models.Role.position, models.Role.id).all()
    role_distribution = [
        schemas.RoleCount(role=r.key, name=r.name, color=r.color, count=by_role.get(r.key, 0))
        for r in roles
    ]

    by_project = Counter(i.project_id for i in open_issues)
    projects = (
        db.query(models.Project)
        .order_by(models.Project.position, models.Project.id)
        .all()
    )
    project_distribution = [
        schemas.ProjectCount(
            project=str(p.id), name=p.name, color=p.color, count=by_project.get(p.id, 0)
        )
        for p in projects
    ]
    if by_project.get(None, 0) > 0:
        project_distribution.append(
            schemas.ProjectCount(
                project="none", name="未分配", color="slate", count=by_project[None]
            )
        )

    completed_by_day = Counter(
        i.completed_at.date() for i in issues if i.completed_at is not None
    )
    created_by_day = Counter(i.created_at.date() for i in issues)
    day_list = [today - timedelta(days=n) for n in range(days - 1, -1, -1)]
    daily_trend = [
        schemas.TrendPoint(
            date=d.strftime("%m-%d"),
            completed=completed_by_day.get(d, 0),
            created=created_by_day.get(d, 0),
        )
        for d in day_list
    ]

    return schemas.StatsOut(
        total=total,
        open=len(open_issues),
        closed=closed_count,
        completion_rate=completion_rate,
        overdue=overdue,
        due_today=due_today,
        priority_distribution=priority_distribution,
        role_distribution=role_distribution,
        project_distribution=project_distribution,
        daily_trend=daily_trend,
    )


def _elapsed_days(issue: models.Issue, now: datetime) -> float:
    """议题耗时（天）：开始(start_date↦created_at) → 结束(completed_at↦现在)。"""
    start = issue.start_date or issue.created_at
    end = issue.completed_at or now
    return max((end - start).total_seconds() / 86400, 0.0)


def _is_overdue(issue: models.Issue, now: datetime) -> bool:
    """逾期：有截止时间，且（未完结已过期）或（完结时晚于截止）。"""
    if issue.due_date is None:
        return False
    end = issue.completed_at or now
    return end > issue.due_date


def _overdue_days(issue: models.Issue, now: datetime) -> float:
    if not _is_overdue(issue, now):
        return 0.0
    end = issue.completed_at or now
    return max((end - issue.due_date).total_seconds() / 86400, 0.0)


@router.get("/admin", response_model=schemas.AdminStatsOut)
def get_admin_stats(
    user: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """管理看板（仅管理员）：项目/里程碑/标签的耗时与投入分析，按天统计。"""
    now = datetime.now()
    issues = db.query(models.Issue).all()

    # 议题参与者：创建人 + 负责人 + 所有事件操作人
    actor_map: dict[int, set[int]] = defaultdict(set)
    for issue_id, actor_id in (
        db.query(models.FlowEvent.issue_id, models.FlowEvent.actor_id).distinct().all()
    ):
        actor_map[issue_id].add(actor_id)

    def participants_of(items: list[models.Issue]) -> int:
        people: set[int] = set()
        for i in items:
            people.add(i.creator_id)
            if i.assignee_id:
                people.add(i.assignee_id)
            people.update(actor_map.get(i.id, set()))
        return len(people)

    def bucket_stats(items: list[models.Issue]) -> tuple[float, float, int]:
        """返回 (累计耗时天, 平均交付周期天[仅完结], 完结数)。"""
        total = sum(_elapsed_days(i, now) for i in items)
        closed = [i for i in items if i.status == "closed"]
        avg = sum(_elapsed_days(i, now) for i in closed) / len(closed) if closed else 0.0
        return round(total, 1), round(avg, 1), len(closed)

    # ---- 项目 ----
    projects_out: list[schemas.AdminProjectStat] = []
    for p in db.query(models.Project).order_by(models.Project.position, models.Project.id).all():
        items = [i for i in issues if i.project_id == p.id]
        total_days, avg_days, closed_cnt = bucket_stats(items)
        projects_out.append(
            schemas.AdminProjectStat(
                id=p.id,
                name=p.name,
                color=p.color,
                status=p.status,
                total=len(items),
                open=len(items) - closed_cnt,
                closed=closed_cnt,
                overdue=sum(1 for i in items if _is_overdue(i, now)),
                participants=participants_of(items),
                total_days=total_days,
                avg_days=avg_days,
            )
        )

    # ---- 里程碑 ----
    milestones_out: list[schemas.AdminMilestoneStat] = []
    for m in db.query(models.Milestone).order_by(models.Milestone.due_date).all():
        items = [i for i in issues if i.milestone_id == m.id]
        total_days, avg_days, closed_cnt = bucket_stats(items)
        milestones_out.append(
            schemas.AdminMilestoneStat(
                title=m.title,
                status=m.status,
                total=len(items),
                closed=closed_cnt,
                total_days=total_days,
                avg_days=avg_days,
            )
        )

    # ---- 标签（按累计耗时排序，取前 15） ----
    tag_items: dict[str, list[models.Issue]] = defaultdict(list)
    for i in issues:
        for t in (i.tags or "").split(","):
            t = t.strip()
            if t:
                tag_items[t].append(i)
    tags_out = [
        schemas.AdminTagStat(
            tag=t,
            count=len(items),
            total_days=bucket_stats(items)[0],
            avg_days=bucket_stats(items)[1],
        )
        for t, items in tag_items.items()
    ]
    tags_out.sort(key=lambda x: -x.total_days)
    tags_out = tags_out[:15]

    closed_all = [i for i in issues if i.status == "closed"]
    avg_cycle = (
        round(sum(_elapsed_days(i, now) for i in closed_all) / len(closed_all), 1)
        if closed_all
        else 0.0
    )
    return schemas.AdminStatsOut(
        members=db.query(models.User).count(),
        active_projects=db.query(models.Project)
        .filter(models.Project.status == "active")
        .count(),
        avg_cycle_days=avg_cycle,
        total_invested_days=round(sum(_elapsed_days(i, now) for i in issues), 1),
        projects=projects_out,
        milestones=milestones_out,
        tags=tags_out,
    )


@router.get("/admin/project/{project_id}", response_model=schemas.AdminProjectDetail)
def get_admin_project_detail(
    project_id: int,
    user: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """项目下钻：成员工时明细 + 延期分析（仅管理员）。"""
    p = db.get(models.Project, project_id)
    if p is None:
        raise HTTPException(status_code=404, detail="项目不存在")

    now = datetime.now()
    items = db.query(models.Issue).filter(models.Issue.project_id == project_id).all()

    # 议题 → 参与者集合（创建人 + 负责人 + 事件操作者）
    actor_map: dict[int, set[int]] = defaultdict(set)
    if items:
        ids = [i.id for i in items]
        for issue_id, actor_id in (
            db.query(models.FlowEvent.issue_id, models.FlowEvent.actor_id)
            .filter(models.FlowEvent.issue_id.in_(ids))
            .distinct()
            .all()
        ):
            actor_map[issue_id].add(actor_id)

    users = {u.id: u for u in db.query(models.User).all()}

    # 聚合每个成员
    assigned: dict[int, list[models.Issue]] = defaultdict(list)
    participants: set[int] = set()
    for i in items:
        if i.assignee_id:
            assigned[i.assignee_id].append(i)
        for uid in {i.creator_id, i.assignee_id, *actor_map.get(i.id, set())}:
            if uid:
                participants.add(uid)

    def participated_count(uid: int) -> int:
        return sum(
            1
            for i in items
            if uid == i.creator_id
            or uid == i.assignee_id
            or uid in actor_map.get(i.id, set())
        )

    members: list[schemas.AdminMemberStat] = []
    for uid in participants:
        u = users.get(uid)
        if u is None:
            continue
        mine = assigned.get(uid, [])
        work_days = sum(_elapsed_days(i, now) for i in mine)
        members.append(
            schemas.AdminMemberStat(
                id=uid,
                name=u.display_name.strip() or u.username,
                role=u.role,
                assigned=len(mine),
                participated=participated_count(uid),
                closed=sum(1 for i in mine if i.status == "closed"),
                overdue=sum(1 for i in mine if _is_overdue(i, now)),
                work_days=round(work_days, 1),
                work_hours=round(work_days * 24, 1),
            )
        )
    # 工时多者在前
    members.sort(key=lambda m: (-m.work_days, -m.assigned))

    overdue_items = [i for i in items if _is_overdue(i, now)]
    avg_overdue = (
        round(sum(_overdue_days(i, now) for i in overdue_items) / len(overdue_items), 1)
        if overdue_items
        else 0.0
    )
    closed_cnt = sum(1 for i in items if i.status == "closed")
    total_days = round(sum(_elapsed_days(i, now) for i in items), 1)
    closed_items = [i for i in items if i.status == "closed"]
    avg_days = (
        round(sum(_elapsed_days(i, now) for i in closed_items) / len(closed_items), 1)
        if closed_items
        else 0.0
    )

    return schemas.AdminProjectDetail(
        id=p.id,
        name=p.name,
        color=p.color,
        status=p.status,
        total=len(items),
        open=len(items) - closed_cnt,
        closed=closed_cnt,
        overdue=len(overdue_items),
        overdue_rate=round(len(overdue_items) / len(items) * 100, 1) if items else 0.0,
        avg_overdue_days=avg_overdue,
        total_days=total_days,
        avg_days=avg_days,
        participants=len(participants),
        members=members,
    )
