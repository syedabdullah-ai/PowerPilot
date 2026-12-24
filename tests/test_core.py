from datetime import datetime
import pytest
from db.repository import TZ, connect, rows, seed
from core.battery import usable, runtime
from core.scheduler import plan, windows

day = datetime(2026, 1, 1, tzinfo=TZ)


def inputs():
    c = connect(":memory:")
    seed(c)
    return (
        rows(c, "need"),
        {a["id"]: a for a in rows(c, "appliance")},
        rows(c, "battery")[0],
        windows(rows(c, "outage"), day),
        day,
    )


def test_battery():
    b = inputs()[2]
    b["ah"] = 150
    assert usable(**b) == 765 and runtime(765, 100) == 7.65 and runtime(765, 0) is None
    with pytest.raises(ValueError):
        usable(**dict(b, soc=2))


def test_shared_and_limits():
    n, a, b, o, d = inputs()
    assert len(windows([dict(start=92, end=100), dict(start=94, end=98)], d)) == 8
    r = plan(n[3:5], a, b, o, d, True)
    assert r["used"] == 60
    assert plan(n, a, dict(b, inverter_w=1), o, d)["used"] == 0
    assert plan([dict(n[0], deadline=73)], a, b, o, d)["reasons"]
    r = plan(n, a, b, o, d)
    assert r["used"] <= usable(**b)
    assert r["score"] >= plan(n, a, b, o, d, True)["score"]
    s = plan(n, a, b, o, d, previous=r, cut=89)
    assert all(
        {t for t in v if t < 89} == {t for t in s["slots"][i] if t < 89}
        for i, v in r["slots"].items()
    )
