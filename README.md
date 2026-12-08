# ⚡ TaskFlow · 部门议题流转看板

[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)

一个面向**部门协作**的议题流转系统（GitLab Issue 式工作流）：议题在产品 → UI → 前端/后端/算法 → 测试之间流转，每个角色聚焦自己的队列，交接有说明、进展有提醒、全程可追溯。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18 + TypeScript + Vite、Tailwind CSS、@dnd-kit（拖拽）、Recharts（图表）、react-router-dom |
| 后端 | Python FastAPI + Uvicorn |
| 数据库 | **MySQL 8（utf8mb4）** + SQLAlchemy 2.0（连接串可配置，SQLite/PostgreSQL 亦可） |
| 鉴权 | JWT（python-jose + passlib/bcrypt） |

## 核心概念

- **项目（可管理/可归档）**：议题的业务归属，看板/甘特图/统计均可按项目切分；产品角色与管理员可增删改、归档结项（删除只解除关联）
- **角色（可自定义）**：默认提供 产品 / UI 设计 / 前端 / 后端 / 算法 / 测试 六个队列，**超级管理员可在「角色管理」中新增、改名、换色、删除**（有成员或在办议题的角色受保护不可删）
- **验收角色**：完结议题是验收动作，**只有验收角色（默认为测试）和超级管理员能执行**；其他角色在详情页只会看到"由测试验收完结"的提示。哪些角色有验收权可在「角色管理」中按角色开关
- **里程碑**：承载一次发布/迭代（名称 + **发布时间** + 进行中/已发布状态），议题可关联里程碑；看板与已完结列均可按里程碑筛选；「里程碑管理」（产品角色与管理员）提供 GitLab 式进度条、发布倒计时与逾期提示
- **Scoped 标签**：内置 `类型`（需求/缺陷/优化/技术债/文档/安全/体验/重构/调研）、`严重度`（S1-阻断~S4-轻微）、`模块`（登录鉴权/看板/消息通知/数据报表/权限/搜索/设置/基础组件）、`验证`（待验证/已自测/已联调/已回归/已验收/验证不通过）、`来源`（线上问题/客户反馈/内部发现/评审产出/竞品分析/数据分析/合规要求）、`平台`（Web/移动端/小程序/桌面端/服务端/算法侧/数据侧/基础设施）六组规范标签（GitLab Scoped Labels 风格，双色胶囊渲染）；**新建议题时输入 `分类::取值`（如 `平台::Web`）即可创建分类标签**（标签区有语法说明），自由标签共存
- **账号与权限**：注册 / 登录 / 退出（JWT）；超级管理员在「系统设置」中开关**注册审批**——开启后新注册账号需管理员通过才能登录；可审批 / 停用 / 删除成员
- **生产/演示双模式（.env 开关）**：`SEED_DEMO_DATA=false` 即为干净生产库（无演示数据、登录页隐藏一键演示账号、走正式注册登录）；`true` 则预置整套演示数据便于体验
- **超级管理员**：负责角色/项目/里程碑管理，可删除任何议题、可完结议题，也能像普通成员一样参与协作
- **议题（Issue）**：部门共享，任意时刻属于某个角色队列，可指派负责人或留待认领
- **流转（Transfer)**：完成自己的环节后把议题交给下一个角色，附交接说明；也可以直接把卡片**拖到目标角色列**触发流转
- **活动时间线**：创建 / 流转 / 认领 / 评论 / 完结 / 重开全部留痕，类似 GitLab Issue

## 功能清单

