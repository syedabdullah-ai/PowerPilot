def impact(needs, p):
    lengths = {i: len(v) * 15 for i, v in p["slots"].items()}
    essential = [n for n in needs if n["priority"] >= 4]

    def coverage(group):
        return (
            sum(lengths[n["id"]] == n["duration_min"] for n in group) / len(group)
            if group
            else None
        )

    return {
        "Tasks complete": sum(lengths[n["id"]] == n["duration_min"] for n in needs),
        "Need-hours": sum(lengths.values()) / 60,
        "Essential %": 100 * coverage(essential) if essential else None,
        "Backup hours served": len(p["down"].intersection(p["loads"])) / 4,
        "Backup Wh": p["used"],
        "Reserve draw Wh": p.get("spent", p["used"]),
        "Total Wh": sum(p["loads"].values()) / 4,
    }
