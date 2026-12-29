// The opening picture: four subjects my models look at, redrawn as lines.
// Eyes, dogs and coughs are short video loops. The digits are drawn here.

import { fragment, vertex } from './field-shader.js';
import { say, write } from './language.js';
import { clamp, reducedMotion, whileVisible } from './scroll.js';
import { channels, glaze } from './theme.js';

const STAY = 7000; // how long each subject stays, in milliseconds
const TURN = 1500; // how long the lines take to rearrange
const GRID = [64, 32]; // the pointer pushes a grid of springs

// focus: the part of the clip to keep in view, and how closely to look.
// look: relief, ink from local shadow, ink from light, thinnest line.
// glazes: ground, line, and the line where the picture is strongest. mark: from where to where.
const SUBJECTS = {
  eyes: { clip: 'assets/clips/eye.mp4', focus: [0.44, 0.5, 1.0], tall: [0.5, 0.5, 1.0], look: [58, 1.9, 0, 1.1], glazes: ['cobalt', 'milk', 'clay'], mark: [0.42, 0.75] },
  digits: { focus: [0.5, 0.5, 1.0], tall: [0.5, 0.5, 1.0], look: [52, 0, 0.95, 1.1], glazes: ['saffron', 'night', 'cobalt'], mark: [0.55, 0.9] },
  dogs: { clip: 'assets/clips/dog.mp4', focus: [0.45, 0.44, 1.12], tall: [0.47, 0.46, 1.0], look: [30, 0.3, 1.0, 1.1], glazes: ['rose', 'pine', 'clay'], mark: [2, 3] },
  coughs: { clip: 'assets/clips/cough.mp4', focus: [0.5, 0.48, 1.0], tall: [0.42, 0.42, 1.0], look: [66, 0, 1.0, 1.1], glazes: ['emerald', 'mint', 'saffron'], mark: [0.35, 0.8] },
};

// Pen strokes on a unit square.
const DIGITS = [
  [[0.33, 0.27], [0.41, 0.19], [0.53, 0.17], [0.64, 0.23], [0.67, 0.33], [0.61, 0.42], [0.49, 0.47], [0.61, 0.5], [0.69, 0.59], [0.68, 0.71], [0.58, 0.8], [0.45, 0.81], [0.33, 0.74]],
  [[0.3, 0.2], [0.68, 0.2], [0.58, 0.42], [0.48, 0.62], [0.42, 0.82]],
  [[0.62, 0.18], [0.46, 0.28], [0.36, 0.48], [0.35, 0.66], [0.44, 0.8], [0.58, 0.8], [0.66, 0.68], [0.6, 0.55], [0.47, 0.53], [0.37, 0.62]],
  [[0.33, 0.3], [0.42, 0.19], [0.56, 0.18], [0.65, 0.29], [0.6, 0.45], [0.46, 0.62], [0.34, 0.8], [0.68, 0.8]],
];

/** Draws one digit after another, bright on black, the way MNIST stores them. */
function createDigits() {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 412;
  const context = canvas.getContext('2d');
  const box = 412;
  return {
    source: canvas,
    draw(seconds) {
      const each = STAY / 1000 / 2.6;
      context.globalCompositeOperation = 'source-over';
      context.fillStyle = '#000';
      context.fillRect(0, 0, 960, 412);
      context.lineCap = context.lineJoin = 'round';
      context.lineWidth = 46;
      context.shadowColor = '#fff';
      context.shadowBlur = 14;
      [-1, 0, 1].forEach((place) => {
        const turn = seconds / each + (place + 1) * 0.28;
        const points = DIGITS[(Math.floor(turn) + place + 1) % DIGITS.length];
        const age = turn % 1;
        const reach = clamp(age / 0.45) * (points.length - 1);
        context.globalAlpha = clamp((1 - age) / 0.14);
        context.strokeStyle = '#fff';
        const at = (t) => {
          const i = Math.min(Math.floor(t), points.length - 2);
          return [0, 1].map((axis) => points[i][axis] + (points[i + 1][axis] - points[i][axis]) * (t - i));
        };
        const left = 480 - box / 2 + place * box * 0.68;
        context.beginPath();
        points.forEach((_, i) => {
          if (i > reach) return;
          const [x, y] = points[i];
          i ? context.lineTo(left + x * box, y * box) : context.moveTo(left + x * box, y * box);
        });
        const [x, y] = at(reach);
        context.lineTo(left + x * box, y * box);
        context.stroke();
      });
      context.globalAlpha = 1;
      return true;
    },
  };
}

