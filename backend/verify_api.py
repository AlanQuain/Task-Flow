# -*- coding: utf-8 -*-
"""TaskFlow 团队协作 API 端到端验证脚本。"""
import json
import sys
import time
import urllib.request

BASE = "http://127.0.0.1:8000"
results = []


def call(method, path, token=None, body=None, expect=None):
    req = urllib.request.Request(BASE + path, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data=data) as r:
            status = r.status
            raw = r.read()
    except urllib.error.HTTPError as e:
        status = e.code
        raw = e.read()
    payload = json.loads(raw) if raw else None
    if expect is not None and status != expect:
        raise AssertionError(f"{method} {path} -> {status}, expected {expect}: {payload}")
    return status, payload


def check(name, cond, detail=""):
    results.append(cond)
    if not cond:
        print(f"[FAIL] {name}: {detail}")
    else:
        print(f"[PASS] {name}")


def login(account):
    _, res = call("POST", "/api/auth/login", body={"account": account, "password": "demo123"}, expect=200)
    return res["access_token"], res["user"]


def unread_count(token):
    _, n = call("GET", "/api/notifications", token=token, expect=200)
    return n["unread"], n["items"]


# 1. 基础
_, health = call("GET", "/api/health", expect=200)
check("health", health["status"] == "ok")
st, _ = call("GET", "/api/issues")
check("no token -> 401", st == 401)
st, _ = call("POST", "/api/auth/login", body={"account": "demo", "password": "x"})
check("bad login -> 401", st == 401)

# 1b. 角色接口公开可读
_, pub_roles = call("GET", "/api/roles", expect=200)
check("roles public = 6", len(pub_roles) == 6, str(len(pub_roles)))
check("role has name/color", pub_roles[0]["name"] == "产品" and pub_roles[0]["color"] == "orange")
check("test is acceptance role", next(r for r in pub_roles if r["key"] == "test")["can_complete"] is True)
check("frontend is not acceptance role", next(r for r in pub_roles if r["key"] == "frontend")["can_complete"] is False)

# 2. 各角色登录
tok_pm, u_pm = login("product@taskflow.com")
tok_ui, u_ui = login("ui@taskflow.com")
tok_fe, u_fe = login("frontend@taskflow.com")
tok_qa, u_qa = login("test@taskflow.com")
check("role on login", u_pm["role"] == "product" and u_fe["role"] == "frontend")

# 3. 成员列表 / 种子数据
_, users = call("GET", "/api/users", token=tok_pm, expect=200)
check("users list = 7 (6 roles + admin)", len(users) == 7, str(len(users)))
_, seeded = call("GET", "/api/issues", token=tok_fe, expect=200)
check("seeded open issues = 11", len(seeded) == 11, str(len(seeded)))
check("chinese intact", any("登录页改版" in i["title"] for i in seeded))
fe_unread0, _ = unread_count(tok_fe)
check("frontend demo has 2 unread", fe_unread0 == 2, str(fe_unread0))

# 4. 产品创建议题到 UI 队列并指派 → UI 收到"指派"提醒
ui_unread0, _ = unread_count(tok_ui)
_, created = call("POST", "/api/issues", token=tok_pm, expect=201, body={
    "title": "验证链路：会员中心改版",
    "description": "由验证脚本创建，覆盖完整流转链路。",
    "priority": "high", "tags": ["验证"], "due_date": "2026-06-18T18:00:00",
    "role": "ui", "assignee_id": u_ui["id"],
})
iid = created["id"]
check("create issue -> ui queue top", created["current_role"] == "ui" and created["position"] == 0)
check("create has 'created' event", created["events"][0]["action"] == "created")
ui_unread1, ui_items = unread_count(tok_ui)
check("assignee notified on create", ui_unread1 == ui_unread0 + 1, f"{ui_unread0}->{ui_unread1}")
check("notification message", "指派给你" in ui_items[0]["message"], ui_items[0]["message"])

