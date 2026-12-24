// Moon calculations. No page code here, so it can be tested on its own.
// Astronomy comes from Astronomy Engine (astronomy.js, MIT licence, Don Cross).
const Moon = (A => {
  const DAY = 864e5, D2R = Math.PI / 180, SYNODIC = 29.530589;
  const sin = d => Math.sin(d * D2R), cos = d => Math.cos(d * D2R);
  const asin = x => Math.asin(Math.max(-1, Math.min(1, x))) / D2R;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const arr = v => [v.x, v.y, v.z];
  const at = ms => A.MakeTime(new Date(ms));
  const observer = p => new A.Observer(p.lat, p.lon, 0);

  // ---- Local time ----
  const formats = {};
  function parts(ms, tz) {
    const f = formats[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    const o = {};
    for (const p of f.formatToParts(ms)) o[p.type] = +p.value;
    return o;
  }
  function offset(ms, tz) {
    const p = parts(ms, tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  }
  // Local clock time to a real instant. Day and minute overflow is fine.
  function fromLocal(y, m, d, minutes, tz) {
    const guess = Date.UTC(y, m - 1, d, 0, minutes);
    return guess - offset(guess - offset(guess, tz), tz);
  }

  // ---- One moment ----
  function horizon(body, ms, place) {
    const t = at(ms), o = observer(place), e = A.Equator(body, t, o, true, true);
    const h = A.Horizon(t, o, e.ra, e.dec, 'normal');
    return { alt: h.altitude, az: h.azimuth };
  }

  // Directions in moon coordinates (x toward the middle of the near side, y east, z north).
  // toEye points at the viewer, toSun at the sun, right and up are the viewer's screen axes.
  function view(ms, place, northUp) {
    const t = at(ms), o = observer(place);
    const moon = arr(A.GeoMoon(t)), sun = arr(A.GeoVector(A.Body.Sun, t, true)), eye = arr(A.ObserverVector(t, o, false));
    const toEye = unit(eye.map((x, i) => x - moon[i])), toSun = unit(sun.map((x, i) => x - moon[i]));
    const ax = A.RotationAxis(A.Body.Moon, t), pole = unit(arr(ax.north));
    const node = [-sin(ax.ra * 15), cos(ax.ra * 15), 0], side = cross(pole, node);
    const X = node.map((n, i) => n * cos(ax.spin) + side[i] * sin(ax.spin)), Y = cross(pole, X);
    const up0 = northUp ? arr(A.RotateVector(A.Rotation_EQD_EQJ(t), new A.Vector(0, 0, 1, t)))
      : arr(A.RotateVector(A.Rotation_HOR_EQJ(t, o), new A.Vector(0, 0, 1, t)));
    const k = dot(up0, toEye), up = unit(up0.map((x, i) => x - k * toEye[i]));
    const right = cross(up, toEye);
    const body = v => [dot(v, X), dot(v, Y), dot(v, pole)];
    return { toEye: body(toEye), toSun: body(toSun), right: body(right), up: body(up) };
  }

  const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  function phaseName(angle) {
    for (const [i, a] of [[0, 0], [2, 90], [4, 180], [6, 270], [0, 360]]) if (Math.abs(angle - a) < 6.1) return PHASES[i];
    return PHASES[Math.floor(angle / 90) * 2 + 1];
  }
  function moment(ms, place) {
    const t = at(ms), lib = A.Libration(t), angle = A.MoonPhase(t);
    return {
      angle, name: phaseName(angle), lit: A.Illumination(A.Body.Moon, t).phase_fraction,
      km: lib.dist_km, size: lib.diam_deg, east: lib.elon, north: lib.elat,
      moon: horizon(A.Body.Moon, ms, place), sun: horizon(A.Body.Sun, ms, place)
    };
  }

  // ---- Where we are in the light and distance cycles ----
  function apsides(ms, days, kind) {
    const out = [];
    for (let a = A.SearchLunarApsis(at(ms)); a.time.date - ms < days * DAY; a = A.NextLunarApsis(a))
      if (a.kind === kind) out.push({ ms: +a.time.date, km: a.dist_km });
    return out;
  }
  // The turning points around a stretch of time, found once and reused for every moment in it.
  function turningPoints(t0, t1) {
    return { news: phaseTimes(0, t0 - 31 * DAY, t1 + 31 * DAY), near: apsides(t0 - 30 * DAY, (t1 - t0) / DAY + 60, 0).map(p => p.ms) };
  }
  function position(ms, points) {
    const between = list => { const i = list.findIndex(t => t > ms); return { day: (ms - list[i - 1]) / DAY, of: (list[i] - list[i - 1]) / DAY }; };
    return { light: between(points.news), distance: between(points.near) };
  }

  // ---- Curves over a stretch of time ----
  function equatorOfDate(body, ms) {
    const t = at(ms), v = body === 'moon' ? A.GeoMoon(t) : A.GeoVector(A.Body.Sun, t, true);
    return unit(arr(A.RotateVector(A.Rotation_EQJ_EQD(t), v)));
  }
  const peakAltitude = (lat, dec) => 90 - Math.abs(lat - dec);
  function curves(t0, t1, n, lat) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const ms = t0 + (t1 - t0) * i / n, t = at(ms), lib = A.Libration(t);
      out.push({ ms, lit: (1 - cos(A.MoonPhase(t))) / 2, km: lib.dist_km, east: lib.elon, north: lib.elat, peak: peakAltitude(lat, asin(equatorOfDate('moon', ms)[2])) });
    }
    return out;
  }
  function peakAt(ms, lat) { return peakAltitude(lat, asin(equatorOfDate('moon', ms)[2])); }

  // For each local day: when the moon is up, when it is daylight, when it is fully dark (hours, 0 to 24).
  function hours(y, m, d, count, place) {
    const start = [];
    for (let i = 0; i <= count; i++) start.push(fromLocal(y, m, d + i, 0, place.tz));
    // Positions every 6 hours, blended in between. The error is about 0.01 degrees.
    const STEP = DAY / 4, t0 = start[0], N = Math.ceil((start[count] - t0) / STEP) + 1;
    const grid = body => Array.from({ length: N + 1 }, (_, i) => equatorOfDate(body, t0 + i * STEP));
    const moon = grid('moon'), sun = grid('sun'), gast = A.SiderealTime(at(t0)) * 15;
    const slat = sin(place.lat), clat = cos(place.lat);
    const altitude = (g, ms) => {
      const f = (ms - t0) / STEP, i = Math.floor(f), w = f - i, a = g[i], b = g[i + 1];
      const v = unit(a.map((x, k) => x + (b[k] - x) * w));
      const lst = gast + place.lon + (ms - t0) / DAY * 360.98564737;
      return asin(slat * v[2] + clat * (v[0] * cos(lst) + v[1] * sin(lst)));
    };
    const spans = (f, a, b) => {           // stretches of the day where f > 0
      const out = [], n = 48; let open = f(a) > 0 ? 0 : null, prev = f(a);
      for (let i = 1; i <= n; i++) {
        const v = f(a + (b - a) * i / n);
        if (v > 0 !== prev > 0) {
          const h = (i - 1 + prev / (prev - v)) * 24 / n;
          if (v > 0) open = h; else { out.push([open, h]); open = null; }
        }
        prev = v;
      }
      if (open !== null) out.push([open, 24]);
      return out;
    };
    return Array.from({ length: count }, (_, i) => {
      const a = start[i], b = start[i + 1], mid = (a + b) / 2;
      return {
        ms: a, lit: (1 - cos(A.MoonPhase(at(mid)))) / 2,
        up: spans(x => altitude(moon, x) - .125, a, b),
        day: spans(x => altitude(sun, x) + .833, a, b),
        dark: spans(x => -12 - altitude(sun, x), a, b)
      };
    });
  }

  function phaseTimes(angle, t0, t1) {
    const out = []; let t = t0;
    for (;;) {
      const f = +A.SearchMoonPhase(angle, at(t), 40).date;
      if (f > t1) return out;
      out.push(f); t = f + DAY;
    }
  }
  const fullMoons = (t0, t1) => phaseTimes(180, t0, t1).map(ms => ({ ms, km: A.Libration(at(ms)).dist_km }));

  // ---- What comes next ----
  function events(ms, place) {
    const t = at(ms), o = observer(place), out = [];
    const add = (name, when, note = '') => when && out.push({ name, ms: +when, note });
    const km = x => Math.round(x).toLocaleString('en-US') + ' km';
    add('Moonrise', A.SearchRiseSet(A.Body.Moon, o, +1, t, 30)?.date);
    add('Moonset', A.SearchRiseSet(A.Body.Moon, o, -1, t, 30)?.date);
    [['New moon', 0], ['First quarter', 90], ['Full moon', 180], ['Last quarter', 270]].forEach(([n, a]) => {
      const d = A.SearchMoonPhase(a, t, 40).date; add(n, d, a === 180 ? km(A.Libration(at(+d)).dist_km) + ' away' : '');
    });
    const near = apsides(ms, 366, 0), far = apsides(ms, 32, 1);
    add('Closest this cycle', near[0].ms, km(near[0].km)); add('Farthest this cycle', far[0].ms, km(far[0].km));
    const full = fullMoons(ms, ms + 366 * DAY).sort((a, b) => a.km - b.km), big = full[0], small = full[full.length - 1];
    const next = out.find(e => e.name === 'Full moon');
    if (Math.abs(next.ms - big.ms) < 6e4) next.note += ', the biggest in the next 12 months';
    else add('Biggest full moon, next 12 months', big.ms, km(big.km) + ' away');
    add('Smallest full moon, next 12 months', small.ms, km(small.km) + ' away');
    for (let e = A.SearchLunarEclipse(t), i = 0; i < 40; i++, e = A.NextLunarEclipse(e.peak)) {
      // Skip the faint ones nobody would notice.
      if (e.kind === A.EclipseKind.Penumbral || e.obscuration < .1 || horizon(A.Body.Moon, +e.peak.date, place).alt < 0) continue;
      add(e.kind === A.EclipseKind.Total ? 'Total lunar eclipse visible here' : 'Partial lunar eclipse visible here', e.peak.date, e.kind === A.EclipseKind.Total ? '' : Math.round(e.obscuration * 100) + '% of the disc in shadow');
      break;
    }
    for (let e = A.SearchLocalSolarEclipse(t, o), i = 0; i < 40; i++, e = A.NextLocalSolarEclipse(e.peak.time, o)) {
      if (e.peak.altitude < 0 || e.obscuration < .1) continue;
      add('Solar eclipse visible here', e.peak.time.date, e.kind === A.EclipseKind.Partial ? Math.round(e.obscuration * 100) + '% of the sun covered' : e.kind === A.EclipseKind.Total ? 'Total' : 'Annular (ring)');
      break;
    }
    return out.sort((a, b) => a.ms - b.ms);
  }

  // The next moonrise and moonset, with the direction of each. Null where neither happens for a month (near the poles).
  function riseAndSet(ms, place) {
    const find = way => {
      const t = A.SearchRiseSet(A.Body.Moon, observer(place), way, at(ms), 30);
      return t && { ms: +t.date, az: horizon(A.Body.Moon, +t.date, place).az };
    };
    return { rise: find(+1), set: find(-1) };
  }

  // ---- Surface features ----
  const normal = (lat, lon) => [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)];
  // Everything lit and facing the viewer, best first, with screen position (-1 to 1) and the reason.
  function visible(list, v) {
    const out = [];
    for (const [name, kind, lat, lon, km, note] of list) {
      const n = normal(lat, lon), facing = dot(n, v.toEye), sun = asin(dot(n, v.toSun));
      if (facing < (kind === 'edge' ? .035 : .16) || sun < 2) continue;
      const low = sun < 25, big = Math.min(1, .45 + km / 260);
      let score, why = '';
      if (kind === 'sea') { score = .55 + Math.min(.4, km / 2500); }
      else if (kind === 'ray' && sun > 35) { score = 1; why = 'High sun, rays at their brightest'; }
      else if (kind === 'edge') { score = .95; why = 'Tipped into view right now'; }
      else if (kind === 'site') score = .6;
      else if (low) { score = 1.1 * big; why = 'Low sun, long shadows'; }
      else score = .4 * big;
      out.push({ name, kind, note, km, sun, why, score: score * (kind === 'edge' ? 1 : .5 + .5 * facing), x: dot(n, v.right), y: dot(n, v.up) });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  return { DAY, SYNODIC, parts, offset, fromLocal, horizon, view, moment, turningPoints, position, curves, peakAt, hours, fullMoons, apsides, events, riseAndSet, visible, asin };
})(typeof Astronomy !== 'undefined' ? Astronomy : require('./astronomy.js'));
if (typeof module !== 'undefined') module.exports = Moon;
