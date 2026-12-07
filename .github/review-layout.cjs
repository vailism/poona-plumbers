const { chromium } = require('playwright-core');
const { mkdirSync } = require('node:fs');
const assert = require('node:assert/strict');

async function review(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', route => {
    if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue();
    return route.abort();
  });
  await context.addInitScript(() => { window.open = url => { window.reviewHandoff = url; }; });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:8080');
  await page.evaluate(() => document.fonts.ready);
  const capture = async (name, selector) => {
    if (selector) await page.locator(selector).evaluate(el => el.scrollIntoView({block: 'start', behavior: 'instant'}));
    await page.screenshot({path: 'screenshots/' + width + '-' + name + '.png', animations: 'disabled'});
  };
  await capture('home');
  await capture('services', '#popularServicesSection');
  await capture('calculator', '#calculatorSection');
  await capture('work', '#projectsSection');
  await page.locator('[data-id="wash-basin"] button[onclick*="selectAndBook"]').first().click();
  await capture('visit', '#bookingStep1');
  if (width === 360) await page.locator('.time-slot-btn').last().click();
  await page.locator('#bookingStep1 .btn-wizard-next').click();
  await capture('address', '#bookingStep2');
  await page.locator('#bookName').fill('Review Fixture');
  await page.locator('#bookPhone').fill('9000000000');
  await page.locator('#bookingStep2 .btn-wizard-next').click();
  await capture('review', '#bookingStep3');
  const schedule = await page.locator('#reviewSchedule').innerText();
  await page.locator('#bookingStep3 .btn-wizard-confirm').click();
  const url = new URL(await page.evaluate(() => window.reviewHandoff));
  assert.equal(url.origin + url.pathname, 'https://wa.me/917030009191');
  assert.ok(url.searchParams.get('text').includes(schedule));
  await capture('handoff', '#bookingSuccessCard');
  assert.deepEqual(errors, []);
  await context.close();
}

(async () => {
  mkdirSync('screenshots', {recursive: true});
  const browser = await chromium.launch({executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox']});
  try {
    for (const [width, height] of [[360,800], [820,1180], [1440,960]]) await review(browser, width, height);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
