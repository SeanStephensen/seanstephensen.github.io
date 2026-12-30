// Product pages: scenes that change as you scroll. A tall section holds a block that stays put
// (position: sticky); how far you are through the section picks the picture and the line under it.
// Visitors who ask for less motion, or have no JavaScript, get plain pictures in a column.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("scrub");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const scenes = [];

  // Lines of text for a picture scene move out of the pictures, so they can fade on their own.
  document.querySelectorAll(".scene.steps").forEach(el => {
    const figs = [...el.querySelectorAll(".film figure")], list = document.createElement("ul");
    list.className = "lines";
    figs.forEach(f => {
      const c = f.querySelector("figcaption"), li = document.createElement("li");
      if (c) { li.textContent = c.textContent; c.remove(); }
      list.append(li);
      f.querySelector("img").loading = "eager";
    });
    el.querySelector(".pin").append(list);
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
    const n = +cv.dataset.count, pics = [], lines = [...el.querySelectorAll(".lines li")];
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
      return p < .3 ? 0 : p < .7 ? 1 : 2;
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
