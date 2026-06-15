"""部门演示数据：角色、项目、里程碑、成员与一套带完整流转历史的议题。

任意角色账号密码均为 demo123（管理员 admin123），邮箱为 <role>@taskflow.com。
"""
from datetime import datetime, timedelta

from sqlalchemy import or_
from sqlalchemy.orm import Session

from . import config, models
from .auth import hash_password, verify_password

DEMO_PASSWORD = "demo123"

# key, name, color, can_complete, position —— key 保持稳定，其余可在角色管理中修改
DEFAULT_ROLES = [
    ("product", "产品", "orange", False, 0),
    ("ui", "UI 设计", "fuchsia", False, 1),
    ("frontend", "前端", "sky", False, 2),
    ("backend", "后端", "emerald", False, 3),
    ("algorithm", "算法", "indigo", False, 4),
    # 测试是验收角色：议题由测试验收后完结
    ("test", "测试", "rose", True, 5),
]

DEMO_USERS = [
    # key, username, email, role
    ("pm", "张小芸", "product@taskflow.com", "product"),
    ("ui", "林小柒", "ui@taskflow.com", "ui"),
    ("fe", "陈小航", "frontend@taskflow.com", "frontend"),
    ("be", "王小宇", "backend@taskflow.com", "backend"),
    ("al", "李小琪", "algorithm@taskflow.com", "algorithm"),
    ("qa", "赵小敏", "test@taskflow.com", "test"),
]

# key, name, color, description
DEMO_PROJECTS = [
    ("cs", "智能客服平台", "violet", "面向客服团队的工作台与会话系统"),
    ("dp", "数据洞察中台", "teal", "统一数据服务与智能分析能力"),
]

# key, title, description, due_in(发布时间距今天数), status
DEMO_MILESTONES = [
    ("v23", "V2.3 · 稳定性迭代", "聚焦线上稳定性与性能修复", -3, "closed"),
    ("v24", "V2.4 · 体验优化迭代", "工作台改版与协作体验优化", 7, "active"),
    ("v25", "V2.5 · 智能化专项", "智能分单与意图识别能力升级", 21, "active"),
]