# 5. UI 流转给前端（不指派）→ 降噪：不再全组广播；创建人收到进展提醒
fe_unread1, _ = unread_count(tok_fe)
pm_unread1, _ = unread_count(tok_pm)
_, after_tr = call("POST", f"/api/issues/{iid}/transfer", token=tok_ui, expect=200,
                   body={"role": "frontend", "assignee_id": None, "note": "视觉稿已上传，请认领还原。"})
check("transfer -> frontend unclaimed",
      after_tr["current_role"] == "frontend" and after_tr["assignee"] is None and after_tr["position"] == 0)
check("transfer event recorded",
      any(e["action"] == "transferred" and e["from_role"] == "ui" and e["to_role"] == "frontend"
          and "认领还原" in e["note"] for e in after_tr["events"]))
fe_unread2, _ = unread_count(tok_fe)
check("no role-wide blast for unclaimed (降噪)", fe_unread2 == fe_unread1, f"{fe_unread1}->{fe_unread2}")
pm_unread2, pm_items2 = unread_count(tok_pm)
check("creator tracks own issue progress", pm_unread2 == pm_unread1 + 1, f"{pm_unread1}->{pm_unread2}")
check("creator progress message", "你创建的议题" in pm_items2[0]["message"], pm_items2[0]["message"])

# 6. 认领：测试同学不能认领前端队列；前端可以
st, err = call("POST", f"/api/issues/{iid}/claim", token=tok_qa)
check("cross-role claim -> 400", st == 400, str(err))
_, claimed = call("POST", f"/api/issues/{iid}/claim", token=tok_fe, expect=200)
check("frontend claim ok", claimed["assignee"]["id"] == u_fe["id"])
check("claim event", any(e["action"] == "claimed" for e in claimed["events"]))
pm_unread_after_claim, pm_items = unread_count(tok_pm)
check("creator notified on claim", any("认领了议题" in i["message"] for i in pm_items[:3]))

# 7. 评论 → 创建人收到提醒；@提及 → 被提及者收到专属提醒
_, commented = call("POST", f"/api/issues/{iid}/comments", token=tok_fe, expect=200,
                    body={"content": "还原完成 80%，暗色模式明天联调。"})
check("comment event", commented["events"][-1]["action"] == "commented")

qa_unread_m0, _ = unread_count(tok_qa)
_, mention_c = call("POST", f"/api/issues/{iid}/comments", token=tok_fe, expect=200,
                    body={"content": "@赵小敏 这块帮忙先冒烟一轮"})
qa_unread_m1, qa_items_m = unread_count(tok_qa)
check("mentioned user notified", qa_unread_m1 == qa_unread_m0 + 1, f"{qa_unread_m0}->{qa_unread_m1}")
check("mention message", "提到了你" in qa_items_m[0]["message"], qa_items_m[0]["message"])

# 8. 我的视图
_, mine = call("GET", "/api/issues?status=open&assignee=me", token=tok_fe, expect=200)
check("assignee=me includes claimed", any(i["id"] == iid for i in mine))
_, created_by_pm = call("GET", "/api/issues?status=all&creator=me", token=tok_pm, expect=200)
check("creator=me", any(i["id"] == iid for i in created_by_pm))
_, part_ui = call("GET", "/api/issues?status=all&participated=1", token=tok_ui, expect=200)
check("participated for ui", any(i["id"] == iid for i in part_ui))

# 9. 列内排序
_, fe_open = call("GET", "/api/issues?status=open&role=frontend", token=tok_fe, expect=200)
check("issue at frontend[0]", fe_open[0]["id"] == iid)
_, moved = call("POST", f"/api/issues/{iid}/move", token=tok_fe, expect=200, body={"index": 2})
fe_col = sorted([i for i in moved if i["current_role"] == "frontend"], key=lambda i: i["position"])
check("move to index 2", fe_col[2]["id"] == iid, str([i["id"] for i in fe_col]))
check("column reindexed", [i["position"] for i in fe_col] == list(range(len(fe_col))))

