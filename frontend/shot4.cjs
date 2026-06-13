const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  await page.goto('http://127.0.0.1:5173/login', { waitUntil: 'networkidle' });
  await page.fill('input[placeholder="邮箱或用户名"]', 'frontend@taskflow.com');
  await page.fill('input[type="password"]', 'demo123');
  await page.click('button[type="submit"]');
  await page.waitForSelector('text=我的队列', { timeout: 10000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'shot-board.png' });
  // 新建议题弹窗（看标签一行 + 富文本）
  await page.click('button:has-text("新建议题")');
  await page.waitForSelector('.animate-pop >> text=所属项目', { timeout: 6000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'shot-modal.png' });
  await browser.close();
  console.log('done');
})();