# events: (ago_days, actor, action, from_role, to_role, target, note)
# notifs: (recipient, type, message, ago_hours, read) —— 仅保留"与本人相关"的提醒
DEMO_ISSUES = [
    # ================= 前端队列（演示主角：陈小航） =================
    dict(
        title="登录页改版还原与联调",
        description="按 V2.3 视觉稿还原登录页：渐变品牌背景、玻璃拟态卡片、注册角色选择。"
        "注意暗色模式下按钮对比度，完成后流转测试回归。",
        priority="urgent", tags="类型::需求,严重度::S2-严重,平台::Web",
        role="frontend", assignee="fe", creator="pm", due_in=0, created_ago=2.2,
        milestone="v24", project="cs", start_ago=2.0,
        events=[
            (2.2, "pm", "created", None, "product", None, ""),
            (2.0, "pm", "transferred", "product", "ui", "ui", "PRD 已定稿，请输出深浅两套视觉稿。"),
            (1.4, "ui", "commented", None, None, None, "视觉稿已上传蓝湖，注意主按钮在暗色下的对比度要达到 4.5:1。"),
            (1.0, "ui", "transferred", "ui", "frontend", "fe", "视觉走查通过，请按稿还原，重点关注暗色模式。"),
        ],
        notifs=[
            ("fe", "assigned", "林小柒 将议题「登录页改版还原与联调」流转并指派给你", 24, False),
        ],
    ),
    dict(
        title="看板拖拽性能优化",
        description="列表超过 50 张卡片时拖拽掉帧，需要虚拟化渲染或减少重排，目标 60fps。",
        priority="high", tags="类型::优化,平台::Web",
        role="frontend", assignee="fe", creator="pm", due_in=3, created_ago=3.0,
        milestone="v24", project="cs", start_ago=2.5,
        events=[
            (3.0, "pm", "created", None, "frontend", "fe", "近期用户反馈集中，优先处理。"),
        ],
        notifs=[],
    ),
    dict(
        title="消息中心红点偶发不消失",
        description="复现步骤：双开标签页 → A 页全部已读 → B 页红点仍在。怀疑轮询竞态，需要前端排查。",
        priority="urgent", tags="类型::缺陷,严重度::S1-阻断,来源::内部发现",
        role="frontend", assignee=None, creator="qa", due_in=1, created_ago=0.5,
        milestone="v24", project="cs", start_ago=0.5,
        events=[
            (0.5, "qa", "created", None, "frontend", None, "测试环境必现，已录屏，见描述复现步骤。"),
            (0.4, "qa", "commented", None, None, None, "@陈小航 麻烦优先看下这个，双开标签页必现，影响 V2.4 回归。"),
        ],
        notifs=[
            ("fe", "mentioned", "赵小敏 在议题「消息中心红点偶发不消失」的评论中提到了你", 10, False),
        ],
    ),
    # ================= 产品队列 =================
    dict(
        title="Q3 版本需求排期评审",
        description="收敛智能分单、工单 SLA 看板、移动端三条线的需求，输出排期结论。",
        priority="high", tags="类型::需求,规划",
        role="product", assignee="pm", creator="pm", due_in=2, created_ago=1.5,
        milestone=None, project=None, start_ago=1.0,
        events=[(1.5, "pm", "created", None, "product", "pm", "")],
        notifs=[],
    ),
    dict(
        title="客服满意度调研问卷设计",
        description="围绕响应速度、解决率、服务态度设计 10 道题，月底前回收 500 份。",
        priority="medium", tags="来源::客户反馈,调研",
        role="product", assignee=None, creator="pm", due_in=6, created_ago=1.0,
        milestone=None, project="cs", start_ago=None,
        events=[(1.0, "pm", "created", None, "product", None, "")],
        notifs=[],
    ),
    # ================= UI 队列 =================
    dict(
        title="工作台首页改版视觉稿",
        description="信息密度偏高，重新梳理卡片层级与栅格，输出深浅两套方案。",
        priority="high", tags="类型::需求,设计",
        role="ui", assignee="ui", creator="pm", due_in=1, created_ago=2.5,
        milestone="v24", project="cs", start_ago=2.0,
        events=[
            (2.5, "pm", "created", None, "product", None, ""),
            (2.2, "pm", "transferred", "product", "ui", "ui", "竞品截图已放共享盘，参考信息分层方式。"),
        ],
        notifs=[],
    ),
    dict(
        title="空状态插画与图标补充",
        description="看板空列、搜索无结果、断网三个场景缺插画，风格延续品牌渐变。",
        priority="low", tags="类型::优化,设计",
        role="ui", assignee=None, creator="ui", due_in=None, created_ago=4.0,
        milestone=None, project="cs", start_ago=None,
        events=[(4.0, "ui", "created", None, "ui", None, "")],
        notifs=[],
    ),
    # ================= 后端队列 =================
    dict(
        title="议题流转接口幂等性加固",
        description="网络重试会产生重复流转事件，需要按 (issue_id, actor, ts) 做幂等键。",
        priority="high", tags="类型::技术债,平台::服务端",
        role="backend", assignee="be", creator="be", due_in=2, created_ago=1.8,
        milestone="v24", project="cs", start_ago=1.5,
        events=[(1.8, "be", "created", None, "backend", "be", "")],
        notifs=[],
    ),
    dict(
        title="通知服务消息堆积告警",
        description="昨晚 23 点队列积压 2w 条，消费速率不足，需排查慢 SQL 与批量写入。",
        priority="urgent", tags="类型::缺陷,严重度::S2-严重,来源::线上问题",
        role="backend", assignee=None, creator="qa", due_in=0, created_ago=0.8,
        milestone="v24", project="cs", start_ago=0.8,
        events=[
            (0.8, "qa", "created", None, "backend", None, "告警截图已贴群里，影响消息提醒时效。"),
            (0.7, "qa", "commented", None, None, None, "@王小宇 这条和你上周改的批量写入有关吗？麻烦确认下消费速率。"),
        ],
        notifs=[
            ("be", "mentioned", "赵小敏 在议题「通知服务消息堆积告警」的评论中提到了你", 18, False),
        ],
    ),
    # ================= 算法队列 =================
    dict(
        title="智能分单模型 AB 实验",
        description="v3 模型小流量 10%，观察转接率与平均响应时长，一周后出结论。",
        priority="medium", tags="类型::需求,平台::算法侧",
        role="algorithm", assignee="al", creator="pm", due_in=5, created_ago=2.0,
        milestone="v25", project="dp", start_ago=1.5,
        events=[
            (2.0, "pm", "created", None, "algorithm", "al", "实验指标口径见 PRD 附录。"),
        ],
        notifs=[],
    ),
    # ================= 测试队列 =================
    dict(
        title="V2.3 回归测试用例梳理",
        description="覆盖登录、看板流转、消息提醒三条主链路，输出用例清单与自动化占比。",
        priority="medium", tags="类型::文档,平台::Web",
        role="test", assignee="qa", creator="fe", due_in=4, created_ago=1.2,
        milestone="v24", project="cs", start_ago=1.0,
        events=[
            (1.2, "fe", "created", None, "test", "qa", "前端自测已过，辛苦安排回归。"),
        ],
        notifs=[
            ("qa", "assigned", "陈小航 将议题「V2.3 回归测试用例梳理」创建并指派给你", 28, True),
        ],
    ),
    # ================= 已完结（near 14 天分布，用于趋势图与里程碑/项目进度） =================
    dict(
        title="客服会话列表虚拟滚动",
        description="长列表滚动卡顿，改用虚拟滚动后 FPS 稳定 60。",
        priority="high", tags="类型::优化,平台::Web",
        role="test", assignee="qa", creator="pm", due_in=None, created_ago=4.5, completed_ago=0.2,
        milestone="v23", project="cs",
        events=[
            (4.5, "pm", "created", None, "frontend", "fe", ""),
            (2.5, "fe", "transferred", "frontend", "test", "qa", "已自测，注意低端机滚动表现。"),
            (0.2, "qa", "completed", "test", None, None, "三轮回归通过，低端机帧率达标。"),
        ],
        notifs=[
            ("pm", "completed", "赵小敏 完结了议题「客服会话列表虚拟滚动」", 5, False),
        ],
    ),
    dict(
        title="数据库读写分离迁移",
        description="主库压力高，读流量切只读副本，完成灰度与回滚预案。",
        priority="high", tags="类型::技术债,平台::服务端",
        role="backend", assignee="be", creator="be", due_in=None, created_ago=6.0, completed_ago=1.0,
        milestone="v23", project="dp",
        events=[
            (6.0, "be", "created", None, "backend", "be", ""),
            (1.0, "qa", "completed", "backend", None, None, "灰度 100% 验证通过，慢查询下降 70%。"),
        ],
        notifs=[],
    ),
    dict(
        title="新人引导流程文案打磨",
        description="五步引导文案口语化改写，配合 UI 出图。",
        priority="low", tags="类型::文档",
        role="ui", assignee="ui", creator="pm", due_in=None, created_ago=7.0, completed_ago=2.0,
        milestone="v23", project="cs",
        events=[
            (7.0, "pm", "created", None, "product", None, ""),
            (5.0, "pm", "transferred", "product", "ui", "ui", ""),
            (2.0, "qa", "completed", "ui", None, None, "文案走查通过。"),
        ],
        notifs=[],
    ),
    dict(
        title="意图识别模型 v3 上线",
        description="准确率 87% → 92%，bad case 集中在多轮指代，已建跟踪集。",
        priority="high", tags="类型::需求,平台::算法侧",
        role="algorithm", assignee="al", creator="al", due_in=None, created_ago=9.0, completed_ago=4.0,
        milestone="v23", project="dp",
        events=[
            (9.0, "al", "created", None, "algorithm", "al", ""),
            (4.0, "qa", "completed", "algorithm", None, None, "全量上线回归通过，监控一周无回退。"),
        ],
        notifs=[],
    ),
    dict(
        title="移动端适配走查",
        description="20 个高频页面双端走查，问题清单 14 项已全部修复。",
        priority="medium", tags="类型::缺陷,平台::移动端",
        role="test", assignee="qa", creator="ui", due_in=None, created_ago=10.0, completed_ago=5.0,
        milestone="v23", project="cs",
        events=[
            (10.0, "ui", "created", None, "ui", "ui", ""),
            (8.0, "ui", "transferred", "ui", "frontend", "fe", "标注稿已更新。"),
            (6.0, "fe", "transferred", "frontend", "test", "qa", "14 项已修复，请复验。"),
            (5.0, "qa", "completed", "test", None, None, "全部通过。"),
        ],
        notifs=[],
    ),
    dict(
        title="权限中心接口重构",
        description="角色-资源模型重构，接口耗时 P95 从 180ms 降到 45ms。",
        priority="medium", tags="类型::技术债,平台::服务端",
        role="backend", assignee="be", creator="be", due_in=None, created_ago=12.0, completed_ago=7.0,
        milestone="v24", project="dp",
        events=[
            (12.0, "be", "created", None, "backend", "be", ""),
            (7.0, "qa", "completed", "backend", None, None, "接口回归通过。"),
        ],
        notifs=[],
    ),
    dict(
        title="埋点字段规范文档",
        description="统一事件命名与公共参数，新埋点一律走评审。",
        priority="low", tags="类型::文档,来源::评审产出",
        role="product", assignee="pm", creator="pm", due_in=None, created_ago=13.0, completed_ago=9.0,
        milestone=None, project=None,
        events=[
            (13.0, "pm", "created", None, "product", "pm", ""),
            (9.0, "qa", "completed", "product", None, None, "规范评审通过并归档。"),
        ],
        notifs=[],
    ),
]


