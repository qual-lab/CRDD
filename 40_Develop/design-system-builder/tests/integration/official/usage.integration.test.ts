/**
 * @packageDocumentation
 * @responsibility 正式な定義から求めた利用関係が、人が確かめた一覧・生成した描画の取り込みと一致すること、経路・候補・循環・参照の向き・影響先を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 部品・UI・画面の利用関係
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import type { Definition } from "../../../src/contracts/attributes.ts";
import { entriesOf } from "../../../src/contracts/placement.ts";
import {
  acyclic,
  placedRelations,
  reachOf,
  relationsOf,
} from "../../../src/contracts/relations.ts";
import { valuesFrom } from "../../../src/registry/authored.ts";
import { reaching, usageOf } from "../../../src/registry/usage.ts";
import {
  childScreens,
  placedScreens,
  recoveryScreens,
  uiParts as frame,
  screenParts as direct,
} from "../../support/usage.ts";
import {
  context,
  definitionsRoot,
  filesOf,
  load,
  product,
  text,
  treeOf,
} from "../../support/official.ts";

const { logical } = await load("generator/design");
const definitions = logical.definitions as readonly Definition[],
  usage = usageOf(product, definitions),
  screen = usage.screens.find((s) => s.id === "SCR-000021"),
  whole = usage.views.find((v) => v.id === "UI-000021"),
  keyOf = (id) => product.parts.find((p) => p.id === id)?.key ?? id,
  idOf = (key) => product.parts.find((p) => p.key === key).id,
  keysOf = (ids) => ids.map(keyOf).sort(),
  of = (key) => usage.parts.find((p) => p.part.key === key);
/** 構文の木から求めた、値の取り込み。 */
const parsed = (file: string, body: string) =>
  treeOf(file, body).program.body.flatMap((n) => {
    if (
      !/^(?:Import|ExportNamed|ExportAll)Declaration$/.test(n.type) ||
      !n.source ||
      (n.importKind ?? n.exportKind) === "type"
    )
      return [];
    const all = n.specifiers ?? [],
      list = all.filter(
        (x) => (x.importKind ?? x.exportKind ?? "value") !== "type",
      );
    if (all.length && !list.length) return [];
    const names = list.map((x) => {
      const from = n.type === "ImportDeclaration" ? x.imported : x.local;
      return from ? (from.name ?? from.value) : "*";
    });
    return [
      {
        from: n.source.value,
        names: n.type === "ExportAllDeclaration" ? ["*"] : names,
      },
    ];
  });
