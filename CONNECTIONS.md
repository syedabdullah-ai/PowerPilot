# PowerPilot | Connections and field checks

Open the React app at http://127.0.0.1:8765, choose My home and select Connections & trials. These features use your personal SQLite file. The demo remains separate.

## K-Electric cycle import

Look up your account on [K-Electric's schedule page](https://ke.com.pk/load-shed-schedule/). Enter the account number there only. Copy just the time ranges to PowerPilot, one per line, for example:

    6:00 PM to 8:30 PM
    23:30 - 01:00

Review the preview before choosing Apply cycle times. The start rounds down and end rounds up to a quarter hour. Imported windows are recurring planning templates, not date-specific maintenance events. Reimporting replaces KE imports only. Editing an imported row manually converts it to a manual row. Delete stale windows in Household.

### Optional Chrome or Edge bridge

The local extension is provided in the ke-bridge directory. It is not installed automatically. If you choose to use it, review bridge.js, open the browser's Extensions page, enable Developer mode and use Load unpacked on that directory. Reload the official page and complete the lookup there. Click Preview times in PowerPilot. The bridge reads only the visible cycle table's second column and passes recognized time ranges in the URL fragment to the local app. The browser may keep the fragment in history. Review and apply locally. If the table changes, use the paste option.

No utility credentials, customer names or feeder IDs are requested by PowerPilot. This is a user-initiated schedule transfer, not a continuous utility feed. The official table structure was checked. No customer-specific result was tested.

## Battery model

Household → Battery sets source voltage, rated capacity, SOC, reserve, efficiency and running inverter watts. Optional values must come from relevant equipment specifications or measurements. Defaults preserve the simple model. No universal battery parameters are assumed.

- Usable AC Wh = V × Ah × max(0, SOC − reserve) × efficiency × cold factor.
- Cold factor = max(0, 1 − max(0, 25 − temperature °C) × capacity-loss percent per °C / 100). The factor does not increase capacity above 25 °C.
- The internal resistance model estimates loaded terminal voltage as the higher root of Vload² − Vsource Vload + R P / efficiency = 0. R is series resistance in ohms. Input is milliohms. No real root or voltage below the configured cutoff blocks that backup allocation.
- The estimated reserve draw for each running slot is AC Wh delivered × Vsource/Vload × max(1, current × rated hours / Ah)^(Peukert exponent − 1). The exponent defaults to 1. The capacity calculation is a simplified constant-parameter model. Load history, state-dependent resistance, heating, battery aging and chemical recovery are not simulated.
- Enter extra watts above the running load for each appliance in Household. The planner checks total running watts and simultaneous startup watts separately, including at the start of a blackout. Shared loads start once. A zero peak setting uses the continuous rating. The peak is a feasibility check only. Transient energy and duration are not modeled. Energy Lab overrides do not change saved settings.
- Backup Wh is energy delivered. Reserve draw Wh includes modeled loss. Sizing in Blackout Lab is a nominal preferred-load estimate. It is not a hardware recommendation.

## Physical telemetry

The browser supports a compatible Victron monitor sending [VE.Direct TEXT frames](https://www.victronenergy.com/live/vedirect_protocol:faq) over a supported serial interface. Use Chrome or Edge on localhost. Select Connect monitor and choose the intended device in the browser prompt. The app reads 19200 baud 8N1, checks the frame checksum and requires V and SOC. It displays current and temperature when available. Five seconds without a fresh frame blocks application of stale values.

Use reading in plan copies SOC and optional temperature only. A measured terminal voltage is not used as nominal voltage. Disconnect closes the session. No commands are sent. This is not universal inverter support. Synthetic valid, fragmented and corrupt frames were tested. Physical compatibility is unverified.

## Measured runtime validation

Save a prediction at a known constant AC load before observing an ordinary session. The app stores time, load, settings and predicted minutes. If a recorded session reaches that same reserve under the same load with no charging, enter observed minutes once. Do not count sessions interrupted by grid restoration or other changes. The summary reports mean absolute runtime error over completed entries. These are self-reported observations. They are not automatically authenticated telemetry or a controlled field study. No real sessions were supplied.

Hourly household consumption can separately be imported under Forecast & Budget. This is independent of the runtime trials. Reports still contain timing and consumption information even when names are omitted.

