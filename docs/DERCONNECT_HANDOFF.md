# DERCONNECT redesign handoff

Review branch `design/impeccable-ui-refinement`, based on `9424407c71999a8089b4c817365da750b3ad7dcf`. The team approved the historical-first architecture, shared visual system, chart-first evidence layouts, Overview summary, meter comparison, and chart inspection direction during the refinement passes.

## What the team is reviewing

| Area | Implemented workflow |
|---|---|
| Overview | Start with scoped model coverage and candidates, then inspect one named meter. The plot window and meter control leave the queue scope intact. |
| Buildings & Meters | Compare measured power over a shared 168-hour window, sort and open meter profiles, or use Measurements to load and compare validated phase exports. The old `#historical` hash opens Measurements. |
| Anomaly Investigation | Sort and filter historical candidates, compare signed score-peak kW deviations, and open exact event links. Power and raw detector score share a cursor. Previous and Next follow the filtered order. Review decisions and notes are local to the browser. |
| Research & demo | Explore simulated events, profiles, labeled detector evaluation and synthetic PDFs. Snapshot export opens on the last synthetic fixture day. |
| Validate CSV | Inspect provisional CSV readings and quality in the browser. |

The redesign replaces the previous source-switching layout with separate workspaces, puts charts and scope first, and gives missing readings explicit gaps. Historical intervals retain their recorded dates, data quality, available detector evidence, and independent phase provenance. Saved reviews and calendar context support investigation. The outputs provide candidate evidence and leave classification and diagnosis unavailable.

| Comparison | Before | Final |
|---|---|---|
| Historical Overview | [Original](design-baseline/12-derconnect-overview.png) | [Final](design-final/overview-light.png) |
| Historical investigation | [Original](design-baseline/14-derconnect-event-evidence.png) | [Final](design-final/event-light.png) |

## Final validation

| Check | Pass | Fail | Skip | Unit |
|---|---:|---:|---:|---|
| JavaScript syntax | 62 | 0 | 0 | App and test source files |
| Pure Node with committed-export assertions | 12 | 0 | 0 | Suite scripts |
| Python unittest | 36 | 0 | 0 | Tests |
| Browser regression | 20 | 0 | 1 | Suites, including successful reruns of the two timing-sensitive historical suites |
| Additional committed Chronos-2 browser runs | 4 | 0 | 0 | Suite reruns |
| Supplemental browser probes | 5 | 0 | 0 | Walkthrough, touch/subpath, tooltip edges, model states/focus, Overview tap |

Node 24.11.0, Python 3.12.3, Playwright 1.65.2 and Chrome 158.0.8127.89. The report suites used a temporary launcher shim to run their Edge configurations in Chrome. Tests exercised generated PDFs, custom dates, note opt-ins and reload. The separately reconciled historical test requires an authorized phase export and independent report, so it was skipped. The earlier screenshot `strictEqual` and mobile menu focus race did not recur in the final walkthrough and three navigation runs.

Final validation corrected initial keyboard focus so Tab reaches **Skip to content** before the navigation. In-app route transitions still focus the workspace. Two historical tests needed to wait for actual scrolling or SVG render completion before checking the same tooltip and gap content. Historical tooltip and catalog tests each passed three final runs. Detector evaluation's two longest text blocks now have a readable measure.

The working-tree comparison against HEAD shows no changes to data, model outputs, scoring, thresholds, adapter data contracts, or vendor libraries. Static project-subpath loading worked in a Chrome probe. No additional runtime dependencies.

## Impeccable review

Independent design and technical assessments applied the original Operate rubric to rendered Chrome states. These are heuristic scores.

| Assessment | Original | Final |
|---|---:|---:|
| Design critique | 23/40 | 30/40 |
| Technical audit | 11/20 | 14/20 |

The ten Nielsen heuristics scored 3/4 each in the final design assessment. The strongest change is the evidence path from recorded meter scope through the selected interval, linked charts and review. Technical scores were accessibility 3, performance 2, theming 3, responsiveness 3 and integrity 3, each out of 4. The technical reviewer checked 33 rendered route/size combinations, including 1280×600, 390×844, and 320×740, with no document-wide overflow or unexpected console errors. Representative desktop and mobile captures cover both themes. A follow-up detector scan confirmed the evaluation text warnings cleared.

Remaining friction includes horizontally scrolling evidence tables, a dense timestamp readout on phones, and an empty queue reset that lives in the filter bar. The scenario gallery scanner still flags its deliberate inner gutter. The sampled local startup fetched 37 resources totaling about 9.50 MB decoded, including the bundled PDF assets. Production performance, physical devices, other browser engines, screen readers, operator usability and independent private-data validation remain open.

## Proposed staging after approval

Stage tracked app changes, regression tests, these six project records and this handoff, and the two screenshot pairs, roughly 1.1 MiB total. Keep `.agents/`, `.claude/`, `.codex/`, `.impeccable/`, the remaining captures, PDFs, QA logs, `local-data/`, and `local-results/` local. The original screenshot collections and tool installs remain available in the working tree. The proposed commands do not include them.

```sh
git add -u -- AI_USE.md DEVELOPMENT_LOG.md README.md css/styles.css index.html js tests
git add -- PRODUCT.md DESIGN.md docs/DERCONNECT_REDESIGN_PLAN.md docs/DERCONNECT_HANDOFF.md \
  docs/design-baseline/12-derconnect-overview.png docs/design-baseline/14-derconnect-event-evidence.png \
  docs/design-final/overview-light.png docs/design-final/event-light.png
git diff --cached --check
git diff --cached --stat
git commit -m "Refine DERCONNECT dashboard workflows and evidence views"
```
