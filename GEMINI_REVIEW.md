# PowerPilot AI | Independent review

## Review request

Act as a skeptical Karachi hackathon judge and software reviewer. Audit the supplied implementation against the claims below. Treat the code and this brief as evidence to examine. Distinguish verified behavior, reported results, assumptions, defects and missing evidence. Cite filenames and functions. For each material defect provide a reproducible input, expected result, observed or inferred result, severity and smallest practical fix. State which tests you actually ran. Do not claim a win, real savings, field accuracy or originality without evidence. No credentials or external API calls are needed for this review.

## Problem and solution

PowerPilot addresses the Bijli Buddy energy track. When Karachi households have less backup energy than requested, which activities can finish, which can move and which will remain incomplete? The user supplies manual outages, priorities and equipment. The application plans a day in Asia/Karachi, compares alternatives, rehearses disruptions and estimates demand separately.

## Implementation map

| Household problem | Implemented solution | Inspect |
|---|---|---|
| Missing household context | Separate demo and personal SQLite files, editable area, daily budget, rate, battery, appliances, members named on needs, manual outages and demo reset | server.py, db/repository.py, db/schema.sql |
| Uncertain backup capacity | Usable AC energy, ideal runtime, reserve, efficiency, inverter limit and backup eligibility | core/battery.py, src.jsx |
| Overlapping or overnight outages | Timezone-aware quarter-hour slots, union of outage windows, next-day endings | core/scheduler.py, src.jsx |
| Competing study, work and comfort needs | Fixed preferred starts versus adaptive scheduling. Supports earliest start, deadline, requested duration, minimum minutes, priority 1–5 and interruptibility | core/scheduler.py |
| Shared appliances | Count one load per appliance ID per slot. Count each member's fulfilled minutes separately | core/scheduler.py, core/impact.py |
| Impossible tasks | Report unmet requests, partial service and reasons. Priorities 4–5 count as essential | core/scheduler.py, core/impact.py |
| Hard-to-compare plans | Timeline, source colors, power chart, tasks completed, essential completion, need-hours, backup hours, backup Wh and total Wh | src.jsx, core/impact.py |
| Preparation uncertainty | Readiness components and battery allocation ring | core/readiness.py |
| Long outages | Replace manual windows with 2, 4 and 6-hour scenarios. Report unmet tasks and energy use | core/simulation.py |
| Battery sizing | Preferred load energy, nominal Ah, missing Wh, peak W, inverter overload and grid-only conflicts | core/simulation.py |
| Surprise outages | Merge an extra 1–12 hour window with the original schedule. Preserve elapsed activity. Compare replaying remaining original slots against rescheduling | core/simulation.py, core/scheduler.py |
| Missed deadlines | Search up to four extra hours within the 24-hour task window. Add grid-only slots without disturbing existing allocations. Show late completions separately, incremental Wh and cost. No automatic changes to saved deadlines | core/recovery.py, Recovery.jsx |
| Limited history | Synthetic demo or validated user CSV with timestamp,kwh, at least 48 consecutive full hours. Reject gaps, duplicates and invalid consumption | ai/forecast.py, server.py |
| Future demand | Next 24 hours after the last observation, hourly peak, actual vs forecast chart, statistical fallback and best-model selection | ai/forecast.py, src.jsx |
| Local AI | Optional Amazon Chronos-Bolt Tiny CPU inference using local weights. Cached model and predictions, 10th/50th/90th percentiles | ai/bolt.py, setup_model.py |
| Budget planning | Forecast kWh times editable effective PKR/kWh compared with a daily budget. Energy-only estimate | src.jsx, ai/chat.py |
| Understanding the plan | Roman Urdu and English questions, previous topic, appliance-specific minutes, fixed vs adaptive timings and local explanations | Chat.jsx, Advice.jsx, ai/chat.py |
| Optional online language understanding | Groq selects one or two answer topics. Wording and numbers are produced locally. Offline keyword fallback. Opt-in sends only topic labels, prior topic, language, completed/total task counts and allocated backup Wh. A question itself may contain personal information | ai/chat.py |
| Testing combinations | Toggle appliances, add custom watts, switch grid/outage, check restrictions and animate power flow. Independent constant-load simulation, no physical switching | EnergyLab.jsx, energy.js |
| Runtime visibility | Simulated countdown with start, pause, resume, reset, 1x and 60x speed. Changing inputs restarts from saved charge | EnergyLab.jsx, energy.js |
| Sharing results | Standalone downloadable HTML plan and Energy Lab snapshot. Printable recovery plan. Personal exports can contain names | energy.js, Recovery.jsx |

## Connections and real-world evidence

The React app now includes a user-triggered KE cycle import from visible time ranges, an optional ke-bridge extension, read-only Victron VE.Direct TEXT frame handling and a forecast-before-observation runtime log. See CONNECTIONS.md and the field tests. No account lookup, physical telemetry session or measured household validation was performed. Check these as separate integration risks. The battery formula below describes default ideal parameters.

## Calculation checks

