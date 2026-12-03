const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');

const HOUR = 3600000;
const plain = value => JSON.parse(JSON.stringify(value));
const same = (actual, expected) => assert.deepEqual(plain(actual), plain(expected));
const utc = iso => Date.parse(iso);

/* Synthetic fixture: Feb 1 – Mar 31 2026 UTC, mild diurnal cycle, with injected weather on known hours. */
function fixture(mutate) {
  const start = utc('2026-02-01T00:00:00Z'), n = 59 * 24;
  const hourly = { time: [], temperature_2m: [], apparent_temperature: [], relative_humidity_2m: [], precipitation: [],
    weather_code: [], cloud_cover: [], wind_speed_10m: [], wind_gusts_10m: [] };
  for (let i = 0; i < n; i++) {
    const t = start + i * HOUR, h = new Date(t).getUTCHours();
    let temp = 15 + 4 * Math.sin((h - 9) / 24 * 2 * Math.PI);
    if (t >= utc('2026-03-20T16:00:00Z') && t < utc('2026-03-21T02:00:00Z')) temp += 10; // heat spell
    if (t >= utc('2026-03-27T10:00:00Z') && t < utc('2026-03-27T16:00:00Z')) temp -= 9; // cold snap
    hourly.time.push(new Date(t).toISOString().replace('.000Z', 'Z'));
    hourly.temperature_2m.push(Math.round(temp * 10) / 10);
    hourly.apparent_temperature.push(Math.round(temp * 10) / 10);
    hourly.relative_humidity_2m.push(70);
    hourly.precipitation.push(t === utc('2026-03-22T10:00:00Z') ? 9 : t === utc('2026-03-29T10:00:00Z') ? 3 : 0);
    hourly.weather_code.push(t === utc('2026-03-25T03:00:00Z') ? 95 : 1);
    hourly.cloud_cover.push(30);
    hourly.wind_speed_10m.push(12);
    hourly.wind_gusts_10m.push(t === utc('2026-03-24T20:00:00Z') ? 80 : 25);
  }
  const raw = { version: 1, timezone: 'UTC', source: { attribution: 'Weather data by Open-Meteo.com', license: 'CC BY 4.0' },
    location: { name: 'Test campus' }, hourly };
  return mutate ? mutate(raw) : raw;
}
function context(weather = fixture()) {
  const c = { console, URL, Intl, Date, Map, Set, document: { querySelector: () => null }, requestAnimationFrame: () => {} };
  c.window = c;
  vm.createContext(c);
  for (const file of ['js/csv.js', 'js/real-data.js']) vm.runInContext(fs.readFileSync(file, 'utf8'), c);
  const DC = c.DC;
  DC.el = (tag, attrs = {}, ...children) => ({ tag, attrs, children, append(...k) { children.push(...k); } });
  DC.css = () => '#000000';
  DC.ui = { legend: items => ({ legend: items }) };
  c.DERCONNECT_WEATHER = weather;
  vm.runInContext(fs.readFileSync('js/weather.js', 'utf8'), c);
  return DC;
}
const event = (iso, hours, direction) => ({ id: 'e', start: utc(iso), end: utc(iso) + hours * HOUR, direction });

test('fixture validates; per-hour norm needs 7 prior days and follows the same UTC hour', () => {
  const DC = context();
  assert.equal(DC.weather.available, true, DC.weather.error);
  assert.equal(DC.weather.hour(utc('2026-02-03T12:00:00Z')).norm, null); // only 2 prior days
  const h = DC.weather.hour(utc('2026-03-10T12:00:00Z'));
  assert.ok(Math.abs(h.departure) < 0.11);
  same(h.flags, []);
  assert.equal(DC.weather.hour(utc('2026-05-01T00:00:00Z')), null); // outside coverage
});

test('flags heat, cold, heavy rain, wind and thunderstorms from documented thresholds', () => {
  const DC = context();
  same(DC.weather.hour(utc('2026-03-20T20:00:00Z')).flags, ['heat']);
  same(DC.weather.hour(utc('2026-03-27T12:00:00Z')).flags, ['cold']);
  same(DC.weather.hour(utc('2026-03-22T10:00:00Z')).flags, ['heavy_rain']);
  same(DC.weather.hour(utc('2026-03-24T20:00:00Z')).flags, ['wind']);
  same(DC.weather.hour(utc('2026-03-25T03:00:00Z')).flags, ['thunder']);
  same(DC.weather.hour(utc('2026-03-29T10:00:00Z')).flags, []); // 3 mm is below heavy rain and the rainy-day total
});

