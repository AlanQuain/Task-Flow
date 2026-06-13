// TaskFlow 协作冒烟测试 v4：已完结末列 + 里程碑 + Scoped 标签 + 提醒降噪 + 双账号协作
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:5173';
const results = [];
function check(name, cond, detail = '') {
  results.push(cond);
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}${detail ? ' :: ' + detail : ''}`);
}

async function loginAs(page, email, password) {
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page.fill('input[placeholder="邮箱或用户名"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForSelector('text=团队看板', { timeout: 10000 });
  await page.waitForTimeout(900);
}

async function badgeCount(page) {
  const badge = page.locator('button[title="消息提醒"] span');
  if ((await badge.count()) === 0) return 0;
  return Number((await badge.first().innerText()).trim() || '0');
}

// 打开顶栏「管理」下拉并点击某项
async function openManage(page, itemLabel) {
  await page.locator('header button[title="管理"]').click();
  await page.waitForTimeout(250);
  await page.locator('body > div button:has-text("' + itemLabel + '")').first().click();
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctxA = await browser.newContext({ viewport: { width: 1680, height: 950 } });
  const ctxB = await browser.newContext({ viewport: { width: 1680, height: 950 } });
  const pa = await ctxA.newPage(); // 管理员（产品角色）
  const pb = await ctxB.newPage(); // 前端 陈小航
  pa.on('pageerror', (e) => errors.push('A:' + e));
  pb.on('pageerror', (e) => errors.push('B:' + e));

  try {
    // ---------- 1. 前端登录：6 列全展开 + 已完结折叠为末列细条 ----------
    await loginAs(pb, 'frontend@taskflow.com', 'demo123');
    const sections = await pb.locator('section').count();
    const strips = await pb.locator('button[title^="展开"]').count();
    check('6 role columns expanded + closed strip', sections === 6 && strips === 1, `sections=${sections}, strips=${strips}`);
    check('closed strip shows count 7', /（7 个）/.test((await pb.locator('button[title^="展开已完结"]').getAttribute('title')) ?? ''));
    const unread0 = await badgeCount(pb);
    check('seeded unread = 2 (assigned+mentioned only)', unread0 === 2, String(unread0));
    check('unclaimed banner shows', (await pb.locator('text=个议题待认领').count()) >= 1);

    // 卡面认领
    await pb.locator('button:has-text("立即认领")').first().click();
    await pb.waitForSelector('text=已认领「', { timeout: 6000 });
    await pb.waitForTimeout(900);
    check('claim from card, banner gone', (await pb.locator('text=个议题待认领').count()) === 0);

    // ---------- 2. 已完结末列展开 + 里程碑筛选联动 ----------
    await pb.click('button[title^="展开已完结"]');
    await pb.waitForTimeout(500);
    const closedSection = pb.locator('section', { hasText: '已完结' }).first();
    const closedCards0 = await closedSection.locator('.group\\/card').count();
    check('closed column expands with cards', closedCards0 === 7, `cards=${closedCards0}`);

    // 里程碑筛选（FancySelect：点"全部里程碑"触发器→选项）
    await pb.locator('button:has-text("全部里程碑")').click();
    await pb.waitForTimeout(300);
    await pb.locator('body > div button:has-text("V2.3 · 稳定性迭代")').first().click();
    await pb.waitForTimeout(500);
    const closedV23 = await closedSection.locator('.group\\/card').count();
    check('closed list filtered by milestone V2.3', closedV23 === 5, `cards=${closedV23}`);
    await pb.click('button:has-text("清除")');
    await pb.waitForTimeout(400);
    await closedSection.locator('button[title="折叠"]').click();
    await pb.waitForTimeout(400);
    check('closed column collapses back', (await pb.locator('button[title^="展开已完结"]').count()) === 1);

    // ---------- 3. 管理员：角色管理 + 里程碑管理 ----------
    await loginAs(pa, 'admin@taskflow.com', 'admin123');
    check('admin sees manage menu', (await pa.locator('header button[title="管理"]').count()) === 1);
    check('B has no manage menu', (await pb.locator('header button[title="管理"]').count()) === 0);

    await openManage(pa, '里程碑管理');
    await pa.waitForSelector('text=新增里程碑', { timeout: 5000 });
    await pa.waitForSelector('text=/\\d+\\/\\d+ · \\d+%/', { timeout: 6000 });
    check('milestone manager shows progress', (await pa.locator('.animate-pop >> text=/\\d+\\/\\d+ · \\d+%/').count()) >= 3);
    await pa.fill('input[placeholder="如：V2.6 · 协作增强迭代"]', 'V9.9 · 冒烟里程碑');
    await pa.locator('.animate-pop input[type="date"]').fill('2026-06-20');
    await pa.click('.animate-pop button:has-text("添加")');
    await pa.waitForSelector('text=里程碑已创建', { timeout: 6000 });
    check('milestone created', (await pa.locator('.animate-pop >> text=V9.9 · 冒烟里程碑').count()) >= 1);
    await pa.click('.animate-pop button[title="关闭"]');
    await pa.waitForTimeout(400);

    // 项目管理：创建项目
    await openManage(pa, '项目管理');
    await pa.waitForSelector('text=新增项目', { timeout: 5000 });
    await pa.waitForSelector('text=/在办 \\d+/', { timeout: 6000 });
    check('project manager shows counts', (await pa.locator('.animate-pop >> text=/在办 \\d+/').count()) >= 2);
    await pa.fill('input[placeholder="项目名称，如：移动端 App"]', '冒烟项目');
    await pa.click('.animate-pop button:has-text("添加")');
    await pa.waitForSelector('text=项目已创建', { timeout: 6000 });
    check('project created', (await pa.locator('.animate-pop >> text=冒烟项目').count()) >= 1);
    await pa.click('.animate-pop button[title="关闭"]');
    await pa.waitForTimeout(400);

    await openManage(pa, '角色管理');
    await pa.waitForSelector('text=新增角色', { timeout: 5000 });
    await pa.fill('input[placeholder="角色名称，如：运营、数据分析"]', '运营');
    await pa.click('.animate-pop button:has-text("添加")');
    await pa.waitForSelector('text=角色已创建', { timeout: 6000 });
    await pa.click('.animate-pop button[title="关闭"]');
    await pa.waitForTimeout(800);
    check('new role column on board (7)', (await pa.locator('section').count()) === 7);
    await openManage(pa, '角色管理');
    await pa.waitForSelector('text=新增角色', { timeout: 5000 });
    const opsRow = pa.locator('.animate-pop div.rounded-xl', { hasText: '运营' }).first();
    await opsRow.locator('button[title="删除角色"]').click();
    await pa.click('button:has-text("确认删除")');
    await pa.waitForSelector('text=角色已删除', { timeout: 6000 });
    await pa.click('.animate-pop button[title="关闭"]');
    await pa.waitForTimeout(600);

    // ---------- 4. 管理员创建议题：指派 + 里程碑 + Scoped 标签 ----------
    await pa.click('button:has-text("新建议题")');
    const modal = pa.locator('.animate-pop').last();
    await modal.locator('input[placeholder="议题要解决什么问题？"]').fill('冒烟-指派给前端的缺陷');
    await modal.locator('button:has-text("前端")').click();
    await pa.waitForTimeout(300);
    // 负责人（FancySelect：点触发器→选项）
    await modal.locator('button:has-text("待认领")').click();
    await pa.locator('body > div button:has-text("陈小航")').first().click();
    await pa.waitForTimeout(200);
    // 所属项目
    await modal.locator('button:has-text("未分配")').click();
    await pa.locator('body > div button:has-text("智能客服平台")').first().click();
    await pa.waitForTimeout(200);
    // 关联里程碑
    await modal.locator('button:has-text("不关联")').click();
    await pa.locator('body > div button:has-text("V2.4 · 体验优化迭代")').first().click();
    await pa.waitForTimeout(200);
    // 富文本描述：加粗 + 列表 + 文本
    const rt = modal.locator('.rich-content');
    await rt.click();
    await pa.keyboard.type('复现步骤：双开标签页必现');
    await modal.locator('button[title="无序列表"]').click();
    check('richtext editor present', (await modal.locator('.rich-content').count()) === 1);
    await modal.locator('button:has-text("缺陷")').click(); // 预设标签 类型::缺陷
    await modal.locator('button:has-text("创建议题")').click();
    await pa.waitForSelector('text=议题已创建', { timeout: 6000 });
    await pa.waitForTimeout(600);

    // 管理员（超级权限）能看到完结按钮
    await pa.locator('.group\\/card', { hasText: '冒烟-指派给前端的缺陷' }).first().click();
    await pa.waitForSelector('.animate-pop >> text=流转记录', { timeout: 8000 });
    check('admin sees complete button', (await pa.locator('.animate-pop button:has-text("完结")').count()) >= 1);
    check('richtext rendered in detail',
      (await pa.locator('.animate-pop .rich-content >> text=复现步骤').count()) >= 1 &&
        (await pa.locator('.animate-pop .rich-content li').count()) >= 1);
    await pa.click('.animate-pop >> button[title="关闭"]');
    await pa.waitForTimeout(300);

    // ---------- 5. B 收到"指派给你"提醒（与自己相关 ✓） ----------
    let arrived = false;
    for (let i = 0; i < 40; i++) {
      if ((await badgeCount(pb)) >= unread0 + 1) { arrived = true; break; }
      await pb.waitForTimeout(1000);
    }
    check('B notified on assignment', arrived, `badge=${await badgeCount(pb)}`);
    await pb.waitForTimeout(1200);
    check('board auto-refreshed with assigned card',
      (await pb.locator('.group\\/card', { hasText: '冒烟-指派给前端的缺陷' }).count()) >= 1);

    // ---------- 6. 提醒降噪：未指派议题不再推送，靠看板轮询 + 横幅发现 ----------
    const badgeBefore = await badgeCount(pb);
    await pa.click('button:has-text("新建议题")');
    const modal2 = pa.locator('.animate-pop').last();
    await modal2.locator('input[placeholder="议题要解决什么问题？"]').fill('冒烟-待认领议题');
    await modal2.locator('button:has-text("前端")').click();
    await modal2.locator('button:has-text("创建议题")').click();
    await pa.waitForSelector('text=议题已创建', { timeout: 6000 });

    let bannerBack = false;
    for (let i = 0; i < 25; i++) {
      if ((await pb.locator('text=个议题待认领').count()) >= 1) { bannerBack = true; break; }
      await pb.waitForTimeout(1000);
    }
    check('unclaimed discovered via board poll (banner)', bannerBack);
    check('no bell spam for unclaimed (降噪)', (await badgeCount(pb)) === badgeBefore,
      `badge=${await badgeCount(pb)} expected=${badgeBefore}`);

    // ---------- 7. B 通知直达详情：里程碑/标签可见 + 验收权限 + @评论 + 流转 ----------
    await pb.click('button[title="消息提醒"]');
    await pb.click('button:has-text("冒烟-指派给前端的缺陷")');
    await pb.waitForSelector('.animate-pop >> text=流转记录', { timeout: 8000 });
    check('detail shows milestone chip', (await pb.locator('.animate-pop >> text=V2.4').count()) >= 1);
    check('detail shows scoped label', (await pb.locator('.animate-pop >> text=缺陷').count()) >= 1);
    check('B (frontend) has no complete button',
      (await pb.locator('.animate-pop button:has-text("完结")').count()) === 0);
    check('acceptance hint shown', (await pb.locator('.animate-pop >> text=验收完结').count()) >= 1);

    const ta = pb.locator('.animate-pop textarea');
    await ta.click();
    await pb.keyboard.type('进展同步 @');
    await pb.waitForSelector('text=选择要提及的成员', { timeout: 4000 });
    await pb.keyboard.type('张');
    await pb.waitForTimeout(300);
    await pb.keyboard.press('Enter');
    await pb.waitForTimeout(250);
    check('mention inserted', (await ta.inputValue()).includes('@张小芸'));
    await pb.keyboard.type('已开始处理');
    await pb.locator('.animate-pop form button[type="submit"]').click();
    await pb.waitForTimeout(900);
    check('mention rendered in timeline', (await pb.locator('.animate-pop >> text=@张小芸').count()) >= 1);

    await pb.click('.animate-pop >> button:has-text("流转")');
    const tdialog = pb.locator('.animate-pop').last();
    await tdialog.locator('button:has-text("测试")').click();
    await tdialog.locator('textarea').fill('自测通过，请回归。');
    await tdialog.locator('button:has-text("确认流转")').click();
    await pb.waitForSelector('text=议题已流转到「测试」', { timeout: 6000 });
    await pb.waitForTimeout(600);
    check('transfer note in timeline', (await pb.locator('.animate-pop >> text=自测通过').count()) >= 1);
    await pb.click('.animate-pop >> button[title="关闭"]');
    await pb.waitForTimeout(400);

    // ---------- 7b. 可见性收口：前端账号看不到高层视图 ----------
    check('B no gantt nav', (await pb.locator('nav a:has-text("甘特图")').count()) === 0)
    check('B no dashboard nav', (await pb.locator('nav a:has-text("数据面板")').count()) === 0)
    check('B no admin nav', (await pb.locator('nav a:has-text("管理看板")').count()) === 0)
    // 直接访问 /gantt 被重定向回看板
    await pb.goto(BASE + '/gantt', { waitUntil: 'networkidle' })
    await pb.waitForTimeout(600)
    check('B /gantt redirected to board', (await pb.locator('text=我的队列').count()) >= 1)
    check('card shows project chip', (await pb.locator('.group\\/card >> text=智能客服平台').count()) >= 1)

    // ---------- 8. 个人中心改显示名称 ----------
    await pb.click('button[title="个人中心"]');
    await pb.waitForSelector('text=显示名称', { timeout: 5000 });
    await pb.fill('input[placeholder*="留空则显示用户名"]', '航仔');
    await pb.click('.animate-pop button:has-text("保存")');
    await pb.waitForSelector('text=个人资料已更新', { timeout: 6000 });
    await pb.waitForTimeout(600);
    check('display name updated in header', (await pb.locator('header >> text=航仔').count()) >= 1);

    // ---------- 9. 拖拽：同列排序（浮层跟手）+ 拖入折叠细条触发流转 ----------
    const col = pb.locator('section', { hasText: '我的队列' }).first();
    const cards = col.locator('.group\\/card');
    const firstTitle = (await cards.nth(0).locator('p').first().innerText()).trim();
    const c0 = await cards.nth(0).boundingBox();
    const c1 = await cards.nth(1).boundingBox();
    await pb.mouse.move(c0.x + c0.width / 2, c0.y + c0.height / 2);
    await pb.mouse.down();
    let followOk = true;
    for (let i = 1; i <= 10; i++) {
      const cx = c0.x + c0.width / 2;
      const cy = c0.y + c0.height / 2 + ((c1.y + c1.height / 2 + 20 - (c0.y + c0.height / 2)) * i) / 10;
      await pb.mouse.move(cx, cy);
      await pb.waitForTimeout(40);
      if (i >= 4) {
        const ob = await pb.locator('.rotate-2').boundingBox().catch(() => null);
        if (ob) {
          const inside = cx >= ob.x - 6 && cx <= ob.x + ob.width + 6 && cy >= ob.y - 6 && cy <= ob.y + ob.height + 6;
          if (!inside) followOk = false;
        }
      }
    }
    await pb.mouse.up();
    await pb.waitForTimeout(900);
    check('drag overlay follows cursor', followOk);
    const newFirst = (await cards.nth(0).locator('p').first().innerText()).trim();
    check('same-column reorder applied', newFirst !== firstTitle, `${firstTitle} -> ${newFirst}`);

    await pb.locator('section', { hasText: '后端' }).first().locator('button[title="折叠队列"]').click();
    await pb.waitForTimeout(400);
    const dragCard = cards.nth(0);
    const db = await dragCard.boundingBox();
    const sb = await pb.locator('button[title*="展开 后端"]').boundingBox();
    await pb.mouse.move(db.x + db.width / 2, db.y + db.height / 2);
    await pb.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await pb.mouse.move(
        db.x + db.width / 2 + ((sb.x + sb.width / 2 - (db.x + db.width / 2)) * i) / 12,
        db.y + db.height / 2 + ((sb.y + 200 - (db.y + db.height / 2)) * i) / 12
      );
      await pb.waitForTimeout(35);
    }
    await pb.mouse.up();
    await pb.waitForSelector('text=流转议题', { timeout: 5000 });
    check('drag to strip opens transfer dialog (preset)',
      (await pb.locator('.animate-pop >> text=选择目标角色').count()) === 0);
    await pb.click('.animate-pop >> button:has-text("取消")');
    await pb.waitForTimeout(400);

    // ---------- 10. 我的任务（前端账号）----------
    await pb.click('a:has-text("我的任务")');
    await pb.waitForSelector('text=指派给我', { timeout: 6000 });
    await pb.waitForTimeout(900);
    check('my tasks renders', (await pb.locator('.card.group').count()) >= 2);

    // ---------- 10b. 全局项目选择器（前端账号）：选项目→看板过滤 + 新建默认归属 ----------
    await pb.click('a:has-text("团队看板")');
    await pb.waitForSelector('text=我的队列', { timeout: 6000 });
    await pb.waitForTimeout(600);
    const totalBefore = await pb.locator('.group\\/card').count();
    await pb.locator('header button:has-text("全部项目")').click();
    await pb.waitForTimeout(400);
    await pb.locator('body > div button:has-text("数据洞察中台")').first().click();
    await pb.waitForTimeout(700);
    check('scope title shows project', (await pb.locator('h1:has-text("数据洞察中台")').count()) >= 1);
    const totalScoped = await pb.locator('.group\\/card').count();
    check('scope filters board', totalScoped < totalBefore, `${totalBefore} -> ${totalScoped}`);
    // 新建议题默认带该项目
    await pb.click('button:has-text("新建议题")');
    await pb.waitForSelector('.animate-pop >> text=所属项目', { timeout: 5000 });
    await pb.waitForTimeout(700); // 等项目列表加载，FancySelect 回填选中项
    check('new issue defaults to scoped project',
      (await pb.locator('.animate-pop button:has-text("数据洞察中台")').count()) >= 1);
    await pb.locator('.animate-pop button[title="关闭"]').click();
    await pb.waitForTimeout(300);
    // 恢复全部项目
    await pb.locator('header button:has-text("数据洞察中台")').click();
    await pb.waitForTimeout(400);
    await pb.locator('body > div button:has-text("全部项目")').first().click();
    await pb.waitForTimeout(500);

    // ---------- 11. 高层视图（管理员 pa）：甘特图刻度/缩放/拖拽改时间 + 管理看板 ----------
    await pa.click('nav a:has-text("甘特图")');
    await pa.waitForSelector('text=拖动条形调整起止时间', { timeout: 8000 });
    await pa.waitForTimeout(1000);
    const bars = pa.locator('.cursor-grab');
    check('gantt renders bars', (await bars.count()) >= 8, `bars=${await bars.count()}`);
    check('gantt today marker', (await pa.locator('div.rounded-t-md.bg-rose-500').count()) === 1);

    // 时间刻度切换（含小时）
    await pa.click('button[title="按周展示"]');
    await pa.waitForTimeout(400);
    await pa.click('button[title="按月展示"]');
    await pa.waitForTimeout(400);
    await pa.click('button[title="按时展示"]');
    await pa.waitForTimeout(500);
    check('gantt hour scale hint', (await pa.locator('text=10 分钟').count()) >= 1);
    await pa.click('button[title="按日展示"]');
    await pa.waitForTimeout(400);
    check('gantt scale switch ok', (await pa.locator('button[title="按月展示"]').count()) === 1);
    // 缩放（10%~300%）
    await pa.click('button[title="放大"]');
    await pa.waitForTimeout(300);
    check('gantt zoom shows pct', (await pa.locator('text=/\\d+%/').count()) >= 1);

    // 分组切换
    await pa.click('button[title="按项目分组"]');
    await pa.waitForTimeout(500);
    check('gantt group by project', (await pa.locator('text=智能客服平台').count()) >= 1);

    // 拖拽一根进行中的条形改时间 → 落库 toast
    const movable = bars.first();
    const mb = await movable.boundingBox();
    await pa.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
    await pa.mouse.down();
    await pa.mouse.move(mb.x + mb.width / 2 + 90, mb.y + mb.height / 2, { steps: 10 });
    await pa.waitForTimeout(300);
    check('gantt drag guide badge appears', (await pa.locator('span.bg-violet-600').count()) >= 1);
    await pa.mouse.up();
    await pa.waitForSelector('text=时间已调整为', { timeout: 6000 });
    check('gantt drag commits time change', true);

    // 管理看板
    await pa.click('nav a:has-text("管理看板")');
    await pa.waitForSelector('text=项目投入分析', { timeout: 8000 });
    await pa.waitForTimeout(1200);
    check('admin board summary cards', (await pa.locator('text=平均交付周期').count()) >= 1);
    check('admin board project table', (await pa.locator('text=参与人数').count()) >= 1);
    check('admin board charts', (await pa.locator('.recharts-responsive-container').count()) === 2);

    // 项目下钻：点击项目行 → 成员工时明细 + 延期分析
    await pa.locator('table tbody tr').first().click();
    await pa.waitForSelector('.animate-pop >> text=成员工时明细', { timeout: 6000 });
    check('project drill-down members', (await pa.locator('.animate-pop >> text=工时(小时)').count()) >= 1);
    check('project drill-down overdue', (await pa.locator('.animate-pop >> text=平均延期').count()) >= 1);
    await pa.click('.animate-pop button[title="关闭"]');
    await pa.waitForTimeout(400);

    // 数据面板
    await pa.click('nav a:has-text("数据面板")');
    await pa.waitForSelector('text=议题完结率', { timeout: 8000 });
    await pa.waitForTimeout(1500);
    check('dashboard 5 charts', (await pa.locator('.recharts-responsive-container').count()) === 5);

    // ---------- 11b. 系统设置：审批开关 + 成员管理 ----------
    await openManage(pa, '系统设置');
    await pa.waitForSelector('.animate-pop >> text=注册需管理员审批', { timeout: 6000 });
    await pa.waitForSelector('.animate-pop table tbody tr', { timeout: 6000 });
    check('system settings members table', (await pa.locator('.animate-pop >> text=成员管理').count()) >= 1);
    check('system settings has demo members', (await pa.locator('.animate-pop table tbody tr').count()) >= 6);
    // 开启审批
    await pa.locator('.animate-pop button[role="switch"]').click();
    await pa.waitForSelector('text=已开启注册审批', { timeout: 6000 });
    await pa.click('.animate-pop button[title="关闭"]');
    await pa.waitForTimeout(400);

    // 新窗口注册 → 待审批，不能直接进
    const ctxC = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const pc = await ctxC.newPage();
    await pc.goto(BASE + '/login', { waitUntil: 'networkidle' });
    await pc.click('button:has-text("注册")');
    await pc.waitForTimeout(300);
    await pc.fill('input[placeholder="2-50 个字符"]', 'penduser');
    await pc.fill('input[type="email"]', 'penduser@t.com');
    await pc.fill('input[type="password"]', 'pass1234');
    check('register shows approval hint', (await pc.locator('text=已开启注册审批').count()) >= 1);
    await pc.click('button:has-text("注册并进入")');
    await pc.waitForSelector('text=管理员审批', { timeout: 6000 });
    check('pending register stays on login', (await pc.locator('text=管理员审批').count()) >= 1);
    // 待审批账号登录被拒
    await pc.fill('input[placeholder="邮箱或用户名"]', 'penduser');
    await pc.fill('input[type="password"]', 'pass1234');
    await pc.click('button:has-text("进入工作台")');
    await pc.waitForSelector('text=等待管理员审批', { timeout: 6000 });
    check('pending login blocked', (await pc.locator('text=等待管理员审批').count()) >= 1);

    // 管理员审批通过
    await openManage(pa, '系统设置');
    await pa.waitForSelector('.animate-pop tr:has-text("penduser")', { timeout: 6000 });
    await pa.locator('.animate-pop tr:has-text("penduser") button[title="通过审批"]').click();
    await pa.waitForSelector('text=已通过', { timeout: 6000 });
    await pa.waitForTimeout(400);
    // 关回审批开关，避免影响后续
    await pa.locator('.animate-pop button[role="switch"]').click();
    await pa.waitForTimeout(400);
    await pa.click('.animate-pop button[title="关闭"]');
    await pa.waitForTimeout(300);
    // 通过后可登录
    await pc.fill('input[placeholder="邮箱或用户名"]', 'penduser');
    await pc.fill('input[type="password"]', 'pass1234');
    await pc.click('button:has-text("进入工作台")');
    await pc.waitForSelector('button[title="个人中心"]', { timeout: 8000 });
    check('approved user can login', true);
    await ctxC.close();

    // ---------- 12. 截图 + 无 JS 错误 ----------
    await pb.click('a:has-text("团队看板")');
    await pb.waitForTimeout(1200);
    await pb.screenshot({ path: 'shot-team-board.png' });
    check('no page JS errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('collab flow completed', false, String(e).slice(0, 400));
  } finally {
    await browser.close();
  }

  const passed = results.filter(Boolean).length;
  console.log(`\nRESULT: ${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})();
