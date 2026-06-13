from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("", response_model=list[schemas.UserBrief])
def list_users(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """部门成员列表，用于指派/流转选择负责人。"""
    return (
        db.query(models.User)
        .order_by(models.User.role, models.User.username)
        .all()
    )