def ensure_base_data(db: Session) -> None:
    """系统必需数据（两种模式都建）：角色、系统配置、初始管理员。"""
    if db.query(models.Role).count() == 0:
        for key, name, color, can_complete, position in DEFAULT_ROLES:
            db.add(
                models.Role(
                    key=key, name=name, color=color,
                    can_complete=can_complete, position=position,
                )
            )

    if db.query(models.AppSetting).first() is None:
        db.add(models.AppSetting(id=1, require_approval=config.REQUIRE_APPROVAL_DEFAULT))

    # 初始超级管理员（来自环境变量），保证系统首启即有人可管理
    admin = (
        db.query(models.User)
        .filter(
            or_(
                models.User.email == config.INITIAL_ADMIN_EMAIL,
                models.User.username == config.INITIAL_ADMIN_USERNAME,
            )
        )
        .first()
    )
    if admin is None:
        db.add(
            models.User(
                username=config.INITIAL_ADMIN_USERNAME,
                email=config.INITIAL_ADMIN_EMAIL,
                display_name="超级管理员",
                role="product",
                is_admin=True,
                status="active",
                password_hash=hash_password(config.INITIAL_ADMIN_PASSWORD),
                created_at=datetime.now() - timedelta(days=20),
            )
        )
    else:
        admin.username = config.INITIAL_ADMIN_USERNAME
        admin.email = config.INITIAL_ADMIN_EMAIL
        admin.display_name = admin.display_name or "超级管理员"
        admin.role = admin.role or "product"
        admin.is_admin = True
        admin.status = "active"
        if not config.SEED_DEMO_DATA and not verify_password(
            config.INITIAL_ADMIN_PASSWORD, admin.password_hash
        ):
            admin.password_hash = hash_password(config.INITIAL_ADMIN_PASSWORD)
    db.commit()


