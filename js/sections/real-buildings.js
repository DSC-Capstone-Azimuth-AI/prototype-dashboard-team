/* Real measurements in the original Buildings directory/profile components. */
(function () {
  'use strict';
  const DC = window.DC, H = DC.history, S = H.session, el = DC.el, model = DC.chronosBuildings;
  const fmt = v => v === null ? 'Unavailable' : DC.fmt.kw(v);
  const redraw = () => DC.setState({});
  const prefix = 'derconnect:';
  let searchText = '', researchOpen = false;
  const isRoute = id => typeof id === 'string' && id.startsWith(prefix) && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(id.slice(prefix.length));
  const href = meter => '#buildings/' + encodeURIComponent(prefix + meter);
  function entries() {
    // Schema 1.0 contains facility types, not verified building identities/topology.
    // Group phases/months by stable meter ID; never infer buildings or sum channels.
    const groups = new Map();
    for (const d of S.products) {
      if (!groups.has(d.meter_id)) groups.set(d.meter_id, []);
      groups.get(d.meter_id).push(d);
    }
    for (const meter of model.bundle?.meters || []) if (!groups.has(meter)) groups.set(meter, []);
    return Array.from(groups, ([id, products]) => ({ id, name: id, products }));
  }
  function product(entry) {
    return entry.products.find(d => d.channel === S.selected?.channel) || entry.products[0];
  }
  const rowsFor = d => H.select(d, S.from, S.to);
  function panel(title, sub, id, span) {
    const c = DC.ui.card(title, sub, span ? { span } : {});
    if (id) c.card.id = id;
    return c;
  }
  function unavailable(c, text) { c.body.append(el('p', { class: 'empty', text })); return c; }
  function powerChart(node, records, d, options = {}) {
    if (!records.length) { node.append(el('p', { class: 'empty', text: 'No intervals match these campus dates.' })); return; }
    const origin = H.timestamp(records[0].timestamp_utc), step = d.aggregation_minutes * 60000;
    const reduced = options.daily ? records : H.catalog.plotRecords(records, Math.ceil(node.clientWidth || 700));
    const tickCount = Math.min(records.length, (node.clientWidth || 700) < 450 ? 3 : 5);
    DC.charts.timeSeries(node, {
      t0: 0, t1: records.length, height: options.height || 300,
      samples: reduced.map((r, i) => options.daily ? i : (H.timestamp(r.timestamp_utc) - origin) / step),
      xTicks: Array.from({ length: tickCount }, (_, i) => Math.round((records.length - 1) * i / Math.max(1, tickCount - 1))),
      series: [{ get: i => records[i]?.quality === 'ok' ? records[i][options.field || 'mean_kw'] : null, color: DC.css('--actual'), width: 2 }],
      xFormat: i => H.axisStamp(records[Math.min(i, records.length - 1)].timestamp_utc)[options.daily || records.length * d.aggregation_minutes > 1440 ? 0 : 1],
      tooltip: i => { const r = records[i]; return r && { title: H.stamp(r.timestamp_utc), rows: [
        { label: options.field === 'max_kw' ? 'Observed sample maximum' : 'Observed phase mean', value: fmt(r[options.field || 'mean_kw']), color: DC.css('--actual') },
        { label: 'Quality / valid slots', value: `${r.quality} · ${r.valid_observations}/${r.expected_slots}` },
      ], note: `${d.channel} · kW · ${d.aggregation_minutes}-minute UTC bins · America/Los_Angeles` }; },
    });
  }
  function dailyChart(c, d, rows) {
    const profile = H.profile(d, rows), node = el('div', { class: 'chart', id: 'buildings-history-profile' });
    if (!profile.available) { unavailable(c, 'Insufficient daily-profile support: at least 23 elapsed hours and 18 local hours with 80% supporting slots are required.'); return; }
    c.body.append(node);
    requestAnimationFrame(() => { if (!node.isConnected) return;
      DC.charts.timeSeries(node, { t0: 0, t1: 24, relativeTo: 0, height: 260,
        series: [{ get: h => profile.hours[h].mean, color: DC.css('--actual'), width: 2 }],
        tooltip: h => ({ title: `${h}:00 campus time`, rows: [{ label: 'Observed mean', value: fmt(profile.hours[h].mean) }, { label: 'Supporting slots', value: `${profile.hours[h].valid}/${profile.hours[h].expected}` }] }),
      });
      DC.$$('text', node).forEach(tx => { const match = tx.textContent.match(/^\+(\d+) h$/); if (match) tx.textContent = match[1].padStart(2, '0') + ':00'; else if (tx.textContent === 'onset') tx.textContent = '00:00'; });
    });
  }
  function advanced() {
    const root = el('div', { class: 'buildings-management' });
    const sources = S.products.flatMap(d => d.source_exports).filter(d => d.records.length);
    const first = sources.length ? sources.reduce((a, d) => a < d.start_utc ? a : d.start_utc, sources[0].start_utc) : '';
    const last = sources.length ? sources.reduce((a, d) => a > d.records.at(-1).timestamp_utc ? a : d.records.at(-1).timestamp_utc, sources[0].records.at(-1).timestamp_utc) : '';
    if (first && !S.from && !S.to) S.scope(H.localDay(first), H.localDay(last));
    root.append(el('a', { class: 'btn', href: DC.sectionHref('historical'), text: 'Manage measurement exports' }));
    const dates = el('div', { class: 'buildings-date-range' });
    for (const [label, key, value] of [['Phase data from', 'from', S.from], ['Phase data to', 'to', S.to]]) dates.append(el('label', { class: 'filter' }, el('span', { text: label }), el('input', { type: 'date', id: 'buildings-history-' + key, value, disabled: !first,
      onchange: evt => { S.scope(key === 'from' ? evt.target.value : S.from, key === 'to' ? evt.target.value : S.to); redraw(); } })));
    root.append(dates, el('div', { class: 'buildings-control-actions' }, el('button', { type: 'button', class: 'btn', text: 'Full phase range', disabled: !first, onclick: () => {
      S.scope(H.localDay(first), H.localDay(last)); redraw();
    } })));
    model.fallback(root);
    return el('details', { class: 'disclosure', id: 'buildings-data-management' },
      el('summary', { text: 'Advanced data management' }), root);
  }
  function research(root, list) {
    const grid = el('div', { class: 'grid cols-12' }); root.append(grid);
    const all = list.filter(entry => entry.products.length).map(entry => ({ entry, d: product(entry) }));
    const d = S.selected || all[0]?.d;
    const mean = panel('Electricity consumption', 'Energy unavailable; compare observed mean phase power in kW', null, 4);
    const chart = el('div', { class: 'chart', id: 'buildings-history-comparison' }); mean.body.append(chart);
    const peers = all.filter(p => p.d.channel === d?.channel).map(p => ({ ...p, summary: H.summarize(rowsFor(p.d)) })).filter(p => p.summary.mean !== null);
    requestAnimationFrame(() => { if (chart.isConnected) DC.charts.hbar(chart, { labelW: 150, valueW: 78, items: peers.map(p => ({ label: p.entry.name, value: Math.abs(p.summary.mean), display: fmt(p.summary.mean), color: DC.css('--seq-4'), onClick: () => DC.navigate('buildings', prefix + p.entry.id) })) }); });
    mean.body.append(el('p', { class: 'card-foot', text: 'Same phase only; each meter uses its own available support. Bars show magnitude and labels retain signs. No energy or combined total is inferred.' }));
    const missing = (title, span, text = 'Unavailable — anomaly detection is not connected for these measurements.') => unavailable(panel(title, '', null, span), text).card;
    const historical = missing('Historical demand pattern: deviation from expected', 6, 'Unavailable — no forecast or expected-demand baseline is supplied.');
    const daily = panel('Typical daily profile', 'Observed mean phase power by campus hour; no clean-history baseline', null, 6);
    const peak = panel('Peak demand analysis', 'Daily maximum observed sample in usable bins; no operating threshold', null, 6);
    if (d) {
      const rows = rowsFor(d); dailyChart(daily, d, rows);
      const days = new Map();
      for (const r of rows) { const day = H.localDay(r.timestamp_utc); if (!days.has(day)) days.set(day, { ...r, max_kw: null, quality: 'missing' }); if (r.quality === 'ok' && (days.get(day).max_kw === null || r.max_kw > days.get(day).max_kw)) days.set(day, r); }
      const node = el('div', { class: 'chart' }); peak.body.append(node);
      requestAnimationFrame(() => { if (node.isConnected) powerChart(node, Array.from(days.values()), d, { daily: true, field: 'max_kw', height: 240 }); });
    } else { unavailable(daily, 'No exports loaded.'); unavailable(peak, 'No exports loaded.'); }
    for (const [title, cards, open] of [
      ['Building comparisons & sub-grid health', [mean.card, missing('Anomaly frequency', 4), missing('Estimated excess energy', 4), missing('Building-level anomaly frequency & severity', 6), missing('Sub-grid health', 6, 'Unavailable — verified building and feeder relationships are not supplied; no meter totals are inferred.')], true],
      ['Historical patterns', [historical, daily.card], false], ['Peak demand', [peak.card], false],
      ['Load decomposition', [missing('Load decomposition', 6, 'Unavailable — no validated decomposition or clean-history reference is supplied.')], false],
      ['Solar & measurement availability', [missing('Solar generation context', 6, 'Unavailable — no verified PV association, weather or irradiance context is supplied.'), missing('Power quality', 6, 'Unavailable — these exports contain active power, not voltage or frequency.')], false],
    ]) grid.append(el('details', { class: 'disclosure span-12 analysis-group', open }, el('summary', { text: title }), el('div', { class: 'grid cols-12' }, cards)));
  }
  let evidenceFilter = 'all', directorySort = 'meter';
  const trendHours = 7 * 24;
  function comparisonRows(list) {
    const hour = DC.chronos2.HOUR;
    const scopes = list.map(entry => model.full(entry.id));
    const last = scopes.reduce((end, scope) => Math.max(end, scope?.rows.at(-1)?.time ?? -Infinity), -Infinity);
    const start = last - (trendHours - 1) * hour;
    let min = 0, max = 0;
    const meters = list.map((entry, i) => {
      const scope = scopes[i];
      const hours = Array(trendHours).fill(null);
      for (const row of scope?.rows || []) {
        if (row.time < start || row.filled !== false || !Number.isFinite(row.actual)) continue;
        hours[(row.time - start) / hour] = row.actual;
      }
      const values = hours.filter(Number.isFinite);
      for (const power of values) { min = Math.min(min, power); max = Math.max(max, power); }
      const mean = values.length ? values.reduce((sum, power) => sum + power, 0) / values.length : null;
      const candidates = scope?.scoredHours && !scope.skipped.events ? scope.events.length : null;
      const review = scope ? DC.realReview.progress(model.bundle.reviewIdentity, scope.events) : null;
      return { entry, scope, hours, mean, samples: values.length, candidates, review };
    });
    return { meters, start, last, min, max };
  }

  function powerTrace(meter, min, max) {
    if (!meter.samples) return el('span', { class: 'muted', text: 'No measured hours' });
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 176 32');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('meter-trace');
    const baseline = document.createElementNS(ns, 'line');
    const y = value => 29 - 26 * (value - min) / (max - min || 1);
    baseline.setAttribute('x1', '2'); baseline.setAttribute('x2', '174');
    baseline.setAttribute('y1', y(0)); baseline.setAttribute('y2', y(0));
    svg.append(baseline);
    const path = document.createElementNS(ns, 'path');
    let trace = '';
    meter.hours.forEach((value, index) => {
      if (value === null) return;
      const x = (2 + 172 * index / (trendHours - 1)).toFixed(2);
      const point = x + ',' + y(value).toFixed(2);
      const begins = meter.hours[index - 1] == null;
      trace += (begins ? 'M' : 'L') + point;
      if (begins && meter.hours[index + 1] == null) trace += 'l0,0';
    });
    path.setAttribute('d', trace);
    svg.append(path);
    return svg;
  }

  function directory(root, list) {
    const { meters, start, last, min, max } = comparisonRows(list);
    const rows = el('tbody');
    const table = el('table', { class: 'asset-table meter-directory', 'aria-label': 'DERCONNECT meter directory', 'aria-describedby': 'meter-directory-period' },
      el('thead', {}, el('tr', {}, ['Meter', 'Measured hourly power', 'Mean power', 'Candidates', 'Reviewed here'].map(text => el('th', { text, scope: 'col' })))), rows);
    const search = el('input', { type: 'search', id: 'buildings-meter-search', placeholder: 'Search meter ID or facility type', 'aria-label': 'Search meters', value: searchText });
    const filter = el('select', { id: 'meter-evidence-filter', 'aria-label': 'Meter evidence availability' },
      [['all', 'All evidence'], ['model', 'Model run'], ['phase', 'Loaded phases']].map(([value, text]) =>
        el('option', { value, text, selected: value === evidenceFilter })));
    const sort = el('select', { 'aria-label': 'Sort meters' },
      [['meter', 'Sort by meter ID'], ['mean', 'Highest mean'], ['candidates', 'Most candidates']].map(([value, text]) =>
        el('option', { value, text, selected: value === directorySort })));
    function draw() {
      DC.clear(rows);
      const query = search.value.trim().toLowerCase();
      const ordered = meters.slice().sort((a, b) => {
        const key = sort.value;
        if (key !== 'meter' && a[key] !== b[key]) {
          if (a[key] === null) return 1;
          if (b[key] === null) return -1;
          return b[key] - a[key];
        }
        return a.entry.id.localeCompare(b.entry.id, 'en', { numeric: true });
      });
      for (const meter of ordered) {
        const { entry, scope, mean, samples, candidates, review } = meter;
        const d = product(entry);
        const facility = d?.facility_type || '';
        if (!(entry.id + ' ' + facility).toLowerCase().includes(query)) continue;
        if ((filter.value === 'model' && !scope) || (filter.value === 'phase' && !d)) continue;
        const summary = d && H.summarize(rowsFor(d));
        const phase = !d ? 'No exports loaded' :
          entry.products.length + ' loaded · ' + DC.fmt.pct(summary.coverage, 1) + ' coverage' +
          (d.measurement_kind === 'synthetic_fixture' ? ' · Synthetic fixture' : '');
        rows.append(el('tr', { 'data-real-meter': entry.id },
          el('th', { scope: 'row' }, el('a', { href: href(entry.id), text: entry.id }),
            facility ? el('span', { class: 'meter-row-context', text: facility }) : null,
            d ? el('span', { class: 'meter-row-context', text: phase }) : null),
          el('td', { class: 'meter-trend' }, powerTrace(meter, min, max),
            samples ? el('span', { class: 'meter-row-context', text: samples + ' / ' + trendHours + ' measured hours' }) : null),
          el('td', { class: 'num', 'data-meter-mean': mean, text: fmt(mean) }),
          el('td', { class: 'num', 'data-meter-candidates': candidates, text: candidates === null ? '—' : DC.fmt.int(candidates) }),
          el('td', { class: 'num', text: candidates && !review.unavailable ? review.reviewed + ' / ' + review.total : '—',
            title: review?.unavailable ? 'Some saved review statuses are unavailable' : 'Saved as Reviewed in this browser' })));
      }
      if (!rows.children.length) rows.append(el('tr', {}, el('td', { colspan: 5, class: 'empty',
        id: list.length ? 'buildings-history-search-empty' : 'buildings-history-empty',
        text: list.length ? 'No meters match the search and evidence filter.' : 'Meter profiles appear when a model run or phase export is loaded.' })));
    }
    search.addEventListener('input', () => { searchText = search.value; draw(); });
    filter.addEventListener('change', () => { evidenceFilter = filter.value; draw(); });
    sort.addEventListener('change', () => { directorySort = sort.value; draw(); });
    const phaseCount = list.filter(entry => entry.products.length).length;
    root.append(el('div', { class: 'asset-controls meter-directory-controls' }, search, filter, sort,
      el('a', { class: 'btn', href: DC.sectionHref('historical'), text: 'Manage measurements' })),
      el('div', { class: 'meter-comparison-period', id: 'meter-directory-period' },
        el('strong', { text: 'Power comparison' }),
        el('span', { text: Number.isFinite(last) ? H.stamp(start) + ' → ' + H.stamp(last) + ' · Shared ' +
          DC.fmt.kw(min) + ' to ' + DC.fmt.kw(max) + ' scale' : 'Hourly model-run measurements are unavailable.' }),
        el('span', { text: 'Measured A+B+C only. Gaps exclude missing or interpolated hours. Candidates and reviews cover the full detection run.' })),
      el('p', { class: 'muted meter-scroll-note', text: 'Scroll the table for candidate and review counts.' }),
      el('div', { class: 'table-wrap meter-directory-wrap', tabindex: '0', role: 'region', 'aria-label': 'Scrollable meter comparison' }, table),
      el('p', { class: 'muted meter-directory-note', text: phaseCount + ' of ' + list.length + ' meters have loaded phase exports. Facility details appear where supplied. Review progress is local to this browser.' }));
    draw();
    if (!S.products.length) return;
    const details = el('details', { class: 'disclosure', open: researchOpen }, el('summary', { text: 'Advanced building & sub-grid analysis' }), el('div'));
    details.addEventListener('toggle', () => { if (!details.isConnected) return; researchOpen = details.open; if (details.open && !details.lastChild.children.length) research(details.lastChild, list); });
    root.append(details); if (researchOpen) research(details.lastChild, list);
  }
  function profile(root, entry) {
    root.prepend(el('nav', { class: 'breadcrumbs', 'aria-label': 'Breadcrumbs' }, el('a', { href: '#buildings', text: '← All meters' })));
    const provenance = model.append(root, entry.id);
    const d = product(entry);
    if (!d) {
      root.append(el('p', { class: 'empty' }, 'No phase measurements loaded for this meter. ', el('a', { href: DC.sectionHref('historical'), text: 'Manage measurements' })));
      if (provenance) root.append(provenance);
      return;
    }
    if (S.selected !== d) S.select(d.meter_id + '/' + d.channel);
    const rows = rowsFor(d), summary = H.summarize(rows);
    const phase = el('section', { class: 'buildings-phase', 'aria-labelledby': 'buildings-phase-title' },
      el('h3', { id: 'buildings-phase-title', text: 'Additional phase measurements' }));
    phase.append(el('p', { class: 'muted', id: 'buildings-history-kind', text: d.measurement_kind === 'synthetic_fixture' ? 'Synthetic test fixtures.' : 'Historical phase measurements. Signs and calibration remain unverified.' }),
      el('p', { class: 'muted', id: 'buildings-history-available', text: `${d.meter_id} · ${d.channel} · kW · ${d.aggregation_minutes}-minute bins · America/Los_Angeles (PST/PDT). Facility classification: ${d.facility_type || 'unavailable'}. Building and sub-grid identity unavailable.` }));
    const demand = panel('Observed phase power', `${d.meter_id} · ${d.channel} · kW`, 'building-demand');
    demand.body.append(el('p', { class: 'demand-summary' }, 'Average observed power: ', el('span', { 'data-buildings-history-fact': 'Average observed power', text: fmt(summary.mean) }), ` · Peak observed sample: ${fmt(summary.peak)}.`));
    const node = el('div', { class: 'chart history-chart', id: 'buildings-history-chart' }); demand.body.append(node, DC.ui.legend([{ kind: 'line', color: DC.css('--actual'), label: 'Actual' }])); phase.append(demand.card);
    if (!rows.length) node.append(el('p', { class: 'empty', id: 'buildings-history-empty-range', text: 'No intervals match these campus dates. Check date order or choose Full phase range in Advanced data management.' }));
    else requestAnimationFrame(() => { if (node.isConnected) DC.sections.historical.chart(node, rows, false, d); });
    const history = panel('Historical comparison', 'Daily demand profile from observed power; clean-history comparison unavailable');
    dailyChart(history, d, rows); history.body.append(el('p', { class: 'card-foot', text: 'Sample-weighted mean by campus hour; repeated DST hours retain their support. Missing/rejected bins remain gaps. No clean-history baseline is inferred.' })); phase.append(history.card);
    const meters = panel('Phase coverage', 'Loaded measurements for this meter');
    meters.body.append(DC.ui.segmented(entry.products.map(p => [p.channel, p.channel]), d.channel, channel => { S.select(entry.id + '/' + channel); redraw(); }, 'Measurement channel'));
    meters.body.append(el('p', { id: 'buildings-history-quality', text: `${summary.usable} usable / ${summary.unavailable} unavailable intervals · ${summary.valid}/${summary.expected} valid slots. ` + Object.entries(summary.reasons).map(([reason, n]) => `${reason}: ${n}`).join(' · ') }),
      el('p', { text: `${d.catalog.conflicting_bins} conflicting overlap bins withheld; identical bins count once. No energy calculation. Peak is the maximum sample in usable bins, not billing demand.` }),
      el('p', { text: 'Loaded ranges (end exclusive): ' + d.source_exports.map(s => `[${H.stamp(s.start_utc)}, ${H.stamp(s.end_utc)})`).join('; ') }));
    const compareMeters = S.products.filter(p => p.channel === d.channel).length > 1;
    if (compareMeters || entry.products.length > 1) meters.tools.append(el('button', { type: 'button', class: 'btn action-link',
      id: 'buildings-history-compare', text: 'Compare synchronized measurements', onclick: () => {
        DC.historyComparison.useSharedSelection(compareMeters ? 'meters' : 'phases');
        S.requestComparison(); DC.navigate('historical');
      } }));
    meters.body.append(el('a', { class: 'action-link', href: DC.sectionHref('historical'), text: 'Manage measurements' }), el('details', { class: 'disclosure' }, el('summary', { text: 'Source and transformation provenance' }), el('pre', { class: 'technical-json', text: JSON.stringify(d.provenance, null, 2) })));
    phase.append(meters.card);
    root.append(phase);
    if (provenance) root.append(provenance);
  }
  function render(root) {
    model.start();
    const list = entries(), id = isRoute(DC.state.routeId) ? DC.state.routeId.slice(prefix.length) : null, entry = list.find(e => e.id === id);
    const scope = entry && model.full(entry.id);
    root.append(el('div', { class: 'section-head' },
      el('h2', { id: 'h-buildings', text: entry ? 'Meter ' + entry.name : 'Buildings & Meters' }),
      el('p', { text: scope ? 'DERCONNECT · Chronos-2 hourly total active power · ' + model.period(scope) : entry ?
        'DERCONNECT · Historical phase power' : 'Compare recorded power across meters and open a profile for detailed evidence.' })));
    model.notice(root);
    // Initialize the shared phase dates before rendering phase cards and charts.
    const management = advanced();
    if (entry) profile(root, entry);
    else if (id) root.append(el('p', { class: 'empty', text: 'This meter has no available model run or loaded phase export.' }),
      el('a', { href: '#buildings', text: 'Back to all meters' }));
    else directory(root, list);
    root.append(management);
  }
  DC.realBuildings = { render, entries, isRoute };
})();
