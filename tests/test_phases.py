from datetime import date
import numpy as np
import server
from ai import bolt
from db.repository import connect
from ai.chat import answer


def demo(tmp_path, monkeypatch):
    monkeypatch.setattr(
        server, "connect", lambda path: connect(str(tmp_path / "demo.db"))
    )
    return server.dashboard("demo", date(2026, 12, 25))


def test_holdout(tmp_path, monkeypatch):
    calls = []

    def predict(y):
        calls.append(len(y))
        return np.zeros((24, 3))

    monkeypatch.setattr(bolt, "predict", predict)
    f = demo(tmp_path, monkeypatch)["forecast"]
    assert calls == [288, 312, 336]
    assert bolt.NAME in f["metrics"]
    assert f["model"] == min(f["metrics"], key=lambda k: f["metrics"][k]["validation_MAE"])


def test_offline_chat(tmp_path, monkeypatch):
    def missing(*args):
        raise TimeoutError

    monkeypatch.setattr(bolt, "predict", missing)
    d = demo(tmp_path, monkeypatch)
    assert d["forecast"]["bolt"]["status"] == "Statistical fallback"
    assert "420.0" in answer(d, "Battery kitni?", urdu=True)["message"]
    assert "Laptop" in answer(d, "Laptop ka waqt?")["message"]
    assert "Offline" in answer(d, "bill", online=True, selector=missing)["source"]
    assert answer(d, "And tomorrow?", previous="budget")["topic"] == "budget"
    assert answer(d, "wiring")["topic"] == "help"
    assert (
        "Groq"
        in answer(
            d, "load?", online=True, selector=lambda *args: (["battery"], "test")
        )["source"]
    )
    assert (
        server.chat("demo", server.Chat(question="What is my bill?", day=date.today()))[
            "topic"
        ]
        == "budget"
    )