- **团队看板**：按角色分列，**默认全部展开**，可随手折叠成细条聚焦自己的队列；**列高随内容自适应**（有多少展示多少，页面整体滚动）；**「已完结」作为看板末列**（默认折叠细条，展开后**每页 10 条分页浏览**，随筛选联动）；议题流转到你的角色时自动展开你的队列 + 卡片高亮脉冲
- **全局项目选择器**：顶栏（消息铃铛旁）的项目下拉——默认「全部项目」，选中某项目后**团队看板 / 甘特图 / 我的任务全局只显示该项目**，且**新建议题自动默认归属该项目**；选择持久化到本地。归档项目在选项中带「已归档」标记
- **甘特图（管理员）**：全部议题的时间轴视图，**分组维度可切换：整体 / 项目 / 里程碑 / 负责人 / 角色 / 标签**；**时间刻度时 / 日 / 周 / 月 / 年五档 + 缩放 10%–300%**（小时刻度随放大自适应加密，最细 **10 分钟** 一格，拖拽吸附 10 分钟）；虚线网格线对齐、当前时刻竖线、里程碑发布旗标；条形按状态着色（进行中紫 / 已逾期红 / 已完结绿）；**直接拖动条形改起止时间、拖左右边缘伸缩，拖拽时显示原计划虚线幽灵条 + 调整后实心条 + 带日期(时分)角标的虚线参考线，松手即落库**（已完结锁定）；**已归档项目议题默认隐藏，通过顶栏选中该项目即可查看**；点击条形直达详情
- **管理看板（管理员）**：面向高层的投入与交付分析——顶部摘要（成员数 / 在办项目 / 平均交付周期 / 累计投入人·天）；项目投入表（累计耗时 / 平均交付 / **参与人数** / **逾期数** / 完结率），**点击项目行下钻**：项目延期分析（逾期数 / 逾期率 / 平均延期天数）+ **成员工时明细**（每人负责/参与议题数、完结数、逾期数、累计工时按天与小时）；**里程碑按天耗时**柱图、**标签耗时 Top 10** 柱图
- **统一交互体验**：项目 / 里程碑 / 负责人 / 优先级 / 标签 / 状态等下拉统一为精致下拉组件（颜色圆点、动画、暗色适配），日期输入带日历图标与聚焦高亮，必填项标注红色 `*`
- **待认领强化**：待认领卡片琥珀色高亮 + 列头「N 待认领」计数；本队列有待认领议题时页面顶部出现横幅提醒尽快领取，卡面直接提供「立即认领」按钮
- **议题流转**：流转对话框（目标角色 + 可选负责人 + 交接说明）、认领、完结、重新打开、评论（**输入 @ 弹出成员选择器，被提及者收到专属提醒**）
- **我的任务**：「指派给我 / 我创建的 / 我参与的」三个视图，行内快捷流转/完结
- **个人中心**：点击右上角头像进入，可修改**显示名称**（贯穿看板、指派下拉、协作消息）、更换角色、修改密码
- **消息提醒（只与自己相关）**：指派给你、@提到你、你创建/负责的议题被认领、流转、评论、完结时才提醒（GitLab participating 级别）；**未指派议题进入队列不再全组广播**，由看板横幅 + 15s 轮询负责发现；铃铛角标 + 浏览器标题未读数，点击提醒直达议题详情
- **看板交互**：列内拖拽排序（乐观更新 + 服务端对账）、跨列拖拽=流转、搜索 / 优先级 / 标签 / **项目** / **里程碑** / 只看我负责的组合筛选（含已完结列）
- **数据面板（管理员）**：完结率环形图、各角色在办负载、各项目在办负载、优先级分布、近 14 天完结趋势
- **视图可见性**：团队看板、我的任务全员可用；**甘特图 / 数据面板 / 管理看板为高层视图，仅超级管理员可见**（导航隐藏 + 路由守卫 + 后端 403 三重收口）
- **主题切换**：暗色 / 亮色模式，跟随系统偏好并持久化
- **示例数据**：6 个角色演示账号 + 超级管理员 + 2 个项目 + 3 个里程碑 + 18 个带完整流转历史与规范标签的议题

## 快速开始

### 方式一：Docker（推荐部署）

需要 Docker 20+ 与 Docker Compose v2。数据库等配置集中在根目录 **`.env`** 文件：

```powershell
# 1. 按需修改 .env（MySQL 账号密码 / JWT 密钥 / 端口映射）
# 2. 构建并启动（MySQL + 后端 + 前端 三个服务）
docker compose up -d --build
```

启动后访问 **http://localhost:8080**（端口由 `.env` 中 `FRONTEND_PORT` 决定），API 文档在 http://localhost:8000/docs。

这套 Docker 部署就是 Web 端的服务器部署方式：服务器会在构建阶段编译前端静态资源，然后用 Nginx 提供 Web 页面；后端由 FastAPI 容器提供 API；MySQL 容器保存数据。对外开放 `FRONTEND_PORT` 给用户访问即可，后端端口可按需只在内网开放。