function createClip(url) {
  const video = document.createElement('video');
  Object.assign(video, { src: url, muted: true, loop: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' });
  video.setAttribute('playsinline', '');
  let last = -1;
  return {
    source: video,
    video,
    draw() {
      if (video.readyState < 2 || (video.currentTime === last && last > 0)) return false;
      last = video.currentTime;
      return true;
    },
  };
}

function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('Line field:', gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const places = new Map();
  const place = (name) => places.get(name) ?? places.set(name, gl.getUniformLocation(program, name)).get(name);
  function texture(mipmaps) {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return made;
  }
  return {
    gl,
    texture,
    fill(target, source) {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    push(target, values) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, ...GRID, 0, gl.RG, gl.FLOAT, values);
    },
    use(unit, target) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, target);
    },
    set(name, value) {
      if (Array.isArray(value)) gl[`uniform${value.length}f`](place(name), ...value);
      else gl.uniform1f(place(name), value);
    },
    unit(name, value) { gl.uniform1i(place(name), value); },
  };
}

/** A grid of springs. The pointer drags the nearby ones along and they swing back. */
function createSprings() {
  const [columns, rows] = GRID;
  const offset = new Float32Array(columns * rows * 2);
  const speed = new Float32Array(columns * rows);
  let calm = true;
  return {
    offset,
    step(pointer, width, height) {
      const { x, y, dx } = pointer;
      const pushing = Math.abs(dx) > 0.2;
      if (calm && !pushing) return false;
      let most = 0;
      const reach = Math.min(190, width * 0.22);
      for (let row = 0, i = 0; row < rows; row++) {
        const py = ((row + 0.5) / rows) * height - y;
        for (let column = 0; column < columns; column++, i++) {
          if (pushing) {
            const px = ((column + 0.5) / columns) * width - x;
            const near = 1 - Math.hypot(px, py) / reach;
            if (near > 0) speed[i] += dx * near * near * 0.3;
          }
          speed[i] += -offset[i * 2] * 0.018;
          speed[i] *= 0.93;
          offset[i * 2] = clamp(offset[i * 2] + speed[i], -120, 120);
          most = Math.max(most, Math.abs(offset[i * 2]), Math.abs(speed[i]) * 8);
        }
      }
      calm = most < 0.05;
      return true;
    },
  };
}

