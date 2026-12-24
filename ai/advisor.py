import os


def choose(stats, key, model):
    from groq import Groq

    client = Groq(api_key=key, timeout=5, max_retries=0)
    if model not in [m.id for m in client.models.list().data]:
        return None
    # Constrain the response to vetted text by accepting a focus token only.
    reply = client.chat.completions.create(
        model=model,
        max_tokens=10,
        messages=[
            {
                "role": "system",
                "content": "Choose one explanation focus. Return only energy or tasks. No advice or numbers.",
            },
            {"role": "user", "content": str(stats)},
        ],
    )
    return reply.choices[0].message.content.strip()


def explain(stats, urdu=False, online=False, selector=choose):
    key, model = os.getenv("GROQ_API_KEY"), os.getenv("GROQ_MODEL")
    focus = None
    if online and key and model:
        try:
            focus = selector(stats, key, model)
        except Exception:
            pass
    count, missing, wh = stats["completed"], stats["unmet"], stats["wh"]
    if urdu:
        tasks = f"{count} kaam mukammal hain. {missing} adhooray hain. "
        tasks += (
            "Autopilot mein wajah dekh kar waqt badlein."
            if missing
            else "Sab kaam apni deadline mein hain."
        )
        energy = f"Backup se {wh:.1f} Wh lagay. Planner ne grid ke waqt ko tarjeeh di jahan mumkin tha."
    else:
        tasks = f"{count} tasks completed and {missing} unfinished. "
        tasks += (
            "Check the reasons in Autopilot and widen flexible windows."
            if missing
            else "All tasks fit their deadlines."
        )
        energy = (
            f"Backup supplied {wh:.1f} Wh. The planner favors grid slots when possible."
        )
    return (energy + " " + tasks if focus == "energy" else tasks + " " + energy), (
        "Groq focus · local explanation"
        if focus in ("tasks", "energy")
        else "Offline explanation"
    )