# 10. 前端流转给测试并指派 → 测试收到指派提醒
qa_unread0, _ = unread_count(tok_qa)
_, to_qa = call("POST", f"/api/issues/{iid}/transfer", token=tok_fe, expect=200,
                body={"role": "test", "assignee_id": u_qa["id"], "note": "自测通过，请回归主流程。"})
check("transfer to test assigned", to_qa["current_role"] == "test" and to_qa["assignee"]["id"] == u_qa["id"])
qa_unread1, _ = unread_count(tok_qa)
check("qa notified", qa_unread1 == qa_unread0 + 1)

# 11. 完结：仅验收角色（测试）或管理员可执行 → 参与者（pm/ui/fe）收到提醒
st, err = call("POST", f"/api/issues/{iid}/complete", token=tok_fe, body={"note": ""})
check("non-acceptance role complete -> 403", st == 403, str(err))
check("403 hints acceptance role", "测试" in str(err.get("detail", "")), str(err))
fe_unread3, _ = unread_count(tok_fe)
_, done = call("POST", f"/api/issues/{iid}/complete", token=tok_qa, expect=200,
               body={"note": "回归通过，上线。"})
check("acceptance role complete ok", done["status"] == "closed" and done["completed_at"] is not None)
fe_unread4, _ = unread_count(tok_fe)
check("participants notified on complete", fe_unread4 == fe_unread3 + 1)
st, err = call("POST", f"/api/issues/{iid}/claim", token=tok_qa)
check("claim closed -> 400", st == 400)

# 12. 重新打开
_, reopened = call("POST", f"/api/issues/{iid}/reopen", token=tok_pm, expect=200,
                   body={"role": "frontend", "assignee_id": None, "note": "线上发现暗色模式回归问题。"})
check("reopen -> frontend queue", reopened["status"] == "open" and reopened["current_role"] == "frontend")

# 13. 删除权限：非创建人 403，创建人 204
st, _ = call("DELETE", f"/api/issues/{iid}", token=tok_fe)
check("delete by non-creator -> 403", st == 403)
call("DELETE", f"/api/issues/{iid}", token=tok_pm, expect=204)
st, _ = call("GET", f"/api/issues/{iid}", token=tok_pm)
check("deleted -> 404", st == 404)

# 14. 通知已读
fe_unread5, fe_items5 = unread_count(tok_fe)
if fe_unread5 > 0:
    first_unread = next(i["id"] for i in fe_items5 if not i["read"])
    _, after_read = call("POST", "/api/notifications/read", token=tok_fe, expect=200,
                         body={"ids": [first_unread]})
    check("mark one read", after_read["unread"] == fe_unread5 - 1)
_, all_read = call("POST", "/api/notifications/read", token=tok_fe, expect=200, body={"ids": None})
check("mark all read", all_read["unread"] == 0)

# 15. 注册新成员（带角色）
uname = f"tester{int(time.time())}"
_, reg = call("POST", "/api/auth/register", expect=200,
              body={"username": uname, "email": f"{uname}@test.com", "password": "test1234", "role": "backend"})
check("register with role", reg["user"]["role"] == "backend")
_, reg_issues = call("GET", "/api/issues", token=reg["access_token"], expect=200)
check("new member sees department issues", len(reg_issues) >= 11, str(len(reg_issues)))
st, _ = call("POST", "/api/auth/register",
             body={"username": uname, "email": f"{uname}@test.com", "password": "x12345", "role": "ui"})
check("duplicate register -> 400", st == 400)

