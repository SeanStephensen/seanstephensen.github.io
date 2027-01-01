# Website: project memory

Two Claude projects share this repo: read `OWNERS.md` first and edit only your own area.
Design Studio project: also follow `~/Documents/Projects/studio/RULES.md`. Personal project: `OWNERS.md` holds the rules you need.
This repo is public: no personal info beyond what the site itself shows.

## Goal
A plain personal site that keeps itself current with almost no owner input. Studio issue #7.

## How it works
- `site.toml` is the only hand-edited file (name, tagline, about, links, project list).
- `build.py` pulls each project's title, description and stage from its public repo (README first paragraph, `docs/status.toml`).
- Product pages (`/studio/vak/`, `/studio/lim/`) are `products/<page>.toml`: a list of scenes, each a picture and a line or two. Pictures are in `assets/<page>/` and are swapped by replacing the file; the phase and progress come from the product repo. `assets/product.js` runs the scroll scenes, with a plain version for reduced motion or no JavaScript. The studio picture is `assets/studio/scene.webp` (and `scene-tall.webp` for phones); a product's link box is `scene` in `site.toml`.
- Pictures are rendered in Blender. Scripts, and how to run them: the Design Studio project's files, `website/product-pictures/`.
- `.github/workflows/pages.yml` rebuilds daily and on push, and deploys to GitHub Pages.
- Search engines and link previews: `head_extras()` in `build.py` writes them. Titles and descriptions come from `search_title` and `search_desc` in `products/<page>.toml`; never call a product for sale or built before it is. `assets/<page>/share.jpg` is the link preview picture (1200 x 630, cropped from the page's opening picture): redo it when that picture changes. The published site also gets `robots.txt`, `sitemap.xml` and an IndexNow key, and each push tells Bing what changed.
- When a new product repo is created, add a `[[projects]]` entry.
- Copy rule (owner, 2026-12-30): product design is a hobby on the home page, no mention of running a studio; elsewhere talk about the product, never "I designed" or "my own hardware", and add no disclaimers.
- Personal pages (Music, Games...) are `[[pages]]` entries in `site.toml`, built by the same `page()` template; extra files in `personal/<slug>/`. `assets/slide.js` reads the nav order from `<meta name="page-order">`.

## Decisions
Full log: `docs/decisions.md` (search it before asking the owner anything; studio RULES.md section 13). Summary:
- 2026-12-18: Domain seanstephensen.ca, if still open when the owner buys it (confirmed unregistered via CIRA RDAP on 2026-12-18). Point it at GitHub Pages (CNAME), don't redirect. Studio page lives under it.
- 2026-12-18: Personal site; the product design studio (Sen) is one page on it.

- 2026-12-18: Owner bought seanstephensen.ca (primary, custom domain set in Pages settings; the Actions deploy does not need a CNAME file) and seanstephensen.com (301 to .ca at Porkbun). Public email sean@seanstephensen.ca forwards to the owner.
- 2026-12-21: Split ownership. Design Studio project owns /studio and everything shared (nav, themes, style, build, brand); a separate Personal project owns the home page text, Music and other personal pages. Shared changes go through the studio side via `shared` issues (`OWNERS.md`).
- 2026-12-18: All rights reserved (owner, by voice). Audit found no third-party fonts, libraries, icons, images or copied snippets; only GitHub Actions used at build time. Keep it that way: any font, library or image added later needs its license checked and its notice kept.
- 2026-12-22: Mailing list: every page of the site is a topic, and it must stay free (Kit's free plan, up to 10,000 subscribers).

## Open questions for the owner
- None right now.
