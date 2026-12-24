from .scheduler import plan, windows
from .battery import per_ah, usable


def compare(args):
    return plan(*args, fixed=True), plan(*args)


def surprise(args, original, start, hours):
    needs, apps, b, off, day = args
    extra_slots = hours * 4
    if extra_slots < 0 or int(extra_slots) != extra_slots:
        raise ValueError("Use quarter-hour outage increments")
    more = windows([dict(start=start, end=start + int(extra_slots))], day)
    updated = (needs, apps, b, off | more, day)
    return tuple(
        plan(*updated, fixed=fixed, previous=original, cut=start)
        for fixed in (True, False)
    )


def sizing(needs, apps, b, p):
    # Replay the requested preferred times without power constraints.
    demand = {}
    for n in needs:
        for t in range(
            n["earliest"], min(n["deadline"], n["earliest"] + n["duration_min"] // 15)
        ):
            if t in p["down"]:
                demand.setdefault(t, set()).add(n["appliance_id"])
    watts = [sum(apps[i]["watts"] for i in ids) for ids in demand.values()]
    wh = sum(watts) / 4
    peak = max(watts, default=0)
    startup = max(
        (
            sum(
                apps[i]["watts"]
                + (
                    apps[i].get("startup_extra_w", 0)
                    if i not in demand.get(t - 1, set())
                    else 0
                )
                for i in ids
            )
            for t, ids in demand.items()
        ),
        default=0,
    )
    factor = per_ah(**b)
    return {
        "Preferred Wh": wh,
        "Missing Wh": max(0, wh - usable(**b)),
        "Required Ah": wh / factor if factor else (None if wh else 0),
        "Peak W": peak,
        "Over limit": peak > b["inverter_w"],
        "Startup W": startup,
        "Peak conflict": startup > (b.get("peak_w") or b["inverter_w"]),
        "Grid-only conflict": any(
            not apps[i]["backup_eligible"] for ids in demand.values() for i in ids
        ),
    }


def rehearse(args, start):
    n, a, b, _, day = args
    for hours in (2, 4, 6):
        off = windows([dict(start=start, end=start + hours * 4)], day)
        p = plan(n, a, b, off, day)
        yield {
            "Hours": hours,
            "Unmet tasks": len(p["reasons"]),
            "Used Wh": p["used"],
            **sizing(n, a, b, p),
        }
