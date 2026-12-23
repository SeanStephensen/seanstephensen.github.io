// Opening screen: the moon runs through its phases above a fact.
// Shown for at least MIN_TIME even when the page is ready sooner. A tap or key skips it.
const Loading = (() => {
  const MIN_TIME = 5000, CYCLE = 5000;          // milliseconds
  const FACTS = [
    ["Moon history", "Twelve people have walked on the moon, all between July 1969 and December 1972."],
    ["Moon history", "In April 2026, Artemis II carried four people around the moon, farther from Earth than anyone had been before."],
    ["Moon history", "In 1959 the Soviet probe Luna 2 became the first human-made object to reach the moon. It crashed on purpose."],
    ["Moon history", "Nobody had seen the far side of the moon until Luna 3 photographed it in October 1959."],
    ["Moon history", "The crew of Apollo 8 were the first people to see the far side with their own eyes, in December 1968."],
    ["Moon history", "China's Chang'e 4 made the first soft landing on the far side of the moon in January 2019."],
    ["Moon history", "In June 2024, Chang'e 6 brought home the first samples ever collected from the far side of the moon."],
    ["Moon history", "India's Chandrayaan-3 landed near the moon's south pole in August 2023."],
    ["Moon history", "In 1609 Galileo pointed a telescope at the moon and saw mountains and craters, not a perfect smooth ball."],
    ["Moon history", "Many crater names, including Tycho and Copernicus, come from a map Giovanni Riccioli published in 1651."],
    ["Moon history", "In 1835 the New York Sun told readers that bat-winged people and unicorns lived on the moon."],
    ["Moon history", "Stranded in Jamaica in 1504, Columbus used a predicted lunar eclipse to frighten local people into feeding his crew."],
    ["Moon history", "The words month and Monday both come from the moon."],
    ["Moon beliefs", "The Inca feared that a lunar eclipse was a jaguar attacking the moon. They shook spears and made dogs howl to scare it off."],
    ["Moon beliefs", "In Hupa tradition, the moon's pets attack him during an eclipse, and his wives heal him so he can shine again."],
    ["Moon beliefs", "For the Batammaliba of Togo and Benin, an eclipse is the sun and moon fighting. It is a time to settle old feuds."],
    ["Moon beliefs", "In China, a rabbit lives on the moon with the goddess Chang'e. Look for its shape in the dark patches."],
    ["Moon beliefs", "In Japan, the dark patches on the moon are sometimes seen as a rabbit making rice cakes."],
    ["Moon beliefs", "In a Haida story, the figure on the moon is a boy who was gathering sticks and mocked the moon."],
    ["Moon beliefs", "In Norse myth, the moon is a figure named Máni, chased across the sky by the wolf Hati."],
    ["Moon beliefs", "The ancient Greeks saw the moon as Selene, a Titan goddess. Selenology, the study of the moon, is named for her."],
    ["Moon beliefs", "The ancient Egyptians had a moon god named Khonsu, who was also a god of time."],
    ["Moon beliefs", "The word lunatic comes from the old belief that the moon could cause madness."],
    ["Moon beliefs", "Each month of the Islamic calendar begins with a new crescent moon, including Ramadan."],
    ["Moon beliefs", "Western churches set Easter by the moon: the first Sunday after the first full moon of spring."]
  ];
  const box = document.getElementById('load'), page = document.getElementById('page'), born = performance.now();
  let next = Math.floor(Math.random() * FACTS.length);
  try { const last = parseInt(localStorage.getItem('moon-fact'), 10); if (last >= 0) next = (last + 1) % FACTS.length; localStorage.setItem('moon-fact', next); } catch {}
  document.getElementById('load-kind').textContent = FACTS[next][0];
  document.getElementById('load-fact').textContent = FACTS[next][1];
  page.inert = true;

  // The shaded part of a disc of radius 100, from new (0) through full (180) and back (360).
  function shade(angle) {
    const waxing = angle < 180, x = (waxing ? 1 : -1) * 100 * Math.cos(angle * Math.PI / 180);
    return `M0-101A101 101 0 0 ${waxing ? 0 : 1} 0 101A${Math.abs(x) * 1.01} 101 0 0 ${x > 0 ? 0 : 1} 0-101Z`;
  }
  const shades = box.querySelectorAll('.shade'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let open = true, skipped = false, done = false;
  // Ten slightly offset layers soften the edge of the shadow.
  function show(angle) { shades.forEach((p, i) => p.setAttribute('d', shade(Math.max(0, Math.min(359.9, angle + (i - 4.5) * 2))))); }
  function frame(now) { if (!open) return; show(Math.max(0, now - born) % CYCLE / CYCLE * 360); requestAnimationFrame(frame); }
  still ? show(100) : frame(born);
  function close() {
    if (!open || !done || !(skipped || performance.now() - born >= MIN_TIME)) return;
    open = false; page.inert = false; box.classList.add('out'); setTimeout(() => box.remove(), still ? 0 : 400);
    removeEventListener('keydown', skip);
  }
  function skip() { skipped = true; close(); }
  box.addEventListener('click', skip); addEventListener('keydown', skip);
  setTimeout(close, MIN_TIME);
  setTimeout(() => { done = true; close(); }, 12000);                        // never hold the page back for long
  return { ready() { done = true; close(); } };
})();
