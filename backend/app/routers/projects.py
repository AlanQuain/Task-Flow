from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from .milestones import require_planner

router = APIRouter(prefix="/api/projects", tags=["projects"])


def _project_infos(db: Session) -> list[schemas.ProjectInfo]:
    rows = (
        db.query(models.Project)
        .order_by(models.Project.position, models.Project.id)
        .all()
    )
    totals = dict(
        db.query(models.Issue.project_id, func.count())
        .filter(models.Issue.project_id.isnot(None))
        .group_by(models.Issue.project_id)
        .all()
    )
    open_counts = dict(
        db.query(models.Issue.project_id, func.count())
        .filter(models.Issue.project_id.isnot(None), models.Issue.status == "open")
        .group_by(models.Issue.project_id)
        .all()
    )
    return [
        schemas.ProjectInfo(
            id=p.id,
            name=p.name,
            color=p.color,
            status=p.status,
            description=p.description,
            created_at=p.created_at,
            total=totals.get(p.id, 0),
            open=open_counts.get(p.id, 0),
            closed=totals.get(p.id, 0) - open_counts.get(p.id, 0),
        )
        for p in rows
    ]


def _get_project(db: Session, project_id: int) -> models.Project:
    p = db.get(models.Project, project_id)
    if p is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return p


@router.get("", response_model=list[schemas.ProjectInfo])
def list_projects(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _project_infos(db)


@router.post("", response_model=list[schemas.ProjectInfo], status_code=201)
def create_project(
    payload: schemas.ProjectCreate,
    _: models.User = Depends(require_planner),
    db: Session = Depends(get_db),
):
    if db.query(models.Project).filter(models.Project.name == payload.name).first():
        raise HTTPException(status_code=400, detail="已存在同名项目")
    max_pos = db.query(func.max(models.Project.position)).scalar()
    db.add(
        models.Project(
            name=payload.name,
            color=payload.color,
            description=payload.description.strip(),
            position=(max_pos + 1) if max_pos is not None else 0,
        )
    )
    db.commit()
    return _project_infos(db)


@router.put("/{project_id}", response_model=list[schemas.ProjectInfo])
def update_project(
    project_id: int,
    payload: schemas.ProjectUpdate,
    _: models.User = Depends(require_planner),
    db: Session = Depends(get_db),
):
    p = _get_project(db, project_id)
    data = payload.model_dump(exclude_unset=True)
    if data.get("name") and data["name"].strip() != p.name:
        name = data["name"].strip()
        if db.query(models.Project).filter(models.Project.name == name).first():
            raise HTTPException(status_code=400, detail="已存在同名项目")
        p.name = name
    if data.get("color"):
        p.color = data["color"]
    if "description" in data and data["description"] is not None:
        p.description = data["description"].strip()
    if data.get("status"):
        p.status = data["status"]
    db.commit()
    return _project_infos(db)


@router.delete("/{project_id}", response_model=list[schemas.ProjectInfo])
def delete_project(
    project_id: int,
    _: models.User = Depends(require_planner),
    db: Session = Depends(get_db),
):
    p = _get_project(db, project_id)
    # 解除议题关联而不是删除议题
    db.query(models.Issue).filter(models.Issue.project_id == p.id).update(
        {models.Issue.project_id: None}
    )
    db.delete(p)
    db.commit()
    return _project_infos(db)
