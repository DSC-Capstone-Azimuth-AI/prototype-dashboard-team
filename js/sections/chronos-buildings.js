/* Chronos-2 evidence inside the Real DERCONNECT meter profile. */
(function () {
  'use strict';
  const DC = window.DC, el = DC.el, H = DC.history, A = DC.chronos2;
  const S = A.session;
  let showBand = true;
  const redraw = () => DC.setState({});
  const start = () => S.start();
  const controlId = name => (DC.state.section === 'buildings' ? '' : DC.state.section + '-') + name;
  function notice(root) {
    if (S.status === 'ready') return;
    root.append(el('p', { id: controlId('chronos-load-status'), role: 'status', class: 'muted',
      text: S.status === 'loading' ? 'Loading Chronos-2 hourly outputs…' : 'Chronos-2 unavailable. Load the three CSVs below or in Buildings → Advanced data management.' }));
  }
  function fallback(root) {
    if (S.status !== 'unavailable') return;
    root.append(el('p', { id: controlId('chronos-load-error'), role: 'status', class: 'muted', text: S.error || 'No Chronos-2 export folder is configured.' }),
      el('label', { class: 'chronos-file' }, el('span', { text: 'Choose the three Chronos-2 CSVs' }),
      el('input', { type: 'file', multiple: true, accept: '.csv,text/csv', id: controlId('chronos-files'),
        onchange: evt => {
          const files = Array.from(evt.target.files);
          if (!files.length) return;
          S.load(() => A.readFiles(files)); redraw();
        } })));
  }

  const kw = value => value == null ? 'Unavailable' : DC.fmt.kw(value);
  const score = DC.ui.rawNumber;
  const usageHelp = 'Actual minus expected power at the event’s highest detector-score point; not necessarily the largest difference during the event.';
  function usageDifference(event) {
    if (!Number.isFinite(event.actual) || !Number.isFinite(event.expected)) return null;
    const difference = event.actual - event.expected;
    return Number.isFinite(difference) ? difference : null;
  }
  function usageText(difference) {
    if (difference === null) return 'Unavailable';
    if (difference === 0) return 'At expected usage';
    return Math.abs(difference).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
      ' kW ' + (difference > 0 ? 'above' : 'below') + ' expected';
  }
  const direction = { above: 'Above expected', below: 'Below expected', mixed: 'Mixed' };
  const range = rows => H.stamp(rows[0].time) + ' to ' + H.stamp(rows.at(-1).time + A.HOUR);
  const expectedColor = () => DC.css('--expected');
  const candidate = () => DC.css('--accent');
  const fact = (label, value) => el('div', {}, el('dt', { text: label }), el('dd', { text: value }));
  const dateFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  const dayLabel = value => dateFormat.format(new Date(value));
  const period = scope => dayLabel(scope.rows[0].day) + ' – ' + dayLabel(scope.rows.at(-1).day);
  const presets = [['7', '7 days'], ['30', '30 days'], ['full', 'Full range'], ['custom', 'Custom dates']];

  const full = meter => S.full(meter);
  const profileState = meter => S.profile(meter);

  function bounds(scope, view) {
    if (view.preset === 'custom') return [view.from, view.to];
    const last = scope.rows.at(-1).day;
    if (view.preset === 'full') return [scope.rows[0].day, last];
    const first = scope.rows.find(row => row.period === 'detection')?.day || scope.rows[0].day;
    const end = new Date(Date.parse(first) + (Number(view.preset) - 1) * 24 * A.HOUR).toISOString().slice(0, 10);
    return [first, end < last ? end : last];
  }

  function setEvent(view, event) {
    if (event) { S.open(event); return; }
    const previous = S.state.selected;
    view.focused = false;
    S.select(null); DC.charts.tip.hide(); redraw();
    requestAnimationFrame(() => document.querySelector('#chronos-event-list button[data-focus-key="' + previous + '"]')?.focus());
  }

  function chart(node, rows, events, selected, onEvent, isContext, focusTime, options) {
    const origin = rows[0].time, offset = time => (time - origin) / A.HOUR;
    const last = offset(rows.at(-1).time), byHour = new Map(rows.map(row => [offset(row.time), row]));
    // Add one empty sample per UTC gap so neither lines nor bands bridge missing hours.
    const samples = [];
    for (const i of byHour.keys()) {
      if (samples.length && i > samples.at(-1) + 1) samples.push(samples.at(-1) + 1);
      samples.push(i);
    }
    const tickCount = Math.min(last + 1, node.clientWidth < 480 ? (last < 24 ? 2 : 3) : 5);
    const xTicks = Array.from({ length: tickCount }, (_, i) => Math.round(last * i / Math.max(1, tickCount - 1)));
    const actual = DC.css('--actual'), expected = expectedColor(), eventColor = candidate();
    const eventIds = new Set(events.map(event => event.id));
    const observed = i => byHour.get(i)?.filled === true ? null : byHour.get(i)?.actual;
    const segments = [];
    for (const i of samples) {
      const a = byHour.get(i - 1), b = byHour.get(i);
      if (a?.actual == null || b?.actual == null || !(a.filled === true || b.filled === true)) continue;
      segments.push({ from: i - 1, to: i, fromValue: a.actual, toValue: b.actual, color: actual });
    }
    const series = [{ get: observed, color: actual },
      { get: i => byHour.get(i)?.q?.q50, color: expected, dash: '5 4', width: 1.7 }];
    const markers = series.flatMap(s => samples.filter(i => s.get(i) != null && s.get(i - 1) == null && s.get(i + 1) == null)
      .map(i => ({ t: i, v: s.get(i), color: s.color })));
    if (last <= 336) for (const i of samples) {
      const row = byHour.get(i);
      if (row?.filled === true && row.actual != null) markers.push({ t: i, v: row.actual, color: actual, shape: 'diamond' });
    }
    if (Number.isFinite(focusTime)) markers.push({ t: offset(focusTime), v: byHour.get(offset(focusTime))?.actual, color: eventColor, selected: true, shape: 'circle' });
    const timeLabel = i => {
      const [day, time] = H.axisStamp(origin + i * A.HOUR);
      if (last < 24) return time;
      return last < 72 ? day + ' ' + time.split(' ')[0] : day;
    };
    const intervals = events.map(ev => ({ start: offset(ev.start), end: offset(ev.end), color: eventColor, selected: ev.id === selected?.id, event: ev }));
    const cursor = options.scoreTrack ? DC.charts.linkedCursor(Number.isFinite(focusTime) ? offset(focusTime) : undefined) : null;
    function readings(i, hit) {
      const row = byHour.get(i), event = hit?.event || row?.event;
      const candidateRow = eventIds.has(event?.id) ? [{ label: 'Candidate event', value: event.id }] : [];
      const title = H.stamp(origin + i * A.HOUR);
      if (!row) return { title, rows: candidateRow, note: 'No model output for this UTC hour.' };
      const detection = row.period === 'detection';
      const power = [{ label: 'Observed total', value: kw(row.actual), color: actual },
        { label: 'Expected total (median)', value: kw(row.q?.q50), color: expected, kind: 'dash' }];
      const details = power.slice();
      if (showBand && row.q?.q10 != null && row.q?.q90 != null) details.push({ label: 'Nominal 80% interval', value: kw(row.q.q10) + ' to ' + kw(row.q.q90) });
      if (detection) details.push({ label: 'Raw score / threshold', value: score(row.score) + ' / ' + score(row.threshold) });
      if (detection && row.flag) details.push({ label: 'Detector flag', value: 'Flagged hour' });
      details.push(...candidateRow);
      const calendarRow = DC.calendar.tooltipRow(row.day);
      if (calendarRow) details.push(calendarRow);
      const weatherRow = DC.weather.tooltipRow(row.time);
      if (weatherRow) details.push(weatherRow);
      const observation = row.filled ? 'Interpolated observation' : row.actual === null ? 'Observation unavailable' : row.filled === null ? 'Interpolation status unavailable' : 'Measured observation';
      const period = detection ? 'Detection' : row.period === 'calibration' ? 'Assumed-normal calibration' : 'Detector output unavailable';
      return { title, rows: details, note: period + ' · ' + observation,
        quick: { title, rows: [...power, ...candidateRow], note: row.filled !== false || row.actual === null ? observation : '' } };
    }
    DC.charts.timeSeries(node, {
      t0: 0, t1: last + 1, centerBins: true, height: options.height || (isContext ? 340 : 300), samples, xTicks,
      yLabel: 'kW', readout: options.readout !== false, openReadout: events.length > 0, readoutStart: Number.isFinite(focusTime) ? offset(focusTime) : undefined,
      cursor, inspect: options.inspect, containTooltip: true,
      tooltip: readings,
      hoverTooltip: options.inspect || options.scoreTrack ? (i, hit) => {
        const reading = readings(i, hit);
        return reading.quick || reading;
      } : undefined,
      ariaLabel: isContext ? 'Hourly total power around the selected candidate anomaly' : 'Observed and expected hourly total active power in kW',
      xFormat: timeLabel,
      series, markers, segments,
      shade: [
        ...samples.flatMap((i, n) => n && !byHour.has(i) ? [{ start: i, end: samples[n + 1] ?? i + 1, color: DC.css('--surface-3'), opacity: .7 }] : []),
        ...DC.calendar.shades(rows, offset),
        ...(!options.scoreTrack && Number.isFinite(focusTime) ? [{ start: offset(focusTime), end: offset(focusTime) + 1, color: eventColor, label: 'Flagged reading' }] : [])],
      band: showBand ? [{ lo: i => byHour.get(i)?.q?.q10, hi: i => byHour.get(i)?.q?.q90, color: DC.css('--band-inner') }] : [],
      intervals,
      onClick: !onEvent || !events.length ? undefined : (i, hit) => {
        const ev = hit?.event || byHour.get(i)?.event;
        if (eventIds.has(ev?.id)) onEvent(ev);
      },
    });
    if (options.scoreTrack && options.scoreTrack.isConnected) {
      const detection = i => {
        const row = byHour.get(i);
        return row?.period === 'detection' ? row : null;
      };
      if (!rows.some(row => row.period === 'detection' && (row.score != null || row.threshold != null))) {
        DC.clear(options.scoreTrack).append(el('p', { class: 'empty', text: 'Raw detection score and threshold unavailable in this window.' }));
        return;
      }
      const rawColor = DC.css('--actual'), thresholdColor = expectedColor();
      DC.charts.timeSeries(options.scoreTrack, {
        t0: 0, t1: last + 1, centerBins: true, height: 145, samples, xTicks, xFormat: timeLabel, intervals, cursor, containTooltip: true,
        ariaLabel: 'Raw detector score and exported threshold', yFormat: v => v === 0 ? '0' : Number(v.toPrecision(2)).toString(),
        series: [{ get: i => detection(i)?.score, color: rawColor }, { get: i => detection(i)?.threshold, color: thresholdColor, dash: '5 4', width: 1.5 }],
        markers: samples.filter(i => detection(i)?.flag && detection(i)?.score != null).map(i => ({
          t: i, v: detection(i).score, color: eventColor, shape: 'diamond',
        })),
        tooltip: i => ({ title: H.stamp(origin + i * A.HOUR), rows: [
          { label: 'Raw score', value: score(detection(i)?.score) }, { label: 'Exported threshold', value: score(detection(i)?.threshold) },
          { label: 'Flag', value: detection(i)?.flag === true ? 'Flagged' : detection(i)?.flag === false ? 'Clear' : 'Unavailable' },
        ] }),
      });
    }

  }

  function appendChart(parent, id, rows, events, selected, onEvent, isContext = false, focusTime = null, options = {}) {
    const node = el('div', { class: 'chart', id });
    parent.append(node);
    requestAnimationFrame(() => { if (node.isConnected) chart(node, rows, events, selected, onEvent, isContext, focusTime, options); });
  }

  function rangeControls(view, from, to) {
    const update = change => {
      Object.assign(view, change, { focused: false, readingTime: null, readingUnavailable: false });
      redraw();
    };
    const controls = el('div', { class: 'chronos-range-controls' },
      DC.ui.segmented(presets, view.preset, preset => update({ preset, from, to }), 'Model chart range'));
    if (view.preset === 'custom') {
      const dates = el('div', { class: 'buildings-date-range' });
      for (const [key, label] of [['from', 'From'], ['to', 'To']]) {
        dates.append(el('label', { class: 'filter' }, el('span', { text: label }),
          el('input', { id: 'chronos-' + key, type: 'date', value: view[key], onchange: event => update({ [key]: event.target.value }) })));
      }
      controls.append(dates);
    }
    return controls;
  }

  function eventCount(scope) {
    if (!scope.scoredHours || scope.skipped.events) return '—';
    return DC.fmt.int(scope.events.length);
  }

  function metrics(scope, from, to) {
    const measured = scope.rows.filter(row => row.filled === false && row.actual !== null);
    const mean = measured.length ? DC.sum(measured.map(row => row.actual)) / measured.length : null;
    const peak = measured.length ? Math.max(...measured.map(row => row.actual)) : null;
    const kpis = el('div', { class: 'kpis' });
    for (const [key, label, value] of [
      ['events', 'Candidate events', eventCount(scope)],
      ['hours', 'Scored detection hours', DC.fmt.int(scope.scoredHours)],
      ['mean', 'Mean observed power', mean === null ? '—' : kw(mean)],
      ['peak', 'Peak observed power', peak === null ? '—' : kw(peak)],
    ]) {
      kpis.append(el('div', { class: 'card kpi', 'data-chronos-metric': key },
        el('div', { class: 'label', text: label }), el('div', { class: 'value', text: value })));
    }
    const dates = from && to && from <= to ? dayLabel(from) + ' – ' + dayLabel(to) : from && to ? 'Check date order' :
      from ? 'From ' + dayLabel(from) : to ? 'Through ' + dayLabel(to) : 'All dates';
    return el('section', { class: 'chronos-summary', 'aria-labelledby': 'chronos-summary-title' },
      el('div', { class: 'chronos-summary-heading' }, el('h3', { id: 'chronos-summary-title', text: 'Window summary' }),
        el('span', { class: 'ink2', text: dates })), kpis);
  }

  function analysis(view, windowScope, all, selected, from, to) {
    const c = DC.ui.card('Observed vs. expected total active power', 'Hourly power in kW · America/Los_Angeles');
    c.card.id = 'chronos-analysis';
    c.tools.append(el('label', { class: 'chronos-band' }, el('input', { type: 'checkbox', id: 'chronos-band', checked: showBand,
      onchange: event => { showBand = event.target.checked; redraw(); } }), '80% forecast interval'), DC.calendar.toggle(redraw));
    c.body.append(rangeControls(view, from, to));
    const reading = Number.isFinite(view.readingTime) ? all.rows.find(row => row.time === view.readingTime) : null;
    const focused = view.focused && (selected || reading || view.readingUnavailable);
    const rows = focused && reading ? all.context({ start: reading.time, end: reading.time + A.HOUR }) : focused && selected ? all.context(selected) : windowScope.rows;
    const events = focused ? all.events : windowScope.events;
    if (focused) c.body.append(el('div', { class: 'chronos-focus-bar' },
      el('span', { id: 'chronos-reading-focus', text: reading ? 'Flagged reading · ' + H.stamp(reading.time) + ' · Actual: ' + kw(reading.actual) + ' · Expected: ' + kw(reading.q?.q50) : view.readingUnavailable ? 'Requested reading unavailable' : 'Focused on the selected event' }),
      el('button', { type: 'button', class: 'btn', id: 'chronos-restore-range', text: 'Return to chart range', onclick: () => {
        view.focused = false; view.readingTime = null; view.readingUnavailable = false; redraw();
        requestAnimationFrame(() => DC.$('.chronos-range-controls button[aria-pressed="true"]')?.focus({ preventScroll: true }));
      } })));
    if (view.focused && view.readingUnavailable) {
      c.body.append(el('p', { class: 'empty', id: 'chronos-reading-unavailable', text: 'No eligible flagged detection reading matches this meter and UTC timestamp. Choose a chart range or another candidate.' }));
      return c.card;
    }
    if (!rows.length) {
      c.body.append(el('p', { class: 'empty', text: 'No Chronos-2 hours match these campus dates.' }));
      return c.card;
    }
    c.body.append(el('p', { class: 'muted', id: 'chronos-range', text: range(rows) + ' (end exclusive)' }));
    if (rows.some(row => row.actual !== null || row.q?.q50 != null)) {
      appendChart(c.body, 'chronos-chart', rows, events, selected, event => setEvent(view, event), false, focused && reading ? reading.time : null);
      c.body.append(DC.ui.legend([
        { kind: 'line', color: DC.css('--actual'), label: 'Observed power' },
        { kind: 'dash', color: expectedColor(), label: 'Expected median' },
        ...(showBand ? [{ kind: 'box', color: DC.css('--band-inner'), label: 'Nominal 80% forecast interval' }] : []),
        { kind: 'box', color: candidate(), label: 'Candidate event interval' },
        ...(focused && reading ? [{ kind: 'box', color: candidate(), label: 'Focused flagged reading' }] : []),
        ...DC.calendar.legend(rows),
      ]));
    } else {
      c.body.append(el('p', { class: 'empty', text: 'Observed and expected power are unavailable for these hours.' }));
    }
    return c.card;
  }

  function investigation(ev, all, events, view) {
    const node = el('section', { class: 'chronos-investigation', id: 'chronos-event', 'aria-labelledby': 'chronos-event-title' });
    const index = events.findIndex(event => event.id === ev.id);
    const step = (offset, label, id) => el('button', { type: 'button', class: 'btn', id, text: label,
      disabled: index === -1 || !events[index + offset], onclick: () => setEvent(view, events[index + offset], id) });
    const actual = ev.actual, expected = ev.expected;
    const interpretation = actual === null || expected === null ? '' : actual === expected ?
      'Observed power matched the expected median at the peak detector score.' :
      'Observed power was ' + kw(Math.abs(actual - expected)) + (actual < expected ? ' below' : ' above') + ' the expected median at the peak detector score.';
    node.append(el('div', { class: 'chronos-investigation-head' },
      el('div', {},
        el('h4', { id: 'chronos-event-title', tabindex: '-1', text: 'Unclassified candidate anomaly' }),
        el('p', { class: 'ink2', text: H.stamp(ev.start) + ' · ' + ev.duration + ' h · ' + direction[ev.direction] })),
      el('div', { class: 'chronos-event-actions' },
        step(-1, 'Previous', 'chronos-prev-event'), step(1, 'Next', 'chronos-next-event'),
        el('button', { type: 'button', class: 'btn', text: 'Close event', onclick: () => setEvent(view, null) }))),
    el('dl', { class: 'chronos-peak' }, fact('Observed at peak', kw(actual)), fact('Expected at peak', kw(expected))),
    interpretation && el('p', { class: 'ink2', text: interpretation }),
    el('dl', { class: 'chronos-facts' }, fact('Event ID', ev.id), fact('End (exclusive)', H.stamp(ev.end)), fact('Direction (exported)', direction[ev.direction])),
    el('p', { class: 'muted', text: 'Facilities verification is needed to interpret this candidate event.' }));
    node.append(DC.calendar.context(ev), DC.weather.context(ev), DC.realAnomalies.detectionDetails(ev));
    const rows = all.context(ev);
    if (rows.length) {
      node.append(el('p', { class: 'ink2', text: 'Hourly context · up to 24 hours on either side · kW' }));
      appendChart(node, 'chronos-context-chart', rows, [ev], ev, null, true);
    }
    return node;
  }

  function eventTable(events, selected, view, options = {}) {
    const compact = options.compact === true;
    const headings = [...(compact ? ['Meter'] : []), 'Start', 'Duration', 'Power difference at score peak (kW)', 'Status', 'Action'];
    const head = el('thead', {}, el('tr', {}, headings.map(text => el('th', { scope: 'col', text,
      class: compact && ['Duration', 'Power difference at score peak (kW)'].includes(text) ? 'num' : '',
      title: text === 'Power difference at score peak (kW)' ? usageHelp : null }))));
    const body = el('tbody', {}, events.map(event => {
      const active = event.id === selected?.id;
      const time = el('time', { datetime: new Date(event.start).toISOString(), title: H.stamp(event.start), text: H.axisStamp(event.start).join(' · ') });
      const difference = usageDifference(event);
      const cells = [...(compact ? [el('td', { class: 'queue-meter', text: event.meter })] : []),
        el('td', {}, DC.realAnomalies.eventLink(event, time), DC.calendar.tag(event), DC.weather.tag(event)),
        el('td', { class: compact ? 'num' : '', text: event.duration + ' h' }),
        el('td', { class: compact ? 'num' : '', 'data-score-peak-delta': difference, title: usageText(difference) },
          compact ? deviationCell(difference, options.deviationMax) : usageText(difference)),
        el('td', {}, el('span', { class: 'status', title: 'Saved operator review status in this browser only',
          text: DC.realReview.statusLabel(options.statuses ? options.statuses.get(event.id) : DC.realReview.savedStatus(S.bundle.reviewIdentity, event)) })),
        el('td', {}, el('button', { type: 'button', class: 'btn', 'aria-pressed': String(active), 'aria-label': 'Inspect event on ' + H.stamp(event.start),
          'data-focus-key': event.id, text: compact ? 'Inspect' : active ? 'Selected' : 'Inspect', onclick: () => setEvent(view, event) }))];
      return DC.ui.eventRow(event.id, active, () => S.open(event), ...cells);
    }));
    const wrapper = el('div', { class: 'table-wrap chronos-event-table', tabindex: '0', role: 'region', 'aria-label': 'Candidate event table',
      onscroll: event => { view.logTop = event.currentTarget.scrollTop; } },
      el('table', { id: options.id || 'chronos-event-list', class: compact ? 'candidate-queue' : '',
        'aria-describedby': compact ? 'real-event-usage-help' : null }, head, body));
    requestAnimationFrame(() => { if (wrapper.isConnected) wrapper.scrollTop = view.logTop; });
    return wrapper;
  }
  function deviationCell(value, max) {
    if (value === null) return el('span', { class: 'muted', text: 'Unavailable' });
    const width = Math.abs(value) / max * 50;
    const mark = value === 0 ? null : el('span', { class: 'deviation-bar ' + (value < 0 ? 'below' : 'above') });
    if (mark) mark.style.width = width + '%';
    const magnitude = Math.abs(value);
    const text = (value < 0 ? '−' : value > 0 ? '+' : '') + (magnitude && magnitude < .005 ?
      magnitude.toExponential(2) : magnitude.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + ' kW';
    return el('div', { class: 'deviation-cell' }, el('span', { class: 'deviation-track', 'aria-hidden': 'true' }, mark), el('span', { text }));
  }

  function anomalies(meter, all, selected, view) {
    const c = DC.ui.card('Candidate events', 'Grouped Chronos-2 detections');
    c.card.id = 'building-anomalies';
    const shared = S.bundle.select(meter, S.state.from, S.state.to);
    const [chartFrom, chartTo] = bounds(all, view);
    const from = [S.state.from, chartFrom].filter(Boolean).sort().at(-1) || '';
    const to = [S.state.to, chartTo].filter(Boolean).sort()[0] || '';
    const scope = view.list === 'window' ? S.bundle.select(meter, from, to) : shared;
    const order = { date: (a, b) => a.start - b.start, newest: (a, b) => b.start - a.start,
      duration: (a, b) => b.duration - a.duration, score: (a, b) => {
        const left = usageDifference(a), right = usageDifference(b);
        if (left === null) return right === null ? 0 : 1;
        if (right === null) return -1;
        return Math.abs(right) - Math.abs(left);
      } };
    const review = DC.realReview.tableView(S.bundle.reviewIdentity, scope.events, 'chronos-review-filter', () => { view.logTop = 0; redraw(); });
    const events = DC.weather.filterEvents(DC.calendar.filterEvents(review.events)).slice().sort(order[view.order]);
    c.tools.append(review.control, DC.calendar.filterControl('chronos-calendar-filter', () => { view.logTop = 0; redraw(); }),
      DC.weather.filterControl('chronos-weather-filter', () => { view.logTop = 0; redraw(); }));
    c.tools.append(el('select', { class: 'mini-select', id: 'chronos-event-sort', 'aria-label': 'Sort candidate events',
      onchange: event => { view.order = event.target.value; view.logTop = 0; redraw(); } },
    [['date', 'Oldest first'], ['newest', 'Newest first'], ['duration', 'Longest duration'], ['score', 'Largest usage difference']].map(([value, text]) =>
      el('option', { value, selected: value === view.order, text }))));
    c.body.append(DC.realAnomalies.filters('building-events'));
    if (selected) c.body.append(investigation(selected, all, events, view));
    c.body.append(el('div', { class: 'chronos-log-controls' },
      DC.ui.segmented([['all', 'All detection dates'], ['window', 'Selected dates']], view.list, list => {
        view.list = list; view.logTop = 0; redraw();
      }, 'Event list dates'),
      el('p', { class: 'ink2', id: 'chronos-event-count', text: scope.scoredHours ?
        events.length + ' of ' + scope.events.length + ' candidate events match review status' +
          (DC.calendar.state.filter !== 'all' ? ' and calendar filter' : '') +
          (DC.weather.state.filter !== 'all' ? ' and weather filter' : '') +
          (scope.skipped.events ? ' matched · total unavailable' : ' · ' + DC.fmt.int(scope.scoredHours) + ' scored detection hours') :
        'No scored detection hours in this range.' })));
    c.body.append(review.note, el('p', { class: 'muted', text: usageHelp }));
    if (events.length) c.body.append(eventTable(events, selected, view, { statuses: review.statuses }));
    else c.body.append(el('p', { class: 'empty', text: 'No candidate events match the selected dates, review status, calendar and weather filters.' }));
    return c.card;
  }

  function provenance(scope) {
    const filled = scope.rows.filter(row => row.filled).length;
    const unjoined = scope.skipped.forecasts + scope.skipped.predictions;
    return el('details', { class: 'disclosure chronos-method' },
      el('summary', { text: 'Model provenance and data quality' }),
      el('p', { text: A.MODEL + ' · committed DERCONNECT CSV exports · hourly mean total active power (A+B+C) in kW. Source measurement calibration is unverified.' }),
      el('p', { text: 'The detector uses an assumed-normal calibration period. Candidate counts use detection-period events. Mean and peak use readings explicitly marked as measured. Interpolated hours can appear in the chart and are identified in hover details.' }),
      el('p', { text: 'Interpolated observations in the selected dates · ' + filled + '. Forecast and prediction rows excluded for missing or invalid UTC hours across this meter’s export · ' + unjoined + '.' }),
      scope.skipped.events ? el('p', { text: 'Some event intervals have invalid UTC bounds or no matching detection hours.' }) : null,
      scope.unscoredHours ? el('p', { text: 'Detection hours with incomplete scores or flags in the selected dates · ' + scope.unscoredHours + '.' }) : null);
  }

  function append(root, meter) {
    const all = full(meter);
    if (!all?.rows.length) {
      const c = DC.ui.card('Candidate events', '');
      c.card.id = 'building-anomalies';
      c.body.append(el('p', { class: 'empty', id: 'buildings-detector-unavailable', text: 'No Chronos-2 outputs are available for this meter.' }));
      root.append(c.card);
      return;
    }
    const view = profileState(meter);
    const requestedTime = new URLSearchParams(location.hash.split('?')[1] || '').get('at');
    if (view.readingKey !== requestedTime) {
      view.readingKey = requestedTime; view.readingTime = null; view.readingUnavailable = false;
      if (requestedTime !== null) {
        const parsed = DC.csv.parseTimestamp(requestedTime);
        const reading = parsed?.zoned ? all.rows.find(row => row.time === parsed.ms) : null;
        S.select(null); view.focused = true;
        if (reading?.flag === true && S.measuredPair(reading)) view.readingTime = reading.time;
        else view.readingUnavailable = true;
      }
    }
    const [from, to] = bounds(all, view);
    const scope = view.preset === 'full' ? all : S.bundle.select(meter, from, to);
    const selected = all.events.find(event => event.id === S.state.selected);
    root.append(analysis(view, scope, all, selected, from, to), metrics(scope, from, to), anomalies(meter, all, selected, view));
    return provenance(scope);
  }

  DC.chronosBuildings = { start, notice, fallback, append, full, eventCount, period, appendChart, provenance, eventTable, usageHelp,
    usageDifference, usageLabel: event => usageText(usageDifference(event)),
    get showBand() { return showBand; }, get bundle() { return S.bundle; } };
})();
