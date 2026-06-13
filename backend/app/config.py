"""集中配置：优先读环境变量，其次 backend/.env，最后内置默认值。

容器部署时由 docker-compose 注入环境变量；本地开发可复制
backend/.env.example 为 backend/.env 按需覆盖。
"""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent

# load_dotenv 不覆盖已存在的环境变量 → 容器注入的变量优先于 .env 文件
load_dotenv(BACKEND_DIR / ".env")

# 数据库连接（SQLAlchemy URL）：
#   SQLite:     sqlite:///./taskflow.db 或 sqlite:////data/taskflow.db
#   PostgreSQL: postgresql+psycopg://user:pass@host:5432/taskflow
DATABASE_URL = os.environ.get(
    "DATABASE_URL", f"sqlite:///{(BACKEND_DIR / 'taskflow.db').as_posix()}"
)

# JWT 签名密钥（生产环境务必通过环境变量修改）
SECRET_KEY = os.environ.get("TASKFLOW_SECRET", "taskflow-dev-secret-7f3a9c1e5b8d2046")

# 系统显示名称。邮件、API 文档标题等统一从这里读取。
APP_NAME = os.environ.get("APP_NAME", "TaskFlow").strip() or "TaskFlow"

# 登录态有效期（分钟），默认 7 天
TOKEN_EXPIRE_MINUTES = int(os.environ.get("TOKEN_EXPIRE_MINUTES", str(60 * 24 * 7)))
DB_POOL_SIZE = int(os.environ.get("DB_POOL_SIZE", "20"))
DB_MAX_OVERFLOW = int(os.environ.get("DB_MAX_OVERFLOW", "30"))
DB_POOL_RECYCLE = int(os.environ.get("DB_POOL_RECYCLE", "3600"))


def _bool(name: str, default: bool) -> bool:
    v = os.environ.get(name)
    if v is None:
        return default
    return v.strip().lower() in {"1", "true", "yes", "on"}


# 是否写入演示数据（演示用户/项目/里程碑/议题）。生产环境置 false 即为干净库。
SEED_DEMO_DATA = _bool("SEED_DEMO_DATA", True)

# 注册审批的初始值（运行时可由管理员在「系统设置」中开关，存数据库）。
REQUIRE_APPROVAL_DEFAULT = _bool("REQUIRE_APPROVAL", False)

# 初始超级管理员（系统首次启动时创建，两种模式都会建，保证有人能管理）
INITIAL_ADMIN_USERNAME = os.environ.get("ADMIN_USERNAME", "admin")
INITIAL_ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@taskflow.com").strip().lower()
INITIAL_ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin123")

# 富文本图片上传目录（容器内默认数据卷 /data/uploads；本地默认 backend/uploads）
UPLOAD_DIR = os.environ.get(
    "UPLOAD_DIR",
    "/data/uploads" if os.path.isdir("/data") else str(BACKEND_DIR / "uploads"),
)

# 前端访问地址，用于生成邮件里的密码重置链接。
FRONTEND_BASE_URL = os.environ.get("FRONTEND_BASE_URL", "http://127.0.0.1:5173").rstrip("/")

# SMTP 邮件配置。密码类字段只从环境变量/本地 .env 读取，不写入示例明文。
MAIL_ENABLED = _bool("MAIL_ENABLED", False)
MAIL_HOST = os.environ.get("MAIL_HOST", "")
MAIL_PORT = int(os.environ.get("MAIL_PORT", "465"))
MAIL_AUTH = _bool("MAIL_AUTH", True)
MAIL_FROM = os.environ.get("MAIL_FROM", "")
MAIL_USER = os.environ.get("MAIL_USER", "")
MAIL_PASS = os.environ.get("MAIL_PASS", "")
MAIL_STARTTLS_ENABLE = _bool("MAIL_STARTTLS_ENABLE", False)
MAIL_SSL_ENABLE = _bool("MAIL_SSL_ENABLE", True)
MAIL_TIMEOUT = int(os.environ.get("MAIL_TIMEOUT", "0"))
MAIL_CONNECTION_TIMEOUT = int(os.environ.get("MAIL_CONNECTION_TIMEOUT", "0"))
PASSWORD_RESET_EXPIRE_MINUTES = int(os.environ.get("PASSWORD_RESET_EXPIRE_MINUTES", "30"))
