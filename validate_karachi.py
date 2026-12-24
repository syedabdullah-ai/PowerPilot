"""Independent REWD-P benchmark. Store aggregate results only, never meter files."""

import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO

import httpx
import numpy as np
import pandas as pd

from ai.forecast import forecast, validate, errors
from ai.bolt import NAME

SOURCE = (
    "https://lei.lums.edu.pk/datasets/residential-energy-and-weather-data-pakistan.html"
)
BASE = "https://web.lums.edu.pk/~eig/gallery/datasets/rewdp/Karachi/karachi_House"


def hourly(raw):
    frame = pd.read_csv(BytesIO(raw), usecols=["datetime", "Usage (kW)"])
    time = pd.DatetimeIndex(
        pd.to_datetime(frame["datetime"], format="mixed", errors="raise")
    )
    kw = pd.to_numeric(frame["Usage (kW)"], errors="coerce")
    series = pd.Series(kw.to_numpy(), index=time).sort_index()
    # Reject whole hours containing duplicates, gaps, negatives or non-minute timestamps.
    good = (
        (~series.index.duplicated(keep=False))
        & (series.index == series.index.floor("min"))
        & np.isfinite(series)
        & (series >= 0)
    )
    groups = series.where(good).resample("h")
    samples = groups.count()
    values = (groups.sum() / 60).where((samples == 60) & (groups.size() == 60))
    return values.iloc[: 31 * 24]


def download(i):
    with httpx.stream(
        "GET",
        f"{BASE}{i}.csv",
        headers={"Range": "bytes=0-4999999"},
        timeout=45,
        follow_redirects=True,
    ) as r:
        r.raise_for_status()
        buf = bytearray()
        for chunk in r.iter_bytes(65536):
            buf.extend(chunk)
            if len(buf) >= 5000000:
                break
    return hourly(bytes(buf).rsplit(b"\n", 1)[0])


def evaluate(series):
    # First complete 21-day interval, aligned to local midnight. No interpolation.
    for start in range(0, len(series) - 503, 24):
        sample = series.iloc[start : start + 504]
        if sample.index[0].hour == 0 and sample.notna().all():
            break
    else:
        raise ValueError("No complete 21-day block")
    s = validate(pd.DataFrame(dict(timestamp=sample.index, kwh=sample.values)))
    result = []
    for stop in range(336, 504, 24):
        history = s.iloc[:stop]
        actual = s.values[stop : stop + 24]
        pred, _, winner = forecast(history, {})
        _, metrics, _ = forecast(s.iloc[: stop + 24], {})
        if NAME not in metrics:
            raise RuntimeError("Chronos required for the full comparison")
        scores = {k: {t: v[t] for t in ("MAE", "RMSE")} for k, v in metrics.items()}
        scores["PowerPilot"] = errors(pred.to_numpy(), actual)
        result.append(
            dict(date=str(s.index[stop].date()), selected=winner, scores=scores)
        )
    return result


def main():
    results = {}
    skipped = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs = {i: pool.submit(download, i) for i in range(31, 41)}
        for i, job in jobs.items():
            try:
                series = job.result()
                results[i] = evaluate(series)
                print(i, "scored", flush=True)
            except (ValueError, httpx.HTTPError) as exc:
                skipped[i] = str(exc)[:120]
                print(i, skipped[i], flush=True)
    days = [r for rows in results.values() for r in rows]
    if not days:
        raise RuntimeError("No qualifying household")
    score = {}
    for model in days[0]["scores"]:
        scores = [d["scores"][model] for d in days]
        score[model] = dict(
            MAE=float(np.mean([s["MAE"] for s in scores])),
            RMSE=float(np.sqrt(np.mean([s["RMSE"] ** 2 for s in scores]))),
        )
    report = dict(
        source=SOURCE,
        homes=len(results),
        days=len(days),
        hours=len(days) * 24,
        scores=score,
        excluded=skipped,
        tests=results,
    )
    Path("karachi_results.json").write_text(
        json.dumps(report, indent=2, allow_nan=False)
    )
    print(score)


if __name__ == "__main__":
    main()