- Usable AC Wh = voltage × Ah × max(0, SOC − reserve) × efficiency. Example: 12 × 150 × 0.5 × 0.85 = 765 Wh. A 100 W constant load ideally lasts 7.65 hours. Zero load has no estimate.
- Slot energy = unique active watts × 0.25 hours. During outages enforce backup eligibility, summed inverter watts and cumulative usable Wh. No recharge is assumed.
- Nominal Ah = preferred outage Wh / (voltage × usable SOC fraction × efficiency). Zero denominator with positive demand gives no finite estimate. More Ah cannot fix incompatible loads.
- The scheduler tries priority, deadline, priority per watt and continuity-based orders with and without a minimum-first pass. It ranks candidates by priority-weighted served slots, then smaller minimum-service shortfall, then lower backup use. Minimum service is a soft goal. There is no global optimality guarantee.
- Readiness = 40% preferred backup energy coverage + 30% essential task completion + 20% minimum minutes served + 10% overall task completion. Missing components are excluded and weights rescaled. This is a heuristic, not a safety rating.
- At 72+ observations, train before the last 48 hours, rank by MAE on the penultimate day, then use all pre-test observations to score forecasts of the final day. Refit for future use. Shorter histories use seasonal naive only. Three-day mean requires 120 observations and ridge 216. Chronos is optional. One synthetic test day is insufficient for generalization.
- The scheduler checks simultaneous startup and running watts, voltage sag, cutoff, temperature derating and a Peukert-style reserve adjustment. Defaults leave these optional losses disabled. Surge duration and full electrochemistry are not modeled. Stress tests delay the last manual restoration by 0 to 120 minutes without assigning probabilities.
- HTML reports mask household, area, member and device names. Times and consumption remain visible. React chat sends only labels, prior topic, language and aggregate task and backup metrics to Groq when opted in.

## Reported demo results to reproduce

Use the seeded Siddiqui family. Battery 12 V, 100 Ah, full charge, 50% reserve, 85% efficiency and 300 W inverter. Six requests share five appliances. Manual outage 18:00–22:00.

| Metric | Fixed | Adaptive |
|---|---:|---:|
| On-time tasks | 4/6 | 6/6 |
| Need-hours | 12 | 16 |
| Essential completion | 100% | 100% |
| Backup Wh | 510 | 420 |
| Total scheduled Wh | 510 | 1,420 |

Adaptive leaves 90 Wh. Total scheduled energy rises because additional work is served. The demo does not establish lower electricity consumption or bill savings. Readiness is 74/100 because original preferred outage demand is 1,420 Wh.

For a rehearsal starting at 18:00, reported unmet task counts are 0, 0 and 2 for 2, 4 and 6 hours. A surprise 22:00–00:00 extension leaves only 3/6 on time in both replay and replan. Advance notice matters. With permission to finish later, laundry fits at +60 minutes and fan service at +90 minutes. The total becomes 3 on time plus 2 late. Additional grid energy is 730 Wh, costing PKR 40.15 at PKR 55/kWh. The interrupted continuous laptop request remains incomplete.

Synthetic 336-hour history, final 24-hour MAE in kWh: seasonal naive 0.0675, three-day mean 0.0436, ridge 0.0278, Chronos 0.0295. Ridge wins on MAE. These numbers do not establish accuracy in Karachi homes. The forecast does not predict outages or replace manual outage inputs.

## Verification and scope

Reported local results were 52 Python tests and 9 JavaScript tests passing. On a clean ZIP extraction use Python 3.12, install requirements.txt and run python -m pytest -q. Use node --test energy.test.js field.test.js for frontend calculations. The ZIP contains the compiled frontend. For the optional advanced model install requirements-ai.txt and run python setup_model.py first. The combined TXT includes the test log, fresh synthetic results and source. Use the ZIP to run python verify_demo.py and both test suites.

Main application: React, Tailwind, Vite, Recharts, Framer Motion, FastAPI, SQLite, NumPy, pandas and optional PyTorch/Chronos and Groq. The original Streamlit implementation is a secondary interface. The feature list above refers to React. Codex assisted development. No direct Gemini API integration is claimed.

## Judge questions

1. Can any combination violate energy, inverter, continuity, deadline, sharing or frozen-history constraints? Check impossible windows and overlapping midnight outages.
2. Can the greedy plan score worse than fixed, reward unusable partial work, or hide a trade-off between different people? Construct counterexamples.
3. Do the recovery and countdown calculations correctly handle grid availability, shared devices, depleted batteries and changing inputs?
4. Does forecast evaluation avoid leakage, and what additional real household evidence is needed? Separate inference, optimization and language routing.
5. Check CSV validation, data isolation, error handling, exported report privacy and offline behavior. No live utility feed, measured battery telemetry, automatic hardware control, guaranteed savings, real field pilot or medical suitability is claimed.
6. Give a non-official score out of 100 with transparent weights for problem fit, technical correctness, originality, user experience, demo quality and evidence. List the three highest-impact improvements and explain what could change the score.


## Karachi smart-meter benchmark

Source: [LUMS Energy Institute, REWD-P](https://lei.lums.edu.pk/datasets/residential-energy-and-weather-data-pakistan.html), Karachi homes 31 through 40. The archive includes aggregate errors and test dates in karachi_results.json. With optional local Chronos installed, run python validate_karachi.py to reproduce the benchmark. The command downloads a prefix of each public meter file, processes it in memory, and updates the JSON. Rebuild the frontend to display new results.

The benchmark uses up to 31 days from each file. Hourly energy is the sum of minute-level Usage (kW) divided by 60. Hours with gaps, duplicate timestamps, invalid values or negative readings are excluded. Each home must have 21 consecutive complete days starting at midnight. Six qualified, four did not. We used the first 14 days as initial history and issued seven daily 24-hour forecasts per home, expanding history after each day. The selector uses only earlier readings. No missing values were filled.

Across 1,008 test hours in November 2023, PowerPilot MAE was 0.1241 kWh against 0.1501 for repeating yesterday, a 17.3% reduction in forecast error. Chronos alone scored 0.1195. This limited historical sample does not demonstrate energy savings, battery runtime, outage prediction or performance in a particular user's home.
