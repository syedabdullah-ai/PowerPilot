# PowerPilot AI

Local household energy planner for Karachi. Outages are manually entered, imported from user-visible KE cycle times or simulated. No utility connection, hardware control, medical assurance or guaranteed savings.

See [judge demo and limitations](JUDGE_DEMO.md) for a 75-second walkthrough and sample results.

See [Connections and field checks](CONNECTIONS.md) for KE cycle import, battery calibration, Web Serial telemetry and measured runtime trials.

## React dashboard

The distribution ZIP includes a prebuilt frontend. Unzip it first and run from its root in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m uvicorn server:api --host 127.0.0.1 --port 8765
```

For a source-only checkout, run npm.cmd ci and npm.cmd run build before pytest.

From the project folder use ./run.ps1 and visit http://127.0.0.1:8765. For a clean installation install requirements.txt first and use Node 22.12+ with npm. Rebuild after UI changes with `npm.cmd run build`. FastAPI serves dist and the API from one local port. Both versions share SQLite files.

### Netlify-only public hackathon demo

The Netlify build uses the same Python scheduling, simulation, SQLite, and statistical forecasting logic in a browser Web Worker via Pyodide. It needs no server account or card. First load downloads the Python runtime. In guest mode, both My Home and Demo changes are saved as separate versioned SQLite snapshots in this site’s browser localStorage after each successful edit, then restored on refresh or reopen. The selected workspace and planning date are remembered. Restore Demo resets the demo only; it never changes My Home. The data stays in the same browser profile, is not synced to other devices, and is removed if site storage is cleared. Storage quota or a blocked browser setting can prevent saving; the app reports that instead of claiming success. The offline advisor works; online Groq and optional Chronos weights are not included in the browser. The local React + FastAPI version is unchanged.

### Public hackathon hosting (Netlify + FastAPI)

Use `uvicorn public_api:api --host 0.0.0.0 --port $PORT` on the API host and install `requirements-api.txt`. Set `FRONTEND_ORIGIN` to the exact Netlify site origin. Set Netlify build environment variables `VITE_API_BASE_URL` to the API origin and `VITE_PUBLIC_SESSION=1`. The public API requires an unguessable temporary bearer token on all household endpoints, creates separate SQLite workspaces per session, and disables online advisor requests. Data is temporary and may reset on refresh, expiry or server restart. Use fictional household information only. The original local `server:api` is not intended for a public Internet deployment.

### Netlify frontend and PythonAnywhere API

Netlify serves the Vite build from `dist`. Set the Netlify environment variable `VITE_API_BASE_URL` to the FastAPI site's origin (without a trailing slash). On the API host, set `FRONTEND_ORIGIN` to the exact Netlify site origin so browser requests pass CORS checks. The API stores its SQLite files in this repository's `data` directory; keep that directory writable and backed up. The public API currently has no authentication, so do not enter private household information.

PythonAnywhere documents FastAPI support through its experimental ASGI service. In a virtual environment, install the API-only dependencies:

```bash
pip install -r requirements-api.txt
```

Then configure the ASGI command:

```text
/home/YOUR_USERNAME/.virtualenvs/powerpilot/bin/uvicorn --app-dir /home/YOUR_USERNAME/PowerPilot --uds ${DOMAIN_SOCKET} server:api
```

Replace `YOUR_USERNAME` and the project path with the paths on that account. Set `FRONTEND_ORIGIN` in the API process environment to the Netlify site origin. The frontend is built and hosted by Netlify; the API does not require `dist`. PythonAnywhere's Beginner plan is free, but its ASGI hosting is experimental and free availability for ASGI sites is not guaranteed.

## Original Streamlit interface

From D:\electricity on the prepared machine, use

```powershell
$env:PYTHONPATH=".deps"
python -m streamlit run app.py --server.address localhost --server.headless true
```

Open http://localhost:8501. For a fresh Python 3.11 or 3.12 environment run

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe tests/smoke.py
.\.venv\Scripts\python.exe -m streamlit run app.py --server.address localhost
```

## Demo

1. Restore demo. The Siddiqui family has a 510 Wh usable reserve, a 300 W inverter and an outage from 18:00 to 22:00.
2. Compare Fixed and Adaptive under Autopilot. The laundry needs grid power. Two people share the router. Fixed requests start at their earliest times, with priority deciding conflicts.
3. Open Blackout Lab. Compare 2, 4 and 6 hours starting at 18:00. Toggle the 22:00 surprise for two hours to extend the original outage. Fixed now replays the remaining original schedule. Adaptive tries new times with the same elapsed work and energy. Select Clear simulation to undo. The React recovery slider tests up to four extra hours of flexibility on grid power.
4. Inspect hourly demand and errors under Forecast & Budget. Ask the offline advisor for a Roman Urdu or English explanation.
5. Switch to My home to save personal inputs in data/home.db. Demo reset only replaces data/demo.db. Keep these local files private. Enter the battery, appliances and needs, then outage windows. Members are names on individual needs. Entries are reusable day templates. The selected day starts at Karachi midnight. Overnight ends carry into the next day. Separate next-day starts require another planning day.

## Assumptions

Verified on Windows with Python 3.12.0, Streamlit 1.65 and Plotly 7.3. 52 pytest cases and 9 Node tests passed, including AppTest navigation across all six pages. Local HTTP health returned OK. The seeded four-hour case completed 4 fixed versus 6 adaptive tasks. With the surprise extension both completed 3. Rehearsing six hours in advance completed 4. A synthetic Groq question was verified. No Python 3.11 run or exhaustive manual browser check was performed.