`.env` 可配置项：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` / `MYSQL_USER` / `MYSQL_PASSWORD` / `MYSQL_DATABASE` | taskflow 系列 | MySQL 容器初始化账号，数据存于数据卷 `taskflow-mysql`，容器重建数据不丢 |
| `MYSQL_PORT` | `3306` | MySQL 暴露到宿主机的端口（本地开发后端连它） |
| `DATABASE_URL` | `mysql+pymysql://taskflow:taskflow123@db:3306/taskflow?charset=utf8mb4` | 后端 SQLAlchemy 连接串；可改回 SQLite 或指向外部 MySQL |
| `SEED_DEMO_DATA` | `true` | **生产置 `false`**：库内只建系统角色 + 初始管理员，登录页隐藏演示账号；`true` 预置演示数据。切换后需重建库清空旧数据（`docker compose down -v`） |
| `REQUIRE_APPROVAL` | `false` | 注册审批初始值（管理员可在「系统设置」中实时改）。`true` 注册需审批，`false` 注册即用 |
| `ADMIN_USERNAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | admin 系列 | 初始超级管理员，系统首启自动创建（两种模式都建） |
| `TASKFLOW_SECRET` | （示例值） | JWT 签名密钥，**生产环境务必修改** |
| `TOKEN_EXPIRE_MINUTES` | `10080` | 登录态有效期（7 天） |
| `FRONTEND_PORT` / `BACKEND_PORT` | `8080` / `8000` | 宿主机端口映射 |

### 上生产（正式使用）

```powershell
# 1. 编辑 .env：SEED_DEMO_DATA=false，修改 ADMIN_* 与 TASKFLOW_SECRET，按需 REQUIRE_APPROVAL=true
# 2. 全新启动（如此前跑过演示，先清空数据卷）
docker compose down -v
docker compose up -d --build
```
启动后用 `.env` 里配置的管理员账号登录，到「系统设置」按需开启注册审批，成员即可自助注册、由管理员审批后使用。

常用命令：`docker compose logs -f`（看日志）、`docker compose down`（停止）、`docker compose down -v`（停止并清空 MySQL 数据卷，下次启动重新生成演示数据）。

> 架构：MySQL 8（utf8mb4，带健康检查）→ 后端等数据库健康后启动并自动建表/种子 → 前端 Nginx 等后端健康后启动（静态资源 + `/api` 反代）。

### 方式二：本地开发

需要 Python 3.10+、Node.js 18+，以及一个 MySQL（最省事的方式是用本仓库的数据库容器）：

```powershell
# 终端 0：启动 MySQL（首次自动初始化账号与库）
docker compose up -d db

# 终端 1：后端（自动建 venv + 装依赖，跑在 8000 端口，自动建表+种子）
.\start-backend.ps1

# 终端 2：前端（自动 npm install，跑在 5173 端口）
.\start-frontend.ps1
```

> cmd 用户可改用 `start-backend.bat` / `start-frontend.bat`。

启动后访问 **http://localhost:5173**。本地数据库连接在 `backend/.env` 中配置（默认连 `127.0.0.1:3306` 的容器 MySQL；改成你自己的 MySQL 实例或 SQLite 也可以，见 `backend/.env.example`）。目标库不存在时后端会自动按 utf8mb4 创建（账号需有建库权限）。

### 方式三：桌面客户端

本仓库已内置 Tauri 2 桌面壳，客户端界面与 `frontend/` Web 前端保持同一套代码。桌面客户端只包含前端壳，业务数据仍由 FastAPI 后端和 MySQL 提供；分发给其他电脑使用时，需要保证客户端能访问对应后端地址。

桌面客户端默认连接：

```text
http://127.0.0.1:8000
```

默认值写在 `frontend/src/api.ts`：

```ts
const DESKTOP_API_BASE_URL = 'http://127.0.0.1:8000'
```

更推荐在构建时通过 `VITE_API_BASE_URL` 指定后端地址，这样不用改源码。例如后端部署在 `http://192.168.1.10:8000`：

```powershell
# Windows PowerShell
cd frontend
$env:VITE_API_BASE_URL="http://192.168.1.10:8000"
npm run tauri -- build
```

```bash
# Linux / macOS
cd frontend
VITE_API_BASE_URL=http://192.168.1.10:8000 npm run tauri -- build
```

桌面客户端启动时还会读取 `TaskFlow.config.json`。配置文件优先级高于构建时写入的 `VITE_API_BASE_URL`：

1. 当前工作目录下的 `TaskFlow.config.json`
2. 程序可执行文件同目录下的 `TaskFlow.config.json`
3. 系统用户配置目录下的 `TaskFlow.config.json`
4. 构建时的 `VITE_API_BASE_URL`
5. 默认值 `http://127.0.0.1:8000`

