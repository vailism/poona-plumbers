const { chromium } = require('playwright-core');
const { mkdirSync, readFileSync } = require('node:fs');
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
  if (width === 360) {
    await page.locator('.mobile-menu-btn').click();
    await page.locator('#mobNavServices').click();
    assert.equal(await page.locator('.mobile-menu-btn').getAttribute('aria-expanded'), 'false');
  }
  await page.locator('#modeEmergencyBtn').click();
  assert.equal(await page.locator('#servicesGrid [data-id]:visible').count(), 1);
  await page.locator('#modeStandardBtn').click();
  await page.locator('.category-pill[data-category="tap"]').click();
  await page.locator('#resetFilter').click();
  await page.locator('#heroSearchInput').fill('basin');
  await page.locator('.autocomplete-item').first().click();
  await page.locator('#serviceDetailModal .close-modal-btn').click();
  await page.locator('#resetFilter').click();
  await page.evaluate(() => openRateCardModal());
  await page.locator('.rate-tab-btn[data-cat="tank"]').click();
  await page.locator('#rateCardSearchInput').fill('float');
  assert.equal(await page.locator('.rate-row-item').count(), 1);
  await page.keyboard.press('Escape');
  const toggle = width === 360 ? '#mobileNavDrawer .lang-toggle-pill' : '#langToggleBtn';
  if (width === 360) await page.locator('.mobile-menu-btn').click();
  await page.locator(toggle).click();
  assert.equal(await page.locator('html').getAttribute('lang'), 'mr');
  await page.locator(toggle).click();
  if (width === 360) await page.locator('.mobile-menu-btn').click();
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
  // Compact visual proofs in the job log accompany the full-resolution artifact.
  for (const names of [['home', 'services', 'work'], ['calculator', 'visit', 'review', 'handoff']]) {
    const frames = names.map(name => readFileSync('screenshots/' + width + '-' + name + '.png').toString('base64'));
    const preview = await page.evaluate(async frames => {
      const canvas = document.createElement('canvas');
      const images = await Promise.all(frames.map(src => new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.src = 'data:image/png;base64,' + src;
      })));
      const thumbWidth = Math.min(480, images[0].width);
      const thumbHeight = Math.round(thumbWidth * images[0].height / images[0].width);
      canvas.width = images.length * thumbWidth;
      canvas.height = thumbHeight;
      images.forEach((img, i) => canvas.getContext('2d').drawImage(img, i * thumbWidth, 0, thumbWidth, thumbHeight));
      return canvas.toDataURL('image/jpeg', .64).split(',')[1];
    }, frames);
    const key = width + '-' + names[0];
    for (const chunk of preview.match(/.{1,2000}/g)) console.log('VISUAL ' + key + ' ' + chunk);
  }
  await context.close();
}

(async () => {
  mkdirSync('screenshots', {recursive: true});
  const browser = await chromium.launch({executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox']});
  try {
    const live = await browser.newPage();
    try {
      const response = await live.goto('https://poonaplumber.com/', {waitUntil: 'domcontentloaded', timeout: 12000});
      console.log('Live reference', response.status(), await live.title(), await live.locator('h1').allTextContents());
      await live.screenshot({path: 'screenshots/live-reference.png', timeout: 5000});
      const picture = await live.screenshot({type:'jpeg',quality:35,timeout:5000});
      for (const chunk of picture.toString('base64').match(/.{1,2000}/g)) console.log('VISUAL live ' + chunk);
    } catch (error) {
      console.log('Live reference unavailable', error.message);
    } finally {
      await live.close();
    }
    for (const [width, height] of [[360,800], [820,1180], [1440,960]]) await review(browser, width, height);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
