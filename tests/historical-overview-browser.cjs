/* Historical landing fallback, shared phase scope, and explicit research separation. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fixture = require('./fixtures/history-comparison.cjs');
const base = process.env.DASHBOARD_URL || 'http://127.0.0.1:8000';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.route(url => url.pathname === '/', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(/<meta name="derconnect-chronos2"[^>]*>/, '') });
    });
    const go = async (hash, target) => {
      await page.evaluate(hash => { location.hash = hash; }, hash);
      await page.locator('.section.active ' + target).first().waitFor();
    };
    const overview = () => go('#overview', '#h-overview');
    const measures = () => go('#buildings/measurements', '#history-file');
    const upload = async (products, { clear = true, valid = true } = {}) => {
      await measures();
      if (clear && await page.locator('#history-clear').isEnabled()) await page.locator('#history-clear').click();
      await page.locator('#history-file').setInputFiles(products.map((data, index) => ({
        name: 'phase-fixture-' + index + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
      })));
      await page.waitForFunction(() => !DC.history.session.loading);
      assert.equal(await page.locator('#history-error').isVisible(), !valid);
    };
    await page.goto(base + '/#research');
    await page.selectOption('#f-building', 'ENG');
    const initial = await page.evaluate(() => JSON.stringify([DC.D, DC.state, DC.D.events.map(e => DC.statusStore.get(e.id))]));
    await overview();
    assert(await page.locator('#historical-overview-empty').isVisible());
    assert(await page.locator('#f-meter').isDisabled());
    assert(await page.locator('.research-nav').isHidden());
    assert.equal(await page.locator('#sec-overview .kpi').count(), 0);
    await page.getByRole('link', { name: 'Manage measurements', exact: true }).click();
    const a = fixture();
    await upload([a]);
    await overview();
    await page.locator('#overview-history-chart svg').waitFor();
    assert.match(await page.locator('#historical-overview-origin').textContent(), /Synthetic historical test fixture/);
    assert.equal(await page.locator('#overview-history-chart [data-history-gap]').count(), 2);
    assert.equal(await page.locator('#overview-history-chart [data-history-line]').getAttribute('d').then(d => (d.match(/M/g) || []).length), 3);
    assert.match(await page.locator('[data-overview-history-fact="Usable / unavailable intervals"]').textContent(), /190 \/ 2/);
    assert.match(await page.locator('#historical-overview-quality').textContent(), /missing: 1.*cadence collision: 1/);
    assert.match(await page.locator('#historical-detector-unavailable').textContent(), /Anomaly detection not connected/);
    await page.locator('#overview-history-from').fill('2026-01-02');
    await page.locator('#overview-history-to').fill('2026-01-02');
    await page.locator('#overview-history-detail').click();
    await page.locator('#buildings-history-chart svg').waitFor();
    assert.equal(await page.inputValue('#buildings-history-from'), '2026-01-02');
    await measures();
    assert.equal(await page.inputValue('#history-from'), '2026-01-02');
    await page.locator('#history-from').fill('2026-01-01');
    await overview();
    assert.equal(await page.inputValue('#overview-history-from'), '2026-01-01');
    await go('#research', '.kpi');
    assert.equal(await page.evaluate(() => JSON.stringify([DC.D, DC.state, DC.D.events.map(e => DC.statusStore.get(e.id))])), initial);

    await upload([a, fixture({ phase: 'B', offset: 100 })]);
    await overview();
    assert.equal(await page.locator('#overview-history-product option').count(), 2);
    await page.selectOption('#overview-history-product', 'E2451/Active_Power_B');
    assert.match(await page.locator('[data-overview-history-fact="Mean observed phase power"]').textContent(), /106/);
    await page.locator('#overview-history-compare').click();
    await page.locator('[data-comparison-chart] svg').first().waitFor();
    assert.equal(await page.locator('[data-comparison-chart]').count(), 2);
    await page.locator('#comparison-from').fill('2026-01-02');
    assert.equal(await page.inputValue('#history-from'), '');
    await upload([{ ...a, schema_version: 'invalid' }], { clear: false, valid: false });
    await overview();
    assert.equal(await page.inputValue('#overview-history-product'), 'E2451/Active_Power_B');
    assert.match(await page.locator('#historical-session-notice').textContent(), /Load failed/);

    for (const [start, date, bins] of [['2026-03-08T08:00:00Z', '2026-03-08', 92], ['2026-11-01T07:00:00Z', '2026-11-01', 100]]) {
      await upload([fixture({ start, bins, gaps: false })]);
      await overview();
      await page.locator('#overview-history-from').fill(date);
      await page.locator('#overview-history-to').fill(date);
      await page.waitForFunction(n => document.querySelectorAll('#overview-history-chart [data-history-point]').length === n, bins);
    }
    const empty = fixture();
    empty.records = [];
    await upload([empty]); await overview();
    assert(await page.locator('#historical-overview-empty-range').isVisible());
    const missing = fixture();
    missing.records.forEach(row => Object.assign(row, {
      quality: 'missing', mean_kw: null, min_kw: null, max_kw: null, valid_observations: 0,
      observed_slots: 0, collision_slots: 0, coverage: 0,
    }));
    await upload([missing]); await overview();
    assert.match(await page.locator('[data-overview-history-fact="Mean observed phase power"]').textContent(), /Unavailable/);
    assert.match(await page.locator('#historical-overview-scope').textContent(), /no usable observations/);
    await page.locator('#historical-overview-help summary').press('Enter');
    assert(await page.locator('#historical-overview-help').evaluate(node => node.open));
    await page.locator('#historical-overview-help summary').press('Space');
    assert.equal(await page.locator('#historical-overview-help').evaluate(node => node.open), false);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#theme-toggle').click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.reload();
    await page.locator('#historical-overview-empty').waitFor();
    assert.equal(await page.evaluate(() => DC.history.session.source), 'historical');
    assert.deepEqual(errors, []);
    console.log('PASS phase-only landing, catalog and comparison handoff, research isolation, DST, unavailable evidence, keyboard, mobile and reload.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
