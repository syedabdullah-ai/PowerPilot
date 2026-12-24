from datetime import timedelta
from .battery import usable, draw, loaded_voltage


def windows(outages, origin):
    if origin.tzinfo is None:
        raise ValueError("Use a timezone-aware midnight")
    return {
        origin + timedelta(minutes=15 * t)
        for o in outages
        for t in range(o["start"], o["end"])
    }


def plan(needs, apps, battery, off, origin, fixed=False, previous=None, cut=0):
    down = {int((t - origin).total_seconds() / 900) for t in off}
    capacity = usable(**battery)
    if battery["inverter_w"] < 0 or any(a["watts"] <= 0 for a in apps.values()):
        raise ValueError("Invalid power")
    orders = [
        lambda n: (-n["priority"], n["deadline"]),
        lambda n: (n["deadline"], -n["priority"]),
        lambda n: -n["priority"] / apps[n["appliance_id"]]["watts"],
        lambda n: (n["interruptible"], -n["priority"]),
    ]

    def candidate(order, minimum_first):
        slots = {
            n["id"]: {
                t for t in (previous or {}).get("slots", {}).get(n["id"], []) if t < cut
            }
            for n in needs
        }
        loads, seen, reasons = {}, set(), {}
        used = spent = 0
        devices = {}

        def add(i, d, t):
            nonlocal used, spent
            slots[i].add(t)
            if (d, t) not in seen:
                seen.add((d, t))
                devices.setdefault(t, set()).add(d)
                w = apps[d]["watts"]
                old = loads.get(t, 0)
                loads[t] = loads.get(t, 0) + w
                if t in down:
                    used += w / 4
                    spent += draw(battery, old + w) - draw(battery, old)

        for n in needs:
            for t in slots[n["id"]].copy():
                add(n["id"], n["appliance_id"], t)

        def cost(d, t, start):
            if t not in down or (d, t) in seen:
                return 0
            a = apps[d]
            if not a["backup_eligible"]:
                raise ValueError("Grid only")
            old = loads.get(t, 0)
            running = old + a["watts"]
            if running > battery["inverter_w"]:
                raise ValueError("Inverter limit")
            # Assume simultaneous restarts when supply switches to backup.
            peak = running
            for k in devices.get(t, set()) | {d}:
                continued = t - 1 in down and (
                    (k, t - 1) in seen or (k == d and t > start)
                )
                if not continued:
                    peak += apps[k].get("startup_extra_w", 0)
            if peak > (battery.get("peak_w") or battery["inverter_w"]):
                raise ValueError("Startup surge")
            loaded_voltage(battery, peak)
            return draw(battery, running) - draw(battery, old)

        ordered = sorted(needs, key=lambda n: (order(n), n["id"]))
        for first in [True, False] if minimum_first else [False]:
            for n in ordered:
                i, d = n["id"], n["appliance_id"]
                done = slots[i]
                split = n["interruptible"]
                total = n["duration_min"] // 15
                target = n["minimum_minutes"] // 15 if first and split else total
                if len(done) >= target or (first and not n["minimum_minutes"]):
                    continue
                start = max(cut, n["earliest"])
                end = (
                    min(n["deadline"], n["earliest"] + total)
                    if fixed and previous is None
                    else n["deadline"]
                )
                size = 1 if split else total - len(done)
                starts = range(start, end - size + 1)
                if fixed and previous is not None:
                    # Keep the unmodified future schedule for the surprise control.
                    planned = sorted(t for t in previous["slots"][i] if t >= cut)
                    starts = planned if split else planned[:1]
                if not split and done:
                    starts = [cut] if max(done) == cut - 1 and cut + size <= end else []
                options, errors = [], set()
                if end - start < target - len(done):
                    errors.add("Window too short")
                for t in starts:
                    try:
                        wh = sum(cost(d, j, t) for j in range(t, t + size))
                        options.append((wh, t))
                    except ValueError as e:
                        errors.add(str(e))
                if not fixed:
                    options.sort()
                for wh, t in options:
                    if len(done) >= target:
                        break
                    if spent + wh > capacity + 1e-8:
                        errors.add("Battery depleted")
                        continue
                    for j in range(t, t + size):
                        if j not in done:
                            add(i, d, j)
                if len(done) < total:
                    problems = ", ".join(sorted(errors)) or "No continuous window"
                    if not split and done:
                        problems = "Interrupted · incomplete block · " + problems
                    reasons[i] = problems
                else:
                    reasons.pop(i, None)
        score = (
            sum(n["priority"] * len(slots[n["id"]]) for n in needs),
            -sum(
                max(0, n["minimum_minutes"] // 15 - len(slots[n["id"]])) for n in needs
            ),
            -spent,
        )
        return dict(
            slots=slots,
            loads=loads,
            used=used,
            spent=spent,
            reasons=reasons,
            score=score,
            down=down,
        )

    if fixed:
        return candidate(orders[0], False)
    return max(
        (candidate(order, m) for order in orders for m in (False, True)),
        key=lambda p: p["score"],
    )
