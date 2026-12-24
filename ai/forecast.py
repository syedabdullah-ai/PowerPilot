import pandas as pd
import numpy as np
from ai.bolt import NAME
from db.repository import TZ


def validate(frame):
    if not {"timestamp", "kwh"} <= set(frame):
        raise ValueError("Required columns are timestamp and kwh.")
    idx = pd.DatetimeIndex(pd.to_datetime(frame.timestamp, errors="raise"))
    idx = idx.tz_localize(TZ) if idx.tz is None else idx.tz_convert(TZ)
    s = pd.Series(
        pd.to_numeric(frame.kwh).to_numpy(dtype=float), index=idx
    ).sort_index()
    if (
        len(s) < 48
        or not np.isfinite(s.values).all()
        or (s < 0).any()
        or (s > 100000).any()
    ):
        raise ValueError("Provide at least 48 hourly readings from 0 to 100,000 kWh.")
    if idx.min().year < 1900 or idx.max().year > 2200:
        raise ValueError("Use calendar years 1900–2200.")
    if (
        idx.hasnans
        or not (idx == idx.floor("h")).all()
        or not (s.index.diff()[1:] == pd.Timedelta(hours=1)).all()
    ):
        raise ValueError("Use one reading per full hour without gaps or duplicates.")
    return s


def ridge_day(y):
    # Direct next-hour profile from the corresponding hours on three prior days.
    # All 24 predictions use only observations available at the forecast origin.
    features = np.column_stack([y[48:-24], y[24:-48], y[:-72]])
    target = y[72:]
    center = features.mean(axis=0)
    x = features - center
    w = np.linalg.solve(x.T @ x + 0.01 * np.eye(3), x.T @ (target - target.mean()))
    future = y[-72:].reshape(3, 24)[::-1].T
    return np.maximum(0, target.mean() + (future - center) @ w)


def errors(predicted, actual):
    delta = predicted - actual
    return dict(MAE=float(np.abs(delta).mean()), RMSE=float(np.mean(delta**2) ** 0.5))


def forecast(s, advanced=None):
    # Final day is never used to rank candidates. Short histories use a fixed baseline.
    values = s.values
    validation = len(values) >= 72
    train = values[:-48] if validation else values[:-24]
    models = {"Seasonal naive": lambda y: y[-24:]}
    if len(train) >= 72:
        models["3-day hourly mean"] = lambda y: y[-72:].reshape(3, 24).mean(axis=0)
    if len(train) >= 168:
        models["Ridge regression"] = ridge_day
    if advanced is not None:
        advanced.update(status="Baseline only (need 72 hours)")
        if validation:
            from ai.bolt import predict

            try:
                valid_bolt = predict(train)[:, 1]
                models[NAME] = lambda y: (
                    valid_bolt if len(y) == len(train) else predict(y)[:, 1]
                )
                advanced.update(status="Local CPU")
            except Exception as exc:
                advanced.update(
                    status="Statistical fallback", reason=type(exc).__name__
                )
    validation_errors = (
        {name: errors(model(train), values[-48:-24]) for name, model in models.items()}
        if validation
        else {}
    )
    best = (
        min(validation_errors, key=lambda k: validation_errors[k]["MAE"])
        if validation
        else "Seasonal naive"
    )
    metrics = {}
    for name, model in models.items():
        try:
            metrics[name] = errors(model(values[:-24]), values[-24:])
            if validation:
                metrics[name]["validation_MAE"] = validation_errors[name]["MAE"]
        except Exception as exc:
            if advanced is None or name != NAME:
                raise
            advanced.update(status="Statistical fallback", reason=type(exc).__name__)
    if advanced is not None and advanced["status"] == "Local CPU":
        try:
            future = predict(values)
            advanced.update(
                low=future[:, 0].tolist(),
                median=future[:, 1].tolist(),
                high=future[:, 2].tolist(),
            )
        except Exception as exc:
            advanced.update(status="Statistical fallback", reason=type(exc).__name__)
    if best not in metrics or (
        advanced is not None
        and validation
        and best == NAME
        and "median" not in advanced
    ):
        best = min(
            (k for k in metrics if k != NAME), key=lambda k: validation_errors[k]["MAE"]
        )
    idx = pd.date_range(s.index[-1], periods=25, freq="h")[1:]
    return pd.Series(models[best](values), index=idx), metrics, best
