from fastapi.testclient import TestClient
from public_api import api

def test_public_auth_and_workspace_isolation():
    with TestClient(api) as client:
        assert client.get("/api/health").json() == {"status": "ok"}
        assert client.get("/api/home?day=2026-12-25").status_code == 401
        assert client.post("/api/home",json={"action":"restore"}).status_code == 401
        assert client.post("/api/home/schedule",json={"windows":[[1,2]]}).status_code == 401
        a=client.post("/api/session").json()["token"]
        b=client.post("/api/session").json()["token"]
        ha={"Authorization":"Bearer "+a}
        hb={"Authorization":"Bearer "+b}
        assert a!=b
        assert client.post("/api/home",headers=ha,json={"action":"save","table":"appliance","values":{"name":"Test fan","watts":45,"priority":3,"backup_eligible":1}}).status_code==200
        assert len(client.get("/api/home?day=2026-12-25",headers=ha).json()["appliance"])==1
        assert client.get("/api/home?day=2026-12-25",headers=hb).json()["appliance"]==[]
        assert client.get("/api/demo?day=2026-12-25",headers=hb).json()["adaptive"]["metrics"]["Tasks complete"]==6
        assert client.post("/api/demo/chat",headers=ha,json={"question":"How much battery?","day":"2026-12-25","online":True}).json()["source"]=="Offline"
        assert client.get("/api/home?day=2026-12-25",headers={"Authorization":"Bearer "+"0"*43}).status_code==401
        assert client.get("/docs",headers=ha).status_code==404
