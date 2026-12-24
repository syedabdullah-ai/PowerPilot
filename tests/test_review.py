import pandas as pd
import numpy as np
from ai.forecast import forecast
from ai.chat import answer
from core.scheduler import windows, plan
from core.recovery import recovery
from test_core import inputs
from test_phases import demo


def test_selection_is_independent_of_final_day():
    idx = pd.date_range("2026-01-01", periods=336, freq="h", tz="Asia/Karachi")
    s = pd.Series(np.arange(336) % 17, index=idx, dtype=float)
    _, a, first = forecast(s)
    s.iloc[-24:] = 999
    _, b, second = forecast(s)
    assert first == second
    assert all(a[k]["validation_MAE"] == b[k]["validation_MAE"] for k in a)
    assert a[first]["MAE"] != b[first]["MAE"]
    assert "validation_MAE" not in forecast(s[:48])[1]["Seasonal naive"]


def test_midnight_recovery_and_overlap():
    n, a, b, _, day = inputs()
    task = dict(n[-1], earliest=92, deadline=96, duration_min=60)
    off = windows([dict(start=92, end=98), dict(start=95, end=100)], day)
    p = plan([task], a, b, off, day)
    assert p["down"] == set(range(92, 100))
    assert not recovery([task], a, p, 96, horizon=7)["offers"]
    offer = recovery([task], a, p, 96, horizon=8)["offers"][0]
    assert offer["slots"] == [100, 101, 102, 103] and offer["delay"] == 120
    assert offer["grid_wh"] == 550


def test_cost_stress_and_chat_privacy(tmp_path, monkeypatch):
    d = demo(tmp_path, monkeypatch)
    f, p = d["fixed"]["metrics"], d["adaptive"]["metrics"]
    assert f["Direct grid PKR"] == 0 and p["Direct grid PKR"] == 55
    assert p["Total Wh"] - f["Total Wh"] == 910
    assert [d["stress"][i]["completed"] for i in (0, -1)] == [6, 3]
    captured = []

    def selector(*args):
        captured.append(args)
        return ["battery"], "mock"

    answer(
        d,
        "Sara private@example.com 03000000000 battery?",
        online=True,
        selector=selector,
    )
    assert captured[0][0] == "battery" and "private" not in str(captured)
