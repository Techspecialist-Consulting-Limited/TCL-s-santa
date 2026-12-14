// Arranges any number of photographs inside a box, cropping each as little as possible.
const collage = (() => {
  const PAGE = 6;

  // Every way of splitting a list, in order, into consecutive groups.
  function groupings(items) {
    if (!items.length) return [[]];
    const out = [];
    for (let n = 1; n <= items.length; n++) {
      for (const rest of groupings(items.slice(n))) out.push([items.slice(0, n), ...rest]);
    }
    return out;
  }

  // Justified rows: each row fills the width, then the stack is scaled to fit the height.
  function rows(groups, W, H, gap) {
    const usableH = H - gap * (groups.length - 1);
    const heights = groups.map(g => (W - gap * (g.length - 1)) / g.reduce((s, p) => s + p.ratio, 0));
    const natural = heights.reduce((a, b) => a + b, 0);
    const stretch = usableH / natural;
    const scale = Math.min(1.45, Math.max(0.7, stretch));
    let y = (usableH - natural * scale) / 2;
    const cells = [];
    groups.forEach((group, i) => {
      let x = 0;
      for (const photo of group) {
        const w = heights[i] * photo.ratio;
        cells.push({ x, y, w, h: heights[i] * scale });
        x += w + gap;
      }
      y += heights[i] * scale + gap;
    });
    return { cells, stretch };
  }

  // Columns are rows turned on their side.
  function columns(groups, W, H, gap) {
    const turned = groups.map(g => g.map(p => ({ ratio: 1 / p.ratio })));
    const { cells, stretch } = rows(turned, H, W, gap);
    return { cells: cells.map(c => ({ x: c.y, y: c.x, w: c.h, h: c.w })), stretch };
  }

  function score({ cells, stretch }, count, W, H) {
    const areas = cells.map(c => c.w * c.h);
    const max = Math.max(...areas), min = Math.min(...areas);
    let cost = Math.abs(Math.log(stretch));
    cost += Math.max(0, Math.log(max / min) - Math.log(2.6)) * 0.9;
    cost += Math.max(0, 1 - areas.reduce((a, b) => a + b, 0) / (W * H)) * 0.5;
    // Three and five read best with one photograph leading.
    if ((count === 3 || count === 5) && areas[0] >= max * 0.99 && max / min > 1.5) cost -= 0.25;
    for (const c of cells) {
      if (Math.min(c.w, c.h) < 90) cost += (90 - Math.min(c.w, c.h)) / 40;
      if (c.x < -1 || c.y < -1 || c.x + c.w > W + 1 || c.y + c.h > H + 1) cost += 2;
    }
    return cost;
  }

  function layout(photos, W, H, gap = 8) {
    const items = photos.map(p => ({ ratio: Math.min(2.2, Math.max(0.5, p.w / p.h || 1)) }));
    let best, bestCost = Infinity;
    for (const groups of groupings(items)) {
      for (const build of [rows, columns]) {
        const result = build(groups, W, H, gap);
        const cost = score(result, items.length, W, H);
        if (cost < bestCost) { best = result; bestCost = cost; }
      }
    }
    // Never let a cell spill out of the box.
    return best.cells.map(c => {
      const x = Math.max(0, c.x), y = Math.max(0, c.y);
      return { x, y, w: Math.min(W - x, c.w), h: Math.min(H - y, c.h) };
    });
  }

  // Seven or more are shared out over pages of similar size.
  function pages(photos) {
    const count = Math.ceil(photos.length / PAGE);
    const out = [];
    let start = 0;
    for (let i = 0; i < count; i++) {
      const size = Math.ceil((photos.length - start) / (count - i));
      out.push(photos.slice(start, start + size));
      start += size;
    }
    return out;
  }

  return { layout, pages };
})();
if (typeof module === 'object' && module.exports) module.exports = collage;
