#!/usr/bin/env python3
"""Build the site from site.toml and each project's repo.

Pages: home, studio/, studio/<page>/ for each product with a page (products/<page>.toml), then one
folder per [[pages]] entry in site.toml (music/, ...).

Usage:
  python3 build.py               # fetch READMEs and status from GitHub, write next to this file
  python3 build.py --local DIR   # read from local clones in DIR/<repo>/ instead
  python3 build.py --out _site   # write a complete, deployable site to _site/ (used by the Action)
"""
import json, argparse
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


HERE = Path(__file__).parent


def shell(site, title, body, root, page, theme=None, extra="", desc=""):
    gh = site["github"]
    links = [("GitHub", f"https://github.com/{gh}"), ("LinkedIn", site.get("linkedin", "")),
             ("Email", f"mailto:{site['email']}" if site.get("email") else "")]
    foot = " · ".join(f'<a href="{escape(u)}">{l}</a>' for l, u in links if u)
    if site.get("email"):
        foot += f' · {escape(site["email"])}'
    pages = [("", site["name"]), ("studio/", site["studio"]["title"])] + [
        (f'{p["slug"]}/', p["title"]) for p in site.get("pages", [])]
    here = "studio/" if page.startswith("studio/") else page   # product pages sit under the studio page
    nav = " ".join(f'<a href="{root}{p}"{' aria-current="page"' if p == here else ""}>{escape(n)}</a>'
                   for p, n in pages)
    order = ",".join(p for p, _ in pages[1:])
    theme = theme or ("studio" if here == "studio/" else next(
        (p["theme"] for p in site.get("pages", []) if f'{p["slug"]}/' == page), "muted"))
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<meta name="description" content="{escape(desc or site['tagline'])}">
<link rel="icon" href="{root}assets/sen-stamp-pine.svg" type="image/svg+xml">
<link rel="icon" href="{root}assets/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="{root}assets/apple-touch-icon.png">
<meta name="theme-color" content="#F3F0E8" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1E1F1D" media="(prefers-color-scheme: dark)">
<link rel="stylesheet" href="{root}style.css">
<meta name="page-order" content="{order}">
<script src="{root}assets/slide.js"></script>
</head>
<body class="{f'{THEMES[theme]} {extra}'.strip()}">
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


def progress(p):
    """Phase and progress bar, from the product repo's docs/status.toml."""
    if p["stage"] is None:
        return ""
    ph, all_ = phase(p["stage"], p["goal"]), phases(p["goal"])
    i = all_.index(ph)
    nxt = f' <span class="small">· next: {escape(all_[i + 1].lower())}</span>' if i + 1 < len(all_) else ""
    return (f'<p class="stage">{escape(ph)} phase{nxt}</p>'
            f'<div class="bar" role="img" aria-label="{p["pct"]}% complete">'
            f'<span style="width:{max(p["pct"], 2)}%"></span></div>')


def cards(projects):
    out = []
    for p in projects:
        name = escape(p.get("name", p["title"]))
        kind = f' <span class="kind">{escape(p["kind"])}</span>' if p.get("kind") else ""
        if p.get("page"):      # the scene above already shows it
            tag = tomllib.loads((HERE / "products" / f'{p["page"]}.toml').read_text())["tagline"]
            out.append(f"""
    <article>
      <h3><a href="{escape(p["page"])}/">{name}</a>{kind}</h3>
      <p>{escape(tag)}</p>
      {progress(p)}
    </article>""")
            continue
        note = f'\n        <p class="small">{escape(p["name_note"])}</p>' if p.get("name_note") else ""
        out.append(f"""
    <article class="project">
      <figure class="model" data-model="{escape(p['repo'])}" data-title="{escape(label(p))}">
        <canvas role="img"></canvas><figcaption></figcaption>
      </figure>
      <div>
        <h3><a href="{p['url']}">{name}</a>{kind}</h3>{note}
        <p>{escape(p['desc'])}</p>
        {progress(p)}
      </div>
    </article>""")
    return "".join(out)


def flat(text):
    return escape(" ".join(text.split()))


def names(items):
    """'a', 'a and b', 'a, b and c'"""
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


def home(site, projects):
    st = site["studio"]
    doors = [("studio/", st["title"], names([f'{p["name"]} ({p["kind"].lower()})' if p.get("name") and p.get("kind") else p["title"] for p in projects]))]
    for pg in site.get("pages", []):
        doors.append((f'{pg["slug"]}/', pg["title"], names([i["title"] for i in pg["items"]]) if pg.get("items") else "Coming soon"))
    links = "".join(f"""
    <li><a href="{escape(u)}">{escape(t)}</a><span>{escape(d)}</span></li>""" for u, t, d in doors)
    body = f"""<header class="hello">
  <h1>{escape(site['name'])}</h1>
  <p class="tagline">{escape(site['tagline'])}</p>
  <canvas class="string" id="string" aria-hidden="true"></canvas>
</header>
<main>
  <p>{flat(site['about'])}</p>
  <ul class="doors">{links}
  </ul>
</main>
<script src="assets/string.js"></script>"""
    return shell(site, site["name"], body, "", "", extra="home")