配置文件内容：

```json
{
  "api_base_url": "http://127.0.0.1:8000"
}
```

如果没有找到配置文件，客户端会自动在用户配置目录创建默认配置。三端默认用户配置目录如下：

| 平台 | 用户配置文件路径 |
| --- | --- |
| Windows | `%APPDATA%\TaskFlow\TaskFlow.config.json` |
| Linux | `~/.config/TaskFlow/TaskFlow.config.json` |
| macOS | `~/Library/Application Support/TaskFlow/TaskFlow.config.json` |

把 `api_base_url` 改成后端 API 地址后，重启客户端即可生效。地址填写主机和端口即可，不要带 `/api`。如果没有写协议，客户端会自动按 `http://` 处理，例如 `192.168.2.80:8000` 会自动转换为 `http://192.168.2.80:8000`。

```json
{
  "api_base_url": "http://192.168.1.10:8000"
}
```

也可以直接写：

```json
{
  "api_base_url": "192.168.2.80:8000"
}
```

如果客户端连不上远程后端，请先确认服务器的 `8000` 端口能从客户端电脑访问，例如浏览器打开：

```text
http://192.168.2.80:8000/api/health
```

如果这个健康检查能打开，但客户端仍提示无法连接，通常是后端版本较旧、没有放行桌面客户端的跨域请求。请更新并重新部署本仓库的后端；当前后端默认会回显允许桌面端和内网 Web 端的 `Origin`，避免 `tauri.localhost` 或局域网 IP 被 CORS 拦截。

开发运行：

```powershell
# 终端 1：启动后端
.\start-backend.ps1

# 终端 2：启动桌面客户端
cd frontend
npm install
npm run tauri -- dev
```

打包安装包：

```powershell
cd frontend
npm install
npm run tauri -- build
```

产物位于 `src-tauri/target/release/bundle/`。本地构建时，Linux 会生成 `.deb` / `.rpm` / `.AppImage`，Windows 可生成安装包并额外制作免安装 zip，macOS 会生成 `.app` / `.dmg`。

#### Windows 免安装版

GitHub Release 中提供的 Windows 包是免安装 zip：

```text
TaskFlow_1.1.0_x64_portable.zip
```

用户下载后：

1. 解压 zip
2. 按需修改同目录的 `TaskFlow.config.json`
3. 双击 `TaskFlow.exe`
4. 登录使用

Windows portable zip 会自带 `TaskFlow.config.json`，通常直接改这个文件即可：

```json
{
  "api_base_url": "http://127.0.0.1:8000"
}
```

把 `api_base_url` 改成你的后端 API 地址即可，例如：

```json
{
  "api_base_url": "http://192.168.1.10:8000"
}
```

也支持省略协议：

```json
{
  "api_base_url": "192.168.2.80:8000"
}
```

客户端启动时会优先读取 `TaskFlow.exe` 同目录的 `TaskFlow.config.json`；如果文件不存在，会自动创建默认配置。修改配置后需要重新启动客户端才会生效。

正式发布的 Windows 客户端使用 GUI 子系统启动，不会弹出控制台黑窗口。若后端不是本机，需要在发布前用 `VITE_API_BASE_URL` 打包为正确的后端地址。

#### Linux / macOS 客户端配置

Linux 和 macOS 客户端同样支持 `TaskFlow.config.json`。首次启动如果没有找到配置文件，会自动创建到用户配置目录：

```text
Linux: ~/.config/TaskFlow/TaskFlow.config.json
macOS: ~/Library/Application Support/TaskFlow/TaskFlow.config.json
```

也可以把 `TaskFlow.config.json` 放到启动命令的当前目录，或者放到可执行文件同目录。读取优先级见上文“桌面客户端”说明。

#### GitHub Actions 自动打包发布

仓库已配置 `.github/workflows/release-desktop.yml`。推送版本标签后会自动构建三端并上传到 GitHub Releases：

| 平台 | Release 产物 |
| --- | --- |
| Linux | `.deb` / `.rpm` / `.AppImage` |
| Windows | `TaskFlow_<版本>_x64_portable.zip`（免安装，解压直接运行 `TaskFlow.exe`） |
| macOS | `.dmg` |

发布新版本示例：

```bash
git tag -a v1.1.0 -m "TaskFlow 1.1.0"
git push origin main
git push origin v1.1.0
```

如果需要通过 GitHub Actions 手动打包，并指定远程后端地址：

