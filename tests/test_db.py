from db.repository import connect, rows, seed


def test_reset(tmp_path):
    path = str(tmp_path / "demo.db")
    c = connect(path)
    old = rows(c, "need")
    with c:
        c.execute("DELETE FROM need")
    c.close()
    c = connect(path)
    assert not rows(c, "need")
    seed(c)
    assert rows(c, "need") == old and len(old) == 6
