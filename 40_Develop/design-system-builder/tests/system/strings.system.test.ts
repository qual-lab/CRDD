/**
 * @packageDocumentation
 * @responsibility 文言の辞書と参照の誤りを生成が止め、訳がないことでは止めないこと。訳・参照の変更が、使う場所の一覧と翻訳の状況へそのまま届くことを確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 架空の製品・ブランド・ロケールの文言
 * @boundary リポジトリ内の一時領域と子プロセス
 */
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { taken } from "../../src/contracts/notice.ts";
import { stringUses } from "../../src/registry/string-usage.ts";
import {
  area,
  builder,
  built,
  clean,
  generate,
  run,
  walk,
} from "../support/area.ts";
import { console_, study } from "../support/methods.ts";
import { writeDefinitions } from "../support/minimal.ts";
import {
  bazaarDrafts,
  bazaarStrings,
  change,
  dictionaryOf,
  withStrings,
} from "../support/strings.ts";
after(() => clean());
const at = (id: string) => `${id}/definition.ts`,
  json = JSON.stringify;
type Row = {
  id: string;
  text: string;
  state: string;
  uses: readonly string[];
};
/** 翻訳用の一覧を読む。 */
function sheet(root: string, ns: string, locale: string): readonly Row[] {
  const text = readFileSync(
      join(
        root,
        `04_UI/Design_System/Products/${ns}/Brands/nova/Strings/${locale}.csv`,
      ),
      "utf8",
    ),
    cells = [...text.matchAll(/"((?:[^"]|"")*)"(,|\r\n)/g)].map((m) =>
      (m[1] ?? "").replaceAll('""', '"'),
    );
  return Array.from({ length: cells.length / 8 - 1 }, (_, i) => {
    const c = cells.slice((i + 1) * 8, (i + 2) * 8);
    return {
      id: c[0] ?? "",
      text: c[3] ?? "",
      state: c[4] ?? "",
      uses: (c[7] ?? "").split("\n").filter(Boolean),
    };
  });
}
const states = (rows: readonly Row[]) =>
  Object.fromEntries(rows.map((r) => [r.id, [r.text, r.state]]));
