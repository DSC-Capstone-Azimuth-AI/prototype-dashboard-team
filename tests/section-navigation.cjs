/* Route separation, focus and responsive navigation. Serve the static dashboard first. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.DASHBOARD_URL || 'http://127.0.0.1:8000';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const primary = name => page.locator('#workspace-nav [data-section="' + name + '"]');
    const research = name => page.locator('.research-nav [data-research="' + name + '"]');
    const active = async (section, source, id = null, focusMain = true) => {
      await page.waitForFunction(({ section, source, id }) => DC.state.section === section &&
        DC.state.routeId === id && DC.history.session.source === source &&
        document.querySelector('.section.active')?.id === 'sec-' + section, { section, source, id });
      assert.equal(await page.locator('.section.active').count(), 1);
      assert.equal(await page.locator('#workspace-nav [aria-current="page"]').count(), 1);
      if (focusMain) assert.equal(await page.evaluate(() => document.activeElement.id), 'main-content');
    };

    await page.goto(base);
    await active('overview', 'historical', null, false);
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    assert.equal(await skip.evaluate(node => node === document.activeElement && getComputedStyle(node).outlineStyle === 'solid'), true);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main-content');
    await page.locator('#overview-primary-power svg').waitFor();
    assert.equal(await primary('historical').count(), 0);
    await page.selectOption('#f-meter', 'E2451');
    await primary('research').click();
    await active('overview', 'synthetic');
    await page.selectOption('#f-building', 'LIB');
    await research('buildings').click();
    await active('buildings', 'synthetic');
    await page.locator('[data-demo-building="LIB"] a').click();
    await active('buildings', 'synthetic', 'LIB');
    const dates = await page.evaluate(() => [DC.time.isoDate(DC.META.n - 14 * 24), DC.time.isoDate(DC.META.n - 1)]);
    await page.locator('#buildings-prototype-from').fill(dates[0]);
    await page.locator('#buildings-prototype-to').fill(dates[1]);
    const scope = await page.evaluate(() => [DC.state.t0, DC.state.t1, DC.state.detector]);
    const preview = await page.locator('#building-anomalies a[href^="#research/investigate/"]').evaluateAll(nodes => nodes.map(node => node.hash.split('/').at(-1)));
    assert(preview.length > 0 && preview.length <= 6);
    assert.equal(await page.evaluate(ids => {
      const open = ids.map(id => DC.isOpen(DC.eventById(id)));
      return open.every((flag, index) => flag || !open.slice(index + 1).some(Boolean));
    }, preview), true);
    await page.getByRole('link', { name: 'Review all building events' }).click();
    await active('investigate', 'synthetic');
    assert.equal(await page.locator('#f-building').inputValue(), 'LIB');
    assert.deepEqual(await page.evaluate(() => [DC.state.t0, DC.state.t1, DC.state.detector]), scope);
    await page.goBack(); await active('buildings', 'synthetic', 'LIB');
    await page.goForward(); await active('investigate', 'synthetic');
    await page.locator('#sec-investigate tr[data-id]').first().locator('a').click();
    await page.locator('#event-detail svg').first().waitFor();
    await page.getByLabel('Investigation notes').fill('Draft retained during local status update.');
    await page.getByLabel('Investigation status', { exact: true }).selectOption('investigating');
    assert.equal(await page.getByLabel('Investigation notes').inputValue(), 'Draft retained during local status update.');
    await research('models').click();
    await active('models', 'synthetic');
    assert.equal(await page.locator('[data-detection-summary] tbody tr').count(), 4);
    await page.getByText('Calibration & additional metrics', { exact: true }).click();
    const calibration = await page.locator('[data-detection-settings] tbody tr').evaluateAll(rows => rows.map(row => [...row.cells].slice(2).map(cell => cell.textContent)));
    assert.deepEqual(calibration, await page.evaluate(() => DC.D.detectors.map(d => {
      const e = DC.D.evaluation[d.id];
      return [e.normal.false_alerts_per_1000.toFixed(1), e.auprc == null ? '—' : e.auprc.toFixed(2), `${e.coverage_80.toFixed(2)} / ${e.coverage_98.toFixed(2)}`];
    })));
    await primary('overview').click();
    await active('overview', 'historical');
    assert.equal(await page.locator('#f-meter').inputValue(), 'E2451');
    await primary('research').click();
    await active('overview', 'synthetic');
    assert.equal(await page.locator('#f-building').inputValue(), 'LIB');

    await primary('investigate').click();
    await active('investigate', 'historical');
    await page.selectOption('#f-meter', 'all');
    await page.selectOption('#real-investigate-calendar-filter', 'calendar');
    const rows = page.locator('#real-investigate-log-table tbody tr');
    assert.equal(await rows.count(), 12);
    const first = rows.filter({ has: page.locator('a[href$="E2451-020"]') });
    await first.getByRole('link').click();
    await page.locator('#real-score-chart svg').waitFor();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.waitForFunction(() => DC.chronos2.session.state.selected === 'chronos2-ft-5k-E3510-012');
    // Selection updates before hash navigation renders and moves focus.
    await page.locator('#real-event-detail').getByText('chronos2-ft-5k-E3510-012', { exact: true }).waitFor();

    await page.setViewportSize({ width: 390, height: 844 });
    const menu = page.getByRole('button', { name: 'Menu' });
    await menu.press('Enter');
    assert.equal(await menu.getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    assert.equal(await menu.evaluate(node => node === document.activeElement), true);
    await menu.click();
    await primary('buildings').click();
    await active('buildings', 'historical');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    await page.getByRole('link', { name: 'Manage measurements', exact: true }).click();
    await active('historical', 'historical');
    assert.equal(await primary('buildings').getAttribute('aria-current'), 'page');
    await page.goto(base + '/#historical');
    await page.locator('#history-file').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
    console.log('PASS operations and research routing, source-specific scope, focus, draft, calibration, mobile menu, and historical alias.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
