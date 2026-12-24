from .impact import impact


def readiness(needs, p, required, available):
    m = impact(needs, p)
    minimum = sum(n["minimum_minutes"] for n in needs)
    served = sum(
        min(n["minimum_minutes"], 15 * len(p["slots"][n["id"]])) for n in needs
    )
    parts = {
        "Backup energy · 40%": min(1, available / required) if required else None,
        "Essential · 30%": m["Essential %"] / 100
        if m["Essential %"] is not None
        else None,
        "Minimum · 20%": served / minimum if minimum else None,
        "Complete · 10%": m["Tasks complete"] / len(needs) if needs else None,
    }
    weights = [
        (w, x) for w, x in zip((40, 30, 20, 10), parts.values()) if x is not None
    ]
    return (
        round(100 * sum(w * x for w, x in weights) / sum(w for w, x in weights))
        if weights
        else None
    ), parts
