/**
 * @packageDocumentation
 * @responsibility 正式な定義の構成が、データだけで表せること、計算を実行せずに利用関係を集められること、生成した描画が定義の計算を直接読むことを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 正式な CMP・UDC・UI・SCR の構成と、生成した描画
 * @boundary リポジトリ内の一時領域と子プロセス
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  area,
  builder,
  built,
  clean,
  definitions,
  generate,
  run,
  walk,
} from "../../support/area.ts";
import { child, minimal, writeDefinitions } from "../../support/minimal.ts";
import { load, product } from "../../support/official.ts";
import {
  compositionsOf,
  placeable,
} from "../../../src/registry/compositions.ts";
import { must } from "../../../src/contracts/must.ts";
import { plan, subjectOf } from "../../../src/contracts/placement.ts";
import { relationsOf } from "../../../src/contracts/relations.ts";
import { structureOf, subjectFrom } from "../../../src/contracts/portable.ts";

const read = (f: string) => readFileSync(f, "utf8"),
  { logical } = await load("generator/design"),
  entry = placeable(product, logical.definitions),
  /** 構成を持つすべての定義。 */
  subjects = compositionsOf(product, logical.definitions).map(
    (x) => [x.id, x.subject] as const,
  );
const bazaar = {
  id: "UI-000902",
  namespace: "Bazaar",
  udc: "UDC-000901",
  key: "Placard",
  scr: "SCR-000901",
};
before(() => assert.ok(subjects.length > 10));
after(() => clean());
test("正式な構成はすべて JSON で表せ、戻しても配置・条件・順番・操作・計算の参照が同じになる", () => {
  for (const [id, s] of subjects) {
    const data = JSON.parse(JSON.stringify(structureOf(id, s))),
      a = plan(s, entry),
      // 戻した側の計算は、呼ぶと必ず止まる。検査は関数を実行しない。
      b = plan(subjectFrom(data), entry);
    assert.deepEqual(b.placements, a.placements, id);
    assert.deepEqual(b.called, a.called, id);
    assert.deepEqual(structureOf(id, subjectFrom(data)), data, id);
  }
});
test("表示用の計算は、定義の中の一か所だけにあり、旧い方式が残っていない", () => {
  const old = walk(definitions).filter(
    (f) =>
      !/[\\/]Trials[\\/]/.test(f) &&
      (/[\\/]logic\.ts$/.test(f) ||
        (/\.tsx?$/.test(f) &&
          /from ['"][^'"]*\/logic(?:\.ts)?['"]/.test(read(f)))),
  );
  assert.deepEqual(old, []);
  for (const [id, s] of subjects)
    for (const k of Object.keys(s.computed ?? {}))
      assert.ok(
        !Object.hasOwn(s.values ?? {}, k) && !Object.hasOwn(s.inputs ?? {}, k),
        `${id} ${k}`,
      );
});
test("計算を一つ変えると描画の束だけに反映され、束に定義の構成と Builder の処理が入らない", async () => {
  const root = area("computed"),
    other = area("computed-next"),
    files = { ...minimal(), ...child(bazaar) },
    at = `${bazaar.udc}/definition.ts`;
  writeDefinitions(root, files);
  const next = files[at]?.replace(".trim()", ".trim()+'〆'") ?? "";
  assert.notEqual(next, files[at]);
  writeDefinitions(other, { ...files, [at]: next });
  const [a, b] = await Promise.all([built(root), built(other)]),
    js = (out: string) => read(join(out, "Products/Bazaar/system.js")),
    application = read(join(a, "Products/Bazaar/application.js")),
    screen = read(join(a, "Screens/SCR-000901/SCR-000901.js"));
  assert.ok(!js(a).includes("〆") && js(b).includes("〆"));
  assert.equal(
    read(join(a, "Products/Bazaar/system.css")),
    read(join(b, "Products/Bazaar/system.css")),
  );
  // 画面の描画は、製品に一つのアプリケーションの束だけが持つ。
  assert.ok(application.includes("の棚") && !screen.includes("の棚"));
  for (const body of [js(a), application, screen])
    assert.doesNotMatch(
      body,
      /\$:\s*[`"'](?:bind|event|choose|present)|構成が不正|node:fs/,
    );
});
describe("定義の書き間違い", { concurrency: 4 }, () => {
  for (const [name, from, to, expected] of [
    [
      "以前の書き方の項目",
      "styles:{",
      "computed:{},styles:{",
      /定義にない項目 Placard computed（→ properties の get）/,
    ],
    [
      "関数ではない算出値",
      "get:({label}:Scope)=>(label??'').trim()",
      "get:'固定'",
      /算出値は、関数か宣言式で書く Placard の properties\.shown/,
    ],
    [
      "算出値の循環",
      "({label}:Scope)=>(label??'').trim()},rows:{type:'Order[]',get:({items}",
      "({count}:Scope)=>count},count:{type:'text',get:({shown}:Scope)=>shown},rows:{type:'Order[]',get:({items}",
      /算出値の循環 UDC-000901 shown → count → shown/,
    ],
    [
      "算出値から更新関数を読む書き方",
      "get:({label}:Scope)",
      "get:({label,setFolded}:Scope)",
      /算出値は、更新関数・処理・通知を読めない UDC-000901 shown → setFolded/,
    ],
    [
      "関数が読む、定義にない値",
      "fold({setFolded}",
      "fold({setFolded,lost}",
      /関数が読む値がない UDC-000901 fold → lost/,
    ],
    [
      "型を書いていない算出値を関数から読む書き方",
      /type:'Order\[\]',(get:[\s\S]*?)fold\(\{setFolded\}/,
      "$1fold({setFolded,rows}",
      /型を書いていない算出値は、関数から読めない UDC-000901 fold → rows/,
    ],
    [
      "初期値のない状態",
      "state:true,default:false",
      "state:true",
      /初期値がない（default か initial） Placard の properties\.folded/,
    ],
    [
      "入力と通知の名前の衝突",
      "events:{",
      "events:{label:{},",
      /同じ名前が二つある Placard label（properties・events）/,
    ],
    [
      "配置の名前の重複",
      "part:'Aside'",
      "part:'Caption'",
      /配置の名前が二つある Placard Caption/,
    ],
    [
      "定義にない算出値の参照",
      "bind('shown')",
      "bind('shwon')",
      /UDC-000901\/definition\.ts：[\s\S]*shwon/,
    ],
    [
      "計算が読まない未接続の入力",
      "properties:{label:'text?',",
      "properties:{label:'text?',spare:'text?',",
      /UDC-000901：未接続の入力・操作 spare/,
    ],
  ] as const)
    test(`${name}は、所有者を示して止まる`, async () => {
      const root = area(
          `bad-${[...name].map((c) => c.charCodeAt(0).toString(36)).join("")}`,
        ),
        files = { ...minimal(), ...child(bazaar) },
        at = `${bazaar.udc}/definition.ts`,
        body = files[at]?.replace(from, to) ?? "";
      assert.notEqual(body, files[at]);
      writeDefinitions(root, { ...files, [at]: body });
      const r = await generate(root);
      assert.equal(r.code, 1);
      assert.match(r.error, expected);
    });
});
test("使っていない値・処理は生成を止めず、所有者と名前を示して知らせる。中の誤りは今までどおり止まる", async () => {
  // 以前は止めていた。使っていないことは描画と型を壊さず、公開していない処理の候補として知らせれば足りる。
  const files = { ...minimal(), ...child(bazaar) },
    at = `${bazaar.udc}/definition.ts`,
    edited = (text: string) => {
      const body = files[at]?.replace("methods:{", `methods:{${text},`) ?? "";
      assert.notEqual(body, files[at]);
      return body;
    },
    root = area("unused"),
    wrong = area("unused-wrong");
  writeDefinitions(root, {
    ...files,
    [at]: edited("lost({setFolded}:Methods){setFolded(true)}"),
  });
  writeDefinitions(wrong, {
    ...files,
    [at]: edited("lost({setFolded,gone}:Methods){setFolded(gone)}"),
  });
  const [ok, no] = await Promise.all([generate(root), generate(wrong)]);
  assert.equal(ok.code, 0, ok.error);
  assert.match(ok.out, /使っていない UDC-000901 .*lost/);
  assert.equal(no.code, 1);
  assert.match(no.error, /関数が読む値がない UDC-000901 lost → gone/);
});
test("ID を渡すと、描画を作らずに公開入力・構成・利用関係と画面までの経路を返す", async () => {
  const repository = join(builder, "../.."),
    cli = join(builder, "bin/design-system-builder.ts"),
    ask = (...args: string[]) =>
      run([
        cli,
        "describe",
        "--ui",
        "UI-000021",
        "--root",
        repository,
        ...args,
      ]);
  const select = JSON.parse((await ask("CMP-000010")).out);
  assert.equal(select.name, "Select");
  assert.ok(select.inputs.value && select.structure);
  // UI が直接置く経路と、置いた画面を通る経路を分ける。
  type View = {
    id: string;
    direct: boolean;
    through: readonly string[];
    paths: readonly string[][];
  };
  const [whole, ...screens] = select.views as readonly View[];
  assert.deepEqual([whole?.id, whole?.direct], ["UI-000021", true]);
  assert.ok(screens.some((v) => v.id === "SCR-000021"));
  // 画面は、ほかの画面を通らない。自身で置かないときは、どの部品を通って使うかを示す。
  assert.ok(screens.every((v) => !v.paths.length));
  assert.deepEqual(
    screens.filter((v) => !v.direct).map((v) => [v.id, v.through]),
    [["SCR-000036", ["CMP-000027"]]],
  );
  assert.deepEqual(
    whole?.paths.map(([id]) => id).sort(),
    screens.map((v) => v.id).sort(),
  );
  const item = JSON.parse((await ask("UDC-000002")).out);
  assert.equal(item.structure.computed.fileName, "UDC-000002#fileName");
  assert.deepEqual(
    item.relations.map((r: { id: string; kind: string }) => [r.id, r.kind]),
    [
      ["CMP-000034", "compose"],
      ["CMP-000090", "compose"],
      ["CMP-000014", "compose"],
    ],
  );
  // 画面は、自分を置く UI を持たない。置く側は、構成からの逆引きだけで示す。
  const screen = JSON.parse((await ask("SCR-000021")).out);
  assert.doesNotMatch(JSON.stringify(screen.structure), /UI-000021/);
  assert.deepEqual(screen.placedBy, [
    {
      from: "UI-000021",
      places: [
        {
          in: "UI-000021",
          at: "SourceControl",
          when: 'access.stage が "Work" かつ current が "git" かつ sourceModel がある',
        },
      ],
    },
  ]);
  assert.ok(JSON.parse((await ask("UI-000021")).out).structure);
  for (const [args, reason] of [
    [["CMP-999999"], /構成を持つ定義がない CMP-999999/],
    [["CMP-000010", "crdd/default"], /環境と条件を受けない/],
  ] as const) {
    const r = await ask(...args);
    assert.equal(r.code, 1);
    assert.match(r.error, reason);
  }
});
test("設計の定義は、各 ID の definition.ts だけに書く。別のファイルの処理・描画と、旧い項目は、場所を示して止まる", async () => {
  const at = `${bazaar.udc}/definition.ts`,
    files = { ...minimal(), ...child(bazaar) };
  await Promise.all(
    (
      [
        [
          "entry-gone",
          {
            [at]: must(files[at]).replace(
              "composition:{",
              "entries:{Side:{}},composition:{",
            ),
          },
          /定義にない項目 Placard entries/,
        ],
        ...[
          `${bazaar.scr}/Web/Extra.tsx`,
          `${bazaar.scr}/Structure/rules.ts`,
          `${bazaar.udc}/functions.ts`,
          `${bazaar.udc}/Web/placard.css`,
        ].map(
          (file, i) =>
            [
              `beside-${i}`,
              {
                [file]: file.endsWith(".css")
                  ? ".x{color:red}\n"
                  : "export const more=1\n",
              },
              new RegExp(
                `設計の定義は definition\\.ts だけに書く[\\s\\S]*${file.replaceAll(".", "\\.")}`,
              ),
            ] as const,
        ),
      ] as const
    ).map(async ([name, more, expected]) => {
      const root = area(name);
      writeDefinitions(root, { ...files, ...more });
      const r = await generate(root);
      assert.equal(r.code, 1, name);
      assert.match(r.error, expected);
    }),
  );
});
test("同じ部位を二か所に置くと、どちらの場所も条件と親を付けて利用関係に出る", () => {
  const monitor = must(
      logical.definitions.find(
        (d: { owner: string }) => d.owner === "ExecutionMonitor",
      ),
    ),
    { placements } = plan(must(subjectOf(monitor)), entry),
    placed = placements.filter((p) => p.kind === "part"),
    places = relationsOf(monitor, entry, placements)
      .filter((r) => r.kind === "compose")
      .flatMap((r) => r.places);
  assert.ok(placed.length > 40);
  assert.deepEqual(
    places.map((p) => p.id ?? p.part).sort(),
    placed.map((p) => p.id).sort(),
  );
  for (const p of placed) {
    const at = must(places.find((x) => (x.id ?? x.part) === p.id));
    assert.deepEqual([at.when, at.parent], [p.when, p.parent], p.id);
  }
});
