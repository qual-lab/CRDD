/**
 * @packageDocumentation
 * @responsibility 共通の処理が、Web の描画・閲覧画面・見本・過去の生成物を読まず、探さず、存在も問わずに、同じ定義から同じデザイン情報を返すことを、新しいプロセスで確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 共通の TypeScript の関数と CLI の問い合わせ
 * @boundary 子プロセスとリポジトリ内の一時領域。実物の定義は読むだけで、変えるのは写しだけ
 */
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { ownerFile } from "../../../src/build/work-area.ts";
import { must } from "../../../src/contracts/must.ts";
import {
  area,
  builder,
  clean,
  cli,
  definitions,
  generate,
  release,
  repository,
  run,
} from "../../support/area.ts";
import { minimal, writeDefinitions } from "../../support/minimal.ts";
import {
  compare,
  type Described,
  explain,
  type Summary,
} from "../../support/summary.ts";
const workbench = "UI-000021",
  standard = "UI-000024",
  watch = pathToFileURL(join(builder, "tests/support/watch.ts")).href,
  query = join(builder, "tests/support/query.ts"),
  /** 共通の処理が作ってよい一時モジュール。接続・読み方・見本・描画先は含まない。 */
  modules = [
    "catalog.ts",
    "definitions.ts",
    "design.ts",
    "icons.ts",
    "materials.ts",
    "roles.ts",
    "sources.ts",
    "strings.ts",
  ];
type Relation = { id: string; kind: string; places: { part?: string }[] };
type Subject = {
  id: string;
  interface: Record<
    string,
    { properties: object; events: object; methods: Record<string, unknown> }
  >;
  structure?: {
    parts?: [string, string][];
    composition: object;
    methods: Record<string, Record<string, unknown>>;
  };
  drawing?: string;
  document?: Record<string, string>;
  relations: Relation[];
  placedBy?: { from: string }[];
  routes?: Record<string, { direct: boolean }>;
  usedBy?: string[];
  reaches: string[];
  views?: { id: string }[];
};
type Made = {
  list: { parts: string[]; environments: string[]; meanings: object };
  subjects: Record<string, Subject>;
  /** 全部の組の要約。実値は、検査を済ませて持ち帰らない。 */
  summaries: Record<string, Summary>;
  /** 欠けた値・経路の誤り・重複。 */
  flaws: string[];
  /** 選んだ組だけの実値。 */
  values: Record<string, Described & { inherits: { of: string }[] }>;
  tokens: Record<string, Record<string, { $type: string; $value: unknown }>>;
};
type Seen = { touched: string[]; written: string[] };
const data = <T>(file: string): T =>
  JSON.parse(readFileSync(file, "utf8")) as T;
let turn = 0;
/** 監視を先に読み込んだ新しいプロセスで動かす。 */
async function watched(args: readonly string[], at = area("watched")) {
  const file = join(at, `${++turn}.json`),
    r = await run(["--import", watch, ...args], { env: { DSB_WATCH: file } });
  return { ...r, ...data<Seen>(file) };
}
/** 実値を確かめる組。 */
const picked = [
  "Button.Primary crdd/default",
  "Button.Primary crdd/default narrow coarse",
  "Button.Danger crdd/default",
  "Frame.Base crdd/default",
  "Frame.Primary crdd/default",
];
/** 共通の関数だけで、すべての情報を読む。keys は、実値で受け取る組。 */
async function ask(
  from: string,
  ui: string,
  keys: readonly string[] = picked,
): Promise<Made> {
  const at = area(`ask-${++turn}`),
    out = join(at, "made.json"),
    r = await watched([query, from, ui, join(at, "work"), out, ...keys], at);
  assert.equal(r.code, 0, r.error);
  assert.deepEqual(r.touched, []);
  assert.deepEqual(
    [...new Set(r.written.map((f) => basename(f)))]
      .filter((f) => f !== "made.json")
      .sort(),
    modules,
  );
  const made = data<Made>(out);
  release(at);
  assert.deepEqual(made.flaws.slice(0, 20), []);
  return made;
}
/** 二つの問い合わせの値がすべて同じこと。違えば、違う組だけを実値で読み直し、属性ごとの期待値と実値を示す。 */
async function sameValues(
  [expected, a]: readonly [Made, string],
  [actual, b]: readonly [Made, string],
  ui: string,
): Promise<void> {
  const found = compare(expected.summaries, actual.summaries);
  if (!found.length) return;
  const keys = found.slice(0, 3).map((d) => d.key),
    [x, y] = await Promise.all([ask(a, ui, keys), ask(b, ui, keys)]);
  assert.fail(
    [
      `値の違う組 ${found.length} 件`,
      ...found.slice(0, 20).map((d) => `${d.key}：${d.kinds.join("・")}`),
      ...keys.flatMap((k) => {
        const [p, q] = [x.values[k], y.values[k]];
        return p && q ? explain(k, p, q).slice(0, 20) : [];
      }),
    ].join("\n"),
  );
}
/** 実物の定義の写し。見本・試作を入れないこともできる。 */
function copied(name: string, samples: boolean): string {
  const root = area(name);
  cpSync(definitions, join(root, "04_UI/Definitions"), {
    recursive: true,
    filter: (f) =>
      samples ||
      !(
        /[\\/](?:Samples|Trials)$/.test(f) ||
        (/\.(?:tsx|css)$/.test(f) && statSync(f).isFile())
      ),
  });
  return root;
}
const from = (root: string) => join(root, "04_UI/Definitions");
function edit(root: string, file: string, a: string, b: string): void {
  const at = join(from(root), file),
    s = readFileSync(at, "utf8");
  assert.equal(s.split(a).length, 2, `${file} ${a}`);
  writeFileSync(at, s.replace(a, b));
}
const heightOf = (m: Made, key: string) =>
  must(
    must(m.values[key]).attributes.find((a) => a.path === "Container.Height"),
  ).value;
