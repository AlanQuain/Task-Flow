import os

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import DATABASE_URL, DB_MAX_OVERFLOW, DB_POOL_RECYCLE, DB_POOL_SIZE

url = make_url(DATABASE_URL)
connect_args: dict = {}
engine_kwargs: dict = {}

if url.drivername.startswith("sqlite"):
    connect_args["check_same_thread"] = False
    # 确保 SQLite 文件所在目录存在（如容器内的 /data）
    path = DATABASE_URL.split("///", 1)[-1]
    if path and path != ":memory:":
        parent = os.path.dirname(path)
        if parent:
            os.makedirs(parent, exist_ok=True)
else:
    # MySQL / PostgreSQL 等服务型数据库：连接池保活，跨过服务端空闲断连
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_recycle"] = DB_POOL_RECYCLE
    engine_kwargs["pool_size"] = DB_POOL_SIZE
    engine_kwargs["max_overflow"] = DB_MAX_OVERFLOW


def _ensure_mysql_database(target) -> None:
    """目标库不存在时自动创建（utf8mb4），首次启动免手工建库。

    Docker 部署下库由 MySQL 镜像预建，这里直接连通即返回；
    本地连自有 MySQL（账号需有 CREATE 权限）时会自动补建。
    """
    try:
        probe = create_engine(target, pool_pre_ping=True)
        with probe.connect():
            pass
        probe.dispose()
        return
    except OperationalError as exc:
        if "Unknown database" not in str(exc):
            raise RuntimeError(
                f"无法连接 MySQL（{target.host}:{target.port}）。"
                f"请确认服务已启动（可用 `docker compose up -d db`）且 DATABASE_URL 正确。原始错误：{exc}"
            ) from exc

    server_url = target.set(database=None)
    tmp = create_engine(server_url)
    with tmp.connect() as conn:
        conn.execute(
            text(
                f"CREATE DATABASE IF NOT EXISTS `{target.database}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
        )
        conn.commit()
    tmp.dispose()


if url.drivername.startswith("mysql"):
    _ensure_mysql_database(url)

engine = create_engine(DATABASE_URL, connect_args=connect_args, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