describe("文言の誤りは、生成が場所を示して止める", { concurrency: 4 }, () => {
  const cases: readonly (readonly [
    name: string,
    files: () => Record<string, string>,
    expected: RegExp,
  ])[] = [
    [
      "定義のない意味 ID を参照する",
      () =>
        change(withStrings(), [
          [at(console_), "str('Bazaar.Door.Leave')", "str('Bazaar.Door.None')"],
        ]),
      /UDC-000903[\s\S]*意味 ID の定義がない Bazaar\.Door\.None/,
    ],
    [
      "必要な引数を渡さない",
      () =>
        change(withStrings(), [[at(study), ",count:bind('items.length')", ""]]),
      /SCR-000901[\s\S]*Bazaar\.Format\.Rooms の引数がない count/,
    ],
    [
      "引数の型が違う",
      () =>
        change(withStrings(), [
          [at(study), "count:bind('items.length')", "count:bind('items')"],
        ]),
      /SCR-000901[\s\S]*Bazaar\.Format\.Rooms の引数 count は number/,
    ],
    ...(
      [
        ["並びの要素が数", "[bind('items.length')]"],
        ["並びの要素の一部が真偽", "['a',bind('dirty')]"],
        [
          "選ぶ先の並びの要素が真偽",
          "choose(bind('dirty'),bind('items'),['a',bind('dirty')])",
        ],
        [
          "繰り返しの項目が真偽",
          "repeat({of:bind('items'),as:'x',key:bind('x')},bind('dirty'))",
        ],
        ["並びの中の並び", "[bind('items')]"],
      ] as const
    ).map(
      ([name, value]) =>
        [
          `${name}である`,
          () =>
            change(withStrings(), [
              [at(study), "rooms:bind('items')", `rooms:${value}`],
              ...["choose", "repeat"]
                .filter((x) => value.startsWith(x))
                .map(
                  (x) =>
                    [
                      at(study),
                      "import {str,bind,",
                      `import {str,${x},bind,`,
                    ] as const,
                ),
            ]),
          /SCR-000901[\s\S]*Bazaar\.Format\.Rooms の引数 rooms は list/,
        ] as const,
    ),
    [
      "省略できる値の中の値を、確かめずに渡す",
      () =>
        change(withStrings(), [
          [
            at(study),
            "Place:{name:'text'}",
            "Place:{name:'text',more:'More?'},More:{size:'number'}",
          ],
          [
            at(study),
            "count:bind('items.length')",
            "count:bind('room.more.size')",
          ],
        ]),
      /SCR-000901[\s\S]*Bazaar\.Format\.Rooms の引数 count は number（省略できる値を渡している）/,
    ],
    [
      "処理の中で、構成だけが解く接続を引数に書く",
      () =>
        change(withStrings(), [
          [
            at(console_),
            "setTold(str('Acme.Action.Close'))",
            "setTold(str('Bazaar.Format.Rooms',{rooms:['a'],count:bind('said')}))",
          ],
        ]),
      /UDC-000903 conceal：Bazaar\.Format\.Rooms の引数の bind は、構成の中だけで使える/,
    ],
    [
      "別名で取り込んだ接続を、処理の引数に書く",
      () =>
        change(withStrings(), [
          [at(console_), "import {str,", "import {bind as link,str,"],
          [
            at(console_),
            "setTold(str('Acme.Action.Close'))",
            "setTold(str('Bazaar.Format.Rooms',{rooms:['a'],count:link('said')}))",
          ],
        ]),
      /UDC-000903 conceal：Bazaar\.Format\.Rooms の引数の link は、構成の中だけで使える/,
    ],
    [
      "仮文言がない",
      () => ({
        ...withStrings(),
        [bazaarStrings]: json({
          ...bazaarDrafts,
          "Door.Leave": { description: "離れる" },
        }),
      }),
      /UI-000902\/Strings\/strings\.json Door\.Leave/,
    ],
    [
      "仮文言と引数の宣言が合わない",
      () => ({
        ...withStrings(),
        [bazaarStrings]: json({
          ...bazaarDrafts,
          "Door.Leave": { draft: "{who} が出る", description: "離れる" },
        }),
      }),
      /Door\.Leave：.*宣言のない引数 who/,
    ],
    [
      "訳の引数が欠ける",
      () => ({
        ...withStrings(),
        [dictionaryOf("UI-000902", "nova", "en-US")]: json({
          "Format.Rooms": "{count} rooms",
        }),
      }),
      /en-US\.json Format\.Rooms：使っていない引数 rooms/,
    ],
    [
      "辞書の JSON が壊れている",
      () => ({
        ...withStrings(),
        [dictionaryOf("UI-000902", "nova", "ja-JP")]: '{"Door.Leave":',
      }),
      /UI-000902\/Brands\/nova\/Strings\/ja-JP\.json/,
    ],
    [
      "同じキーを二度書く",
      () => ({
        ...withStrings(),
        [bazaarStrings]:
          '{"Door.Leave":{"draft":"甲","description":"甲"},"Door.Leave":{"draft":"乙","description":"乙"}}',
      }),
      /Door\.Leave/,
    ],
    [
      "ロケールの名前が標準の形でない",
      () => ({
        ...withStrings(),
        [dictionaryOf("UI-000902", "nova", "ja_JP")]: json({}),
      }),
      /ja_JP\.json：ファイルの名前/,
    ],
  ];
  for (const [i, [name, files, expected]] of cases.entries())
    test(name, async () => {
      const root = area(`strings-wrong-${i}`);
      writeDefinitions(root, files());
      const r = await generate(root);
      assert.notEqual(r.code, 0, name);
      assert.match(r.error, expected);
      assert.equal(existsSync(join(root, "04_UI/Design_System")), false);
    });
});
test("訳がなくても生成でき、直接・継承・未翻訳を一度ずつ数える", async () => {
  const root = area("strings-states"),
    dictionary = (ui: string, locale: string, texts: object) => ({
      [dictionaryOf(ui, "nova", locale)]: json(texts),
    });
  writeDefinitions(root, withStrings());
  const none = await generate(root);
  assert.equal(none.code, 0, none.error);
  assert.match(
    none.out + none.error,
    /翻訳が済んでいない UI-000902 Strings nova ja-JP：3 件のうち 3 件は、仮文言で表示する/,
  );
  assert.deepEqual(
    sheet(root, "Bazaar", "ja-JP").map((r) => r.state),
    Array(3).fill("未翻訳（仮文言）"),
  );
  // 直接 1・継承 1・未翻訳 1。未翻訳の意味には、ほかのロケールの訳だけがある。
  const partly = {
    [dictionaryOf("UI-000902", "nova", "ja-JP").replace(
      "ja-JP.json",
      "Thumbs.db",
    )]: "",
    ...withStrings(),
    ...dictionary("UI-000901", "ja-JP", { "Action.Close": "とじる" }),
    ...dictionary("UI-000902", "ja-JP", { "Door.Leave": "退出" }),
    ...dictionary("UI-000902", "en-US", {
      "Format.Rooms": "{count} rooms: {rooms}",
    }),
  };
  writeDefinitions(root, partly);
  const said = await generate(root);
  assert.equal(said.code, 0, said.error);
  assert.match(said.out + said.error, /nova ja-JP：3 件のうち 1 件/);
  assert.deepEqual(states(sheet(root, "Bazaar", "ja-JP")), {
    "Acme.Action.Close": ["とじる", "翻訳済み（継承）"],
    "Bazaar.Door.Leave": ["退出", "翻訳済み（直接）"],
    "Bazaar.Format.Rooms": ["", "未翻訳（仮文言）"],
  });
  assert.deepEqual(states(sheet(root, "Bazaar", "en-US")), {
    "Acme.Action.Close": ["", "未翻訳（仮文言）"],
    "Bazaar.Door.Leave": ["", "未翻訳（仮文言）"],
    "Bazaar.Format.Rooms": ["{count} rooms: {rooms}", "翻訳済み（直接）"],
  });
  // 共通の UI だけでも使える。製品の辞書の影響を受けない。
  assert.deepEqual(states(sheet(root, "Acme", "ja-JP")), {
    "Acme.Action.Close": ["とじる", "翻訳済み（直接）"],
  });
  // 仮文言と同じ文でも、辞書へ書けば翻訳済み。製品の上書きは件数を増やさない。
  writeDefinitions(root, {
    ...partly,
    ...dictionary("UI-000902", "ja-JP", {
      "Door.Leave": "退出",
      "Format.Rooms": bazaarDrafts["Format.Rooms"].draft,
      "Acme.Action.Close": "終える",
    }),
  });
  await built(root);
  assert.deepEqual(
    sheet(root, "Bazaar", "ja-JP").map((r) => r.state),
    ["翻訳済み（製品上書き）", "翻訳済み（直接）", "翻訳済み（直接）"],
  );
  assert.equal(sheet(root, "Acme", "ja-JP")[0]?.text, "とじる");
  // 辞書を外すと、元の仮文言へ戻る。
  for (const ui of ["UI-000901", "UI-000902"])
    rmSync(join(root, "04_UI/Definitions", ui, "Brands/nova/Strings"), {
      recursive: true,
      force: true,
    });
  await built(root);
  assert.deepEqual(
    sheet(root, "Bazaar", "ja-JP").map((r) => r.state),
    Array(3).fill("未翻訳（仮文言）"),
  );
});
test("接続と同じ名前の自作の関数は処理の引数に使え、奥の項目を確かめれば手前の確認は要らない", async () => {
  const root = area("strings-allowed");
  writeDefinitions(
    root,
    change(withStrings(), [
      [
        at(console_),
        "import type {ConsoleMethods as Methods} from '@ui/Bazaar/Console'\n",
        "import type {ConsoleMethods as Methods} from '@ui/Bazaar/Console'\nconst concat=(n:number):number=>n\n",
      ],
      [
        at(console_),
        "setTold(str('Acme.Action.Close'))",
        "setTold(str('Bazaar.Format.Rooms',{rooms:['a'],count:concat(1)}))",
      ],
      [
        at(study),
        "Place:{name:'text'}",
        "Place:{name:'text',more:'More?'},More:{deep:'Deep?'},Deep:{size:'number'}",
      ],
      [at(study), "import {str,bind,", "import {str,choose,present,bind,"],
      [
        at(study),
        "count:bind('items.length')",
        "count:choose(present('room.more.deep'),bind('room.more.deep.size'),0)",
      ],
    ]),
  );
  await built(root);
});
test("使う場所の一覧は、条件・既定値・処理・描画だけの参照を含み、参照の増減に従う", async () => {
  const root = area("strings-uses"),
    uses = (id: string) =>
      sheet(root, "Bazaar", "ja-JP").find((r) => r.id === id)?.uses ?? [];
  writeDefinitions(root, withStrings());
  await built(root);
  const close = uses("Acme.Action.Close").join("\n"),
    leave = uses("Bazaar.Door.Leave").join("\n");
  assert.match(close, /UDC-000903 Console Later.*（open）/);
  assert.match(close, /UDC-000903 Console .*conceal/);
  assert.match(close, /UDC-000904 Knob .*hint/);
  assert.match(leave, /UDC-000903 Console Later.*（.*open.*でない）/);
  assert.match(leave, /UDC-000904 Knob .*label/);
  assert.match(uses("Bazaar.Format.Rooms").join("\n"), /SCR-000901 書斎 Rooms/);
  const n = uses("Acme.Action.Close").length;
  writeDefinitions(
    root,
    change(withStrings(), [
      [at(console_), "setTold(str('Acme.Action.Close'))", "setTold(undefined)"],
    ]),
  );
  await built(root);
  assert.equal(uses("Acme.Action.Close").length, n - 1);
  assert.equal(uses("Acme.Action.Close").join().includes("conceal"), false);
});
test("関数の使う場所は、名前が指すものだけを数える", () => {
  const dir = area("strings-names"),
    source = `
import {str,str as said} from '@crdd/design/composition'
export const tree:Record<string,Str>=new Map<string,Str>([['a',str('T.Tree')]]),review=()=>str('T.Review'),subs=()=>str('T.Subs')
export const open=({tree}:{tree:string}):string=>tree
export const nested=(review:number)=>[1].map(subs=>subs+review)
const [first,{second}]=[str('T.Tree'),{second:str('T.Review')}]
export const made={$:'str',id:'T.None'},listed=['T.Subs'].map(str)
export default {}
`,
    body = (text: string) => ({
      run: Object.assign(() => undefined, { toString: () => text }),
    }),
    entry = { draft: "甲", description: "甲", parameters: {}, owner: "UI" };
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "definition.ts"), source);
  const methods = {
    key: body("({run})=>run({tree:1,review:2})"),
    short: body("()=>({tree})"),
    choose: body("({on})=>on?tree:review"),
    chosen: body("({on})=>on?(tree):review"),
    typed: body("()=>open"),
    parameter: body("()=>nested"),
    outside: body("({list})=>list.map(tree=>tree)&&tree"),
    initial: body("(at=subs)=>at"),
    inside: body("(at=[review(subs)])=>at"),
    kind: body("(at:Record<string,typeof tree>)=>at"),
    spread: body("()=>[...tree]"),
    shorthand: body("()=>({tree(){return 1}})"),
    parted: body("()=>second"),
  };
  taken();
  const { uses } = stringUses(
    {
      entries: { "T.Tree": entry, "T.Review": entry, "T.Subs": entry },
    } as unknown as Parameters<typeof stringUses>[0],
    [{ id: "CMP", dir, methods: methods as never }],
    () => false,
  );
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(methods).map((k) => [
        k,
        uses.filter((u) => u.at === k).map((u) => u.id),
      ]),
    ),
    {
      key: [],
      short: ["T.Tree"],
      choose: ["T.Tree", "T.Review"],
      chosen: ["T.Tree", "T.Review"],
      typed: [],
      parameter: [],
      outside: ["T.Tree"],
      initial: ["T.Subs"],
      inside: ["T.Review", "T.Subs"],
      kind: ["T.Tree"],
      spread: ["T.Tree"],
      shorthand: [],
      parted: ["T.Tree", "T.Review"],
    },
  );
  assert.deepEqual(
    taken()
      .filter((w) => w.why.startsWith("str('…') の形で"))
      .map((w) => [w.owner, w.at]),
    [["CMP", "definition.ts"]],
  );
});
/** 型検査で分かる誤り。製品の辞書から作った型だけを使い、生成した描画は要らない。 */
describe("意味 ID と引数の誤りは、型検査が行を示して止める", {
  concurrency: 2,
}, () => {
  const lead = `import {bind,choose,concat,event,present,repeat,str,type Str,type Value} from '@crdd/design'
declare const n:number,s:string,names:readonly string[],value:Value,on:boolean
declare const set:(x:Str|undefined)=>void
`,
    /** 製品の範囲で、書いた行ごとに型検査の誤りがあるかを調べる。 */
    wrongLines = async (name: string, ui: string, lines: readonly string[]) => {
      const root = area(name),
        work = join(root, "work");
      writeDefinitions(root, withStrings());
      mkdirSync(work, { recursive: true });
      const made = await run([
        join(builder, "src/build/child.ts"),
        "compose",
        join(root, "04_UI/Definitions"),
        ui,
        work,
      ]);
      assert.equal(made.code, 0, made.error);
      writeFileSync(
        join(root, "04_UI/Definitions/UI-000901/cases.ts"),
        lead + lines.map((x, i) => `export const c${i}=${x}`).join("\n"),
      );
      const config = walk(work).find((f) => f.endsWith("tsconfig.json"));
      assert.ok(config);
      const { out } = await run([
          join(builder, "node_modules/typescript/bin/tsc"),
          "-p",
          config,
        ]),
        at = [...out.matchAll(/^(\S.*?)\((\d+),\d+\): error/gm)];
      // 誤りは、書いた行にだけ出る。
      assert.deepEqual(
        at.filter(([, file]) => !file?.endsWith("cases.ts")),
        [],
        out,
      );
      return [
        ...new Set(at.map(([, , line]) => lines[Number(line) - 4] ?? line)),
      ];
    };
  const rooms = "'Bazaar.Format.Rooms'";
  test("正しい書き方は通り、綴り・引数の過不足・型の違いは、値・接続・処理のどこでも止まる", async () => {
    const right = [
        "str('Acme.Action.Close')",
        "str('Bazaar.Door.Leave')",
        `str(${rooms},{rooms:names,count:n})`,
        `str(${rooms},{rooms:bind('items'),count:bind('items.length')})`,
        `str(${rooms},{rooms:[s,str('Bazaar.Door.Leave'),concat('a',bind('b'))],count:choose('on',1,2)})`,
        `str(${rooms},{rooms:repeat({of:bind('items'),as:'x',key:bind('x')},bind('x')),count:1})`,
        "choose('on',str('Acme.Action.Close'),str('Bazaar.Door.Leave'))",
        "str(on?'Acme.Action.Close':'Bazaar.Door.Leave')",
        "()=>set(on?str('Acme.Action.Close'):undefined)",
        `({count}:{count:number}):Str=>str(${rooms},{rooms:names,count})`,
      ],
      wrong = [
        // 綴り・未定義。
        "str('Acme.Action.Clsoe')",
        "str('Bazaar.Door')",
        "choose('on',str('Acme.Action.None'),'')",
        "()=>set(str('Acme.Action.None'))",
        // 引数の不足・余分。
        `str(${rooms},{rooms:names})`,
        `str(${rooms},{})`,
        `str(${rooms},{rooms:names,count:n,more:s})`,
        "str('Acme.Action.Close',{count:n})",
        "()=>set(str('Acme.Action.Close',{}))",
        // 引数を書かない文言は、表示する値にならない。
        `()=>set(str(${rooms}))`,
        `choose('on',str(${rooms}),'')`,
        `({count:_}:{count:number}):Str=>str(${rooms})`,
        // 型の違い。
        `str(${rooms},{rooms:names,count:s})`,
        `str(${rooms},{rooms:names,count:undefined})`,
        `str(${rooms},{rooms:s,count:n})`,
        `str(${rooms},{rooms:[n],count:n})`,
        `str(${rooms},{rooms:names,count:concat('a')})`,
        `str(${rooms},{rooms:names,count:present('a')})`,
        `str(${rooms},{rooms:event('a'),count:n})`,
        // 広い型。求める引数が違う候補。
        "str(s)",
        `str(${rooms},{rooms:value,count:n})`,
        `str(on?'Acme.Action.Close':${rooms},{rooms:names,count:n})`,
        `()=>set(str(on?'Acme.Action.Close':${rooms}))`,
      ];
    assert.deepEqual(
      await wrongLines("strings-types", "UI-000902", [...right, ...wrong]),
      wrong,
    );
  });
  test("共通の UI だけの範囲では、製品の意味 ID を使えない", async () => {
    const own = "str('Acme.Action.Close')",
      other = "str('Bazaar.Door.Leave')";
    assert.deepEqual(
      await wrongLines("strings-scope", "UI-000901", [own, other]),
      [other],
    );
  });
});
test("同じ仮文言でも、意味 ID が違えば訳は混ざらない", async () => {
  const root = area("strings-same");
  writeDefinitions(root, {
    ...withStrings(),
    [bazaarStrings]: json({
      ...bazaarDrafts,
      "Door.Leave": { draft: "閉じる", description: "戸を閉める操作" },
    }),
    [dictionaryOf("UI-000901", "nova", "ja-JP")]: json({
      "Action.Close": "しまう",
    }),
  });
  await built(root);
  const rows = states(sheet(root, "Bazaar", "ja-JP"));
  assert.equal(rows["Acme.Action.Close"]?.[0], "しまう");
  assert.equal(rows["Bazaar.Door.Leave"]?.[1], "未翻訳（仮文言）");
});