# 16. 统计（高层视图：仅管理员可访问）
_, admin_login = call("POST", "/api/auth/login", body={"account": "admin", "password": "admin123"}, expect=200)
tok_admin = admin_login["access_token"]
st, _ = call("GET", "/api/stats", token=tok_pm)
check("non-admin stats -> 403", st == 403)
_, stats = call("GET", "/api/stats", token=tok_admin, expect=200)
check("stats totals", stats["total"] == stats["open"] + stats["closed"])
check("stats role distribution = 6", len(stats["role_distribution"]) == 6)
check("stats role has name/color", all("name" in r and "color" in r for r in stats["role_distribution"]))
check("stats trend = 14 days", len(stats["daily_trend"]) == 14)
check("stats has completions", sum(p["completed"] for p in stats["daily_trend"]) >= 7)

# 16b. 管理看板（仅管理员）
st, _ = call("GET", "/api/stats/admin", token=tok_fe)
check("non-admin admin-stats -> 403", st == 403)
_, adm = call("GET", "/api/stats/admin", token=tok_admin, expect=200)
check("admin stats members>=7", adm["members"] >= 7, str(adm["members"]))
check("admin stats has projects", len(adm["projects"]) >= 2)
check("admin project has participants/days",
      all("participants" in p and "total_days" in p and "avg_days" in p for p in adm["projects"]))
check("admin stats milestones", len(adm["milestones"]) >= 3)
check("admin stats tags ranked", len(adm["tags"]) >= 1 and adm["tags"] == sorted(adm["tags"], key=lambda t: -t["total_days"]))
check("admin avg_cycle_days numeric", isinstance(adm["avg_cycle_days"], (int, float)))
check("admin project has id/overdue", all("id" in p and "overdue" in p for p in adm["projects"]))

# 16c. 项目下钻：成员工时 + 延期
proj_id = adm["projects"][0]["id"]
st, _ = call("GET", f"/api/stats/admin/project/{proj_id}", token=tok_fe)
check("non-admin project detail -> 403", st == 403)
_, pd = call("GET", f"/api/stats/admin/project/{proj_id}", token=tok_admin, expect=200)
check("project detail members", len(pd["members"]) >= 1)
check("project detail member fields",
      all("work_days" in m and "work_hours" in m and "assigned" in m and "overdue" in m for m in pd["members"]))
check("project detail work_hours ~= days*24",
      all(abs(m["work_hours"] - m["work_days"] * 24) < 2.0 for m in pd["members"]))
check("project detail overdue fields", "overdue_rate" in pd and "avg_overdue_days" in pd)
check("project detail members sorted by work", pd["members"] == sorted(pd["members"], key=lambda m: (-m["work_days"], -m["assigned"])))
st, _ = call("GET", "/api/stats/admin/project/999999", token=tok_admin)
check("project detail 404", st == 404)

# ========== 17. 超级管理员与角色管理 ==========
check("admin login is_admin", admin_login["user"]["is_admin"] is True)
check("admin display_name", admin_login["user"]["display_name"] == "超级管理员")

# 非管理员不能管理角色
st, _ = call("POST", "/api/roles", token=tok_fe, body={"name": "运营", "color": "teal"})
check("non-admin create role -> 403", st == 403)

# 管理员创建 / 改名换色 / 删除空角色
_, after_create = call("POST", "/api/roles", token=tok_admin, expect=201, body={"name": "运营", "color": "teal"})
check("admin create role -> 7", len(after_create) == 7)
new_role = next(r for r in after_create if r["name"] == "运营")
check("new role key generated", new_role["key"].startswith("role-"))
_, after_update = call("PUT", f"/api/roles/{new_role['key']}", token=tok_admin, expect=200,
                       body={"name": "增长运营", "color": "lime"})
updated = next(r for r in after_update if r["key"] == new_role["key"])
check("role renamed + recolored", updated["name"] == "增长运营" and updated["color"] == "lime")

