// Smoke test: boots throwaway WordPress sites (Playground) with this plugin mounted and checks the main flows.
// Run from the repo root: node tests/smoke.cjs            every part, side by side (first run downloads WordPress)
//                         node tests/smoke.cjs access     one part: reading, accounts, shop, access or book3d
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

// CORPORATE_BOOK_DIR tests another copy of the plugin, e.g. the unpacked release zip.
const ROOT = process.env.CORPORATE_BOOK_DIR || path.resolve(__dirname, '..');
const NAMES = ['reading', 'accounts', 'shop', 'access', 'book3d'];
const PART = process.argv[2] || '';
const PORT = 9400 + Math.max(0, NAMES.indexOf(PART));
// The live site's PHP version; CB_PHP=8.3 tests another one.
const PHP = process.env.CB_PHP || '8.5';
const BASE = `http://127.0.0.1:${PORT}`;
const CLI = '@wp-playground/cli@3.1.64';
const PHP_ERRORS = /Fatal error|Warning:|Notice:|Deprecated:/;
const SUBSCRIBE_URL = 'https://example.com/subscribe';
const XSS = '"></script><img src=x onerror=alert(1)>';

// Minimal valid PDF with one line of text per page, so no binary fixture is needed.
function makePdf(pages) {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const kids = [];
  for (let i = 1; i <= pages; i++) {
    const text = `BT /F1 48 Tf 72 700 Td (Page ${i}) Tj ET`;
    objs.push(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${objs.length} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages} >>`;
  let out = '%PDF-1.4\n';
  const offsets = objs.map((obj, i) => { const at = out.length; out += `${i + 1} 0 obj\n${obj}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

async function waitFor(ready, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 1000))) {
    if (ready()) return;
  }
  throw new Error('WordPress did not start in time');
}

// A magazine of its own for a check, open to everyone or not.
const make = async (title, data = {}) => {
  const form = new URLSearchParams({ action: 'cb_test_book', title, ...data, fields: JSON.stringify(data.fields || {}) });
  return (await (await fetch(`${BASE}/wp-admin/admin-ajax.php`, { method: 'POST', body: form })).json()).data;
};
// Another worker of the test server can answer with what was there a moment ago, so ask until it is as expected.
const read = async (url, ready, init) => {
  let res, body = '';
  for (let i = 0; i < 10; i++) {
    res = await fetch(url, init);
    body = await res.text();
    if (ready(body, res)) break;
    await new Promise((r) => setTimeout(r, 700));
  }
  return { res, body };
};
// The magazine in the pop-up: its page, whether it is locked, and the text of its bar.
const popup = (p) => p.evaluate(() => { const b = window.CORPORATE_BOOK && window.CORPORATE_BOOK.activeLightBox; const a = b && b.app; return a && a.pageCount && a.container ? { page: a.currentPageNumber, lock: a.container.find('.cb-lock').is(':visible'), free: a.container.find('.cb-free-pages').text(), bar: a.container.find('.cb-pop-bar .cb-mark-add').length } : null; });
const waitPopup = async (p) => { for (let i = 0; i < 80; i++) { const s = await popup(p).catch(() => null); if (s && s.bar) return s; await p.waitForTimeout(500); } return {}; };

// Settings most parts start from: the lock on, a member role that counts as subscribed.
const LOCKED = { subscription_enable: 'true', subscription_url: SUBSCRIBE_URL, subscription_preview_percent: '10', subscription_roles: 'cb_member' };
const PARTS = {};

