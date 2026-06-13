# TaskFlow Docker 打包与部署说明

本文档说明如何使用 Docker 打包、启动和维护 TaskFlow。项目使用 Docker Compose 编排三个服务：

- `db`: MySQL 8 数据库
- `backend`: FastAPI 后端
- `frontend`: Nginx 托管的 React/Vite 前端

## 目录结构

```text
TaskFlow/
├─ docker-compose.yml
├─ .env.example
├─ .dockerignore
├─ backend/
│  ├─ Dockerfile
│  └─ .dockerignore
└─ frontend/
   ├─ Dockerfile
   ├─ nginx.conf
   └─ .dockerignore
```

## 准备环境

需要安装：

- Docker 20+
- Docker Compose v2

检查命令：

```powershell
docker --version
docker compose version
```

## 首次配置

复制示例环境变量：

```powershell
Copy-Item .env.example .env
```

生产环境至少修改这些配置：

```env
SEED_DEMO_DATA=false
TASKFLOW_SECRET=请换成足够长的随机字符串
ADMIN_USERNAME=admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=请换成强密码
MYSQL_ROOT_PASSWORD=请换成强密码
MYSQL_PASSWORD=请换成强密码
FRONTEND_BASE_URL=http://你的域名或IP:8080
```

如果启用邮箱找回密码，再配置：

```env
MAIL_ENABLED=true
MAIL_HOST=smtp.example.com
MAIL_PORT=465
MAIL_AUTH=true
MAIL_FROM=notice@example.com
MAIL_USER=notice@example.com
MAIL_PASS=邮箱SMTP授权码
MAIL_SSL_ENABLE=true
MAIL_STARTTLS_ENABLE=false
PASSWORD_RESET_EXPIRE_MINUTES=30
```

For around 50 concurrent users, keep the backend database pool configurable:

```env
DB_POOL_SIZE=20
DB_MAX_OVERFLOW=30
DB_POOL_RECYCLE=3600
```

`DB_POOL_SIZE + DB_MAX_OVERFLOW` is the maximum number of database connections used by one backend process. If you later run multiple backend replicas, calculate the total against MySQL `max_connections`.

注意：`.env` 包含密钥和邮箱授权码，已经被 `.gitignore` 和 `.dockerignore` 排除，不要提交到代码仓库。

## 一键构建并启动

在项目根目录执行：

```powershell
docker compose up -d --build
```

## Linux 一键安装脚本

Linux 服务器可以直接使用项目内置脚本完成安装和启动：

```bash
chmod +x scripts/install-linux.sh
./scripts/install-linux.sh
```

脚本会执行：

- 检查 Docker 和 Docker Compose v2
- 在 Ubuntu / Debian / CentOS / RHEL / Rocky / AlmaLinux / Fedora 上尝试安装 Docker
- 如果 `.env` 不存在，从 `.env.example` 创建 `.env`
- 写入生产默认值：`SEED_DEMO_DATA=false`、`REQUIRE_APPROVAL=true`
- 自动生成 `TASKFLOW_SECRET`、MySQL 密码和初始管理员密码
- 使用 MySQL Compose 服务作为默认数据库
- 执行 `docker compose up -d --build`

如果服务器已经安装 Docker，可以跳过 Docker 安装：

```bash
./scripts/install-linux.sh --no-install-docker
```

如果只想准备环境变量，不启动容器：

```bash
./scripts/install-linux.sh --no-start
```

如果要设置邮件重置链接中的公网前端地址：

```bash
TASKFLOW_DOMAIN=https://taskflow.example.com ./scripts/install-linux.sh
```

如果之前跑过演示数据，需要清空数据卷并重新以生产模式启动：

```bash
./scripts/install-linux.sh --reset-data
```

注意：`--reset-data` 会删除 MySQL 数据卷，脚本会要求输入 `RESET` 二次确认。

启动后访问：

- 前端：http://localhost:8080
- 后端 API：http://localhost:8000
- API 文档：http://localhost:8000/docs

端口可在 `.env` 中修改：

```env
FRONTEND_PORT=8080
BACKEND_PORT=8000
MYSQL_PORT=3306
```

## 只构建镜像

```powershell
docker compose build
```

单独构建后端：