# 议题可以流转到新角色
_, created2 = call("POST", "/api/issues", token=tok_pm, expect=201, body={
    "title": "验证-新角色队列议题", "description": "", "priority": "low", "tags": [],
    "due_date": None, "role": new_role["key"], "assignee_id": None,
})
check("issue into custom role queue", created2["current_role"] == new_role["key"])
# 有在办议题的角色不能删
st, err = call("DELETE", f"/api/roles/{new_role['key']}", token=tok_admin)
check("delete role with open issue -> 400", st == 400, str(err))
call("DELETE", f"/api/issues/{created2['id']}", token=tok_pm, expect=204)
# 清空后可删
_, after_del = call("DELETE", f"/api/roles/{new_role['key']}", token=tok_admin, expect=200)
check("delete empty role -> 6", len(after_del) == 6)
# 有成员的角色不能删
st, err = call("DELETE", "/api/roles/frontend", token=tok_admin)
check("delete role with members -> 400", st == 400, str(err))
# 重名角色 400
st, _ = call("POST", "/api/roles", token=tok_admin, body={"name": "前端", "color": "sky"})
check("duplicate role name -> 400", st == 400)

# 管理员可删除他人议题；管理员也可直接完结（超级权限）
_, tmp_issue = call("POST", "/api/issues", token=tok_fe, expect=201, body={
    "title": "验证-管理员删除", "description": "", "priority": "low", "tags": [],
    "due_date": None, "role": "frontend", "assignee_id": None,
})
call("DELETE", f"/api/issues/{tmp_issue['id']}", token=tok_admin, expect=204)
check("admin can delete others issue", True)
_, tmp2 = call("POST", "/api/issues", token=tok_pm, expect=201, body={
    "title": "验证-管理员完结", "description": "", "priority": "low", "tags": [],
    "due_date": None, "role": "product", "assignee_id": None,
})
_, admin_done = call("POST", f"/api/issues/{tmp2['id']}/complete", token=tok_admin, expect=200, body={"note": ""})
check("admin can complete", admin_done["status"] == "closed")
call("DELETE", f"/api/issues/{tmp2['id']}", token=tok_admin, expect=204)

# 验收权可通过角色管理动态配置
_, granted = call("PUT", "/api/roles/frontend", token=tok_admin, expect=200, body={"can_complete": True})
check("grant acceptance to frontend", next(r for r in granted if r["key"] == "frontend")["can_complete"] is True)
_, tmp3 = call("POST", "/api/issues", token=tok_pm, expect=201, body={
    "title": "验证-前端获验收权后完结", "description": "", "priority": "low", "tags": [],
    "due_date": None, "role": "frontend", "assignee_id": None,
})
_, fe_done = call("POST", f"/api/issues/{tmp3['id']}/complete", token=tok_fe, expect=200, body={"note": ""})
check("granted role can complete", fe_done["status"] == "closed")
call("DELETE", f"/api/issues/{tmp3['id']}", token=tok_pm, expect=204)
_, revoked = call("PUT", "/api/roles/frontend", token=tok_admin, expect=200, body={"can_complete": False})
check("revoke acceptance from frontend", next(r for r in revoked if r["key"] == "frontend")["can_complete"] is False)

# ========== 18. 个人中心 ==========
_, reg2 = call("POST", "/api/auth/register", expect=200,
               body={"username": f"prof{int(time.time())}", "email": f"prof{int(time.time())}@t.com",
                     "password": "test1234", "role": "frontend"})
tok_p = reg2["access_token"]
# 显示名称
_, prof1 = call("PUT", "/api/auth/profile", token=tok_p, expect=200, body={"display_name": "小测试"})
check("profile display_name", prof1["display_name"] == "小测试")
# 切换角色
_, prof2 = call("PUT", "/api/auth/profile", token=tok_p, expect=200, body={"role": "ui"})
check("profile switch role", prof2["role"] == "ui")
# 改密码：当前密码错误 400
st, _ = call("PUT", "/api/auth/profile", token=tok_p,
             body={"new_password": "newpass66", "current_password": "wrong"})
