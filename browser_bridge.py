"""Invoke the same PowerPilot calculation/validation functions inside browser Python."""
import json
from datetime import date
from urllib.parse import parse_qs, urlsplit
from fastapi.encoders import jsonable_encoder
import server


def dispatch(raw):
    request = json.loads(raw)
    url = urlsplit(request["url"])
    path = url.path.strip("/").split("/")
    body = request.get("body")
    if path == ["api", "health"]:
        result = server.health()
    elif len(path) >= 2 and path[0] == "api" and path[1] in ("demo", "home"):
        mode = path[1]
        if len(path) == 2 and body is None:
            p = {key: values[0] for key,values in parse_qs(url.query).items()}
            result = server.dashboard(mode, date.fromisoformat(p["day"]), int(p.get("start",0)), int(p.get("cut",88)), int(p.get("hours",2)), p.get("include_forecast","1") == "1")
        elif len(path) == 2 and body is not None:
            result = server.change(mode, server.Change.model_validate({**body, "online": False}))
        elif len(path) == 3 and path[2] == "chat":
            result = server.chat(mode, server.Chat.model_validate({**body, "online": False}))
        elif path == ["api", "home", "schedule"]:
            result = server.schedule(server.Schedule.model_validate(body))
        elif path == ["api", "home", "trial"]:
            result = server.trial(server.Trial.model_validate(body))
        else:
            raise ValueError("Invalid request")
    else:
        raise ValueError("Invalid request")
    return json.dumps(jsonable_encoder(result))
