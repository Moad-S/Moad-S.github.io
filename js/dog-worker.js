// Loads the detector once, then answers one photo at a time.
//
// The weights travel as 8-bit integers (7 MB instead of 29) with one scale per
// output channel, and are expanded back to 32-bit floats here. Binary files are
// kept as base64 text in .json, because some hosts refuse to serve raw binaries.

import * as ort from '../vendor/ort.wasm.min.mjs';

const at = (path) => new URL(`../${path}`, import.meta.url).href;
const SIZE = 640;
const CLASSES = 120;
const SURE = 0.25;
const OVERLAP = 0.45;

const FILES = {
  runtime: ['vendor/ort-wasm.json', 5066078],
  graph: ['assets/models/dog-graph.json', 622690],
  weights: ['assets/models/dog-weights.json', 9773534],
  scales: ['assets/models/dog-scales.json', 94094],
  about: ['assets/models/dog.json', 0],
};

let received = 0;
const expected = Object.values(FILES).reduce((sum, [, size]) => sum + size, 0);

async function download([path]) {
  const response = await fetch(at(path));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  const chunks = [];
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    postMessage({ loaded: Math.min(received / expected, 1) });
  }
  return JSON.parse(await new Blob(chunks).text());
}

function bytes(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const characters = atob(text);
  const result = new Uint8Array(characters.length);
  for (let i = 0; i < result.length; i++) result[i] = characters.charCodeAt(i);
  return result;
}

function expand(small, scales, tensors) {
  const integers = new Int8Array(small.buffer);
  const factors = new Float32Array(scales.buffer);
  const floats = new Float32Array(integers.length);
  let at = 0;
  let channel = 0;
  for (const [length, channels] of tensors) {
    const run = length / channels;
    for (let c = 0; c < channels; c++, channel++) {
      for (let i = 0; i < run; i++, at++) floats[at] = integers[at] * factors[channel];
    }
  }
  return new Uint8Array(floats.buffer);
}

async function load() {
  const files = await Promise.all(Object.values(FILES).map(download));
  const { tensors } = files.pop();
  const [runtime, graph, weights, scales] = files.map(bytes);

  // The runtime is stored gzipped because not every host compresses .wasm files.
  const unzipped = new Blob([runtime]).stream().pipeThrough(new DecompressionStream('gzip'));
  ort.env.wasm.wasmBinary = await new Response(unzipped).arrayBuffer();
  ort.env.wasm.wasmPaths = { mjs: at('vendor/ort-wasm-simd-threaded.mjs') };
  ort.env.wasm.numThreads = 1;
  return ort.InferenceSession.create(graph, {
    executionProviders: ['wasm'],
    externalData: [{ path: 'dog.weights', data: expand(weights, scales, tensors) }],
  });
}

function overlap(a, b) {
  const width = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const height = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const area = (box) => (box[2] - box[0]) * (box[3] - box[1]);
  return (width * height) / (area(a) + area(b) - width * height);
}

let session = null;

async function look(bitmap) {
  session ??= load();
  const model = await session;
  const began = performance.now();

  // Fit the photo in a grey square, as in training.
  const scale = SIZE / Math.max(bitmap.width, bitmap.height);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const left = Math.floor((SIZE - width) / 2);
  const top = Math.floor((SIZE - height) / 2);
  const context = new OffscreenCanvas(SIZE, SIZE).getContext('2d');
  context.fillStyle = 'rgb(114 114 114)';
  context.fillRect(0, 0, SIZE, SIZE);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, left, top, width, height);
  const pixels = context.getImageData(0, 0, SIZE, SIZE).data;
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0, plane = SIZE * SIZE; i < plane; i++) {
    for (let c = 0; c < 3; c++) input[c * plane + i] = pixels[i * 4 + c] / 255;
  }

  const { out } = await model.run({ images: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const values = out.data;
  const row = CLASSES + 5;
  const boxes = [];
  for (let at = 0; at < values.length; at += row) {
    if (values[at + 4] < 0.004) continue;
    let best = 0;
    for (let c = 0; c < CLASSES; c++) best = Math.max(best, values[at + 5 + c]);
    const share = best * values[at + 4];
    if (share < 0.004) continue;
    const [x, y, w, h] = values.subarray(at, at + 4);
    boxes.push({
      at,
      share,
      box: [(x - w / 2 - left) / width, (y - h / 2 - top) / height, (x + w / 2 - left) / width, (y + h / 2 - top) / height],
    });
  }
  boxes.sort((a, b) => b.share - a.share);

  const dogs = [];
  for (const { at, share, box } of boxes) {
    if (share < SURE || dogs.some((dog) => overlap(dog.box, box) > OVERLAP)) continue;
    const guesses = Array.from({ length: CLASSES }, (_, c) => [c, values[at + 5 + c] * values[at + 4]])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    dogs.push({ box, guesses });
  }
  return {
    size: [bitmap.width, bitmap.height],
    considered: boxes.slice(0, 48).map(({ box, share }) => [...box, share]),
    dogs,
    milliseconds: performance.now() - began,
  };
}

addEventListener('message', async ({ data: { id, bitmap } }) => {
  try {
    postMessage({ id, ...(await look(bitmap)) });
  } catch (error) {
    postMessage({ id, error: String(error) });
  }
});
