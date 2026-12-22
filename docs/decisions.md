# Decisions

Every decision the owner makes about the site, newest last. Logged the same day on `main` (studio RULES.md section 13). Search here, and in studio `brand/BRAND.md` for colours, fonts and logo, before asking the owner anything. A replaced decision is struck through with a pointer to the new row, never deleted.

| Date | Decision | Options considered | Why / owner's words |
|---|---|---|---|
| 2026-12-18 | A personal site; the product design studio (Sen) is one page on it (`/studio/`) | A studio site with a personal page | Owner |
| 2026-12-18 | The site keeps itself current: `site.toml` is the only hand-edited file; `build.py` pulls each product's title, description and stage from its public repo; rebuilt daily and on push | Hand-written pages | Studio issue #7: almost no owner input |
| 2026-12-18 | Domain seanstephensen.ca, pointed at GitHub Pages (not a redirect); seanstephensen.com forwards to it; public email on the site forwards to the owner | stephensen.design, sen.stephensen.design and others | Owner bought .ca and .com |
| 2026-12-18 | All rights reserved; any font, library or image added later needs its licence checked and its notice kept | An open licence | Owner, by voice. Audit found no third-party assets |
| 2026-12-19 | Sen brand (logo, stamp) on the studio page only; the personal home is not studio-branded | Brand on every page | Owner approved the refresh (PR 2): "good, push" |
| 2026-12-19 | The studio page shows slowly turning concept models of each product | Static images | PR 2, approved with the refresh |
| 2026-12-19 | Each section has its own theme, and the current nav item takes that section's colour | One look for the whole site | Owner. Palettes first G2 and Halfway (PRs 3–4), ~~then Minimal and negative (PR 6)~~, replaced by the next row |
| 2026-12-20 | Themes from the one Sen palette (studio `brand/BRAND.md`): home = Muted / Muted dark, studio = Core / Dark, music = Dark always | Separate palettes per section | Owner (studio PR 36, site PR 7) |
| 2026-12-20 | Sliding page switch: pages stay separate, they slide in nav order, swipe on phones, arrow keys on a computer | One long scrolling page | Owner picked "sliding page switch" (PR 5) |
| 2026-12-20 | Tagline "Musician · Mechanical engineer · Project manager", in that order; a Music page that says "Coming soon." until music projects are added | Other orders; no music page | Owner (PR 5) |
| 2026-12-20 | Favicon is the hexagon stamp; logo uses the brush line with the half-size wedge | Rounded-square stamp | Follows the brand decisions (PRs 8, 9) |
| 2026-12-20 | Public text shows phases (Concept, Design, Prototype, Final build), never stage or gate names | Brief, SRR, CDR on the site | "If I was looking at a design firm's website, I would have no idea what that means" (PR 10) |
| 2026-12-20 | Sideways section scrolling: estimate the complexity and confirm with the owner before building | Build it straight away | Owner |
| 2026-12-21 | Two Claude projects share the site: Design Studio owns `/studio/` and everything shared (nav, themes, style, build, brand); a new Personal project owns the home page text, the Music page and any other personal page (games and so on). Shared changes go through the studio side via `shared` issues (`OWNERS.md`) | Move the whole site to one personal project; keep music and games in Design Studio | Owner said "Yes" to the split. Goal: keep music and games out of the design project without switching projects for design work |
| 2026-12-21 | Personal pages are data: one `[[pages]]` entry in `site.toml` adds a page, its nav item and its theme (muted or dark); extra files go in `personal/<slug>/`. The Personal project adds pages without touching shared code | New pages need a studio-side code change each time | Owner said "Yes" to the build change |
| 2026-12-22 | Products show by name with a plain descriptor: Vak (alarm clock), Lim (keyboard), with one line on each name. `name`, `kind`, `name_note` and optional `desc` per project in `site.toml`. Concept sketches updated: Vak is a solid block with a flush 4-inch screen, Lim has a pointing stick on each half | README titles ("Alarm clock", "Keyboard") | Owner picked the names on decision cards |