/** 二つの結果で中身の違う項目。順序の違いも違いとして数える。 */
const changed = (a: object, b: object): string[] =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (k) =>
      JSON.stringify((a as Record<string, unknown>)[k]) !==
      JSON.stringify((b as Record<string, unknown>)[k]),
  );
describe("共通の処理は Web に依存しない", { concurrency: false }, () => {
  const normal: Record<string, Made> = {};
  before(async () => {
    [normal[workbench], normal[standard]] = await Promise.all([
      ask(definitions, workbench),
      ask(definitions, standard),
    ]);
  });
  after(clean);
  const made = (ui: string) => must(normal[ui]);
  test("監視は、読込・読取り・探索・存在の照会のどれも見つけ、握りつぶしても成功にしない", async () => {
    const at = area("probe"),
      web = join(builder, "src/renderers/web"),
      say = JSON.stringify,
      cases = {
        読込: `await import(${say(pathToFileURL(join(builder, "src/renderers/web/connect.ts")).href)})`,
        読取り: `fs.readFileSync(${say(join(web, "css.ts"))})`,
        非同期の読取り: `await readFile(${say(join(web, "region.tsx"))})`,
        存在の照会: `existsSync(${say(web)})`,
        状態の照会: `fs.statSync(${say(join(web, "index.ts"))},{throwIfNoEntry:false})`,
        探索: `fs.readdirSync(${say(web)})`,
        再帰の探索: `fs.readdirSync(${say(definitions)},{recursive:true})`,
        見本: `existsSync(${say(join(definitions, "CMP-000005/Samples/sample.json"))})`,
        過去の生成物: `existsSync(${say(join(repository, "04_UI/Design_System/index.html"))})`,
        閲覧画面: `existsSync(${say(join(builder, "src/viewer/viewer.css"))})`,
        描画の道具: "await import('vite')",
        React: "await import('react')",
      };
    for (const [name, body] of Object.entries(cases)) {
      const file = join(at, `${++turn}.mjs`);
      writeFileSync(
        file,
        `import fs,{existsSync} from 'node:fs'\nimport {readFile} from 'node:fs/promises'\nvoid existsSync;void readFile\ntry{${body}}catch{}\n`,
      );
      const r = await watched([file], at);
      assert.equal(r.code, 99, name);
      assert.equal(r.touched.length, 1, name);
    }
    // 生成は Web の側の処理のため、同じ監視で止まる。
    const built = await watched(
      [cli, "build", "--root", repository, "--out", join(at, "out")],
      at,
    );
    assert.notEqual(built.code, 0);
    assert.ok(built.touched.length);
  });
  test("CLI の問い合わせは、Web の側へ触れずに、共通の関数と同じ情報を返す", async () => {
    const command = (task: string, ...rest: string[]) =>
        watched([cli, task, "--root", repository, "--ui", ...rest]),
      told = async (...rest: string[]) => {
        const r = await command("describe", ...rest);
        assert.equal(r.code, 0, r.error);
        assert.deepEqual(r.touched, [], rest.join(" "));
        assert.deepEqual(
          [...new Set(r.written.map((f) => basename(f)))]
            // 作業領域の持ち主の記録。
            .filter((f) => f !== ownerFile)
            .sort(),
          modules,
        );
        return JSON.parse(r.out) as unknown;
      };
    assert.deepEqual(await told(standard), made(standard).list);
    assert.deepEqual(await told(workbench), made(workbench).list);
    assert.deepEqual(
      await told(
        workbench,
        "Button.Primary",
        "crdd/default",
        "narrow",
        "coarse",
      ),
      {
        ...made(workbench).values["Button.Primary crdd/default narrow coarse"],
        // 定義書の説明は、定義の単位で同じものを添える。
        document: must(made(workbench).subjects["CMP-000005"]).document,
      },
    );
    for (const id of ["CMP-000005", "UDC-000001", workbench, "SCR-000021"])
      assert.deepEqual(
        await told(workbench, id),
        made(workbench).subjects[id],
        id,
      );
  });
  test("全テーマ・4つの条件・全 Variant で値が欠けず、参照の経路と継承・構成・利用関係を読める", () => {
    for (const ui of [workbench, standard]) {
      // 値の欠け・経路の誤り・重複は、すべての組の実値を ask が確かめている。
      const { list, summaries, subjects } = made(ui);
      assert.deepEqual(
        Object.keys(summaries).sort(),
        list.parts
          .flatMap((p) =>
            list.environments.flatMap((e) =>
              ["", " narrow", " coarse", " narrow coarse"].map(
                (c) => `${p} ${e}${c}`,
              ),
            ),
          )
          .sort(),
      );
      for (const s of Object.values(subjects)) {
        assert.ok(Object.keys(s.interface).length, s.id);
        assert.ok(s.structure, s.id);
      }
    }
    const { values, subjects } = made(workbench);
    // 標準の操作高と、狭い幅で指の操作のときの操作高。
    assert.deepEqual(
      ["", " narrow coarse"].map((c) =>
        heightOf(made(workbench), `Button.Primary crdd/default${c}`),
      ),
      [
        { value: 36, unit: "px" },
        { value: 44, unit: "px" },
      ],
    );
    // 枠だけの Frame.Base、それを受け継ぐ Primary と Button、同じ部品の中の Variant の継承。
    const own = (key: string) =>
        new Set(
          must(values[`${key} crdd/default`]).attributes.map((a) => a.path),
        ),
      base = own("Frame.Base");
    assert.ok(base.has("Container.Rotate") && !base.has("Background.Fill"));
    for (const key of ["Frame.Primary", "Button.Primary", "Button.Danger"])
      assert.deepEqual(
        [...base].filter((p) => !own(key).has(p)),
        [],
        key,
      );
    assert.deepEqual(must(values["Button.Primary crdd/default"]).inherits, [
      { of: "Frame.Base" },
    ]);
    // 層を重ねた塗りは、CSS ではなく、下からの層の並びとして読める。
    const grounds = Object.values(made(workbench).tokens).map(
      (t) => must(t["Semantic.Base.Structural.Canvas.Fill"]).$value,
    );
    assert.ok(
      grounds.some(
        (g) =>
          Array.isArray(g) &&
          g.length > 1 &&
          g[0].kind === "solid" &&
          g.slice(1).every((x) => Array.isArray(x.stops)),
      ),
    );
    // 動きの定義は、描画がなくても、対象・時間・出入りの値として読める。
    for (const path of [
      "Motion.Target",
      "Motion.Duration",
      "Motion.Easing",
      "Presence.Opacity",
    ])
      assert.ok(base.has(path), path);
    // どの部品も、配置と公開入力の渡し方を返す。
    const card = must(subjects["UDC-000006"]);
    assert.deepEqual(must(card.structure?.parts).at(-1), [
      "Card",
      "Container.Card",
    ]);
    assert.ok(!must(card.views).some((v) => v.id === "SCR-000021"));
    const button = must(subjects["CMP-000005"]);
    assert.ok(must(button.structure?.parts).length);
    for (const name of ["expanded", "label"])
      assert.ok(name in must(button.interface.Button).properties, name);
    // UI が画面を置く向きと条件、画面から部品への経路。
    const screen = must(subjects["SCR-000021"]);
    assert.deepEqual(
      screen.placedBy?.map((p) => p.from),
      [workbench],
    );
    assert.ok(must(subjects[workbench]).relations.length);
    assert.deepEqual(must(screen.structure).methods.unsaved, {
      public: true,
      returns: "boolean",
      note: "離れると失う入力があるか",
      run: "SCR-000021#unsaved",
    });
    // 定義は、ほかの定義の内部の計算を取り込まない。
    assert.deepEqual(
      Object.values(subjects).flatMap((x) =>
        x.relations.filter((r) => r.kind === "share").map((r) => [x.id, r.id]),
      ),
      [],
    );
  });
  test("見本がなくても、見本だけを変えても、同じ情報を返す", async () => {
    const bare = copied("bare", false),
      whole = copied("whole", true);
    assert.ok(!existsSync(join(from(bare), "CMP-000005/Samples")));
    rmSync(join(from(whole), "CMP-000005/Samples"), { recursive: true });
    const [a, b, c] = await Promise.all([
      ask(from(bare), workbench),
      ask(from(whole), workbench),
      ask(from(bare), standard),
    ]);
    for (const [got, root, ui] of [
      [a, bare, workbench],
      [b, whole, workbench],
      [c, bare, standard],
    ] as const) {
      await sameValues([made(ui), definitions], [got, from(root)], ui);
      assert.deepEqual(changed(got, made(ui)), []);
    }
    // 見本の欠落は、それを使う生成だけが見つける。
    const absent = await generate(bare, ["--ui", workbench]);
    assert.notEqual(absent.code, 0);
    const unlisted = await generate(whole, ["--ui", workbench]);
    assert.notEqual(unlisted.code, 0);
    assert.match(
      unlisted.error,
      /JSON を読めない .*CMP-000005[\\/]Samples[\\/]sample\.json/,
    );
  });
  test("Token・継承・配置を変えると、対応する情報だけが変わる", async () => {
    const root = copied("design", false),
      height = 'attr("Container","Height","Base.Interactive.Control.Height"),';
    edit(
      root,
      "CMP-000005/definition.ts",
      height,
      height.replace(/"Base[^"]*"/, '"Value.50px"'),
    );
    const token = await ask(from(root), workbench);
    assert.deepEqual(heightOf(token, "Button.Primary crdd/default"), {
      value: 50,
      unit: "px",
    });
    assert.deepEqual(changed(token.subjects, made(workbench).subjects), []);
    const moved = compare(made(workbench).summaries, token.summaries).map(
      (d) => d.key,
    );
    assert.ok(moved.some((k) => k.startsWith("Button.Toggle ")));
    assert.ok(!moved.some((k) => /^(?:IconButton|Text|Frame)\./.test(k)));
    edit(
      root,
      "CMP-000005/definition.ts",
      height.replace(/"Base[^"]*"/, '"Value.50px"'),
      height,
    );
    edit(
      root,
      "CMP-000005/definition.ts",
      "'Secondary, Danger, Toggle':{extends:{from:'Primary',parts:['Container','@Frame.Base'],",
      "'Secondary, Danger, Toggle':{extends:{from:'Primary',parts:['Container'],",
    );
    edit(
      root,
      "UDC-000006/definition.ts",
      "   {part:'Identifier',of:'Identifier.Primary',",
      "   {part:'Mark',of:'Badge.Dot',children:[{value:'印'}]},\n   {part:'Identifier',of:'Identifier.Primary',",
    );
    const next = await ask(from(root), workbench),
      paths = (m: Made, key: string) =>
        must(m.values[key]).attributes.map((a) => a.path);
    assert.ok(
      paths(made(workbench), "Button.Danger crdd/default").includes(
        "Motion.Target",
      ),
    );
    assert.ok(
      !paths(next, "Button.Danger crdd/default").includes("Motion.Target"),
    );
    assert.ok(
      paths(next, "Button.Primary crdd/default").includes("Motion.Target"),
    );
    const badge = must(
      Object.values(next.subjects).find((s) => s.interface.Badge),
    );
    assert.deepEqual(must(next.subjects["UDC-000006"]?.structure?.parts)[0], [
      "Mark",
      "Badge.Dot",
    ]);
    assert.ok(must(badge.usedBy).includes("UDC-000006"));
    assert.ok(must(badge.reaches).includes("UDC-000006"));
  });
  test("定義が見本・別のファイルを取り込むと、直接・経由・動的のどれでも、所有者とファイルを示して止まる", async () => {
    const at = "CMP-000903/definition.ts",
      secret = "export const secret='x'\n";
    for (const [k, line, more, expected] of [
      [
        "見本",
        "import {secret} from './Samples/secret.ts'",
        {},
        /値として取り込めない.*definition\.ts → \.\/Samples\/secret\.ts/,
      ],
      [
        "動的",
        "const {secret}=await import('./Samples/secret.ts')",
        {},
        /動的に取り込めない.*definition\.ts/,
      ],
      [
        "経由",
        "import {secret} from './calc.ts'",
        {
          "CMP-000903/calc.ts": "export {secret} from './Samples/secret.ts'\n",
        },
        /設計の定義は definition\.ts だけに書く[\s\S]*CMP-000903\/calc\.ts/,
      ],
    ] as const) {
      const root = area(`cross-${++turn}`),
        list = minimal();
      writeDefinitions(root, {
        ...list,
        ...more,
        [at]: `${line}\nvoid secret\n${must(list[at])}`,
        "CMP-000903/Samples/secret.ts": secret,
      });
      const r = await run([
        cli,
        "describe",
        "--root",
        root,
        "--ui",
        "UI-000901",
        "CMP-000903",
      ]);
      assert.notEqual(r.code, 0, k);
      assert.match(r.error, expected, k);
    }
  });
});
