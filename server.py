from contextlib import closing
from contextvars import ContextVar
from datetime import date, datetime
from io import StringIO
import os
from pathlib import Path
from typing import Literal
import sqlite3
import json
import math

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from db.repository import connect, rows, seed, TZ
from core.scheduler import windows
from core.battery import usable, draw
from core.recovery import recovery
from core.readiness import readiness
from core.impact import impact
from core.simulation import compare, rehearse, surprise, sizing
from ai.advisor import explain

ROOT_DIR = Path(__file__).resolve().parent

try:
    from dotenv import load_dotenv

    load_dotenv(ROOT_DIR / ".env", interpolate=False)
except ImportError:
    pass

api = FastAPI()
allowed_origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
frontend_origin = os.getenv("FRONTEND_ORIGIN")
if frontend_origin:
    allowed_origins.append(frontend_origin.rstrip("/"))
api.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
Mode = Literal["demo", "home"]
fields = {
    "household": "name area budget tariff",
    "battery": "voltage ah soc min_soc efficiency inverter_w",
    "appliance": "name watts priority backup_eligible",
    "need": "member appliance_id earliest deadline duration_min priority minimum_minutes interruptible",
    "outage": "start end",
}


# A separate public API can bind an isolated workspace to the current request.
request_data_directory = ContextVar("request_data_directory", default=None)


def database(mode):
    data_dir = request_data_directory.get() or (ROOT_DIR / "data")
    return closing(connect((data_dir / f"{mode}.db").as_posix()))


class Schedule(BaseModel):
    windows: list[tuple[int, int]] = Field(min_length=1, max_length=48)


@api.post("/api/home/schedule")
def schedule(payload: Schedule):
    windows = sorted(set(payload.windows))
    if any(not (0 <= a < 96 and a < b <= a + 96) for a, b in windows):
        raise HTTPException(400, "Invalid outage window")
    with database("home") as c, c:
        c.execute("DELETE FROM outage WHERE source='KE import'")
        c.executemany(
            "INSERT INTO outage(household_id,start,end,source) VALUES(1,?,?,'KE import')",
            windows,
        )
    return True


class Trial(BaseModel):
    watts: float | None = Field(None, gt=0, le=1000000, allow_inf_nan=False)
    id: int | None = None
    actual: float | None = Field(None, gt=0, le=100000, allow_inf_nan=False)


@api.post("/api/home/trial")
def trial(payload: Trial):
    with database("home") as c, c:
        if payload.id is not None:
            if (
                not payload.actual
                or not c.execute(
                    "UPDATE trial SET actual=? WHERE id=? AND actual IS NULL",
                    (payload.actual, payload.id),
                ).rowcount
            ):
                raise HTTPException(400, "Trial missing or already complete")
        else:
            b = rows(c, "battery")[0]
            if not payload.watts or payload.watts > b["inverter_w"] or usable(**b) <= 0:
                raise HTTPException(400, "Check charge, inverter capacity and load.")
            try:
                expected = 15 * usable(**b) / draw(b, payload.watts)
            except ValueError as exc:
                raise HTTPException(400, str(exc)) from exc
            c.execute(
                "INSERT INTO trial(created,watts,predicted,settings) VALUES(?,?,?,?)",
                (datetime.now(TZ).isoformat(), payload.watts, expected, json.dumps(b)),
            )
    return True


@api.get("/api/health")
def health():
    return {"status": "ok"}


