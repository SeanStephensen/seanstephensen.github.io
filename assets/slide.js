// Sideways page switch: the pages sit in a row in nav order (home, studio, then the
// personal pages, listed by build.py in <meta name="page-order">). Moving right slides the
// next page in from the right; moving left slides it in from the left. Phones can swipe.
// Uses cross-document view transitions (Chrome, Edge, Safari 18.2+); other browsers just
// switch pages. Loaded in <head> so the reveal handler is in place before first paint.
(() => {
  const meta = document.querySelector('meta[name="page-order"]');
  const pages = meta ? meta.content.split(",").filter(Boolean) : [];
  const order = path => pages.findIndex(p => path.includes("/" + p)) + 1;
  const KEY = "slide-dir";
  const dirTo = url => {
    const a = order(location.pathname), b = order(new URL(url, location.href).pathname);
    return b > a ? "forwards" : b < a ? "backwards" : "";
  };
  const remember = url => { try { sessionStorage.setItem(KEY, dirTo(url)); } catch (e) {} };
  const recall = () => { try { return sessionStorage.getItem(KEY) || ""; } catch (e) { return ""; } };

  // Old page: tag the transition with its direction.
  addEventListener("pageswap", e => {
    if (!e.viewTransition) return;
    const to = e.activation && e.activation.entry && e.activation.entry.url;
    const dir = to ? dirTo(to) : recall();
    if (dir) e.viewTransition.types.add(dir);
  });
  // New page: same direction, then forget it so the back button doesn't reuse it.
  addEventListener("pagereveal", e => {
    if (!e.viewTransition) return;
    const nav = window.navigation, from = nav && nav.activation && nav.activation.from && nav.activation.from.url;
    let dir = recall();
    if (from) { const a = order(new URL(from).pathname), b = order(location.pathname); dir = b > a ? "forwards" : b < a ? "backwards" : ""; }
    if (dir) e.viewTransition.types.add(dir);
    try { sessionStorage.removeItem(KEY); } catch (err) {}
  });

  addEventListener("DOMContentLoaded", () => {
    const links = [...document.querySelectorAll("nav a")];
    links.forEach(a => a.addEventListener("click", () => remember(a.href)));
    const here = order(location.pathname);
    const go = i => { const a = links[i]; if (a) { remember(a.href); location.href = a.href; } };

    // Swipe: a clear sideways flick (60 px, mostly horizontal), not from the screen edge,
    // where the browser's own back gesture lives, and not on something that itself moves
    // sideways (data-noswipe).
    let x0 = null, y0 = 0, t0 = 0;
    addEventListener("touchstart", e => {
      const t = e.touches[0];
      x0 = e.touches.length === 1 && !e.target.closest("[data-noswipe]") && t.clientX > 24 && t.clientX < innerWidth - 24 ? t.clientX : null;
      y0 = t.clientY; t0 = Date.now();
    }, { passive: true });
    addEventListener("touchend", e => {
      if (x0 === null) return;
      const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      x0 = null;
      if (Date.now() - t0 > 600 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
      go(dx < 0 ? here + 1 : here - 1);
    }, { passive: true });

    // Keyboard: left and right arrows, when not typing in a field.
    addEventListener("keydown", e => {
      if (e.target.closest("[data-noswipe]") || e.altKey || e.ctrlKey || e.metaKey || /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === "ArrowRight") go(here + 1);
      if (e.key === "ArrowLeft") go(here - 1);
    });
  });
})();
