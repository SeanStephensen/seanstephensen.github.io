# Who owns what

Two Claude projects work on this site. Each one sticks to its own part, so neither has to know the other's work. The owner (Sean) decides between them.

| Area | Owner | Files |
|---|---|---|
| The studio page `/studio/` and its project list | **Design Studio** project | `site.toml`: `[studio]` and `[[projects]]` |
| Everything shared: nav, page order, themes and colours, `style.css`, the build, logo, favicon, page switch, footer | **Design Studio** project | `build.py`, `style.css`, `assets/`, `.github/`, `site.toml`: `[mailing]` (the sign-up page), `name`, `github`, `linkedin`, `email`, `copyright` |
| Home page text, the Music page, and any new personal page (games, writing, anything not design) | **Personal** project | `site.toml`: `tagline`, `about` and every `[[pages]]` entry (Music and any new page); everything under `personal/` |
| This file, `CLAUDE.md`, `README.md`, `LICENSE`, `docs/decisions.md` | Shared: either project may edit, append-only for the decision log | |

## Rules for both projects

- **Stay in your lane.** Edit only your own area. If your work needs a change in the other area (a new nav item, a new theme, a change to the build), open an issue on this repo labelled `shared`, say what you need and why, and stop there. Don't work around it.
- **A new personal page** needs no shared change: add a `[[pages]]` entry to `site.toml` (the fields are explained there). That adds the page, its nav item (after the existing pages) and its theme. Images, audio or a small game for the page go in `personal/<slug>/` and are published at `/<slug>/` as they are. Moving a page earlier in the nav, a page layout the fields can't express, or a new theme is a shared change: open a `shared` issue.
- **Every page is a mailing list topic** (owner, 2026-12-22). A new page of the site, personal or studio, gets its own topic on the mailing list at the same time. Make a tag and a matching preference topic in Kit, add the tag to the sign-up form there, and put its number in the page's `topic_tag` in `site.toml`; without it the page still publishes but its topic is left off the form. Every email goes to people with its topic's tag or the All topics tag, so people on All topics get new topics without doing anything. The list must stay free; details in `docs/decisions.md`.
- **Themes and colours** come from the one Sen palette in the studio brand guide. A personal page picks `muted` (light or dark with the visitor's system) or `dark` (always dark); Core is the studio's. A new colour is a studio decision.
- **Branches and PRs.** Pull `main` first, work on a branch, open a PR, and merge only after the owner approves in chat. Never push to `main`. Keep PRs small: `site.toml` is touched by both projects, so short-lived branches avoid conflicts.
- **Log every decision** the owner makes about the site in `docs/decisions.md`, same day, one row each, newest last. Search it before asking the owner anything.
- **Public repo.** No personal info beyond what the site itself shows (no address, phone, employer, family, health or money details).
- **All rights reserved.** Any font, library, image, audio or embed added later needs its licence checked with the owner first, and its notice kept.
- **Plain and human.** System fonts, no AI-cliché wording, no emoji headings, no file names or text containing "claude".

## Setting up the Personal project

1. In Claude, create a new project, e.g. "Personal".
2. Attach the GitHub repo `SeanStephensen/seanstephensen.github.io`.
3. Paste this into the project's instructions:

```
Personal projects: music, games and anything that isn't product design.
This project also owns the personal parts of my website (repo
SeanStephensen/seanstephensen.github.io): the home page text, the Music page
and any new personal page. Before any website work, read OWNERS.md and
CLAUDE.md in that repo and follow them. The Design Studio project owns the
studio page and everything shared (nav, themes, style, build); if you need a
change there, open an issue labelled `shared` and tell me.
Approvals happen in chat: open a PR, show me, merge only after I say yes.
Keep anything I see plain and human: default fonts, no AI look.
```
