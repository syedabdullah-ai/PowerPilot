from math import isfinite, sqrt


def per_ah(voltage, soc, min_soc, efficiency, temperature_c=25, cold_pct_per_c=0, **_):
    if not (
        0 < voltage < float("inf")
        and 0 <= soc <= 1
        and 0 <= min_soc <= 1
        and 0 < efficiency <= 1
    ):
        raise ValueError("Invalid battery parameters")
    factor = max(0, 1 - max(0, 25 - temperature_c) * cold_pct_per_c / 100)
    return voltage * max(0, soc - min_soc) * efficiency * factor


def loaded_voltage(b, w):
    """Constant DC source plus series resistance, higher root of V² - Voc V + PR = 0."""
    v = b["voltage"]
    disc = v * v - 4 * w / b["efficiency"] * b.get("resistance_mohm", 0) / 1000
    if disc < 0:
        raise ValueError("Voltage sag")
    result = (v + sqrt(disc)) / 2
    if result < b.get("cutoff_v", 0):
        raise ValueError("Voltage cutoff")
    return result


def draw(b, w):
    """Equivalent AC Wh per quarter hour, accounting for internal losses and rate."""
    if not w:
        return 0
    v = loaded_voltage(b, w)
    current = w / (v * b["efficiency"])
    rate = current * b.get("rated_hours", 20) / b["ah"] if b["ah"] else 1
    return w / 4 * b["voltage"] / v * max(1, rate) ** (b.get("peukert", 1) - 1)


def usable(ah, **params):
    if not isfinite(ah) or ah < 0:
        raise ValueError("Invalid capacity")
    return ah * per_ah(**params)


def runtime(wh, watts):
    if min(wh, watts) < 0 or not all(map(isfinite, (wh, watts))):
        raise ValueError("Invalid load or energy")
    return wh / watts if watts else None
