import sqlite3
from pathlib import Path
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Asia/Karachi")


def connect(path):
    c = sqlite3.connect(path)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    c.executescript(Path(__file__).with_name("schema.sql").read_text())
    # Preserve existing household files. Defaults reproduce the original ideal model.
    with c:
        for table, columns in {
            "appliance": {"startup_extra_w": 0},
            "battery": {
                "peak_w": 0,
                "resistance_mohm": 0,
                "cutoff_v": 0,
                "temperature_c": 25,
                "cold_pct_per_c": 0,
                "peukert": 1,
                "rated_hours": 20,
            },
        }.items():
            existing = {r[1] for r in c.execute(f"PRAGMA table_info({table})")}
            for col, default in columns.items():
                if col not in existing:
                    c.execute(
                        f"ALTER TABLE {table} ADD COLUMN {col} REAL NOT NULL DEFAULT {default}"
                    )
    if not c.execute("SELECT id FROM household").fetchone():
        seed(c, path.endswith("demo.db"))
    return c


def seed(c, demo=True):
    with c:
        c.execute("DELETE FROM household")
        c.execute(
            "INSERT INTO household VALUES(1,?,?,500,55)",
            ("Siddiqui family" if demo else "My home", "Karachi"),
        )
        c.execute(
            "INSERT INTO battery(household_id,voltage,ah,soc,min_soc,efficiency,inverter_w) VALUES(1,12,?,1,.5,.85,?)",
            (100 if demo else 0, 300 if demo else 0),
        )
        if not demo:
            return
        c.executemany(
            "INSERT INTO appliance(id,household_id,name,watts,priority,backup_eligible) VALUES(?,1,?,?,?,?)",
            [
                (1, "Laptop", 90, 5, 1),
                (2, "Study lamp", 30, 5, 1),
                (3, "Fan", 120, 3, 1),
                (4, "Router", 15, 5, 1),
                (5, "Laundry", 550, 1, 0),
            ],
        )
        c.executemany(
            "INSERT INTO need VALUES(?,1,?,?,?,?,?,?,?,?)",
            [
                (1, "Sara", 1, 72, 96, 180, 5, 120, 0),
                (2, "Ali", 2, 72, 88, 120, 5, 90, 1),
                (3, "Family", 3, 72, 96, 240, 3, 90, 1),
                (4, "Sara", 4, 72, 96, 240, 5, 180, 1),
                (5, "Ali", 4, 72, 88, 120, 4, 60, 1),
                (6, "Family", 5, 72, 96, 60, 1, 60, 0),
            ],
        )
        c.execute("INSERT INTO outage VALUES(1,1,72,88,'Manual')")
        start = datetime(2026, 1, 1, tzinfo=TZ)
        c.executemany(
            "INSERT INTO energyhistory VALUES(1,?,?,'Synthetic demo')",
            [
                (
                    (start + timedelta(hours=i)).isoformat(),
                    0.25 + 0.45 * (17 <= i % 24 <= 22) + 0.02 * (i % 7),
                )
                for i in range(336)
            ],
        )


def rows(c, table):
    if table not in (
        "household",
        "battery",
        "need",
        "appliance",
        "outage",
        "energyhistory",
    ):
        raise ValueError(table)
    return [dict(r) for r in c.execute("SELECT * FROM " + table + " ORDER BY rowid")]
