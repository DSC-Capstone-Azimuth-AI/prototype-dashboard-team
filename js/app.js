/* Boot: filters, routing, theme, banner. Sections render themselves from DC.state. */
(function () {
  "use strict";
  const DC = window.DC, D = DC.D, M = DC.META, $ = DC.$;
  const SECTIONS = ["overview", "investigate", "buildings", "models", "upload", "export", "historical"];

  // ---------- filters ----------
  const fill = (sel, options, value) => {
    DC.clear(sel);
    for (const [v, label] of options) sel.append(DC.el("option", { value: v, text: label }));
    sel.value = options.some(([v]) => v === value) ? value : options[0][0];
    return sel.value;
  };
  const realListFilters = () => DC.history.session.source === 'historical' && ['overview', 'investigate'].includes(DC.state.section);
  function buildRealFilters() {
    const S = DC.chronos2.session;
    S.start();
    fill($('#f-range'), [['all', 'All loaded dates'], ['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days'], ['custom', 'Custom…']], S.state.range);
    fill($('#f-meter'), [['all', 'All meters'], ...(S.bundle?.meters || []).map(id => [id, id])], S.state.meter);
    $('#f-range').disabled = $('#f-meter').disabled = S.status !== 'ready';
    const custom = S.state.range === 'custom';
    $('#f-from').hidden = $('#f-to').hidden = !custom;
    for (const key of ['from', 'to']) {
      const input = $('#f-' + key);
      input.value = S.state[key]; input.removeAttribute('min'); input.removeAttribute('max');
    }
    contextualFilters();
    const scope = S.scope();
    $('#filter-summary').textContent = S.status === 'ready' ?
      `${scope.events.length} candidates · ${S.state.meter === 'all' ? 'All meters' : S.state.meter} · ${S.state.range === 'all' ? 'All loaded dates' : (S.state.from || 'Loaded start') + ' to ' + (S.state.to || 'loaded end')} · Campus time` :
      'Real event list filters · model results ' + (S.status === 'loading' ? 'loading…' : 'unavailable');
  }
  function buildFilters() {
    if (realListFilters()) { buildRealFilters(); return; }
    $('#f-range').disabled = $('#f-meter').disabled = false;
    fill($('#f-range'), [['7', 'Last 7 days'], ['14', 'Last 14 days'], ['monitor', 'Monitoring period (6 wk)'], ['all', 'Full history (12 wk)'], ['custom', 'Custom…']], DC.state.range);
    const s = DC.state;
    fill($("#f-subgrid"), [["all", "All sub-grids"], ...D.subgrids.map((g) => [g.id, g.name])], s.subgrid);
    const bOpts = D.buildings.filter((b) => s.subgrid === "all" || b.subgrid === s.subgrid).map((b) => [b.id, b.name]);
    const b = fill($("#f-building"), [["all", "All buildings"], ...bOpts], s.building);
    const mOpts = D.meters.filter((m) => (s.subgrid === "all" || DC.buildingById[m.building].subgrid === s.subgrid) && (b === "all" || m.building === b))
      .map((m) => [m.id, m.id + (m.kind === "pv" ? " (PV)" : " (main)")]);
    const m = fill($("#f-meter"), [["all", "All meters"], ...mOpts], s.meter);
    fill($("#f-type"), [["all", "All types"], ...DC.TYPES.map((t) => [t.id, t.label])], s.type);
    fill($("#f-severity"), [["all", "All severities"], ...DC.SEVERITIES.map((v) => [v.id, v.label])], s.severity);
    fill($("#f-status"), [["all", "All statuses"], ["open", "Open (not dismissed)"], ...DC.STATUSES.map((v) => [v.id, v.label])], s.status);
    fill($("#f-detector"), D.detectors.map((d) => [d.id, d.label]), s.detector);
    $("#f-range").value = s.range;
    const custom = s.range === "custom";
    $("#f-from").hidden = !custom; $("#f-to").hidden = !custom;
    $("#f-from").value = DC.time.isoDate(s.t0); $("#f-to").value = DC.time.isoDate(Math.max(s.t0, s.t1 - 1));
    $("#f-from").min = $("#f-to").min = DC.time.isoDate(0);
    $("#f-from").max = $("#f-to").max = DC.time.isoDate(M.n - 1);
    if (b !== s.building || m !== s.meter) DC.setState({ building: b, meter: m }, { silent: true });
    contextualFilters();
    summary();
  }
  function contextualFilters() {
    const s = DC.state, detail = !!s.routeId;
    const real = realListFilters();
    const primary = real ? ["range", "meter"] : s.section === "overview" ? ["range", "building"] : s.section === "investigate" ? ["range", "building", "severity", "status"] : s.section === "models" ? ["detector", "range"] : (s.profile ? ["range", "detector"] : ["range"]);
    const filters = $("#filters");
    const historicalOverview = ["overview", "buildings", "investigate"].includes(s.section) && DC.history.session.source === "historical";
    filters.setAttribute("aria-label", real ? "Real event list filters" : "Filters");
    filters.hidden = (historicalOverview && !real) || ["buildings", "upload", "export", "historical"].includes(s.section) || (detail && s.section === "investigate");
    $("#data-banner").hidden = historicalOverview || ["upload", "historical"].includes(s.section);
    for (const id of ["range", "subgrid", "building", "meter", "type", "severity", "status", "detector"]) {
      const node = $("#f-" + id).closest(".filter");
      node.hidden = real && !primary.includes(id);
      (primary.includes(id) ? filters : $("#advanced-filter-body")).append(node);
    }
    $("#advanced-filters").hidden = real || !!s.profile;
    filters.append($("#advanced-filters"), $("#f-reset"), $("#filter-summary"));
  }
  function rangeFor(v) {
    if (v === "7") return [M.n - 7 * 24, M.n];
    if (v === "14") return [M.n - 14 * 24, M.n];
    if (v === "all") return [0, M.n];
    return [M.clean_prefix, M.n];
  }
  function summary() {
    const n = DC.state.profile ? DC.allEvents().filter(e => e.building === DC.state.profile && e.start < DC.state.t1 && DC.state.t0 < e.end).length : DC.events().length;
    const s = DC.state;
    $("#filter-summary").textContent = `${n} event${n === 1 ? "" : "s"} · ${DC.time.day(s.t0)} – ${DC.time.day(s.t1 - 1)} · ${DC.det().label}`;
  }
  function wireFilters() {
    const on = (id, fn) => $(id).addEventListener("change", (e) => fn(e.target.value));
    on("#f-range", (v) => {
      if (realListFilters()) { DC.chronos2.session.setRange(v); DC.setState({}); return; }
      if (v === "custom") return DC.setState({ range: "custom" });
      const [t0, t1] = rangeFor(v);
      DC.setState({ range: v, t0, t1 });
    });
    const custom = () => {
      if (realListFilters()) { DC.chronos2.session.filter({ from: $('#f-from').value, to: $('#f-to').value }); DC.setState({}); return; }
      let a = DC.time.fromISODate($("#f-from").value), b = DC.time.fromISODate($("#f-to").value) + 24;
      if (!isFinite(a) || !isFinite(b)) return;
      a = Math.max(0, Math.min(a, M.n - 24)); b = Math.min(M.n, Math.max(b, a + 24));
      DC.setState({ range: "custom", t0: a, t1: b });
    };
    $("#f-from").addEventListener("change", custom);
    $("#f-to").addEventListener("change", custom);
    on("#f-subgrid", (v) => DC.setState({ subgrid: v, building: "all", meter: "all" }));
    on("#f-building", (v) => DC.setState({ building: v, meter: "all" }));
    on("#f-meter", (v) => {
      if (realListFilters()) { DC.chronos2.session.filter({ meter: v }); DC.setState({}); }
      else DC.setState({ meter: v });
    });
    on("#f-type", (v) => DC.setState({ type: v }));
    on("#f-severity", (v) => DC.setState({ severity: v }));
    on("#f-status", (v) => DC.setState({ status: v }));
    on("#f-detector", (v) => DC.setState({ detector: v, selected: null }));
    $("#f-reset").addEventListener("click", () => {
      if (realListFilters()) { DC.chronos2.session.filter({ meter: 'all', from: '', to: '' }); DC.setState({}); }
      else DC.setState(Object.assign({}, DC.DEFAULT, { section: DC.state.section, selected: DC.state.selected, profile: DC.state.profile, routeId: DC.state.routeId }));
    });
  }

  // ---------- routing ----------
  const menu = $("#workspace-menu");
  const nav = $("#workspace-nav");
  function setMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("open", open);
  }
  menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
      setMenu(false);
      menu.focus();
    }
  });
  nav.addEventListener("click", event => {
    const anchor = event.target.closest("a");
    if (!anchor || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    setMenu(false);
    if (location.hash === anchor.hash) finishRouteNavigation(true);
  });
  let lastRenderRoute = null, routeFocusPending = false;
  function inResearch() {
    return ["models", "export"].includes(DC.state.section) ||
      (["overview", "investigate", "buildings"].includes(DC.state.section) && DC.history.session.source === "synthetic");
  }
  function show(section) {
    const research = inResearch();
    const current = research ? "research" : section === "historical" ? "buildings" : section;
    for (const id of SECTIONS) $("#sec-" + id).classList.toggle("active", id === section);
    for (const link of nav.querySelectorAll("[data-section]")) {
      if (link.dataset.section === current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const researchNav = $(".research-nav");
    researchNav.hidden = !research;
    for (const link of researchNav.querySelectorAll("[data-research]")) {
      if (link.dataset.research === section) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }
  function finishRouteNavigation(force = false) {
    if (!routeFocusPending && !force) return;
    routeFocusPending = false;
    setMenu(false);
    window.scrollTo({ top: 0, behavior: "instant" });
    $("#main-content").focus({ preventScroll: true });
  }
  function renderKey(section = DC.state.section, id = DC.state.routeId) {
    return section + "/" + (id || "") + "/" + DC.history.session.source;
  }
  function renderContent() {
    buildFilters();
    const sec = DC.state.section;
    $("#data-banner").hidden = !inResearch();
    show(sec);
    if (DC.state.routeId && ((sec === "investigate" && !DC.chronos2.session.isRoute(DC.state.routeId) && !DC.eventById(DC.state.routeId)) || (sec === "buildings" && !DC.buildingById[DC.state.routeId] && !DC.realBuildings.isRoute(DC.state.routeId)))) {
      DC.clear($("#sec-" + sec)).append(DC.el("h2", { id: "h-" + sec, text: "Record unavailable" }), DC.el("p", { text: "This ID is not in the loaded dataset." }), DC.el("a", { href: DC.sectionHref(sec), text: "Back to " + (sec === "buildings" ? "buildings" : "anomaly list") }));
      lastRenderRoute = renderKey();
      finishRouteNavigation(); return;
    }
    const route = renderKey();
    const draw = () => DC.sections[sec].render($("#sec-" + sec));
    try {
      if (lastRenderRoute === route) DC.ui.refresh($("#sec-" + sec), draw); else draw();
      lastRenderRoute = route;
    } catch (err) { console.error(err); }
    finishRouteNavigation();
  }
  const scopes = {};
  const scopeKey = (source, section) => source + "/" + section;
  const scopeKeys = ["range", "t0", "t1", "subgrid", "building", "meter", "type", "severity", "status", "detector"];
  DC.reviewQueue = () => {
    scopes[scopeKey("synthetic", "investigate")] = Object.assign({}, DC.DEFAULT, Object.fromEntries(scopeKeys.map(key => [key, DC.state[key]])), { status: "open" });
    DC.sections.investigate.sortPriority();
    DC.navigate("investigate");
  };
  DC.reviewBuildingEvents = id => {
    if (!DC.buildingById[id]) return;
    scopes[scopeKey("synthetic", "investigate")] = Object.assign({}, DC.DEFAULT, {
      range: DC.state.range, t0: DC.state.t0, t1: DC.state.t1,
      building: id, detector: DC.state.detector,
    });
    DC.sections.investigate.sortPriority();
    DC.navigate("investigate");
  };
  const workspaceSections = ["overview", "investigate", "buildings"];
  const researchHref = (section, id) => "#research" +
    (section === "overview" && !id ? "" : "/" + section) + (id ? "/" + encodeURIComponent(id) : "");
  DC.sectionHref = (section, id) => {
    if (section === "historical") return "#buildings/measurements";
    if (DC.realBuildings.isRoute(id) || DC.chronos2.session.isRoute(id)) return "#" + section + "/" + encodeURIComponent(id);
    return workspaceSections.includes(section) && DC.history.session.source === "synthetic" ? researchHref(section, id) :
      "#" + section + (id ? "/" + encodeURIComponent(id) : "");
  };
  function fromHash() {
    const [first, second, third] = location.hash.slice(1).split("?")[0].split("/");
    const research = first === "research" && (!second || workspaceSections.includes(second));
    const sec = research ? second || "overview" : first;
    const raw = research ? third : second;
    const measurementRoute = sec === "buildings" && raw === "measurements";
    const section = measurementRoute ? "historical" : SECTIONS.includes(sec) ? sec : "overview";
    let id = null;
    try { id = raw && !measurementRoute ? decodeURIComponent(raw) : null; } catch (_) { id = raw; }
    const old = DC.state.section, previousId = DC.state.routeId, oldSource = DC.history.session.source;
    if (!DC.state.routeId) scopes[scopeKey(oldSource, old)] = Object.fromEntries(scopeKeys.map(k => [k, DC.state[k]]));
    const realEvent = section === "investigate" && DC.chronos2.session.isRoute(id);
    const realMeter = section === "buildings" && DC.realBuildings.isRoute(id);
    const syntheticEvent = section === "investigate" && id && DC.eventById(id);
    const syntheticBuilding = section === "buildings" && id && DC.buildingById[id];
    let source = oldSource;
    if (realEvent || realMeter || section === "historical") source = "historical";
    else if (research || syntheticEvent || syntheticBuilding || ["models", "export"].includes(section)) source = "synthetic";
    else if (workspaceSections.includes(section)) source = "historical";
    DC.history.session.setSource(source);
    const resetScope = old !== section || oldSource !== source || (!id && DC.state.routeId);
    const patch = Object.assign({}, resetScope ? (scopes[scopeKey(source, section)] || DC.DEFAULT) : {},
      { section, selected: null, profile: null, routeId: id });
    if (realEvent) DC.chronos2.session.select(DC.chronos2.session.routeId(id));
    if (syntheticEvent) Object.assign(patch, DC.eventScope(syntheticEvent), { selected: id });
    if (syntheticBuilding) patch.profile = id;
    routeFocusPending = lastRenderRoute !== null;
    DC.charts.tip.hide();
    DC.setState(patch);
    if (section === "investigate" && old === section && !id && source === "historical" && DC.chronos2.session.isRoute(previousId)) {
      $("#real-investigate-log-table tr.selected a")?.focus({ preventScroll: true });
    }
    if (DC.history.session.source === "historical" && (workspaceSections.includes(section) || section === "historical")) DC.history.session.startConfigured();
  }
  DC.route = fromHash;

  // ---------- theme ----------
  function wireTheme() {
    let saved = null;
    try { saved = localStorage.getItem("derconnect.theme"); } catch (e) { /* ignore */ }
    const system = matchMedia("(prefers-color-scheme: dark)");
    const apply = value => {
      document.documentElement.dataset.theme = value;
      $("#theme-toggle").setAttribute("aria-pressed", String(value === "dark"));
    };
    apply(saved || (system.matches ? "dark" : "light"));
    $("#theme-toggle").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") ||
        (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = cur === "dark" ? "light" : "dark";
      apply(next);
      saved = next;
      try { localStorage.setItem("derconnect.theme", next); } catch (e) { /* ignore */ }
      renderContent();
    });
    system.addEventListener("change", () => { if (!saved) { apply(system.matches ? "dark" : "light"); renderContent(); } });
  }

  function banner() {
    const el = $("#data-banner");
    el.append(
      DC.el("details", { class: "dataset-details" },
        DC.el("summary", {}, DC.el("b", { text: "Simulated demonstration" }), DC.el("span", { text: `${D.buildings.length} buildings · ${D.meters.length} meters · hourly · ${DC.time.day(0)} – ${DC.time.day(M.n - 1)}, 2026` })),
        DC.el("p", { text: "Simulated readings, meters, feeders and PV. Real UCSD names are demonstration labels; DERCONNECT coverage is not verified." }),
        DC.el("p", { text: `Clean history before ${DC.time.day(M.clean_prefix)} · generator ${M.generator_version}, seed ${M.seed}` }))
    );
  }

  DC.sections = DC.sections || {};
  DC.onChange(() => {
    if (DC.state.section === "investigate" && DC.state.routeId && DC.eventById(DC.state.routeId) && !DC.state.selected) {
      history.replaceState(null, "", DC.sectionHref("investigate"));
      fromHash(); return;
    }
    renderContent();
  });
  window.addEventListener("hashchange", fromHash);
  let resizeTimer = null;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    if (Math.abs(window.innerWidth - lastW) < 8) return;
    lastW = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(renderContent, 150);
  });

  const advanced = DC.el("details", { id: "advanced-filters" }, DC.el("summary", { text: "Advanced filters" }), DC.el("div", { id: "advanced-filter-body", class: "advanced-filter-body" }));
  $("#filters").append(advanced);
  $(".skip-link").addEventListener("click", event => { event.preventDefault(); $("#main-content").focus(); $("#main-content").scrollIntoView(); });
  wireFilters();
  wireTheme();
  banner();
  fromHash();
})();
