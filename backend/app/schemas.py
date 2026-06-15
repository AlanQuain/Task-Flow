from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

VALID_PRIORITIES = {"low", "medium", "high", "urgent"}
# 预设色板（与前端 COLOR_THEMES 对应）
VALID_ROLE_COLORS = {
    "orange", "amber", "lime", "emerald", "teal", "sky",
    "blue", "indigo", "violet", "fuchsia", "rose", "slate",
}


# ---------- roles ----------

class RoleInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    key: str
    name: str
    color: str
    can_complete: bool = False
    position: int
    member_count: int = 0
    open_count: int = 0


class RoleCreate(BaseModel):
    name: str = Field(min_length=1, max_length=20)
    color: str = "violet"
    can_complete: bool = False

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("角色名称不能为空")
        return v

    @field_validator("color")
    @classmethod
    def check_color(cls, v: str) -> str:
        if v not in VALID_ROLE_COLORS:
            raise ValueError("无效的颜色")
        return v


class RoleUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=20)
    color: str | None = None
    can_complete: bool | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip()
        if not v:
            raise ValueError("角色名称不能为空")
        return v

    @field_validator("color")
    @classmethod
    def check_color(cls, v: str | None) -> str | None:
        if v is not None and v not in VALID_ROLE_COLORS:
            raise ValueError("无效的颜色")
        return v


# ---------- projects ----------

class ProjectBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    color: str
    status: str


class ProjectInfo(ProjectBrief):
    description: str
    created_at: datetime
    total: int = 0
    open: int = 0
    closed: int = 0


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    color: str = "violet"
    description: str = Field(default="", max_length=500)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("项目名称不能为空")
        return v

    @field_validator("color")
    @classmethod
    def check_color(cls, v: str) -> str:
        if v not in VALID_ROLE_COLORS:
            raise ValueError("无效的颜色")
        return v


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    color: str | None = None
    description: str | None = Field(default=None, max_length=500)
    status: str | None = None

    @field_validator("color")
    @classmethod
    def check_color(cls, v: str | None) -> str | None:
        if v is not None and v not in VALID_ROLE_COLORS:
            raise ValueError("无效的颜色")
        return v

    @field_validator("status")
    @classmethod
    def check_status(cls, v: str | None) -> str | None:
        if v is not None and v not in {"active", "archived"}:
            raise ValueError("无效的项目状态")
        return v


# ---------- milestones ----------

class MilestoneBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    due_date: datetime
    status: str


class MilestoneInfo(MilestoneBrief):
    description: str
    created_at: datetime
    total: int = 0
    closed: int = 0


class MilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    description: str = Field(default="", max_length=500)
    due_date: datetime

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("里程碑名称不能为空")
        return v


class MilestoneUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=60)
    description: str | None = Field(default=None, max_length=500)
    due_date: datetime | None = None
    status: str | None = None

    @field_validator("status")
    @classmethod
    def check_status(cls, v: str | None) -> str | None:
        if v is not None and v not in {"active", "closed"}:
            raise ValueError("无效的里程碑状态")
        return v


# ---------- auth / users ----------

class UserCreate(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=6, max_length=128)
    role: str = "frontend"

    @field_validator("username")
    @classmethod
    def strip_username(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("用户名不能为空")
        return v

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("邮箱格式不正确")
        return v


class AdminUserCreate(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=6, max_length=128)
    display_name: str = Field(default="", max_length=50)
    role: str = "frontend"
    is_admin: bool = False
    status: str = "active"

    @field_validator("username")
    @classmethod
    def strip_username(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("用户名不能为空")
        return v

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("邮箱格式不正确")
        return v

    @field_validator("display_name")
    @classmethod
    def strip_display_name(cls, v: str) -> str:
        return v.strip()

    @field_validator("status")
    @classmethod
    def check_status(cls, v: str) -> str:
        if v not in {"active", "pending", "rejected"}:
            raise ValueError("无效的账号状态")
        return v


class AdminUserUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=2, max_length=50)
    email: str | None = Field(default=None, min_length=3, max_length=120)
    display_name: str | None = Field(default=None, max_length=50)
    role: str | None = None
    is_admin: bool | None = None
    status: str | None = None

    @field_validator("username")
    @classmethod
    def strip_username(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip()
        if not v:
            raise ValueError("用户名不能为空")
        return v

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("邮箱格式不正确")
        return v

    @field_validator("display_name")
    @classmethod
    def strip_display_name(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else v

    @field_validator("status")
    @classmethod
    def check_status(cls, v: str | None) -> str | None:
        if v is not None and v not in {"active", "pending", "rejected"}:
            raise ValueError("无效的账号状态")
        return v


class AdminPasswordReset(BaseModel):
    new_password: str = Field(min_length=6, max_length=128)


class MessageOut(BaseModel):
    message: str


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=120)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("邮箱格式不正确")
        return v


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=6, max_length=128)


class UserLogin(BaseModel):
    account: str
    password: str


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=50)
    role: str | None = None
    new_password: str | None = Field(default=None, min_length=6, max_length=128)
    current_password: str | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    display_name: str
    role: str
    is_admin: bool
    status: str


class AdminUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    display_name: str
    role: str
    is_admin: bool
    status: str
    created_at: datetime


