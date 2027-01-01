/**
 * 質感の反射層の作成と共有。
 *
 * @responsibility Shader を一つの WebGL の面で描き、同じ内容の層を一度だけ作って画像として貸す。背景と子は読まない。数と画素数に上限を持ち、使われない層と、手の空いた WebGL を手放す。
 * @trace ARCH-000003
 */
import { drawnEvent, type Shader } from "../../../contracts/materials.ts";

export type Wanted = {
  /** 登録の場所（UI・質感・Shader）。誤りの表示に使う。 */
  name: string;
  shader: Shader & { text: string };
  parameters: Readonly<Record<string, number>>;
  /** CSS の px の大きさと角丸。 */
  width: number;
  height: number;
  radius: number;
  /** CSS の 1px に当てる画素数。 */
  ratio: number;
};
/** 描けない理由。shader は登録した Shader の誤りで、ほかは環境の事情。 */
export type Trouble = "webgl" | "lost" | "limit" | "shader";
export type Made = { url: string } | { trouble: Trouble };
type Layer = {
  key: string;
  pixels: number;
  users: number;
  made: Promise<Made>;
  /** 描き始めた。 */
  begun?: true;
  done?: Made;
};
/** 一辺・一枚・使用中の合計・使われない層の合計の、画素数の上限と、使われない層の数。 */
const limits = {
  side: 8192,
  one: 16e6,
  using: 96e6,
  spare: 24e6,
  count: 64,
  /** 一度の画面の更新の前に、その場で描く画素数の合計。 */
  soon: 2e6,
  /** 続けて描く長さ（ミリ秒）。 */
  turn: 12,
  /** 手の空いた WebGL を手放すまでの時間。 */
  idle: 5000,
};
const vertex =
  "attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}";
type Painter = {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  programs: Map<string, WebGLProgram>;
  lost: boolean;
};
let painter: Painter | undefined,
  /** この環境では作れないと分かった。 */
  absent = false,
  rest: ReturnType<typeof setTimeout> | undefined;
const layers = new Map<string, Layer>(),
  revived = new Set<() => void>();
/** 失った WebGL が戻ったときの知らせ。 */
export function onRevived(tell: () => void): () => void {
  revived.add(tell);
  return () => revived.delete(tell);
}
function ready(): Painter | undefined {
  if (painter || absent) return painter;
  const canvas = document.createElement("canvas"),
    gl = canvas.getContext("webgl", {
      alpha: true,
      // Shader は、色に透明度を掛けずに返す。
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
    });
  if (!gl) {
    absent = true;
    return;
  }
  const own: Painter = { canvas, gl, programs: new Map(), lost: false };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  canvas.addEventListener("webglcontextlost", (e) => {
    // 自分で手放したものは、戻さない。
    if (painter !== own) return;
    e.preventDefault();
    own.lost = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    if (painter !== own) return;
    own.lost = false;
    release();
    for (const tell of [...revived]) tell();
  });
  painter = own;
  return own;
}
function release() {
  const own = painter;
  // 失っている間は、戻った知らせを受けるために残す。
  if (own?.lost) return;
  painter = undefined;
  own?.gl.getExtension("WEBGL_lose_context")?.loseContext();
}
/** 組み立てられない Shader。WebGL を作り直しても、試し直さない。 */
const broken = new Set<string>();
/** Shader を一度だけ組み立てる。誤りは、登録の場所と理由を示す。 */
function programOf(
  { gl, programs }: Painter,
  { name, shader }: Wanted,
): WebGLProgram | undefined {
  const kept = programs.get(shader.text);
  if (kept || broken.has(shader.text)) return kept;
  const program = gl.createProgram();
  if (!program) return;
  const notes: string[] = [];
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, shader.text],
  ] as const) {
    const part = gl.createShader(kind);
    if (!part) return;
    gl.shaderSource(part, text);
    gl.compileShader(part);
    notes.push(gl.getShaderInfoLog(part) ?? "");
    gl.attachShader(program, part);
    gl.deleteShader(part);
  }
  gl.bindAttribLocation(program, 0, "position");
  gl.linkProgram(program);
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  if (gl.isContextLost()) return;
  if (!linked) {
    broken.add(shader.text);
    console.error(
      `Shader を組み立てられない ${name}（${shader.source}）\n${[...notes, gl.getProgramInfoLog(program)].filter(Boolean).join("\n")}`,
    );
    return;
  }
  programs.set(shader.text, program);
  return program;
}
/** 共有の面へ描く。描けたら、画像にする前の面を返す。 */
function draw(
  x: Wanted,
  width: number,
  height: number,
): HTMLCanvasElement | { trouble: Trouble } {
  const own = ready();
  if (!own) return { trouble: "webgl" };
  const { gl, canvas } = own,
    lost = () => ({ trouble: "lost" }) as const;
  if (own.lost || gl.isContextLost()) return lost();
  const program = programOf(own, x);
  if (!program) return gl.isContextLost() ? lost() : { trouble: "shader" };
  canvas.width = width;
  canvas.height = height;
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL の処理で、React の Hook ではない
  gl.useProgram(program);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, width, height);
  for (const [name, from] of Object.entries(x.shader.uniforms)) {
    const to = gl.getUniformLocation(program, name);
    if (from === "geometry.rasterSize") gl.uniform2f(to, width, height);
    else if (from === "geometry.logicalSize")
      gl.uniform2f(to, x.width, x.height);
    else
      gl.uniform1f(
        to,
        from === "geometry.radius"
          ? x.radius
          : (x.parameters[from.slice("parameters.".length)] ?? 0),
      );
  }
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return gl.isContextLost() ? lost() : canvas;
}
const drawn = (x: Wanted, url: string): Made => {
  dispatchEvent(new CustomEvent(drawnEvent, { detail: x.name }));
  return { url };
};
/** 画像にする処理を待ち、その間も画面の応答を止めない。 */
async function paint(x: Wanted, width: number, height: number): Promise<Made> {
  const canvas = draw(x, width, height);
  if ("trouble" in canvas) return canvas;
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done));
  return blob ? drawn(x, URL.createObjectURL(blob)) : { trouble: "lost" };
}
/** この画面の更新の前に、その場で描いた画素数。 */
let spent = 0;
/** その場で描く。上限まで描いたあとは undefined を返し、待ち行列へ任せる。読み込みを待たずに示せるよう、画像は URL の中に持つ。 */
function paintNow(x: Wanted, width: number, height: number): Made | undefined {
  if (spent + width * height > limits.soon) return;
  if (!spent)
    requestAnimationFrame(() => {
      spent = 0;
    });
  spent += width * height;
  clearTimeout(rest);
  const canvas = draw(x, width, height);
  if (!busy) rest = setTimeout(release, limits.idle);
  return "trouble" in canvas ? canvas : drawn(x, canvas.toDataURL());
}
/** 使われない層を、古いものから手放す。 */
function trim() {
  const spare = [...layers.values()].filter((x) => !x.users);
  let pixels = spare.reduce((n, x) => n + x.pixels, 0),
    count = spare.length;
  for (const x of spare) {
    // 描き始めた層は、描き終えてから扱う。途中で捨てると、続けて切り替えるたびに描き直す。
    if (x.begun && !x.done) continue;
    const bad = !x.done || "trouble" in x.done;
    if (!bad && pixels <= limits.spare && count <= limits.count) continue;
    layers.delete(x.key);
    if (x.done && "url" in x.done) URL.revokeObjectURL(x.done.url);
    pixels -= x.pixels;
    count--;
  }
}
/** 待っている依頼を、画面の応答を止めない長さに区切って、まとめて描く。画像にする処理は描いた時点の写しに対して進むため、
 *  一枚ずつ待たず、同時に現れた面へ一度に敷く。区切るときに外枠が遅れて見えないよう、大きいものから描く。 */
