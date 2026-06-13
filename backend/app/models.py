from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Role(Base):
    """可自定义的部门角色（队列）：支持增删改，由超级管理员维护。"""

    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(primary_key=True)
    # 稳定标识（创建后不变），议题/用户通过 key 引用
    key: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(20), unique=True)
    # 预设色板名：orange / sky / violet ...
    color: Mapped[str] = mapped_column(String(20), default="violet")
    # 验收角色：该角色成员才能完结议题（如 测试）
    can_complete: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    email: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    # 对外展示名称，空则回退 username
    display_name: Mapped[str] = mapped_column(String(50), default="")
    # 角色 key（roles.key）
    role: Mapped[str] = mapped_column(String(40), index=True, default="frontend")
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    # active 正常 | pending 待管理员审批 | rejected 已停用
    status: Mapped[str] = mapped_column(String(10), default="active", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)


class AppSetting(Base):
    """全局系统配置（单行 id=1）。"""

    __tablename__ = "app_settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    # 注册是否需要管理员审批
    require_approval: Mapped[bool] = mapped_column(Boolean, default=False)


class Project(Base):
    """项目：议题的业务归属（产品线/系统），支持归档，由产品角色或管理员维护。"""

    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60), unique=True)
    color: Mapped[str] = mapped_column(String(20), default="violet")
    description: Mapped[str] = mapped_column(Text, default="")
    # active 进行中 | archived 已归档
    status: Mapped[str] = mapped_column(String(10), default="active", index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)


class Milestone(Base):
    """里程碑：一次发布/迭代的容器，议题关联后可按里程碑跟踪与筛选。"""

    __tablename__ = "milestones"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(60), unique=True)
    description: Mapped[str] = mapped_column(Text, default="")
    # 发布时间（计划上线日期）
    due_date: Mapped[datetime] = mapped_column(DateTime)
    # active 进行中 | closed 已发布
    status: Mapped[str] = mapped_column(String(10), default="active", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)


class Issue(Base):
    """部门共享议题：在角色队列之间流转，类似 GitLab Issue。"""

    __tablename__ = "issues"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    # low | medium | high | urgent
    priority: Mapped[str] = mapped_column(String(10), default="medium")
    tags: Mapped[str] = mapped_column(String(255), default="")  # 逗号分隔
    # open | closed
    status: Mapped[str] = mapped_column(String(10), default="open", index=True)
    # 议题当前所在的角色队列（closed 后保留最后一站）
    current_role: Mapped[str] = mapped_column(String(20), index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    due_date: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # 计划开始时间（甘特图用，缺省回退 created_at）
    start_date: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    creator_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    assignee_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    milestone_id: Mapped[int | None] = mapped_column(
        ForeignKey("milestones.id"), nullable=True, index=True
    )
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("projects.id"), nullable=True, index=True
    )

    creator: Mapped["User"] = relationship(foreign_keys=[creator_id])
    assignee: Mapped[Optional["User"]] = relationship(foreign_keys=[assignee_id])
    milestone: Mapped[Optional["Milestone"]] = relationship()
    project: Mapped[Optional["Project"]] = relationship()
    events: Mapped[list["FlowEvent"]] = relationship(
        back_populates="issue",
        cascade="all, delete-orphan",
        # MySQL DATETIME 精度到秒，追加 id 兜底保证同秒事件顺序稳定
        order_by="(FlowEvent.created_at, FlowEvent.id)",
    )


class FlowEvent(Base):
    """议题活动记录：创建 / 流转 / 认领 / 完结 / 重开 / 评论。"""

    __tablename__ = "flow_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    issue_id: Mapped[int] = mapped_column(ForeignKey("issues.id"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    # created | transferred | assigned | claimed | completed | reopened | commented
    action: Mapped[str] = mapped_column(String(20))
    from_role: Mapped[str | None] = mapped_column(String(20), nullable=True)
    to_role: Mapped[str | None] = mapped_column(String(20), nullable=True)
    target_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    issue: Mapped["Issue"] = relationship(back_populates="events")
    actor: Mapped["User"] = relationship(foreign_keys=[actor_id])
    target_user: Mapped[Optional["User"]] = relationship(foreign_keys=[target_user_id])


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    issue_id: Mapped[int | None] = mapped_column(ForeignKey("issues.id"), nullable=True)
    # incoming | assigned | claimed | completed | commented | reopened
    type: Mapped[str] = mapped_column(String(20))
    message: Mapped[str] = mapped_column(String(255))
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)


class PasswordResetToken(Base):
    """忘记密码邮件重置令牌：只保存 token 哈希，避免数据库泄露后可直接使用。"""

    __tablename__ = "password_reset_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    user: Mapped["User"] = relationship()
