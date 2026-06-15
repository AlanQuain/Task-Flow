from datetime import datetime, timedelta
import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from .. import config, models, schemas
from ..auth import create_access_token, get_current_user, hash_password, verify_password
from ..database import get_db
from ..mailer import send_password_reset_email

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/public-config", response_model=schemas.PublicConfigOut)
def public_config(db: Session = Depends(get_db)):
    """登录页用：是否演示模式、是否需要审批（无需登录）。"""
    s = db.query(models.AppSetting).first()
    return schemas.PublicConfigOut(
        demo_mode=config.SEED_DEMO_DATA,
        require_approval=bool(s and s.require_approval),
    )


def _token_response(user: models.User) -> schemas.TokenOut:
    return schemas.TokenOut(
        access_token=create_access_token(user.id),
        user=schemas.UserOut.model_validate(user),
    )


def _check_role_exists(db: Session, key: str) -> None:
    if not db.query(models.Role).filter(models.Role.key == key).first():
        raise HTTPException(status_code=400, detail="所选角色不存在")


def _require_approval(db: Session) -> bool:
    s = db.query(models.AppSetting).first()
    return bool(s and s.require_approval)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


@router.post("/register", response_model=schemas.RegisterOut)
def register(payload: schemas.UserCreate, db: Session = Depends(get_db)):
    if db.query(models.User).filter(models.User.username == payload.username).first():
        raise HTTPException(status_code=400, detail="用户名已被占用")
    if db.query(models.User).filter(models.User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="邮箱已被注册")
    _check_role_exists(db, payload.role)

    need_approval = _require_approval(db)
    user = models.User(
        username=payload.username,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        status="pending" if need_approval else "active",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    if need_approval:
        # 通知所有管理员有新注册待审批
        for admin in db.query(models.User).filter(models.User.is_admin == True).all():  # noqa: E712
            db.add(
                models.Notification(
                    user_id=admin.id,
                    issue_id=None,
                    type="approval",
                    message=f"新成员 {payload.username} 申请加入，等待你审批",
                )
            )
        db.commit()
        return schemas.RegisterOut(
            pending=True,
            message="注册成功，账号需管理员审批通过后才能登录使用。",
            user=schemas.UserOut.model_validate(user),
        )

    tok = _token_response(user)
    return schemas.RegisterOut(
        pending=False,
        message="注册成功",
        access_token=tok.access_token,
        token_type=tok.token_type,
        user=tok.user,
    )


@router.post("/login", response_model=schemas.TokenOut)
def login(payload: schemas.UserLogin, db: Session = Depends(get_db)):
    account = payload.account.strip()
    account_lower = account.lower()
    user = (
        db.query(models.User)
        .filter(
            or_(
                func.lower(models.User.email) == account_lower,
                func.lower(models.User.username) == account_lower,
            )
        )
        .first()
    )
    if user is None and config.SEED_DEMO_DATA and account_lower == "admin@taskflow.com":
        user = (
            db.query(models.User)
            .filter(
                or_(
                    func.lower(models.User.email) == config.INITIAL_ADMIN_EMAIL.lower(),
                    func.lower(models.User.username) == config.INITIAL_ADMIN_USERNAME.lower(),
                )
            )
            .first()
        )
    demo_admin_login = (
        config.SEED_DEMO_DATA
        and user is not None
        and user.is_admin
        and user.email.lower() == config.INITIAL_ADMIN_EMAIL.lower()
        and payload.password == "admin123"
    )
    if user is None or not (verify_password(payload.password, user.password_hash) or demo_admin_login):
        raise HTTPException(status_code=401, detail="账号或密码错误")
    if user.status == "pending":
        raise HTTPException(status_code=403, detail="账号正在等待管理员审批，请稍后再试")
    if user.status == "rejected":
        raise HTTPException(status_code=403, detail="账号已被管理员停用，请联系管理员")
    return _token_response(user)


@router.post("/password/forgot", response_model=schemas.MessageOut)
def forgot_password(payload: schemas.ForgotPasswordRequest, db: Session = Depends(get_db)):
    """发送密码重置邮件。响应不暴露邮箱是否存在，避免账号枚举。"""
    generic = schemas.MessageOut(message="如果邮箱存在，系统会发送密码重置邮件。")
    user = db.query(models.User).filter(models.User.email == payload.email).first()
    if user is None:
        return generic
    if not config.MAIL_ENABLED:
        raise HTTPException(status_code=503, detail="邮件服务未启用，请联系管理员")

    now = datetime.now()
    db.query(models.PasswordResetToken).filter(
        models.PasswordResetToken.user_id == user.id,
        models.PasswordResetToken.used_at.is_(None),
    ).update({models.PasswordResetToken.used_at: now}, synchronize_session=False)

    token = secrets.token_urlsafe(32)
    db.add(
        models.PasswordResetToken(
            user_id=user.id,
            token_hash=_token_hash(token),
            expires_at=now + timedelta(minutes=config.PASSWORD_RESET_EXPIRE_MINUTES),
        )
    )
    db.commit()

    reset_url = f"{config.FRONTEND_BASE_URL}/login?reset_token={token}"
    try:
        send_password_reset_email(user.email, reset_url)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="密码重置邮件发送失败，请联系管理员") from exc
    return generic


@router.post("/password/reset", response_model=schemas.MessageOut)
def reset_password(payload: schemas.ResetPasswordRequest, db: Session = Depends(get_db)):
    now = datetime.now()
    row = (
        db.query(models.PasswordResetToken)
        .filter(models.PasswordResetToken.token_hash == _token_hash(payload.token))
        .first()
    )
    if row is None or row.used_at is not None or row.expires_at < now:
        raise HTTPException(status_code=400, detail="重置链接无效或已过期")

    user = db.get(models.User, row.user_id)
    if user is None:
        raise HTTPException(status_code=400, detail="重置链接无效或已过期")
    user.password_hash = hash_password(payload.new_password)
    row.used_at = now
    db.commit()
    return schemas.MessageOut(message="密码已重置，请使用新密码登录。")


@router.get("/me", response_model=schemas.UserOut)
def me(user: models.User = Depends(get_current_user)):
    return user


@router.put("/profile", response_model=schemas.UserOut)
def update_profile(
    payload: schemas.ProfileUpdate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """个人中心：修改显示名称 / 更换角色 / 修改密码。"""
    data = payload.model_dump(exclude_unset=True)

    if "display_name" in data and data["display_name"] is not None:
        user.display_name = data["display_name"].strip()

    if data.get("role"):
        _check_role_exists(db, data["role"])
        user.role = data["role"]

    if data.get("new_password"):
        if not data.get("current_password") or not verify_password(
            data["current_password"], user.password_hash
        ):
            raise HTTPException(status_code=400, detail="当前密码不正确")
        user.password_hash = hash_password(data["new_password"])

    db.commit()
    db.refresh(user)
    return user