- Scheduling uses 15-minute intervals. Adaptive maximizes priority-weighted minutes across greedy candidates, then minimizes unmet minimum minutes and battery Wh. There is no global optimum guarantee. Each appliance ID shares watts across simultaneous requests. Running and startup watts are checked separately. No recharging or battery aging. Interrupted continuous work can lose completion credit while elapsed minutes still count.
- Readiness uses preferred energy coverage, essential completion, minimum minutes and overall completion. Inverter and eligibility checks appear separately. Missing factors are excluded. Scenario calculations are transient. There is no real-time execution log.
- Upload timestamp,kwh CSV in My home. Use full hours, for example 2026-01-01 00:00, with at least 48 consecutive observations. Naive timestamps are Karachi local. With 48 to 71 observations only seasonal naive is used. At 72+ observations the penultimate day is used for validation and the final day is reserved for testing. The three-day mean needs 120 observations and ridge needs 216. Chronos participates when its optional dependencies and local model are installed. The tariff is an editable example.

## Advanced AI and Energy Lab (React interface)

To enable local Chronos on a fresh installation, run the following from the project root before starting the server.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-ai.txt
.\.venv\Scripts\python.exe setup_model.py
```

Weights are downloaded separately from amazon/chronos-bolt-tiny on Hugging Face. After setup, the model runs locally on CPU. First load takes longer. The median competes against statistical models on the penultimate day. The lowest validation MAE wins. The local model and recent predictions are cached in memory. Open Forecast & Budget to inspect quantiles. Synthetic demo MAE was 0.0295 kWh for Chronos and 0.0278 for Ridge. Results can vary with model revisions and household history.

Groq is optional. Configure GROQ_API_KEY and GROQ_MODEL in a local .env or environment variables. React chat uses openai/gpt-oss-20b through Groq if the configured ID is unavailable and that alternative is listed. Only enable the online checkbox if you agree to send topic labels, previous topic, language, task counts and backup Wh to Groq. Quota and charges depend on your account. Groq selects relevant response topics. Wording and calculations are local. The offline mode uses keywords and the preceding topic. Chat history is temporary.

Open Energy Lab to toggle appliances, change the supply, add a test load and run a real-time or accelerated countdown. It is a constant-load estimate from the saved charge. Download snapshot includes the lab state. The header energy report contains your local schedule and forecast. Redacted HTML reports omit names and area but include usage times. The separate printed recovery plan may identify members. Keep personal exports private. Run frontend tests with node --test energy.test.js field.test.js.


## Karachi smart-meter benchmark

Source: [LUMS Energy Institute, REWD-P](https://lei.lums.edu.pk/datasets/residential-energy-and-weather-data-pakistan.html), Karachi homes 31 through 40. The archive includes aggregate errors and test dates in karachi_results.json. With optional local Chronos installed, run python validate_karachi.py to reproduce the benchmark. The command downloads a prefix of each public meter file, processes it in memory, and updates the JSON. Rebuild the frontend to display new results.

The benchmark uses up to 31 days from each file. Hourly energy is the sum of minute-level Usage (kW) divided by 60. Hours with gaps, duplicate timestamps, invalid values or negative readings are excluded. Each home must have 21 consecutive complete days starting at midnight. Six qualified, four did not. We used the first 14 days as initial history and issued seven daily 24-hour forecasts per home, expanding history after each day. The selector uses only earlier readings. No missing values were filled.

Across 1,008 test hours in November 2023, PowerPilot MAE was 0.1241 kWh against 0.1501 for repeating yesterday, a 17.3% reduction in forecast error. Chronos alone scored 0.1195. This limited historical sample does not demonstrate energy savings, battery runtime, outage prediction or performance in a particular user's home.

### 15-minute scheduled power alerts

The notification bell in the dashboard header opens an alert panel that lists the start and expected return of each merged manual or imported outage window in Karachi time. Select the planning date and workspace, then enable reminders. Keep the app open and permit browser notifications; the in-app alert also works without notification permission. The test button demonstrates the alert without requiring an actual outage. Browser sleep or tab throttling can delay delivery.

For alerts with the app closed, export the calendar events (ICS), import them into a calendar and confirm the 15-minute notifications. Configure email or phone notifications in the calendar service if supported; PowerPilot itself does not send email or SMS. Exported events are snapshots, so update/remove old events if the schedule changes. Demo alerts are labeled as demo. No live grid status or outage predictions are implied.

### Optional verified accounts

The Netlify build supports Firebase Authentication (Google or email/password) and the free Firestore database. Email accounts must verify their address before cloud My Home access. The public Demo and guest local My Home remain available without account creation. Signed-in My Home runs the same SQLite calculations and stores compressed, versioned SQLite snapshots in Firestore under `workspaces/{uid}`; Firebase Security Rules in `firestore.rules` deny other users and unauthenticated access. Concurrent saves are checked against the previous version. The cloud snapshot limit is 900,000 encoded characters; overly large imports are rejected without replacing the previous saved snapshot. Local and cloud workspaces are separate; a verified user may explicitly import local My Home into a new, empty account. Passwords are handled by Firebase, not stored in SQLite.

The Firebase Web SDK client configuration is public by design; never expose a server service-account credential. Google Sign-In requires an authorized origin in Firebase Authentication. Registration and password reset emails are handled by Firebase. Firebase's Spark plan has usage limits and no automatic paid upgrade.
