# PowerPilot AI | Bijli Buddy

## 60-second demo script

**0 to 15 seconds.** Our Karachi demo household has six needs and 510 usable watt-hours. Fixed times finish four tasks. Adaptive scheduling finishes six with 420 Wh of backup.

**15 to 30 seconds.** Where did the energy come from? The household also draws one kilowatt-hour from the grid. That costs an estimated PKR 55 before recharging and other charges. The advantage is completing more work.

**30 to 45 seconds.** Click What if power stays off? At midnight, only three tasks finish on time. Allow an hour for laundry and ninety minutes for fan service. Now five finish, including two late, for PKR 40.15 extra grid energy.

**45 to 60 seconds.** Open AI Advisor with Groq off. Ask about remaining battery. The planner and local answers work offline. These are simulated results. Real household trials are the next step.

## 75-second pitch

Imagine you’re studying in Karachi. Your sister has a work deadline. You have one inverter, and the power won’t be back until ten. Which tasks can wait, and what happens if ten becomes midnight?

PowerPilot uses a household’s own appliances, deadlines and battery limits to make that decision visible. This simulated family has 510 usable watt-hours. With fixed starts, four of six needs finish. With flexible scheduling, all six fit, using 420 watt-hours of backup. The router is shared, so two people get service from one load.

Now the outage extends to midnight. Only three tasks finish on time. Watch what happens when the family allows one hour of delay. Laundry fits. At 90 minutes, the fan can finish too. That’s five needs met, including two late, with no additional battery draw. The extra grid energy costs an estimated 40.15 rupees at our sample rate. The interrupted laptop session still fails its continuity requirement.

The family controls the deadlines. Everything in this demo runs locally.

## Show it live

1. Select Demo and Restore demo. Show the fixed and adaptive comparison on Overview.
2. Click **What if power stays off?** Set the start to 22:00 and duration to 2 h.
3. Click **Original deadlines**, **+60 min** and **+90 min**. Scroll to the individual changes and the interrupted session. Use Print plan if requested.
4. Clear simulation to show 2, 4 and 6-hour rehearsals. Explain that advance notice changes what you can plan.
5. In Energy Lab, select loads and start the countdown. Switch to Grid on to show the difference. Download the snapshot for a standalone HTML report.
6. For technical questions, open Forecast & Budget and AI Advisor. Explain plan works with the remote checkbox off.

## Questions to expect

**Why is readiness 74 if all six requests fit?** The energy component tests the original preferred times. Only 510 of 1,420 requested outage Wh are available. The other components reward the adaptive schedule. This is a heuristic, not a probability.

**Did you save electricity?** The adaptive plan draws 90 Wh less from backup but does more work and uses more total energy. The prototype demonstrates service allocation. It has no measured household savings.

**What learned from data?** Ridge regression learns the relationship between hourly demand and its one-, two- and three-day lags. On the final 24 hours of the 336-hour synthetic example its MAE was 0.0278 kWh against 0.0675 for yesterday and 0.0436 for a three-day mean and 0.0295 for the locally tested Chronos-Bolt Tiny median. The penultimate day selects the model. The final day is reserved for testing. Real performance requires independent field evaluation. Outages are supplied manually.

**How does scheduling work?** It compares deterministic greedy orderings in 15-minute steps. The score prioritizes weighted served minutes, then minimum service, then lower backup use. The recovery search only appends grid slots after deadlines within four hours and the 24-hour task window. It cannot repair a broken continuous session. It assumes grid capacity is available.

**How was AI used?** OpenAI Codex assisted with implementation, interface design, testing and pitch preparation. The local advisor formats calculated facts. Optional Groq receives topic labels and selects relevant answer topics. No live Gemini integration was demonstrated. Describe your own contribution accurately.

**What is the biggest evidence gap?** A historical demand benchmark is available, but no measured battery or before-and-after household field pilot. Next, ask consenting households to record device watts, outage times and completed requests. Compare predicted runtime and service with observed outcomes. Never promise medical-device support.

## Before submitting

Verify on-site check-in, team details, track selection, current rules and submission receipt with the organizers. The MLH event page showed 07:00 PKT on 25 December 2026 as the submission cutoff. Keep secrets, personal databases and local environment files out of any upload. This guide does not constitute submission.



## If asked about real-world data

We backtested on six Karachi homes from LUMS REWD-P. Across 1,008 hourly forecasts, our selector reduced absolute error by 17.3% versus repeating yesterday. Chronos alone performed slightly better than the selector. Four homes lacked complete data. This checks historical demand forecasting only. We still need measured battery sessions for runtime validation.
