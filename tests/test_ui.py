from pathlib import Path
from streamlit.testing.v1 import AppTest


def test_pages(tmp_path, monkeypatch):
    path = Path("app.py").resolve()
    monkeypatch.chdir(tmp_path)
    at = AppTest.from_file(str(path), default_timeout=45).run()
    assert not at.exception
    for page in at.sidebar.radio[0].options:
        at.sidebar.radio[0].set_value(page).run()
        assert not at.exception
        if page == "Household":
            at.text_input[0].set_value("Test home")
            at.button[0].click().run()
            assert not at.exception
        if page == "Blackout Lab":
            at.toggle[0].set_value(True).run()
            assert not at.exception
        if page == "Autopilot":
            at.main.radio[0].set_value("Fixed").run()
            assert not at.exception
    at.sidebar.button[0].click().run()
    assert not at.exception