check("wrong current password -> 400", st == 400)
_, _ = call("PUT", "/api/auth/profile", token=tok_p, expect=200,
            body={"new_password": "newpass66", "current_password": "test1234"})
_, relogin = call("POST", "/api/auth/login", expect=200,
                  body={"account": reg2["user"]["username"], "password": "newpass66"})
check("login with new password", relogin["user"]["id"] == reg2["user"]["id"])
# 显示名称体现在协作消息里
_, di = call("POST", "/api/issues", token=tok_p, expect=201, body={
    "title": "验证-显示名称消息", "description": "", "priority": "low", "tags": [],
    "due_date": None, "role": "frontend", "assignee_id": u_fe["id"],
})
_, fe_n = call("GET", "/api/notifications", token=tok_fe, expect=200)
check("display_name in notification", any("小测试" in i["message"] for i in fe_n["items"][:3]),
      fe_n["items"][0]["message"] if fe_n["items"] else "none")
call("DELETE", f"/api/issues/{di['id']}", token=tok_p, expect=204)

# ========== 19. 里程碑 ==========
st, _ = call("POST", "/api/milestones", token=tok_fe,
             body={"title": "验证-无权里程碑", "due_date": "2026-07-01T20:00:00"})
check("non-planner create milestone -> 403", st == 403)
_, ms_seed = call("GET", "/api/milestones", token=tok_fe, expect=200)
check("seeded milestones = 3", len(ms_seed) == 3, str(len(ms_seed)))
check("milestone has progress fields", "total" in ms_seed[0] and "closed" in ms_seed[0])

_, ms_list = call("POST", "/api/milestones", token=tok_pm, expect=201,
                  body={"title": "验证里程碑 V9.9", "due_date": "2026-07-01T20:00:00", "description": "脚本创建"})
ms = next(m for m in ms_list if m["title"] == "验证里程碑 V9.9")
check("planner create milestone", ms["status"] == "active")

_, mi = call("POST", "/api/issues", token=tok_pm, expect=201, body={
    "title": "验证-里程碑议题", "description": "", "priority": "low", "tags": ["类型::需求"],
    "due_date": None, "role": "product", "assignee_id": None, "milestone_id": ms["id"],
})
check("issue carries milestone", mi["milestone"] is not None and mi["milestone"]["id"] == ms["id"])
check("scoped tag stored", mi["tags"] == ["类型::需求"], str(mi["tags"]))

_, by_ms = call("GET", f"/api/issues?status=all&milestone={ms['id']}", token=tok_pm, expect=200)
check("filter by milestone", len(by_ms) == 1 and by_ms[0]["id"] == mi["id"], str(len(by_ms)))
_, no_ms = call("GET", "/api/issues?status=open&milestone=none", token=tok_pm, expect=200)
check("filter milestone=none", len(no_ms) >= 1 and all(i["milestone"] is None for i in no_ms))

_, _ = call("POST", f"/api/issues/{mi['id']}/complete", token=tok_admin, expect=200, body={"note": ""})
_, ms_after = call("GET", "/api/milestones", token=tok_pm, expect=200)
ms2 = next(m for m in ms_after if m["id"] == ms["id"])
check("milestone progress 1/1 after close", ms2["total"] == 1 and ms2["closed"] == 1)

_, released = call("PUT", f"/api/milestones/{ms['id']}", token=tok_pm, expect=200, body={"status": "closed"})
check("milestone mark released", next(m for m in released if m["id"] == ms["id"])["status"] == "closed")
_, after_del_ms = call("DELETE", f"/api/milestones/{ms['id']}", token=tok_pm, expect=200)
check("milestone deleted", all(m["id"] != ms["id"] for m in after_del_ms))
_, mi_after = call("GET", f"/api/issues/{mi['id']}", token=tok_pm, expect=200)
check("issue detached after milestone delete", mi_after["milestone"] is None)
call("DELETE", f"/api/issues/{mi['id']}", token=tok_pm, expect=204)

