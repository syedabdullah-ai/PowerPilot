import random
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from core.simulation import compare, surprise
from core.battery import usable
from core.recovery import recovery
from ai.forecast import validate, forecast
from test_core import inputs
import server
from db.repository import connect


def test_karachi_recovery():
    args = inputs()
    _, p = compare(args)
    a, b = surprise(args, p, 88, 2)
    r = recovery(*args[:2], b, 88)
    assert [(o["id"], o["delay"]) for o in r["offers"]] == [(6, 60), (3, 90)]
    assert sum(o["grid_wh"] for o in r["offers"]) == 730
    assert r["locked"] == [1]
    assert all(t not in b["down"] for o in r["offers"] for t in o["slots"])
    assert a["slots"][2] == p["slots"][2]


def test_delayed_continuous_replay():
    n, a, b, o, d = inputs()
    args = ([dict(n[0], duration_min=120, minimum_minutes=60)], a, b, o, d)
    _, p = compare(args)
    assert min(p["slots"][1]) == 88
    fixed, adaptive = surprise(args, p, 90, 1)
    assert fixed["slots"] == p["slots"] == adaptive["slots"]


def test_ridge():
    s = validate(
        pd.DataFrame(
            dict(
                timestamp=pd.date_range("2025-02-01", periods=216, freq="h"),
                kwh=[0.1, 0.2, 0.3] * 72,
            )
        )
    )
    pred, metrics, _ = forecast(s)
    assert "Ridge regression" in metrics and len(pred) == 24 and min(pred) >= 0


@pytest.mark.parametrize("seed", range(30))
def test_physical_constraints(seed):
    rng = random.Random(seed)
    n, a, b, o, d = inputs()
    b.update(ah=rng.randrange(200), soc=rng.random(), inverter_w=rng.randrange(350))
    for r in n:
        r["priority"] = rng.randint(1, 5)
        r["deadline"] = rng.randint(73, 110)
    args = n, a, b, o, d
    f, p = compare(args)
    cut = rng.randrange(72, 96)
    for q in (f, p, *surprise(args, p, cut, rng.randint(1, 10))):
        assert q["used"] <= usable(**b) + 1e-7
        assert sum(w / 4 for t, w in q["loads"].items() if t in q["down"]) == q["used"]
        for t, w in q["loads"].items():
            ids = {r["appliance_id"] for r in n if t in q["slots"][r["id"]]}
            assert w == sum(a[i]["watts"] for i in ids)
            if t in q["down"]:
                assert w <= b["inverter_w"] and all(
                    a[i]["backup_eligible"] for i in ids
                )
        for r in n:
            v = q["slots"][r["id"]]
            assert len(v) * 15 <= r["duration_min"]
            assert all(r["earliest"] <= t < r["deadline"] for t in v)
            if not r["interruptible"] and v:
                assert max(v) - min(v) + 1 == len(v)
            if q is not f:
                assert {t for t in v if t < cut} == {
                    t for t in p["slots"][r["id"]] if t < cut
                }


def test_browser_api(tmp_path, monkeypatch):
    monkeypatch.setattr(
        server, "connect", lambda path: connect(str(tmp_path / path.split("/")[-1]))
    )
    client = TestClient(server.api)
    assert client.get("/api/health").json() == {"status": "ok"}
    response = client.options(
        "/api/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    path = "/api/home"

    def read():
        r = client.get(path + "?day=2026-12-25")
        assert r.status_code == 200
        return r.json()

    def save(table, id=0, **values):
        return client.post(
            path, json=dict(action="save", table=table, id=id, values=values)
        ).status_code

    assert read()["score"] is None
    assert save("household", name="Test", area="Karachi", budget=300, tariff=60) == 200
    assert (
        save(
            "battery",
            voltage=12,
            ah=150,
            soc=1,
            min_soc=0.5,
            efficiency=0.85,
            inverter_w=250,
        )
        == 200
    )
    assert (
        save("appliance", name="Light", watts=10, priority=5, backup_eligible=1) == 200
    )
    assert (
        save("appliance", 1, name="Lamp", watts=50, priority=5, backup_eligible=1)
        == 200
    )
    assert (
        save(
            "need",
            member="Test",
            appliance_id=1,
            earliest=92,
            deadline=100,
            duration_min=60,
            minimum_minutes=30,
            priority=5,
            interruptible=0,
        )
        == 200
    )
    assert save("outage", start=92, end=100) == 200
    assert save("outage", start=90, end=95) == 200
    r = read()
    assert r["energy"] == 765 and r["adaptive"]["metrics"]["Backup Wh"] == 50
    assert (
        client.post(
            path, json=dict(action="delete", table="appliance", id=1)
        ).status_code
        == 400
    )
    assert (
        save(
            "battery",
            voltage=12,
            ah=150,
            soc=8,
            min_soc=0.5,
            efficiency=0.85,
            inverter_w=250,
        )
        == 400
    )
    csv = pd.DataFrame(
        dict(timestamp=pd.date_range("2026-01-01", periods=200, freq="h"), kwh=0.4)
    ).to_csv(index=False)
    assert client.post(path, json=dict(action="csv", csv=csv)).status_code == 200
    assert (
        client.post(path, json=dict(action="csv", csv="timestamp,kwh")).status_code
        == 400
    )
    assert read()["forecast"]["source"] == "User CSV"
    for urdu in (True, False):
        assert (
            client.post(path, json=dict(action="advisor", urdu=urdu)).status_code == 200
        )
    for t in ("need", "appliance", "outage"):
        assert (
            client.post(path, json=dict(action="delete", table=t, id=1)).status_code
            == 200
        )
    assert not read()["need"]
    assert client.get(path + "?day=2026-12-25&cut=98").status_code == 400