1. 打开 GitHub 仓库的 **Actions** 页面
2. 选择 **Release Desktop Clients**
3. 点击 **Run workflow**
4. 在 `api_base_url` 填入后端地址，例如 `http://192.168.1.10:8000`
5. 运行完成后，在 **Artifacts** 下载临时产物；正式 Release 仍建议通过 tag 触发

### 演示账号

| 角色 | 姓名 | 邮箱 | 密码 |
| --- | --- | --- | --- |
| 产品 | 张小芸 | product@taskflow.com | demo123 |
| UI 设计 | 林小柒 | ui@taskflow.com | demo123 |
| **前端（推荐先体验）** | 陈小航 | frontend@taskflow.com | demo123 |
| 后端 | 王小宇 | backend@taskflow.com | demo123 |
| 算法 | 李小琪 | algorithm@taskflow.com | demo123 |
| 测试 | 赵小敏 | test@taskflow.com | demo123 |
| **超级管理员** | admin | admin@taskflow.com | **admin123** |

登录页提供一键登录。**体验协作提醒**：开两个浏览器（或普通+无痕），分别登录产品和前端，用产品创建议题流转到前端，前端页面十几秒内会收到铃铛提醒并自动刷新看板。**体验角色管理**：用超级管理员登录，右上角「角色管理」可增删改角色队列。

## 项目结构

```
TaskFlow/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI 入口（CORS、路由注册、种子数据）
│   │   ├── database.py          # SQLAlchemy 引擎与会话
│   │   ├── models.py            # User / Issue / FlowEvent / Notification
│   │   ├── schemas.py           # Pydantic 模型与角色常量
│   │   ├── auth.py              # 密码哈希 + JWT
│   │   ├── seed.py              # 6 角色账号 + 演示议题故事线
│   │   └── routers/
│   │       ├── auth_routes.py   # 注册(带角色) / 登录 / 当前用户
│   │       ├── users.py         # 部门成员列表
│   │       ├── issues.py        # 议题 CRUD + 流转/认领/完结/重开/评论/排序
│   │       ├── notifications.py # 消息提醒列表 / 已读
│   │       └── stats.py         # 团队统计
│   ├── requirements.txt
│   └── verify_api.py            # API 端到端验证脚本（44 项断言）
├── frontend/
│   ├── src/
│   │   ├── api.ts / types.ts / utils.ts
│   │   ├── context/             # Auth / Theme / Toast / Notification(轮询)
│   │   ├── components/
│   │   │   ├── Layout.tsx           # 顶栏 + 铃铛 + 角色徽章
│   │   │   ├── NotificationBell.tsx # 提醒面板
│   │   │   ├── IssueModal.tsx       # 新建/编辑议题
│   │   │   ├── TransferDialog.tsx   # 流转/重开对话框
│   │   │   ├── IssueDetail.tsx      # 议题详情 + 活动时间线 + 评论
│   │   │   └── board/               # TeamBoard / RoleColumn / IssueCard
│   │   └── pages/               # Login / TeamBoard / MyTasks / Dashboard
│   └── smoke.cjs                # 双账号浏览器协作冒烟测试（19 项断言）
├── LICENSE                      # Apache License 2.0 协议全文
├── NOTICE                       # 版权与署名声明
├── start-backend.ps1 / .bat
└── start-frontend.ps1 / .bat
```

## API 摘要

