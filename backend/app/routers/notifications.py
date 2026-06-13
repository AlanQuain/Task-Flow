from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("", response_model=schemas.NotificationsOut)
def list_notifications(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(models.Notification)
        .filter(models.Notification.user_id == user.id)
        .order_by(models.Notification.id.desc())
        .limit(30)
        .all()
    )
    unread = (
        db.query(models.Notification)
        .filter(models.Notification.user_id == user.id, models.Notification.read == False)  # noqa: E712
        .count()
    )
    return schemas.NotificationsOut(
        unread=unread,
        items=[schemas.NotificationOut.model_validate(n) for n in items],
    )


@router.post("/read", response_model=schemas.NotificationsOut)
def mark_read(
    payload: schemas.ReadRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(models.Notification).filter(
        models.Notification.user_id == user.id,
        models.Notification.read == False,  # noqa: E712
    )
    if payload.ids:
        q = q.filter(models.Notification.id.in_(payload.ids))
    q.update({models.Notification.read: True}, synchronize_session=False)
    db.commit()
    return list_notifications(user=user, db=db)
