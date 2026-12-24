from datetime import date
import server
from server import Change, dashboard, change
from db.repository import connect


def test_workspace(tmp_path, monkeypatch):
    monkeypatch.setattr(
        server, "connect", lambda path: connect(str(tmp_path / path.split("/")[-1]))
    )
    day = date(2026, 12, 25)
    result = dashboard("demo", day)
    assert result["adaptive"]["metrics"]["Tasks complete"] == 6
    assert len(result["forecast"]["values"]) == 24
    assert result["shock"][1]["metrics"]["Tasks complete"] == 3
    assert change("demo", Change(action="advisor", day=day))[1].startswith("Offline")
    change(
        "home",
        Change(
            action="save",
            table="appliance",
            values=dict(name="Fan", watts=45, priority=3, backup_eligible=1),
        ),
    )
    change("demo", Change(action="restore"))
    assert len(dashboard("home", day)["appliance"]) == 1
    change("home", Change(action="delete", table="appliance", id=1))
    assert dashboard("home", day)["appliance"] == []
