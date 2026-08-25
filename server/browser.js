// 此模块是后续“求职 agent”复用的浏览器自动化地基。
import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';

const PAGE_TIMEOUT_MS = 15_000;
let browserPromise = null;

export class RenderedPageError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'RenderedPageError';
    this.statusCode = statusCode;
  }
}

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = import('playwright').then(({ chromium }) => {
      if (!chromium) throw new Error('Playwright unavailable');
      return chromium.launch({ headless: true, timeout: PAGE_TIMEOUT_MS });
    }).catch((error) => {
      browserPromise = null;
      const message = error?.code === 'ERR_MODULE_NOT_FOUND'
        ? '链接抓取功能当前不可用，请手动粘贴 JD 文本。'
        : '浏览器环境未就绪，请手动粘贴 JD 文本。';
      throw new RenderedPageError(message);
    });
  }

  return browserPromise;
}

async function closeBrowser() {
  const activeBrowserPromise = browserPromise;
  browserPromise = null;

  if (activeBrowserPromise) {
    try {
      const browser = await activeBrowserPromise;
      await browser.close();
    } catch {
      // 浏览器未能启动或已关闭时，无需额外处理。
    }
  }
}

process.once('beforeExit', () => {
  void closeBrowser();
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    closeBrowser().finally(() => process.exit(signal === 'SIGINT' ? 130 : 0));
  });
}

function cleanText(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function extractReadableText(html, url) {
  const dom = new JSDOM(html, { url });

  try {
    const article = new Readability(dom.window.document).parse();
    return cleanText(article?.textContent || '');
  } finally {
    dom.window.close();
  }
}

function withTimeout(promise, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new RenderedPageError(message, 504)), PAGE_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function fetchRenderedText(url) {
  let page;

  try {
    const browser = await withTimeout(getBrowser(), '抓取岗位页面超时，请手动粘贴 JD 文本。');
    page = await withTimeout(browser.newPage(), '打开岗位页面超时，请手动粘贴 JD 文本。');
    page.setDefaultNavigationTimeout(PAGE_TIMEOUT_MS);
    page.setDefaultTimeout(PAGE_TIMEOUT_MS);
    const [title, html, bodyText] = await withTimeout((async () => {
      await page.goto(url, { timeout: PAGE_TIMEOUT_MS, waitUntil: 'networkidle' });
      return Promise.all([
        page.title(),
        page.content(),
        page.evaluate(() => document.body?.innerText || ''),
      ]);
    })(), '抓取岗位页面超时，请手动粘贴 JD 文本。');
    const text = extractReadableText(html, url) || cleanText(bodyText);

    if (!text) {
      throw new RenderedPageError('未能从该页面提取到岗位正文，请手动粘贴 JD 文本。', 422);
    }

    return { title: cleanText(title), text };
  } catch (error) {
    if (error instanceof RenderedPageError) {
      throw error;
    }

    if (error?.name === 'TimeoutError') {
      throw new RenderedPageError('抓取岗位页面超时，请稍后重试或手动粘贴 JD 文本。', 504);
    }

    throw new RenderedPageError('无法渲染该岗位页面，可能需要登录或网站拒绝抓取。请手动粘贴 JD 文本。');
  } finally {
    await page?.close().catch(() => {});
  }
}
