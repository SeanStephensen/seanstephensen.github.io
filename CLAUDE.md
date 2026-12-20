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

## Decisions
Full log: `docs/decisions.md` (search it before asking the owner anything; studio RULES.md section 13). Summary:
- 2026-12-18: Domain seanstephensen.ca, if still open when the owner buys it (confirmed unregistered via CIRA RDAP on 2026-12-18). Point it at GitHub Pages (CNAME), don't redirect. Studio page lives under it.
- 2026-12-18: Personal site; the product design studio (Sen) is one page on it.

- 2026-12-18: Owner bought seanstephensen.ca (primary, custom domain set in Pages settings; the Actions deploy does not need a CNAME file) and seanstephensen.com (301 to .ca at Porkbun). Public email sean@seanstephensen.ca forwards to the owner.
- 2026-12-18: All rights reserved (owner, by voice). Audit found no third-party fonts, libraries, icons, images or copied snippets; only GitHub Actions used at build time. Keep it that way: any font, library or image added later needs its license checked and its notice kept.

## Open questions for the owner
- None right now.
