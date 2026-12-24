// Pointing math for "Find moon now". No page code here, so it can be tested on its own.
// Directions are [east, north, up]. Angles are in degrees, azimuth clockwise from north.
const Aim = (() => {
  const D = Math.PI / 180, sin = a => Math.sin(a * D), cos = a => Math.cos(a * D);
  const wrap = a => ((a + 540) % 360 + 360) % 360 - 180;               // -180 to 180
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  const direction = (az, alt) => [sin(az) * cos(alt), cos(az) * cos(alt), sin(alt)];
  const azimuth = v => Math.atan2(v[0], v[1]) / D, altitude = v => Math.asin(Math.max(-1, Math.min(1, v[2]))) / D;
  const turn = (v, deg) => [v[0] * cos(deg) + v[1] * sin(deg), v[1] * cos(deg) - v[0] * sin(deg), v[2]];

  // ---- Magnetic north to true north: World Magnetic Model 2025 (NOAA and BGS, public domain), valid 2025 to 2030 ----
  const G = [0,-29351.8,-1410.8,-2556.6,2951.1,1649.3,1361,-2404.1,1243.8,453.6,895,799.5,55.7,-281.1,12.1,-233.2,368.9,187.2,-138.7,-142,20.9,64.4,63.8,76.9,-115.7,-40.9,14.9,-60.7,79.5,-77,-8.8,59.3,15.8,2.5,-11.1,14.2,23.2,10.8,-17.5,2,-21.7,16.9,15,-16.8,0.9,4.6,7.8,3,-0.2,-2.5,-13.1,2.4,8.6,-8.7,-12.9,-1.3,-6.4,0.2,2,-1,-0.6,-0.9,1.5,0.9,-2.7,-3.9,2.9,-1.5,-2.5,2.4,-0.6,-0.1,-0.6,-0.1,1.1,-1,-0.2,2.6,-2,-0.2,0.3,1.2,-1.3,0.6,0.6,0.5,-0.1,-0.4,-0.2,-1.3,-0.7];
  const H = [0,0,4545.4,0,-3133.6,-815.1,0,-56.6,237.5,-549.5,0,278.6,-133.9,212,-375.6,0,45.4,220.2,-122.9,43,106.1,0,-18.4,16.8,48.8,-59.8,10.9,72.7,0,-48.9,-14.4,-1,23.4,-7.4,-25.1,-2.3,0,7.1,-12.6,11.4,-9.7,12.7,0.7,-5.2,3.9,0,-24.8,12.2,8.3,-3.3,-5.2,7.2,-0.6,0.8,10,0,3.3,0,2.4,5.3,-9.1,0.4,-4.2,-3.8,0.9,-9.1,0,0,2.9,-0.6,0.2,0.5,-0.3,-1.2,-1.7,-2.9,-1.8,-2.3,0,-1.3,0.7,1,-1.4,0,0.6,-0.1,0.8,0.1,-1,0.1,0.2];
  const DG = [0,12,9.7,-11.6,-5.2,-8,-1.3,-4.2,0.4,-15.6,-1.6,-2.4,-6,5.6,-7,0.6,1.4,0,0.6,2.2,0.9,-0.2,-0.4,0.9,1.2,-0.9,0.3,0.9,0,-0.1,-0.1,0.5,-0.1,-0.8,-0.8,0.8,-0.1,0.2,0,0.5,-0.1,0.3,0.2,0,0.2,0,-0.1,0.1,0.3,-0.3,0,0.3,-0.1,0.1,-0.1,0.1,0,0.1,0.1,0,-0.3,0,-0.1,-0.1,0,0,0,0,0,0,0,-0.1,0,0,-0.1,-0.1,-0.1,-0.1,0,0,0,0,0,0,0.1,0,0,0,-0.1,0,-0.1];
  const DH = [0,0,-21.5,0,-27.7,-12.1,0,4,-0.3,-4.1,0,-1.1,4.1,1.6,-4.4,0,-0.5,2.2,0.4,1.7,1.9,0,0.3,-1.6,-0.4,0.9,0.7,0.9,0,0.6,0.5,-0.8,0,-1,0.6,-0.2,0,-0.2,0.5,-0.4,0.4,-0.5,-0.6,0.3,0.2,0,-0.3,0.3,-0.3,0.3,0.2,-0.1,-0.2,0.4,0.1,0,0,0,-0.2,0.1,-0.1,0.1,0,-0.1,0.2,0,0,0,0.1,0,0.1,0,0,0.1,0,0,0,0,0,0,0,-0.1,0.1,0,0,0,0,0,0,0,-0.1];
  function declination(lat, lon, ms) {
    const N = 12, years = Math.max(0, Math.min(5, (ms - Date.UTC(2025, 0, 1)) / 31557600000));
    // Latitude on the ellipsoid to latitude from the Earth's center.
    lat = Math.max(-89.99, Math.min(89.99, lat));
    const a = 6378.137, e2 = .00669437999, rc = a / Math.sqrt(1 - e2 * sin(lat) ** 2), px = rc * cos(lat), pz = rc * (1 - e2) * sin(lat);
    const r = Math.hypot(px, pz), x = pz / r, z = px / r, low = Math.asin(x) / D;
    // Schmidt semi-normalized Legendre functions and their slopes with latitude.
    const P = [1], Q = [0], S = [1], at = (n, m) => n * (n + 1) / 2 + m;
    let north = 0, east = 0, down = 0;
    for (let n = 1; n <= N; n++) for (let m = 0; m <= n; m++) {
      const i = at(n, m);
      if (n === m) { const j = at(n - 1, m - 1); P[i] = z * P[j]; Q[i] = z * Q[j] + x * P[j]; }
      else {
        const j = at(n - 1, m), k = m > n - 2 ? 0 : ((n - 1) ** 2 - m * m) / ((2 * n - 1) * (2 * n - 3)), l = k ? at(n - 2, m) : 0;
        P[i] = x * P[j] - k * P[l]; Q[i] = x * Q[j] - z * P[j] - k * Q[l];
      }
      S[i] = m === 0 ? S[at(n - 1, 0)] * (2 * n - 1) / n : S[i - 1] * Math.sqrt((n - m + 1) * (m === 1 ? 2 : 1) / (n + m));
      const g = G[i] + years * (DG[i] || 0), h = H[i] + years * (DH[i] || 0), p = (6371.2 / r) ** (n + 2) * S[i];
      const c = g * cos(m * lon) + h * sin(m * lon);
      north += p * c * Q[i]; down -= p * c * (n + 1) * P[i];
      east += p * (g * sin(m * lon) - h * cos(m * lon)) * m * P[i] / z;
    }
    const tilt = low - lat;
    return Math.atan2(east, north * cos(tilt) - down * sin(tilt)) / D;
  }

  // ---- Phone angles to directions (W3C: alpha about up, then beta about the phone's x, then gamma about its y) ----
  function axes(alpha, beta, gamma) {
    const cA = cos(alpha), sA = sin(alpha), cB = cos(beta), sB = sin(beta), cG = cos(gamma), sG = sin(gamma);
    return {
      x: [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG, -cB * sG],     // right edge
      y: [-sA * cB, cA * cB, sB],                                       // top edge
      z: [cA * sG + sA * sB * cG, sA * sG - cA * sB * cG, cB * cG]       // out of the screen
    };
  }
  // The back camera's view, allowing for the screen being turned sideways.
  function camera(ax, screenAngle) {
    const c = cos(screenAngle), s = sin(screenAngle), mix = (p, q) => ax.x.map((v, i) => p * v + q * ax.y[i]);
    return { right: mix(c, -s), up: mix(s, c), forward: ax.z.map(v => -v) };
  }
  function looking(az, alt) {
    const forward = direction(az, alt), right = [cos(az), -sin(az), 0];
    return { right, up: cross(right, forward), forward };
  }
  const turned = (view, deg) => ({ right: turn(view.right, deg), up: turn(view.up, deg), forward: turn(view.forward, deg) });
  function blend(a, b, k) {                                            // smooth between two views
    const mix = (p, q) => p.map((v, i) => v + (q[i] - v) * k), forward = unit(mix(a.forward, b.forward));
    const right = unit(cross(forward, mix(a.up, b.up))); return { forward, right, up: cross(right, forward) };
  }

  // iPhone: alpha starts from an arbitrary direction, and the compass arrives as a separate number.
  // This keeps a running estimate of the gap between the two. The compass means "where the top edge points" while the
  // phone lies back, and "where the camera points" once it is raised past upright, so the ambiguous poses only nudge it.
  function compassGap() {
    let gap = null, sure = false;
    return {
      add(ax, heading) {
        const top = wrap(heading - azimuth(ax.y)), lens = wrap(heading + 180 - azimuth(ax.z));
        const clear = ax.z[2] > .25 && Math.hypot(ax.y[0], ax.y[1]) > .35;
        if (gap === null || clear && !sure) { gap = clear || ax.z[2] > 0 ? top : lens; sure = clear; return; }
        const next = clear || Math.abs(wrap(top - gap)) < Math.abs(wrap(lens - gap)) ? top : lens;
        gap = wrap(gap + wrap(next - gap) * (clear ? .05 : .01));
      },
      get value() { return gap; }
    };
  }

  return { wrap, dot, unit, direction, azimuth, altitude, declination, axes, camera, looking, turned, blend, compassGap };
})();
if (typeof module !== 'undefined') module.exports = Aim;
