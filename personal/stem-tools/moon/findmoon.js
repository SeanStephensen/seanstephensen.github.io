// "Find moon now": the camera view with an arrow to the moon, the horizon, and the moon seen through the Earth.
// Needs Moon, Aim and MoonPicture. page.js opens and closes it.
const FindMoon = tools => {
  const $ = id => document.getElementById(id), box = $('finder'), video = $('aim-camera'), canvas = $('aim'), ctx = canvas.getContext('2d');
  const INDIGO = '5,18,48', SALVIA = '#97acc8', CINNAMON = '#eeb480', PALE = '#eef1f3';
  const LONG_SIDE = 65;                     // rough field of view of a phone's main camera, along the long side of the picture
  const NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const compass = az => NAMES[Math.round(((az % 360) + 360) % 360 / 45) % 8];
  let run = 0, here, moon, times, path, face, stream, view, target, gap, gapFix, nudge, accuracy, sensors, hand, awake, found, spoken;

  // ---- What the sky is doing ----
  const clock = ms => new Date(ms).toLocaleTimeString('en-US', { timeZone: here.tz, hour: 'numeric', minute: '2-digit' });
  function when(ms) {
    const day = t => { const p = Moon.parts(t, here.tz); return Date.UTC(p.year, p.month - 1, p.day) / Moon.DAY; }, gapDays = day(ms) - day(Date.now());
    return clock(ms) + (gapDays === 0 ? '' : gapDays === 1 ? ' tomorrow' : new Date(ms).toLocaleDateString('en-US', { timeZone: here.tz, month: 'short', day: 'numeric' }).replace(/^/, ' on '));
  }
  function setPlace(p) {
    here = p; const now = Date.now(), body = Astronomy.Body.Moon;
    times = Moon.riseAndSet(now, here);
    path = Array.from({ length: 73 }, (_, i) => { const h = Moon.horizon(body, now + (i - 36) * 12e5, here); return Aim.direction(h.az, h.alt); });
    face = tools.picture(now, here); update();
  }
  function update() {
    const now = Date.now(); if (times && [times.rise, times.set].some(t => t && t.ms < now)) times = Moon.riseAndSet(now, here);
    moon = Moon.horizon(Astronomy.Body.Moon, now, here); moon.at = Aim.direction(moon.az, moon.alt);
  }

  // ---- Phone sensors ----
  function sense(e) {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const ax = Aim.axes(e.alpha, e.beta, e.gamma), heading = e.webkitCompassHeading, iphone = typeof heading === 'number';
    const absolute = e.absolute === true || e.type === 'deviceorientationabsolute';
    if (iphone) {
      accuracy = e.webkitCompassAccuracy;
      if (accuracy >= 0) gap.add(ax, heading);
      if (gap.value === null) return;
      gapFix = gap.value; sensors = 'compass';
    } else if (absolute) { gapFix = 0; sensors = 'compass'; }
    else if (sensors === 'compass') return;                             // a relative reading adds nothing once there is a real one
    else { gapFix = 0; sensors = 'motion'; }
    const north = sensors === 'compass' ? Aim.declination(here.lat, here.lon, Date.now()) : 0;
    target = Aim.turned(Aim.camera(ax, screen.orientation?.angle ?? window.orientation ?? 0), gapFix + north);
  }

  // ---- Drawing ----
  function draw(W, H, v) {
    const long = Math.max(W, H), vw = video.videoWidth, vh = video.videoHeight, live = stream && vw;
    const zoom = live ? Math.max(W / vw, H / vh) * Math.max(vw, vh) : long, f = zoom / 2 / Math.tan(LONG_SIDE / 2 * Math.PI / 180);
    const see = d => ({ x: Aim.dot(d, v.right), y: Aim.dot(d, v.up), z: Aim.dot(d, v.forward) });
    const spot = d => { const s = see(d); return s.z > .08 ? [W / 2 + s.x / s.z * f, H / 2 - s.y / s.z * f] : null; };
    const down = moon.alt < 0;
    ctx.clearRect(0, 0, W, H); ctx.lineJoin = ctx.lineCap = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const text = (s, x, y, size = 14, color = PALE) => { ctx.font = `${size}px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif`; ctx.lineWidth = 4; ctx.strokeStyle = `rgba(${INDIGO},.85)`; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); };
    const sign = (s, x, y) => { ctx.font = '14px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif'; const w = ctx.measureText(s).width + 20; x = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, x)); ctx.fillStyle = CINNAMON; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 15, w, 30, 5) : ctx.rect(x - w / 2, y - 15, w, 30); ctx.fill(); ctx.fillStyle = `rgb(${INDIGO})`; ctx.fillText(s, x, y); };

    // The ground: everything on the down side of the horizon, cut out of the screen.
    const height = ([x, y]) => (x - W / 2) * v.right[2] + (H / 2 - y) * v.up[2] + f * v.forward[2], corners = [[0, 0], [W, 0], [W, H], [0, H]], ground = [], edge = [];
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % 4], a = height(p), b = height(q);
      if (a < 0) ground.push(p);
      if (a < 0 !== b < 0) { const t = a / (a - b), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; ground.push(m); edge.push(m); }
    });
    const trace = pts => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); };
    if (ground.length) { trace(ground); ctx.fillStyle = live ? `rgba(${INDIGO},${down ? .62 : .35})` : 'rgba(22,34,63,1)'; ctx.fill(); }

    // The moon's path, 12 hours each way.
    ctx.setLineDash([3, 7]); ctx.lineWidth = 1.5; ctx.strokeStyle = SALVIA; ctx.beginPath(); let last = null;
    for (const d of path) { const p = spot(d); if (p) last ? ctx.lineTo(...p) : ctx.moveTo(...p); last = p; }
    ctx.stroke(); ctx.setLineDash([]);

    if (edge.length === 2) { trace(edge); ctx.lineWidth = 2; ctx.strokeStyle = PALE; ctx.stroke(); }
    const lean = Math.atan2(-Aim.dot([0, 0, 1], v.right), Aim.dot([0, 0, 1], v.up));      // which way is up on screen
    const upward = (p, n) => [p[0] - Math.sin(lean) * n, p[1] - Math.cos(lean) * n];
    for (let az = 0; az < 360; az += 15) {
      const p = spot(Aim.direction(az, 0)); if (!p || p[0] < -60 || p[0] > W + 60 || p[1] < -60 || p[1] > H + 60) continue;
      trace([p, upward(p, az % 45 ? -6 : -11)]); ctx.lineWidth = 2; ctx.strokeStyle = PALE; ctx.stroke();
      if (az % 45 === 0) text(NAMES[az / 45].replace(/^./, c => c.toUpperCase()), ...upward(p, -24));
    }
    for (const [name, t] of [['Moonrise', times.rise], ['Moonset', times.set]]) {
      const p = t && spot(Aim.direction(t.az, 0)); if (!p || p[0] < -20 || p[0] > W + 20 || p[1] < -60 || p[1] > H + 60) continue;
      const top = upward(p, name === 'Moonrise' ? 46 : 84);              // different heights, so they never cover each other
      trace([p, top]); ctx.lineWidth = 2; ctx.strokeStyle = CINNAMON; ctx.stroke(); sign(`${name} ${when(t.ms)}`, ...top);
    }

    // The moon itself. Below the horizon, or without a camera, there is nothing to see, so it is drawn.
    const m = see(moon.at), p = spot(moon.at), away = Math.acos(Math.max(-1, Math.min(1, m.z))) * 180 / Math.PI, near = away < 5;
    if (p) {
      if (down || !live) { ctx.globalAlpha = down ? .8 : 1; ctx.drawImage(face, p[0] - 30, p[1] - 30, 60, 60); ctx.globalAlpha = 1; }
      ctx.beginPath(); ctx.arc(p[0], p[1], 38, 0, 7); ctx.lineWidth = near ? 4 : 2.5; ctx.strokeStyle = CINNAMON; if (down) ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
      text(down ? 'Moon, through the Earth' : 'Moon', p[0], p[1] + 56);
    }
    if (!near) {                                                          // arrow on a ring around the middle
      const a = Math.atan2(-m.y, m.x), r = Math.min(W, H) * .3;
      if (!p || Math.hypot(p[0] - W / 2, p[1] - H / 2) > r + 60) {
        ctx.save(); ctx.translate(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-14, -20); ctx.lineTo(-5, 0); ctx.lineTo(-14, 20); ctx.closePath();
        ctx.fillStyle = CINNAMON; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = `rgba(${INDIGO},.8)`; ctx.stroke(); ctx.restore();
      }
      ctx.beginPath(); ctx.arc(W / 2, H / 2, 9, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = PALE; ctx.stroke();
    }
    draw.focal = f; return away;
  }

  function words(v, away) {
    const near = away < 5, down = moon.alt < 0, alt = Aim.altitude(v.forward), round = x => Math.abs(x) > 20 ? Math.round(Math.abs(x) / 5) * 5 : Math.round(Math.abs(x));
    const side = Aim.wrap(moon.az - Aim.azimuth(v.forward)), lift = moon.alt - alt, bits = [];
    if (Math.abs(alt) < 75 && Math.abs(side) > 4) bits.push(`turn ${side > 0 ? 'right' : 'left'} ${round(side)}°`);
    if (Math.abs(lift) > 4) bits.push(`tilt ${lift > 0 ? 'up' : 'down'} ${round(lift)}°`);
    const say = near ? (down ? 'The moon is right there, through the Earth' : 'The moon is right there') : bits.join(' and ').replace(/^./, c => c.toUpperCase()) || 'Follow the arrow';
    const next = down ? times.rise : times.set, more = `${Math.abs(Math.round(moon.alt))}° ${down ? 'below the horizon' : 'up'} in the ${compass(moon.az)}.`
      + (next ? ` ${down ? 'Rises' : 'Sets'} at ${when(next.ms)} in the ${compass(next.az)}.` : '');
    const fix = !sensors ? 'No motion sensor here. Drag to look around.'
      : sensors === 'motion' ? 'No compass on this device. Drag sideways to line up the view.'
      : accuracy > 20 || accuracy < 0 ? 'The compass is unsure. Wave the phone in a figure eight.'
      : down ? 'Phone compasses can be off by several degrees.' : 'Ring off to one side? Drag it onto the moon.';
    $('aim-say').textContent = say; $('aim-more').textContent = more; $('aim-fix').textContent = `${fix} Using ${here.name}.`;
    if (near !== found) { found = near; if (near) navigator.vibrate?.(40); }
    if (performance.now() - spoken > 4000 && $('aim-voice').textContent !== say) { spoken = performance.now(); $('aim-voice').textContent = say; }
  }

  function loop(id, then) {
    if (id !== run) return;
    const now = performance.now(), W = box.clientWidth, H = box.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (sensors && target) view = view ? Aim.blend(view, target, 1 - Math.exp(-(now - then) / 80)) : target;
    const v = sensors && view ? Aim.turned(view, nudge) : Aim.looking(hand.az, hand.alt);
    const away = draw(W, H, v);
    if (Math.floor(now / 200) !== Math.floor(then / 200)) words(v, away);
    if (Math.floor(now / 2000) !== Math.floor(then / 2000)) update();
    requestAnimationFrame(() => loop(id, now));
  }

  // ---- Starting and stopping ----
  async function openCamera(id) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (id !== run) return s.getTracks().forEach(t => t.stop());
      stream = s; video.srcObject = s; await video.play().catch(() => {});
    } catch { stream = null; }                                            // no camera or not allowed: the drawn sky still works
  }
  const locate = () => new Promise(done => {
    if (window.top !== window.self || !navigator.geolocation) return done(null);
    navigator.geolocation.getCurrentPosition(p => done({ lat: p.coords.latitude, lon: p.coords.longitude }), () => done(null), { timeout: 12000, maximumAge: 6e5 });
  });
  async function start() {
    const id = ++run;
    gap = Aim.compassGap(); view = target = sensors = null; nudge = 0; accuracy = 0; found = false; spoken = 0;
    setPlace(tools.place()); hand = { az: moon.az - 50, alt: 5 };
    $('aim-start').hidden = true; $('aim-panel').hidden = false;
    // iPhone only asks about motion when this is the first thing a tap does.
    try { await window.DeviceOrientationEvent?.requestPermission?.(true); } catch {}
    if (id !== run) return;
    addEventListener('deviceorientationabsolute', sense); addEventListener('deviceorientation', sense);
    loop(id, 0);
    await openCamera(id); if (id !== run) return;
    try { awake = await navigator.wakeLock?.request('screen'); } catch {}
    const gps = await locate(); if (id === run && gps) setPlace(tools.near(gps.lat, gps.lon));
  }
  function stop() {
    run++; removeEventListener('deviceorientationabsolute', sense); removeEventListener('deviceorientation', sense);
    stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; awake?.release?.().catch?.(() => {}); awake = null;
    $('aim-start').hidden = false; $('aim-panel').hidden = true; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  $('aim-go').onclick = start;

  // Dragging slides the scene. With sensors it corrects the compass; without them it looks around.
  let held = null;
  canvas.addEventListener('pointerdown', e => { if (!$('aim-panel').hidden) { held = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', e => {
    if (!held) return;
    const k = 180 / Math.PI / draw.focal, dx = (e.clientX - held[0]) * k, dy = (e.clientY - held[1]) * k; held = [e.clientX, e.clientY];
    if (sensors) nudge -= dx; else { hand.az -= dx / Math.max(.3, Math.cos(hand.alt * Math.PI / 180)); hand.alt = Math.max(-89, Math.min(89, hand.alt + dy)); }
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { held = null; });
  addEventListener('keydown', e => {
    const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
    if (!step || box.hidden || $('aim-panel').hidden || sensors) return;
    e.preventDefault(); hand.az += step[0]; hand.alt = Math.max(-89, Math.min(89, hand.alt + step[1]));
  });
  // Phones cut the camera when you leave the page, so reopen it on return.
  document.addEventListener('visibilitychange', () => {
    if ($('aim-panel').hidden) return;
    if (document.hidden) { stream?.getTracks().forEach(t => t.stop()); stream = null; } else openCamera(run);
  });

  return { open() { box.hidden = false; }, close() { stop(); box.hidden = true; } };
};