@api.get("/api/{mode}")
def dashboard(mode: Mode, day: date, start: int = 0, cut: int = 88, hours: int = 2, include_forecast: bool = True):
    if not (
        2000 <= day.year <= 2099
        and 0 <= start < 96
        and 0 <= cut < 96
        and 1 <= hours <= 12
    ):
        raise HTTPException(400, "Invalid window")
    with database(mode) as c:
        result = {key: rows(c, key) for key in fields}
        history = rows(c, "energyhistory")
        if mode == "home":
            result["trials"] = [
                dict(r) for r in c.execute("SELECT * FROM trial ORDER BY id DESC")
            ]
    n = result["need"]
    a = {r["id"]: r for r in result["appliance"]}
    b = result["battery"][0]
    origin = datetime.combine(day, datetime.min.time(), tzinfo=TZ)
    args = n, a, b, windows(result["outage"], origin), origin
    fixed, p = compare(args)
    energy = usable(**b)
    score, parts = readiness(n, p, sizing(n, a, b, p)["Preferred Wh"], energy)

    def summary(plan):
        metrics = impact(n, plan)
        metrics["Direct grid Wh"] = metrics["Total Wh"] - metrics["Backup Wh"]
        metrics["Direct grid PKR"] = (
            metrics["Direct grid Wh"] * result["household"][0]["tariff"] / 1000
        )
        return dict(
            metrics=metrics,
            slots={i: sorted(v) for i, v in plan["slots"].items()},
            loads=plan["loads"],
            down=sorted(plan["down"]),
            reasons=plan["reasons"],
        )

    shock = surprise(args, p, cut, hours)
    stress = []
    if n and p["down"]:
        boundary = max(p["down"]) + 1
        for delay in (0, 30, 60, 90, 120):
            scenario = p if delay == 0 else surprise(args, p, boundary, delay / 60)[1]
            stress.append(
                dict(
                    minutes=delay,
                    completed=impact(n, scenario)["Tasks complete"],
                    used=scenario["used"],
                )
            )
    result.update(
        stress=stress,
        fixed=summary(fixed),
        adaptive=summary(p),
        energy=energy,
        score=score,
        parts=parts,
        lab=list(rehearse(args, start)),
        shock=[summary(q) for q in shock],
        recovery=recovery(n, a, shock[1], cut),
    )
    result["has_history"] = bool(history)
    if history and include_forecast:
        # Forecasting libraries are needed only when requesting a forecast.
        import pandas as pd
        from ai.forecast import validate, forecast

        s = validate(pd.DataFrame(history))
        bolt = {}
        future, metrics, model = forecast(s, bolt)
        result["forecast"] = dict(
            bolt=bolt,
            source=history[0]["source"],
            model=model,
            metrics=metrics,
            previous=s.tail(24).tolist(),
            values=future.tolist(),
            labels=[t.strftime("%d %b %H:%M") for t in future.index],
        )
    return result


class Change(BaseModel):
    action: Literal["save", "delete", "restore", "csv", "advisor"]
    table: str = ""
    id: int = 0
    values: dict = {}
    csv: str = Field("", max_length=5000000)
    day: date | None = None
    online: bool = False
    urdu: bool = False


