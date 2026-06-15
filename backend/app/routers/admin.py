from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import hash_password
from ..database import get_db
from .roles import require_admin

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _get_settings(db: Session) -> models.AppSetting:
    s = db.query(models.AppSetting).first()
    if s is None:
        s = models.AppSetting(id=1, require_approval=False)
        db.add(s)
        db.commit()
        db.refresh(s)
    return s


@router.get("/settings", response_model=schemas.SettingsOut)
def get_settings(
    _: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    s = _get_settings(db)
    return schemas.SettingsOut(require_approval=s.require_approval)


@router.put("/settings", response_model=schemas.SettingsOut)
def update_settings(
    payload: schemas.SettingsUpdate,
    _: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    s = _get_settings(db)
    s.require_approval = payload.require_approval
    db.commit()
    return schemas.SettingsOut(require_approval=s.require_approval)


@router.get("/users", response_model=schemas.AdminUsersPage)
def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=5, le=100),
    search: str = Query("", max_length=100),
    status: str = Query(""),
    _: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if status and status not in {"active", "pending", "rejected"}:
        raise HTTPException(status_code=400, detail="无效的账号状态")

    q = db.query(models.User)
    keyword = search.strip()
    if keyword:
        like = f"%{keyword}%"
        q = q.filter(
            or_(
                models.User.username.ilike(like),
                models.User.email.ilike(like),
                models.User.display_name.ilike(like),
            )
        )
    if status:
        q = q.filter(models.User.status == status)

    total = q.count()
    pending_count = db.query(models.User).filter(models.User.status == "pending").count()
    users = (
        q.order_by(models.User.status != "pending", models.User.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return schemas.AdminUsersPage(
        items=users,
        total=total,
        page=page,
        page_size=page_size,
        pending_count=pending_count,
    )


def _get_user(db: Session, user_id: int) -> models.User:
    u = db.get(models.User, user_id)
    if u is None:
        raise HTTPException(status_code=404, detail="用户不存在")
    return u


def _check_role_exists(db: Session, key: str) -> None:
    if not db.query(models.Role).filter(models.Role.key == key).first():
        raise HTTPException(status_code=400, detail="所选角色不存在")


def _check_unique_user(db: Session, username: str, email: str, ignore_id: int | None = None) -> None:
    q = db.query(models.User).filter(models.User.username == username)
    if ignore_id is not None:
        q = q.filter(models.User.id != ignore_id)
    if q.first():
        raise HTTPException(status_code=400, detail="用户名已被占用")

    q = db.query(models.User).filter(models.User.email == email)
    if ignore_id is not None:
        q = q.filter(models.User.id != ignore_id)
    if q.first():
        raise HTTPException(status_code=400, detail="邮箱已被注册")


def _admin_count(db: Session) -> int:
    return db.query(models.User).filter(models.User.is_admin == True).count()  # noqa: E712


@router.post("/users", response_model=schemas.AdminUserOut, status_code=201)
def create_user(
    payload: schemas.AdminUserCreate,
    _: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _check_role_exists(db, payload.role)
    _check_unique_user(db, payload.username, payload.email)
    if payload.is_admin and payload.status != "active":
        raise HTTPException(status_code=400, detail="超级管理员账号必须为正常状态")
    user = models.User(
        username=payload.username,
        email=payload.email,
        display_name=payload.display_name,
        role=payload.role,
        is_admin=payload.is_admin,
        status=payload.status,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.put("/users/{user_id}", response_model=schemas.AdminUserOut)
def update_user(
    user_id: int,
    payload: schemas.AdminUserUpdate,
    admin: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    u = _get_user(db, user_id)
    data = payload.model_dump(exclude_unset=True)
    next_username = data.get("username", u.username)
    next_email = data.get("email", u.email)
    _check_unique_user(db, next_username, next_email, ignore_id=u.id)

    if data.get("role"):
        _check_role_exists(db, data["role"])
        u.role = data["role"]
    if "username" in data:
        u.username = data["username"]
    if "email" in data:
        u.email = data["email"]
    if "display_name" in data:
        u.display_name = data["display_name"] or ""
    if "is_admin" in data:
        if u.id == admin.id and data["is_admin"] is False:
            raise HTTPException(status_code=400, detail="不能取消自己的超级管理员权限")
        if u.is_admin and data["is_admin"] is False and _admin_count(db) <= 1:
            raise HTTPException(status_code=400, detail="至少保留一个超级管理员")
        u.is_admin = data["is_admin"]
        if u.is_admin:
            u.status = "active"
    if "status" in data:
        if u.id == admin.id and data["status"] != "active":
            raise HTTPException(status_code=400, detail="不能停用自己的账号")
        if u.is_admin and data["status"] != "active":
            raise HTTPException(status_code=400, detail="超级管理员账号必须为正常状态")
        u.status = data["status"]

    db.commit()
    db.refresh(u)
    return u


@router.post("/users/{user_id}/reset-password", response_model=schemas.MessageOut)
def reset_user_password(
    user_id: int,
    payload: schemas.AdminPasswordReset,
    _: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    u = _get_user(db, user_id)
    u.password_hash = hash_password(payload.new_password)
    now = datetime.now()
    db.query(models.PasswordResetToken).filter(
        models.PasswordResetToken.user_id == u.id,
        models.PasswordResetToken.used_at.is_(None),
    ).update({models.PasswordResetToken.used_at: now}, synchronize_session=False)
    db.commit()
    return schemas.MessageOut(message="密码已重置")


@router.post("/users/{user_id}/approve", response_model=schemas.AdminUserOut)
def approve_user(
    user_id: int,
    admin: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    u = _get_user(db, user_id)
    u.status = "active"
    db.add(
        models.Notification(
            user_id=u.id, issue_id=None, type="claimed",
            message=f"{admin.display_name or admin.username} 已通过你的账号审批，欢迎加入！",
        )
    )
    db.commit()
    db.refresh(u)
    return u


@router.post("/users/{user_id}/reject", response_model=schemas.AdminUserOut)
def reject_user(
    user_id: int,
    admin: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    u = _get_user(db, user_id)
    if u.id == admin.id:
        raise HTTPException(status_code=400, detail="不能停用自己的账号")
    if u.is_admin:
        raise HTTPException(status_code=400, detail="不能停用管理员账号")
    u.status = "rejected"
    db.commit()
    db.refresh(u)
    return u


@router.delete("/users/{user_id}", status_code=204)
def delete_user(
    user_id: int,
    admin: models.User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    u = _get_user(db, user_id)
    if u.id == admin.id:
        raise HTTPException(status_code=400, detail="不能删除自己的账号")
    if u.is_admin:
        raise HTTPException(status_code=400, detail="不能删除管理员账号")
    if db.query(models.Issue).filter(models.Issue.creator_id == u.id).count() > 0:
        raise HTTPException(
            status_code=400, detail="该成员创建过议题，不能删除；可改为「停用」"
        )
    # 负责的议题改为无主，事件保留
    db.query(models.Issue).filter(models.Issue.assignee_id == u.id).update(
        {models.Issue.assignee_id: None}
    )
    db.query(models.Notification).filter(models.Notification.user_id == u.id).delete()
    db.delete(u)
    db.commit()
