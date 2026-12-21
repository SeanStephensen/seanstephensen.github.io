# Website

Personal site, published with GitHub Pages.

Edit `site.toml` only. `build.py` pulls each project's title, description and stage from its repo, so the site updates itself every day. To add a project, add a `[[projects]]` entry. To add a personal page, add a `[[pages]]` entry. Who edits what: `OWNERS.md`.

Preview locally: `python3 build.py --local ~/Documents/Projects && open index.html`

Copyright 2026 Sean Stephensen. All rights reserved. See `LICENSE`.