// ---- Reading: settings, the lock and the free pages, the editor, the viewer ----
PARTS.reading = async ({ browser, page, fixtures, check, jsErrors, missingAssets, seen, settingsUrl, field, reloadUntil, saveSettings, hasFile, visit, pastEnd, setPrint, editLink, lastMail }) => {
  let html = await (await page.goto(`${BASE}/wp-admin/plugins.php`)).text();
  check(await page.$('tr.active[data-plugin="3d-corporate-book/3d-corporate-book.php"]') !== null, 'plugin activates');
  check(!PHP_ERRORS.test(html), 'Plugins screen has no PHP errors');

  html = await (await page.goto(settingsUrl)).text();
  check(!PHP_ERRORS.test(html), 'Global Settings page has no PHP errors');
  check(await page.$('#corporate_book_zoom_ratio') !== null && await page.$('#corporate_book_text_share') !== null, 'TOP FEATURES fields are shown');
  check(await page.$('#corporate_book_enable_download') === null && await page.$('#corporate_book_enable_print') === null
    && await page.$('#corporate_book_text_download_PDF_file') === null
    && !/download|print/i.test(await field('more_controls') || ''), 'settings have no download or print options');
  await page.evaluate((xss) => {
    document.querySelector('#corporate_book_zoom_ratio').value = '2.5';
    document.querySelector('#corporate_book_scroll_wheel').value = 'true';
    document.querySelector('#corporate_book_text_share').value = xss;
  }, XSS);
  await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('[name="corporate_book_settings_submit"]').click())]);
  await reloadUntil(settingsUrl, async () => await field('zoom_ratio') === '2.5');
  check(await page.inputValue('#corporate_book_zoom_ratio') === '2.5', 'settings persist after save');

  // Subscription tab (plan Task 1).
  await saveSettings({ subscription_url: 'javascript:alert(1)' }, { subscription_url: '' }).catch(() => '');
  check(await field('subscription_url') === '', 'unsafe subscribe link rejected');
  html = await saveSettings({ subscription_roles: 'subscriber' }).catch(() => '');
  check(html.includes('cb-role-warning'), 'subscriber role warning shown');
  await saveSettings({ subscription_enable: 'true', subscription_url: SUBSCRIBE_URL, subscription_preview_percent: '10', subscription_roles: 'cb_member, Bad Role!, cb_reader' },
    { subscription_enable: 'true', subscription_url: SUBSCRIBE_URL, subscription_preview_percent: '10', subscription_roles: 'cb_member,badrole' }).catch(() => '');
  const got = [await field('subscription_enable'), await field('subscription_url'), await field('subscription_preview_percent'), await field('subscription_roles')].join(' ');
  check(got === `true ${SUBSCRIBE_URL} 10 cb_member,badrole`, `subscription settings persist (${got})`);

  jsErrors.length = 0;
  html = await reloadUntil(`${BASE}/?pagename=book-test`, () => page.evaluate(() => (window.corporateBookWPGlobal || {}).zoomRatio === 2.5));
  check(!PHP_ERRORS.test(html), 'front page has no PHP errors (includes unknown book id)');
  await page.waitForSelector('.df-container', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(5000);
  const found = `title=${(html.match(/<title>([^<]*)/) || [])[1]} _df_book=${(html.match(/_df_book/g) || []).length}`;
  check(await page.$$eval('.df-container', (e) => e.length) >= 1, `embedded book renders (${found})`);
  check(await page.$$eval('.df-ui-download, .df-ui-print, a[download]', (e) => e.length) === 0
    && !/downloadPDFFile|enableDownload|showPrintControl/.test(html), 'viewer has no download or print control');
  const viewerJs = await (await page.request.get(`${BASE}/wp-content/plugins/3d-corporate-book/assets/js/corporate_book.min.js`)).text();
  check(!/showDownloadControl|showPrintControl|printHandler|df-print-frame|downloadPDFFile|df-ui-download|canPrint/.test(viewerJs), 'viewer script has no download or print code');
  check(await page.$$eval('._df_thumb', (e) => e.length) === 1, 'popup thumb renders');
  const zoomRatio = await page.evaluate(() => window.corporateBookWPGlobal && window.corporateBookWPGlobal.zoomRatio);
  check(zoomRatio === 2.5, 'saved zoom ratio reaches the viewer as a number');
  check(!seen.dialog, 'script in a saved setting does not run');
  check(jsErrors.length === 0, `no JavaScript errors ${jsErrors.join(' | ')}`);
  check(missingAssets.length === 0, `no missing plugin files ${missingAssets.join(' ')}`);

  // Subscription lock (plan Tasks 2-3): guest, non-subscriber and subscriber see different books.
  // Library and cover cards, as a guest: every book shows its card, even a locked one without a preview.
  const lib = await browser.newContext();
  const l = await lib.newPage();
  l.setDefaultTimeout(90000);
  const libraryHtml = await (await l.goto(`${BASE}/?pagename=library-test`)).text();
  const year = String(new Date().getFullYear());
  check(await l.$$eval('.cb-library .cb-library-item .cb-thumb-card', (e) => e.length) >= 2 && await l.$(`.cb-library-years .cb-filter[data-filter="${year}"]`) !== null
    && !PHP_ERRORS.test(libraryHtml), 'library shows every book as a card with year buttons');
  check(await l.$('.cb-thumb-card .cb-cover img[src*="cover.png"]') !== null && (await l.$eval('.cb-thumb-card .cb-preview-button', (e) => e.textContent)).trim() === 'Read Magazine',
    'cards show the cover image and a Read Magazine button');
  await l.click('.cb-library-years .cb-filter[data-filter="all"]');
  await l.click(`.cb-library-years .cb-filter[data-filter="${year}"]`);
  check(await l.$$eval('.cb-library-item', (e) => e.filter((i) => !i.hidden).length) >= 1
    && await l.$eval(`.cb-library-years .cb-filter[data-filter="${year}"]`, (e) => e.classList.contains('cb-active')), 'year filter keeps that year and marks its chip');
  await l.click('.cb-library-years .cb-filter[data-filter="all"]').catch(() => {});
  await l.click('.cb-library-filter .cb-filter[data-filter="cat-asia"]').catch(() => {});
  check(await l.$$eval('.cb-library-item', (e) => e.filter((i) => i.offsetParent).length) === 1 && await l.$('.cb-library-years .cb-filter[data-filter="2019"]') !== null, 'library filters by category (Asia) and files books under a year category (2019)');
  const asiaYear = await l.$$eval('.cb-library-item', (e) => (e.find((i) => i.offsetParent) || { getAttribute: () => '' }).getAttribute('data-filters').split(' ')[0]).catch(() => '');
  const otherYear = await l.$$eval('.cb-library-years .cb-filter', (b, y) => (b.map((x) => x.getAttribute('data-filter')).find((f) => f !== 'all' && f !== y) || ''), asiaYear).catch(() => '');
  if (otherYear) await l.click(`.cb-library-years .cb-filter[data-filter="${otherYear}"]`).catch(() => {});
  const noneShown = await l.$$eval('.cb-library-item', (e) => e.filter((i) => i.offsetParent).length);
  await l.click(`.cb-library-years .cb-filter[data-filter="${asiaYear}"]`).catch(() => {});
  check((!otherYear || noneShown === 0) && await l.$$eval('.cb-library-item', (e) => e.filter((i) => i.offsetParent).length) === 1
    && await l.$eval('.cb-library-filter .cb-filter[data-filter="cat-asia"]', (e) => e.classList.contains('cb-active')).catch(() => false), `year and brand filter together (${asiaYear}/${otherYear}: ${noneShown})`);
  check(await l.$('.cb-library-bar .cb-library-search') === null && /Brand/.test(await l.$eval('.cb-library-bar', (e) => e.textContent).catch(() => '')), 'filter panel has Year and Brand, no search box');
  await lib.close();
  let v = await visit(null);
  check(hasFile(v.body, 'corporate_book_pdf=') && hasFile(v.body, 'start=1') && !hasFile(v.body, 'cb-test/sample.pdf') && !v.body.includes('cb-sign-in'), 'guest gets the free preview (from the protected link, never the file)');
  check(!PHP_ERRORS.test(v.body), 'guest page has no PHP errors');
  check(await v.p.$eval('.cb-thumb-card .cb-thumb-title', (e) => e.textContent).catch(() => '') === 'Test Book'
    && await v.p.$('.cb-thumb-card .cb-preview-button') !== null, 'thumbnail shows the title and a Preview button to everyone');
  await pastEnd(v.p);
  await v.p.waitForSelector('.cb-lock', { state: 'visible', timeout: 30000 }).catch(() => {});
  check(await v.p.$eval('.cb-lock-title', (e) => e.textContent).catch(() => '') === 'Your free preview has ended'
    && await v.p.isVisible(`.cb-lock a.cb-lock-subscribe[href="${SUBSCRIBE_URL}"]`)
    && await v.p.isVisible('.cb-lock form.cb-signin'), 'guest sees the preview-ended panel with Subscribe and a sign-in form');
  await v.p.click('.cb-lock .cb-signin [name="log"]').catch(() => {});
  await v.p.keyboard.type('ab');
  check(await v.p.$eval('.cb-lock .cb-signin [name="log"]', (e) => e.value).catch(() => '') === 'ab', 'readers can type in the sign-in form over the book');
  const fits = await v.p.$eval('.cb-lock', (e) => { const c = e.offsetParent.getBoundingClientRect(), r = e.getBoundingClientRect(); return getComputedStyle(e).overflowY === 'auto' && r.bottom <= c.bottom + 1; }).catch(() => false);
  check(fits, 'preview-ended panel stays inside the book and scrolls');
  check(/no-cache|no-store/.test(v.res.headers()['cache-control'] || ''), 'locked page is not cacheable');
  await v.ctx.close();
  v = await visit('reader');
  check(hasFile(v.body, 'start=1') && !hasFile(v.body, 'cb-test/sample.pdf'), 'reader gets preview only');
  // Signing in does not open a second free window: the account shares the window this browser already used.
  const readerBook = (v.body.match(/corporate_book_pdf=(\d+)/) || [])[1];
  await v.p.request.get(`${BASE}/?corporate_book_pdf=${readerBook}&start=1`);
  const second = readerBook ? Buffer.from(await (await v.p.request.get(`${BASE}/?corporate_book_pdf=${readerBook}&start=3`)).body()).toString('latin1') : '';
  check(/\(Page 1\)/.test(second) && !/\(Page 3\)/.test(second), 'a signed-in reader gets the same single free window, not a new one');
  await pastEnd(v.p);
  await v.p.waitForSelector(`.cb-lock a[href="${SUBSCRIBE_URL}"]`, { state: 'visible', timeout: 30000 }).catch(() => {});
  check(await v.p.isVisible(`.cb-lock a[href="${SUBSCRIBE_URL}"]`), 'reader sees lock after preview');
  await v.ctx.close();
  v = await visit('member');
  check(hasFile(v.body, '?corporate_book_pdf=') && !hasFile(v.body, 'cb-test/preview.pdf'), 'member gets full book through the protected link');
  await v.ctx.close();

  // Per-book Subscription setting and "Create preview" (plan Task 5), as the admin.
  const editUrl = await editLink('Test Book');
  // Free preview from any page: only the reader's window is real (10% of the 3-page sample is 1 page).
  const testBookId = new URL(editUrl).searchParams.get('post');
  // One free window per reader, kept in a cookie: asking for another page later gets the first window again.
  const pages = (r) => r.arrayBuffer().then((b) => { const t = Buffer.from(b).toString('latin1'); return [1, 2, 3].filter((n) => t.includes(`(Page ${n})`)).join() + (t.includes('Subscribe to read this page') ? '+locked' : ''); });
  const firstVisit = await fetch(`${BASE}/?corporate_book_pdf=${testBookId}&start=1`);
  const cookie = (firstVisit.headers.get('set-cookie') || '').split(';')[0];
  const again = await pages(await fetch(`${BASE}/?corporate_book_pdf=${testBookId}&start=3`, { headers: { cookie } }));
  check(/^cb_free=/.test(cookie) && again === '1+locked', `a reader gets only one free window per book, even when asking for another page (${again})`);
  // Another reader at the same address (a CDN, an office, mobile data) gets their own.
  const other = await pages(await fetch(`${BASE}/?corporate_book_pdf=${testBookId}&start=3`));
  check(other === '1,3+locked', `another reader on the same network gets their own free pages (${other})`);
  const full = await fetch(`${BASE}/?corporate_book_pdf=${testBookId}`);
  check(full.status === 403, `the full PDF still needs access (${full.status})`);
  const startCtx = await browser.newContext();
  const sp = await startCtx.newPage();
  sp.setDefaultTimeout(90000);
  await sp.goto(`${BASE}/?pagename=book-test#cbstart-3`);
  await sp.waitForFunction(() => { const a = window.jQuery && window.jQuery('._df_book').data('df-app'); return a && a.pageCount; }, null, { timeout: 60000 }).catch(() => {});
  await sp.waitForTimeout(2500);
  const opened = () => sp.evaluate(() => { const a = window.jQuery('._df_book').data('df-app'); return `${a.currentPageNumber} ${window['option_' + document.querySelector('._df_book').id].cbLock.window.start}`; }).catch(() => '');
  const startsAt = await opened();
  await sp.goto(`${BASE}/?pagename=library-test`);
  await sp.goto(`${BASE}/?pagename=book-test#cbstart-2`);
  await sp.waitForFunction(() => { const a = window.jQuery && window.jQuery('._df_book').data('df-app'); return a && a.pageCount; }, null, { timeout: 60000 }).catch(() => {});
  await sp.waitForTimeout(1500);
  check(/ 3$/.test(startsAt) && / 3$/.test(await opened()), `a start link opens a new reader's free pages there, and a second link does not move them (${startsAt} / ${await opened()})`);
  await sp.evaluate(() => window.jQuery('._df_book').data('df-app').gotoPage(1)).catch(() => {});
  await sp.waitForTimeout(1200);
  check(!(await sp.isVisible('._df_book .cb-lock').catch(() => false)), 'the cover shows without the lock when the free pages start further in');
  await sp.evaluate(() => window.jQuery('._df_book').data('df-app').gotoPage(2)).catch(() => {});
  await sp.waitForSelector('._df_book .cb-lock', { state: 'visible', timeout: 20000 }).catch(() => {});
  check(await sp.$('._df_book .cb-lock .cb-lock-from') === null, 'the panel has no button to start another free preview');
  await startCtx.close();
  // Preview link from a page: the book's editor copies it from the bar under the book; it moves the free preview there.
  await page.goto(`${BASE}/?pagename=book-test`);
  await page.waitForSelector('.cb-reader-bar .cb-share', { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => window.jQuery('._df_book').data('df-app').gotoPage(2)).catch(() => {});
  await page.waitForTimeout(1000);
  await page.click('.cb-reader-bar .cb-share').catch(() => {});
  await page.waitForFunction(() => /cb_from=/.test((document.querySelector('.cb-share-out') || {}).value || ''), null, { timeout: 20000 }).catch(() => {});
  const shareLink = await page.$eval('.cb-share-out', (e) => e.value).catch(() => '');
  const sharedPage = parseInt((shareLink.match(/cb_from=(\d+)/) || [])[1] || '0', 10);
  const linkCtx = await browser.newContext();
  const lp = await linkCtx.newPage();
  lp.setDefaultTimeout(90000);
  const windowStart = async (url) => { await lp.goto(url); await lp.waitForFunction(() => { const a = window.jQuery && window.jQuery('._df_book').data('df-app'); return a && a.pageCount; }, null, { timeout: 60000 }).catch(() => {}); return lp.evaluate(() => { const o = window['option_' + document.querySelector('._df_book').id]; return o && o.cbLock && o.cbLock.window ? o.cbLock.window.start : 0; }).catch(() => 0); };
  const linked = shareLink ? await windowStart(shareLink) : 0;
  const tampered = shareLink ? await windowStart(shareLink.replace(/cb_from=\d+/, `cb_from=${sharedPage === 1 ? 2 : 1}`)) : 0;
  check(sharedPage > 0 && !/cb_key/.test(shareLink) && linked === sharedPage && tampered === sharedPage, `page links are plain and open a new reader's free pages there; changing the number later does not (${shareLink.slice(-40)} ${linked} ${tampered})`);
  await linkCtx.close();
  await page.goto(editUrl);
  check(await page.$('#corporate_book_enable_download') === null, 'book editor has no download option');
  const preview = await page.evaluate(async (pdf) => {
    document.querySelector('#corporate_book_pdf_source').value = pdf;
    document.querySelector('#corporate_book_create_preview').click();
    const status = document.querySelector('#corporate_book_preview_status');
    for (let i = 0; i < 120 && !/created|failed/i.test(status.textContent); i++) await new Promise((r) => setTimeout(r, 500));
    const id = document.querySelector('#corporate_book_preview_pdf').value;
    const media = await (await fetch(`/?rest_route=/wp/v2/media/${id}`)).json();
    const doc = await window.PDFLib.PDFDocument.load(await (await fetch(media.source_url)).arrayBuffer());
    return { id, pages: doc.getPageCount(), status: status.textContent };
  }, `${BASE}/wp-content/uploads/cb-test/ten.pdf`).catch((e) => ({ pages: e.message }));
  check(preview.pages === 1 && /created/i.test(preview.status || ''), `preview has 10 percent of pages (${preview.pages} ${preview.status || ''})`);
  await page.evaluate(() => { document.querySelector('#corporate_book_subscription').value = 'required'; });
  await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('#publish').click())]);
  await reloadUntil(editUrl, async () => await field('subscription') === 'required');
  check(await field('subscription') === 'required' && await field('preview_pdf') === preview.id, 'book subscription and preview are saved');

  // Protected full PDF (plan Task 6): saving the book as Required moved its PDF out of the public folder.
  const bookId = new URL(editUrl).searchParams.get('post');
  const fetchPdf = async (user, headers = {}) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    p.setDefaultTimeout(90000);
    if (user) {
      await p.goto(`${BASE}/wp-login.php`);
      await p.fill('#user_login', user);
      await p.fill('#user_pass', 'password');
      await Promise.all([p.waitForNavigation(), p.click('#wp-submit')]);
    }
    const res = await p.request.get(`${BASE}/?corporate_book_pdf=${bookId}`, { headers });
    const result = { status: res.status(), length: (await res.body()).length };
    await ctx.close();
    return result;
  };
  check((await fetchPdf(null)).status === 403, 'guest cannot fetch full PDF');
  check((await fetchPdf('reader')).status === 403, 'reader cannot fetch full PDF');
  const ranged = await fetchPdf('member', { Range: 'bytes=0-99' });
  check(ranged.status === 206 && ranged.length === 100, `member gets byte range (${ranged.status} ${ranged.length})`);
  let originalStatus = 0;
  for (let i = 0; i < 10 && originalStatus !== 404; i++) {
    originalStatus = (await page.request.get(`${BASE}/wp-content/uploads/cb-test/ten.pdf`)).status();
    if (originalStatus !== 404) await page.waitForTimeout(500);
  }
  check(originalStatus === 404, `original PDF moved out of public folder (${originalStatus})`);

  // Final review fixes.
  const statusOf = async (url, want) => {
    let st = 0;
    for (let i = 0; i < 10 && st !== want; i++) {
      st = (await page.request.get(url)).status();
      if (st !== want) await page.waitForTimeout(500);
    }
    return st;
  };
  check(await statusOf(`${BASE}/wp-content/uploads/cb-test/bulk.pdf`, 404) === 404, 'turning the lock on protects existing books');
  await page.goto(editUrl);
  const protectedUrl = await field('pdf_source');
  const writer = await browser.newContext();
  const w = await writer.newPage();
  w.setDefaultTimeout(90000);
  await w.goto(`${BASE}/wp-login.php`);
  await w.fill('#user_login', 'writer');
  await w.fill('#user_pass', 'password');
  await Promise.all([w.waitForNavigation(), w.click('#wp-submit')]);
  await w.goto(`${BASE}/wp-admin/post-new.php?post_type=corporate_book`).catch(() => w.goto(`${BASE}/wp-admin/post-new.php?post_type=corporate_book`));
  await w.evaluate(([src, prev]) => {
    document.querySelector('#title').value = 'Writer Book';
    document.querySelector('#corporate_book_pdf_source').value = src;
    document.querySelector('#corporate_book_preview_pdf').value = prev;
    document.querySelector('#corporate_book_subscription').value = 'required';
  }, [protectedUrl, preview.id]);
  await Promise.all([w.waitForNavigation(), w.evaluate(() => document.querySelector('#save-post').click())]);
  const writerBook = new URL(w.url()).searchParams.get('post');
  const writerField = (id) => w.$eval(`#corporate_book_${id}`, (e) => e.value).catch(() => null);
  check(await writerField('pdf_source') !== protectedUrl && await writerField('preview_pdf') !== preview.id, 'contributor cannot reuse protected files');
  check((await w.request.get(`${BASE}/?corporate_book_pdf=${writerBook}`)).status() !== 200, 'contributor cannot download another book through a draft');
  await w.evaluate((src) => { document.querySelector('#corporate_book_pdf_source').value = src; }, `${BASE}/wp-content/uploads/cb-test/other.pdf`);
  await Promise.all([w.waitForNavigation(), w.evaluate(() => document.querySelector('#save-post').click())]);
  check(await statusOf(`${BASE}/wp-content/uploads/cb-test/other.pdf`, 200) === 200, 'contributor cannot move other authors PDFs');
  await writer.close();
  // post-new.php rewrites its own URL while loading, which can abort the first navigation.
  await page.goto(`${BASE}/wp-admin/post-new.php?post_type=corporate_book`).catch(() => page.goto(`${BASE}/wp-admin/post-new.php?post_type=corporate_book`));
  await page.evaluate(() => {
    document.querySelector('#title').value = 'External Book';
    document.querySelector('#corporate_book_pdf_source').value = 'https://example.com/book.pdf';
    document.querySelector('#corporate_book_subscription').value = 'required';
  });
  // Publishing a new post first rewrites the URL in place, so wait for the real edit screen.
  await Promise.all([page.waitForURL(/post\.php\?post=\d+/), page.evaluate(() => document.querySelector('#publish').click())]);
  const externalBody = await reloadUntil(page.url(), async () => (await page.content()).includes('cb-unprotected'));
  check(externalBody.includes('cb-unprotected'), 'unprotected PDF is flagged in the editor');
  await page.goto(editUrl);
  await page.evaluate(() => { document.querySelector('#corporate_book_subscription').value = 'free'; });
  await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('#publish').click())]);
  await reloadUntil(editUrl, async () => await field('subscription') === 'free');
  v = await visit(null);
  check(hasFile(v.body, '?corporate_book_pdf=') && (await v.p.request.get(`${BASE}/?corporate_book_pdf=${bookId}`)).status() === 200, 'unlocked book still loads its protected PDF');
  await v.ctx.close();

  // Extra features: tilt, hybrid 3D, spiral, shelf, link and custom triggers, book pages, calendar, thumbnails.
  html = await (await page.goto(settingsUrl)).text();
  check(['tilt_up', 'tilt_left', 'page_rotation', 'spiral', 'calendar_mode', 'shelf_image', 'post_urls'].every((k) => html.includes(`id="corporate_book_${k}"`))
    && /<option value="hybrid"/.test(html), 'extra feature settings are shown');
  check(['paper_curl', 'paper_curl_amount', 'desk_tilt', 'desk_tilt_back', 'desk_tilt_side'].every((k) => html.includes(`id="corporate_book_${k}"`)), 'Layout has Soft, Curling Paper and Tilted on a Desk with their amounts');
  const extras = { spiral: 'true', tilt_up: '20', post_urls: 'true', webgl: 'hybrid' };
  await saveSettings(extras, extras).catch(() => '');
  jsErrors.length = 0;
  html = await reloadUntil(`${BASE}/?pagename=extras-test`, () => page.evaluate(() => (window.corporateBookWPGlobal || {}).flipbook3DTiltAngleUp === 20));
  const sent = await page.evaluate(() => { const g = window.corporateBookWPGlobal || {}; return `${g.flipbook3DTiltAngleUp} ${g.hasSpiral}`; });
  // The viewer consumes the webgl option, so check what the page sent; the spiral check below proves 3D is on.
  check(sent === '20 true' && html.includes('"webgl":"hybrid"'), `tilt, hybrid and spiral settings reach the viewer (${sent})`);
  check(html.includes('df-has-shelf') && await page.$$eval('.df-has-shelf ._df_thumb', (e) => e.length) >= 1, 'book shelf renders');
  check(await page.$('.cb-trigger-custom .cb-custom-inner') !== null, 'custom trigger keeps its HTML');
  await page.click('.cb-trigger-link').catch(() => {});
  await page.waitForSelector('.df-lightbox-wrapper', { state: 'visible', timeout: 30000 }).catch(() => {});
  check(await page.isVisible('.df-lightbox-wrapper'), 'link opens the book in a lightbox');
  const lightboxViewer = () => { const box = window.CORPORATE_BOOK && window.CORPORATE_BOOK.activeLightBox; return box && box.app && box.app.viewer; };
  await page.waitForFunction(`(${lightboxViewer})() && (${lightboxViewer})().spiral`, null, { timeout: 30000 }).catch(() => {});
  const rings = await page.evaluate(`(() => { const v = (${lightboxViewer})(); return v && v.spiral ? v.spiral.children.length : 0; })()`);
  check(rings > 0, `spiral rings are drawn (${rings})`);
  check(jsErrors.length === 0, `extras page has no JavaScript errors ${jsErrors.join(' | ')}`);
  const bookPage = await reloadUntil(`${BASE}/?corporate_book=test-book`, async () => (await page.content()).includes('cb-edition'));
  check(/cb-edition/.test(bookPage) && /cb-ed-cover[\s\S]*cb-cover/.test(bookPage) && /Go Unlimited with/.test(bookPage), 'book has its own edition page: cover card that opens the book, and the ways to buy');
  const calendar = { calendar_mode: 'true', spiral: 'false', bg_image: 'https://example.com/bg.jpg', bg_color: '#112233' };
  await saveSettings(calendar, calendar).catch(() => '');
  jsErrors.length = 0;
  await reloadUntil(`${BASE}/?pagename=book-test`, () => page.evaluate(() => (window.corporateBookWPGlobal || {}).calendarMode === true));
  await page.waitForFunction(() => { const a = window.jQuery('._df_book').data('df-app'); return a && a.viewer && a.pageCount; }, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const vertical = await page.evaluate(() => { const a = window.jQuery('._df_book').data('df-app'); return !!(a && a.viewer && a.viewer.isVertical && a.viewer.isVertical()); });
  const background = await page.evaluate(() => { const g = window.corporateBookWPGlobal || {}; return `${g.backgroundImage} ${g.backgroundColor}`; });
  check(background === 'https://example.com/bg.jpg #112233', `default background image and color come from Global Settings (${background})`);
  check(vertical && jsErrors.length === 0, `calendar mode flips vertically without errors ${jsErrors.join(' | ')}`);
  await page.goto(editUrl);
  const thumb = await page.evaluate(async () => {
    document.querySelector('#corporate_book_create_thumb').click();
    const status = document.querySelector('#corporate_book_thumb_status');
    for (let i = 0; i < 120 && !/created|failed/i.test(status.textContent); i++) await new Promise((r) => setTimeout(r, 500));
    return `${document.querySelector('#corporate_book_pdf_thumb').value} ${status.textContent}`;
  }).catch((e) => e.message);
  check(/\.png /.test(thumb), `thumbnail is generated from the PDF (${thumb.slice(0, 120)})`);

  // Image pickers, cover cards in post lists, automatic preview.
  await page.goto(settingsUrl);
  await page.evaluate(() => document.querySelector('#corporate_book_upload_bg_image').click());
  const pickerOpened = await page.waitForSelector('.media-modal', { state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
  check(pickerOpened && await page.$('#corporate_book_upload_shelf_image') !== null, 'Select Image opens the media library for background and shelf images');
  const archive = await (await page.goto(`${BASE}/?post_type=corporate_book`)).text();
  check(archive.includes('cb-thumb-card') && archive.includes('cb-preview-button'), 'book lists show the cover card with title and button');
  check(archive.includes('cb-library-grid') && !archive.includes('wp-block-post-featured-image'), 'book list page is the library grid, without full-width featured images');
  const newBook = `${BASE}/wp-admin/post-new.php?post_type=corporate_book`;
  await page.goto(newBook).catch(() => page.goto(newBook));
  const autoPreview = await page.evaluate(async (pdf) => {
    const source = document.querySelector('#corporate_book_pdf_source');
    source.value = pdf;
    window.jQuery(source).trigger('change');
    const preview = document.querySelector('#corporate_book_preview_pdf');
    for (let i = 0; i < 120 && !Number(preview.value); i++) await new Promise((r) => setTimeout(r, 500));
    return `${preview.value} ${document.querySelector('#corporate_book_preview_status').textContent}`;
  }, `${BASE}/wp-content/uploads/cb-test/auto.pdf`).catch((e) => e.message);
  check(parseInt(autoPreview, 10) > 0, `preview is created automatically when a PDF is chosen (${autoPreview})`);
};

// ---- Accounts: sign in, sign up, payments, auto-renew, My account ----
PARTS.accounts = async ({ browser, page, fixtures, check, jsErrors, missingAssets, seen, settingsUrl, field, reloadUntil, saveSettings, hasFile, visit, pastEnd, setPrint, editLink, lastMail }) => {
  // Built-in accounts and Razorpay subscription. Razorpay's API is faked by the test setup plugin.
  const razorpay = { razorpay_key_id: 'rzp_test_SMOKE', razorpay_key_secret: 'smokesecret' };
  await saveSettings({ ...LOCKED, ...razorpay }).catch(() => '');
  const acct = await browser.newContext();
  const a = await acct.newPage();
  a.setDefaultTimeout(90000);
  const openAccount = async (ready) => {
    for (let i = 0; i < 10; i++) {
      await a.goto(`${BASE}/?pagename=account-test`);
      if (await ready()) return true;
      await a.waitForTimeout(500);
    }
    return false;
  };
  const has = (selector) => async () => await a.$(selector) !== null;
  check(await openAccount(has('.cb-account form.cb-signin')) && await a.$('.cb-account form.cb-signup') !== null, 'guests get sign-in and sign-up forms');
  await a.fill('.cb-signin [name="log"]', 'reader').catch(() => {});
  await a.fill('.cb-signin [name="pwd"]', 'wrong-password').catch(() => {});
  await a.click('.cb-signin button[type="submit"]').catch(() => {});
  await a.waitForFunction(() => document.querySelector('.cb-account-message').textContent !== '', null, { timeout: 30000 }).catch(() => {});
  check(await a.$eval('.cb-account-message', (e) => e.textContent).catch(() => '') === 'Incorrect email or password.', 'a wrong password is refused with a plain message');
  await a.click('.cb-show-signup').catch(() => {});
  await a.fill('.cb-signup [name="first_name"]', 'Neha').catch(() => {});
  await a.fill('.cb-signup [name="last_name"]', 'Kapoor').catch(() => {});
  await a.fill('.cb-signup [name="company"]', 'Acme Ltd').catch(() => {});
  await a.fill('.cb-signup [name="job_title"]', 'CFO').catch(() => {});
  await a.fill('.cb-signup [name="email"]', 'newreader@example.com').catch(() => {});
  await a.fill('.cb-signup [name="pwd"]', 'long-password-1').catch(() => {});
  await Promise.all([a.waitForNavigation({ timeout: 30000 }), a.click('.cb-signup button[type="submit"]')]).catch(() => {});
  const offered = await openAccount(has('.cb-plan'));
  check(await a.$('.cb-signout') !== null, 'sign up creates the account and signs the reader in');
  let details = '';
  for (let i = 0; i < 10 && details !== 'Neha Kapoor Acme Ltd CFO'; i++) {
    await a.goto(`${BASE}/?pagename=my-account`).catch(() => {});
    details = await a.evaluate(() => ['first_name', 'last_name', 'company', 'job_title'].map((n) => (document.querySelector(`.cb-profile-details [name="${n}"]`) || {}).value).join(' ')).catch(() => '');
  }
  check(details === 'Neha Kapoor Acme Ltd CFO', `sign up saves name, company and job title (${details})`);
  const plans = await a.$$eval('.cb-plan', (els) => els.map((e) => e.textContent).join(' | ')).catch(() => '');
  check(offered && /Monthly.*399/.test(plans) && /Yearly.*3,?999/.test(plans), `plans are offered with their prices (${plans})`);
  const ajax = (data) => a.evaluate(async (d) => {
    const form = new FormData();
    Object.entries({ ...d, _ajax_nonce: (window.corporateBookAccount || {}).nonce }).forEach(([k, v]) => form.append(k, v));
    return (await fetch('/wp-admin/admin-ajax.php', { method: 'POST', body: form, credentials: 'same-origin' })).json().catch(() => ({}));
  }, data);
  const order = (await ajax({ action: 'corporate_book_order', plan: '0' })).data || {};
  check(order.amount === 39900 && /^order_/.test(order.order_id || '') && order.key === 'rzp_test_SMOKE', `an order is created for the plan price (${order.amount})`);
  const paymentId = String(order.order_id).replace('order_', 'pay_');
  const sign = (o, p) => require('crypto').createHmac('sha256', 'smokesecret').update(`${o}|${p}`).digest('hex');
  const pay = (signature) => ajax({ action: 'corporate_book_verify', order_id: String(order.order_id), payment_id: paymentId, signature });
  check((await pay(sign(order.order_id, 'pay_OTHER'))).success !== true, 'a forged payment signature is refused');
  let paid = {};
  for (let i = 0; i < 10 && paid.success !== true; i++) {
    paid = await pay(sign(order.order_id, paymentId));
    if (paid.success !== true) await a.waitForTimeout(500);
  }
  const active = await openAccount(has('.cb-account-status'));
  const until = await a.$eval('.cb-account-status', (e) => e.textContent).catch(() => '');
  check(paid.success === true && active && /Subscription active until/.test(until), 'a verified payment starts the subscription');
  await a.waitForTimeout(2000);
  await pay(sign(order.order_id, paymentId));
  await openAccount(has('.cb-account-status'));
  check(until !== '' && await a.$eval('.cb-account-status', (e) => e.textContent).catch(() => '') === until, 'replaying the same payment does not extend the subscription');
  // Auto-renew: a Razorpay subscription instead of a one-time order; the reader can turn it off and keep access.
  const myAccount = async (ready) => {
    for (let i = 0; i < 10; i++) {
      await a.goto(`${BASE}/?pagename=my-account`).catch(() => {}); // a reload from the last click can abort this
      if (await ready()) return true;
      await a.waitForTimeout(500);
    }
    return false;
  };
  check(await myAccount(has('.cb-profile-plans .cb-autopay-check:checked')), 'My account offers "Renew automatically", ticked by default');
  const sub = (await ajax({ action: 'corporate_book_order', plan: '0', autopay: '1' })).data || {};
  check(/^sub_TEST39900A/.test(sub.subscription_id || '') && !sub.order_id, `auto-renew starts a Razorpay subscription (${sub.subscription_id})`);
  const subPay = 'pay_TEST39900A' + String(sub.subscription_id).slice(-6);
  const subSig = require('crypto').createHmac('sha256', 'smokesecret').update(`${subPay}|${sub.subscription_id}`).digest('hex');
  check((await ajax({ action: 'corporate_book_verify', subscription_id: String(sub.subscription_id), payment_id: subPay, signature: sign(sub.subscription_id, subPay) })).success !== true, 'an auto-renew payment signed the one-time way is refused');
  let subPaid = {};
  for (let i = 0; i < 10 && subPaid.success !== true; i++) {
    subPaid = await ajax({ action: 'corporate_book_verify', subscription_id: String(sub.subscription_id), payment_id: subPay, signature: subSig });
    if (subPaid.success !== true) await a.waitForTimeout(500);
  }
  const autoOn = await myAccount(has('.cb-autopay-off'));
  check(subPaid.success === true && autoOn && await a.$('.cb-profile-plans') === null, 'a verified auto-renew payment shows "Auto-renew is on" with a turn-off button, and no second plan purchase');
  const twice = await ajax({ action: 'corporate_book_order', plan: '0', autopay: '1' });
  check(twice.success !== true && /already on/i.test(String(twice.data)), `a second auto-renew is refused while one is on (${String(twice.data).slice(0, 40)})`);
  a.once('dialog', (dl) => dl.accept());
  await a.click('.cb-autopay-off').catch(() => {});
  await a.waitForTimeout(2500);
  const autoOff = await myAccount(async () => /Auto-renew is off/.test(await a.$eval('.cb-autopay-status', (e) => e.textContent).catch(() => '')));
  check(autoOff && /subscription is active until/i.test(await a.$eval('.cb-account-status', (e) => e.textContent).catch(() => '')), 'turning auto-renew off keeps access until the paid date');
  const bulkId = new URL(await editLink('Bulk Book')).searchParams.get('post');
  let subscriberPdf = 0;
  for (let i = 0; i < 10 && subscriberPdf !== 200; i++) {
    subscriberPdf = (await a.request.get(`${BASE}/?corporate_book_pdf=${bulkId}`)).status();
    if (subscriberPdf !== 200) await a.waitForTimeout(500);
  }
  check(subscriberPdf === 200, `a paid subscriber can load a locked book (${subscriberPdf})`);
  await Promise.all([a.waitForNavigation({ timeout: 30000 }), a.click('.cb-signout')]).catch(() => {});
  check(await openAccount(has('.cb-account form.cb-signin')), 'sign out returns the reader to the sign-in form');
  let planCards = '';
  for (let i = 0; i < 10 && !/399/.test(planCards); i++) {
    await a.goto(`${BASE}/?pagename=subscription`);
    planCards = await a.$$eval('.cb-plan-card', (els) => els.map((e) => e.textContent).join(' | ')).catch(() => '');
    if (!/399/.test(planCards)) await a.waitForTimeout(500);
  }
  check(/Monthly.*399.*30 days/.test(planCards) && /Yearly/.test(planCards) && await a.$('.cb-plans-page form.cb-signin') !== null
    && await a.$('.cb-plan-card .cb-plan-signin') !== null, `subscription page is created with a card per plan and sign-in for guests (${planCards.slice(0, 80)})`);
  await acct.close();

  // Readers never see WordPress itself: no toolbar, no dashboard, no wp-login screens; a front-end account page instead.
  const r = await visit('reader');
  check(!r.body.includes('id="wpadminbar"'), 'signed-in readers get no WordPress toolbar');
  await r.p.goto(`${BASE}/wp-admin/profile.php`).catch(() => {});
  check(/my-account/.test(r.p.url()) && !/wp-admin/.test(r.p.url()), `readers who open the dashboard land on My account (${r.p.url()})`);
  let profile = false;
  for (let i = 0; i < 10 && !profile; i++) {
    await r.p.goto(`${BASE}/?pagename=my-account`);
    profile = await r.p.$('.cb-profile form.cb-profile-details [name="email"]') !== null;
    if (!profile) await r.p.waitForTimeout(500);
  }
  check(profile && await r.p.$('.cb-profile form.cb-profile-password') !== null && await r.p.$('.cb-profile .cb-profile-orders') !== null,
    'My account page has details, password and payment history');
  await r.p.fill('.cb-profile-details [name="first_name"]', 'Ria').catch(() => {});
  await r.p.fill('.cb-profile-details [name="phone"]', '+91 98765 43210').catch(() => {});
  await r.p.click('.cb-profile-details button[type="submit"]').catch(() => {});
  await r.p.waitForFunction(() => /saved/i.test(document.querySelector('.cb-profile-details').closest('.cb-account').querySelector('.cb-account-message').textContent), null, { timeout: 30000 }).catch(() => {});
  let saved = '';
  for (let i = 0; i < 10 && saved !== 'Ria +91 98765 43210'; i++) {
    await r.p.goto(`${BASE}/?pagename=my-account`);
    saved = await r.p.evaluate(() => ['first_name', 'phone'].map((n) => document.querySelector(`.cb-profile-details [name="${n}"]`).value).join(' ')).catch(() => '');
  }
  check(saved === 'Ria +91 98765 43210', `readers can save their details (${saved})`);
  await r.p.fill('.cb-profile-details [name="email"]', 'thief@example.com').catch(() => {});
  await r.p.click('.cb-profile-details button[type="submit"]').catch(() => {});
  await r.p.waitForFunction(() => /password/i.test(document.querySelector('.cb-profile-details').closest('.cb-account').querySelector('.cb-account-message').textContent), null, { timeout: 30000 }).catch(() => {});
  check(/current password/i.test(await r.p.$eval('.cb-profile-details', (f) => f.closest('.cb-account').querySelector('.cb-account-message').textContent).catch(() => '')), 'changing the email needs the current password');
  await r.ctx.close();
  const lost = await (await browser.newContext()).newPage();
  await lost.goto(`${BASE}/wp-login.php?action=lostpassword`).catch(() => {});
  check(/my-account/.test(lost.url()) && await lost.$('form.cb-lost') !== null, `lost password opens the site's own form, not wp-login (${lost.url()})`);
  await lost.fill('form.cb-lost [name="email"]', 'reader@example.com').catch(() => {});
  await lost.click('form.cb-lost button[type="submit"]').catch(() => {});
  await lost.waitForFunction(() => /email/i.test(document.querySelector('form.cb-lost').closest('.cb-account').querySelector('.cb-account-message').textContent), null, { timeout: 30000 }).catch(() => {});
  check(/email/i.test(await lost.$eval('.cb-account-message', (e) => e.textContent).catch(() => '')), 'lost password form answers on the page');
  const mail = (() => { try { return fs.readFileSync(path.join(fixtures, 'mail.txt'), 'utf8'); } catch (e) { return ''; } })();
  const link = (mail.match(/https?:\/\/\S*cb_reset=\S+/) || [''])[0];
  check(link.includes('my-account') && !link.includes('wp-login'), `reset email links to My account (${link.slice(0, 90)})`);
  if (link) {
    await lost.goto(link);
    await lost.fill('form.cb-reset [name="pwd"]', 'password').catch(() => {});
    await Promise.all([lost.waitForNavigation({ timeout: 30000 }), lost.click('form.cb-reset button[type="submit"]')]).catch(() => {});
  }
  check(await lost.$('.cb-profile form.cb-profile-details') !== null, 'resetting the password signs the reader in on My account');
  // Email check on sign up: a 6-digit code is emailed; the account is made only with the right code.
  await saveSettings({ signup_otp: 'true' }).catch(() => '');
  const oc = await browser.newContext(); const o = await oc.newPage(); o.setDefaultTimeout(90000);
  let otpForm = false;
  for (let i = 0; i < 10 && !otpForm; i++) {
    await o.goto(`${BASE}/?pagename=account-test`).catch(() => {});
    await o.click('.cb-show-signup').catch(() => {});
    otpForm = await o.$('.cb-signup [name="first_name"]') !== null;
  }
  await o.fill('.cb-signup [name="first_name"]', 'Otto').catch(() => {});
  await o.fill('.cb-signup [name="last_name"]', 'Mann').catch(() => {});
  await o.fill('.cb-signup [name="email"]', 'otp-reader@example.com').catch(() => {});
  await o.fill('.cb-signup [name="pwd"]', 'long-password-2').catch(() => {});
  await o.click('.cb-signup button[type="submit"]').catch(() => {});
  await o.waitForSelector('.cb-signup .cb-otp:not([hidden])', { timeout: 30000 }).catch(() => {});
  const otpMail = (() => { try { return fs.readFileSync(path.join(fixtures, 'mail.txt'), 'utf8'); } catch (e) { return ''; } })();
  const otpCode = (otpMail.match(/^(\d{6}) is your/) || [])[1] || '';
  check(/^\d{6}$/.test(otpCode) && await o.$('.cb-signout') === null, `sign up emails a 6-digit code before making the account (${otpMail.slice(0, 40)})`);
  await o.fill('.cb-signup .cb-otp', otpCode === '000000' ? '111111' : '000000').catch(() => {});
  await o.click('.cb-signup button[type="submit"]').catch(() => {});
  await o.waitForFunction(() => /not right/i.test(document.querySelector('.cb-account-message').textContent), null, { timeout: 30000 }).catch(() => {});
  check(/not right/i.test(await o.$eval('.cb-account-message', (e) => e.textContent).catch(() => '')), 'a wrong code is refused');
  await o.fill('.cb-signup .cb-otp', otpCode).catch(() => {});
  await Promise.all([o.waitForNavigation({ timeout: 30000 }), o.click('.cb-signup button[type="submit"]')]).catch(() => {});
  let otpIn = false;
  for (let i = 0; i < 10 && !otpIn; i++) {
    await o.goto(`${BASE}/?pagename=account-test`).catch(() => {});
    otpIn = await o.$('.cb-signout') !== null;
  }
  check(otpIn, 'the right code creates the account and signs the reader in');
  await oc.close();
  await saveSettings({ signup_otp: 'false' }).catch(() => '');
  const hook = await fetch(`${BASE}/wp-admin/admin-ajax.php?action=corporate_book_webhook`, { method: 'POST', body: '{"event":"payment.captured"}', headers: { 'X-Razorpay-Signature': 'bad' } });
  check(hook.status === 401, `Razorpay webhook rejects a bad signature (${hook.status})`);
  await page.goto(`${BASE}/wp-admin/post-new.php?post_type=corporate_book`);
  check(/\[corporate_book id="\d+"\]/.test(await page.$eval('input.cb-shortcode', (e) => e.value).catch(() => '')), 'new book shows its shortcode before the first save');
  const editorSimple = await page.evaluate(() => !document.querySelector('a[href="#corporate-book-tab-content-layout"]').offsetParent && !!document.querySelector('#corporate_book_pdf_source').closest('.corporate-book-tab-content').offsetParent).catch(() => false);
  check(editorSimple, 'book editor shows only the Book tab until "Show more options"');
  const d = await (await browser.newContext()).newPage();
  d.setDefaultTimeout(90000);
  const deskErrors = []; d.on('pageerror', (e) => deskErrors.push(e.message));
  await d.goto(`${BASE}/?pagename=book-test`);
  await d.waitForSelector('._df_book', { timeout: 30000 }).catch(() => {});
  await d.waitForTimeout(1500);
  check(await d.$('.cb-desk') === null && deskErrors.length === 0, `by default the book shows plain, without the desk background ${deskErrors.join(' | ')}`);
  await d.close();
  // The same page with the desk on: it lies around the magazine, and the arrows lie beside the magazine, not over its text.
  const k = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  k.setDefaultTimeout(60000);
  k.on('pageerror', (e) => deskErrors.push(e.message));
  await k.addInitScript(() => { let v; Object.defineProperty(window, 'corporateBookWPGlobal', { configurable: true, get: () => v, set: (x) => { v = Object.assign(x, { deskScene: true }); } }); });
  await k.goto(`${BASE}/?pagename=book-test`);
  await k.waitForFunction(() => { const a = window.jQuery && window.jQuery('.cb-desk ._df_book').data('df-app'); return a && a.viewer && a.pageCount; }).catch(() => {});
  await k.waitForTimeout(1500);
  await k.evaluate(() => window.jQuery('._df_book').data('df-app').gotoPage(3)).catch(() => {});
  await k.waitForTimeout(3000);
  const beside = await k.evaluate(() => {
    const a = window.jQuery('.cb-desk ._df_book').data('df-app');
    const box = a.container[0].getBoundingClientRect();
    const arrow = document.querySelector('.cb-desk .df-ui-prev .df-ui-btn').getBoundingClientRect();
    return arrow.width ? Math.round(box.left + box.width / 2 - a.viewer.leftSheetWidth - arrow.right) : `no arrow on page ${a.currentPageNumber} of ${a.pageCount}`;
  }).catch((e) => e.message);
  check(beside >= 0 && deskErrors.length === 0, `on a page the desk lies around the magazine, and the arrows beside it (${beside} px) ${deskErrors.join(' | ')}`);
  await k.close();
};

// ---- Print shop and everything around it ----
PARTS.shop = async ({ browser, page, fixtures, check, jsErrors, missingAssets, seen, settingsUrl, field, reloadUntil, saveSettings, hasFile, visit, pastEnd, setPrint, editLink, lastMail }) => {
  // ---- Print copies shop: author sets prices, reader buys with a cart, admin ships. ----
  await saveSettings({ ...LOCKED, razorpay_key_id: 'rzp_test_SMOKE', razorpay_key_secret: 'smokesecret', print_cod: 'true' }).catch(() => '');
  const editUrl = await editLink('Test Book');
  const bulkId = new URL(await editLink('Bulk Book')).searchParams.get('post');
  const bulkEdit = `${BASE}/wp-admin/post.php?post=${bulkId}&action=edit`;
  const priced = await setPrint(editUrl, { subscription: 'required', print_sell: 'true', print_price: '499', print_weight: '200', print_stock: '5' })
    && await setPrint(bulkEdit, { print_sell: 'true', print_price: '250', print_cost: '120', print_stock: '' });
  check(priced, 'authors set print price, weight, cost and stock in the book editor');
  // Free until a date: everyone reads the whole book until the last free day.
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const freed = await setPrint(editUrl, { subscription: 'until', free_until: tomorrow, print_price: '499' });
  let freeHtml = '';
  for (let i = 0; i < 8 && !/cb-free-note/.test(freeHtml); i++) {
    freeHtml = await (await fetch(`${BASE}/?pagename=book-test`)).text();
    if (!/cb-free-note/.test(freeHtml)) await new Promise((r) => setTimeout(r, 1500));
  }
  check(freed && /Free to read until/.test(freeHtml) && !/start=\d/.test(freeHtml), 'a book free until a date opens in full for everyone, with a "Free to read until" note');
  let libFree = '';
  for (let i = 0; i < 6 && !/cb-free-tag/.test(libFree); i++) {
    libFree = await (await fetch(`${BASE}/?post_type=corporate_book`)).text();
    if (!/cb-free-tag/.test(libFree)) await new Promise((r) => setTimeout(r, 1500));
  }
  check(/class="cb-free-tag">Free</.test(libFree), 'free books carry a "Free" tag on their cover in All Magazines');
  await setPrint(editUrl, { subscription: 'required', free_until: '', print_price: '499' });    const shopCtx = await browser.newContext();
  await shopCtx.exposeBinding('cbSign', (src, o, p) => require('crypto').createHmac('sha256', 'smokesecret').update(`${o}|${p}`).digest('hex'));
  // Razorpay Checkout stand-in: "pays" at once with a correctly signed payment.
  await shopCtx.addInitScript(() => {
    window.Razorpay = function (o) {
      this.open = async () => { const p = o.order_id.replace('order_', 'pay_'); o.handler({ razorpay_order_id: o.order_id, razorpay_payment_id: p, razorpay_signature: await window.cbSign(o.order_id, p) }); };
    };
  });
  const s = await shopCtx.newPage();
  s.setDefaultTimeout(90000);
  const shopErrors = []; s.on('pageerror', (e) => shopErrors.push(e.message));
  // The test server can serve the page from before the price was saved for a moment, so reload until it shows.
  let bookHtml = '';
  for (let i = 0; i < 10; i++) {
    bookHtml = await (await s.goto(`${BASE}/?pagename=book-test`)).text();
    if (bookHtml.includes('cb-add-cart')) break;
    await s.waitForTimeout(500);
  }
  await pastEnd(s).catch(() => {});
  await s.waitForSelector('.cb-lock .cb-lock-print .cb-add-cart', { state: 'visible', timeout: 30000 }).catch(() => {});
  check(/Buy print copy/.test(await s.$eval('.cb-lock .cb-add-cart', (e) => e.textContent).catch(() => '')), 'the preview-ended panel offers a print copy');
  await s.goto(`${BASE}/wp-login.php`);
  await s.fill('#user_login', 'member'); await s.fill('#user_pass', 'password');
  await Promise.all([s.waitForNavigation(), s.click('#wp-submit')]);
  let cards = 0;
  for (let i = 0; i < 10 && cards < 2; i++) {
    await s.goto(`${BASE}/?pagename=subscription`);
    cards = (await s.$$('.cb-print-section .cb-add-cart')).length;
    if (cards < 2) await s.waitForTimeout(500);
  }
  check(cards === 2, `Subscription page lists the print copies (${cards})`);
  const addBook = (title) => s.click(`.cb-print-card:has(h3:text-is("${title}")) .cb-add-cart`);
  for (const t of ['Test Book', 'Test Book', 'Bulk Book']) { await addBook(t); await s.waitForTimeout(200); }
  check(await s.$eval('.cb-toast', (e) => /Added to cart/.test(e.textContent)).catch(() => false), 'adding a book shows "Added to cart"');
  await s.goto(`${BASE}/?post_type=corporate_book`);
  const cardCart = await s.$eval('.cb-thumb-card .cb-thumb-actions .cb-add-cart', (e) => `${e.textContent.trim()}|${e.getAttribute('aria-label')}`).catch(() => '');
  check(cardCart === '' && await s.$('.cb-library .cb-thumb-price') === null && /business-magazine\/|corporate_book=/.test(await s.$eval('.cb-library .cb-thumb-actions a.cb-preview-button', (e) => e.href).catch(() => '')), `All Magazines cards open the magazine page, without price or cart (${cardCart})`);
  await s.goto(`${BASE}/?pagename=subscription`);
  check(/^2 in your cart/.test(await s.$eval('.cb-print-card:has(h3:text-is("Test Book")) .cb-in-cart', (e) => e.textContent).catch(() => '')), 'the book card shows how many copies are in the cart');
  await s.goto(`${BASE}/?pagename=cart`);
  await s.waitForSelector('.cb-cart-table tr', { timeout: 30000 }).catch(() => {});
  const quoteFor = async (pin) => {
    await s.fill('.cb-checkout [name="pin"]', pin);
    await s.waitForFunction(() => document.querySelector('.cb-cart-totals') && /Shipping \(/.test(document.querySelector('.cb-cart-totals').textContent), null, { timeout: 20000 }).catch(() => {});
    await s.waitForTimeout(1500);
    return s.$eval('.cb-cart-totals', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
  };
  const rows = (await s.$$('.cb-cart-table tr')).length;
  const local = await quoteFor('201301');
  const far = await quoteFor('560001');
  check(rows === 2 && /^Price Details/.test(local) && /Price \(3 copies\)₹1,248/.test(local) && /Shipping₹70/.test(local) && /Total Amount₹1,318/.test(local), `Price Details: books plus the Delhi NCR courier rate for 650 g (${local})`);
  check(/Shipping₹115/.test(far) && /Total Amount₹1,363/.test(far), `a metro PIN uses the metro courier rate (${far})`);
  const address = { name: 'Asha Rao', phone: '12345', email: 'asha@example.test', line1: 'Flat 4B, Lotus Tower', line2: 'Sector 62', city: 'Noida', pin: '201309' };
  for (const [k, v] of Object.entries(address)) await s.fill(`.cb-checkout [name="${k}"]`, v);
  await s.selectOption('.cb-checkout [name="state"]', 'Uttar Pradesh');
  await s.click('.cb-place-order');
  await s.waitForFunction(() => document.querySelector('.cb-field-error[data-for="phone"]').textContent !== '', null, { timeout: 20000 }).catch(() => {});
  check(/mobile/i.test(await s.$eval('.cb-field-error[data-for="phone"]', (e) => e.textContent).catch(() => '')), 'a wrong mobile number is pointed out');
  await s.fill('.cb-checkout [name="phone"]', '98765 43210');
  await s.click('.cb-place-order');
  await s.waitForSelector('.cb-cart-done', { timeout: 40000 }).catch(() => {});
  const thanks = await s.$eval('.cb-cart-done', (e) => e.textContent).catch(() => '');
  const orderNo = (thanks.match(/#(\d+)/) || [])[1];
  check(!!orderNo && await s.evaluate(() => localStorage.getItem('cbCart')) === '[]', `paying online places the order and empties the cart (${thanks.slice(0, 60)})`);
  let mine = '';
  for (let i = 0; i < 10 && !/Paid/.test(mine); i++) {
    await s.goto(`${BASE}/?pagename=my-account`);
    mine = await s.$eval('.cb-print-orders', (e) => e.textContent).catch(() => '');
  }
  check(mine.includes(`#${orderNo}`) && /Paid/.test(mine) && /2 × Test Book/.test(mine), `My account lists the paid order (${mine.slice(0, 80)})`);
  let stock = '';
  for (let i = 0; i < 10 && stock !== '3'; i++) {
    await page.goto(editUrl);
    stock = await page.$eval('#corporate_book_print_stock', (e) => e.value).catch(() => '');
  }
  check(stock === '3', `stock goes down when an order is paid (${stock})`);
  await page.goto(`${BASE}/wp-admin/edit.php?post_type=cb_order`);
  check((await page.content()).includes(`Order #${orderNo}`), 'Print Orders lists the order for the admin');
  await page.goto(`${BASE}/wp-admin/edit.php?post_type=cb_order&s=201309`);
  check((await page.content()).includes(`Order #${orderNo}`), 'admin finds orders by the customer\'s PIN code');
  const w2 = await (await browser.newContext()).newPage();
  await w2.goto(`${BASE}/wp-login.php`);
  await w2.fill('#user_login', 'writer'); await w2.fill('#user_pass', 'password');
  await Promise.all([w2.waitForNavigation(), w2.click('#wp-submit')]).catch(() => {});
  const authorView = await (await w2.goto(`${BASE}/wp-admin/edit.php?post_type=cb_order`)).text();
  check(!authorView.includes('Asha Rao') && !authorView.includes(`Order #${orderNo}`), 'authors cannot see print orders or customer details');
  await w2.close();
  await page.goto(`${BASE}/wp-admin/post.php?post=${orderNo}&action=edit`);
  await page.selectOption('#cb_order_status', 'cb-shipped');
  await page.fill('#cb_order_courier', 'India Post');
  await page.fill('#cb_order_tracking', 'EE123456789IN');
  await Promise.all([page.waitForNavigation(), page.click('#cb_order_manage button[type="submit"]')]).catch(() => {});
  const mailText = (() => { try { return fs.readFileSync(path.join(fixtures, 'mail.txt'), 'utf8'); } catch (e) { return ''; } })();
  check(/Shipped/.test(mailText) && /EE123456789IN/.test(mailText), `shipping the order emails the tracking number (${mailText.slice(0, 60)})`);
  let shipped = '';
  for (let i = 0; i < 10 && !/Shipped/.test(shipped); i++) {
    await s.goto(`${BASE}/?pagename=my-account`);
    shipped = await s.$eval('.cb-print-orders', (e) => e.textContent).catch(() => '');
  }
  check(/Shipped/.test(shipped) && /EE123456789IN/.test(shipped), 'the reader sees Shipped with the tracking number');
  await s.goto(`${BASE}/?pagename=subscription`);
  await addBook('Bulk Book');
  await s.goto(`${BASE}/?pagename=cart`);
  await s.waitForSelector('.cb-cart-table tr', { timeout: 30000 }).catch(() => {});
  await s.check('.cb-pay [value="cod"]').catch(() => {});
  await s.click('.cb-place-order');
  await s.waitForSelector('.cb-cart-done', { timeout: 40000 }).catch(() => {});
  const codNo = ((await s.$eval('.cb-cart-done', (e) => e.textContent).catch(() => '')).match(/#(\d+)/) || [])[1];
  await page.goto(`${BASE}/wp-admin/edit.php?post_type=cb_order`);
  check(!!codNo && (await page.content()).includes('Cash on delivery'), `cash on delivery orders are placed without paying online (${codNo})`);
  check(shopErrors.length === 0, `shop pages have no JavaScript errors ${shopErrors.join(' | ')}`);
  await shopCtx.close();

  {
  // ---- New features: coupons, gifts, invoices, cancel, CSV, Shiprocket, dashboard, wishlist, stock alerts, bookmarks, gift subscription. ----
  await saveSettings({ print_terms_url: 'https://example.com/terms', print_coupons: 'WELCOME10 | 10%', shiprocket_email: 'api@example.test', shiprocket_password: 'secret', invoice_gstin: '09ABCDE1234F1Z5' }, { print_coupons: 'WELCOME10 | 10%' }).catch(() => '');
  const fx = await browser.newContext();
  await fx.exposeBinding('cbSign', (src, o, p) => require('crypto').createHmac('sha256', 'smokesecret').update(`${o}|${p}`).digest('hex'));
  const m = await fx.newPage();
  m.setDefaultTimeout(90000);
  const fxErrors = []; m.on('pageerror', (e) => fxErrors.push(e.message));
  m.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Pages were torn' : undefined));
  await m.goto(`${BASE}/wp-login.php`);
  await m.fill('#user_login', 'member'); await m.fill('#user_pass', 'password');
  await Promise.all([m.waitForNavigation(), m.click('#wp-submit')]);
  // Wishlist.
  await m.goto(`${BASE}/?pagename=subscription`);
  await m.click('.cb-print-card:has(h3:text-is("Test Book")) .cb-wish');
  await m.waitForFunction(() => document.querySelector('.cb-wish.cb-wished'), null, { timeout: 20000 }).catch(() => {});
  let saved = '';
  for (let i = 0; i < 10 && !/Test Book/.test(saved); i++) {
    await m.goto(`${BASE}/?pagename=my-account`).catch(() => {});
    saved = await m.$eval('.cb-wishlist', (e) => e.textContent).catch(() => '');
  }
  check(/Test Book/.test(saved), 'Save for later lists the book under Saved books');
  // Coupon, delivery estimate, gift and cash on delivery in one order.
  await m.goto(`${BASE}/?pagename=subscription`);
  await m.click('.cb-print-card:has(h3:text-is("Bulk Book")) .cb-add-cart');
  await m.goto(`${BASE}/?pagename=cart`);
  await m.waitForSelector('.cb-cart-table tr', { timeout: 30000 }).catch(() => {});
  await m.fill('.cb-checkout [name="pin"]', '201301');
  // The test server can serve the settings from before the coupon was saved for a moment, so apply again until it counts.
  for (let i = 0; i < 4; i++) {
    await m.fill('.cb-checkout [name="coupon"]', 'welcome10');
    await m.click('.cb-apply-coupon');
    if (await m.waitForFunction(() => /WELCOME10/.test(document.querySelector('.cb-cart-totals').textContent), null, { timeout: 8000 }).then(() => true).catch(() => false)) break;
  }
  const totals = await m.$eval('.cb-cart-totals', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
  check(/Coupon discount \(WELCOME10\)− ₹25/.test(totals) && /You'll save ₹25 on this order/.test(totals) && /By placing the order, you agree to our Terms of Use/.test(totals) && /Delivery in about 1-2 days/.test(totals), `coupon, savings and delivery estimate in Price Details (${totals})`);
  await m.check('.cb-checkout [name="gift"]');
  await m.fill('.cb-checkout [name="gift_message"]', 'Happy birthday, Ravi!');
  await m.check('.cb-pay [value="cod"]').catch(() => {});
  await m.click('.cb-place-order');
  await m.waitForSelector('.cb-cart-done', { timeout: 40000 }).catch(() => {});
  const giftNo = ((await m.$eval('.cb-cart-done', (e) => e.textContent).catch(() => '')).match(/#(\d+)/) || [])[1];
  check(!!giftNo, `gift order with coupon placed (${giftNo})`);
  // Admin: packing slip, invoice, Shiprocket.
  const slip = await (await page.goto(`${BASE}/?cb_doc=slip&cb_order=${giftNo}`)).text();
  check(/Happy birthday, Ravi!/.test(slip) && !/₹/.test(slip), 'packing slip shows the gift message and no prices');
  const invoice = await (await page.goto(`${BASE}/?cb_doc=invoice&cb_order=${giftNo}`)).text();
  check(/CB-\d{5}/.test(invoice) && /09ABCDE1234F1Z5/.test(invoice) && /HSN 4901/.test(invoice), 'invoice has a running number, the GSTIN and the GST note');
  await page.goto(`${BASE}/wp-admin/post.php?post=${giftNo}&action=edit`);
  await Promise.all([page.waitForNavigation(), page.click('.cb-order-docs a:has-text("Send to Shiprocket")')]).catch(() => {});
  check(/Sent to Shiprocket/.test(await page.content()) && await page.$eval('#cb_order_tracking', (e) => e.value).catch(() => '') === 'SR123AWB', 'Send to Shiprocket stores the courier tracking number');
  // Reader: invoice link and cancel.
  let rowText = '';
  for (let i = 0; i < 10 && !rowText.includes(`#${giftNo}`); i++) {
    await m.goto(`${BASE}/?pagename=my-account`).catch(() => {});
    rowText = await m.$eval('.cb-print-orders', (e) => e.textContent).catch(() => '');
  }
  check(await m.$(`.cb-order-actions a[href*="cb_order=${giftNo}"]`) !== null, 'My account links to the invoice');
  const ownInvoice = await (await m.goto(`${BASE}/?cb_doc=invoice&cb_order=${giftNo}`)).text();
  check(/Invoice/.test(ownInvoice) && /Bulk Book/.test(ownInvoice), 'readers can open their own invoice');
  const otherSlip = await m.goto(`${BASE}/?cb_doc=slip&cb_order=${giftNo}`);
  check(otherSlip.status() === 403, 'readers cannot open packing slips');
  await m.goto(`${BASE}/?pagename=my-account`).catch(() => {});
  const answered = (action) => m.waitForResponse((x) => (x.request().postData() || '').includes(action), { timeout: 40000 }).catch(() => {});
  await Promise.all([answered('corporate_book_cancel_order'), m.click(`.cb-cancel-order[data-order="${giftNo}"]`).catch(() => {})]);
  let cancelled = '';
  for (let i = 0; i < 10 && !/Cancelled/.test(cancelled); i++) {
    await m.goto(`${BASE}/?pagename=my-account`).catch(() => {});
    cancelled = await m.$eval('.cb-print-orders', (e) => e.textContent).catch(() => '');
  }
  check(/Cancelled/.test(cancelled), 'readers can cancel an order that has not shipped');
  // Returns: delivered order -> reader asks with a reason -> shop approves (Returned) -> refund note for cash on delivery.
  const setStatus = async (status) => {
    for (let i = 0; i < 5; i++) {
      await page.goto(`${BASE}/wp-admin/post.php?post=${giftNo}&action=edit`);
      await page.selectOption('#cb_order_status', status).catch(() => {});
      await Promise.all([page.waitForNavigation().catch(() => {}), page.click('#cb_order_manage button[name="save"], button[name="save"][value="update"]').catch(() => {})]);
      await page.goto(`${BASE}/wp-admin/post.php?post=${giftNo}&action=edit`);
      if (await page.$eval('#cb_order_status', (e) => e.value).catch(() => '') === status) return true;
    }
    return false;
  };
  await setStatus('cb-delivered');
  let returnBtn = null;
  for (let i = 0; i < 10 && !returnBtn; i++) {
    await m.goto(`${BASE}/?pagename=my-account`).catch(() => {});
    returnBtn = await m.$(`.cb-return-order[data-order="${giftNo}"]`);
  }
  check(!!returnBtn && /7 days left/.test(await m.$eval(`.cb-return-order[data-order="${giftNo}"]`, (e) => e.textContent).catch(() => '')), 'delivered orders show "Return (7 days left)" in My account');
  await Promise.all([answered('corporate_book_return_order'), m.click(`.cb-return-order[data-order="${giftNo}"]`).catch(() => {})]);
  let returned = '';
  for (let i = 0; i < 10 && !/Return requested/.test(returned); i++) {
    await m.goto(`${BASE}/?pagename=my-account`).catch(() => {});
    returned = await m.$eval('.cb-print-orders', (e) => e.textContent).catch(() => '');
  }
  check(/Return requested/.test(returned) && /Pages were torn/.test(lastMail()), 'readers can request a return with a reason, and the shop is emailed');
  await page.goto(`${BASE}/wp-admin/post.php?post=${giftNo}&action=edit`);
  check(/Return reason/.test(await page.content()) && /Pages were torn/.test(await page.content()), 'the order screen shows the return reason');
  check(await setStatus('cb-returned') && /We will refund your payment shortly/.test(lastMail()), `approving a cash-on-delivery return emails the reader that the refund is by hand (${lastMail().slice(0, 60)})`);
  // CSV export.
  await page.goto(`${BASE}/wp-admin/edit.php?post_type=cb_order`);
  const csvUrl = await page.$eval('a:has-text("Export CSV")', (e) => e.href).catch(() => '');
  const csv = csvUrl ? await (await page.request.get(csvUrl)).text() : '';
  check(/Order,Date,Status/.test(csv) && /Asha Rao/.test(csv), 'orders export as CSV');
  // Back in stock.
  await setPrint(bulkEdit, { print_sell: 'true', print_price: '250', print_cost: '120', print_stock: '0' });
  await m.goto(`${BASE}/?pagename=subscription`);
  await m.click('.cb-print-card:has(h3:text-is("Bulk Book")) .cb-notify').catch(() => {});
  await m.waitForFunction(() => /email you/i.test((document.querySelector('.cb-notify') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
  await setPrint(bulkEdit, { print_sell: 'true', print_price: '250', print_cost: '120', print_stock: '5' });
  check(/back in stock/i.test(lastMail()), `readers who asked are emailed when a book is back in stock (${lastMail().slice(0, 50)})`);
  // Gift a digital subscription.
  const giftOrder = await m.evaluate(async () => {
    const f = new FormData(); f.append('action', 'corporate_book_order'); f.append('plan', '0'); f.append('gift_email', 'friend@example.test'); f.append('_ajax_nonce', window.corporateBookAccount.nonce);
    return (await (await fetch('/wp-admin/admin-ajax.php', { method: 'POST', body: f, credentials: 'same-origin' })).json()).data || {};
  }).catch(() => ({}));
  const giftPay = String(giftOrder.order_id || '').replace('order_', 'pay_');
  const giftSig = require('crypto').createHmac('sha256', 'smokesecret').update(`${giftOrder.order_id}|${giftPay}`).digest('hex');
  await m.evaluate(async (d) => {
    const f = new FormData(); f.append('action', 'corporate_book_verify'); f.append('order_id', d.o); f.append('payment_id', d.p); f.append('signature', d.s); f.append('_ajax_nonce', window.corporateBookAccount.nonce);
    return fetch('/wp-admin/admin-ajax.php', { method: 'POST', body: f, credentials: 'same-origin' });
  }, { o: String(giftOrder.order_id), p: giftPay, s: giftSig }).catch(() => {});
  await page.goto(`${BASE}/wp-admin/users.php?s=friend%40example.test`);
  check(/friend@example.test/.test(await page.content()) && /gift for friend@example.test/.test(lastMail()), 'a gifted subscription creates the friend\'s account and emails them');
  // Bookmarks and reading statistics.
  await m.goto(`${BASE}/?pagename=book-test`);
  await m.waitForSelector('.cb-mark-add', { timeout: 30000 }).catch(() => {});
  await m.click('.cb-mark-add').catch(() => {});
  check(await m.$('.cb-mark .cb-mark-go') !== null, 'readers can bookmark a page');
  await m.waitForTimeout(2500);
  const sales = await (await page.goto(`${BASE}/wp-admin/edit.php?post_type=corporate_book&page=corporate_book-sales`)).text();
  check(/Print sales/.test(sales) && /₹/.test(sales) && /Test Book|Book Test/.test(sales.slice(sales.indexOf('Reading'))), 'Sales page shows sales and reading statistics');
  const readersPage = await (await page.goto(`${BASE}/wp-admin/edit.php?post_type=corporate_book&page=corporate_book-readers`)).text();
  check(/Reader accounts/.test(readersPage) && /member@example.com/.test(readersPage) && /Active subscribers/.test(readersPage), 'Readers page lists reader accounts with their details');
  const freeHref = await page.$$eval('.cbr-actions a', (links) => (links.find((x) => /days=365/.test(x.href) && /user=\d+/.test(x.href) && x.closest('tr').textContent.includes('member@example.com')) || {}).href || '').catch(() => '');
  const gave = freeHref ? await (await page.goto(freeHref)).text() : '';
  check(/Free year given/.test(gave) && /free access to/i.test(lastMail()), 'admin can give a reader a free year from the Readers page; the reader is emailed');
  const myAccount = await (await m.goto(`${BASE}/?pagename=my-account`)).text();
  check(/cb-dash-head/.test(myAccount) && /corporate-book-pages\.css/.test(myAccount), 'My account uses the dashboard layout and its stylesheet');
  check(/id="cb-sec-read"[\s\S]*cb-read-item[\s\S]*Continue reading/.test(myAccount), 'My account lists the books the reader opened');
  check(/Books read/.test(readersPage) && /<strong>\d+<\/strong><br><small><a /.test(readersPage), 'Readers page shows which books each reader read');
  check(/cb-site-head[\s\S]*All Magazines[\s\S]*Subscription[\s\S]*Cart[\s\S]*My Account/.test(myAccount) && /name="cb_q"/.test(myAccount), 'every page has the header with All Books, Subscription, Cart, My Account and search');
  await m.goto(`${BASE}/?post_type=corporate_book&cb_q=Bulk`);
  const searched = await m.$$eval('.cb-library-item', (e) => e.length).catch(() => -1);
  check(searched === 1 && /1 book found for "Bulk"/.test(await m.content()), `header search finds books by title (${searched})`);
  check(fxErrors.length === 0, `new feature pages have no JavaScript errors ${fxErrors.join(' | ')}`);
  await fx.close();
  }
  await page.goto(settingsUrl);
  const calc = await page.evaluate(() => ({ rates: document.querySelectorAll('.cb-zone-table input').length, profit: ((document.querySelector('.cb-calc .cb-calc-total') || {}).textContent || '').replace(/\s+/g, ' ') }));
  check(calc.rates === 12 && /Your profit/.test(calc.profit) && /₹239/.test(calc.profit), `Shipping & Selling shows the courier-rate table and the profit calculator (${calc.rates} ${calc.profit})`);
  const simple = await page.evaluate(() => ({ main: !!document.querySelector('#corporate_book_bg_color_box').offsetParent, extra: !!document.querySelector('#corporate_book_duration_box').offsetParent, layoutTab: !!document.querySelector('a[href="#corporate-book-tab-content-layout"]').offsetParent }));
  await page.check('#cb-show-all');
  const all = await page.evaluate(() => !!document.querySelector('#corporate_book_duration_box').offsetParent && !!document.querySelector('a[href="#corporate-book-tab-content-layout"]').offsetParent);
  check(simple.main && !simple.extra && simple.layoutTab && all, `Global Settings show main settings and the Layout look options first, all with "Show all settings" (${JSON.stringify(simple)} ${all})`);
  await page.uncheck('#cb-show-all');
};

// ---- Who can read what: free days, free pages, view as guest, pages kept by a cache ----
PARTS.access = async ({ browser, page, check, saveSettings, reloadUntil, visit, editLink, field, lastMail }) => {
  await saveSettings({ ...LOCKED, subscription_url: '', razorpay_key_id: 'rzp_test_SMOKE', razorpay_key_secret: 'smokesecret', subscription_free_days: '7' });
  const locked = (b) => /"cbLock":\{/.test(b);
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

  // Free for the first days after publishing.
  const fresh = await make('Fresh Issue');
  const week = await make('Old Issue', { age: '7' });
  let r = await read(fresh.url, (b) => /cb-ed-free/.test(b));
  check(/cb-ed-free">Free to read until/.test(r.body) && /cb-free-tag/.test(r.body) && !locked(r.body), 'a new magazine is free for everyone for its first 7 days, with a Free tag and the last day');
  check((await read(`${BASE}/?corporate_book_pdf=${fresh.id}`, (b, x) => x.status === 200)).res.status === 200, 'guests can load the whole new magazine');
  r = await read(week.url, locked);
  check(locked(r.body) && !/cb-ed-free|cb-free-tag/.test(r.body) && /Free preview: 4 of 40 pages/.test(r.body), 'after 7 days it locks by itself and says how many pages are free');
  check((await fetch(`${BASE}/?corporate_book_pdf=${week.id}`)).status === 403, 'and the whole PDF is refused again');
  const own = await make('Own Rule', { age: '9', fields: { subscription: 'days', free_days: '10' } });
  const paidOnly = await make('Paid Only', { fields: { subscription: 'required' } });
  const typed = await make('Typed Date', { age: '60', fields: { subscription: 'global', free_until: day(3) } });
  check(!locked((await read(own.url, (b) => !locked(b) && /cb-edition/.test(b))).body), 'a magazine can have its own number of free days');
  check(locked((await read(paidOnly.url, locked)).body), '"Subscribers only, from the start" has no free days');
  check(!locked((await read(typed.url, (b) => !locked(b) && /cb-edition/.test(b))).body), 'a last free day typed earlier counts even when the choice above it was never changed');

  // The editor: only the fields of the chosen rule, and what readers get right now in words.
  const edit = await editLink('Old Issue');
  await page.goto(edit);
  const shown = async () => `${await page.isVisible('#corporate_book_free_days')} ${await page.isVisible('#corporate_book_free_until')}`;
  const before = await shown();
  await page.selectOption('#corporate_book_subscription', 'days');
  const days = await shown();
  await page.selectOption('#corporate_book_subscription', 'until');
  const until = await shown();
  await page.selectOption('#corporate_book_subscription', 'days');
  await page.fill('#corporate_book_free_days', '30');
  await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('#publish').click())]);
  const line = () => page.$eval('.cb-access-now', (e) => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
  await reloadUntil(edit, async () => /Free for everyone until/.test(await line()));
  check(before === 'false false' && days === 'true false' && until === 'false true', `the editor shows only the fields of the chosen rule (${before} / ${days} / ${until})`);
  check(/Free for everyone until .* It locks by itself on/.test(await line()) && await field('free_days') === '30', `the editor says who can read it right now (${(await line()).slice(0, 110)})`);
  await page.goto(`${BASE}/wp-admin/edit.php?post_type=corporate_book`);
  const list = await page.$$eval('td.cb_access', (t) => t.map((x) => x.textContent)).catch(() => []);
  check(list.some((t) => /Free for everyone until/.test(t)) && list.some((t) => /Subscribers only/.test(t)), 'the book list has a "Who can read it now" column');

  // The editor's own HTML and script under a magazine arrive as written (block themes rewrote && in scripts).
  const custom = await make('Custom Issue', { age: '40', fields: { custom_html: '<div id="own">Own block</div><script>var n = 0; for (var i = 0; i < 3 && n >= 0; i++) { n++; } if (n > 2 && document.getElementById("own")) { window.ownScript = "ran " + n; }</script>' } });
  const cp = await (await browser.newContext()).newPage();
  const cpErrors = [];
  cp.on('pageerror', (e) => cpErrors.push(e.message));
  for (let i = 0; i < 8 && !(await cp.$('#own')); i++) { await cp.waitForTimeout(500); await cp.goto(custom.url); }
  const ran = await cp.evaluate(() => window.ownScript).catch(() => '');
  check(ran === 'ran 3' && cpErrors.length === 0, `custom HTML under a magazine keeps its script working (${ran} ${cpErrors.join(' | ')})`);
  await cp.context().close();

  // Two magazines from one PDF: protecting the first moves the file, and the second must keep its pages.
  const twinA = await make('Twin A', { age: '40', pdf: 'twins.pdf' });
  const twinB = await make('Twin B', { age: '40', pdf: 'twins.pdf' });
  const saving = page.waitForResponse((x) => x.request().method() === 'POST' && /wp-admin\/post\.php/.test(x.url()));
  await page.goto(await editLink('Twin A'));
  await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('#publish').click())]);
  const twin = await read(`${BASE}/?corporate_book_pdf=${twinB.id}&start=1`, (b, x) => x.status === 200 && b.includes('(Page 1)'));
  const moved = await read(`${BASE}/wp-content/uploads/cb-test/twins.pdf`, (b, x) => x.status === 404);
  check(moved.res.status === 404 && twin.res.status === 200 && (await fetch(`${BASE}/?corporate_book_pdf=${twinA.id}&start=1`)).status === 200, `two magazines can use one PDF (${moved.res.status} ${twin.res.status})`);
  check((await saving).headers()['x-litespeed-purge'] === '*', 'locking a public PDF empties the caches, or a CDN goes on sending its own copy');

  // Unpublished books.
  for (const status of ['pending', 'future', 'trash', 'draft']) {
    const hidden = await make(`Hidden ${status}`, { status });
    check(!/_df_book/.test((await (await fetch(hidden.page)).text())), `a ${status} book does not show to guests through a shortcode`);
  }

  // Never kept by caches.
  const shut = await make('Locked Issue', { age: '40' });
  r = await read(shut.url, locked);
  const pdf = await fetch(`${BASE}/?corporate_book_pdf=${shut.id}&start=1`);
  const never = (h) => /no-store|no-cache/.test(h.get('cache-control') || '') && h.get('x-litespeed-cache-control') === 'no-cache' && h.get('cdn-cache-control') === 'no-store';
  check(never(r.res.headers) && never(pdf.headers), 'pages with books and their PDFs tell browsers, LiteSpeed and CDNs not to keep them');

  // A page link opens the magazine on its own page, at that page, with the free pages there.
  const guest = await (await browser.newContext()).newPage();
  guest.setDefaultTimeout(60000);
  const errors = [];
  guest.on('pageerror', (e) => errors.push(e.message));
  await guest.goto(`${shut.url}&cb_from=21`);
  await waitPopup(guest);
  await guest.waitForTimeout(2000);
  let s = await popup(guest) || {};
  check(s.page >= 20 && s.page <= 22 && !s.lock && /pages 21 to 24 of 40/.test(s.free), `a page link opens the magazine at that page and says which pages are free (${JSON.stringify(s)})`);
  await guest.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(1));
  await guest.waitForTimeout(1800);
  s = await popup(guest) || {};
  check(s.page === 1 && !s.lock, 'the cover shows without the lock');
  await guest.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(10));
  await guest.waitForTimeout(1800);
  check((await popup(guest) || {}).lock === true, 'pages outside the free ones show the lock');
  await guest.click('.cb-lock-back');
  await guest.waitForTimeout(1500);
  await guest.click('.cb-pop-bar .cb-mark-add').catch(() => {});
  check(await guest.$('.cb-pop-bar .cb-mark-go') !== null && errors.length === 0, `bookmarks work in the pop-up reader, without JavaScript errors ${errors.join(' | ')}`);

  // Phones: one column, everything inside the screen.
  const phone = await (await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })).newPage();
  await phone.goto(shut.url);
  const fit = await phone.evaluate(() => { const w = document.documentElement.clientWidth, box = (q) => document.querySelector(q).getBoundingClientRect(); return { title: Math.round(box('.cb-ed-main').width), below: box('.cb-ed-main').top >= box('.cb-ed-cover').bottom, menu: box('.cb-head-account').right <= w, wide: document.documentElement.scrollWidth <= w }; });
  check(fit.title > 240 && fit.below && fit.menu && fit.wide, `the magazine page fits a phone (${JSON.stringify(fit)})`);
  await phone.context().close();

  // An expired security code (an old tab, a page kept by a cache) renews itself.
  await saveSettings({ subscription_preview_member: '25' });
  await guest.goto(shut.url);
  await guest.evaluate(() => { window.corporateBookAccount.nonce = 'expired'; });
  await guest.click('.cb-ed-cover .cb-cover');
  await waitPopup(guest);
  await guest.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(10));
  await guest.waitForSelector('.cb-lock .cb-signin [name="log"]', { state: 'visible', timeout: 20000 }).catch(() => {});
  check(/read 6 more pages/.test(await guest.$eval('.cb-lock-text', (e) => e.textContent).catch(() => '')), 'the lock tells guests how many more pages a free account opens');
  const cached = await guest.content();
  await guest.fill('.cb-lock .cb-signin [name="log"]', 'reader');
  await guest.fill('.cb-lock .cb-signin [name="pwd"]', 'password');
  await Promise.all([guest.waitForNavigation({ timeout: 30000 }).catch(() => {}), guest.click('.cb-lock .cb-signin button[type="submit"]')]);
  await guest.goto(shut.url);
  check(await guest.$('.cb-head-account[href*="my-account"]') !== null && /Free preview: 10 of 40 pages/.test(await guest.content()), 'signing in works from a page with an expired code, and a free account opens more pages');

  // The guest's page from before, served by a cache: it notices and loads this reader's own page.
  let served = 0;
  const old = cached.replace(/"time":"?\d+"?/, `"time":${Math.floor(Date.now() / 1000) - 3600}`).replace(/<script[^>]*src="[^"]*(checkout|gsi)[^"]*"[^>]*><\/script>/g, '');
  await guest.route((u) => u.searchParams.get('p') === String(shut.id) && !u.searchParams.has('cb_fresh'), (route) => { served++; return route.fulfill({ contentType: 'text/html', body: old }); });
  await guest.goto(shut.url);
  await guest.waitForFunction(() => /Free preview: 10 of 40 pages/.test(document.body.textContent), null, { timeout: 20000 }).catch(() => {});
  check(served === 1 && !/cb_fresh=/.test(guest.url()) && /Free preview: 10 of 40 pages/.test(await guest.content()), `a page kept too long by a cache replaces itself, without a trace in the address (${served} ${guest.url().slice(-40)})`);
  await guest.unroute(() => true).catch(() => {});
  await guest.context().unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  await guest.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});

  // Subscribe on the magazine's own page.
  await guest.context().exposeBinding('cbSign', (src, o, p) => require('crypto').createHmac('sha256', 'smokesecret').update(`${o}|${p}`).digest('hex'));
  await guest.context().addInitScript(() => {
    window.Razorpay = function (o) { this.open = async () => { window.cbAsked = o; if (!o.order_id) return; const p = o.order_id.replace('order_', 'pay_'); o.handler({ razorpay_order_id: o.order_id, razorpay_payment_id: p, razorpay_signature: await window.cbSign(o.order_id, p) }); }; };
  });
  await guest.goto(shut.url);
  await guest.uncheck('.cb-ed-block .cb-autopay-check').catch(() => {});
  await guest.click('.cb-ed-tile[data-plan="1"]').catch(() => {});
  await guest.click('.cb-ed-subscribe').catch(() => {});
  await guest.waitForFunction(() => /successful/.test((document.querySelector('.cb-ed-block .cb-account-message') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
  const told = await guest.$eval('.cb-ed-block .cb-account-message', (e) => e.textContent).catch(() => '');
  check(/Payment successful/.test(told) && await guest.evaluate(() => (window.cbAsked || {}).amount) === 399900, `Subscribe on the magazine page takes the chosen plan (${told.slice(0, 60)})`);
  let member = '';
  for (let i = 0; i < 10 && !/You are subscribed/.test(member); i++) { await guest.waitForTimeout(700); await guest.goto(shut.url).catch(() => {}); member = await guest.content(); }
  check(/You are subscribed/.test(member) && await guest.$('.cb-ed-subscribe') === null && !locked(member), 'subscribers read it all and are not asked to buy again');

  // Books you've read lead back to the page.
  await guest.click('.cb-ed-cover .cb-cover').catch(() => {});
  await waitPopup(guest);
  await guest.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(14)).catch(() => {});
  await guest.waitForTimeout(4000);
  let back = '';
  for (let i = 0; i < 10 && !/cb_from=1[34]/.test(back); i++) { await guest.goto(`${BASE}/?pagename=my-account`).catch(() => {}); back = await guest.$eval('.cb-read-go', (e) => e.href).catch(() => ''); if (!/cb_from=1[34]/.test(back)) await guest.waitForTimeout(700); }
  await guest.goto(back || BASE).catch(() => {});
  s = await waitPopup(guest);
  await guest.waitForTimeout(1500);
  s = await popup(guest).catch(() => null) || {};
  check(s.page >= 13 && s.page <= 15 && !s.lock, `"Continue reading" opens the magazine where the reader stopped (${back.slice(-14)} ${JSON.stringify(s)})`);
  await guest.context().close();

  // An order that costs nothing.
  await saveSettings({ print_coupons: 'FREE100 | 100%', print_ship_mode: 'free', subscription_preview_member: '' });
  const print = await make('Printed Issue', { fields: { print_sell: 'true', print_price: '100', print_stock: '4' } });
  const m = await visit('member');
  const asked = [];
  m.p.on('request', (q) => { if ((q.postData() || '').includes('corporate_book_order')) asked.push(1); });
  await m.p.goto(`${BASE}/?pagename=subscription`);
  // A gift needs an address: without one nobody is charged.
  await m.p.check('.cb-gift-check').catch(() => {});
  await m.p.click('.cb-plan-card .cb-plan').catch(() => {});
  await m.p.waitForTimeout(1200);
  check(/email address of the person/.test(await m.p.$$eval('.cb-account-message', (e) => e.map((x) => x.textContent).join(' ')).catch(() => '')) && asked.length === 0, `a gift without an email address is not charged (${asked.length})`);
  for (let i = 0; i < 8 && !(await m.p.$(`.cb-add-cart[data-book="${print.id}"]`)); i++) { await m.p.waitForTimeout(700); await m.p.goto(`${BASE}/?pagename=subscription`); }
  await m.p.click(`.cb-add-cart[data-book="${print.id}"]`).catch(() => {});
  await m.p.goto(`${BASE}/?pagename=cart`);
  await m.p.waitForSelector('.cb-cart-table tr', { timeout: 30000 }).catch(() => {});
  for (const [k, v] of Object.entries({ name: 'Asha Rao', phone: '9876543210', email: 'asha@example.test', line1: 'Flat 4B', city: 'Noida', pin: '201309', coupon: 'free100' })) await m.p.fill(`.cb-checkout [name="${k}"]`, v).catch(() => {});
  await m.p.selectOption('.cb-checkout [name="state"]', 'Uttar Pradesh').catch(() => {});
  await m.p.click('.cb-place-order').catch(() => {});
  await m.p.waitForSelector('.cb-cart-done', { timeout: 30000 }).catch(() => {});
  check(/Your order #\d+ is placed/.test(await m.p.$eval('.cb-cart-done', (e) => e.textContent).catch(() => '')), 'an order that a coupon makes free is placed without a payment');
  await m.ctx.close();

  // View as guest: editors see the lock the way readers do, and get back.
  await page.goto(shut.url.replace(String(shut.id), String(paidOnly.id)));
  const mine = await page.content();
  await page.click('#wp-admin-bar-cb-view-guest a').catch(() => {});
  await page.waitForSelector('.cb-view-as', { timeout: 20000 }).catch(() => {});
  const asGuest = await page.content();
  check(!locked(mine) && locked(asGuest) && !/id="wpadminbar"/.test(asGuest) && /viewing the site as a guest/.test(asGuest), 'editors can look at a magazine as a guest and see the lock');
  const dashboard = await (await page.goto(`${BASE}/wp-admin/edit.php?post_type=corporate_book`)).text();
  check(/wp-list-table/.test(dashboard), 'the dashboard keeps working while viewing as a guest');
  await page.goto(paidOnly.url);
  await page.click('.cb-view-as a').catch(() => {});
  await page.waitForSelector('#wpadminbar', { timeout: 20000 }).catch(() => {});
  check(await page.$('#wpadminbar') !== null && !locked(await page.content()), '"Back to my view" returns to the editor\'s own view');

  // Sign up: a new code on request.
  await saveSettings({ signup_otp: 'true' });
  const o = await (await browser.newContext()).newPage();
  o.setDefaultTimeout(60000);
  await o.goto(`${BASE}/?pagename=account-test`);
  await o.click('.cb-show-signup').catch(() => {});
  for (const [k, v] of Object.entries({ first_name: 'Ravi', last_name: 'Iyer', email: 'ravi@example.com', pwd: 'long-password-3' })) await o.fill(`.cb-signup [name="${k}"]`, v).catch(() => {});
  await o.click('.cb-signup button[type="submit"]').catch(() => {});
  await o.waitForSelector('.cb-otp-again:not([hidden])', { timeout: 30000 }).catch(() => {});
  const code = () => (lastMail().match(/^(\d{6}) is your/) || [])[1] || '';
  const first = code();
  await o.fill('.cb-signup .cb-otp', '123').catch(() => {});
  await o.click('.cb-otp-again').catch(() => {});
  for (let i = 0; i < 20 && code() === first; i++) await o.waitForTimeout(500);
  const second = code();
  await o.fill('.cb-signup .cb-otp', second).catch(() => {});
  await Promise.all([o.waitForNavigation({ timeout: 30000 }).catch(() => {}), o.click('.cb-signup button[type="submit"]').catch(() => {})]);
  await o.waitForSelector('.cb-signout', { timeout: 20000 }).catch(() => {});
  check(first !== '' && second !== '' && first !== second && await o.$('.cb-signout') !== null, '"Send a new code" emails another code that works');
  await o.context().close();
};

// ---- The 3D book: how it looks, turns and follows the hand ----
PARTS.book3d = async ({ browser, check, saveSettings }) => {
  // The hard cover keeps its own colour on every spread: as white as the paper, it seemed to vanish after a few turns.
  const look = { ...LOCKED, realistic: 'true', paper_curl: 'true', paper_curl_amount: '5', desk_scene: 'true' };
  await saveSettings(look, look).catch(() => '');
  const hard = await make('Hard Cover', { fields: { subscription: 'free' } });
  const hc = await (await browser.newContext()).newPage();
  hc.setDefaultTimeout(60000);
  const errors = [];
  const lost = [];
  hc.on('pageerror', (e) => errors.push(e.message));
  hc.on('response', (r) => { if (r.url().includes('3d-corporate-book') && r.status() >= 400) lost.push(r.url()); });
  await read(hard.url, (b) => /"realistic":true/.test(b) && /cb-ed-cover/.test(b));
  for (let i = 0; i < 8 && !(await hc.evaluate(() => (window.corporateBookWPGlobal || {}).realistic).catch(() => false)); i++) await hc.goto(hard.url).catch(() => {});
  await hc.click('.cb-ed-cover .cb-cover').catch(() => {});
  await waitPopup(hc);
  // What is on screen just inside the outer edge of the left and right board, and how far the page ends from the page block.
  const boards = () => hc.evaluate(() => {
    const v = window.CORPORATE_BOOK.activeLightBox.app.viewer;
    if (!v.leftCover) return null;
    v.render();
    const gl = v.stage.renderer.domElement;
    const copy = document.createElement('canvas');
    copy.width = gl.width;
    copy.height = gl.height;
    const pen = copy.getContext('2d');
    pen.drawImage(gl, 0, 0);
    const colours = [v.leftCover, v.rightCover].map((board, i) => {
      const at = new THREE.Vector3((i ? 1 : -1) * (board.width - 4), 0, board.element.position.z + board.depth / 2);
      board.element.parent.localToWorld(at).project(v.camera);
      return Array.from(pen.getImageData(Math.round((at.x + 1) / 2 * copy.width), Math.round((1 - at.y) / 2 * copy.height), 1, 1).data).slice(0, 3);
    });
    const top = v.sheets.filter((x) => x.sheetAngle === 0 && x.element.visible && x.cbAt);
    return { colours, gap: top.length ? Math.round(v.leftSheetWidth * (1 + Math.min(...top.map((x) => x.cbAt[0])))) : 0 };
  }).catch(() => null);
  const seen = [];
  for (const n of [3, 9, 21, 35]) {
    await hc.evaluate((x) => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(x), n).catch(() => {});
    await hc.waitForTimeout(3500);
    seen.push(await boards());
  }
  const navy = ([r, g, b]) => b > r + 25 && r < 110 && g < 120;
  check(seen.every((x) => x && x.colours.every(navy)), `the hard cover stays visible around the pages on every spread (${JSON.stringify(seen.map((x) => x && x.colours))})`);
  check(seen.slice(1).every((x) => x && x.gap <= 8), `open pages lie flat, out to their full width (${seen.map((x) => x && x.gap)} px)`);
  // A jump while the cover is still opening: the board used to stay standing in mid-air for the rest of the visit.
  await hc.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(1)).catch(() => {});
  await hc.waitForTimeout(3500);
  await hc.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.next()).catch(() => {});
  await hc.waitForTimeout(350);
  await hc.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(25)).catch(() => {});
  await hc.waitForTimeout(4000);
  const jumped = await boards();
  const rest = await hc.evaluate(() => { const v = window.CORPORATE_BOOK.activeLightBox.app.viewer; return `${v.leftCover.sheetAngle}/${v.rightCover.sheetAngle}`; }).catch(() => '');
  check(jumped && jumped.colours.every(navy) && rest === '0/180', `a jump while the cover opens leaves it lying flat (${rest} ${JSON.stringify(jumped && jumped.colours)})`);

  // By hand: a page follows the mouse and turns; a short pull falls back; the cover is board, paper, board.
  const spot = (side, down, p = hc) => p.evaluate(([x, y]) => { const v = window.CORPORATE_BOOK.activeLightBox.app.viewer; const r = v.parentElement[0].getBoundingClientRect(); return [r.left + v.seamPositionX + x * v.rightSheetWidth, r.top + v.seamPositionY + y * v.rightSheetHeight]; }, [side, down]);
  const calmAt = () => hc.evaluate(() => { const a = window.CORPORATE_BOOK.activeLightBox.app; return `${a.currentPageNumber} ${a.viewer.sheets.every((x) => !x.isFlipping && (x.sheetAngle === 0 || x.sheetAngle === 180)) ? 'calm' : 'moving'}`; });
  const drag = async (from, to) => {
    await hc.mouse.move(...await spot(...from));
    await hc.mouse.down();
    await hc.mouse.move(...await spot(...to), { steps: 8 });
    await hc.waitForTimeout(400);
    const seenAt = await hc.evaluate(() => { const v = window.CORPORATE_BOOK.activeLightBox.app.viewer; return v.dragSheet ? Math.round(v.dragSheet.sheetAngle) : -1; });
    await hc.mouse.up();
    await hc.waitForTimeout(3500);
    return seenAt;
  };
  await hc.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(9)).catch(() => {});
  await hc.waitForTimeout(3500);
  const pulled = await drag([0.9, 0.3], [0.1, 0.25]).catch((e) => e.message);
  const turned = await calmAt().catch(() => '');
  check(pulled > 60 && pulled < 130 && turned === '11 calm', `a page follows the mouse and turns when it is let go (${pulled} degrees, ${turned})`);
  const little = await drag([0.9, 0.3], [0.75, 0.3]).catch((e) => e.message);
  const stayed = await calmAt().catch(() => '');
  check(little > 130 && little < 180 && stayed === '11 calm', `a short pull lets the page fall back (${little} degrees, ${stayed})`);

  // The desk behind the pop-up: its things slide aside or leave when the open book needs the room, and come back beside the closed one.
  const desk = () => hc.evaluate(async () => {
    const parts = [...document.querySelectorAll('.cb-desk-full, .cb-desk-full .cb-desk-item')];
    const pictures = [...new Set(parts.map((x) => (getComputedStyle(x).backgroundImage.match(/url\("([^"]+)"/) || [])[1]).filter(Boolean))];
    const found = await Promise.all(pictures.map((u) => fetch(u).then((r) => r.ok, () => false)));
    const v = window.CORPORATE_BOOK.activeLightBox.app.viewer;
    const box = v.parentElement[0].getBoundingClientRect();
    const half = v.rightSheetWidth / (v.isClosedPage() ? 2 : 1);
    const seen = parts.slice(1).filter((x) => x.style.opacity === '1').map((x) => x.getBoundingClientRect());
    const under = seen.filter((r) => Math.abs(r.left + r.width * 0.4 - box.left - box.width / 2) < half && Math.abs(r.top + r.height / 2 - box.top - v.seamPositionY) < v.rightSheetHeight / 2);
    return `${pictures.length} pictures ${found.every(Boolean)}, ${seen.length} things, ${under.length} under the book`;
  }).catch((e) => e.message);
  const reading = await desk();
  await hc.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(1)).catch(() => {});
  await hc.waitForTimeout(3500);
  const resting = await desk();
  check(/^4 pictures true, \d things, 0 under/.test(reading) && resting === '4 pictures true, 3 things, 0 under the book' && await hc.$('.cb-desk-switch') === null, `the pop-up lies on the desk; coffee, plant and pen make room for the open book (open: ${reading}; closed: ${resting})`);
  check(errors.length === 0 && lost.length === 0, `the 3D book runs without errors and finds all its files ${errors.concat(lost).join(' | ')}`);
  await hc.context().close();

  // A finger on a phone: sideways pulls the page, up and down scrolls the web page.
  const phone = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  const ph = await phone.newPage();
  ph.setDefaultTimeout(60000);
  await ph.goto(hard.url);
  await ph.tap('.cb-ed-cover .cb-cover').catch(() => {});
  await waitPopup(ph);
  await ph.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(9)).catch(() => {});
  await ph.waitForTimeout(3500);
  const cdp = await phone.newCDPSession(ph);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const start = await ph.evaluate(() => { const v = window.CORPORATE_BOOK.activeLightBox.app.viewer; const r = v.parentElement[0].getBoundingClientRect(); return { x: r.left + v.seamPositionX, y: r.top + v.seamPositionY, w: v.rightSheetWidth }; }).catch(() => null);
  let finger = -1;
  if (start) {
    await touch('touchStart', start.x + start.w * 0.85, start.y);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', start.x + start.w * (0.85 - i * 0.1), start.y); await ph.waitForTimeout(40); }
    await ph.waitForTimeout(400);
    finger = await ph.evaluate(() => { const v = window.CORPORATE_BOOK.activeLightBox.app.viewer; return v.dragSheet ? Math.round(v.dragSheet.sheetAngle) : -1; });
    await touch('touchEnd');
    await ph.waitForTimeout(3500);
  }
  const phonePage = await ph.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.currentPageNumber).catch(() => 0);
  check(finger > 60 && finger < 150 && phonePage > 9, `on a phone the page follows the finger (${finger} degrees, page ${phonePage})`);
  // Upright, the arrows lie on the desk below the magazine.
  const arrow = await ph.evaluate(() => {
    const v = window.CORPORATE_BOOK.activeLightBox.app.viewer;
    const r = document.querySelector('.df-lightbox-wrapper .df-ui-next .df-ui-btn').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, clear: Math.round(r.top - v.parentElement[0].getBoundingClientRect().top - v.seamPositionY - v.rightSheetHeight / 2) };
  }).catch(() => null);
  if (arrow) await ph.touchscreen.tap(arrow.x, arrow.y);
  await ph.waitForTimeout(3000);
  const tapped = await ph.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.currentPageNumber).catch(() => 0);
  check(arrow && arrow.clear > 0 && tapped === phonePage + 2, `on an upright phone the arrow lies ${arrow && arrow.clear} px below the page, and a tap on it turns one page (${phonePage} to ${tapped})`);
  await phone.close();

  // Other shapes: a leaflet without a hard cover shows its first page on top; a calendar with a wire binding turns upward.
  const open = async (url, options) => {
    const p = await (await browser.newContext()).newPage();
    p.setDefaultTimeout(60000);
    p.problems = [];
    p.on('pageerror', (e) => p.problems.push(e.message));
    await p.addInitScript((o) => { let v; Object.defineProperty(window, 'corporateBookWPGlobal', { configurable: true, get: () => v, set: (x) => { v = Object.assign(x, o); } }); }, options);
    await read(url, (b) => /cb-ed-cover/.test(b));
    await p.goto(url);
    await p.click('.cb-ed-cover .cb-cover').catch(() => {});
    await waitPopup(p);
    await p.waitForTimeout(2500);
    return p;
  };
  const firstOnTop = async (p) => {
    const heights = await p.evaluate(() => {
      const v = window.CORPORATE_BOOK.activeLightBox.app.viewer;
      const top = (x) => { const z = x.element.geometry.attributes.position.array; let m = -1e9; for (let i = 2; i < z.length; i += 3) m = Math.max(m, z[i]); return m + x.element.position.z; };
      const seen = v.sheets.filter((x) => x.element.visible);
      const first = seen.find((x) => x.frontPage.pageNumber === 1);
      return [seen.length, Math.round(top(first) - Math.max(...seen.filter((x) => x !== first).map(top)))];
    }).catch((e) => [0, e.message]);
    const problems = p.problems.join(' | ');
    await p.context().close();
    return { ok: heights[0] > 1 && heights[1] > 0 && problems === '', text: `${heights} ${problems}` };
  };
  const leaflet = await make('Leaflet', { pdf: 'sample.pdf', fields: { subscription: 'free' } });
  const thin = await firstOnTop(await open(leaflet.url, {}));
  check(thin.ok, `a closed leaflet shows its first page on top (${thin.text})`);
  const single = await firstOnTop(await open(hard.url, { singlePageMode: '2', pageMode: '1' }));
  check(single.ok, `so does a book in Booklet Mode (${single.text})`);
  const cal = await open(hard.url, { calendarMode: true, hasSpiral: 'true' });
  await cal.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(9)).catch(() => {});
  await cal.waitForTimeout(3500);
  const wire = await cal.evaluate(() => { const v = window.CORPORATE_BOOK.activeLightBox.app.viewer; const page = v.sheets.find((x) => x.sheetAngle === 180 && x.element.visible); const at = page.element.localToWorld(new THREE.Vector3(100, 0, 0)).sub(page.element.localToWorld(new THREE.Vector3())); return { top: v.cbTop, loops: v.spiral.children[0].count, down: at.y < -50 }; }).catch((e) => e.message);
  check(wire.top === true && wire.loops > 20 && wire.down === true && cal.problems.length === 0, `a calendar with a wire binding hangs from its top edge (${JSON.stringify(wire)}) ${cal.problems.join(' | ')}`);
  await cal.context().close();

  // Auto Play: a corner lifted by a resting mouse sinks when its page turns by itself; a reader who takes a page stops it.
  const auto = await open(hard.url, { autoPlay: 'true', autoPlayStart: 'true', autoPlayDuration: 5000 });
  const now = () => auto.evaluate(() => { const a = window.CORPORATE_BOOK.activeLightBox.app; return { page: a.currentPageNumber, auto: a.autoPlay === true, corners: a.viewer.sheets.filter((x) => x.cbCorner > 0.01).length }; }).catch((e) => ({ page: e.message }));
  await auto.evaluate(() => window.CORPORATE_BOOK.activeLightBox.app.gotoPage(9)).catch(() => {});
  await auto.waitForTimeout(2200);
  await auto.mouse.move(...await spot(0.8, 0.3, auto), { steps: 2 });
  await auto.mouse.move(...await spot(0.95, 0.45, auto), { steps: 2 });
  await auto.waitForTimeout(900);
  const lifted = await now();
  await auto.waitForFunction(() => window.CORPORATE_BOOK.activeLightBox.app.currentPageNumber > 9, null, { timeout: 15000 }).catch(() => {});
  await auto.waitForTimeout(2200);
  const alone = await now();
  check(lifted.corners === 1 && alone.page > 9 && alone.corners === 0, `a lifted corner sinks when Auto Play turns its page (${JSON.stringify([lifted, alone])})`);
  await auto.mouse.move(...await spot(0.9, 0.2, auto));
  await auto.mouse.down();
  await auto.mouse.move(...await spot(0.2, 0.2, auto), { steps: 8 });
  const held = await now();
  await auto.waitForTimeout(6500);
  const later = await now();
  await auto.mouse.move(...await spot(-0.5, 0.2, auto), { steps: 5 });
  await auto.mouse.up();
  await auto.waitForTimeout(3500);
  const done = await now();
  check(held.page === later.page && !later.auto && done.page === held.page + 2 && auto.problems.length === 0, `taking a page stops Auto Play, and letting go turns one page (${JSON.stringify([held, later, done])}) ${auto.problems.join(' | ')}`);
  await auto.context().close();

  // Covers outside the reader are 3D books too.
  const shelf = await read(`${BASE}/?post_type=corporate_book`, (b) => /cb-3d-front/.test(b));
  check(/class="cb-3d-edge"/.test(shelf.body) && /class="cb-3d-front"><img /.test(shelf.body), 'covers in All Magazines are 3D books');
};

async function runPart() {
  const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), 'corporate-book-'));
  fs.writeFileSync(path.join(fixtures, 'sample.pdf'), makePdf(3));
  fs.writeFileSync(path.join(fixtures, 'preview.pdf'), makePdf(1));
  fs.writeFileSync(path.join(fixtures, 'ten.pdf'), makePdf(10));
  fs.writeFileSync(path.join(fixtures, 'forty.pdf'), makePdf(40));
  fs.writeFileSync(path.join(fixtures, 'bulk.pdf'), makePdf(2));
  fs.writeFileSync(path.join(fixtures, 'other.pdf'), makePdf(2));
  fs.writeFileSync(path.join(fixtures, 'auto.pdf'), makePdf(10));
  const wp = spawn('npx', ['-y', CLI, 'server', `--port=${PORT}`, `--php=${PHP}`,
    `--mount=${ROOT}:/wordpress/wp-content/plugins/3d-corporate-book`,
    `--mount=${fixtures}:/wordpress/wp-content/uploads/cb-test`,
    `--mount=${path.join(__dirname, 'setup-plugin')}:/wordpress/wp-content/plugins/corporate-book-test-setup`,
    `--blueprint=${path.join(__dirname, 'blueprint.json')}`], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let serverLog = '';
  wp.stdout.on('data', (d) => { serverLog += d; });
  wp.stderr.on('data', (d) => { serverLog += d; });

  const failed = [];
  const check = (ok, name) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed.push(name); };
  let browser;
  try {
    await waitFor(() => serverLog.includes('Ready!'), 300000); // the port answers before WordPress is ready
    browser = await chromium.launch();
    const page = await browser.newPage();
    page.setDefaultTimeout(90000);
    const jsErrors = [];
    const missingAssets = [];
    const seen = { dialog: false };
    page.on('pageerror', (e) => jsErrors.push(e.message));
    // Accept "leave page?" prompts from edit screens; any other dialog means injected script ran.
    page.on('dialog', (d) => { if (d.type() === 'beforeunload') return d.accept(); seen.dialog = true; return d.dismiss(); });
    page.on('response', (r) => { if (r.url().includes('3d-corporate-book') && r.status() >= 400) missingAssets.push(r.url()); });

    // The test server's workers can lock each other out for a while: try the sign-in again instead of giving up.
    for (let i = 0; i < 4; i++) {
      await page.goto(`${BASE}/wp-login.php`, { timeout: 30000 }).catch(() => {});
      if (await page.$('#wpadminbar')) break;
      await page.fill('#user_login', 'admin', { timeout: 5000 }).catch(() => {});
      await page.fill('#user_pass', 'password', { timeout: 5000 }).catch(() => {});
      await Promise.all([page.waitForNavigation({ timeout: 30000 }), page.click('#wp-submit', { timeout: 5000 })]).catch(() => {});
      if (await page.$('#wpadminbar')) break;
    }
    // ---- Shared by all parts ----
    const settingsUrl = `${BASE}/wp-admin/edit.php?post_type=corporate_book&page=corporate_book-settings`;
    const field = (id) => page.$eval(`#corporate_book_${id}`, (e) => e.value).catch(() => null);
    // Playground's workers can serve a stale read right after a save, so reload until it shows up.
    const reloadUntil = async (url, ready) => {
      let body = '';
      for (let i = 0; i < 10; i++) {
        body = await (await page.goto(url)).text();
        if (await ready()) break;
        await page.waitForTimeout(500);
      }
      return body;
    };
    const saveSettings = async (values, expected = values) => {
      await page.goto(settingsUrl);
      await page.evaluate((v) => { for (const [id, val] of Object.entries(v)) document.querySelector(`#corporate_book_${id}`).value = val; }, values);
      await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('[name="corporate_book_settings_submit"]').click())]);
      return reloadUntil(settingsUrl, async () => {
        for (const [id, val] of Object.entries(expected)) if (await field(id) !== val) return false;
        return true;
      });
    };
    const hasFile = (body, file) => body.replace(/\\\//g, '/').includes(file);
    const visit = async (user) => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      p.setDefaultTimeout(90000);
      if (user) {
        await p.goto(`${BASE}/wp-login.php`);
        await p.fill('#user_login', user);
        await p.fill('#user_pass', 'password');
        await Promise.all([p.waitForNavigation(), p.click('#wp-submit')]);
      }
      const res = await p.goto(`${BASE}/?pagename=book-test`);
      return { ctx, p, res, body: await res.text() };
    };
    // Waits for the book, then tries to turn past the last preview page.
    const pastEnd = (p) => p.evaluate(async () => {
      for (let i = 0; i < 60; i++) {
        const app = window.jQuery('._df_book').data('df-app');
        if (app && app.pageCount) {
          await new Promise((r) => setTimeout(r, 1500));
          app.next();
          return;
        }
        await new Promise((r) => setTimeout(r, 500));
      }
    });
    const setPrint = async (url, values) => {
      for (let i = 0; i < 3; i++) {
        await page.goto(url);
        await page.evaluate((v) => { for (const [k, val] of Object.entries(v)) document.querySelector(`#corporate_book_${k}`).value = val; }, values);
        await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('#publish').click())]).catch(() => {});
        await page.goto(url);
        if (await page.$eval('#corporate_book_print_price', (e) => e.value).catch(() => '') === values.print_price) return true;
      }
      return false;
    };
    const editLink = async (title) => {
      await page.goto(`${BASE}/wp-admin/edit.php?post_type=corporate_book`);
      return page.locator('a.row-title', { hasText: new RegExp(`^${title}$`) }).first().getAttribute('href');
    };
    const lastMail = () => { try { return fs.readFileSync(path.join(fixtures, 'mail.txt'), 'utf8'); } catch (e) { return ''; } };
    await PARTS[PART]({ browser, page, fixtures, check, jsErrors, missingAssets, seen, settingsUrl, field, reloadUntil, saveSettings, hasFile, visit, pastEnd, setPrint, editLink, lastMail });
  } catch (e) {
    check(false, e.message);
  } finally {
    if (browser) await browser.close();
    process.kill(-wp.pid); // npx starts the server as a child, so stop the whole process group
  }
  if (failed.length) {
    console.log(serverLog.slice(-1500));
    process.exit(1);
  }
}

