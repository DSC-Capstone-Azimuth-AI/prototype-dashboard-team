# DERCONNECT dashboard design

Implemented design for the DERCONNECT web **Operate** surface. Electrical engineers and campus energy operators are the primary audience.

## Direction

Build an evidence-first workspace for retrospective DERCONNECT operations. A compact midnight-blue navigation rail frames a cool, nearly white work surface. The default reading order is **source and scope → signal → event → review**. Thin rules align tables, plots, and facts into one workspace. Plot lines and selected event windows supply most of the color.

The signature is a selected event window that lines up across the power plot, score track, and available context. Picking an event in the log highlights that same interval in the evidence. Its start, exclusive end, and score peak are identifiable on each relevant view. This gives the interface a visual behavior specific to its job.

Use familiar links, tables, selects, buttons, and disclosures. Keep full-width cards for genuinely separate tasks or states. Use flat rows, headings, and borders within the workspace. Remove the subtitle from each navigation item, decorative metric icons, and unnecessary navigation animation. Preserve functional icons such as anomaly type, severity, and disclosure state.

## Shell and layout

- Desktop starts with a 176–192 px rail for **Overview**, **Buildings & Meters**, and **Anomaly Investigation**. Place **Research & demo** in a separate secondary group and **Validate CSV** in utilities. History is the time basis of the operational workspace. Show the recorded range and evidence source adjacent to the signal. The section title, scope, and primary plot or event queue should be visible without scrolling at 1440×900.
- Research has its own entry, navigation context, and persistent **Synthetic demo** label. Use the same component and chart grammar while keeping research filters, scenarios, roster, and scores scoped to research. An explicit **Back to DERCONNECT operations** link returns to the retained operational scope. Avoid a page-by-page source switch or color-only provenance.
- Use **Buildings & Meters → Measurements** for adding and managing phase exports, and a **Compare measurements** action for aligned phase views. A meter profile distinguishes **Chronos-2 hourly total** and **Historical phase measurements** with separate headings, date coverage, and action scope. Overview and event detail link to the appropriate meter or phase without duplicating file pickers.
- The Overview opens on the first meter with readings in the filtered scope and plots up to its latest 14 days. A separate plot meter and full filtered range control leave the candidate queue scope intact. Meter profile presets and comparison windows retain their own explicit dates.
- Put the selected model scope above the Overview plot in a compact strip. Show meters with detection records, the span and scored meter-hours, candidates, and browser-local Reviewed status. Name the plotted meter in the chart title. Use persistent timestamp markers for pointer, touch, and keyboard inspection. A tap selects a reading and the explicit event button opens its candidate.
- Compare directory signals over the same 168 UTC hours ending at the latest loaded model-run hour. Display endpoints in campus time and keep the shared kW scale fixed while searching or sorting. Use finite readings explicitly marked as measured, show excluded hours as gaps, and report coverage alongside the measured mean. Candidate and review columns refer to the full detection run. List phase availability once for the directory and show supplied details with the affected meter.
- The historical candidate queue separates the meter and campus start time. Signed bars show exported observed minus expected kW at the detector-score peak on a symmetric scale shared by the filtered rows. The same filter and sort order determines Previous and Next in the event detail. Review status is browser-local.
- Keep historical time-series tooltips within the visible chart. Show a short hover reading on Overview and event power charts. The persistent timestamp control retains forecast interval, score, quality and calendar details, and Escape dismisses the floating tip.
- Use a 4 px spacing base. Start with 8 px inside related control groups, 12–16 px between controls, 20–24 px between regions, and 24–32 px for desktop page gutters. Keep charts fluid. Constrain longer instructions to about 70 characters per line.
- Let an event detail occupy about 70% of the work area on wide screens, with a 240–300 px evidence and review column. Keep the power plot at least 300 px high on desktop. Move review and supporting facts below the full-width plot as space tightens.
- At 390 px, use one compact top bar with a current-destination indicator and access to navigation. Follow it with one wrapping scope row. Show source, meter/signal, time, and the primary plot before lower-priority controls or reviews. Allow a contained wide table to scroll horizontally. Keep the row's event link visible or use a compact row that exposes the same fields on demand. Avoid viewport-wide overflow, sticky regions that cover focus, and scroll traps.

## Typography and numbers

| Role | Starting specification |
|---|---|
| Interface | System UI stack, 15 px / about 22 px; controls and table rows are 14 px |
| View title | 27–36 px, weight 720; allow two lines for long meter or building names |
| Section heading | 18 px / about 23 px, weight 680 |
| Secondary text and axis labels | 13–14 px for context, 12 px for chart axes |
| Numeric columns and chart readouts | Tabular numerals, right alignment; monospace for event IDs or exact raw values when it improves comparison |
| Metrics | 22–28 px for compact summary values; keep units adjacent and use precision suited to the measurement |

## Palette

Theme tokens define the working surfaces, series and controls. Side-by-side plots use the same time-to-position mapping when cursor alignment matters.