def ensure_demo_data(db: Session) -> None:
    ensure_base_data(db)

    # 关闭演示数据（生产模式）：只保留角色 + 系统配置 + 管理员
    if not config.SEED_DEMO_DATA:
        return

    # 已写入过演示数据则跳过（用是否存在演示项目判断）
    if db.query(models.Project).count() > 0:
        return

    now = datetime.now()

    projects: dict[str, models.Project] = {}
    for i, (key, name, color, desc) in enumerate(DEMO_PROJECTS):
        p = models.Project(
            name=name, color=color, description=desc, position=i,
            created_at=now - timedelta(days=18),
        )
        db.add(p)
        projects[key] = p

    milestones: dict[str, models.Milestone] = {}
    for key, title, desc, due_in, status in DEMO_MILESTONES:
        m = models.Milestone(
            title=title,
            description=desc,
            due_date=(now + timedelta(days=due_in)).replace(
                hour=20, minute=0, second=0, microsecond=0
            ),
            status=status,
            created_at=now - timedelta(days=15),
        )
        db.add(m)
        milestones[key] = m

    users: dict[str, models.User] = {}
    for key, username, email, role in DEMO_USERS:
        u = models.User(
            username=username,
            email=email,
            role=role,
            status="active",
            password_hash=hash_password(DEMO_PASSWORD),
            created_at=now - timedelta(days=20),
        )
        db.add(u)
        users[key] = u
    db.flush()

    positions: dict[str, int] = {}
    for spec in DEMO_ISSUES:
        status = "open" if spec.get("completed_ago") is None else "closed"
        position = 0
        if status == "open":
            position = positions.get(spec["role"], 0)
            positions[spec["role"]] = position + 1

        due_date = None
        if spec.get("due_in") is not None:
            due_date = (now + timedelta(days=spec["due_in"])).replace(
                hour=18, minute=0, second=0, microsecond=0
            )
        start_date = None
        if spec.get("start_ago") is not None:
            start_date = (now - timedelta(days=spec["start_ago"])).replace(
                hour=10, minute=0, second=0, microsecond=0
            )

        milestone = milestones.get(spec.get("milestone")) if spec.get("milestone") else None
        project = projects.get(spec.get("project")) if spec.get("project") else None
        issue = models.Issue(
            title=spec["title"],
            description=spec["description"],
            priority=spec["priority"],
            tags=spec["tags"],
            status=status,
            current_role=spec["role"],
            position=position,
            due_date=due_date,
            start_date=start_date,
            created_at=now - timedelta(days=spec["created_ago"]),
            completed_at=(
                now - timedelta(days=spec["completed_ago"])
                if spec.get("completed_ago") is not None
                else None
            ),
            creator_id=users[spec["creator"]].id,
            assignee_id=users[spec["assignee"]].id if spec.get("assignee") else None,
            milestone_id=milestone.id if milestone else None,
            project_id=project.id if project else None,
        )
        db.add(issue)
        db.flush()

        for ago, actor, action, from_role, to_role, target, note in spec["events"]:
            db.add(
                models.FlowEvent(
                    issue_id=issue.id,
                    actor_id=users[actor].id,
                    action=action,
                    from_role=from_role,
                    to_role=to_role,
                    target_user_id=users[target].id if target else None,
                    note=note,
                    created_at=now - timedelta(days=ago),
                )
            )

        for recipient, type_, message, ago_hours, read in spec["notifs"]:
            db.add(
                models.Notification(
                    user_id=users[recipient].id,
                    issue_id=issue.id,
                    type=type_,
                    message=message,
                    read=read,
                    created_at=now - timedelta(hours=ago_hours),
                )
            )

    db.commit()