test("UI と画面が直接使う部品は、人が確かめた一覧と一致し、画面を通って届く部品を経路と分けて示す", () => {
  assert.deepEqual(keysOf(whole.parts), frame);
  assert.deepEqual(
    [...whole.views].sort(),
    [
      ...["SCR-000022", "SCR-000023", "SCR-000034"],
      ...placedScreens.map(([id]) => id),
      ...childScreens.map(([id]) => id),
      ...recoveryScreens,
    ].sort(),
  );
  assert.deepEqual(keysOf(screen.parts), direct);
  const both = direct.filter((k) => frame.includes(k));
  assert.deepEqual(both, [
    "Button",
    "Dialog",
    "Frame",
    "Icon",
    "IconButton",
    "MainContent",
    "Select",
    "StateView",
    "Text",
  ]);
  assert.equal(new Set([...direct, ...frame]).size, 36);
  const { paths, ...route } = whole.routes[idOf("Select")];
  assert.equal(route.direct, true);
  assert.ok(route.through.includes("SCR-000021"));
  assert.deepEqual(
    paths,
    route.through.map((id) => [id]),
  );
  // 画面だけが使う部品も、UI からは画面を通る経路として届く。
  assert.equal(whole.routes[idOf("DiffViewer")].direct, false);
  assert.ok(
    whole.routes[idOf("DiffViewer")].paths.every((p) => p[0] === "SCR-000021"),
  );
  // 画面は、UI だけが使う部品へ届かない。
  assert.equal(screen.routes[idOf("Application")], undefined);
  assert.deepEqual(screen.placed, [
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
});
test("生成した UI と画面の描画が取り込む部品は、定義から求めた利用と一致する", () => {
  const entry = entriesOf(definitions);
  for (const [file, ids] of [
    ["UI-000021", whole.parts],
    ["SCR-000021", screen.parts],
  ] as const) {
    const imports = parsed(
      `${file}.tsx`,
      text(join(context.work, "generated", `${file}.tsx`)),
    );
    assert.deepEqual(
      [
        ...new Set(
          imports
            .filter(
              (i) => i.from.startsWith("@ui/") && !i.from.includes("/screens/"),
            )
            .flatMap((i) => i.names.map((n) => entry(n)?.owner ?? n)),
        ),
      ].sort(),
      keysOf(ids),
    );
  }
});
test("継承と構成を分け、名前から持ち主を求める", () => {
  const kinds = (key: string) =>
    Object.fromEntries(
      of(key).relations.map((r) => [`${keyOf(r.id)} ${r.kind}`, r.places]),
    );
  // 識別子・印は文字の書式を継承する。子としては置かない。
  for (const key of ["Identifier", "Badge"])
    assert.deepEqual(
      Object.keys(kinds(key)).filter((k) => k.startsWith("Text")),
      ["Text inherit"],
    );
  assert.deepEqual(Object.keys(kinds("Link")).sort(), [
    "Frame inherit",
    "Icon compose",
    "Tooltip compose",
  ]);
  // 選択の操作は一覧から独立し、一覧は Split Button を置かない。
  assert.ok(!kinds("List")["SplitButton compose"]);
  assert.ok(kinds("MultiSelectionControl")["SplitButton compose"]);
  // 変更ファイルの行は、一覧の行を根に置く（スタイルの継承ではない）。
  assert.ok(kinds("ChangedFileItem")["ListItem compose"]);
  assert.ok(!kinds("ChangedFileItem")["ListItem inherit"]);
  assert.deepEqual(keysOf(of("Table").components), ["Frame"]);
  assert.deepEqual(keysOf(of("IconButton").components), ["Frame", "Tooltip"]);
  assert.deepEqual(keysOf(of("MainContent").components), [
    "Container",
    "Frame",
    "PageHeader",
    "TabPanel",
  ]);
  assert.deepEqual(keysOf(of("SplitView").components), [
    "Button",
    "Frame",
    "Splitter",
    "TabPanel",
    "Tabs",
  ]);
});
test("使わない Variant だけの部品へは届かず、置いた部品を通る経路だけで届く", () => {
  const entry = entriesOf(definitions),
    by = new Map(definitions.map((d) => [d.owner, relationsOf(d, entry)])),
    owners = (of: string) =>
      reachOf(
        placedRelations(
          "試験",
          [{ id: "A", kind: "part", part: "A", depth: 0, of, owner: "x" }],
          entry,
        ),
        (k) => by.get(k),
      );
  const has = (of: string, to: string) => owners(of).some((r) => r.to === to);
  assert.ok(!has("List.Primary", "SplitButton"));
  assert.ok(!has("Identifier.Primary", "IconButton"));
  assert.ok(has("Identifier.Copyable", "IconButton"));
  assert.ok(has("Identifier.Copyable", "Tooltip"));
  // 同じ部品の中で受け継ぐ Variant にも、受け継ぐ元の部位が現れる。
  for (const to of ["Frame", "Divider", "ScrollBar"])
    assert.ok(has("Container.Panel", to), to);
  assert.ok(!has("TextField.Primary", "Icon"));
  assert.ok(has("TextField.Search", "Icon"));
  // 差分の行は Code Viewer の行を置く。画面からは Diff Viewer を通って届く。
  assert.deepEqual(screen.routes[idOf("CodeViewer")].through, [
    idOf("DiffViewer"),
  ]);
  // 利用関係は、置くことと受け継ぐことだけで成り立つ。
  assert.deepEqual(
    [
      ...new Set(
        [...usage.parts, screen].flatMap((x) => x.relations.map((r) => r.kind)),
      ),
    ].sort(),
    ["compose", "inherit"],
  );
});
test("循環・共通の部品から製品の部品への参照・登録のない部品を、道筋を示して止める", () => {
  const graph = { A: ["B"], B: ["C"], C: ["A"] },
    link = (k: string) =>
      graph[k].map((to) => ({ to, kind: "compose", places: [] }));
  assert.throws(() => acyclic(["A"], link), /構成の循環 A → B → C → A/);
  /** 部品の構成に、置く部品を一つ足す。 */
  const change = (owner: string, part: string, of: string, props = {}) =>
    definitions.map((d) =>
      d.owner === owner
        ? {
            ...d,
            uses: [...(d.uses ?? []), { part, of }],
            composition: {
              ...d.composition,
              children: [
                ...(d.composition.children ?? []),
                { part, of, props },
              ],
            },
          }
        : d,
    );
  assert.throws(
    () =>
      usageOf(
        product,
        change("Badge", "Extra", "WorkTreeItem.Primary", {
          name: "a",
          identifier: "a",
        }),
      ),
    /共通の部品から製品の部品への参照 CMP-000036 → UDC-\d+/,
  );
  for (const target of ["Nothing.Primary", "Icon.Gigantic"])
    assert.throws(
      () => usageOf(product, change("Badge", "Extra", target)),
      /Badge Extra：登録のない部品/,
    );
  assert.throws(
    () =>
      usageOf(product, change("Text", "Extra", "Badge.Dot", { children: "a" })),
    /構成の循環/,
  );
});
test("構成の部品を足すと、利用関係・構造の表示・逆引きの影響先に同時に現れる", () => {
  const card = definitions.find((d) => d.owner === "WorkCard"),
    next = definitions.map((d) =>
      d === card
        ? {
            ...d,
            uses: [...d.uses, { part: "Mark", of: "Badge.Dot" }],
            composition: {
              ...d.composition,
              children: [
                { part: "Mark", children: [{ value: "印" }] },
                ...d.composition.children,
              ],
            },
          }
        : d,
    ),
    after = usageOf(product, next),
    part = after.parts.find((p) => p.part.key === "WorkCard");
  assert.ok(!of("WorkCard").components.includes(idOf("Badge")));
  assert.ok(part.components.includes(idOf("Badge")));
  assert.deepEqual(
    part.structure.map((p) => p.id).filter((k) => k !== "Mark"),
    of("WorkCard").structure.map((p) => p.id),
  );
  assert.ok(part.structure.some((p) => p.id === "Mark"));
  // 足した部品の影響先に、直接使う部品と、その先の画面・UI が入る。
  assert.ok(!reaching(usage, idOf("Badge")).includes("UDC-000006"));
  assert.ok(reaching(after, idOf("Badge")).includes("UDC-000006"));
});
test("定義の取り込みの軽い読取りは、構文解析と同じ取り込みを見つける", () => {
  const sorted = (list: readonly string[]) => [...list].sort();
  const files = filesOf(definitionsRoot).filter(
    (f) => f.endsWith(".ts") && !/[\\/](?:Samples|Trials|Brands)[\\/]/.test(f),
  );
  assert.ok(files.length > product.parts.length);
  for (const file of files)
    assert.deepEqual(
      sorted(valuesFrom(text(file)).from),
      sorted(parsed(file, text(file)).map((x) => x.from)),
      file,
    );
  // 注釈・文字列・型だけの取り込みは数えず、改行・別名・まとめた取り込みは数える。
  const tricky = [
    "// import {a} from '@ui/A/B'",
    "/* import {a} from '@ui/A/C' */",
    "const s=\"import {a} from '@ui/A/D'\",t=`import {a} from '@ui/A/E'`",
    "import type {T} from '@ui/A/F'",
    "import {type T as U} from '@ui/A/G'",
    'import {type V,\n b as c, // 注釈\n d} from "@ui/A/H"',
    "import type from '@ui/A/I'",
    "import * as all from '@ui/A/J'",
    "import x,{y} from '@ui/A/K'",
    "import '@ui/A/L'",
    "export {z as w} from '@ui/A/M'",
    "export * from '@ui/A/N'",
    "export type {Q} from '@ui/A/O'",
    "export const from='@ui/A/P'",
  ].join("\n");
  assert.deepEqual(
    sorted(valuesFrom(tricky).from),
    sorted(parsed("tricky.ts", tricky).map((x) => x.from)),
  );
});
