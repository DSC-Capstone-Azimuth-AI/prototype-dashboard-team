/* Measurement consolidation and real/synthetic directory isolation using phase fixtures. */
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
    const go = async (hash, section) => {
      await page.evaluate(hash => { location.hash = hash; }, hash);
      await page.waitForFunction(section => DC.state.section === section && document.querySelector('.section.active')?.id === 'sec-' + section, section);
    };
    const measurements = () => go('#buildings/measurements', 'historical');
    const directory = () => go('#buildings', 'buildings');
    const openMeter = async id => {
      await directory();
      await page.locator('[data-real-meter="' + id + '"] a').click();
      await page.waitForFunction(id => DC.state.routeId === 'derconnect:' + id, id);
    };
    const upload = async (products, valid = true) => {
      await measurements();
      await page.locator('#history-file').setInputFiles(products.map((data, index) => ({
        name: 'phase-fixture-' + index + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
      })));
      await page.waitForFunction(() => !DC.history.session.loading);
      assert.equal(await page.locator('#history-error').isVisible(), !valid);
    };
    const phaseControls = async () => {
      const node = page.locator('#buildings-data-management');
      if (!(await node.evaluate(element => element.open))) await node.locator('summary').click();
    };
    await page.goto(base + '/#research/buildings');
    assert.equal(await page.locator('[data-demo-building]').count(), 8);
    const synthetic = await page.evaluate(() => JSON.stringify([DC.D, DC.D.events.map(e => [e.id, DC.statusStore.get(e.id), DC.statusStore.note(e.id)])]));
    await page.locator('[data-demo-building="LIB"] a').click();
    await page.locator('#building-demand svg').waitFor();
    const dates = await page.evaluate(() => [DC.time.isoDate(DC.state.t0 + 24), DC.time.isoDate(DC.state.t1 - 25), DC.state.t0, DC.state.t1]);
    await page.locator('#buildings-prototype-from').fill(dates[0]);
    await page.locator('#buildings-prototype-to').fill(dates[1]);
    assert.deepEqual(await page.evaluate(() => [DC.state.t0, DC.state.t1]), [dates[2] + 24, dates[3] - 24]);

    await directory();
    assert(await page.locator('#buildings-history-empty').isVisible());
    const a = fixture(), unknown = fixture({ meter: 'E9000', offset: 20 });
    unknown.facility_type = null;
    await upload([a, fixture({ phase: 'B', offset: 100 }), unknown]);
    await directory();
    assert.equal(await page.locator('[data-real-meter]').count(), 2);
    assert.match(await page.locator('[data-real-meter="E2451"]').textContent(), /2 loaded/);
    await page.getByRole('searchbox', { name: 'Search meters' }).fill('9000');
    assert.equal(await page.locator('[data-real-meter]').count(), 1);
    await page.getByRole('searchbox', { name: 'Search meters' }).clear();
    await openMeter('E2451');
    await page.locator('#buildings-history-chart svg').waitFor();
    assert.equal(await page.locator('#buildings-history-chart [data-history-gap]').count(), 2);
    assert.equal(await page.locator('#buildings-history-chart [data-history-line]').getAttribute('d').then(d => (d.match(/M/g) || []).length), 3);
    assert(await page.locator('#buildings-history-profile svg').isVisible());
    await phaseControls();
    await page.locator('#buildings-history-from').fill('2026-01-02');
    await page.locator('#buildings-history-to').fill('2026-01-02');
    await page.getByRole('button', { name: 'Active_Power_B', exact: true }).click();
    assert.match(await page.locator('[data-buildings-history-fact="Average observed power"]').textContent(), /106/);
    await openMeter('E9000');
    assert.match(await page.locator('#buildings-history-available').textContent(), /classification: unavailable/);
    assert.equal(await page.locator('[data-buildings-history-fact="Average observed power"]').textContent(), '26.5 kW');
    await measurements();
    assert.equal(await page.inputValue('#history-product'), 'E9000/Active_Power_A');
    assert.equal(await page.inputValue('#history-from'), '2026-01-02');
    await upload([fixture({ meter: 'E3020' })]);
    await upload([a]);
    const conflict = structuredClone(a);
    conflict.records[100].mean_kw += .5;
    await upload([conflict]);
    await openMeter('E2451');
    assert.match(await page.locator('#buildings-history-quality').textContent(), /export_conflict: 1/);
    await upload([{ ...a, display_unit: 'kWh' }], false);
    assert.equal(await page.evaluate(() => DC.history.session.products.length), 4);
    await openMeter('E2451');
    await page.getByRole('button', { name: 'Active_Power_A', exact: true }).click();
    await page.locator('#buildings-history-compare').click();
    await page.locator('[data-comparison-chart] svg').first().waitFor();
    assert.equal(await page.locator('[data-comparison-chart]').count(), 3);
    assert.equal(await page.inputValue('#comparison-from'), '2026-01-02');
    await page.locator('#comparison-cursor').press('End');
    await openMeter('E9000');
    await phaseControls();
    await page.locator('#buildings-history-from').fill('2027-01-01');
    assert(await page.locator('#buildings-history-empty-range').isVisible());
    await page.getByRole('button', { name: 'Full phase range', exact: true }).click();
    await directory();
    await page.getByText('Advanced building & sub-grid analysis', { exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('#sec-buildings .analysis-group').length === 5);
    await page.locator('#sec-buildings .analysis-group > summary').filter({ hasText: /^Peak demand$/ }).click();
    await page.locator('.analysis-group:has-text("Peak demand analysis") svg').waitFor();
    for (const width of [1440, 900, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await page.reload();
    await page.locator('#buildings-history-empty').waitFor();
    assert.equal(await page.evaluate(() => DC.history.session.products.length), 0);
    assert.equal(await page.evaluate(() => JSON.stringify([DC.D, DC.D.events.map(e => [e.id, DC.statusStore.get(e.id), DC.statusStore.note(e.id)])])), synthetic);
    assert.deepEqual(errors, []);
    console.log('PASS real/synthetic directories, shared loader, phase profile, overlaps, comparison, analysis, mobile, and reload.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
