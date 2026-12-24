import subprocess
import sys
import time
from urllib.request import urlopen

with subprocess.Popen(
    [
        sys.executable,
        "-m",
        "streamlit",
        "run",
        "app.py",
        "--server.headless=true",
        "--server.address=127.0.0.1",
        "--server.port=18541",
    ]
) as server:
    try:
        for _ in range(25):
            if server.poll() is not None:
                raise RuntimeError("Server exited")
            try:
                with urlopen("http://127.0.0.1:18541/_stcore/health", timeout=1) as r:
                    assert r.read() == b"ok"
                    print("Health OK")
                    break
            except OSError:
                time.sleep(0.4)
        else:
            raise TimeoutError
    finally:
        server.terminate()
