import { createStage, createStrands, placePoint, type Point, type Stage, type Strand } from "@/components/brand/strands/shapes";

type Rgb = readonly [number, number, number];

/** --color-stage. The canvas is opaque so that strands can add light to it. */
const BACKGROUND: Rgb = [6 / 255, 24 / 255, 43 / 255];
const COLORS: readonly Rgb[] = [[0.31, 0.61, 0.98], [0.78, 0.9, 1], [0.2, 0.76, 0.63]];
/** Two vertices each: strands times points times two must stay under 65,536. */
const POINTS = 180;
const BEAD_EVERY = 6;
const MAX_PIXEL_RATIO = 1.5;
/** Half the width of a ribbon in CSS pixels: a thin bright core inside a wide, faint glow. */
const HALF_WIDTH = 6;
/** Numbers per vertex: x and y change every frame; side, colour and alpha do not, except for beads. */
const PLACE_SIZE = 2;
const STYLE_SIZE = 5;

const VERTEX_SHADER = `
attribute vec2 position;
attribute float side;
attribute vec4 color;
uniform vec2 stage;
uniform float ratio;
uniform bool isBead;
varying float across;
varying vec4 tint;
void main() {
  gl_Position = vec4(position.x / stage.x * 2.0 - 1.0, 1.0 - position.y / stage.y * 2.0, 0.0, 1.0);
  gl_PointSize = isBead ? side * ratio : 1.0;
  across = side;
  tint = color;
}`;
const FRAGMENT_SHADER = `
precision mediump float;
uniform bool isBead;
varying float across;
varying vec4 tint;
void main() {
  float distance = isBead ? length(gl_PointCoord - 0.5) * 2.0 : abs(across);
  float falloff = max(0.0, 1.0 - distance);
  float light = isBead
    ? smoothstep(0.45, 0.3, distance) + 0.35 * falloff * falloff
    : smoothstep(0.24, 0.04, distance) + 0.09 * falloff * falloff;
  gl_FragColor = vec4(tint.rgb * tint.a * light, 1.0);
}`;

interface Frame {
  scene: number;
  time: number;
  /** 0 to 1: how far the strands have grown from their origin. */
  growth: number;
}

