# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** Electrical engineers and campus energy operators monitor demand, locate candidate events, compare measured and expected behavior, assess the available electrical evidence, and decide what to investigate or escalate.
- **Secondary:** Facilities managers, building managers, sustainability staff, and researchers use the same evidence to understand site patterns, coordinate follow-up, or evaluate detector behavior.

Audience priority is a working assumption from the team's discussion with a DERConnect representative. User testing is pending.

## Product Purpose

The DERCONNECT Unified Dashboard is a UC San Diego DSC 180A capstone with Azimuth AI. It brings electricity demand and anomaly evidence together for the workflow **Monitor → Detect → Investigate → Interpret → Review**.

The workflow succeeds when an operator can locate an event, identify the affected meter and time window, explain how the measured behavior differed from the model's expectation, assess which electrical measurements support that interpretation, and record a review or follow-up.

## Positioning

The primary product is an integrated workspace for retrospective DERCONNECT monitoring and candidate-event investigation. Operators can go from the Overview to a meter or candidate event, inspect the available evidence, and save a browser-local assessment. A distinct **Research & demo** area supports simulated anomaly exploration and controlled detector evaluation.

The interface should feel technical, precise, professional, understated, purposeful, and trustworthy. It should be suitable for eventual consideration within UC San Diego's Triton Grid platform. Integration is a design aspiration.

## Operating Context

- **Operations** opens on the integrated DERCONNECT Overview. Buildings & Meters is the home for meter profiles, historical phase-measurement management, and synchronized comparisons. Anomaly Investigation links candidate events to the exported hourly power, forecast, detector evidence, interpolation status, academic calendar context where available, and local review.
- Overview separates the filtered model-run summary from the plotted meter. The directory compares measured hourly values over a shared seven-day window. The candidate log orders exported signed deviations and saved review statuses, and Previous and Next follow that filtered order.
- **Historical Measurements** are validated meter and phase exports loaded separately from the Chronos-2 run. Buildings & Meters now contains the shared loader and measurement analysis. The former Historical Monitoring hash remains a compatibility route. Keep meter, phase, unit, time basis, cadence, and unavailable or conflicting intervals explicit.
- **Research & demo** supports synthetic anomaly triage, building and sub-grid exploration, controlled scenarios and ground-truth comparisons. Its evaluation compares baseline detectors against injected labels, and its reports export scoped synthetic PDFs.
- **Validate CSV** is a secondary utility that checks a provisional meter file in the browser, reports input quality, and plots valid readings. It has a separate contract from validated phase JSON.

## Capabilities and Constraints

- The application uses plain HTML, CSS, JavaScript, and custom SVG charts. The browser runs against static assets without a build step or app backend.
- DERCONNECT measurements and model runs have recorded time coverage. Show their historical scope and indicate when no phase export is loaded. Meter IDs and any supported facility types are available independently of verified building or feeder mappings.
- Synthetic profiles and meter relationships are simulated. Real building names used in the demo establish no coverage or mapping for actual DERCONNECT meters.
- Operational priority, detector novelty, severity, and operator review status have distinct meanings. Forecast bands and scores describe model evidence. A score does not express fault probability, and a saved status does not establish diagnosis.
- Historical Chronos-2 candidates lack verified anomaly labels, types, and severity. Use the exported scope and provenance when presenting them. Precision, recall, and F1 are available for labeled synthetic evaluation only.
- Manually loaded historical measurements and uploaded CSVs stay in the browser session. A same-origin configuration can load an authorized phase export again on a new session. Saved operator reviews are browser-local and separate from measurements, model outputs, and ground truth.

## Evidence on Hand

- `data/derconnect-data.js` and `data/synthetic-labels.js` provide the committed synthetic readings, baselines, events, and evaluation evidence.
- `data/anomaly/chronos2-ft-5k/` contains the committed historical Chronos-2 predictions, forecasts, grouped candidates, and run notes. Raw phase-monitoring exports are supplied separately.
- `data/campus-calendar.js` supplies UC San Diego academic calendar context for covered dates. Some matches suggest possible explanations that still require verification.

## Product Principles

- Make the path from a signal summary to its meter, time window, and supporting evidence easy to follow.
- Show the source and scope so a reader can tell which claims the evidence supports.
- Expose telemetry gaps, interpolation, and unavailable context when they affect interpretation.
- Preserve operator judgment and the distinction between a candidate, a hypothesis, and a verified finding.

## Accessibility & Inclusion

Preserve readable light and dark themes. Pair synthetic anomaly colors with type symbols and severity colors with icons and text labels. Make chart inspection, event navigation, and review available by keyboard and touch, with source, time basis, units, and missing evidence available through accessible text.
