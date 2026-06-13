from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db

router = APIRouter(prefix="/api/milestones", tags=["milestones"])


def require_planner(user: models.User = Depends(get_current_user)) -> models.User:
    """里程碑是规划产物：产品角色或超级管理员维护。"""
    if not (user.is_admin or user.role == "product"):
        raise HTTPException(status_code=403, detail="仅产品角色或超级管理员可以管理里程碑")
    return user


def _milestone_infos(db: Session) -> list[schemas.MilestoneInfo]:
    rows = db.query(models.Milestone).all()
    totals = dict(
        db.query(models.Issue.milestone_id, func.count())
        .filter(models.Issue.milestone_id.isnot(None))
        .group_by(models.Issue.milestone_id)
        .all()
    )
    closed_counts = dict(
        db.query(models.Issue.milestone_id, func.count())
        .filter(models.Issue.milestone_id.isnot(None), models.Issue.status == "closed")
        .group_by(models.Issue.milestone_id)
        .all()
    )
    infos = [
        schemas.MilestoneInfo(
            id=m.id,
            title=m.title,
            description=m.description,
            due_date=m.due_date,
            status=m.status,
            created_at=m.created_at,
            total=totals.get(m.id, 0),
            closed=closed_counts.get(m.id, 0),
        )
        for m in rows
    ]
    # 进行中按发布时间升序在前，已发布按发布时间倒序在后
    infos.sort(key=lambda x: (x.status != "active", x.due_date if x.status == "active" else -x.due_date.timestamp()))
    return infos


def _get_milestone(db: Session, milestone_id: int) -> models.Milestone:
    m = db.get(models.Milestone, milestone_id)
    if m is None:
        raise HTTPException(status_code=404, detail="里程碑不存在")
    return m


@router.get("", response_model=list[schemas.MilestoneInfo])
def list_milestones(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _milestone_infos(db)


@router.post("", response_model=list[schemas.MilestoneInfo], status_code=201)
def create_milestone(
    payload: schemas.MilestoneCreate,
    _: models.User = Depends(require_planner),
    db: Session = Depends(get_db),
):
    if db.query(models.Milestone).filter(models.Milestone.title == payload.title).first():
        raise HTTPException(status_code=400, detail="已存在同名里程碑")
    db.add(
        models.Milestone(
            title=payload.title,
            description=payload.description.strip(),
            due_date=payload.due_date,
        )
    )
    db.commit()
    return _milestone_infos(db)


@router.put("/{milestone_id}", response_model=list[schemas.MilestoneInfo])
def update_milestone(
    milestone_id: int,
    payload: schemas.MilestoneUpdate,
    _: models.User = Depends(require_planner),
    db: Session = Depends(get_db),
):
    m = _get_milestone(db, milestone_id)
    data = payload.model_dump(exclude_unset=True)
    if data.get("title") and data["title"].strip() != m.title:
        title = data["title"].strip()
        if db.query(models.Milestone).filter(models.Milestone.title == title).first():
            raise HTTPException(status_code=400, detail="已存在同名里程碑")
        m.title = title
    if "description" in data and data["description"] is not None:
        m.description = data["description"].strip()
    if data.get("due_date"):
        m.due_date = data["due_date"]
    if data.get("status"):
        m.status = data["status"]
    db.commit()
    return _milestone_infos(db)


@router.delete("/{milestone_id}", response_model=list[schemas.MilestoneInfo])
def delete_milestone(
    milestone_id: int,
    _: models.User = Depends(require_planner),
    db: Session = Depends(get_db),
):
    m = _get_milestone(db, milestone_id)
    # 解除关联而不是删除议题（与 GitLab 一致）
    db.query(models.Issue).filter(models.Issue.milestone_id == m.id).update(
        {models.Issue.milestone_id: None}
    )
    db.delete(m)
    db.commit()
    return _milestone_infos(db)