export interface StrandRenderer {
  resize: () => void;
  draw: (frame: Frame) => void;
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Two triangles between each pair of neighbouring points of every strand. */
function createIndices(strandCount: number): Uint16Array {
  const indices = new Uint16Array(strandCount * (POINTS - 1) * 6);
  let at = 0;
  for (let strand = 0; strand < strandCount; strand++) {
    for (let step = 0; step < POINTS - 1; step++) {
      const first = (strand * POINTS + step) * 2;
      indices.set([first, first + 1, first + 2, first + 1, first + 3, first + 2], at);
      at += 6;
    }
  }
  return indices;
}

/** The part of every ribbon that never changes: which edge a vertex is on, and its colour. */
function createRibbonStyles(strands: Strand[]): Float32Array {
  const styles = new Float32Array(strands.length * POINTS * 2 * STYLE_SIZE);
  for (let vertex = 0; vertex < strands.length * POINTS * 2; vertex++) {
    const strand = strands[Math.floor(vertex / (POINTS * 2))];
    if (!strand) continue;
    styles.set([vertex % 2 === 0 ? -1 : 1, ...getColor(strand), 0.14 + strand.r1 * 0.3], vertex * STYLE_SIZE);
  }
  return styles;
}

function getColor(strand: Strand): Rgb {
  return COLORS[strand.index % COLORS.length] ?? [1, 1, 1];
}

/** Draws glowing strands with WebGL. Returns null where that is unavailable: the page works without it. */
export function createStrandRenderer(canvas: HTMLCanvasElement, cross?: Stage["cross"]): StrandRenderer | null {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  const program = gl && createProgram(gl);
  if (!gl || !program) return null;

  const isBead = gl.getUniformLocation(program, "isBead");
  const ribbonPlaces = gl.createBuffer();
  const ribbonStyles = gl.createBuffer();
  const beadPlaces = gl.createBuffer();
  const beadStyles = gl.createBuffer();
  const point: Point = { x: 0, y: 0 };
  const xs = new Float32Array(POINTS);
  const ys = new Float32Array(POINTS);
  let stage = createStage(0, 0, cross);
  let strands: Strand[] = [];
  let places = new Float32Array();
  let beads = new Float32Array();
  let beadStyle = new Float32Array();
  let beadCount = 0;

  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(...BACKGROUND, 1);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  const position = gl.getAttribLocation(program, "position");
  const side = gl.getAttribLocation(program, "side");
  const color = gl.getAttribLocation(program, "color");
  for (const location of [position, side, color]) gl.enableVertexAttribArray(location);

  const fill = (buffer: WebGLBuffer | null, data: Float32Array, usage: number): void => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  };
  const bindPlaces = (buffer: WebGLBuffer | null): void => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(position, PLACE_SIZE, gl.FLOAT, false, 0, 0);
  };
  const bindStyles = (buffer: WebGLBuffer | null): void => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(side, 1, gl.FLOAT, false, STYLE_SIZE * 4, 0);
    gl.vertexAttribPointer(color, 4, gl.FLOAT, false, STYLE_SIZE * 4, 4);
  };

  const placeRibbon = (strand: Strand, { scene, time, growth }: Frame): void => {
    for (let step = 0; step < POINTS; step++) {
      placePoint(strand, (step / (POINTS - 1)) * growth, scene, time, stage, point);
      xs[step] = point.x;
      ys[step] = point.y;
    }
    let at = strand.index * POINTS * 2 * PLACE_SIZE;
    for (let step = 0; step < POINTS; step++) {
      const x = xs[step] ?? 0;
      const y = ys[step] ?? 0;
      const before = step === 0 ? 0 : step - 1;
      const after = step === POINTS - 1 ? step : step + 1;
      const dx = (xs[after] ?? 0) - (xs[before] ?? 0);
      const dy = (ys[after] ?? 0) - (ys[before] ?? 0);
      const scale = HALF_WIDTH / (Math.sqrt(dx * dx + dy * dy) || 1);
      places[at++] = x - dy * scale;
      places[at++] = y + dx * scale;
      places[at++] = x + dy * scale;
      places[at++] = y - dx * scale;
    }
  };

  const addBead = (strand: Strand, size: number, alpha: number): void => {
    beads.set([point.x, point.y], beadCount * PLACE_SIZE);
    beadStyle.set([size, ...getColor(strand), alpha], beadCount * STYLE_SIZE);
    beadCount++;
  };

  const placeBeads = (strand: Strand, { scene, time, growth }: Frame): void => {
    // In the first scene every thread ends in a point of light. `point` is still its last point.
    if (scene < 1) addBead(strand, 5 + strand.r3 * strand.r3 * 16, (1 - scene) * (0.5 + strand.r3 * 0.5));
    if (strand.index % BEAD_EVERY !== 0 || growth < 1) return;
    placePoint(strand, (time * 0.05 + strand.r1) % 1, scene, time, stage, point);
    addBead(strand, 9, 0.9);
  };

  return {
    resize() {
      const { clientWidth, clientHeight } = canvas;
      const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
      canvas.width = Math.round(clientWidth * ratio);
      canvas.height = Math.round(clientHeight * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(gl.getUniformLocation(program, "stage"), clientWidth, clientHeight);
      gl.uniform1f(gl.getUniformLocation(program, "ratio"), ratio);
      stage = createStage(clientWidth, clientHeight, cross);
      strands = createStrands(clientWidth < 768 ? 84 : 140);
      places = new Float32Array(strands.length * POINTS * 2 * PLACE_SIZE);
      beads = new Float32Array(strands.length * 2 * PLACE_SIZE);
      beadStyle = new Float32Array(strands.length * 2 * STYLE_SIZE);
      fill(ribbonStyles, createRibbonStyles(strands), gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, createIndices(strands.length), gl.STATIC_DRAW);
    },
    draw(frame) {
      if (stage.width === 0 || stage.height === 0) return;
      beadCount = 0;
      for (const strand of strands) {
        placeRibbon(strand, frame);
        placeBeads(strand, frame);
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1i(isBead, 0);
      fill(ribbonPlaces, places, gl.DYNAMIC_DRAW);
      bindPlaces(ribbonPlaces);
      bindStyles(ribbonStyles);
      gl.drawElements(gl.TRIANGLES, strands.length * (POINTS - 1) * 6, gl.UNSIGNED_SHORT, 0);
      gl.uniform1i(isBead, 1);
      fill(beadPlaces, beads, gl.DYNAMIC_DRAW);
      fill(beadStyles, beadStyle, gl.DYNAMIC_DRAW);
      bindPlaces(beadPlaces);
      bindStyles(beadStyles);
      gl.drawArrays(gl.POINTS, 0, beadCount);
    },
  };
}
