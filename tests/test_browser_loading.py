from datetime import date
import json
import server
from browser_bridge import dispatch
from db.repository import connect


def test_lightweight_browser_plan_matches_full_plan(tmp_path, monkeypatch):
    monkeypatch.setattr(
        server, "connect", lambda path: connect(str(tmp_path / path.split("/")[-1]))
    )
    day = date(2026, 12, 25)
    basic = server.dashboard("demo", day, include_forecast=False)
    full = server.dashboard("demo", day)
    assert basic["has_history"] and "forecast" not in basic
    assert len(full["forecast"]["values"]) == 24
    assert {k: v for k, v in full.items() if k != "forecast"} == basic
    assert full["adaptive"]["metrics"]["Tasks complete"] == 6
    assert full["adaptive"]["metrics"]["Backup Wh"] == 420
    browser_basic = json.loads(dispatch(json.dumps({
        "url": "/api/demo?day=2026-12-25&include_forecast=0",
    })))
    browser_full = json.loads(dispatch(json.dumps({
        "url": "/api/demo?day=2026-12-25&include_forecast=1",
    })))
    assert {k: v for k, v in browser_full.items() if k != "forecast"} == browser_basic
    assert browser_full["forecast"]["model"] == full["forecast"]["model"]
    assert browser_full["forecast"]["metrics"] == full["forecast"]["metrics"]
    assert browser_full["forecast"]["values"] == full["forecast"]["values"]


def test_empty_history_does_not_invent_forecast(tmp_path, monkeypatch):
    monkeypatch.setattr(
        server, "connect", lambda path: connect(str(tmp_path / path.split("/")[-1]))
    )
    d = server.dashboard("home", date(2026, 12, 25), include_forecast=False)
    assert not d["has_history"] and "forecast" not in d
    assert server.dashboard("home", date(2026, 12, 25)) == d
