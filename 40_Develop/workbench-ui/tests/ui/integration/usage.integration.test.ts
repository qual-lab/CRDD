/**
 * @packageDocumentation
 * @responsibility 正式な定義から求めた利用関係が、人が確かめた一覧・生成した描画の取り込みと一致すること、経路・候補・循環・参照の向き・影響先を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 部品・UI・画面の利用関係
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";

import { test } from "node:test";
import type { Definition } from "../../../../design-system-builder/src/contracts/attributes.ts";

import { usageOf } from "../../../../design-system-builder/src/registry/usage.ts";
import {
  childScreens,
  placedScreens,
  recoveryScreens,
  uiParts as frame,
  screenParts as direct,
} from "../support/usage.ts";
import {
  load,
  product,
} from "../../../../design-system-builder/tests/support/official.ts";

const { logical } = await load("generator/design");
const definitions = logical.definitions as readonly Definition[],
  usage = usageOf(product, definitions),
  screen = usage.screens.find((s) => s.id === "SCR-000021"),
  whole = usage.views.find((v) => v.id === "UI-000021"),
  keyOf = (id) => product.parts.find((p) => p.id === id)?.key ?? id,
  idOf = (key) => product.parts.find((p) => p.key === key).id,
  keysOf = (ids) => ids.map(keyOf).sort();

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
  assert.equal(new Set([...direct, ...frame]).size, 37);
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

test("左右に分ける画面は、どれも共通の表示の切替を置き、切替だけを置く画面や、切替を自分で組む画面がない", () => {
  const using = (key: string) =>
    usage.screens
      .filter((s) => s.parts.includes(idOf(key)))
      .map((s) => s.id)
      .sort();
  const split = using("SplitView");
  assert.equal(split.length, 15);
  assert.deepEqual(using("SplitSwitcher"), split);
  // 切替の図柄は、切替の部品だけが使う。
  assert.deepEqual(
    definitions
      .filter((d) => /"icon":"split(-first|-second)?"/.test(JSON.stringify(d)))
      .map((d) => d.owner),
    ["SplitSwitcher"],
  );
});
