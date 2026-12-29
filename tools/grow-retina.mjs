// Grows the blood vessels of a retina and writes them to assets/data/retina.json.
//
//   node tools/grow-retina.mjs [seed]
//
// The method is space colonisation: points that need blood are scattered over
// the retina, and vessels grow toward whichever points they are closest to.
// Arteries and veins grow separately, so they weave past each other. Widths
// follow Murray's law (a parent's radius cubed is the sum of its children's).

import { writeFileSync } from 'node:fs';

const DISC = [0.4, -0.05];   // where the optic nerve enters
const FOVEA = [-0.12, 0.03]; // the centre of sharp vision, which has no vessels
const STEP = 0.0085;

let state = Number(process.argv[2] ?? 11);
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const bezier = (p, t) => {
  const u = 1 - t;
  const w = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
  return [0, 1].map((axis) => p.reduce((sum, point, i) => sum + point[axis] * w[i], 0));
};

// The main arcades leave the disc and curve around the fovea. They are only
// drawn part of the way; the rest grows.
const ARCADES = {
  veins: [
    [[0, 0], [-0.015, -0.17], [-0.12, -0.47], [-0.62, -0.52]],
    [[0, 0], [0.012, 0.16], [-0.09, 0.52], [-0.58, 0.55]],
    [[0.004, -0.05], [0.05, -0.16], [0.13, -0.24], [0.2, -0.44]],
    [[0.004, 0.06], [0.07, 0.12], [0.16, 0.24], [0.3, 0.38]],
  ],
  arteries: [
    [[0.012, 0.004], [0.03, -0.13], [-0.06, -0.38], [-0.44, -0.44]],
    [[0.012, 0.004], [-0.02, 0.14], [-0.16, 0.4], [-0.5, 0.41]],
    [[0.02, -0.03], [0.08, -0.1], [0.2, -0.16], [0.3, -0.34]],
    [[0.018, 0.04], [0.05, 0.16], [0.11, 0.3], [0.16, 0.5]],
  ],
};

// Few points first, then more and more. Big branches settle early and the
// small ones fill in between them, which is what gives the tree its order.
const WAVES = [
  { points: 26, reach: 0.60, satisfied: 0.05, heading: 2.6 },
  { points: 90, reach: 0.34, satisfied: 0.035, heading: 1.9 },
  { points: 330, reach: 0.20, satisfied: 0.024, heading: 1.4 },
  { points: 1150, reach: 0.11, satisfied: 0.015, heading: 1.0 },
];

function scatter(count) {
  const points = [];
  const apart = 0.8 / Math.sqrt(count);
  for (let tries = 0; points.length < count && tries < count * 60; tries++) {
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * 1.04;
    const p = { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
    const toFovea = Math.hypot(p.x - FOVEA[0], (p.y - FOVEA[1]) * 1.15);
    if (toFovea < 0.085 || (toFovea < 0.21 && random() > (toFovea - 0.085) / 0.2)) continue;
    if (Math.hypot(p.x - DISC[0], p.y - DISC[1]) < 0.12) continue;
    if (points.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < apart)) continue;
    points.push(p);
  }
  return points;
}

function grow(arcades, wander) {
  const nodes = [{ x: DISC[0], y: DISC[1], parent: -1 }];
  for (const curve of arcades) {
    const phase = random() * 6;
    let parent = 0;
    const reachOf = curve.at(-1);
    const count = Math.round(Math.hypot(...reachOf) * 1.25 / STEP);
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const [x, y] = bezier(curve, t);
      const bend = (Math.sin(t * 15 + phase) + 0.5 * Math.sin(t * 31 + phase * 2)) * wander * Math.min(1, t * 2);
      nodes.push({ x: DISC[0] + x + bend * 0.7, y: DISC[1] + y + bend, parent });
      parent = nodes.length - 1;
    }
  }
  for (const wave of WAVES) growToward(nodes, scatter(wave.points), wave);
  return nodes;
}

