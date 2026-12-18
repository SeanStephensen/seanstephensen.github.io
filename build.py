#!/usr/bin/env python3
"""Build index.html from site.toml and each project's repo.

Usage:
  python3 build.py               # fetch READMEs and status from GitHub (used by the Action)
  python3 build.py --local DIR   # read from local clones in DIR/<repo>/ instead
"""
import re
import sys
import tomllib
import urllib.request
from datetime import date
from html import escape
from pathlib import Path

# Same stages as studio/tools/timeline.py
STAGES = ["Kickoff", "Requirements", "Concept", "Risk prototypes", "Detailed design",
          "Build Rev A", "Test and revise", "Manufacturing readiness", "Build final", "Launch"]


def read(owner, repo, path, local):
    if local:
        p = Path(local) / repo / path
        return p.read_text() if p.exists() else None
    url = f"https://raw.githubusercontent.com/{owner}/{repo}/main/{path}"
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            return r.read().decode()
    except Exception:
        return None


def project(owner, repo, local):
    readme = read(owner, repo, "README.md", local) or ""
    title = next((l[2:].strip() for l in readme.splitlines() if l.startswith("# ")), repo)
    # first plain paragraph after the title
    paras = [p.strip() for p in re.split(r"\n\s*\n", readme) if p.strip()]
    desc = next((p for p in paras if not p.startswith(("#", "!", "|", "-", "*", "```"))), "")
    desc = desc.replace(" Personal project, built in the open.", "")
    status = read(owner, repo, "docs/status.toml", local)
    stage, pct = None, None
    if status:
        st = tomllib.loads(status)
        stages = [i for i in range(len(STAGES)) if i not in set(st.get("skip", []))]
        if st.get("goal", "personal") != "product":
            stages = [i for i in stages if i != 9]
        crit = st.get("criteria", [])
        frac = sum(1 for c in crit if c.get("done")) / len(crit) if crit else 0
        stage = st["stage"]
        pct = round(100 * (stages.index(stage) + frac) / len(stages))
    return dict(repo=repo, title=title, desc=desc, stage=stage, pct=pct,
                url=f"https://github.com/{owner}/{repo}")


def page(site, projects):
    gh = site["github"]
    cards = []
    for p in projects:
        prog = ""
        if p["stage"] is not None:
            prog = (f'<p class="stage">Stage {p["stage"]}: {escape(STAGES[p["stage"]])}</p>'
                    f'<div class="bar" role="img" aria-label="{p["pct"]}% complete">'
                    f'<span style="width:{max(p["pct"], 2)}%"></span></div>')
        cards.append(f"""
    <article>
      <h3><a href="{p['url']}">{escape(p['title'])}</a></h3>
      <p>{escape(p['desc'])}</p>
      {prog}
    </article>""")
    links = [f'<a href="https://github.com/{gh}">GitHub</a>'] + [
        f'<a href="{escape(l["url"])}">{escape(l["label"])}</a>' for l in site.get("links", [])]
    about = " ".join(site["about"].split())
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(site['name'])}</title>
<meta name="description" content="{escape(site['tagline'])}">
<link rel="stylesheet" href="style.css">
</head>
<body>
<header>
  <h1>{escape(site['name'])}</h1>
  <p class="tagline">{escape(site['tagline'])}</p>
</header>
<main>
  <section>
    <h2>Projects</h2>{''.join(cards)}
  </section>
  <section>
    <h2>About</h2>
    <p>{escape(about)}</p>
  </section>
</main>
<footer>
  <p>{' · '.join(links)}</p>
  <p class="small">Updated {date.today():%B %-d, %Y}.</p>
</footer>
</body>
</html>
"""


def main():
    local = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--local" else None
    here = Path(__file__).parent
    site = tomllib.loads((here / "site.toml").read_text())
    projects = [project(site["github"], p["repo"], local) for p in site["projects"]]
    (here / "index.html").write_text(page(site, projects))
    print(f"index.html: {len(projects)} projects")


if __name__ == "__main__":
    main()