// Every part has its own site, so they can run side by side: one per two processors, or pages start to time out.
async function runAll() {
  const started = Date.now();
  const waiting = [...NAMES].sort((a, b) => ['reading', 'shop', 'accounts', 'access', 'book3d'].indexOf(a) - ['reading', 'shop', 'accounts', 'access', 'book3d'].indexOf(b));
  const totals = { PASS: 0, FAIL: 0 };
  const worker = async () => {
    for (let name = waiting.shift(); name; name = waiting.shift()) {
      const out = await new Promise((done) => {
        let text = '';
        const child = spawn(process.execPath, [__filename, name], { stdio: ['ignore', 'pipe', 'pipe'] });
        child.stdout.on('data', (d) => { text += d; });
        child.stderr.on('data', (d) => { text += d; });
        child.on('close', (code) => done(code && !/^FAIL/m.test(text) ? `${text}\nFAIL ${name} stopped with code ${code}\n` : text));
      });
      totals.PASS += (out.match(/^PASS/gm) || []).length;
      totals.FAIL += (out.match(/^FAIL/gm) || []).length;
      console.log(`== ${name}\n${out}`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(os.cpus().length / 2)) }, worker));
  console.log(`== ${totals.PASS} passed, ${totals.FAIL} failed in ${Math.round((Date.now() - started) / 60000)} minutes`);
  process.exit(totals.FAIL ? 1 : 0);
}

if (!PART) runAll();
else if (PARTS[PART]) runPart();
else { console.error(`No part called ${PART}: ${NAMES.join(', ')}`); process.exit(1); }