function growToward(nodes, thirst, { reach, satisfied, heading }) {
  const cell = Math.max(reach / 3, 0.03);
  const span = Math.ceil(reach / cell);
  const grid = new Map();
  const file = (i) => {
    const k = Math.floor(nodes[i].x / cell) * 1000 + Math.floor(nodes[i].y / cell);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  };
  // Vessels leave the disc before they branch.
  nodes.forEach((n, i) => Math.hypot(n.x - DISC[0], n.y - DISC[1]) > 0.1 && file(i));

  for (let round = 0; round < 200 && thirst.length; round++) {
    const pull = new Map();
    for (let i = thirst.length - 1; i >= 0; i--) {
      const p = thirst[i];
      let best = -1;
      let distance = reach;
      const cx = Math.floor(p.x / cell);
      const cy = Math.floor(p.y / cell);
      for (let dx = -span; dx <= span; dx++) for (let dy = -span; dy <= span; dy++) {
        for (const n of grid.get((cx + dx) * 1000 + cy + dy) ?? []) {
          const d = Math.hypot(nodes[n].x - p.x, nodes[n].y - p.y);
          if (d < distance) { distance = d; best = n; }
        }
      }
      if (best < 0) continue;
      if (distance < satisfied) { thirst.splice(i, 1); continue; }
      const sum = pull.get(best) ?? [0, 0];
      sum[0] += (p.x - nodes[best].x) / distance;
      sum[1] += (p.y - nodes[best].y) / distance;
      pull.set(best, sum);
    }
    if (!pull.size) break;
    for (const [i, [px, py]] of pull) {
      const from = nodes[i];
      // A vessel keeps most of its heading, so forks open at narrow angles.
      let back = from;
      for (let k = 0; k < 4 && back.parent >= 0; k++) back = nodes[back.parent];
      const along = Math.hypot(from.x - back.x, from.y - back.y) || 1;
      const pullLength = Math.hypot(px, py) || 1;
      const dx = px / pullLength + ((from.x - back.x) / along) * heading + (random() - 0.5) * 1.1;
      const dy = py / pullLength + ((from.y - back.y) / along) * heading + (random() - 0.5) * 1.1;
      const length = Math.hypot(dx, dy) || 1;
      nodes.push({ x: from.x + (dx / length) * STEP, y: from.y + (dy / length) * STEP, parent: i });
      file(nodes.length - 1);
    }
  }
}

function measure(nodes) {
  const children = nodes.map(() => []);
  nodes.forEach((n, i) => n.parent >= 0 && children[n.parent].push(i));
  for (let i = nodes.length - 1; i >= 0; i--) {
    nodes[i].flow = children[i].length ? children[i].reduce((s, c) => s + nodes[c].flow, 0.004) : 1;
  }
  for (const [i, n] of nodes.entries()) {
    n.length = i ? nodes[n.parent].length + Math.hypot(n.x - nodes[n.parent].x, n.y - nodes[n.parent].y) : 0;
  }
  return children;
}

// Follow the widest child from each fork, so that every branch is one stroke.
function strokes(nodes, children) {
  const out = [];
  const stack = children[0].map((c) => [0, c]);
  while (stack.length) {
    const [start, first] = stack.pop();
    const line = [start, first];
    for (let i = first; children[i].length;) {
      const [main, ...rest] = [...children[i]].sort((a, b) => nodes[b].flow - nodes[a].flow);
      rest.forEach((c) => stack.push([i, c]));
      line.push(main);
      i = main;
    }
    if (line.length < 5) continue;
    out.push(line);
  }
  return out;
}

function pack(nodes, lines, widest) {
  const top = Math.max(...nodes.slice(1).map((n) => n.flow)) ** (1 / 3);
  const longest = Math.max(...nodes.map((n) => n.length));
  // Soften the steps of the growth, keeping forks and tips in place.
  for (let pass = 0; pass < 6; pass++) {
    for (const line of lines) {
      for (let i = 1; i < line.length - 1; i++) {
        const [a, b, c] = [nodes[line[i - 1]], nodes[line[i]], nodes[line[i + 1]]];
        b.x += ((a.x + c.x) / 2 - b.x) * 0.5;
        b.y += ((a.y + c.y) / 2 - b.y) * 0.5;
      }
    }
  }
  return lines.map((line) => {
    const kept = line.filter((_, i) => i % 2 === 0 || i === 1 || i === line.length - 1);
    return kept.flatMap((i, at) => {
      const n = nodes[i];
      const flow = at === 0 ? nodes[line[1]].flow : n.flow;
      const width = (flow ** (1 / 3) / top) * widest;
      return [n.x * 1e4, n.y * 1e4, Math.max(width, 0.0011) * 1e5, (n.length / longest) * 255].map(Math.round);
    });
  });
}

const kinds = {
  veins: { wander: 0.009, widest: 0.021 },
  arteries: { wander: 0.006, widest: 0.0145 },
};
const result = { disc: DISC, fovea: FOVEA };
for (const [name, options] of Object.entries(kinds)) {
  const nodes = grow(ARCADES[name], options.wander);
  const lines = strokes(nodes, measure(nodes));
  result[name] = pack(nodes, lines, options.widest);
  console.log(name, nodes.length, 'nodes', lines.length, 'branches');
}
const json = JSON.stringify(result);
writeFileSync(new URL('../assets/data/retina.json', import.meta.url), json);
console.log((json.length / 1024).toFixed(0), 'KB');
