# Who owns what

Two Claude projects work on this site. Each one sticks to its own part, so neither has to know the other's work. The owner (Sean) decides between them.

| Area | Owner | Files |
|---|---|---|
| The studio page `/studio/` and its project list | **Design Studio** project | `site.toml`: `[studio]` and `[[projects]]` |
| Everything shared: nav, page order, themes and colours, `style.css`, the build, logo, favicon, page switch, footer | **Design Studio** project | `build.py`, `style.css`, `assets/`, `.github/`, `site.toml`: `name`, `github`, `linkedin`, `email`, `copyright` |
| Home page text, the Music page, and any new personal page (games, writing, anything not design) | **Personal** project | `site.toml`: `tagline`, `about`, `[music]`, `[[music.projects]]` and any new personal section; files under `personal/` if a page needs them |
| This file, `CLAUDE.md`, `README.md`, `LICENSE`, `docs/decisions.md` | Shared: either project may edit, append-only for the decision log | |

## Rules for both projects

- **Stay in your lane.** Edit only your own area. If your work needs a change in the other area (a new nav item, a new theme, a change to the build), open an issue on this repo labelled `shared`, say what you need and why, and stop there. Don't work around it.
- **A new personal page** needs a nav entry and a theme, which are shared. The Personal project opens a `shared` issue with the page name, where it sits in the nav and any colour wish; the Design Studio project adds it. After that, the page's content belongs to the Personal project.
- **Themes and colours** come from the one Sen palette in the studio brand guide. A personal page picks one of the existing themes (Core, Dark, Muted, Muted dark); a new colour is a studio decision.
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
