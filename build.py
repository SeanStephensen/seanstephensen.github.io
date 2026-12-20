#!/usr/bin/env python3
"""Build index.html and studio/index.html from site.toml and each project's repo.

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
STAGES = ["Kickoff", "Brief", "Concept", "Risk prototypes", "Detailed design",
          "Build Rev A", "Test and revise", "Manufacturing readiness", "Build final", "Launch"]


# What visitors see: plain phases, not internal stages or gates (studio PROCESS.md
# "Public phase names"). Stage index -> phase.
def phase(stage, goal):
    if stage <= 2:
        return "Concept"
    if stage <= 4:
        return "Design"
    if stage <= 6:
        return "Prototype"
    if stage <= 8:
        return "Production" if goal == "product" else "Final build"
    return "Launch"


def phases(goal):
    return ["Concept", "Design", "Prototype", "Production" if goal == "product" else "Final build"] + (
        ["Launch"] if goal == "product" else [])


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
    stage, pct, goal = None, None, "personal"
    if status:
        st = tomllib.loads(status)
        stages = [i for i in range(len(STAGES)) if i not in set(st.get("skip", []))]
        goal = st.get("goal", "personal")
        if goal != "product":
            stages = [i for i in stages if i != 9]
        crit = st.get("criteria", [])
        frac = sum(1 for c in crit if c.get("done")) / len(crit) if crit else 0
        stage = st["stage"]
        pct = round(100 * (stages.index(stage) + frac) / len(stages))
    return dict(repo=repo, title=title, desc=desc, stage=stage, pct=pct, goal=goal,
                url=f"https://github.com/{owner}/{repo}")


def shell(site, title, body, root, page):
    gh = site["github"]
    links = [("GitHub", f"https://github.com/{gh}"), ("LinkedIn", site.get("linkedin", "")),
             ("Email", f"mailto:{site['email']}" if site.get("email") else "")]
    foot = " · ".join(f'<a href="{escape(u)}">{l}</a>' for l, u in links if u)
    if site.get("email"):
        foot += f' · {escape(site["email"])}'
    pages = [("", site["name"]), ("studio/", site["studio"]["name"]), ("music/", "Music")]
    nav = " ".join(f'<a href="{root}{p}"{' aria-current="page"' if p == page else ""}>{escape(n)}</a>'
                   for p, n in pages)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<meta name="description" content="{escape(site['tagline'])}">
<link rel="icon" href="{root}assets/sen-stamp-pine.svg" type="image/svg+xml">
<link rel="icon" href="{root}assets/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="{root}assets/apple-touch-icon.png">
<meta name="theme-color" content="#F3F0E8" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1E1F1D" media="(prefers-color-scheme: dark)">
<link rel="stylesheet" href="{root}style.css">
<script src="{root}assets/slide.js"></script>
</head>
<body class="{ {"": "personal", "studio/": "studio", "music/": "music"}[page] }">
<nav>{nav}</nav>
{body}
<footer>
  <p>{foot}</p>
  <p class="small">{escape(site.get("copyright", ""))} Updated {date.today():%B %-d, %Y}.</p>
</footer>
</body>
</html>
"""


def cards(projects):
    out = []
    for p in projects:
        prog = ""
        if p["stage"] is not None:
            ph, all_ = phase(p["stage"], p["goal"]), phases(p["goal"])
            i = all_.index(ph)
            nxt = f' <span class="small">· next: {escape(all_[i + 1].lower())}</span>' if i + 1 < len(all_) else ""
            prog = (f'<p class="stage">{escape(ph)} phase{nxt}</p>'
                    f'<div class="bar" role="img" aria-label="{p["pct"]}% complete">'
                    f'<span style="width:{max(p["pct"], 2)}%"></span></div>')
        out.append(f"""
    <article class="project">
      <figure class="model" data-model="{escape(p['repo'])}" data-title="{escape(p['title'].lower())}">
        <canvas role="img"></canvas><figcaption></figcaption>
      </figure>
      <div>
        <h3><a href="{p['url']}">{escape(p['title'])}</a></h3>
        <p>{escape(p['desc'])}</p>
        {prog}
      </div>
    </article>""")
    return "".join(out)


def flat(text):
    return escape(" ".join(text.split()))


def home(site, projects):
    st = site["studio"]
    names = ", ".join(escape(p["title"].lower()) for p in projects)
    body = f"""<header>
  <h1>{escape(site['name'])}</h1>
  <p class="tagline">{escape(site['tagline'])}</p>
</header>
<main>
  <p>{flat(site['about'])}</p>
  <section>
    <h2>{escape(st['name'])}</h2>
    <p>{len(projects)} projects in progress: {names}. <a href="studio/">See the studio</a>.</p>
  </section>
</main>"""
    return shell(site, site["name"], body, "", "")


def studio(site, projects):
    st = site["studio"]
    body = f"""<header>
  <h1><picture>
    <source srcset="../assets/sen-logo-paper.svg" media="(prefers-color-scheme: dark)">
    <img class="logo" src="../assets/sen-logo-ink.svg" alt="{escape(st['name'])}">
  </picture></h1>
  <p class="tagline">{flat(st['intro'])}</p>
</header>
<main>
  <section>
    <h2>Projects</h2>{cards(projects)}
  </section>
</main>
<script type="module" src="../assets/turntable.js"></script>"""
    return shell(site, f"{st['name']} · {site['name']}", body, "../", "studio/")


def music(site):
    m = site.get("music", {})
    items = []
    for p in m.get("projects", []):
        title = escape(p["title"])
        if p.get("url"):
            title = f'<a href="{escape(p["url"])}">{title}</a>'
        items.append(f"""
    <article>
      <h3>{title}</h3>
      <p>{flat(p.get("desc", ""))}</p>
    </article>""")
    body = f"""<header>
  <h1>Music</h1>
  {f'<p class="tagline">{flat(m["intro"])}</p>' if m.get("intro", "").strip() else ""}
</header>
<main>
  {f'<section><h2>Projects</h2>{"".join(items)}</section>' if items else "<p>Coming soon.</p>"}
</main>"""
    return shell(site, f"Music · {site['name']}", body, "../", "music/")


def main():
    local = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--local" else None
    here = Path(__file__).parent
    site = tomllib.loads((here / "site.toml").read_text())
    projects = [project(site["github"], p["repo"], local) for p in site["projects"]]
    (here / "index.html").write_text(home(site, projects))
    (here / "studio").mkdir(exist_ok=True)
    (here / "studio" / "index.html").write_text(studio(site, projects))
    (here / "music").mkdir(exist_ok=True)
    (here / "music" / "index.html").write_text(music(site))
    print(f"built index.html, studio/ and music/: {len(projects)} projects")


if __name__ == "__main__":
    main()