export function startField(holder) {
  const canvas = holder.querySelector('canvas');
  const opening = holder.parentElement;
  const buttons = [...opening.querySelectorAll('[data-subject]')];
  const pause = document.querySelector('#field-pause');
  const renderer = createRenderer(canvas);
  if (!renderer) {
    holder.classList.add('is-still');
    pause.hidden = true;
    return;
  }

  const names = Object.keys(SUBJECTS);
  const subjects = names.map((name) => {
    const { clip, ...rest } = SUBJECTS[name];
    const colours = rest.glazes.map((colour) => channels(glaze(colour)).map((value) => value / 255));
    return { ...rest, colours, name, ...(clip ? createClip(clip) : createDigits()), texture: renderer.texture(true), ready: false };
  });
  const springs = createSprings();
  const pushed = renderer.texture(false);
  renderer.push(pushed, springs.offset);
  renderer.unit('uPush', 0);
  renderer.unit('uNow', 1);
  renderer.unit('uNext', 2);

  let now = 0;
  let next = 0;
  let turnBegan = -Infinity;
  let shownSince = 0;
  let visible = false;
  let running = !reducedMotion.matches;
  let clock = 3;
  let before = 0;
  let opened = 0;
  let width = 0;
  let height = 0;
  let ratio = 1;
  const pointer = { x: -999, y: -999, dx: 0, seen: false };

  function resize() {
    width = holder.clientWidth;
    height = holder.clientHeight;
    ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    renderer.gl.viewport(0, 0, canvas.width, canvas.height);
    renderer.set('uSize', [width, height]);
    renderer.set('uRatio', ratio);
    renderer.set('uGap', width < 700 ? 6.5 : clamp(width / 150, 7.5, 11));
  }

  /** Maps the field onto the clip so that the clip covers it, like object-fit: cover. */
  function fit({ focus, tall }) {
    const clip = 960 / 412;
    const field = width / height;
    let [x, y, zoom] = field > 1.15 ? focus : tall;
    // The wall hides the lower part. Move the picture into what is left, and
    // step back if less than most of it would show.
    const free = clamp((Number(holder.dataset.free) || height) / height, 0.4);
    const seen = (field > clip ? clip / field / zoom : 1 / zoom) * free;
    zoom *= clamp(seen / 0.82, 0.55);
    const across = field > clip ? 1 / zoom : field / clip / zoom;
    const down = field > clip ? clip / field / zoom : 1 / zoom;
    return [x - across / 2, y - down * free * 0.52, across, down];
  }

  function mark() {
    const { name } = subjects[next];
    buttons.forEach((button) => button.setAttribute('aria-pressed', button.dataset.subject === name));
    opening.dispatchEvent(new CustomEvent('subject', { detail: name }));
  }

  function go(index, time) {
    if (index === next) return;
    now = next;
    next = index;
    turnBegan = time;
    shownSince = time;
    mark();
  }

  function draw(time) {
    const elapsed = Math.min(50, time - before || 16);
    before = time;
    if (running) clock += elapsed / 1000;
    opened = reducedMotion.matches ? 1 : clamp(opened + elapsed / 2200);

    const turn = clamp((time - turnBegan) / (reducedMotion.matches ? 1 : TURN));
    const active = turn < 1 ? new Set([now, next]) : new Set([next]);
    subjects.forEach((subject, i) => {
      const { video } = subject;
      if (video) {
        const play = active.has(i) && running && visible;
        if (play && video.paused) video.play().catch(() => {});
        if (!play && !video.paused) video.pause();
      }
      if (!active.has(i) && subject.ready) return;
      if (subject.draw(clock)) {
        renderer.fill(subject.texture, subject.source);
        subject.ready = true;
      }
    });

    if (springs.step(pointer, width, height)) renderer.push(pushed, springs.offset);
    pointer.dx *= 0.6;

    renderer.use(0, pushed);
    renderer.use(1, subjects[now].texture);
    renderer.use(2, subjects[next].texture);
    const quiet = [0, 0, 0, 1.1];
    renderer.set('uNowFit', fit(subjects[now]));
    renderer.set('uNextFit', fit(subjects[next]));
    renderer.set('uNowLook', subjects[now].ready ? subjects[now].look : quiet);
    renderer.set('uNextLook', subjects[next].ready ? subjects[next].look : quiet);
    for (const [when, subject] of [['Now', subjects[now]], ['Next', subjects[next]]]) {
      ['Ground', 'Ink', 'Mark'].forEach((part, i) => renderer.set(`u${when}${part}`, subject.colours[i]));
    }
    renderer.set('uMarks', [...subjects[now].mark, ...subjects[next].mark]);
    renderer.set('uTurn', turn);
    renderer.set('uTime', clock);
    renderer.set('uRise', 1 - (1 - opened) ** 3);
    renderer.gl.drawArrays(renderer.gl.TRIANGLES, 0, 3);

    if (running && time - shownSince > STAY) go((next + 1) % subjects.length, time);
  }

  function loop(time) {
    if (!visible) return;
    draw(time);
    if (running || opened < 1 || pointer.seen) requestAnimationFrame(loop);
  }
  const wake = () => { if (visible) requestAnimationFrame(loop); };

  new ResizeObserver(() => { resize(); if (visible) draw(performance.now()); }).observe(holder);
  resize();
  mark();

  addEventListener('pointermove', ({ clientX, clientY }) => {
    if (reducedMotion.matches || !visible) return;
    const box = holder.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    if (pointer.x > -900) pointer.dx = clamp(pointer.dx + (x - pointer.x) * 0.5 + (y - pointer.y) * 0.12, -46, 46);
    pointer.x = x;
    pointer.y = y;
    if (!running && !pointer.seen) wake();
    pointer.seen = true;
  }, { passive: true });

  const choose = (name) => {
    shownSince = performance.now(); // a chosen picture gets its full time, even if it was already up
    go(names.indexOf(name), shownSince);
    if (!running) for (const delay of [30, 400, 1200]) setTimeout(wake, delay);
  };
  buttons.forEach((button) => button.addEventListener('click', () => choose(button.dataset.subject)));
  opening.addEventListener('choose', ({ detail }) => choose(detail));
  const showPause = () => write(pause, () => say(running ? 'pause' : 'play'));
  pause.addEventListener('click', () => {
    running = !running;
    pointer.seen = false;
    shownSince = performance.now();
    showPause();
    wake();
  });
  showPause();
  subjects.forEach(({ video }) => video?.addEventListener('loadeddata', () => { if (!running) wake(); }));

  whileVisible(holder, () => {
    if (visible) return;
    visible = true;
    before = performance.now();
    shownSince = before;
    requestAnimationFrame(loop);
  }, () => {
    visible = false;
    subjects.forEach(({ video }) => video?.pause());
  });
}
