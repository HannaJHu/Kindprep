// Real glitter: hundreds of tiny mirrors, each tilted its own way. One flashes only when it faces a light that keeps
// moving, so different flecks light up all the time, and the colors roll across like glitter fabric.
// Shapes with data-glitter get flecks right on top of them, inside the same group, so the glitter moves with the body.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = ['#ff9ad2', '#ffd84d', '#cfa3ff', '#74f0f5', '#ffffff']; // pink, gold, lilac, aqua, and white at the peak
  const still = () => Boolean(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const n2 = (v) => Math.round(v * 100) / 100;

  function build(svg, step) {
    const p = svg.createSVGPoint();
    return [...svg.querySelectorAll('[data-glitter]')].map((shape) => {
      const b = shape.getBBox(); const flecks = []; const inked = shape.hasAttribute('stroke');
      for (let y = b.y; y < b.y + b.height; y += step) for (let x = b.x; x < b.x + b.width; x += step) {
        p.x = x + Math.random() * step; p.y = y + Math.random() * step;
        if (!shape.isPointInFill(p) || (inked && shape.isPointInStroke(p))) continue; // never on the ink outline
        const a = Math.random() * 6.283; const t = 0.15 + Math.random() * 0.85;
        flecks.push({ x: n2(p.x), y: n2(p.y), r: 0.7 + Math.random() ** 3 * 0.65, nx: Math.cos(a) * t, ny: Math.sin(a) * t, h: Math.random() * 1.6 });
      }
      const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'flecks');
      const paths = COLORS.flatMap((c) => [0.5, 1].map((o) => { const e = document.createElementNS(NS, 'path'); e.setAttribute('fill', c); e.setAttribute('opacity', o); return g.appendChild(e); }));
      shape.after(g);
      return { flecks, paths };
    });
  }
  function draw(beds, ms, sx) {
    const s = ms / 1000; const T = s * 2.6 + sx / 45; const lx = Math.cos(T) * 0.62; const ly = Math.sin(T * 0.73 + 1) * 0.62; let flashing = 0;
    for (const { flecks, paths } of beds) {
      const d = paths.map(() => '');
      for (const f of flecks) {
        const q = (f.nx - lx) ** 2 + (f.ny - ly) ** 2; const on = q < 0.075; const r = n2(on ? f.r * 1.5 : f.r); if (on) flashing++;
        const k = q < 0.025 ? 4 : Math.floor(f.h + f.x / 28 + f.y / 40 + s * 0.9) % 4;
        d[k * 2 + (on ? 1 : 0)] += `M${n2(f.x - r)} ${f.y}l${r} ${-r} ${r} ${r} ${-r} ${r}z`;
        if (q < 0.0026 && f.r > 0.85) { // a big fleck facing the light head on: a short star glint
          const L = n2(3 + (1 - q / 0.0026) * 4); const w = 0.7;
          d[9] += `M${f.x} ${n2(f.y - L)}L${n2(f.x + w)} ${n2(f.y - w)} ${n2(f.x + L)} ${f.y} ${n2(f.x + w)} ${n2(f.y + w)} ${f.x} ${n2(f.y + L)} ${n2(f.x - w)} ${n2(f.y + w)} ${n2(f.x - L)} ${f.y} ${n2(f.x - w)} ${n2(f.y - w)}z`;
        }
      }
      paths.forEach((e, i) => e.setAttribute('d', d[i]));
    }
    return flashing;
  }
  // Glitter one drawing until it leaves the page. fps: 60 on the walk, less for the small tile in Settings.
  // (The shapes can only be measured while they show, so a hidden tile waits.)
  function start(root, { step = 2.2, fps = 60, onFrame } = {}) {
    const svg = root.querySelector('svg'); if (!svg || !svg.querySelector('[data-glitter]')) return;
    let beds = null; let last = 0; const t0 = Math.random() * 1e4;
    const tick = (now) => {
      if (!root.isConnected) return;
      if (!svg.getClientRects().length || document.hidden) { setTimeout(() => requestAnimationFrame(tick), 400); return; }
      if (!beds) beds = build(svg, step);
      if (now - last >= 1000 / fps - 4) { last = now; const box = root.getBoundingClientRect(); draw(beds, t0 + now, box.left); if (onFrame) onFrame(now, box); }
      if (!still()) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  window.Glitter = { start, COLORS };
})();