class AdminUsersPage(BaseModel):
    items: list[AdminUserOut]
    total: int
    page: int
    page_size: int
    pending_count: int


class RegisterOut(BaseModel):
    pending: bool
    message: str
    access_token: str | None = None
    token_type: str = "bearer"
    user: UserOut | None = None


class SettingsOut(BaseModel):
    require_approval: bool


class SettingsUpdate(BaseModel):
    require_approval: bool


class PublicConfigOut(BaseModel):
    demo_mode: bool
    require_approval: bool


class UserBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    display_name: str
    role: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- issues ----------

def _normalize_tags(tags: list[str]) -> list[str]:
    seen: list[str] = []
    for t in tags:
        t = t.strip().replace(",", "")
        if t and t not in seen:
            seen.append(t)
    return seen[:10]


class IssueCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=100000)
    priority: str = "medium"
    tags: list[str] = []
    due_date: datetime | None = None
    start_date: datetime | None = None
    role: str  # 初始角色队列 key
    assignee_id: int | None = None
    milestone_id: int | None = None
    project_id: int | None = None

    @field_validator("priority")
    @classmethod
    def check_priority(cls, v: str) -> str:
        if v not in VALID_PRIORITIES:
            raise ValueError("无效的优先级")
        return v

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, v: list[str]) -> list[str]:
        return _normalize_tags(v)


class IssueUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=100000)
    priority: str | None = None
    tags: list[str] | None = None
    due_date: datetime | None = None
    start_date: datetime | None = None
    milestone_id: int | None = None
    project_id: int | None = None

    @field_validator("priority")
    @classmethod
    def check_priority(cls, v: str | None) -> str | None:
        if v is not None and v not in VALID_PRIORITIES:
            raise ValueError("无效的优先级")
        return v

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, v: list[str] | None) -> list[str] | None:
        return _normalize_tags(v) if v is not None else None


class TransferRequest(BaseModel):
    role: str
    assignee_id: int | None = None
    note: str = Field(default="", max_length=1000)


class CompleteRequest(BaseModel):
    note: str = Field(default="", max_length=1000)


class CommentRequest(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class MoveRequest(BaseModel):
    index: int = 0


class IssueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    priority: str
    tags: list[str]
    status: str
    current_role: str
    position: int
    due_date: datetime | None
    start_date: datetime | None
    created_at: datetime
    completed_at: datetime | None
    creator: UserBrief
    assignee: UserBrief | None
    milestone: MilestoneBrief | None
    project: ProjectBrief | None

    @field_validator("tags", mode="before")
    @classmethod
    def split_tags(cls, v):
        if isinstance(v, str):
            return [t.strip() for t in v.split(",") if t.strip()]
        return v


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    action: str
    note: str
    from_role: str | None
    to_role: str | None
    actor: UserBrief
    target_user: UserBrief | None
    created_at: datetime


class IssueDetail(IssueOut):
    events: list[EventOut]


# ---------- notifications ----------

class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    message: str
    read: bool
    issue_id: int | None
    created_at: datetime


class NotificationsOut(BaseModel):
    unread: int
    items: list[NotificationOut]


class ReadRequest(BaseModel):
    ids: list[int] | None = None  # None = 全部已读


# ---------- stats ----------

class TrendPoint(BaseModel):
    date: str
    completed: int
    created: int


class PriorityCount(BaseModel):
    priority: str
    count: int


class RoleCount(BaseModel):
    role: str
    name: str
    color: str
    count: int


class ProjectCount(BaseModel):
    project: str
    name: str
    color: str
    count: int


class StatsOut(BaseModel):
    total: int
    open: int
    closed: int
    completion_rate: float
    overdue: int
    due_today: int
    priority_distribution: list[PriorityCount]
    role_distribution: list[RoleCount]
    project_distribution: list[ProjectCount]
    daily_trend: list[TrendPoint]


# ---------- 管理看板（仅管理员） ----------

class AdminProjectStat(BaseModel):
    id: int
    name: str
    color: str
    status: str
    total: int
    open: int
    closed: int
    overdue: int
    participants: int
    total_days: float
    avg_days: float


class AdminMemberStat(BaseModel):
    id: int
    name: str
    role: str
    assigned: int      # 负责的议题数
    participated: int  # 参与（创建/流转/评论）的议题数
    closed: int        # 负责且已完结
    overdue: int       # 负责的逾期议题数
    work_days: float   # 负责议题累计工时（天）
    work_hours: float  # 负责议题累计工时（小时）


class AdminProjectDetail(BaseModel):
    id: int
    name: str
    color: str
    status: str
    total: int
    open: int
    closed: int
    overdue: int
    overdue_rate: float       # 逾期率（%）
    avg_overdue_days: float   # 平均延期天数（仅逾期议题）
    total_days: float
    avg_days: float
    participants: int
    members: list[AdminMemberStat]


class AdminMilestoneStat(BaseModel):
    title: str
    status: str
    total: int
    closed: int
    total_days: float
    avg_days: float


class AdminTagStat(BaseModel):
    tag: str
    count: int
    total_days: float
    avg_days: float


class AdminStatsOut(BaseModel):
    members: int
    active_projects: int
    avg_cycle_days: float
    total_invested_days: float
    projects: list[AdminProjectStat]
    milestones: list[AdminMilestoneStat]
    tags: list[AdminTagStat]
