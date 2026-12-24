from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

files = """
validate_karachi.py karachi_results.json
CONNECTIONS.md
Field.jsx field.js field.test.js ke-bridge/manifest.json ke-bridge/bridge.js
verify_demo.py REVIEW_RESULTS.txt
Chat.jsx EnergyLab.jsx energy.js energy.test.js lab.css setup_model.py requirements-ai.txt
README.md JUDGE_DEMO.md .gitignore .env.example .streamlit/config.toml
app.py run.ps1 requirements.txt pytest.ini server.py db/schema.sql
package.json package-lock.json index.html src.jsx Recovery.jsx Advice.jsx Scene.jsx
style.css recovery.css vite.config.js data/.gitkeep dist/index.html
""".split()
for folder in ("db","ai","core","tests","views"):
    files.extend(str(p) for p in Path(folder).glob("*.py"))
for pattern in ("index-*.js","index-*.css"):
    files.extend(str(p) for p in Path("dist/assets").glob(pattern))
with ZipFile("PowerPilot-Bijli-Buddy.zip","w",ZIP_DEFLATED) as z:
    for name in files:
        assert not Path(name).is_symlink()
        z.write(name)
with ZipFile("PowerPilot-Bijli-Buddy.zip") as z:
    assert z.testzip() is None
    assert all(not n.endswith((".env",".db",".db-wal",".db-shm")) for n in z.namelist())
    print(len(z.namelist()),"entries verified")
    sources = [n for n in z.namelist() if not n.startswith("dist/") and
               (n.endswith((".py",".jsx",".js",".css",".sql",".toml",".html")) or
                n in ("requirements.txt","requirements-ai.txt","package.json","run.ps1","ke-bridge/manifest.json","CONNECTIONS.md","karachi_results.json"))]
    source_text = "".join("\n\n===== "+n+" =====\n"+z.read(n).decode("utf8") for n in sources)
    Path("PowerPilot-Source-Review.txt").write_text(
        Path("GEMINI_REVIEW.md").read_text("utf8")+"\n\n===== LOCAL TEST LOG AND SEEDED RESULTS =====\n"+
        z.read("REVIEW_RESULTS.txt").decode("utf-8-sig")+"\n\n===== SOURCE FILES =====\n"+source_text,
        encoding="utf8")