# ========== 20. 项目 ==========
st, _ = call("POST", "/api/projects", token=tok_fe, body={"name": "验证项目X", "color": "teal"})
check("non-planner create project -> 403", st == 403)
_, pj_seed = call("GET", "/api/projects", token=tok_fe, expect=200)
check("seeded projects = 2", len(pj_seed) == 2, str(len(pj_seed)))
check("project has progress fields", "open" in pj_seed[0] and "closed" in pj_seed[0])

_, pj_list = call("POST", "/api/projects", token=tok_pm, expect=201,
                  body={"name": "验证项目X", "color": "teal", "description": "脚本创建"})
px = next(p for p in pj_list if p["name"] == "验证项目X")
st, _ = call("POST", "/api/projects", token=tok_pm, body={"name": "验证项目X", "color": "sky"})
check("duplicate project name -> 400", st == 400)

_, pi = call("POST", "/api/issues", token=tok_pm, expect=201, body={
    "title": "验证-项目议题", "description": "", "priority": "low", "tags": [],
    "due_date": "2026-06-20T18:00:00", "start_date": "2026-06-12T09:00:00",
    "role": "product", "assignee_id": None, "milestone_id": None, "project_id": px["id"],
})
check("issue carries project", pi["project"] is not None and pi["project"]["id"] == px["id"])
check("issue start_date stored", pi["start_date"] is not None and pi["start_date"].startswith("2026-06-12"))
_, by_pj = call("GET", f"/api/issues?status=all&project={px['id']}", token=tok_pm, expect=200)
check("filter by project", len(by_pj) == 1 and by_pj[0]["id"] == pi["id"], str(len(by_pj)))
_, no_pj = call("GET", "/api/issues?status=open&project=none", token=tok_pm, expect=200)
check("filter project=none", len(no_pj) >= 1 and all(i["project"] is None for i in no_pj))

_, archived = call("PUT", f"/api/projects/{px['id']}", token=tok_pm, expect=200, body={"status": "archived"})
check("project archive", next(p for p in archived if p["id"] == px["id"])["status"] == "archived")
_, after_del_pj = call("DELETE", f"/api/projects/{px['id']}", token=tok_pm, expect=200)
check("project deleted", all(p["id"] != px["id"] for p in after_del_pj))
_, pi_after = call("GET", f"/api/issues/{pi['id']}", token=tok_pm, expect=200)
check("issue detached after project delete", pi_after["project"] is None)
call("DELETE", f"/api/issues/{pi['id']}", token=tok_pm, expect=204)

_, stats2 = call("GET", "/api/stats", token=tok_admin, expect=200)
check("stats project distribution",
      len(stats2["project_distribution"]) >= 2
      and all("name" in p and "color" in p for p in stats2["project_distribution"]))

# 21. 甘特图拖拽：编辑起止时间联动
_, gi = call("POST", "/api/issues", token=tok_pm, expect=201, body={
    "title": "验证-甘特时间调整", "description": "", "priority": "low", "tags": [],
    "due_date": "2026-06-20T18:00:00", "start_date": "2026-06-15T09:00:00",
    "role": "product", "assignee_id": None, "milestone_id": None, "project_id": None,
})
_, gu = call("PUT", f"/api/issues/{gi['id']}", token=tok_pm, expect=200, body={
    "start_date": "2026-06-18T09:00:00", "due_date": "2026-06-25T18:00:00",
})
check("gantt drag updates start_date", gu["start_date"].startswith("2026-06-18"))
check("gantt drag updates due_date", gu["due_date"].startswith("2026-06-25"))
call("DELETE", f"/api/issues/{gi['id']}", token=tok_pm, expect=204)

