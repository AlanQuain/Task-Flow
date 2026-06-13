# syntax=docker/dockerfile:1.7

ARG PYTHON_BASE_IMAGE=python:3.11-slim
FROM ${PYTHON_BASE_IMAGE}

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

ARG PIP_INDEX_URL=https://pypi.org/simple

COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install -i "${PIP_INDEX_URL}" -r requirements.txt

COPY app ./app

# SQLite 默认落在数据卷 /data，可通过 DATABASE_URL 覆盖（含切换 PostgreSQL）
ENV DATABASE_URL=sqlite:////data/taskflow.db
VOLUME ["/data"]

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
