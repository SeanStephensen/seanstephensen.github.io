# Website: project memory

Follow `~/Documents/Projects/studio/RULES.md` before working here.
This repo is public: no personal info beyond what the site itself shows.

## Goal
A plain personal site that keeps itself current with almost no owner input. Studio issue #7.

## How it works
- `site.toml` is the only hand-edited file (name, tagline, about, links, project list).
- `build.py` pulls each project's title, description and stage from its public repo (README first paragraph, `docs/status.toml`).
- `.github/workflows/pages.yml` rebuilds daily and on push, and deploys to GitHub Pages.
- When a new product repo is created, add a `[[projects]]` entry.

## Open questions for the owner
- Name as shown, extra links, custom domain, license.
