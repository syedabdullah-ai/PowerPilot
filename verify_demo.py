"""Run the judge scenario with a fresh seed, without reading personal records."""
import json
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from db.repository import connect
import server


def evidence():
    with TemporaryDirectory() as temp, patch.object(
        server, "connect", lambda _: connect(str(Path(temp) / "demo.db"))
    ):
        d = server.dashboard("demo", date(2026, 12, 25), start=72, cut=88, hours=2)
    f = d["forecast"]
    return dict(
        data="Synthetic seed, 336 hours. Train 288, validation 24, test 24.",
        selected=f["model"],
        model_metrics=f["metrics"],
        chronos=f["bolt"]["status"],
        fixed=d["fixed"]["metrics"],
        adaptive=d["adaptive"]["metrics"],
        readiness=d["score"],
        surprise=[p["metrics"] for p in d["shock"]],
        recovery=d["recovery"],
        delayed_return=d["stress"],
    )


if __name__ == "__main__":
    print(json.dumps(evidence(), indent=2))