def scene_links(projects):
    """The studio picture with a link over each product. Boxes are % of the picture (left, top, width,
    height), one set per picture: assets/studio/scene.jpg and scene-tall.jpg (phones)."""
    out = []
    for p in projects:
        if not (p.get("page") and p.get("scene")):
            continue
        box = ";".join(f"--{k}{i}:{v}%" for k in ("wide", "tall") for i, v in enumerate(p["scene"][k]))
        out.append(f"""
    <a class="{p["scene"].get("label", "below")}" href="{escape(p["page"])}/" style="{box}"><span><b>{escape(p["name"])}</b> {escape(p["kind"].lower())}</span></a>""")
    return "".join(out)


def studio(site, projects):
    st = site["studio"]
    shown = names([label(p) for p in projects if p.get("scene")])
    body = f"""<header>
  <h1><picture>
    <source srcset="../assets/sen-logo-paper.svg" media="(prefers-color-scheme: dark)">
    <img class="logo" src="../assets/sen-logo-ink.svg" alt="{escape(st['name'])}">
  </picture> <span class="logo-rest">{escape(st['heading'][len(st['name']):].strip())}</span></h1>
  <p class="tagline">{flat(st['intro'])}</p>
</header>
<main>
  <div class="desk">
    <picture><source srcset="../assets/studio/scene-tall.webp" media="(max-width: 44rem)" width="1200" height="1040">
    <img src="../assets/studio/scene.webp" alt="{escape(shown)}, on one desk at their real relative size" width="1980" height="1116"></picture>{scene_links(projects)}
  </div>
  <section class="list">
    <h2>In progress</h2>{cards(projects)}
    <p class="small">{flat(st.get("process", ""))}</p>
  </section>
</main>"""
    if any(not p.get("page") for p in projects):
        body += '\n<script type="module" src="../assets/turntable.js"></script>'
    return shell(site, f"{st['title']} · {site['name']}", body, "../", "studio/", extra="wide")