后端启动后可在 http://127.0.0.1:8000/docs 查看交互式文档。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/register` | 注册（审批开启时返回待审批，不发 token） |
| POST | `/api/auth/login` | 登录（校验账号状态：待审批/已停用拒绝） |
| GET | `/api/auth/public-config` | 公开配置（演示模式 / 是否需审批，登录页用） |
| GET / PUT | `/api/admin/settings` | 读取/修改注册审批开关（仅管理员） |
| GET | `/api/admin/users` | 成员列表含状态（仅管理员） |
| POST | `/api/admin/users/{id}/approve` `/reject` · DELETE | 审批通过 / 停用 / 删除成员（仅管理员） |
| PUT | `/api/auth/profile` | 个人中心：显示名称 / 换角色 / 改密码 |
| GET | `/api/roles` | 角色列表（公开，含成员数与在办数） |
| POST / PUT / DELETE | `/api/roles[/{key}]` | 角色增删改（仅超级管理员） |
| GET | `/api/milestones` | 里程碑列表（含进度 closed/total） |
| POST / PUT / DELETE | `/api/milestones[/{id}]` | 里程碑增删改/发布（产品角色或管理员；删除仅解除关联） |
| GET | `/api/projects` | 项目列表（含 open/closed 进度） |
| POST / PUT / DELETE | `/api/projects[/{id}]` | 项目增删改/归档（产品角色或管理员；删除仅解除关联） |
| GET | `/api/users` | 部门成员列表 |
| GET | `/api/issues` | 议题列表（status/role/assignee=me/creator=me/participated/search/priority/tag/**milestone**） |
| POST | `/api/issues` | 创建议题（指定初始角色队列，可指派） |
| GET | `/api/issues/{id}` | 议题详情（含活动时间线） |
| PUT / DELETE | `/api/issues/{id}` | 编辑 / 删除（创建人或管理员） |
| POST | `/api/issues/{id}/transfer` | 流转到目标角色（可指派 + 交接说明） |
| POST | `/api/issues/{id}/claim` | 认领（仅当前队列角色成员） |
| POST | `/api/issues/{id}/complete` | 完结（通知所有参与者） |
| POST | `/api/issues/{id}/reopen` | 重新打开并流转 |
| POST | `/api/issues/{id}/comments` | 评论 |
| POST | `/api/issues/{id}/move` | 列内拖拽排序 |
| GET | `/api/notifications` | 消息提醒（未读数 + 最近 30 条） |
| POST | `/api/notifications/read` | 标记已读（指定 ids 或全部） |
| GET | `/api/stats` | 数据面板统计（**仅管理员**） |
| GET | `/api/stats/admin` | 管理看板：项目/里程碑/标签耗时与投入分析（**仅管理员**） |
| GET | `/api/stats/admin/project/{id}` | 项目下钻：成员工时明细 + 延期分析（**仅管理员**） |

## 设计说明

- **提醒触达规则（GitLab participating 级别）**：只提醒与议题直接相关的人——被指派、被 @、创建人跟踪进展（流转/认领/完结/评论）、原负责人被转走时知会；**未指派议题进入角色队列不再全组广播**，由看板横幅、列计数与 15s 轮询负责发现。永远不会通知操作者本人
- **已完结即末列**：完结是流转的终点，作为看板最后一列呈现（默认折叠细条），与角色列共享同一套筛选（搜索/优先级/标签/里程碑），替代易被忽略的页面底部归档区
- **里程碑即发布**：里程碑代表一次发布（发布时间 + 进度），删除里程碑只解除议题关联；已发布的里程碑不再出现在新建议题的关联选项中，但仍可筛选追溯
- **角色即数据**：角色存于数据库（key 稳定、名称/颜色可改），看板列、注册选项、流转目标全部动态渲染；删除保护避免出现"孤儿"成员或议题
- **Scoped 标签**：`scope::value` 双色渲染（类型/严重度/来源/平台），预设分组一键打标，与自由标签共存，向 GitLab Scoped Labels 对齐
- **待认领策略**：待认领议题在卡片、列头、页面横幅三个层级强提醒，并提供一键认领，缩短议题在队列里的滞留时间
- **拖拽语义**：同列拖拽 = 调整优先顺序（持久化 position）；拖到其他角色列/细条 = 触发流转对话框；筛选生效时暂停拖拽
- **实时性**：通知 12s 轮询 + 看板 15s 轮询 + 收到提醒立即刷新；浏览器标题同步未读数

## 开源协议

本项目采用 **Apache License 2.0** 开源协议发布，全文见 [LICENSE](LICENSE)，署名信息见 [NOTICE](NOTICE)。

```
Copyright 2026 AlanQuain

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

简单说明这份协议对你和别人的意义：

- **可以用**：个人或企业都可以免费使用、修改、商用、闭源分发，不需要付费，也不需要公开自己改动的源码（这点和 GPL 不同）
- **必须做**：分发时保留 LICENSE 与 NOTICE、在改过的文件里注明「已修改」、并附带一份协议副本
- **专利授权**：贡献者会一并授予专利许可，对使用者更友好，这是 Apache 2.0 相对 MIT 的主要优势
- **不提供担保**：软件按「现状」提供，作者不承担使用导致的损失责任
- **商标除外**：协议不授予 TaskFlow 名称与商标的使用权

如果你希望更宽松（只要求保留版权声明），可以换成 MIT；如果希望衍生作品也必须开源，则应选择 GPL-3.0。当前 Apache 2.0 是商业友好度与企业合规接受度最高的选择之一。

