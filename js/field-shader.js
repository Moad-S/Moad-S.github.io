// Draws a picture as a field of vertical lines. Bright places push the lines
// sideways, places darker than their surroundings make them thick.

export const vertex = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

export const fragment = `#version 300 es
precision highp float;
out vec4 colour;

uniform vec2 uSize;      // field size in CSS pixels
uniform float uRatio;    // device pixels per CSS pixel
uniform float uTime;
uniform float uRise;     // 0 while the page opens, then 1
uniform float uGap;      // distance between lines
uniform vec3 uNowInk;
uniform vec3 uNowGround;
uniform vec3 uNowMark;
uniform vec3 uNextInk;
uniform vec3 uNextGround;
uniform vec3 uNextMark;
uniform vec4 uMarks;     // how dark a place must be for the mark: from and to, now and next
uniform sampler2D uPush; // how far the pointer has pushed each place
uniform sampler2D uNow;
uniform sampler2D uNext;
uniform float uTurn;     // 0 shows uNow, 1 shows uNext
uniform vec4 uNowFit;    // offset and scale from field to picture
uniform vec4 uNextFit;
uniform vec4 uNowLook;   // relief, ink from local shadow, ink from light, thinnest line
uniform vec4 uNextLook;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

float edge(vec2 uv) {
  vec2 near = smoothstep(vec2(0.0), vec2(0.09, 0.14), uv) * smoothstep(vec2(0.0), vec2(0.09, 0.14), 1.0 - uv);
  return near.x * near.y;
}

// x: how bright, softly. y: how much darker than its surroundings. z: how bright.
vec3 look(sampler2D picture, vec2 at, vec4 fit) {
  vec2 uv = at * fit.zw + fit.xy;
  float inside = edge(uv);
  uv = clamp(uv, 0.002, 0.998);
  float soft = textureLod(picture, uv, 3.4).r * 0.6 + textureLod(picture, uv, 4.6).r * 0.4;
  float near = textureLod(picture, uv, 1.6).r;
  float wide = textureLod(picture, uv, 6.2).r;
  return vec3(soft, clamp((wide - near) * 1.6, 0.0, 1.0), near) * inside;
}

void main() {
  vec2 p = gl_FragCoord.xy / uRatio;
  p.y = uSize.y - p.y;
  vec2 at = p / uSize;

  // The turn from one picture to the next sweeps across as a crease.
  float sweep = smoothstep(0.0, 1.0, (uTurn * 1.5 - at.x * 0.5));
  float crease = sin(sweep * 3.14159);
  vec3 now = look(uNow, at, uNowFit);
  vec3 next = look(uNext, at, uNextFit);
  float relief = mix(now.x * uNowLook.x, next.x * uNextLook.x, sweep);
  float dark = mix(now.y * uNowLook.y + now.z * uNowLook.z, next.y * uNextLook.y + next.z * uNextLook.z, sweep);
  float base = mix(uNowLook.w, uNextLook.w, sweep);

  vec2 q = p / 300.0;
  float swell = noise(q * vec2(1.0, 0.75) + vec2(uTime * 0.05, uTime * 0.09)) - 0.5;
  swell += 0.45 * (noise(q * vec2(2.1, 1.3) - vec2(uTime * 0.07, 0.0)) - 0.5);
  vec2 push = texture(uPush, at).rg;

  float shift = swell * 74.0 + relief - crease * 60.0 * (noise(q * 2.6 + 9.0) - 0.2) + push.x;
  float x = p.x - shift * uRise;
  float phase = x / uGap;
  float slope = max(length(vec2(dFdx(phase), dFdy(phase))), 1e-4);
  float away = abs(fract(phase) - 0.5) / slope;                 // device pixels from the nearest line
  float stretch = clamp(1.0 / (slope * uGap * uRatio), 0.25, 1.6);
  float weight = (base + min(dark, 1.05) * uGap * 0.92) * 0.5 * uRatio * mix(1.0, stretch, 0.5);
  weight *= mix(0.4, 1.0, uRise);
  float line = 1.0 - smoothstep(weight - 0.55, weight + 0.55, away);

  // Each line changes to the next colours on its own, as the turn reaches it.
  float own = smoothstep(0.4, 0.6, clamp(uTurn * 1.7 - (floor(phase) * uGap / uSize.x) * 0.7, 0.0, 1.0));
  vec3 nowLine = mix(uNowInk, uNowMark, smoothstep(uMarks.x, uMarks.y, dark));
  vec3 nextLine = mix(uNextInk, uNextMark, smoothstep(uMarks.z, uMarks.w, dark));
  colour = vec4(mix(mix(uNowGround, uNextGround, own), mix(nowLine, nextLine, own), line), 1.0);
}`;
