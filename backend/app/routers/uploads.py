import os
import secrets

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from .. import config, models
from ..auth import get_current_user

router = APIRouter(prefix="/api/uploads", tags=["uploads"])

ALLOWED = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
}
MAX_BYTES = 5 * 1024 * 1024  # 5MB


@router.post("")
async def upload_image(
    file: UploadFile = File(...),
    _: models.User = Depends(get_current_user),
):
    """富文本图片上传：校验类型与大小，存入上传目录，返回站内 URL。"""
    ext = ALLOWED.get(file.content_type or "")
    if ext is None:
        raise HTTPException(status_code=400, detail="仅支持 PNG / JPG / GIF / WebP 图片")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=400, detail="图片不能超过 5MB")
    os.makedirs(config.UPLOAD_DIR, exist_ok=True)
    name = f"{secrets.token_hex(16)}{ext}"
    with open(os.path.join(config.UPLOAD_DIR, name), "wb") as f:
        f.write(data)
    return {"url": f"/api/uploads/{name}"}


@router.get("/{name}")
def get_image(name: str):
    # 仅允许访问目录内、无路径穿越的文件
    if "/" in name or "\\" in name or ".." in name:
        raise HTTPException(status_code=404, detail="文件不存在")
    path = os.path.join(config.UPLOAD_DIR, name)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="文件不存在")
    return FileResponse(path)
