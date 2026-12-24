import pandas as pd
import pytest
from ai.forecast import validate, forecast
from ai.advisor import explain


def test_forecast():
    frame = pd.DataFrame(
        dict(
            timestamp=pd.date_range("2026-01-01", periods=120, freq="h"),
            kwh=list(range(24)) * 5,
        )
    )
    y, m, name = forecast(validate(frame.iloc[:48]))
    assert len(y) == 24 and m[name]["MAE"] == 0 and len(m) == 1
    assert len(forecast(validate(frame))[1]) == 2
    for f in (frame.drop(10), pd.concat([frame, frame.iloc[:1]])):
        with pytest.raises(ValueError):
            validate(f)


def test_offline(monkeypatch):
    stats = dict(completed=1, unmet=2, wh=15)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    assert "Offline" in explain(stats, online=True)[1]
    monkeypatch.setenv("GROQ_API_KEY", "fake")
    monkeypatch.setenv("GROQ_MODEL", "test")

    def fail(*args):
        raise TimeoutError

    assert "Offline" in explain(stats, True, True, fail)[1]
