import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db

router = APIRouter(prefix="/api/roles", tags=["roles"])


def require_admin(user: models.User = Depends(get_current_user)) -> models.User:
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="仅超级管理员可以管理角色")
    return user


def _role_infos(db: Session) -> list[schemas.RoleInfo]:
    roles = db.query(models.Role).order_by(models.Role.position, models.Role.id).all()
    member_counts = dict(
        db.query(models.User.role, func.count()).group_by(models.User.role).all()
    )
    open_counts = dict(
        db.query(models.Issue.current_role, func.count())
        .filter(models.Issue.status == "open")
        .group_by(models.Issue.current_role)
        .all()
    )
    return [
        schemas.RoleInfo(
            id=r.id,
            key=r.key,
            name=r.name,
            color=r.color,
            can_complete=r.can_complete,
            position=r.position,
            member_count=member_counts.get(r.key, 0),
            open_count=open_counts.get(r.key, 0),
        )
        for r in roles
    ]


@router.get("", response_model=list[schemas.RoleInfo])
def list_roles(db: Session = Depends(get_db)):
    """角色列表（公开：注册页选择角色也需要）。"""
    return _role_infos(db)


@router.post("", response_model=list[schemas.RoleInfo], status_code=201)
def create_role(
    payload: schemas.RoleCreate,
    _: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.query(models.Role).filter(models.Role.name == payload.name).first():
        raise HTTPException(status_code=400, detail="已存在同名角色")
    max_pos = db.query(func.max(models.Role.position)).scalar()
    role = models.Role(
        key=f"role-{secrets.token_hex(4)}",
        name=payload.name,
        color=payload.color,
        can_complete=payload.can_complete,
        position=(max_pos + 1) if max_pos is not None else 0,
    )
    db.add(role)
    db.commit()
    return _role_infos(db)


@router.put("/{key}", response_model=list[schemas.RoleInfo])
def update_role(
    key: str,
    payload: schemas.RoleUpdate,
    _: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    role = db.query(models.Role).filter(models.Role.key == key).first()
    if role is None:
        raise HTTPException(status_code=404, detail="角色不存在")
    if payload.name is not None and payload.name != role.name:
        if db.query(models.Role).filter(models.Role.name == payload.name).first():
            raise HTTPException(status_code=400, detail="已存在同名角色")
        role.name = payload.name
    if payload.color is not None:
        role.color = payload.color
    if payload.can_complete is not None:
        role.can_complete = payload.can_complete
    db.commit()
    return _role_infos(db)


@router.delete("/{key}", response_model=list[schemas.RoleInfo])
def delete_role(
    key: str,
    _: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    role = db.query(models.Role).filter(models.Role.key == key).first()
    if role is None:
        raise HTTPException(status_code=404, detail="角色不存在")
    if db.query(models.Role).count() <= 1:
        raise HTTPException(status_code=400, detail="至少需要保留一个角色")

    members = db.query(models.User).filter(models.User.role == key).count()
    if members > 0:
        raise HTTPException(
            status_code=400,
            detail=f"该角色下还有 {members} 名成员，请先让成员在个人中心更换角色",
        )
    open_issues = (
        db.query(models.Issue)
        .filter(models.Issue.status == "open", models.Issue.current_role == key)
        .count()
    )
    if open_issues > 0:
        raise HTTPException(
            status_code=400,
            detail=f"该角色队列还有 {open_issues} 个进行中议题，请先流转走再删除",
        )
    db.delete(role)
    db.commit()
    return _role_infos(db)