| Role | Light | Dark | Use |
|---|---|---|---|
| Rail / rail text | `#182A3B` / `#ECF3FA` | `#0B141F` / `#ECF3FA` | Ground navigation and workspace identity |
| Canvas / plot surface | `#F3F6F8` / `#FFFFFF` | `#111923` / `#1B2734` | Low glare surround and neutral plotting surface |
| Ink / muted | `#182631` / `#4C5F6F` | `#F1F6FC` / `#ADC0D2` | Text and supporting context |
| Subtle rule / actionable border | `#D8E1E8` / `#708392` | `#3A5064` / `#829BB1` | Rules recede while control boundaries stay distinct |
| Measured or exported actual | `#125A83` | `#78C9F1` | Solid line |
| Expected median | `#69468A` | `#C6A8EA` | Dashed line |
| Selected event / focus | `#006C63` | `#62D8C3` | Edge, interval marker, focus ring; selection also via text/shape |
| Warning / critical | `#8C4900` / `#A33136` | `#FFBC78` / `#FF9B9C` | Quality warnings and existing synthetic severity, with labels and icons |

Use desaturated tints of the expected and selection colors for fills. Verify band distinction on each theme. Preserve the established synthetic type symbols, severity labels and icons. Only assign an updated color variant after checking the complete type and severity palettes against plot, legend, table, and selection backgrounds. Review state uses text and a small indicator. Real candidates use a neutral or selected state, independent of synthetic severity. Do not imply severity through calendar shading, direction, or score color. Display normal, hover, selected, focus, and disabled states across both themes.

## Controls and tables

Use the signal mark with the DERCONNECT wordmark. Give selected research destinations a tinted surface and an outline alongside the explicit Synthetic demo label. The Dark theme toggle keeps a stable accessible name and pressed state, with a sun or moon showing the current appearance. Use native selects with a shared visual chevron and restore the native arrow in forced colors. On phones, give the time range and detector enough width to display their complete labels.

- One prominent action per task region. Use text links for event and asset navigation, secondary outline or neutral text buttons for reversible actions, and labeled native checkboxes and selects for controls. Aim for a 44 px target on touch and keep focus distinct at desktop density. Buttons in rows require a distinct action beyond opening the same event link.
- Use one primary event link per row, sortable headers for meaningful fields, right-aligned numeric columns, and a subdued selected-row treatment. Label signed deltas and include units. Use row rules, a single light header background, and visible text for review. Provide a local scroll label and cue when wider tables scroll.
- Put date and meter scope in a consistent place. Show an active filter count or removable filter values when controls collapse. Keep list filters near the log. Label a chart zoom or phase-date control with the surface it changes.
- Render metric definitions or technical details in a disclosure next to the field. Keep source, time basis, measurement kind, coverage affecting interpretation, and review storage visible where decisions are made.

## Chart language

- Use solid observed lines, dashed q50 where available, paired translucent 80% and 98% bands only when supported, and a line-pattern legend at the plot header. Clearly label when only one interval is shown. Render measured segments, interpolated segments, and gaps differently and key the difference in the legend. Show the selected interval with top and bottom rules or brackets and a low-opacity fill. Mark score peak and largest measured deviation separately when both are available. Keep event shading, interpolated regions and academic calendar shading distinguishable in monochrome.
- Label an operational trace **Hourly total active power · Chronos-2 export** or **Observed phase power · loaded DERCONNECT export**, with bin cadence. Use **Simulated power** and **Injected label** in research. Imported test fixtures retain their own banner and readout labels. A comparison with verified common timestamps may align chart context, while total and phase traces stay in separately labeled panels.
- Place model scores in an aligned track with its own axis. Draw raw score and its exported threshold where both exist. For synthetic normalized scores, explain export rounding/capping and use exported events for alert decisions. Preserve forecast quantile order and horizon annotations. Use an event range caption and timestamped facts to distinguish score peak, power deviation, and observed duration.
- Align plots by time only where sources can be reconciled. Keep phase, total, and cadence explicit. Use synchronized cursor readouts for comparable signals. Display campus timestamp with PST/PDT or offset in detailed historical readouts and UTC in technical data. Clearly label simulated time and CSV wall-clock or UTC as applicable. Compact axes can omit repeated units and timezones while maintaining labeled axis titles and captions.
- Support pointer inspection, a persistent touch target/readout, and focusable chart inspection with arrow keys and a timestamped table. Place direct links to event evidence in an accessible list. Use shared scales for comparable measurements within synchronized panels. Label all local or normalized scales and preserve exact samples in drill-downs. If plots require downsampling, keep peaks, event boundaries, and gaps, and identify what was sampled.

## Feedback and unavailable states

| State | Visible response |
|---|---|
| Loading | Name the source being loaded and reserve chart space. Use polite status and mark the affected region busy. |
| No events in scope | Keep the source, scope, and active filters visible. Show zero matching candidates and a scope reset. |
| No historical export | Show the file requirement and load action. Keep committed model candidates accessible in their own workspace. |
| Invalid file or unavailable model | Name the failed source, report the recovery action, and identify whether the last validated data is still visible. |
| Partial coverage | Show a gap and describe the missing signal, interval, and reason where known. Keep valid evidence usable. |
| Review saved or blocked | Announce browser-local save success, error, or draft state. Preserve the workflow's current storage constraints. |
| Missing field | Use a precise label such as “Forecast unavailable” or “Phase B export not loaded.” Keep real-data classification, severity, and evaluation visibly unavailable where relevant. |

Maintain at least 4.5:1 for normal text and 3:1 for essential non-text controls and graphical marks where applicable. Preserve focus on source changes, opening/closing events, and updates. Honor reduced motion. Keep hover and color supplementary to named actions and visible labels.
