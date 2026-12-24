"""Find grid-only extensions without changing any previously allocated slot."""


def recovery(needs, apps, plan, cut, horizon=16):
    offers, locked = [], []
    occupied = {(n["appliance_id"], t) for n in needs for t in plan["slots"][n["id"]]}
    # Earlier grid service may already be shared by another member.
    for n in sorted(needs, key=lambda x: (-x["priority"], x["deadline"], x["id"])):
        i = n["id"]
        current = plan["slots"][i]
        missing = n["duration_min"] // 15 - len(current)
        end = n["deadline"]
        if missing <= 0 or end < cut:
            continue
        if current and not n["interruptible"]:
            locked.append(i)
            continue
        free = []
        for t in range(end, min(end + horizon, n["earliest"] + 96)):
            if t in plan["down"]:
                if not n["interruptible"]:
                    free.clear()
                continue
            free.append(t)
            if len(free) == missing:
                offers.append(
                    dict(
                        id=i,
                        slots=free,
                        delay=(t + 1 - end) * 15,
                        device=n["appliance_id"],
                    )
                )
                break
    offers.sort(key=lambda o: o["delay"])
    for offer in offers:
        device = offer["device"]
        extra = {(device, t) for t in offer["slots"]} - occupied
        occupied.update(extra)
        offer["grid_wh"] = len(extra) * apps[device]["watts"] / 4
    return dict(offers=offers, locked=locked)