@api.post("/api/{mode}")
def change(mode: Mode, edit: Change):
    if edit.action == "advisor":
        m = dashboard(mode, edit.day or datetime.now(TZ).date())
        p = m["adaptive"]
        return explain(
            dict(
                completed=p["metrics"]["Tasks complete"],
                unmet=len(p["reasons"]),
                wh=p["metrics"]["Backup Wh"],
            ),
            edit.urdu,
            edit.online,
        )
    with database(mode) as c, c:
        try:
            if edit.action == "restore" and mode == "demo":
                seed(c)
                return True
            if edit.action == "csv" and mode == "home":
                import pandas as pd
                from ai.forecast import validate

                series = validate(pd.read_csv(StringIO(edit.csv)))
                c.execute("DELETE FROM energyhistory")
                c.executemany(
                    "INSERT INTO energyhistory VALUES(1,?,?,'User CSV')",
                    [(t.isoformat(), x) for t, x in series.items()],
                )
                return True
            table = edit.table
            keys = fields[table].split()
            single = table in ("battery", "household")
            if edit.action == "delete" and not single:
                if (
                    table == "appliance"
                    and c.execute(
                        "SELECT 1 FROM need WHERE appliance_id=?", (edit.id,)
                    ).fetchone()
                ):
                    raise ValueError("Remove linked needs first.")
                c.execute(f"DELETE FROM {table} WHERE id=?", (edit.id,))
                return True
            if edit.action != "save":
                raise ValueError("Unsupported change")
            if table == "need":
                duration = edit.values["duration_min"]
                minimum = edit.values["minimum_minutes"]
                if duration < 15 or duration % 15 or minimum % 15 or minimum > duration:
                    raise ValueError(
                        "Use 15-minute steps. Minimum must fit within duration."
                    )
            if table == "battery" and not (
                0 < edit.values["efficiency"] <= 1
                and 0 <= edit.values["soc"] <= 1
                and 0 <= edit.values["min_soc"] <= 1
                and edit.values["voltage"] > 0
            ):
                raise ValueError(
                    "Enter positive voltage and efficiency. Use fractions from 0 to 1 for charge, reserve and efficiency."
                )
            ranges = {
                "peak_w": (0, 10000000),
                "resistance_mohm": (0, 10000),
                "cutoff_v": (0, 1000),
                "temperature_c": (-60, 90),
                "cold_pct_per_c": (0, 10),
                "peukert": (1, 2),
                "rated_hours": (0.1, 1000),
            }
            if table == "appliance":
                ranges = {"startup_extra_w": (0, 10000000)}
            if table in ("appliance", "battery"):
                for key, (low, high) in ranges.items():
                    if key in edit.values:
                        x = edit.values[key]
                        if (
                            type(x) not in (int, float)
                            or not math.isfinite(x)
                            or not low <= x <= high
                        ):
                            raise ValueError(f"{key} must be between {low} and {high}.")
                        keys.append(key)
                if table == "battery":
                    merged = {**rows(c, "battery")[0], **edit.values}
                    if (
                        merged["peak_w"] and merged["peak_w"] < merged["inverter_w"]
                    ) or merged["cutoff_v"] >= merged["voltage"]:
                        raise ValueError(
                            "Peak must cover running watts and cutoff must be below source voltage."
                        )
            values = []
            for k in keys:
                x = edit.values[k]
                if k in ("name", "member", "area"):
                    if not isinstance(x, str) or not x.strip():
                        raise ValueError("Enter a name or area.")
                    x = x.strip()[:100]
                elif (
                    type(x) not in (int, float)
                    or not (-60 if k == "temperature_c" else 0) <= x <= 10000000
                    or (not single and int(x) != x)
                ):
                    raise ValueError("Invalid number")
                values.append(x)
            if single or edit.id:
                if table == "outage":
                    keys.append("source")
                    values.append("Manual")
                where = " WHERE id=?" if not single else ""
                c.execute(
                    f"UPDATE {table} SET " + ",".join(k + "=?" for k in keys) + where,
                    values + ([] if single else [edit.id]),
                )
            else:
                if table == "outage":
                    keys.append("source")
                    values.append("Manual")
                c.execute(
                    f"INSERT INTO {table}(household_id,"
                    + ",".join(keys)
                    + ") VALUES(1,"
                    + ",".join("?" for _ in keys)
                    + ")",
                    values,
                )
        except (
            KeyError,
            TypeError,
            OverflowError,
            ValueError,
            sqlite3.IntegrityError,
        ) as e:
            raise HTTPException(400, str(e)) from e
    return True


class Chat(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    previous: str = Field("", max_length=32)
    day: date
    cut: int = 88
    hours: int = 2
    urdu: bool = True
    online: bool = False


@api.post("/api/{mode}/chat")
def chat(mode: Mode, query: Chat):
    from ai.chat import answer

    data = dashboard(mode, query.day, cut=query.cut, hours=query.hours)
    return answer(data, query.question, query.previous, query.online, query.urdu)


dist_dir = ROOT_DIR / "dist"
if dist_dir.is_dir():
    api.mount("/", StaticFiles(directory=str(dist_dir), html=True))
