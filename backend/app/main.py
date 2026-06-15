from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .database import Base, SessionLocal, engine
from .routers import (
    admin,
    auth_routes,
    issues,
    milestones,
    notifications,
    projects,
    roles,
    stats,
    uploads,
    users,
)
from .seed import ensure_demo_data


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        ensure_demo_data(db)
    yield


app = FastAPI(title=f"{config.APP_NAME} API", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    # Desktop clients and LAN deployments may originate from tauri.localhost,
    # tauri://localhost, or a server IP/domain. Echo any Origin by default so
    # portable clients can connect to a configured backend without CORS blocks.
    allow_origin_regex=r".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-TaskFlow-Token"],
)

app.include_router(auth_routes.router)
app.include_router(roles.router)
app.include_router(users.router)
app.include_router(admin.router)
app.include_router(projects.router)
app.include_router(milestones.router)
app.include_router(issues.router)
app.include_router(notifications.router)
app.include_router(stats.router)
app.include_router(uploads.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": f"{config.APP_NAME} API"}
