from datetime import date
import pytest
from fastapi import HTTPException
import server
from db.repository import connect, rows
from test_core import inputs
from core.scheduler import plan
from core.battery import usable, draw, loaded_voltage


def test_startups():
    n, a, b, o, d = inputs()
    b.update(peak_w=180)
    a[1]["startup_extra_w"] = 100
    task = dict(n[0], duration_min=30, deadline=74)
    assert "Startup surge" in plan([task], a, b, o, d)["reasons"][1]
    b.update(peak_w=200)
    assert plan([task], a, b, o, d)["used"] == 45
    # Shared device starts once. The second device starts after the first surge.
    second = dict(n[1], earliest=73, deadline=74, duration_min=15)
    a[2]["startup_extra_w"] = 70
    result = plan([task, dict(task, id=3), second], a, b, o, d)
    assert not result["reasons"] and result["used"] == 52.5
    clash = dict(second, earliest=72, deadline=73)
    assert plan([task, clash], a, b, o, d)["reasons"]


def test_sag_temperature_rate():
    n, a, b, o, d = inputs()
    assert usable(**b) == pytest.approx(510)
    b.update(temperature_c=5, cold_pct_per_c=1, resistance_mohm=50)
    assert usable(**b) == pytest.approx(408)
    v = loaded_voltage(b, 90)
    assert v < 12 and v * (12 - v) == pytest.approx(90 * 0.05 / 0.85)
    initial = draw(b, 90)
    b.update(peukert=1.2)
    assert draw(b, 90) > initial > 90 / 4
    b.update(cutoff_v=11.9)
    result = plan([dict(n[0], deadline=88)], a, b, o, d)
    assert result["reasons"][1] == "Voltage cutoff"


def test_import_snapshot_and_trial(tmp_path, monkeypatch):
    path = str(tmp_path / "home.db")
    monkeypatch.setattr(server, "connect", lambda _: connect(path))
    server.change(
        "home",
        server.Change(action="save", table="outage", values={"start": 40, "end": 44}),
    )
    for _ in range(2):
        server.schedule(server.Schedule(windows=[(92, 100), (92, 100)]))
    with pytest.raises(HTTPException):
        server.schedule(server.Schedule(windows=[(94, 192)]))
    c = connect(path)
    assert [r["source"] for r in rows(c, "outage")] == ["Manual", "KE import"]
    b = rows(c, "battery")[0]
    c.close()
    b.update(ah=150, inverter_w=300, peak_w=450)
    server.change("home", server.Change(action="save", table="battery", values=b))
    server.trial(server.Trial(watts=100))
    server.change(
        "home", server.Change(action="save", table="battery", values=dict(b, ah=120))
    )
    server.trial(server.Trial(id=1, actual=420))
    trial = server.dashboard("home", date.today())["trials"][0]
    assert trial["predicted"] == pytest.approx(459) and trial["actual"] == 420
    with pytest.raises(HTTPException):
        server.trial(server.Trial(id=1, actual=100))
