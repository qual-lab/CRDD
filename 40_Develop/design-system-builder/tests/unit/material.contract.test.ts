/**
 * @packageDocumentation
 * @responsibility 質感（Material）の登録・値・Shader の誤りを、製品の定義と GPU なしで見つけ、場所と理由を示すことを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope contracts/materials
 * @boundary 同じプロセスの中だけ。ファイル・ブラウザーは使わない
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  checkMaterials,
  type Materials,
  type Shader,
  unfit,
  wrongMaterial,
  wrongShader,
} from "../../src/contracts/materials.ts";
import { wrong as wrongValue } from "../../src/contracts/token-types.ts";

const made = () => ({
  Frost: {
    parameters: {
      depth: { type: "number", required: true, min: 0, max: 1 },
      grain: { type: "number", default: 2 },
    },
    shaders: {
      haze: {
        target: "webgl",
        profile: "glsl-es-100",
        stage: "fragment",
        source: "Shaders/Frost.frag.glsl",
        uniforms: {
          uSize: "geometry.logicalSize",
          uDepth: "parameters.depth",
          uGrain: "parameters.grain",
        },
      },
    },
    techniques: [
      {
        requires: ["backdropBlur"],
        passes: [{ shader: "haze", output: "Overlay" }],
      },
    ],
    fallback: {
      output: "BaseSurface",
      tokens: [
        {
          part: "Background",
          property: "Fill",
          source: "Solid(Base.Ground.Sheet.Color)",
        },
      ],
    },
  },
});
// biome-ignore lint/suspicious/noExplicitAny: 誤った形を作るため
type Loose = any;
const check = (change: (m: Loose, all: Loose) => void = () => {}) => {
  const all = made() as Loose;
  change(all.Frost, all);
  checkMaterials(all, (why) => {
    throw Error(why);
  });
};
const sliced = () => ({
  mode: "NineSlice",
  referenceSize: { width: 120, height: 80 },
  inset: { from: "geometry.radius", offset: 2 },
});
describe("質感の登録", () => {
  test("正しい登録と、質感のない登録を受ける", () => {
    check();
    checkMaterials({}, (why) => assert.fail(why));
  });
  test("面の大きさへの合わせ方は、省略・そのまま・九分割を受ける", () => {
    for (const resize of [
      { mode: "Exact" },
      sliced(),
      { ...sliced(), minimumSize: { width: 1, height: 1 } },
      { ...sliced(), inset: { from: "geometry.radius", offset: 0 } },
    ])
      check((m) => {
        m.techniques[0].passes[0].resize = resize;
      });
  });
  for (const [name, resize, reason] of [
    ["知らない合わせ方", { mode: "Tile" }, /対応しない mode Tile/],
    ["形のない合わせ方", "NineSlice", /対応しない mode undefined/],
    [
      "そのままに大きさを添える",
      { mode: "Exact", referenceSize: { width: 9, height: 9 } },
      /定義にない項目 referenceSize/,
    ],
    [
      "九分割に知らない項目",
      { ...sliced(), repeat: true },
      /定義にない項目 repeat/,
    ],
    [
      "基準の大きさがない",
      { ...sliced(), referenceSize: undefined },
      /referenceSize は、正の/,
    ],
    [
      "基準の大きさが 0",
      { ...sliced(), referenceSize: { width: 0, height: 80 } },
      /referenceSize は、正の/,
    ],
    [
      "最小の大きさの片方だけ",
      { ...sliced(), minimumSize: { width: 10 } },
      /minimumSize は、正の/,
    ],
    [
      "四隅の元が角丸でない",
      { ...sliced(), inset: { from: "geometry.width", offset: 2 } },
      /inset は、from/,
    ],
    [
      "四隅の足し分が負",
      { ...sliced(), inset: { from: "geometry.radius", offset: -1 } },
      /offset は 0 以上の数 -1/,
    ],
    [
      "四隅が基準に収まらない",
      { ...sliced(), inset: { from: "geometry.radius", offset: 40 } },
      /referenceSize に収まらない/,
    ],
  ] as [string, unknown, RegExp][])
    test(`合わせ方の誤り：${name}`, () => {
      assert.throws(
        () =>
          check((m) => {
            m.techniques[0].passes[0].resize = resize;
          }),
        reason,
      );
    });
  for (const [name, change, reason] of [
    [
      "名前が小文字",
      (m, all) => {
        all.frost = m;
      },
      /materials\.frost 名前/,
    ],
    [
      "知らない項目",
      (m) => {
        m.update = ["Time"];
      },
      /Frost 定義にない項目 update/,
    ],
    [
      "必須と標準の両方",
      (m) => {
        m.parameters.depth.default = 1;
      },
      /depth required と default/,
    ],
    [
      "必須と標準のどちらもない",
      (m) => {
        delete m.parameters.grain.default;
      },
      /grain required と default/,
    ],
    [
      "標準が範囲外",
      (m) => {
        m.parameters.grain.max = 1;
      },
      /grain default が範囲外 2/,
    ],
    [
      "有限でない範囲",
      (m) => {
        m.parameters.depth.max = Number.POSITIVE_INFINITY;
      },
      /depth max が有限/,
    ],
    [
      "逆の範囲",
      (m) => {
        m.parameters.depth.min = 3;
      },
      /depth min が max より/,
    ],
    [
      "数でない型",
      (m) => {
        m.parameters.depth.type = "color";
      },
      /depth type は number/,
    ],
    [
      "対応しない描画先",
      (m) => {
        m.shaders.haze.target = "webgpu";
      },
      /haze 対応しない target webgpu/,
    ],
    [
      "対応しないプロファイル",
      (m) => {
        m.shaders.haze.profile = "glsl-es-300";
      },
      /haze 対応しない profile glsl-es-300/,
    ],
    [
      "対応しないステージ",
      (m) => {
        m.shaders.haze.stage = "vertex";
      },
      /haze 対応しない stage vertex/,
    ],
    [
      "登録のない値を渡す",
      (m) => {
        m.shaders.haze.uniforms.uDepth = "parameters.width";
      },
      /uDepth 渡せない値 parameters\.width/,
    ],
    [
      "渡せない情報を求める",
      (m) => {
        m.shaders.haze.uniforms.uTime = "time.now";
      },
      /uTime 渡せない値 time\.now/,
    ],
    [
      "使わない値",
      (m) => {
        m.parameters.spare = { type: "number", default: 0 };
      },
      /spare どの Shader にも/,
    ],
    [
      "使わない Shader",
      (m) => {
        m.shaders.spare = { ...m.shaders.haze };
      },
      /spare どの手順も/,
    ],
    [
      "知らない Shader",
      (m) => {
        m.techniques[0].passes[0].shader = "fog";
      },
      /techniques\[0\] 登録のない Shader fog/,
    ],
    [
      "対応しない出力",
      (m) => {
        m.techniques[0].passes[0].output = "Backdrop";
      },
      /対応しない output Backdrop/,
    ],
    [
      "複数回の描画",
      (m) => {
        m.techniques[0].passes.push(m.techniques[0].passes[0]);
      },
      /描けるのは一回/,
    ],
    [
      "知らない条件",
      (m) => {
        m.techniques[0].requires = ["refraction"];
      },
      /対応しない条件 refraction/,
    ],
    [
      "手順なし",
      (m) => {
        m.techniques = [];
      },
      /techniques は一つ以上/,
    ],
    [
      "基本面なし",
      (m) => {
        delete m.fallback;
      },
      /fallback がない/,
    ],
    [
      "基本面の塗りなし",
      (m) => {
        m.fallback.tokens[0].part = "Border";
      },
      /Background\.Fill がない/,
    ],
    [
      "基本面へ直書きの値",
      (m) => {
        m.fallback.tokens[0].source = "#000000";
      },
      /共通の役割の参照で書く/,
    ],
    [
      "基本面の別の属性",
      (m) => {
        m.fallback.tokens.push({
          part: "Container",
          property: "Width",
          source: "Base.A.Width",
        });
      },
      /決められない属性 Container\.Width/,
    ],
  ] as [string, (m: Loose, all: Loose) => void, RegExp][])
    test(`登録の誤り：${name}`, () => {
      assert.throws(() => check(change), reason);
    });
});
describe("質感の値", () => {
  const materials = {
    Frost: { ...made().Frost, owner: "UI-000901" },
  } as unknown as Materials;
  test("値の形の誤りを示し、質感なしは値を受けない", () => {
    assert.equal(wrongMaterial({ kind: "none" }), undefined);
    assert.equal(
      wrongMaterial({ kind: "Frost", parameters: { depth: 0 } }),
      undefined,
    );
    assert.match(
      wrongMaterial({ kind: "none", parameters: {} }) ?? "",
      /none は値を受けない/,
    );
    assert.match(wrongMaterial("Frost") ?? "", /形ではない/);
    assert.match(wrongMaterial({ kind: "frost" }) ?? "", /名前の書き方/);
    assert.match(
      wrongMaterial({ kind: "Frost", shader: "x" }) ?? "",
      /対応外の項目 shader/,
    );
    for (const depth of [Number.NaN, Number.POSITIVE_INFINITY, "1"])
      assert.match(
        wrongMaterial({ kind: "Frost", parameters: { depth } }) ?? "",
        /depth が有限の数/,
      );
    assert.ok(wrongValue("material", { kind: "frost" }));
  });
  test("登録に合わない値を、理由を分けて示す", () => {
    const of = (kind: string, parameters?: Record<string, number>) =>
      unfit({ kind, ...(parameters ? { parameters } : {}) }, materials);
    assert.equal(of("none"), undefined);
    assert.equal(of("Frost", { depth: 0 }), undefined);
    assert.equal(of("Frost", { depth: 1, grain: -5 }), undefined);
    assert.match(of("Fog") ?? "", /登録のない質感 Fog/);
    assert.match(of("constructor") ?? "", /登録のない質感/);
    assert.match(of("Frost") ?? "", /Frost の depth がない/);
    assert.match(
      of("Frost", { depth: 1, width: 1 }) ?? "",
      /Frost が受けない値 width/,
    );
    assert.match(
      of("Frost", { depth: 1.01 }) ?? "",
      /depth が範囲外 1\.01（0〜1）/,
    );
  });
});
describe("Shader の本文", () => {
  const shader = made().Frost.shaders.haze as unknown as Shader,
    head =
      "precision highp float;uniform vec2 uSize;uniform float uDepth,uGrain;",
    body = "void main(){gl_FragColor=vec4(uDepth*uGrain);}";
  test("登録と合う本文を受け、注釈の中は読まない", () => {
    assert.equal(wrongShader(head + body, shader), undefined);
    assert.equal(
      wrongShader(
        `// uniform float uOld;\n/* #version 300 es */${head}${body}`,
        shader,
      ),
      undefined,
    );
  });
  for (const [name, text, reason] of [
    ["版の指定", `#version 300 es\n${head}${body}`, /#version/],
    ["拡張の指定", `#extension GL_A : enable\n${head}${body}`, /#extension/],
    ["main なし", head, /main がない/],
    [
      "登録のない uniform",
      `${head}uniform float uTime;${body}`,
      /値を渡していない uniform uTime/,
    ],
    [
      "型の違い",
      head.replace("vec2 uSize", "float uSize") + body,
      /uSize の型が違う/,
    ],
    [
      "本文にない uniform",
      head.replace(",uGrain", "") + body,
      /本文にない uniform uGrain/,
    ],
  ] as [string, string, RegExp][])
    test(`本文の誤り：${name}`, () => {
      assert.match(wrongShader(text, shader) ?? "", reason);
    });
});
