/* Shared real-event controls and evidence in the existing Overview/Investigation shells. */
(function () {
  'use strict';
  const DC = window.DC, el = DC.el, A = DC.chronos2, S = A.session, H = DC.history;
  const redraw = () => DC.setState({});
  const kw = v => v == null ? 'Unavailable' : DC.fmt.kw(v);
  const score = DC.ui.rawNumber;
  const meterHref = meter => '#buildings/' + encodeURIComponent('derconnect:' + meter);
  const number2 = value => Number.isFinite(value) ? value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Unavailable';
  const power = value => Number.isFinite(value) ? number2(value) + ' kW' : 'Unavailable';
  const signedPower = value => !Number.isFinite(value) ? 'Unavailable' : (value > 0 ? '+' : '') +
    (value !== 0 && Math.abs(value) < 0.005 ? value.toExponential(2) : number2(value)) + ' kW';
  const directionText = delta => delta > 0 ? 'Above expected' : delta < 0 ? 'Below expected' : 'Matches expected';
  const fact = (label, value, fullValue = value, note = '') => el('div', { class: 'fact', 'data-fact': label },
    el('div', { class: 'k', text: label }), el('div', { class: 'v', text: value, title: String(fullValue) }),
    note ? el('div', { class: 'muted', text: note }) : null);
  function detectionDetails(event) {
    const { peak } = S.eventFacts(event);
    return el('details', { class: 'disclosure', 'data-detection-details': event.id }, el('summary', { text: 'Detection details' }),
      el('div', { class: 'facts' }, fact('Raw prediction score', score(peak?.score), peak?.score ?? 'Unavailable'),
        fact('Prediction threshold', score(peak?.threshold), peak?.threshold ?? 'Unavailable'),
        fact('Exported normalized event peak score', score(event.score), event.score), fact('Model', event.model)),
      el('p', { class: 'muted', text: peak ? 'Corresponding prediction row: ' + H.stamp(peak.time) + '. Exported score-peak campus time: ' + event.peakLocal + '.' :
        'No unique UTC prediction row matches the exported score-peak campus time; raw score and threshold are unavailable.' }),
      el('p', { class: 'muted', text: 'The model scores forecast-interval exceedance. The event peak score is normalized; near-zero thresholds, including thresholds rounded to zero in the CSV, can produce normalized scores in the millions. Raw prediction scores and normalized event scores are separate quantities, not probabilities, severity or kW. Raw scores are read directly, never reconstructed from rounded thresholds.' }));
  }
  // Meter profiles retain a local chart window; these dates edit the shared list scope.
  function filters(id) {
    const controls = el('div', { class: 'history-controls', 'aria-label': 'Shared candidate dates' });
    const update = patch => { S.filter(patch); redraw(); };
    for (const [key, label] of [['from', 'From campus date'], ['to', 'Through campus date']]) controls.append(el('label', { class: 'filter' }, el('span', { text: label }),
      el('input', { id: id + '-' + key, type: 'date', value: S.state[key], onchange: evt => update({ [key]: evt.target.value }) })));
    controls.append(el('button', { type: 'button', class: 'btn', text: 'All candidate dates', onclick: () => update({ from: '', to: '' }) }),
      el('p', { class: 'muted', text: 'Candidate dates are shared with the Overview and event list, in America/Los_Angeles. This profile uses its own meter. Model chart presets and phase dates are separate; Selected dates additionally limits the table to the chart window.' }));
    return controls;
  }
  function ready(root) {
    S.start();
    if (S.status === 'ready') return true;
    DC.chronosBuildings.notice(root); DC.chronosBuildings.fallback(root);
    root.append(el('p', { class: 'empty', id: 'real-' + DC.state.section + '-empty', text: S.status === 'loading' ? 'Historical candidate coverage is loading.' : 'Historical model results are unavailable. Load the exported run or inspect phase measurements in Buildings & Meters.' }));
    return false;
  }
  function eventLink(event, content = event.id) {
    return el('a', { class: 'mono', href: S.href(event.id), onclick: click => {
      if (click.button !== 0 || click.ctrlKey || click.metaKey || click.shiftKey || click.altKey) return;
      click.preventDefault(); S.open(event);
    } }, content);
  }
  function table(events, id) {
    return el('div', { class: 'table-wrap tall' }, el('table', { id },
      el('thead', {}, el('tr', {}, ['Event / meter', 'Start (campus time)', 'Duration', 'Power difference at score peak (kW)', 'Action'].map(text => el('th', { scope: 'col', text,
        title: text === 'Power difference at score peak (kW)' ? DC.chronosBuildings.usageHelp : null })))),
      el('tbody', {}, events.map(event => DC.ui.eventRow(event.id, event.id === S.state.selected, () => S.open(event),
        el('td', {}, eventLink(event), el('div', { class: 'muted', text: event.meter })),
        el('td', {}, el('time', { datetime: new Date(event.start).toISOString(), text: H.stamp(event.start) }), DC.calendar.tag(event), DC.weather.tag(event)),
        el('td', { text: event.duration + ' h' }), el('td', { text: DC.chronosBuildings.usageLabel(event) }),
        el('td', {}, el('button', { type: 'button', class: 'btn', text: 'Inspect', 'data-event-id': event.id,
          'aria-label': 'Inspect ' + event.id, onclick: () => S.open(event) })))))));
  }
  const eventLogView = { logTop: 0, order: 'newest' };
  const queueOrders = [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['duration', 'Longest duration'],
    ['deviation', 'Largest absolute deviation'], ['review', 'Review status (A–Z)']];
  function orderedQueue(events, statusFor) {
    const newest = (a, b) => b.start - a.start || a.id.localeCompare(b.id);
    const byDeviation = (a, b) => {
      const left = DC.chronosBuildings.usageDifference(a), right = DC.chronosBuildings.usageDifference(b);
      if (left === null || right === null) return Number(left === null) - Number(right === null);
      return Math.abs(right) - Math.abs(left);
    };
    const byReview = (a, b) => {
      const left = statusFor(a), right = statusFor(b);
      if (left === null || right === null) return Number(left === null) - Number(right === null);
      return DC.realReview.statusLabel(left).localeCompare(DC.realReview.statusLabel(right));
    };
    const byOrder = { newest, oldest: (a, b) => a.start - b.start, duration: (a, b) => b.duration - a.duration,
      deviation: byDeviation, review: byReview };
    return DC.weather.filterEvents(DC.calendar.filterEvents(DC.realReview.filterEvents(events, statusFor))).slice()
      .sort((a, b) => byOrder[eventLogView.order](a, b) || newest(a, b));
  }
  function eventList(root, scope, id, limited = false) {
    const c = DC.ui.card(limited ? 'Recent candidate events' : 'Candidate event log',
      'Grouped historical detections · unverified potential anomalies', { span: 12 });
    c.card.id = id;
    const review = limited ? null : DC.realReview.tableView(S.bundle.reviewIdentity, scope.events, 'real-investigate-review-filter', () => { eventLogView.logTop = 0; redraw(); });
    const events = review ? orderedQueue(scope.events, event => review.statuses.get(event.id)) : scope.events;
    const deviationMax = Math.ceil(events.reduce((max, event) => Math.max(max, Math.abs(DC.chronosBuildings.usageDifference(event) ?? 0)), 1));
    if (review) {
      const sort = el('select', { id: 'real-investigate-sort', 'data-focus-key': 'real-investigate-sort', onchange: event => {
        eventLogView.order = event.target.value; eventLogView.logTop = 0; redraw();
      } }, queueOrders.map(([value, text]) => el('option', { value, text, selected: value === eventLogView.order })));
      const controls = el('div', { class: 'candidate-queue-controls' }, review.control,
        DC.calendar.filterControl('real-investigate-calendar-filter', () => { eventLogView.logTop = 0; redraw(); }),
        DC.weather.filterControl('real-investigate-weather-filter', () => { eventLogView.logTop = 0; redraw(); }),
        el('label', { class: 'filter', for: sort.id }, el('span', { text: 'Sort by' }), sort));
      c.body.append(controls, el('p', { class: 'muted queue-summary', id: 'real-investigate-count', text: events.length + ' of ' + scope.events.length + ' candidates match review status' +
        (DC.calendar.state.filter !== 'all' ? ' and calendar filter (' + DC.calendar.state.filter.replace('calendar', 'holidays & breaks').replace('regular', 'excluding holidays & breaks') + ')' : '') +
        (DC.weather.state.filter !== 'all' ? ' and weather filter (' + DC.weather.filterLabel() + ')' : '') + '.' }));
      if (review.statuses.size && [...review.statuses.values()].includes(null)) c.body.append(review.note);
    }
    c.body.append(el('p', { class: 'muted queue-summary', id: limited ? 'real-overview-usage-help' : 'real-event-usage-help',
      text: limited ? DC.chronosBuildings.usageHelp :
        'Exported observed minus expected power at the detector-score peak. Bars share a ±' + DC.fmt.int(deviationMax) +
        ' kW scale in this queue: − below expected, + above expected. Review status is saved in this browser.' }));
    if (review && events.length) c.body.append(el('p', { class: 'muted queue-summary queue-scroll-note', text: 'Scroll the table for power difference and review status.' }));
    if (events.length) c.body.append(limited ? table(events.slice(0, 5), id + '-table') :
      DC.chronosBuildings.eventTable(events, S.event(S.state.selected), eventLogView, { compact: true, id: id + '-table', statuses: review.statuses, deviationMax }));
    else c.body.append(el('p', { class: 'empty', text: limited ? 'No grouped candidate events match these meter and campus dates.' : 'No grouped candidate events match these meters, campus dates, review status, calendar and weather filters.' }));
    if (scope.skippedEvents) c.body.append(el('p', { class: 'note-box', text: scope.skippedEvents + ' exported intervals lack usable UTC bounds or matching detection hours; only matched events are shown.' }));
    if (scope.unscoredHours && !limited) c.body.append(el('p', { class: 'muted', text: scope.unscoredHours + ' detection hours have incomplete scores, thresholds or flags.' }));
    if (limited) c.tools.append(el('a', { class: 'btn', href: '#investigate', text: 'Review all candidate events →' }));
    root.append(c.card);
  }
  function phaseOverview(root, compact = false) {
    if (!compact) { DC.historicalOverview.render(root, true); return; }
    const d = H.session.selected;
    root.append(el('section', { class: 'measurement-summary', id: 'overview-phase-measurements' },
      el('h3', { text: 'Phase measurements' }),
      el('p', { text: d ? d.meter_id + ' · ' + d.channel + ' · ' + d.aggregation_minutes + ' min · ' +
        (d.measurement_kind === 'synthetic_fixture' ? 'Synthetic test fixture' : 'Historical DERCONNECT export') : 'No phase exports loaded.' }),
      el('a', { href: d ? meterHref(d.meter_id) : DC.sectionHref('historical'), text: d ? 'Open meter profile' : 'Manage measurements' })));
  }
  let overviewMeter = '', fullOverviewWindow = false;
  function powerLegend(rows, intervalLabel) {
    return DC.ui.legend([{ kind: 'line', color: DC.css('--actual'), label: 'Observed power' },
      { kind: 'dash', color: DC.css('--expected'), label: 'Expected median' },
      ...(rows.some(row => row.filled === true) ? [{ kind: 'dash', color: DC.css('--actual'), label: 'Interpolated observation' }] : []),
      ...(DC.chronosBuildings.showBand ? [{ kind: 'box', color: DC.css('--band-inner'), label: 'Nominal 80% forecast interval' }] : []),
      { kind: 'box', color: DC.css('--accent'), label: intervalLabel },
      ...DC.calendar.legend(rows)]);
  }
  function overviewSignal(scope) {
    const signal = el('section', { class: 'overview-signal', 'aria-labelledby': 'overview-signal-heading' });
    const series = scope.series.find(entry => entry.meter === overviewMeter) || scope.series.find(entry => entry.rows.length) || scope.series[0];
    const allRows = series?.rows || [];
    const windowStart = allRows.at(-1)?.time - (14 * 24 - 1) * A.HOUR;
    const rows = fullOverviewWindow ? allRows : allRows.filter(row => row.time >= windowStart);
    const picker = el('select', { id: 'overview-chart-meter', 'aria-label': 'Meter plotted', onchange: event => {
      overviewMeter = event.target.value; redraw();
    } }, scope.series.map(entry => el('option', { value: entry.meter, text: entry.meter, selected: entry.meter === series?.meter })));
    const heading = el('div', { class: 'signal-head' },
      el('div', {}, el('h3', { id: 'overview-signal-heading', text: series ? 'Meter ' + series.meter + ' hourly power' : 'Meter hourly power' }),
        el('p', { text: 'Observed and expected A+B+C · kW · Campus time' })),
      el('div', { class: 'signal-controls' },
        el('label', { for: 'overview-chart-meter' }, el('span', { text: 'Plot meter' }), picker),
        el('button', { id: 'overview-chart-window', class: 'btn', type: 'button', 'aria-pressed': String(fullOverviewWindow),
          text: 'Full filtered range', disabled: allRows.length < 14 * 24, onclick: () => { fullOverviewWindow = !fullOverviewWindow; redraw(); } }),
        DC.calendar.toggle(redraw),
        el('a', { href: '#investigate', text: 'View candidate queue' })));
    signal.append(heading);
    if (!rows.length) { signal.append(el('p', { class: 'empty', text: 'No hourly readings match the selected meter and dates.' })); return signal; }
    signal.append(el('p', { class: 'signal-period', text: (fullOverviewWindow ? 'Full selected range' : allRows.length === rows.length && allRows[0] === rows[0] ? 'Available window' : 'Latest 14 days in scope') +
      ' · ' + H.stamp(rows[0].time) + ' → ' + H.stamp(rows.at(-1).time) + ' (last reading)' }));
    const host = el('div', { id: 'real-overview-primary' }); signal.append(host);
    const events = series.events.filter(event => event.start < rows.at(-1).time + A.HOUR && event.end > rows[0].time);
    DC.chronosBuildings.appendChart(host, 'overview-primary-power', rows, events, null, event => S.open(event), false, null, { height: 345, inspect: true });
    signal.append(powerLegend(rows, 'Candidate interval'), el('a', { href: meterHref(series.meter), text: 'Open ' + series.meter + ' profile' }));
    return signal;
  }
  function overviewScope(scope, metrics) {
    const review = DC.realReview.progress(S.bundle.reviewIdentity, scope.events);
    const matches = DC.calendar.available ? scope.events.filter(DC.calendar.explains).length : null;
    const meters = scope.series.filter(series => series.rows.some(row => row.period === 'detection')).length;
    const coverage = scope.coverageStart === null ? 'No detection records' : H.axisStamp(scope.coverageStart)[0] + ' – ' + H.axisStamp(scope.coverageEnd - A.HOUR)[0];
    const cell = (key, label, value, note) => el('div', { 'data-overview-scope': key },
      el('dt', { text: label }), el('dd', { class: 'scope-value' }, value), el('dd', { class: 'muted', text: note }));
    return el('dl', { class: 'overview-scope', 'aria-label': 'Selected historical model scope' },
      cell('meters', 'Meters in scope', meters + ' / ' + scope.meters.length, 'With detection records / selected'),
      cell('coverage', 'Detection span', coverage, DC.fmt.int(scope.scoredHours) + ' scored meter-hours · campus dates'),
      cell('candidates', 'Candidate events', el('a', { href: '#investigate', text: metrics.count === null ? 'Unavailable' : DC.fmt.int(metrics.count) }),
        (matches === null ? 'Academic calendar unavailable' : matches + ' overlap a holiday or no-class day') +
          (DC.weather.available ? ' · ' + scope.events.filter(DC.weather.drastic).length + ' overlap unusual weather' : '')),
      cell('review', 'Reviewed here', review.total === 0 ? '—' : review.unavailable === review.total ? 'Unavailable' :
        review.reviewed + ' / ' + (review.total - review.unavailable), review.unavailable ? review.unavailable + ' unreadable statuses' : 'Saved as Reviewed · this browser'));
  }
  function overview(root) {
    root.append(el('div', { class: 'section-head' },
      el('h2', { id: 'h-overview', text: 'DERCONNECT overview' }),
      el('p', { text: 'Historical Chronos-2 run · Candidate events require operator review.' })));
    if (!ready(root)) { phaseOverview(root); return; }
    const scope = S.scope();
    const metrics = S.overviewMetrics(scope), kpis = el('div', { class: 'kpis compact-metrics' });
    root.append(overviewScope(scope, metrics), overviewSignal(scope));
    const largest = metrics.largest, longest = metrics.longest;
    const largestHref = largest ? (largest.event && S.event(largest.event.id) ? S.href(largest.event.id) : S.readingHref(largest.meter, largest.row.time)) : '#investigate';
    for (const [key, label, value, note, href] of [
      ['events', 'Candidate Events', metrics.count === null ? 'Unavailable' : DC.fmt.int(metrics.count),
        metrics.count === null ? 'Grouped-event evidence is incomplete; review available events.' : 'Grouped events matching selected meters and dates', '#investigate'],
      ['affected', 'Meters with Candidates', metrics.affected === null ? 'Unavailable' : metrics.affected + ' of ' + metrics.selectedMeters,
        'Selected model meters with matching grouped candidates', '#investigate'],
      ['deviation', 'Largest Deviation from Expected', largest ? signedPower(largest.delta) : 'Unavailable',
        largest ? directionText(largest.delta) + ' · ' + largest.meter + ' · ' + H.stamp(largest.row.time) :
          metrics.flagged ? 'No finite, non-interpolated actual/q50 pair is available for the flagged readings.' : 'No eligible flagged detection readings in scope.', largestHref],
      ['duration', 'Longest Candidate Event', longest ? longest.duration + ' h' : 'Unavailable',
        longest ? longest.meter + ' · ' + H.stamp(longest.start) + (metrics.durationExtendsDates ? ' · Full event duration extends outside selected dates.' : ' · Full exported event duration.') :
          metrics.count === 0 ? 'No matching grouped candidate events.' : 'Grouped-event duration evidence is unavailable.', longest ? S.href(longest.id) : '#investigate'],
    ]) {
      const card = DC.ui.kpi(label, value, null, note, { href, label: label + ': ' + value + '. ' + note });
      card.dataset.realMetric = key; kpis.append(card);
    }

    const quality = el('details', { class: 'disclosure span-12', id: 'real-overview-quality' }, el('summary', { text: 'Analyzed coverage & data quality' }),
      el('p', { id: 'real-analysis-coverage', text: scope.coverageStart === null ? 'Analyzed coverage: no detection records match the list filters.' :
        'Analyzed coverage: ' + H.stamp(scope.coverageStart) + ' → ' + H.stamp(scope.coverageEnd) + ' (end exclusive).' }),
      el('p', { text: scope.meters.length + ' selected / ' + S.bundle.meters.length + ' loaded model meters · ' + DC.fmt.int(scope.scoredHours) +
        ' scored detection meter-hours · ' + DC.fmt.int(scope.unscoredHours) + ' loaded detection records with incomplete outputs.' }),
      el('p', { text: metrics.flagged + ' flagged detection readings · ' + metrics.eligible + ' eligible measured actual/q50 pairs · ' + metrics.excludedFlagged +
        ' flagged readings excluded for missing, interpolated or unknown-quality measurements/forecasts. Calibration flags (' + metrics.calibrationFlags + ') are separate and excluded from candidate metrics.' }),
      el('p', { text: scope.skippedEvents + ' exported events have invalid UTC bounds or no matching detection hours. Coverage counts supplied records, not completeness across missing UTC hours.' }));
    quality.append(kpis);
    const grid = el('div', { class: 'grid cols-12' }); root.append(grid);
    eventList(grid, scope, 'real-overview-queue', true);
    quality.append(DC.calendar.overviewNote(scope.events, () => { DC.calendar.setFilter('calendar'); DC.navigate('investigate'); }),
      DC.weather.overviewNote(scope.events, () => { DC.weather.setFilter('drastic'); DC.navigate('investigate'); }));
    const comparisonPanel = el('details', { class: 'disclosure span-12', id: 'overview-model-comparison' }, el('summary', { text: 'Compare model-run meters' }));
    grid.append(comparisonPanel);
    const c = DC.ui.card('Actual vs. expected total active power',
      'Selected meter comparison · hourly kW · America/Los_Angeles · independent vertical scales · no summed campus total', { span: 12 });
    const charts = el('div', { id: 'real-overview-chart', class: 'grid cols-12' }); c.body.append(charts);
    const anchors = [];
    for (const series of scope.series) {
      const comparison = el('section', { class: scope.meters.length > 1 ? 'span-6' : 'span-12', 'data-overview-chart-meter': series.meter,
        'aria-label': series.meter + ' power comparison' }, el('h4', { text: series.meter }));
      charts.append(comparison);
      if (series.rows.length) anchors.push(() => DC.chronosBuildings.appendChart(comparison, 'real-overview-chart-' + series.meter,
        series.rows, series.events, S.event(S.state.selected), event => S.open(event), false, null, { readout: false, height: 240 }));
      else comparison.append(el('p', { class: 'empty', text: 'No hourly measurements match these campus dates.' }));
    }
    c.body.append(powerLegend(scope.series.flatMap(series => series.rows), 'Candidate interval'));
    comparisonPanel.append(c.card);
    comparisonPanel.addEventListener('toggle', () => {
      if (!comparisonPanel.open || !anchors.length) return;
      anchors.splice(0).forEach(draw => draw());
    });
    grid.append(quality);
    const cards = el('ul', { class: 'overview-meter-list span-12', 'aria-label': 'Meters with model coverage' }); grid.append(cards);
    for (const id of scope.meters) {
      const data = S.bundle.select(id, S.state.from, S.state.to);
      cards.append(el('li', { 'data-overview-meter': id }, el('a', { href: meterHref(id), text: id }),
        el('span', { text: data.events.length + ' candidates' })));

    }
    const diagnostics = el('details', { class: 'disclosure span-12' }, el('summary', { text: 'Model context & unavailable classifications' }),
      el('p', { text: 'Anomaly type, severity, operational priority, calibrated confidence, verified building/sub-grid names, weather/occupancy explanations and real detection-quality labels are unavailable. Raw detector scores are not probabilities or operational risk.' }));
    grid.append(diagnostics);
    phaseOverview(root, true);
  }
  function investigate(root) {
    root.append(el('div', { class: 'section-head' },
      el('h2', { id: 'h-investigate', text: DC.state.routeId ? 'Event investigation' : 'Anomaly investigation' }),
      el('p', { text: (DC.state.routeId ? '' : A.MODEL + ' · ') + 'Historical candidates · Hourly total power (kW) · Campus time' })));
    if (!ready(root)) return;
    const id = S.isRoute(DC.state.routeId) ? S.routeId(DC.state.routeId) : null;
    if (!id) {
      eventList(root, S.scope(), 'real-investigate-log');
      return;
    }
    S.select(id);
    const event = S.event(id);
    if (!event) {
      root.append(el('p', { class: 'empty', id: 'real-event-unavailable', text: 'Event unavailable: ' + id + '. It could not be resolved in the loaded model bundle.' }),
        el('a', { class: 'btn', href: '#investigate', text: 'Back to candidate events' }));
      return;
    }
    const all = S.full(event.meter), rows = all.context(event);
    root.append(el('nav', { class: 'breadcrumbs', 'aria-label': 'Breadcrumbs' }, el('a', { href: '#investigate', text: '← Back to candidate events' }),
      el('a', { class: 'action-link', href: meterHref(event.meter), id: 'real-return-meter', text: 'View ' + event.meter + ' chart', onclick: evt => { evt.preventDefault(); S.returnToMeter(event); } }),
      el('button', { class: 'btn', type: 'button', text: 'Go to review', onclick: () => {
        const review = root.querySelector('#real-operator-review');
        review?.scrollIntoView({ block: 'start' });
        review?.querySelector('select, input, textarea, button')?.focus({ preventScroll: true });
      } })));
    const detail = DC.ui.card('Candidate event', event.meter + ' · ' + event.id, { span: 12 });
    detail.card.id = 'real-event-detail'; detail.head.remove(); root.append(detail.card);
    const facts = S.eventFacts(event), peak = facts.peak;
    detail.body.append(el('div', { class: 'detail-head' }, el('div', {}, el('h3', { text: event.meter + ' · Candidate event' }),
      el('p', { class: 'ids', text: event.id }),
      el('p', { text: H.stamp(event.start) + ' → ' + H.stamp(event.end) + ' (exclusive) · ' + event.duration + ' h' }))));
    const evidence = el('div', { class: 'event-evidence' });
    const track = el('div', { class: 'chart', id: 'real-score-chart' });
    const signal = el('section', { class: 'event-signal', 'aria-label': 'Historical model evidence' });
    signal.append(el('h4', { text: 'Hourly total active power' }));
    if (rows.length) DC.chronosBuildings.appendChart(signal, 'real-event-chart', rows, [event], event, null, true, peak?.time, { scoreTrack: track });
    else signal.append(el('p', { class: 'empty', text: 'No hourly observations are available for this interval.' }));
    signal.append(powerLegend(rows, 'Selected event interval'));
    if (rows.length) signal.append(el('h4', { text: 'Raw detector score' }), track);
    if (rows.some(row => row.period === 'detection' && (row.score != null || row.threshold != null))) {
      signal.append(DC.ui.legend([{ kind: 'line', color: DC.css('--actual'), label: 'Raw score' },
        { kind: 'dash', color: DC.css('--expected'), label: 'Exported threshold' },
        { kind: 'marker', color: DC.css('--accent'), label: 'Flagged hour' },
        { kind: 'box', color: DC.css('--accent'), label: 'Selected event interval' }]));
    }
    evidence.append(signal);
    detail.body.append(evidence);
    const periodText = H.stamp(event.start) + ' → ' + H.stamp(event.end) + ' (end exclusive)';
    const periodFact = fact('Event period', periodText, periodText, 'America/Los_Angeles');
    periodFact.classList.add('event-period-fact'); periodFact.querySelector('.v').id = 'real-event-interval';
    const support = 'Actual: ' + power(peak?.actual) + ' · Expected: ' + power(peak?.q?.q50);
    const deviation = fact('Deviation at Score Peak (kW)', facts.delta === null ? 'Unavailable' :
      power(Math.abs(facts.delta)) + ' ' + directionText(facts.delta).toLowerCase(), facts.delta ?? 'Unavailable', support);
    const context = el('aside', { class: 'event-context', 'aria-label': 'Event facts and context' });
    evidence.append(context);
    context.append(el('div', { class: 'facts summary-facts' },
      fact('Meter', event.meter), periodFact,
      fact('Duration', event.duration + ' h', event.duration, facts.extendsDates ? 'Full exported duration; extends outside selected list dates.' : 'Full exported event duration.'),
      deviation),
      ...(facts.reason ? [el('p', { class: 'note-box', text: facts.reason })] : []),
      el('p', { class: 'muted', text: 'Classification, severity and diagnosis are unavailable. The highlighted interval is model evidence for operator review.' }));
    context.append(DC.calendar.context(event), DC.weather.context(event), detectionDetails(event));
    const ordered = orderedQueue(S.scope().events, candidate => DC.realReview.savedStatus(S.bundle.reviewIdentity, candidate));
    const index = ordered.findIndex(candidate => candidate.id === id);
    const actions = el('div', { class: 'chronos-event-actions' });
    for (const [delta, label] of [[-1, 'Previous'], [1, 'Next']]) actions.append(el('button', { type: 'button', class: 'btn', text: label,
      disabled: index < 0 || !ordered[index + delta], onclick: () => S.open(ordered[index + delta]) }));
    detail.body.append(actions, el('p', { id: 'real-detail-scope', class: 'muted', text: index < 0 ? 'This event is outside the retained event queue (' + S.state.meter + ', ' + (S.state.from || 'loaded start') + ' through ' + (S.state.to || 'loaded end') + '). Showing the exact event with its own historical context; list filters are unchanged.' : 'Previous / Next follows the filtered event log · ' + queueOrders.find(([value]) => value === eventLogView.order)[1] + '.' }));
    detail.body.append(DC.realReview.render(S.bundle.reviewIdentity, event, S.bundle.reviewIdentityError));
    const hourly = el('details', { class: 'disclosure' }, el('summary', { text: 'Supporting hourly measurements and model outputs' }));
    hourly.append(el('div', { class: 'table-wrap tall' }, el('table', { id: 'real-event-hours' },
      el('thead', {}, el('tr', {}, ['Campus timestamp', 'Observed kW', 'Expected kW', 'Raw score', 'Threshold', 'Flag', 'Observation', 'Period'].map(text => el('th', { scope: 'col', text })))),
      el('tbody', {}, rows.map(row => el('tr', { class: row.time >= event.start && row.time < event.end ? 'selected static' : 'static', 'data-utc': new Date(row.time).toISOString() },
        ...[H.stamp(row.time), kw(row.actual), kw(row.q?.q50), score(row.score), score(row.threshold),
          row.flag === null ? 'Unavailable' : row.flag ? (row.period === 'detection' ? 'Flagged' : 'Calibration flag (not a candidate)') : 'Not flagged',
          row.filled === true ? 'Interpolated' : row.actual === null ? 'Unavailable' : row.filled === false ? 'Measured' : 'Interpolation status unavailable',
          row.period || 'Unavailable'].map(text => el('td', { text }))))))));
    const unscoredHours = rows.filter(row => row.period === 'detection' && [row.score, row.threshold, row.flag].includes(null)).length;
    detail.body.append(hourly, DC.chronosBuildings.provenance({ ...all, rows, unscoredHours }));
  }
  DC.realAnomalies = { detectionDetails, eventLink, filters, overview, investigate };
})();
