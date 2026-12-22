#!/usr/bin/env python3
"""Build the site from site.toml and each project's repo.

Pages: home, studio/, then one folder per [[pages]] entry in site.toml (music/, ...),
and subscribe/ (the mailing list) once site.toml has the list's form number.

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
    if mailing_on(site):
        foot += f' · <a href="{root}subscribe/">Mailing list</a>'
    pages = [("", site["name"]), ("studio/", site["studio"]["name"])] + [
        (f'{p["slug"]}/', p["title"]) for p in site.get("pages", [])]
    nav = " ".join(f'<a href="{root}{p}"{' aria-current="page"' if p == page else ""}>{escape(n)}</a>'
                   for p, n in pages)
    order = ",".join(p for p, _ in pages[1:])
    theme = "studio" if page == "studio/" else next(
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
RESERVED = {"studio", "assets", "personal", "docs", "subscribe"}


def label(p):
    """'Lim, the keyboard' when a product has a name and a kind, else its README title."""
    if p.get("name") and p.get("kind"):
        return f'{p["name"]}, the {p["kind"].lower()}'
    return p.get("name", p["title"])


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
        out.append(f"""
    <article class="project">
      <figure class="model" data-model="{escape(p['repo'])}" data-title="{escape(label(p))}">
        <canvas role="img"></canvas><figcaption></figcaption>
      </figure>
      <div>
        <h3><a href="{p['url']}">{escape(p.get('name', p['title']))}</a>{kind}</h3>{note}
        <p>{escape(p['desc'])}</p>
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


def topics(site):
    """Every page of the site is a mailing list topic: home, studio, then each [[pages]] entry."""
    ml = site.get("mailing", {})
    own = [{"topic": pg.get("topic", pg["title"]), "topic_desc": pg.get("topic_desc", ""),
            "topic_tag": pg.get("topic_tag", "")} for pg in site.get("pages", [])]
    return [ml.get("studio", {}), *own, ml.get("home", {})]


def mailing_on(site):
    """The list is live once it has a form number and at least one topic has its tag number."""
    return bool(site.get("mailing", {}).get("form")) and any(t.get("topic_tag") for t in topics(site))


def subscribe(site):
    ml = site["mailing"]
    boxes = []
    for t in topics(site):
        if not t.get("topic_tag"):
            print(f'warning: topic {t.get("topic", "?")!r} has no topic_tag in site.toml, left off the sign-up form')
            continue
        desc = f'<span class="small">{flat(t["topic_desc"])}</span>' if t.get("topic_desc") else ""
        boxes.append(f"""
      <label class="topic"><input type="checkbox" name="tags[]" value="{escape(str(t["topic_tag"]))}">
        <span>{escape(t["topic"])}{desc}</span></label>""")
    if ml.get("all_tag"):
        boxes.append(f"""
      <label class="topic all"><input type="checkbox" name="tags[]" value="{escape(str(ml["all_tag"]))}">
        <span>All topics<span class="small">Everything above, plus any topic added later.</span></span></label>""")
    name, mail = escape(site["name"]), escape(site["email"])
    body = f"""<header>
  <h1>Mailing list</h1>
  <p class="tagline">{flat(ml["intro"])}</p>
</header>
<main>
  <form class="signup" action="https://app.kit.com/forms/{escape(str(ml["form"]))}/subscriptions" method="post">
    <fieldset>
      <legend>What do you want to hear about?</legend>{"".join(boxes)}
    </fieldset>
    <label for="email">Email address</label>
    <input id="email" type="email" name="email_address" autocomplete="email" required>
    <button type="submit">Sign up</button>
    <p class="small">By signing up you agree to get emails from {name} on the topics you ticked.
    You'll get one email first to confirm. Every email has a button to change your topics and a link to
    unsubscribe. Questions: <a href="mailto:{mail}">{mail}</a>.</p>
    <p class="small">The list runs on <a href="https://kit.com/">Kit</a>, which stores your email address and
    counts opens and clicks. It is only used for this list.</p>
  </form>
</main>
<script src="../assets/signup.js"></script>"""
    return shell(site, f"Mailing list · {site['name']}", body, "../", "subscribe/")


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
    for pg in site.get("pages", []):
        # Extra files for a page (images, a game) live in personal/<slug>/ and are copied as-is.
        extra = here / "personal" / pg["slug"]
        if extra.is_dir():
            shutil.copytree(extra, out / pg["slug"], dirs_exist_ok=True,
                            ignore=shutil.ignore_patterns("index.html"))
        write(f"{pg['slug']}/index.html", page(site, pg))
    if mailing_on(site):
        write("subscribe/index.html", subscribe(site))
    if out != here:
        shutil.copy(here / "style.css", out)
        shutil.copytree(here / "assets", out / "assets", dirs_exist_ok=True)
    names = ", ".join(["studio/"] + [p["slug"] + "/" for p in site.get("pages", [])])
    print(f"built index.html, {names}: {len(projects)} projects")


if __name__ == "__main__":
    main()
