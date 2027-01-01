// Product pages: scenes that change as you scroll. A tall section holds a block that stays put
// (position: sticky); how far you are through the section picks the picture and the line under it.
// Visitors who ask for less motion, or have no JavaScript, get plain pictures in a column.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("scrub");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const scenes = [];

  // Separate lights: the outer ones come on one after another round the circle while the middle one
  // slowly fades in. Each is cut from the lit picture and drawn over the dark one.
  const lights = (el, film, figs, lines) => {
    const at = JSON.parse(film.dataset.lights), lit = figs[1].querySelector("img"), cv = document.createElement("canvas");
    const S = cv.width = cv.height = +lit.getAttribute("width"), ctx = cv.getContext("2d"), cut = [];
    figs[1].style.opacity = 0; film.append(cv);
    let p = 0;
    const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
    const paint = () => {
      if (!lit.complete || !lit.naturalWidth) return;
      if (!cut.length) at.forEach(([x, y]) => {
        const c = document.createElement("canvas"), k = c.getContext("2d"), r = Math.ceil(S * .03), X = x * S / 100 - r, Y = y * S / 100 - r;
        c.width = c.height = 2 * r;
        k.drawImage(lit, -X, -Y, S, S);
        const g = k.createRadialGradient(r, r, r * .84, r, r, r); g.addColorStop(0, "#000"); g.addColorStop(1, "#0000");
        k.globalCompositeOperation = "destination-in"; k.fillStyle = g; k.fillRect(0, 0, 2 * r, 2 * r);
        cut.push([c, X, Y]);
      });
      ctx.clearRect(0, 0, S, S);
      const mid = at.length - 1;
      cut.forEach(([c, X, Y], i) => { ctx.globalAlpha = i === mid ? ease((p - .18) / .62) : ease((p - .18 - i * .09) / .13); ctx.drawImage(c, X, Y); });
    };
    lit.addEventListener("load", paint);
    return { el, lines, draw(v) { p = v; paint(); return v < .16 ? 0 : 1; } };
  };

  // Lines of text for a picture scene move out of the pictures, so they can fade on their own.
  document.querySelectorAll(".scene.steps").forEach(el => {
    const figs = [...el.querySelectorAll(".film figure:not(.still)")], list = document.createElement("ul");
    list.className = "lines";
    figs.forEach(f => {
      const c = f.querySelector("figcaption"), li = document.createElement("li");
      if (c) { li.textContent = c.textContent; c.remove(); }
      list.append(li);
      f.querySelector("img").loading = "eager";
    });
    el.querySelector(".pin").append(list);
    const film = el.querySelector(".film");
    if (film.dataset.lights) { scenes.push(lights(el, film, figs, [...list.children])); return; }
    const title = el.querySelector(".title"), last = figs.length - 1, cover = el.classList.contains("cover");
    scenes.push({ el, lines: [...list.children], draw(p) {
      const x = clamp((p - .04) / .88, 0, 1) * last;
      const shown = i => title ? clamp(x - i + 1, 0, 1) : clamp((x - i + .75) / .5, 0, 1);
      // Full-screen pictures cover the one before; see-through ones have to swap with it.
      figs.forEach((f, i) => { f.style.opacity = Math.min(i ? shown(i) : 1, cover || i === last ? 1 : 1 - shown(i + 1)); });
      if (title) title.style.opacity = clamp(1.35 - x * 1.6, 0, 1);
      return Math.round(x);
    } });
  });

  // A film: numbered pictures drawn on a canvas. They load when the scene comes near.
  document.querySelectorAll(".scene.frames").forEach(el => {
    const cv = el.querySelector("canvas"), ctx = cv.getContext("2d"), film = cv.parentNode;
    const n = +cv.dataset.count, [second, third] = JSON.parse(cv.dataset.cues || "[0.3, 0.7]"), pics = [], lines = [...el.querySelectorAll(".lines li")];
    let want = 0, drawn = -1;
    const show = () => {
      let i = want;
      while (i > 0 && !(pics[i] && pics[i].complete && pics[i].naturalWidth)) i--;
      if (i === drawn || !pics[i] || !pics[i].naturalWidth) return;
      ctx.drawImage(pics[i], 0, 0, cv.width, cv.height); drawn = i; film.classList.add("ready");
    };
    new IntersectionObserver((e, io) => {
      if (!e.some(x => x.isIntersecting)) return;
      io.disconnect();
      for (let i = 0; i < n; i++) { pics[i] = new Image(); pics[i].onload = show; pics[i].src = `${cv.dataset.src}${i}.webp`; }
    }, { rootMargin: "150% 0px" }).observe(el);
    scenes.push({ el, lines, draw(p) {
      want = Math.round(clamp((p - .16) / .56, 0, 1) * (n - 1)); show();
      return p < second ? 0 : p < third ? 1 : 2;
    } });
  });

  // A knob that turns as you scroll, forwards and back, then gets pushed. The pictures hold only the part
  // that moves, laid over the still: 30 for one side of the hexagon (5 clicks), then 3 of the push.
  document.querySelectorAll(".scene.dial").forEach(el => {
    const cv = el.querySelector("canvas"), ctx = cv.getContext("2d"), W = cv.width, H = cv.height;
    const n = +cv.dataset.count, turn = n - 3, clicks = 20, box = JSON.parse(cv.dataset.box), pics = [];
    let want = 0, drawn = -1;
    const show = () => {
      if (want === drawn || !pics.length || !pics.every(x => x.complete && x.naturalWidth)) return;
      ctx.clearRect(0, 0, W, H); ctx.drawImage(pics[want], box[0] * W, box[1] * H, box[2] * W, box[2] * H); drawn = want;
    };
    new IntersectionObserver((e, io) => {
      if (!e.some(x => x.isIntersecting)) return;
      io.disconnect(); el.querySelector("img").loading = "eager";
      for (let i = 0; i < n; i++) { pics[i] = new Image(); pics[i].onload = show; pics[i].src = `${cv.dataset.src}${i}.webp`; }
    }, { rootMargin: "150% 0px" }).observe(el);
    scenes.push({ el, lines: [...el.querySelectorAll(".lines li")], draw(p) {
      const c = clamp((p - .04) / .56, 0, 1) * clicks, k = Math.floor(c), f = clamp((c - k - .2) / .6, 0, 1);
      const push = Math.round(3 * clamp(1 - Math.abs(p - .71) / .04, 0, 1));      // down and back up
      want = push ? turn + push - 1 : Math.round((k + f * f * (3 - 2 * f)) * turn / 5) % turn; show();
      return p < .62 ? 0 : p < .8 ? 1 : 2;
    } });
  });

  let queued = false;
  const update = () => {
    queued = false;
    for (const s of scenes) {
      const r = s.el.getBoundingClientRect();
      if (r.bottom < -innerHeight || r.top > innerHeight * 2) continue;
      const on = s.draw(clamp(-r.top / (r.height - innerHeight), 0, 1));
      s.lines.forEach((l, i) => l.classList.toggle("on", i === on));
    }
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask);
  update();
})();
