import { chromium } from 'playwright';
import { mkdir } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'screenshots');
await mkdir(outDir, { recursive: true });

let browser;
try {
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
} catch {
  browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
}

async function shotPage(page, filePath, name, viewport) {
  await page.setViewportSize(viewport);
  const qIdx = filePath.indexOf('?');
  const htmlPath = qIdx >= 0 ? filePath.slice(0, qIdx) : filePath;
  const query = qIdx >= 0 ? filePath.slice(qIdx) : '';
  await page.goto(pathToFileURL(path.join(root, htmlPath)).href + query, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);
  const out = path.join(outDir, name);
  await page.screenshot({ path: out, fullPage: true });
  console.log('Wrote', out);
}

const page = await browser.newPage();

await shotPage(page, path.join(root, 'admin/平面点列表.html'), 'PRD-配图-平面点-列表.png', { width: 1440, height: 900 });
await shotPage(page, path.join(root, 'demo/rental-create-waypoints.html'), 'PRD-配图-下单-途径点.png', { width: 390, height: 844 });
await shotPage(page, path.join(root, 'demo/rental-detail-waypoints.html?status=pending_depart'), 'PRD-配图-详情-准备发车.png', { width: 390, height: 844 });
await shotPage(page, path.join(root, 'demo/rental-detail-waypoints.html?status=delivering_start'), 'PRD-配图-详情-配送中.png', { width: 390, height: 844 });
await shotPage(page, path.join(root, 'demo/rental-detail-waypoints.html?status=waiting_at_station'), 'PRD-配图-详情-到站等待.png', { width: 390, height: 844 });
await shotPage(page, path.join(root, 'demo/rental-detail-waypoints.html?status=rental_warn'), 'PRD-配图-详情-租期即将到期.png', { width: 390, height: 844 });

await browser.close();
