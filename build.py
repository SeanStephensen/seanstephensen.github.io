#!/usr/bin/env python3
"""Build the site from site.toml and each project's repo.

Pages: home, studio/, studio/<notes>/ for each project with notes (notes/<notes>.toml), then one
folder per [[pages]] entry in site.toml (music/, ...).

Usage:
  python3 build.py               # fetch READMEs and status from GitHub, write next to this file
  python3 build.py --local DIR   # read from local clones in DIR/<repo>/ instead
  python3 build.py --out _site   # write a complete, deployable site to _site/ (used by the Action)
"""
import argparse
import re
import shutil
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
    pages = [("", site["name"]), ("studio/", site["studio"]["title"])] + [
        (f'{p["slug"]}/', p["title"]) for p in site.get("pages", [])]
    here = "studio/" if page.startswith("studio/") else page   # notes pages sit under the studio page
    nav = " ".join(f'<a href="{root}{p}"{' aria-current="page"' if p == here else ""}>{escape(n)}</a>'
                   for p, n in pages)
    order = ",".join(p for p, _ in pages[1:])
    theme = "studio" if here == "studio/" else next(
        (p["theme"] for p in site.get("pages", []) if f'{p["slug"]}/' == page), "muted")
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
<meta name="page-order" content="{order}">
<script src="{root}assets/slide.js"></script>
</head>
<body class="{THEMES[theme]}">
<nav>{nav}</nav>
{body}
<footer>
  <p>{foot}</p>
  <p class="small">{escape(site.get("copyright", ""))} Updated {date.today():%B %-d, %Y}.</p>
</footer>
</body>
</html>
"""


# Themes from the one Sen palette (studio brand/BRAND.md). Personal pages pick muted
# (light/dark with the system) or dark (always dark); studio is the studio page's own.
THEMES = {"muted": "personal", "dark": "dark", "studio": "studio"}
RESERVED = {"studio", "assets", "personal", "docs"}


def label(p):
    """'Lim, the keyboard' when a product has a name and a kind, else its README title."""
    if p.get("name") and p.get("kind"):
        return f'{p["name"]}, the {p["kind"].lower()}'
    return p.get("name", p["title"])


def figure(p):
    """The picture beside a project: its main picture (light and dark versions) if it has one,
    else the turning concept sketch (assets/turntable.js)."""
    if p.get("picture"):
        src, cap = f'../assets/{p["picture"]}', escape(p.get("picture_caption", ""))
        return f"""<figure class="shot">
        <picture><source srcset="{src}-evening.jpg" media="(prefers-color-scheme: dark)">
        <img src="{src}-day.jpg" alt="{cap} of {escape(label(p))}" width="540" height="1169" loading="lazy"></picture>
        <figcaption>{cap}</figcaption>
      </figure>"""
    return f"""<figure class="model" data-model="{escape(p['repo'])}" data-title="{escape(label(p))}">
        <canvas role="img"></canvas><figcaption></figcaption>
      </figure>"""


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
        kind = f' <span class="kind">{escape(p["kind"])}</span>' if p.get("kind") else ""
        note = f'\n        <p class="small">{escape(p["name_note"])}</p>' if p.get("name_note") else ""
        more = f'\n        <p><a href="{escape(p["notes"])}/">Concept notes, form and function</a></p>' if p.get("notes") else ""
        out.append(f"""
    <article class="project">
      {figure(p)}
      <div>
        <h3><a href="{p['url']}">{escape(p.get('name', p['title']))}</a>{kind}</h3>{note}
        <p>{escape(p['desc'])}</p>{more}
        {prog}
      </div>
    </article>""")
    return "".join(out)


def flat(text):
    return escape(" ".join(text.split()))


def home(site, projects):
    st = site["studio"]
    names = ", ".join(escape(f'{p["name"]} ({p["kind"].lower()})' if p.get("name") and p.get("kind") else p["title"].lower())
                      for p in projects)
    body = f"""<header>
  <h1>{escape(site['name'])}</h1>
  <p class="tagline">{escape(site['tagline'])}</p>
</header>
<main>
  <p>{flat(site['about'])}</p>
  <section>
    <h2>{escape(st['title'])}</h2>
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
  </picture> <span class="logo-rest">{escape(st['heading'][len(st['name']):].strip())}</span></h1>
  <p class="tagline">{flat(st['intro'])}</p>
</header>
<main>
  <section>
    <h2>Projects</h2>{cards(projects)}
  </section>
