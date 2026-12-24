"""Public hackathon API: all household data is isolated per temporary session.

Run this module, not server:api, on an Internet-facing host. No shared
household database, no persistent user records, no online advisor requests.
"""
import hashlib
import os
import secrets
import shutil
import tempfile
import threading
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse

import server

api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
ROOT = Path(tempfile.mkdtemp(prefix="powerpilot-sessions-"))
TTL = 6 * 60 * 60
MAX_SESSIONS = 128
lock = threading.Lock()
sessions = {}


def session_key(token):
    return hashlib.sha256(token.encode()).hexdigest()


@api.post("/api/session")
def create_session():
    now = time.monotonic()
    with lock:
        for key in list(sessions):
            path, expires = sessions[key]
            if expires <= now:
                del sessions[key]
                shutil.rmtree(path, ignore_errors=True)
        if len(sessions) >= MAX_SESSIONS:
            raise HTTPException(503, "Temporary demo workspace limit reached.")
        token = secrets.token_urlsafe(32)
        key = session_key(token)
        path = ROOT / key
        path.mkdir(mode=0o700)
        sessions[key] = (path, now + TTL)
    return JSONResponse({"token": token}, headers={"Cache-Control": "no-store"})


@api.middleware("http")
async def isolate_workspace(request: Request, call_next):
    if request.method == "OPTIONS" or request.url.path in (
        "/api/health", "/api/session"
    ):
        return await call_next(request)
    value = request.headers.get("Authorization", "")
    if not value.startswith("Bearer ") or len(value) != 50:
        return JSONResponse({"detail": "A demo session is required."}, status_code=401)
    with lock:
        entry = sessions.get(session_key(value[7:]))
        if entry is None or entry[1] <= time.monotonic():
            return JSONResponse({"detail": "Demo session expired."}, status_code=401)
    context = server.request_data_directory.set(entry[0])
    try:
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response
    finally:
        server.request_data_directory.reset(context)


origins = [os.environ["FRONTEND_ORIGIN"]] if os.environ.get("FRONTEND_ORIGIN") else []
api.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["Content-Type", "Authorization"])

api.add_api_route("/api/health", server.health, methods=["GET"])
api.add_api_route("/api/{mode}", server.dashboard, methods=["GET"])
api.add_api_route("/api/home/schedule", server.schedule, methods=["POST"])
api.add_api_route("/api/home/trial", server.trial, methods=["POST"])


@api.post("/api/{mode}")
def change(mode: server.Mode, edit: server.Change):
    return server.change(mode, edit.model_copy(update={"online": False}))


@api.post("/api/{mode}/chat")
def chat(mode: server.Mode, query: server.Chat):
    return server.chat(mode, query.model_copy(update={"online": False}))
