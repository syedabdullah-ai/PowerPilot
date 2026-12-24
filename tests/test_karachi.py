import json
from pathlib import Path
import pandas as pd
import pytest
import validate_karachi as benchmark


def test_meter_conversion():
    data = pd.DataFrame(
        {
            "datetime": pd.date_range("2023-11-01", periods=180, freq="min"),
            "Usage (kW)": 1.2,
        }
    )
    data.loc[65, "datetime"] = data.loc[64, "datetime"]
    data = data.drop(index=125)
    result = benchmark.hourly(data.to_csv(index=False).encode())
    assert result.iloc[0] == pytest.approx(1.2)
    assert result.iloc[1:].isna().all()


def test_benchmark_consistency():
    report = json.loads(
        (Path(__file__).resolve().parents[1] / "karachi_results.json").read_text()
    )
    trials = [t for home in report["tests"].values() for t in home]
    assert len(trials) * 24 == report["hours"]
    assert len(report["tests"]) + len(report["excluded"]) == 10
    for t in trials:
        assert t["scores"]["PowerPilot"] == pytest.approx(t["scores"][t["selected"]])
    for k, row in report["scores"].items():
        assert row["MAE"] == pytest.approx(
            sum(t["scores"][k]["MAE"] for t in trials) / len(trials)
        )
