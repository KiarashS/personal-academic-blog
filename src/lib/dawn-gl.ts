import type { Light } from './dawn';
import { RIM, STARTS, TILE, WHITE, grain } from './grain';

/**
 * The front page's light on the graphics card, for while it opens.
 *
 * `dither` in dawn.ts takes some tens of milliseconds over a large screen,
 * which is nothing once and too long for every frame. This is the same sum in
 * a shader: the exact colour from the same table, moved by the same grain, then
 * rounded. The grain stays where it is as the light moves under it, so nothing
 * shimmers, and the light at rest takes over from the last frame unseen.
 */

const VERTEX = `#version 300 es
void main() {
  // One triangle that covers the canvas.
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0);
}`;

/** Written out where it is used: as an array in the shader, WebKit read each entry as the first. */
const start = (i: number) => `ivec2(${STARTS[i].join(', ')})`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D table;
uniform sampler2D grain;
uniform float spread;
uniform vec2 middle;
uniform vec2 reach;
uniform float height;
uniform vec3 page;
uniform float strength;
out vec4 pixel;

// Down from the top left corner, as the light at rest is drawn.
float even(ivec2 start) {
  ivec2 at = ivec2(gl_FragCoord.x, height - gl_FragCoord.y) + start;
  return texelFetch(grain, at % ${TILE}, 0).r;
}

float peaked(ivec2 start) {
  float value = even(start);
  return sign(value) * (1.0 - sqrt(1.0 - 2.0 * abs(value)));
}

void main() {
  vec2 from = (vec2(gl_FragCoord.x, height - gl_FragCoord.y) - middle) / reach;
  float distance = dot(from, from);
  if (distance >= 1.0) { pixel = vec4(0.0); return; }
  float last = float(textureSize(table, 0).x - 1);
  int step = int(distance * last);
  vec3 lit = mix(texelFetch(table, ivec2(step, 0), 0).rgb,
                 texelFetch(table, ivec2(step + 1, 0), 0).rgb, fract(distance * last));
  vec3 exact = mix(page, lit, strength);
  float grown = spread * min(1.0, (1.0 - distance) * float(${RIM}));
  vec3 noise = vec3(even(${start(0)}), even(${start(2)}), even(${start(4)}))
    + vec3(peaked(${start(1)}), peaked(${start(3)}), peaked(${start(5)})) * min(vec3(grown), ${WHITE} - exact);
  pixel = vec4(floor(exact + noise + 0.5) / 255.0, 1.0);
}`;

export interface Painter {
  canvas: HTMLCanvasElement;
  /** The colours by squared distance, as `shades` gives them, the page's own, and the grain. */
  colours(table: Float32Array, page: number[], spread: number): void;
  /** One picture of the light, `strength` of the way from the page's colour to its own. */
  paint(light: Light, strength: number): void;
  release(): void;
}

/** Null where there is no graphics card to do it, and the gradient is left to open. */
export function createPainter(): Painter | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
  });
  const program = gl?.createProgram();
  if (!gl || !program) return null;

  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const places = {
    middle: at('middle'),
    reach: at('reach'),
    height: at('height'),
    page: at('page'),
    strength: at('strength'),
    spread: at('spread'),
  };
  const texture = (unit: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  };
  texture(1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, TILE, TILE, 0, gl.RED, gl.FLOAT, grain());
  gl.uniform1i(at('grain'), 1);
  // Last, so that it is the one `colours` fills.
  texture(0);

  return {
    canvas,
    colours(table, page, spread) {
      const count = table.length / 3;
      const texels = new Float32Array(count * 4);
      for (let i = 0; i < count; i += 1) texels.set(table.subarray(i * 3, i * 3 + 3), i * 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, count, 1, 0, gl.RGBA, gl.FLOAT, texels);
      gl.uniform3f(places.page, page[0], page[1], page[2]);
      gl.uniform1f(places.spread, spread);
    },
    paint({ width, height, middle, reach, scale }, strength) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform2f(places.middle, middle.x * scale, middle.y * scale);
      gl.uniform2f(places.reach, reach.x * scale, reach.y * scale);
      gl.uniform1f(places.height, height);
      gl.uniform1f(places.strength, strength);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    release() {
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