</main>
<script type="module" src="../assets/turntable.js"></script>"""
    return shell(site, f"{st['title']} · {site['name']}", body, "../", "studio/")


def notes(site, p, here):
    """A project's concept notes page, studio/<notes>/, from notes/<notes>.toml: short sections, each
    with an optional drawing from assets/<notes>/ (made by tools/figures.mjs), inlined so it takes
    the page's theme colours."""
    nt = tomllib.loads((here / "notes" / f'{p["notes"]}.toml').read_text())
    parts = []
    for sec in nt.get("sections", []):
        text = "".join(f"\n    <p>{flat(t)}</p>" for t in re.split(r"\n\s*\n", sec.get("text", "")) if t.strip())
        fig = ""
        if sec.get("figure"):
            art = (here / "assets" / p["notes"] / f'{sec["figure"]}.svg').read_text()
            cap = escape(sec.get("caption", ""))
            art = art.replace('role="img">', f'role="img" aria-label="{cap}">', 1)
            fig = f'\n    <figure class="drawing">{art}<figcaption>{cap}</figcaption></figure>'
        if sec.get("gallery"):
            shots = "".join(f'\n      <figure><img src="../../assets/{p["notes"]}/{escape(f)}.jpg" alt="{escape(c)}" '
                            f'width="540" height="1169" loading="lazy"><figcaption>{escape(c)}</figcaption></figure>'
                            for f, c in sec["gallery"])
            fig += f'\n    <div class="gallery">{shots}\n    </div>'
        parts.append(f"""
  <section>
    <h2>{escape(sec["heading"])}</h2>{text}{fig}
  </section>""")
    body = f"""<header>
  <p class="small"><a href="../">{escape(site["studio"]["heading"])}</a> · {escape(phase(p["stage"], p["goal"]) if p["stage"] is not None else "Concept")} phase</p>
  <h1>{escape(nt["title"])}</h1>
  <p class="tagline">{flat(nt.get("intro", ""))}</p>
</header>
<main>{"".join(parts)}
  <p class="small">A concept that may change. Follow the work on <a href="{p["url"]}">GitHub</a>.</p>
</main>"""
    return shell(site, f'{nt["title"]} · {site["name"]}', body, "../../", f'studio/{p["notes"]}/')


def page(site, pg):
    """A personal page from a [[pages]] entry: title, optional intro and text, then items."""
    items = []
    for p in pg.get("items", []):
        title = escape(p["title"])
        if p.get("url"):
            title = f'<a href="{escape(p["url"])}">{title}</a>'
        items.append(f"""
    <article>
      <h3>{title}</h3>
      <p>{flat(p.get("desc", ""))}</p>
    </article>""")
    text = "".join(f"\n  <p>{flat(t)}</p>" for t in re.split(r"\n\s*\n", pg.get("text", "")) if t.strip())
    heading = escape(pg.get("heading", "Projects"))
    section = f'<section><h2>{heading}</h2>{"".join(items)}</section>' if items else ""
    if not text and not section:
        section = "<p>Coming soon.</p>"
    body = f"""<header>
  <h1>{escape(pg["title"])}</h1>
  {f'<p class="tagline">{flat(pg["intro"])}</p>' if pg.get("intro", "").strip() else ""}
</header>
<main>{text}
  {section}
</main>"""
    return shell(site, f"{pg['title']} · {site['name']}", body, "../", f"{pg['slug']}/")


def check_pages(site):
    seen = set()
    for pg in site.get("pages", []):
        slug, theme = pg.get("slug", ""), pg.setdefault("theme", "muted")
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug) or slug in RESERVED or slug in seen:
            sys.exit(f"site.toml: [[pages]] slug {slug!r} must be unique, lower-case letters, digits "
                     f"and dashes, and not one of {sorted(RESERVED)}")
        if theme not in ("muted", "dark"):
            sys.exit(f"site.toml: page {slug!r} theme must be \"muted\" or \"dark\", not {theme!r}")
        if not pg.get("title"):
            sys.exit(f"site.toml: page {slug!r} needs a title")
        seen.add(slug)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--local", metavar="DIR", help="read project repos from local clones in DIR")
    ap.add_argument("--out", metavar="DIR", help="write a complete site to DIR (default: next to build.py)")
    args = ap.parse_args()
    here = Path(__file__).parent
    out = Path(args.out) if args.out else here
    site = tomllib.loads((here / "site.toml").read_text())
    check_pages(site)
    projects = [{**project(site["github"], p["repo"], args.local), **{k: v for k, v in p.items() if k != "repo"}}
                for p in site["projects"]]

    def write(rel, html):
        f = out / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(html)

    write("index.html", home(site, projects))
    write("studio/index.html", studio(site, projects))
    for p in projects:
        if p.get("notes"):
            write(f'studio/{p["notes"]}/index.html', notes(site, p, here))
    for pg in site.get("pages", []):
        # Extra files for a page (images, a game) live in personal/<slug>/ and are copied as-is.
        extra = here / "personal" / pg["slug"]
        if extra.is_dir():
            shutil.copytree(extra, out / pg["slug"], dirs_exist_ok=True,
                            ignore=shutil.ignore_patterns("index.html"))
        write(f"{pg['slug']}/index.html", page(site, pg))
    if out != here:
        shutil.copy(here / "style.css", out)
        shutil.copytree(here / "assets", out / "assets", dirs_exist_ok=True)
    names = ", ".join(["studio/"] + [f'studio/{p["notes"]}/' for p in projects if p.get("notes")]
                      + [p["slug"] + "/" for p in site.get("pages", [])])
    print(f"built index.html, {names}: {len(projects)} projects")


if __name__ == "__main__":
    main()