const waiting: { pixels: number; run: () => Promise<void> }[] = [];
let busy = false;
async function work() {
  busy = true;
  // 同じ描画の中で続けて届く依頼を、そろえてから選ぶ。
  await null;
  for (;;) {
    const until = performance.now() + limits.turn,
      now: Promise<void>[] = [];
    waiting.sort((a, b) => a.pixels - b.pixels);
    do {
      const next = waiting.pop();
      if (!next) break;
      now.push(next.run());
    } while (performance.now() < until);
    if (!now.length) break;
    await Promise.all(now);
  }
  busy = false;
  rest = setTimeout(release, limits.idle);
}
function queued(x: Wanted, width: number, height: number, own: () => Layer) {
  clearTimeout(rest);
  return new Promise<Made>((done, fail) => {
    waiting.push({
      pixels: width * height,
      run: async () => {
        const layer = own();
        // 待つ間に使う所がなくなった層は描かない。
        if (!layer.users) return done({ trouble: "lost" });
        layer.begun = true;
        await paint(x, width, height).then(done, fail);
      },
    });
    if (!busy) void work();
  });
}
/** 層を借りる。できている結果は made で返し、まだなら後で tell へ渡す。free を呼ぶまで、画像は有効である。soon は、まだ何も示していない面で、次の表示に間に合うよう、その場で描く。 */
export function borrow(
  x: Wanted,
  soon: boolean,
  tell: (made: Made) => void,
): { made?: Made | undefined; free: () => void } {
  const width = Math.max(1, Math.round(x.width * x.ratio)),
    height = Math.max(1, Math.round(x.height * x.ratio)),
    pixels = width * height,
    key = JSON.stringify([
      x.shader.text,
      x.shader.uniforms,
      x.parameters,
      x.width,
      x.height,
      x.radius,
      width,
      height,
    ]),
    using = [...layers.values()].reduce(
      (n, l) => n + (l.users ? l.pixels : 0),
      0,
    );
  let layer = layers.get(key);
  if (
    Math.max(width, height) > limits.side ||
    pixels > limits.one ||
    (!layer?.users && using + pixels > limits.using)
  ) {
    return { made: { trouble: "limit" }, free: () => {} };
  }
  if (!layer) {
    const made = soon ? paintNow(x, width, height) : undefined,
      own: Layer = {
        key,
        pixels,
        users: 0,
        ...(made && { begun: true, done: made }),
        made: made
          ? Promise.resolve(made)
          : queued(x, width, height, () => own),
      };
    own.made.then((made) => {
      // 描き始める前に使う所がなくなり、一覧から外れた層。
      if (layers.get(key) !== own) return;
      own.done = made;
      trim();
    });
    layer = own;
  }
  // 使った順に並べ直す。
  layers.delete(key);
  layers.set(key, layer);
  layer.users++;
  const own = layer;
  let held = true;
  if (!own.done)
    own.made.then((made) => {
      if (held) tell(made);
    });
  return {
    made: own.done,
    free: () => {
      if (!held) return;
      held = false;
      own.users--;
      trim();
    },
  };
}
