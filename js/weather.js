/* Weather context for real DERCONNECT candidate events (Open-Meteo historical data for the UCSD
   campus). Flags unusual heat/cold relative to the recent same-hour norm, heavy rain, strong wind
   and thunderstorms, and phrases them as possible explanations for review. The Chronos-2 forecasts
   do not use weather, so weather-driven load changes can appear as candidate events. Weather
   context never changes detections, scores or review status. */
(function () {
  'use strict';
  const DC = window.DC, el = DC.el, HOUR = 3600000;
  // Documented screening thresholds (see README). Departures compare each hour with the mean of
  // the same UTC hour on the previous 14 days (at least 7 available), so they follow the season.
  const T = Object.freeze({
    heatDeparture: 6, coldDeparture: -6, heatAbsolute: 30, coldAbsolute: 3,
    heavyRainHour: 7.6, rainDay: 12.7, windSustained: 50, windGust: 74,
    normDays: 14, normMinDays: 7, leadHours: 3,
  });
  const THUNDER = new Set([95, 96, 99]);
  const KINDS = {
    thunder: { label: 'Thunderstorm', rank: 6, drastic: true, storm: true },
    heavy_rain: { label: 'Heavy rain', rank: 5, drastic: true, storm: true },
    wind: { label: 'Strong wind', rank: 4, drastic: true, storm: true },
    heat: { label: 'Unusual heat', rank: 3, drastic: true },
    cold: { label: 'Unusual cold', rank: 2, drastic: true },
    rain_day: { label: 'Rainy day', rank: 1, drastic: false, storm: false },
  };
  const VARS = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'precipitation', 'weather_code', 'cloud_cover', 'wind_speed_10m', 'wind_gusts_10m'];
  const state = { filter: 'all' };

  function validate(raw) {
    if (!raw || raw.version !== 1 || raw.timezone !== 'UTC' || !raw.hourly || !Array.isArray(raw.hourly.time) || !raw.source) {
      throw new Error('Unsupported weather file.');
    }
    const n = raw.hourly.time.length;
    if (!n) throw new Error('Weather file has no hours.');
    const time = raw.hourly.time.map(stamp => {
      if (typeof stamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:00:00Z$/.test(stamp)) throw new Error('Invalid weather timestamp.');
      return Date.parse(stamp);
    });
    for (let i = 1; i < n; i++) if (time[i] - time[i - 1] !== HOUR) throw new Error('Weather hours are not contiguous.');
    const columns = {};
    for (const v of VARS) {
      const values = raw.hourly[v];
      if (!Array.isArray(values) || values.length !== n || values.some(x => x !== null && !(typeof x === 'number' && Number.isFinite(x)))) {
        throw new Error('Invalid weather variable ' + v + '.');
      }
      columns[v] = values;
    }
    return { time, columns, n, source: raw.source, location: raw.location || {}, start: time[0] };
  }

  let data = null, error = '';
  try { data = validate(window.DERCONNECT_WEATHER); } catch (err) { error = err.message; }

  // Derived per-hour values: 14-day same-hour norm, departure and campus-day rain totals.
  let norm = [], dayRain = new Map(), dayOf = [];
  if (data) {
    const temp = data.columns.temperature_2m;
    norm = temp.map((_, i) => {
      let sum = 0, count = 0;
      for (let k = 1; k <= T.normDays; k++) {
        const v = temp[i - 24 * k];
        if (i - 24 * k >= 0 && v !== null) { sum += v; count++; }
      }
      return count >= T.normMinDays ? sum / count : null;
    });
    dayOf = data.time.map(t => DC.history.localDay(t));
    data.columns.precipitation.forEach((p, i) => { if (p !== null) dayRain.set(dayOf[i], (dayRain.get(dayOf[i]) || 0) + p); });
  }
  const index = time => {
    if (!data || !Number.isFinite(time)) return -1;
    const i = Math.round((time - data.start) / HOUR);
    return i >= 0 && i < data.n && data.time[i] === time ? i : -1;
  };
  const round1 = v => Math.round(v * 10) / 10;

  function hour(time) {
    const i = index(time);
    if (i < 0) return null;
    const c = data.columns, temp = c.temperature_2m[i];
    const departure = temp !== null && norm[i] !== null ? temp - norm[i] : null;
    const flags = [];
    if (c.weather_code[i] !== null && THUNDER.has(c.weather_code[i])) flags.push('thunder');
    if (c.precipitation[i] !== null && c.precipitation[i] >= T.heavyRainHour) flags.push('heavy_rain');
    if ((c.wind_speed_10m[i] ?? 0) >= T.windSustained || (c.wind_gusts_10m[i] ?? 0) >= T.windGust) flags.push('wind');
    if ((departure !== null && departure >= T.heatDeparture) || (temp !== null && temp >= T.heatAbsolute)) flags.push('heat');
    if ((departure !== null && departure <= T.coldDeparture) || (temp !== null && temp <= T.coldAbsolute)) flags.push('cold');
    if ((dayRain.get(dayOf[i]) || 0) >= T.rainDay) flags.push('rain_day');
    return { time, temp, apparent: c.apparent_temperature[i], humidity: c.relative_humidity_2m[i], precip: c.precipitation[i],
      dayRain: dayRain.get(dayOf[i]) ?? null, code: c.weather_code[i], cloud: c.cloud_cover[i], wind: c.wind_speed_10m[i],
      gust: c.wind_gusts_10m[i], norm: norm[i], departure, flags };
  }

  /* Summary over the event hours plus the preceding lead hours (building response can lag weather). */
  function forEvent(event) {
    if (!data || !Number.isFinite(event?.start) || !Number.isFinite(event?.end) || event.end <= event.start) return null;
    const hours = [];
    for (let t = event.start - T.leadHours * HOUR; t < event.end; t += HOUR) { const h = hour(t); if (h) hours.push(h); }
    if (!hours.length) return null;
    const pick = (key, fn) => { const v = hours.map(h => h[key]).filter(x => x !== null); return v.length ? fn(...v) : null; };
    const flags = Array.from(new Set(hours.flatMap(h => h.flags))).sort((a, b) => KINDS[b].rank - KINDS[a].rank);
    return { hours, flags, expected: Math.round((event.end - event.start) / HOUR) + T.leadHours,
      maxTemp: pick('temp', Math.max), minTemp: pick('temp', Math.min),
      maxDeparture: pick('departure', Math.max), minDeparture: pick('departure', Math.min),
      precip: hours.reduce((s, h) => s + (h.precip || 0), 0), dayRain: pick('dayRain', Math.max),
      maxGust: pick('gust', Math.max), maxWind: pick('wind', Math.max) };
  }
  const drastic = event => (forEvent(event)?.flags || []).some(k => KINDS[k].drastic);

  const fmtT = v => v === null ? 'unavailable' : round1(v).toFixed(1) + ' °C';
  const fmtD = v => v === null ? 'unavailable' : (v > 0 ? '+' : '') + round1(v).toFixed(1) + ' °C';
  function conditions(w) {
    const parts = [];
    if (w.maxTemp !== null) parts.push('temperature ' + fmtT(w.minTemp) + ' to ' + fmtT(w.maxTemp));
    if (w.maxDeparture !== null) parts.push('departure from the 14-day same-hour norm ' + fmtD(w.minDeparture) + ' to ' + fmtD(w.maxDeparture));
    parts.push('rain ' + round1(w.precip).toFixed(1) + ' mm' + (w.dayRain ? ' (' + round1(w.dayRain).toFixed(1) + ' mm that day)' : ''));
    if (w.maxGust !== null) parts.push('gusts up to ' + Math.round(w.maxGust) + ' km/h');
    return parts.join('; ');
  }
  const labels = flags => flags.map(k => KINDS[k].label.toLowerCase()).join(', ');

  /* verdict: possible | contrary | context | none | unavailable */
  function explanation(event) {
    const w = forEvent(event);
    if (!w) return { verdict: 'unavailable', weather: null, text: data ? 'Weather data does not cover this event.' : 'Weather data unavailable: ' + error };
    const storms = w.flags.filter(k => KINDS[k].storm), heat = w.flags.includes('heat'), cold = w.flags.includes('cold');
    const stormNote = storms.length ? ' Storm conditions (' + labels(storms) + ') can also cause outages, voltage disturbances or occupancy changes; check outage or power-quality records.' : '';
    const why = 'Conditions during the event and the 3 hours before: ' + conditions(w) + '.';
    if ((heat || cold) && event.direction === 'above') {
      return { verdict: 'possible', weather: w, text: 'Possible explanation (unverified): ' + (heat ? 'unusually hot weather can raise cooling (HVAC) load.' :
        'unusually cold weather can raise heating and fan load in some buildings.') + ' ' + why +
        ' The Chronos-2 forecast does not use weather, so weather-driven changes can be flagged as candidates.' + stormNote };
    }
    if ((heat || cold) && event.direction === 'below') {
      return { verdict: 'contrary', weather: w, text: 'Unusual ' + (heat ? 'heat' : 'cold') + ' would normally increase power use, so lower-than-expected use is not explained by temperature. ' + why + stormNote };
    }
    if (storms.length || heat || cold) {
      return { verdict: 'context', weather: w, text: 'Weather context: ' + labels(w.flags.filter(k => KINDS[k].drastic)) + '. ' + why + stormNote };
    }
    if (w.flags.includes('rain_day')) {
      return { verdict: 'context', weather: w, text: 'Weather context: rainy day. Occupancy or lighting changes on rainy days are unlikely to explain a large deviation on their own. ' + why };
    }
    return { verdict: 'none', weather: w, text: 'No unusual weather: ' + conditions(w) + '. Weather does not appear to explain this event.' };
  }

  function tag(event) {
    const w = forEvent(event);
    const top = w?.flags.find(k => KINDS[k].drastic);
    if (!top) return null;
    return el('span', { class: 'weather-tag', 'data-weather-tag': top, title: 'Weather: ' + conditions(w) }, 'Weather · ' + KINDS[top].label);
  }

  function miniChart(w) {
    const node = el('div', { class: 'chart weather-chart', 'aria-label': 'Temperature and 14-day norm around the event' });
    const hours = [];
    const first = w.hours[0].time - 21 * HOUR, last = w.hours.at(-1).time + 24 * HOUR;
    for (let t = first; t <= last; t += HOUR) { const h = hour(t); if (h) hours.push(h); }
    if (hours.length < 2) return null;
    const origin = hours[0].time, at = new Map(hours.map(h => [(h.time - origin) / HOUR, h]));
    const lastI = (hours.at(-1).time - origin) / HOUR;
    const eventStart = (w.hours[0].time + T.leadHours * HOUR - origin) / HOUR, eventEnd = (w.hours.at(-1).time + HOUR - origin) / HOUR;
    requestAnimationFrame(() => {
      if (!node.isConnected) return;
      DC.charts.timeSeries(node, {
        t0: 0, t1: lastI + 1, height: 150, centerBins: true, yLabel: '°C', zero: false,
        ariaLabel: 'Hourly temperature and the 14-day same-hour norm around the event',
        series: [{ get: i => at.get(i)?.norm ?? null, color: DC.css('--expected'), dash: '4 3', width: 1.5 },
          { get: i => at.get(i)?.temp ?? null, color: DC.css('--actual'), width: 1.8 }],
        intervals: [{ start: eventStart, end: eventEnd, color: DC.css('--accent') }],
        xFormat: i => DC.history.axisStamp(origin + i * HOUR)[0],
        tooltip: i => {
          const h = at.get(i);
          return h && { title: DC.history.stamp(h.time), rows: [
            { label: 'Temperature', value: fmtT(h.temp), color: DC.css('--actual') },
            { label: '14-day same-hour norm', value: fmtT(h.norm), color: DC.css('--expected'), kind: 'dash' },
            { label: 'Rain', value: h.precip === null ? 'unavailable' : h.precip.toFixed(1) + ' mm' },
            { label: 'Wind / gusts', value: (h.wind === null ? '–' : Math.round(h.wind)) + ' / ' + (h.gust === null ? '–' : Math.round(h.gust)) + ' km/h' }] };
        },
      });
    });
    return node;
  }

  function context(event) {
    const result = explanation(event);
    const box = el('section', { class: 'weather-context weather-' + result.verdict, 'data-weather-verdict': result.verdict, 'aria-label': 'Weather context' },
      el('h4', { text: 'Weather context' }), el('p', { text: result.text }));
    if (result.weather) {
      const chart = miniChart(result.weather);
      if (chart) box.append(chart, DC.ui.legend([{ kind: 'line', color: DC.css('--actual'), label: 'Temperature' },
        { kind: 'dash', color: DC.css('--expected'), label: '14-day same-hour norm' }, { kind: 'box', color: DC.css('--accent'), label: 'Event interval' }]));
    }
    if (data) box.append(attribution());
    return box;
  }
  function attribution() {
    return el('p', { class: 'muted' }, 'Source: ', el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener', text: data.source.attribution || 'Open-Meteo.com' }),
      ' (' + (data.source.license || 'CC BY 4.0') + '), hourly model data for ' + (data.location.name || 'the UCSD campus') + '. Screening thresholds are documented in the README.');
  }

  function tooltipRow(time) {
    const h = hour(time);
    if (!h || h.temp === null) return null;
    const flags = h.flags.filter(k => KINDS[k].drastic);
    return { label: 'Weather', value: fmtT(h.temp) + (h.departure === null ? '' : ' (' + fmtD(h.departure) + ' vs norm)') +
      (h.precip ? ' · ' + h.precip.toFixed(1) + ' mm' : '') + (flags.length ? ' · ' + labels(flags) : '') };
  }

  const FILTERS = [['all', 'All weather'], ['drastic', 'Unusual weather'], ['regular', 'Excluding unusual weather']];
  function filterEvents(events) {
    if (state.filter === 'drastic') return events.filter(drastic);
    if (state.filter === 'regular') return events.filter(event => !drastic(event));
    return events;
  }
  function filterControl(id, onChange) {
    const select = el('select', { id, class: 'mini-select', onchange: evt => { state.filter = evt.target.value; onChange(); } },
      FILTERS.map(([value, text]) => el('option', { value, text, selected: value === state.filter })));
    return el('label', { class: 'filter', for: id, title: 'Unusual weather: heat or cold vs the 14-day norm, heavy rain, strong wind or thunderstorms (Open-Meteo).' },
      el('span', { text: 'Weather' }), select);
  }
  function setFilter(value) {
    if (!FILTERS.some(([v]) => v === value)) throw new Error('Unsupported weather filter.');
    state.filter = value;
  }
  const filterLabel = () => FILTERS.find(([v]) => v === state.filter)[1].toLowerCase();

  function overviewNote(events, onShow) {
    if (!data) return el('p', { class: 'muted', id: 'real-weather-summary', text: 'Weather data unavailable: ' + error });
    const matched = events.filter(drastic);
    const possible = events.filter(e => explanation(e).verdict === 'possible').length;
    const p = el('p', { class: 'note-box weather-summary', id: 'real-weather-summary' },
      matched.length + ' of ' + events.length + ' candidate events overlap unusual weather; for ' + possible +
      ', the weather is a possible explanation (higher use during unusual heat or cold). ');
    if (matched.length) p.append(el('button', { type: 'button', class: 'btn', text: 'Show these events', onclick: onShow }));
    return p;
  }

  DC.weather = { THRESHOLDS: T, KINDS, state, validate, hour, forEvent, drastic, explanation, tag, context, tooltipRow,
    filterEvents, filterControl, setFilter, filterLabel, overviewNote,
    get available() { return Boolean(data); }, get error() { return error; }, get coverage() { return data ? [data.time[0], data.time.at(-1)] : null; } };
})();