```powershell
docker compose build backend
```

单独构建前端：

```powershell
docker compose build frontend
```

## 查看运行状态

```powershell
docker compose ps
```

查看日志：

```powershell
docker compose logs -f
```

只看后端日志：

```powershell
docker compose logs -f backend
```

只看前端日志：

```powershell
docker compose logs -f frontend
```

只看数据库日志：

```powershell
docker compose logs -f db
```

## 更新代码后重新发布

拉取或修改代码后，重新构建并启动：

```powershell
docker compose up -d --build
```

如果只改了前端：

```powershell
docker compose up -d --build frontend
```

如果只改了后端：

```powershell
docker compose up -d --build backend
```

## 停止服务

停止容器但保留数据库数据：

```powershell
docker compose down
```

停止并删除数据库卷，适合从演示数据切换到干净生产数据：

```powershell
docker compose down -v
```

注意：`docker compose down -v` 会删除 MySQL 数据卷，执行前请确认已经备份数据。

## 数据持久化

Compose 中定义了两个数据卷：

- `taskflow-mysql`: MySQL 数据
- `taskflow-data`: 后端 `/data` 目录，主要用于 SQLite 或运行时文件

查看数据卷：

```powershell
docker volume ls
```

## 备份 MySQL 数据

```powershell
docker compose exec db sh -c "mysqldump -uroot -p$MYSQL_ROOT_PASSWORD $MYSQL_DATABASE" > taskflow-backup.sql
```

恢复示例：

```powershell
Get-Content taskflow-backup.sql | docker compose exec -T db mysql -uroot -p你的root密码 taskflow
```

## 生产发布建议

上线前建议确认：

- `.env` 中 `SEED_DEMO_DATA=false`
- 已修改 `TASKFLOW_SECRET`
- 已修改 `ADMIN_PASSWORD`
- 已修改 MySQL 密码
- `FRONTEND_BASE_URL` 是用户实际访问的前端地址
- 如需邮箱找回密码，`MAIL_*` 已配置完成
- 服务器防火墙只开放需要的端口
- 不把 `.env`、数据库文件、日志文件打进镜像或提交到 Git

## 常见问题

### 1. 登录页还有演示账号或测试数据

确认 `.env`：

```env
SEED_DEMO_DATA=false
```

如果之前已经用演示模式启动过，旧数据会留在 MySQL 数据卷里。需要清空数据卷后重启：

```powershell
docker compose down -v
docker compose up -d --build
```

### 2. 后端启动失败

查看日志：

```powershell
docker compose logs -f backend
```

常见原因：

- `DATABASE_URL` 配置错误
- MySQL 密码和 `DATABASE_URL` 不一致
- MySQL 容器还没有通过健康检查

### 3. 前端访问不到 API

前端容器通过 Nginx 将 `/api` 反向代理到后端服务。先检查后端健康状态：

```powershell
docker compose ps
docker compose logs -f backend
```

如果使用了外部网关或反向代理，确认代理规则保留了 `/api` 路径。

### 4. 邮件找回密码无法发送

检查：

- `MAIL_ENABLED=true`
- `MAIL_HOST`、`MAIL_PORT`、`MAIL_USER`、`MAIL_PASS` 正确
- 465 端口通常使用 `MAIL_SSL_ENABLE=true`
- 587 端口通常使用 `MAIL_STARTTLS_ENABLE=true` 且 `MAIL_SSL_ENABLE=false`
- 邮箱服务商是否要求使用 SMTP 授权码，而不是登录密码

查看后端日志：

```powershell
docker compose logs -f backend
```

### 5. 端口被占用

修改 `.env`：

```env
FRONTEND_PORT=8081
BACKEND_PORT=8001
MYSQL_PORT=3307
```

然后重新启动：

```powershell
docker compose up -d --build
```

## 镜像忽略规则

项目已经配置：

- 根目录 `.dockerignore`
- `backend/.dockerignore`
- `frontend/.dockerignore`

这些文件会排除：

- `.env` 和其他本地配置
- `node_modules`
- `dist`
- Python 虚拟环境
- 缓存目录
- 日志文件
- 本地数据库文件
- 上传目录
- IDE 配置

这样可以减小构建上下文，避免敏感信息进入镜像。
