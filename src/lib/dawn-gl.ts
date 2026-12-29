import type { Light } from './dawn';

/**
 * The front page's light on the graphics card, for while it opens.
 *
 * `dither` in dawn.ts takes some tens of milliseconds over a large screen,
 * which is nothing once and too long for every frame. This is the same sum in
 * a shader: the exact colour from the same table, moved by up to a shade at
 * random, then rounded. The noise is thrown again for each frame.
 */

const VERTEX = `#version 300 es
void main() {
  // One triangle that covers the canvas.
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D table;
uniform vec2 middle;
uniform vec2 reach;
uniform float height;
uniform vec3 page;
uniform float strength;
uniform uint throwing;
out vec4 pixel;

// PCG3D (Jarzynski and Olano, 2020): three random numbers from three whole ones.
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}

void main() {
  vec2 from = (vec2(gl_FragCoord.x, height - gl_FragCoord.y) - middle) / reach;
  float distance = dot(from, from);
  if (distance >= 1.0) { pixel = vec4(0.0); return; }
  float last = float(textureSize(table, 0).x - 1);
  int step = int(distance * last);
  vec3 lit = mix(texelFetch(table, ivec2(step, 0), 0).rgb,
                 texelFetch(table, ivec2(step + 1, 0), 0).rgb, fract(distance * last));
  uvec3 dice = pcg(uvec3(gl_FragCoord.xy, throwing));
  vec3 noise = (vec3(dice >> 16u) - vec3(dice & 0xffffu)) / 65536.0;
  pixel = vec4(floor(mix(page, lit, strength) + noise + 0.5) / 255.0, 1.0);
}`;

export interface Painter {
  canvas: HTMLCanvasElement;
  /** The colours by squared distance, as `shades` gives them, and the page's own. */
  colours(table: Float32Array, page: number[]): void;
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
    throwing: at('throwing'),
  };
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  let throwing = 0;

  return {
    canvas,
    colours(table, page) {
      const count = table.length / 3;
      const texels = new Float32Array(count * 4);
      for (let i = 0; i < count; i += 1) texels.set(table.subarray(i * 3, i * 3 + 3), i * 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, count, 1, 0, gl.RGBA, gl.FLOAT, texels);
      gl.uniform3f(places.page, page[0], page[1], page[2]);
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
      gl.uniform1ui(places.throwing, (throwing += 1));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    release() {
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