# 22. 系统设置 / 注册审批 / 成员管理（仅管理员）
_, pc = call("GET", "/api/auth/public-config", expect=200)
check("public-config fields", "demo_mode" in pc and "require_approval" in pc)
st, _ = call("GET", "/api/admin/settings", token=tok_fe)
check("non-admin settings -> 403", st == 403)
_, s0 = call("GET", "/api/admin/settings", token=tok_admin, expect=200)
check("settings has require_approval", "require_approval" in s0)

# 开启审批 → 新注册为 pending、不返回 token、登录被拒
_, _ = call("PUT", "/api/admin/settings", token=tok_admin, expect=200, body={"require_approval": True})
puname = f"pend{int(time.time())}"
_, rp = call("POST", "/api/auth/register", expect=200,
             body={"username": puname, "email": f"{puname}@t.com", "password": "test1234", "role": "frontend"})
check("approval register pending", rp["pending"] is True and rp["access_token"] is None)
check("pending user status", rp["user"]["status"] == "pending")
st, _ = call("POST", "/api/auth/login", body={"account": puname, "password": "test1234"})
check("pending login -> 403", st == 403)

# 管理员审批列表含 pending 在前
_, alist = call("GET", "/api/admin/users", token=tok_admin, expect=200)
check("admin user list has status", all("status" in u for u in alist))
pend = next(u for u in alist if u["username"] == puname)
check("pending listed first-ish", alist[0]["status"] == "pending")

# 通过审批 → 可登录
_, ap = call("POST", f"/api/admin/users/{pend['id']}/approve", token=tok_admin, expect=200)
check("approve -> active", ap["status"] == "active")
_, plogin = call("POST", "/api/auth/login", expect=200, body={"account": puname, "password": "test1234"})
check("approved login ok", plogin["user"]["id"] == pend["id"])

# 停用 → 登录被拒；管理员不可被停用
_, rj = call("POST", f"/api/admin/users/{pend['id']}/reject", token=tok_admin, expect=200)
check("reject -> rejected", rj["status"] == "rejected")
st, _ = call("POST", "/api/auth/login", body={"account": puname, "password": "test1234"})
check("rejected login -> 403", st == 403)
admin_id = admin_login["user"]["id"]
st, _ = call("POST", f"/api/admin/users/{admin_id}/reject", token=tok_admin)
check("cannot reject admin -> 400", st == 400)
# 删除该（未创建议题的）成员
call("DELETE", f"/api/admin/users/{pend['id']}", token=tok_admin, expect=204)

# 关闭审批 → 注册即 active
_, _ = call("PUT", "/api/admin/settings", token=tok_admin, expect=200, body={"require_approval": False})
ouname = f"open{int(time.time())}"
_, ro = call("POST", "/api/auth/register", expect=200,
             body={"username": ouname, "email": f"{ouname}@t.com", "password": "test1234", "role": "frontend"})
check("open register active + token", ro["pending"] is False and ro["access_token"] is not None)

# 23. 富文本描述净化（XSS 防护）+ 图片 URL 保留
_, rt = call("POST", "/api/issues", token=tok_admin, expect=201, body={
    "title": "富文本净化验证",
    "description": '<p><b>粗</b><script>alert(1)</script><img src="/api/uploads/x.png" onerror="alert(2)"><ul><li>项</li></ul></p>',
    "priority": "low", "tags": [], "due_date": None, "start_date": None,
    "role": "product", "assignee_id": None, "milestone_id": None, "project_id": None,
})
desc = rt["description"]
check("sanitize keeps img", "<img" in desc and "/api/uploads/x.png" in desc)
check("sanitize keeps bold/list", "<b>" in desc and "<li>" in desc)
check("sanitize strips script", "<script" not in desc)
check("sanitize strips onerror", "onerror" not in desc)
call("DELETE", f"/api/issues/{rt['id']}", token=tok_admin, expect=204)

print()
passed = sum(1 for r in results if r)
print(f"RESULT: {passed}/{len(results)} checks passed")
sys.exit(0 if passed == len(results) else 1)
