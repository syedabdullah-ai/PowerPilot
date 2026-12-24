from core.simulation import compare, surprise, rehearse
from core.readiness import readiness
from test_core import inputs


def test_lab():
    args = inputs()
    base, best = compare(args)
    assert base["down"] == best["down"]
    a, b = surprise(args, best, 88, 2)
    assert a["down"] == b["down"] and len(a["down"]) == 24
    assert b["slots"][2] == best["slots"][2]
    scenarios = list(rehearse(args, 72))
    assert scenarios[1]["Required Ah"] > 100 and scenarios[0]["Over limit"]
    assert 0 <= readiness(args[0], best, 600, 510)[0] <= 100
