"""Download public configuration and safetensors only. No private tokens needed."""

from pathlib import Path
import httpx

target = Path("models/chronos-bolt-tiny")
target.mkdir(parents=True, exist_ok=True)
with httpx.Client(follow_redirects=True, timeout=120) as client:
    info = client.get("https://huggingface.co/api/models/amazon/chronos-bolt-tiny")
    info.raise_for_status()
    revision = info.json()["sha"]
    for name in ("config.json", "model.safetensors"):
        with client.stream(
            "GET",
            f"https://huggingface.co/amazon/chronos-bolt-tiny/resolve/{revision}/{name}",
        ) as response:
            if response.status_code != 200:
                raise RuntimeError(f"{name} download failed ({response.status_code})")
            tmp = target / (name + ".part")
            with tmp.open("wb") as out:
                for chunk in response.iter_bytes():
                    out.write(chunk)
            tmp.replace(target / name)
            print(name, tmp.with_suffix("").stat().st_size)
    (target / "revision.txt").write_text(revision)
