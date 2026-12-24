import os
import json
import re

TOPICS = (
    "battery",
    "schedule",
    "forecast",
    "budget",
    "outage",
    "recovery",
    "comparison",
    "device",
    "help",
)


def route(question, previous, stats, urdu):
    from groq import Groq

    with Groq(api_key=os.environ["GROQ_API_KEY"], timeout=9, max_retries=0) as client:
        available = {m.id for m in client.models.list().data}
        model = os.environ.get("GROQ_MODEL")
        if model not in available:
            model = "openai/gpt-oss-20b"
        if model not in available:
            raise ValueError("Unavailable model")
        result = client.chat.completions.create(
            model=model,
            temperature=0,
            max_completion_tokens=420,
            messages=[
                {
                    "role": "system",
                    "content": 'You are an energy planning assistant. Choose the best one or two local answer blocks for the user\'s question and prior topic. Output JSON only, e.g. {"topics":["battery","schedule"]}. Allowed labels: '
                    + ", ".join(TOPICS)
                    + ". Order by relevance. Use help alone for unrelated questions or wiring and safety advice. No other content.",
                },
                {
                    "role": "user",
                    "content": json.dumps(
                        dict(
                            question=question,
                            previous=previous,
                            plan=stats,
                            language="Roman Urdu" if urdu else "English",
                        )
                    ),
                },
            ],
        )
        labels = json.loads(result.choices[0].message.content)["topics"]
        if (
            not isinstance(labels, list)
            or not labels
            or any(t not in TOPICS for t in labels)
        ):
            raise ValueError("Invalid answer")
        return list(dict.fromkeys(labels))[:2], model


def answer(d, question, previous="", online=False, urdu=False, selector=route):
    q = question.lower()
    previous = previous if previous in TOPICS else ""
    p = d["adaptive"]
    m = p["metrics"]
    used = m["Backup Wh"]
    remaining = max(0,d["energy"]-p["metrics"].get("Reserve draw Wh",used))
    count = m["Tasks complete"]
    total = len(d["need"])
    f = d.get("forecast")
    h = d["household"][0]
    choices = [
        ("recovery", "recover|bachao|delay|flexib"),
        ("comparison", "compar|fixed|difference|farq|behtar"),
        ("outage", "outage|blackout|bijli|loadshed|power cut"),
        ("budget", "cost|bill|pkr|budget|rup|kharch|tariff|pais"),
        ("forecast", "forecast|peak|prediction|demand|chronos"),
        ("battery", "battery|backup|charge|wh\\b|watt|kitni dair"),
        ("schedule", "task|plan|schedule|pending|kaam|deadline|late|der se"),
    ]
    labels = [t for t, pattern in choices if re.search(pattern, q)][:1] or [
        previous or "help"
    ]
    device = next(
        (
            a
            for a in sorted(d["appliance"], key=lambda a: -len(a["name"]))
            if a["name"].lower() in q
        ),
        None,
    )
    source = "Offline"
    if online:
        try:
            labels, model = selector(
                " ".join(t for t, pattern in choices if re.search(pattern, q))
                or ("device" if device else "follow-up"),
                previous,
                dict(completed=count, total=total, backup_wh=used),
                urdu,
            )
            source = "Groq · " + model + " · local calculations"
        except Exception:
            source = "Offline · Groq unavailable"
    if device:
        labels = ["device"] + [
            t for t in labels if t not in ("help", "device", "schedule")
        ][:1]
    if re.search("wiring|shock|medical|bypass|connection kaise", q):
        labels = ["help"]

    def pick(u, e):
        return u if urdu else e

    def time(t):
        return f"{t // 4 % 24:02}:{t % 4 * 15:02}" + (" +1d" if t >= 96 else "")

    texts = {
        "help": pick(
            "Battery, bill, outage, forecast ya kisi appliance ka naam poochhein. Electrical aur medical mashwara yahan nahi milta.",
            "Ask about backup, bills, outages, demand or a saved appliance. Electrical and medical advice is outside this planner.",
        ),
        "battery": pick(
            f"{d['energy']:.1f} Wh mein se {used:.1f} Wh plan mein lagay. {remaining:.1f} Wh bachenge. Energy Lab mein load badal kar runtime dekhein.",
            f"Your plan uses {used:.1f} of {d['energy']:.1f} Wh, leaving {remaining:.1f} Wh. Try different loads in Energy Lab.",
        ),
        "comparison": pick(
            f"Fixed plan mein {d['fixed']['metrics']['Tasks complete']} aur adaptive mein {count} kaam waqt par honge.",
            f"Fixed completes {d['fixed']['metrics']['Tasks complete']} tasks on time and adaptive completes {count} with the same battery.",
        ),
        "schedule": pick(
            f"{total} mein se {count} kaam waqt par honge. ",
            f"{count} of {total} tasks fit their deadlines. ",
        ),
        "outage": pick("Manual outage ka kul waqt ", "Total manual outage duration ")
        + f"{len(p['down']) / 4:g} h. "
        + pick(
            "Blackout Lab mein mazeed waqt azmaein.",
            "Try an extension in Blackout Lab.",
        ),
        "recovery": pick(
            "Blackout Lab ke scenario mein ", "In the selected Blackout Lab scenario, "
        )
        + str(d["shock"][1]["metrics"]["Tasks complete"])
        + pick(
            " kaam waqt par honge. Mazeed kaam jo der se ho sakte hain: ",
            " tasks finish on time. Extra tasks possible with later deadlines: ",
        )
        + str(len(d["recovery"]["offers"]))
        + ".",
        "device": pick(
            "Appliance ka naam likhein.", "Include the saved appliance name."
        ),
    }
    names = {a["id"]: a["name"] for a in d["appliance"]}
    if p["reasons"]:
        texts["schedule"] += pick("Adhooray kaam: ", "Unfinished: ") + ", ".join(
            names[n["appliance_id"]] for n in d["need"] if n["id"] in p["reasons"]
        )
    if device:
        slots = set().union(
            *(
                p["slots"][n["id"]]
                for n in d["need"]
                if n["appliance_id"] == device["id"]
            )
        )
        texts["device"] = (
            f"{device['name']} · {device['watts']} W · "
            + pick(
                f"{len(slots) * 15} min chalega. ", f"{len(slots) * 15} min scheduled. "
            )
            + f"{len(slots.intersection(p['down'])) * device['watts'] / 4:g} Wh backup."
        )
        if slots:
            texts["device"] += " " + pick("Shuru ", "Starts ") + time(min(slots))
    if f:
        cost = sum(f["values"]) * h["tariff"]
        peak = max(f["values"])
        texts["budget"] = (
            pick(
                "Agley 24 ghanton ka andaza ",
                "For the 24 forecast hours, energy only is ",
            )
            + f"PKR {cost:.2f} · "
            + pick("rozana budget", "daily budget")
            + f" PKR {h['budget']:.2f}. "
            + f["source"]
        )
        texts["forecast"] = (
            f"{f['model']} · {f['source']} · "
            + pick("Sab se zyada demand ", "Highest demand ")
            + f"{f['labels'][f['values'].index(peak)]} PKT ({peak:.2f} kWh)."
        )
    else:
        texts["forecast"] = texts["budget"] = pick(
            "Pehle 48 ghanton ki CSV upload karein.",
            "Upload at least 48 hours of consumption first.",
        )
    return dict(
        message=" ".join(texts[t] for t in labels), source=source, topic=labels[0]
    )
