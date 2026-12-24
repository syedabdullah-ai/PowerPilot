from functools import lru_cache
from pathlib import Path
from threading import Lock
import numpy as np

PATH = Path(__file__).resolve().parents[1] / "models" / "chronos-bolt-tiny"
NAME = "Chronos-Bolt Tiny"
_lock = Lock()


@lru_cache(maxsize=1)
def pipeline():
    import torch
    from chronos import BaseChronosPipeline

    torch.set_num_threads(min(torch.get_num_threads(), 4))
    return BaseChronosPipeline.from_pretrained(
        str(PATH), device_map="cpu", local_files_only=True
    )


@lru_cache(maxsize=24)
def infer(values):
    pipe = pipeline()
    import torch

    with torch.inference_mode():
        quantiles, _ = pipe.predict_quantiles(
            torch.tensor(values, dtype=torch.float32),
            prediction_length=24,
            quantile_levels=[0.1, 0.5, 0.9],
        )
    result = quantiles[0].cpu().float().numpy()
    if result.shape != (24, 3) or not np.isfinite(result).all():
        raise ValueError("Invalid forecast")
    return np.maximum(result, 0)


def predict(values):
    if not (PATH / "model.safetensors").is_file():
        raise FileNotFoundError("Chronos weights missing")
    with _lock:
        return infer(tuple(values[-512:]))