def product(site, p):
    """A product page, studio/<page>/, from products/<page>.toml: a column of scenes, each a picture with
    a line or two. Kinds: picture, pair, phones, facts, steps (the picture changes as you scroll),
    frames (numbered pictures played by scrolling) and dial (a knob that turns and is pushed as you scroll).
    assets/product.js runs the last three; without it, or
    with reduced motion, every step simply shows one after the other."""
    pg = tomllib.loads((HERE / "products" / f'{p["page"]}.toml').read_text())
    art = f'../../assets/{p["page"]}'
    mark = (HERE / "assets" / f'{p["page"]}-name.svg').read_text().replace("<svg ", '<svg aria-hidden="true" ', 1)
    ph = phase(p["stage"], p["goal"]) if p["stage"] is not None else "Concept"

    def img(name, size, alt="", lazy=True, ext="webp"):
        return (f'<img src="{art}/{escape(name)}.{ext}" alt="{escape(alt)}" width="{size[0]}" height="{size[1]}"'
                f'{" loading=" + chr(34) + "lazy" + chr(34) if lazy else ""}>')

    parts = []
    for sc in pg["scenes"]:
        kind, size, op = sc["kind"], sc.get("size"), sc.get("opening")
        style = f' style="--bg:{sc["colour"]}"' if sc.get("colour") else ""
        head = (f'<div class="title"><h1 aria-label="{escape(p["name"])}">{mark}</h1><p>{escape(pg["tagline"])}</p>'
                f'<p class="phase">{escape(ph)} phase. Not built yet.</p></div>' if op else
                f'<h2>{escape(sc["heading"])}</h2>')
        text = f'<p>{escape(sc["text"])}</p>' if sc.get("text") else ""
        cls = f'scene {kind}{" opening" if op else ""}{" cover" if sc.get("fit") == "cover" else ""}{" zoom" if sc.get("zoom") else ""}{" on-light" if sc.get("ink") == "dark" else ""}'
        if kind == "steps":
            inner = "".join(f'\n      <figure{"" if c else " class=still"}>{img(n, size, sc["alt"] if i == 0 else "", not op)}'
                            f'{f"<figcaption>{escape(c)}</figcaption>" if c else ""}</figure>'
                            for i, (n, c) in enumerate(sc["steps"]))
            html = f'<div class="pin">{head}<div class="film" style="--r:{size[0]}/{size[1]}">{inner}\n    </div></div>'
            style = style[:-1] + f';--n:{sc.get("length", len(sc["steps"]))}"'
            if sc.get("lights"):      # the last picture's lights come on one by one (assets/product.js)
                html = html.replace('<div class="film"', f'<div class="film" data-lights="{escape(json.dumps(sc["lights"]))}"', 1)
        elif kind == "frames":
            caps = "".join(f"<li>{escape(c)}</li>" for c in sc["steps"])
            last = f'{sc["frames"]}{sc["count"] - 1}'
            html = (f'<div class="pin">{head}<div class="film" style="--r:{size[0]}/{size[1]}">{img(last, size, sc["alt"])}'
                    f'<canvas width="{size[0]}" height="{size[1]}" data-src="{art}/{escape(sc["frames"])}" data-count="{sc["count"]}" aria-hidden="true"></canvas></div>'
                    f'<ul class="lines">{caps}</ul></div>')
            style = style[:-1] + f';--n:{len(sc["steps"]) + 1}"'
        elif kind == "dial":
            caps = "".join(f"<li>{escape(c)}</li>" for c in sc["steps"])
            html = (f'<div class="pin">{head}<div class="film" style="--r:{size[0]}/{size[1]}">{img(sc["picture"], size, sc["alt"])}'
                    f'<canvas width="{size[0]}" height="{size[1]}" data-src="{art}/{escape(sc["frames"])}" data-count="{sc["count"]}" '
                    f'data-box="{escape(json.dumps(sc["box"]))}" aria-hidden="true"></canvas></div><ul class="lines">{caps}</ul></div>')
            style = style[:-1] + f';--n:{sc.get("length", 3)}"'
        elif kind == "picture":
            pic = img(sc["picture"], size, sc["alt"], not op)
            if sc.get("tall"):
                t = sc["tall"]
                pic = (f'<picture><source srcset="{art}/{escape(sc["picture"])}-tall.webp" media="(max-width: 44rem)" '
                       f'width="{t[0]}" height="{t[1]}">{pic}</picture>')
            html = f'<div class="words">{head}{text}</div>{pic}'
        elif kind in ("pair", "phones"):
            ext = "jpg" if kind == "phones" else "webp"
            figs = "".join(f'<figure>{img(n, size, c, ext=ext)}<figcaption>{escape(c)}</figcaption></figure>' for n, c in sc["pictures"])
            row = ' data-noswipe tabindex="0" role="group" aria-label="App screens"' if kind == "phones" else ""
            html = f'<div class="words">{head}{text}</div><div class="row"{row}>{figs}</div>'
        elif kind == "facts":
            html = f'<div class="words">{head}</div><dl>' + "".join(
                f"<div><dt>{escape(a)}</dt><dd>{escape(b)}</dd></div>" for a, b in sc["facts"]) + "</dl>"
        else:
            sys.exit(f'products/{p["page"]}.toml: unknown scene kind {kind!r}')
        parts.append(f'\n  <section class="{cls}"{style}>{html}</section>')
    legal = f'<p class="small">{escape(pg["legal"])}</p>' if pg.get("legal") else ""
    others = "".join(f'<a href="../{escape(o["page"])}/">{escape(label(o))}</a>' for o in site["_projects"]
                     if o.get("page") and o is not p and o["page"] != p["page"])
    body = f"""<main>{"".join(parts)}
  <section class="end">
    <h2>Where it stands</h2>
    {progress(p)}
    <p>{escape(pg["note"])} The work is public on <a href="{p["url"]}">GitHub</a>.</p>
    {f'<p class="next">Next: {others}</p>' if others else ""}
    {legal}
  </section>
</main>
<script src="../../assets/product.js"></script>"""
    return shell(site, f'{label(p)} · {site["studio"]["heading"]}', body, "../../", f'studio/{p["page"]}/',
                 theme=pg.get("theme", "studio"), extra="wide product", desc=pg["tagline"])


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

    site["_projects"] = projects

    def write(rel, html):
        f = out / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(html)

    write("index.html", home(site, projects))
    write("studio/index.html", studio(site, projects))
    for p in projects:
        if p.get("page"):
            write(f'studio/{p["page"]}/index.html', product(site, p))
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
    built = ", ".join(["studio/"] + [f'studio/{p["page"]}/' for p in projects if p.get("page")]
                      + [p["slug"] + "/" for p in site.get("pages", [])])
    print(f"built index.html, {built}: {len(projects)} projects")


if __name__ == "__main__":
    main()