test('explanations depend on direction; storms are context; mild weather says it does not explain', () => {
  const DC = context();
  const heatAbove = DC.weather.explanation(event('2026-03-20T19:00:00Z', 2, 'above'));
  assert.equal(heatAbove.verdict, 'possible');
  assert.match(heatAbove.text, /^Possible explanation \(unverified\): unusually hot weather/);
  assert.match(heatAbove.text, /does not use weather/);
  assert.equal(DC.weather.explanation(event('2026-03-20T19:00:00Z', 1, 'below')).verdict, 'contrary');
  assert.equal(DC.weather.explanation(event('2026-03-27T11:00:00Z', 1, 'above')).verdict, 'possible');
  assert.equal(DC.weather.explanation(event('2026-03-20T19:00:00Z', 1, 'mixed')).verdict, 'context');
  const storm = DC.weather.explanation(event('2026-03-22T10:00:00Z', 1, 'below'));
  assert.equal(storm.verdict, 'context');
  assert.match(storm.text, /heavy rain/);
  const mild = DC.weather.explanation(event('2026-03-10T12:00:00Z', 1, 'above'));
  assert.equal(mild.verdict, 'none');
  assert.match(mild.text, /does not appear to explain/);
  assert.equal(DC.weather.explanation(event('2026-06-10T12:00:00Z', 1, 'above')).verdict, 'unavailable');
  for (const v of [heatAbove, storm, mild]) assert.doesNotMatch(v.text, /confirmed|caused by/i);
});

test('the 3 lead hours before an event are included', () => {
  const DC = context();
  // Event starts 2 h after the heavy-rain hour, so the lead window still sees it.
  same(DC.weather.forEvent(event('2026-03-22T12:00:00Z', 1, 'below')).flags, ['heavy_rain']);
  same(DC.weather.forEvent(event('2026-03-22T14:00:00Z', 1, 'below')).flags, []);
});

test('filters, tags and tooltip rows', () => {
  const DC = context();
  const events = [event('2026-03-20T19:00:00Z', 1, 'above'), event('2026-03-10T12:00:00Z', 1, 'above'), event('2026-03-25T03:00:00Z', 1, 'below')];
  assert.equal(DC.weather.filterEvents(events).length, 3);
  DC.weather.setFilter('drastic'); same(DC.weather.filterEvents(events), [events[0], events[2]]);
  DC.weather.setFilter('regular'); same(DC.weather.filterEvents(events), [events[1]]);
  assert.throws(() => DC.weather.setFilter('sunny'), /Unsupported/);
  assert.equal(DC.weather.tag(events[1]), null);
  assert.equal(DC.weather.tag(events[2]).children[0], 'Weather · Thunderstorm');
  assert.match(DC.weather.tooltipRow(utc('2026-03-20T20:00:00Z')).value, /°C \(\+\d+\.\d °C vs norm\) · unusual heat$/);
  assert.equal(DC.weather.tooltipRow(utc('2027-01-01T00:00:00Z')), null);
});

test('invalid weather files are rejected and the feature reports unavailable', () => {
  for (const mutate of [
    raw => ({ ...raw, version: 2 }),
    raw => ({ ...raw, hourly: { ...raw.hourly, time: raw.hourly.time.slice(1) } }),
    raw => ({ ...raw, hourly: { ...raw.hourly, time: [raw.hourly.time[0], raw.hourly.time[2], ...raw.hourly.time.slice(2)] } }),
    raw => ({ ...raw, hourly: { ...raw.hourly, precipitation: raw.hourly.precipitation.map((v, i) => i === 5 ? 'NaN' : v) } }),
  ]) {
    const DC = context(fixture(mutate));
    assert.equal(DC.weather.available, false);
    assert.equal(DC.weather.explanation(event('2026-03-20T19:00:00Z', 1, 'above')).verdict, 'unavailable');
    assert.equal(DC.weather.drastic(event('2026-03-20T19:00:00Z', 1, 'above')), false);
  }
});

test('committed Open-Meteo file and Chronos-2 export: weather context for real candidate events', () => {
  const c = { console, URL, Intl, Date, Map, Set, document: { querySelector: () => null }, requestAnimationFrame: () => {} };
  c.window = c;
  vm.createContext(c);
  for (const file of ['js/csv.js', 'js/real-data.js', 'js/chronos2.js', 'data/weather/open-meteo-ucsd.js']) vm.runInContext(fs.readFileSync(file, 'utf8'), c);
  const DC = c.DC;
  DC.el = (tag, attrs = {}, ...children) => ({ tag, attrs, children, append() {} });
  DC.css = () => '#000000';
  DC.ui = { legend: () => ({}) };
  vm.runInContext(fs.readFileSync('js/weather.js', 'utf8'), c);
  assert.equal(DC.weather.available, true, DC.weather.error);
  assert.equal(c.DERCONNECT_WEATHER.hourly.time.length, 4392);
  const dir = 'data/anomaly/chronos2-ft-5k/chronos2-ft-5k-';
  const bundle = DC.chronos2.parse(Object.fromEntries(['forecasts', 'predictions', 'events'].map(n => [n, fs.readFileSync(dir + n + '.csv', 'utf8')])));
  const events = bundle.meters.flatMap(m => bundle.select(m).events);
  const verdicts = {};
  for (const e of events) { const v = DC.weather.explanation(e).verdict; verdicts[v] = (verdicts[v] || 0) + 1; }
  same(verdicts, { none: 102, possible: 2, contrary: 2 });
  assert.equal(events.filter(DC.weather.drastic).length, 4);
  assert.equal(DC.weather.explanation(events.find(e => e.id === 'chronos2-ft-5k-E3020-003')).verdict, 'possible');
});
