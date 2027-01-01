/**
 * @packageDocumentation
 * @responsibility 同じ構成（条件・繰り返し・差し込み・応答）を、配置の検査・描画・見本・遷移の抽出が同じに読むことを、架空の画面で突き合わせる。どれか一つだけの読み方が変わると止まる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 構成の読み方
 * @boundary 実際のブラウザーと子プロセス、リポジトリ内の一時領域。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import type { FlowBook } from "../../src/build/flow.ts";
import type { Place } from "../../src/contracts/relations.ts";
import { area, built, clean, cli, run } from "../support/area.ts";
import { browserPath, shareBrowser, type Tab } from "../support/browser.ts";
import { harbor, quay, withFlow } from "../support/flow.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { change } from "../support/strings.ts";

const screen = `${harbor}/definition.ts`,
  button = (part: string, text: string, more: string, to = "go") =>
    `{part:'${part}',of:'Knob.Primary',${more}props:{onTap:event('${to}')},children:[{value:${text}}]}`,
  /** 日誌の本文。どの操作も、押すと地図へ移る。 */
  body = [
    button("Always", "'常に'", ""),
    button("Never", "'出ない'", "when:equals('page','map'),"),
    button("Both", "'両方'", "when:all('open',not('shut')),"),
    // 項目を読む条件は一件ごと、読まない条件は並び全体にかかる。
    button(
      "Own",
      "bind('item.name')",
      "when:bind('item.on'),each:{of:bind('items'),as:'item',key:bind('item.id')},",
    ),
    button(
      "Whole",
      "str('Quay.Harbor.Row',{name:bind('row.name')})",
      "when:bind('open'),each:{of:bind('items'),as:'row',key:bind('row.id')},",
    ),
    button(
      "Gone",
      "bind('lost.name')",
      "when:bind('shut'),each:{of:bind('items'),as:'lost',key:bind('lost.id')},",
    ),
    // 差し込んだ中身は、置いた先の条件にも従う。
    `{part:'Holder',of:'Twin.Primary',props:{at:'far',onReturn:event('go'),near:nodes(${button("Hidden", "'隠れた'", "")}),far:nodes(${button("Deep", "'差し込み'", "when:bind('open'),")},${button("Lost", "'差し込まない'", "when:bind('shut'),")})}}`,
    // 条件で選ぶ文字。
    button("Chosen", "choose('open','開いた','閉じた')", ""),
    button("Request", "'頼む'", "", "request1"),
  ].join(",");
const files = (): Record<string, string> => ({
  ...change(withFlow(), [
    [screen, "import {bind,", "import {all,bind,choose,not,"],
    [
      screen,
      " properties:{",
      " types:{Row:{id:'text',name:'text',on:'boolean'}},\n properties:{open:{type:'boolean',state:true,default:true},shut:{type:'boolean',state:true,default:false},items:{type:'Row[]',state:true,default:[{id:'a',name:'甲',on:true},{id:'b',name:'乙',on:false},{id:'c',name:'丙',on:true}]},",
    ],
    [
      screen,
      " methods:{",
      " events:{ask:{args:['text'],returns:'boolean'}},\n methods:{go({setPage}:Methods){setPage('map')},request1({ask,setPage}:Methods){if(ask('x'))setPage('map')},",
    ],
    [
      screen,
      "{part:'Short',of:'Knob.Primary',when:equals('page','log'),props:{onTap:event('turn','map')},children:[{value:'地図で見る'}]}",
      `{part:'Log',of:'@Region',when:equals('page','log'),children:[${body}]}`,
    ],
    [
      `${quay}/definition.ts`,
      "events:{depart:{args:['text']}}",
      "events:{depart:{args:['text']},ask:{args:['text'],returns:'boolean'}}",
    ],
    [
      `${quay}/definition.ts`,
      `of:'${harbor}',`,
      `of:'${harbor}',props:{ask:event('ask')},`,
    ],
    [
      `${quay}/Strings/strings.json`,
      "{",
      '{"Harbor.Row":{"draft":"行 {name}","description":"行","parameters":{"name":{"type":"text","example":"甲"}}},',
    ],
  ]),
  [`${harbor}/Samples/sample.json`]: JSON.stringify({
    properties: {},
    events: { ask: [{ args: ["x"], returns: true }] },
    cases: { 受理: {}, 拒否: { ask: [{ args: ["x"], returns: false }] } },
    view: { address: { [caseOption]: "answer" } },
  }),
});
const caseOption = "応答条件";
/** 部位ごとの読み方。検査が返す条件・繰り返しと、最初の値（open・shut・items）で描かれる文字。どの読み手も、この一つの表と照らす。 */
const parts: Readonly<
  Record<string, { when?: string; each?: string; shown: readonly string[] }>
> = {
  Always: { shown: ["常に"] },
  // 日誌の場面では成り立たない条件。
  Never: { when: 'page が "map"', shown: [] },
  Both: { when: "open かつ 「shut」でない", shown: ["両方"] },
  Own: { when: "item.on", each: "item", shown: ["甲", "丙"] },
  Whole: { when: "open", each: "row", shown: ["行 甲", "行 乙", "行 丙"] },
  Gone: { when: "shut", each: "lost", shown: [] },
  // 差し込んだ先が、場所ごと閉じている。
  Hidden: { shown: [] },
  Deep: { when: "open", shown: ["差し込み"] },
  Lost: { when: "shut", shown: [] },
  Chosen: { shown: ["開いた"] },
  Request: { shown: ["頼む"] },
};
/** 日誌の場面では、置き方だけから使えないと決まる部位。 */
const closed = ["Never", "Hidden"];
/** 部品が持つ、戻る操作。 */
const returns = "戻る";
describe("同じ構成の読み方", {
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("agreement-profile");
  let t: Tab, root: string, page: string, book: FlowBook;
  before(async () => {
    root = area("agreement");
    writeDefinitions(root, files());
    const at = area("agreement-flow"),
      [out, r] = await Promise.all([
        built(root),
        run([
          join(import.meta.dirname, "../support/flow-of.ts"),
          join(root, "04_UI/Definitions"),
          quay,
          at,
        ]),
      ]);
    assert.equal(r.code, 0, r.error);
    book = JSON.parse(readFileSync(join(at, "flow.json"), "utf8")).book;
    page = join(out, `Screens/${harbor}/index.html`);
    t = await browser.tab();
  });
  after(async () => {
    await browser.close();
    clean();
  });
  const visible =
      "[...document.querySelectorAll('.system button')].filter(e=>e.checkVisibility()&&e.getAttribute('role')!=='tab').map(e=>e.textContent.trim())",
    press = (n: string) =>
      t.run(
        `([...document.querySelectorAll('.system button')].filter(e=>e.checkVisibility()&&e.textContent.trim()===${JSON.stringify(n)})[0].click(),1)`,
      ),
    /** 画面だけの表示を開き直し、日誌へ切り替える。 */
    log = async (query = "") => {
      await t.open(page, `?mode=preview&view=single${query}`);
      await t.until("document.querySelectorAll('.system button').length>2");
      await press("日誌");
      await t.until(`${visible}.includes('常に')`);
    };
  /** 日誌の場面から地図へ移る線。 */
  const moves = () => {
    const f = book.flows.find((x) => x.scenes.some((s) => s.label === "日誌")),
      of = (id: string) => f?.scenes.find((s) => s.id === id)?.label;
    return (f?.moves ?? []).filter(
      (m) =>
        of(m.from) === "日誌" &&
        m.by.label !== "地図" &&
        !["港", "設定", "音", "外へ"].includes(m.by.label),
    );
  };
  test("描画は、どの部位も、表のとおりの条件・繰り返し・差し込みで描く", async () => {
    await log();
    assert.deepEqual(
      (await t.run<string[]>(visible)).filter((x) => x !== returns).sort(),
      Object.values(parts)
        .flatMap((x) => x.shown)
        .sort(),
    );
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
  test("遷移の抽出は、置き方だけで決まる部位を除いて、同じ条件と繰り返しを、使える条件として示す", () => {
    const found = Object.fromEntries(
      moves()
        .filter((m) => m.grade !== "outside" && m.by.label !== returns)
        .map((m) => {
          const [, part = "", many] =
              /\/(\w+)(#\*)?\/Container$/.exec(m.by.at) ?? [],
            each = parts[part]?.each;
          return [
            part,
            {
              // 並びの一件は、繰り返しの名前で比べる。
              when: m.need
                .join(" かつ ")
                .replaceAll("items の一件", each ?? "?"),
              each: many ? each : undefined,
            },
          ];
        }),
    );
    assert.deepEqual(
      found,
      Object.fromEntries(
        Object.entries(parts)
          .filter(([k]) => ![...closed, "Request"].includes(k))
          .map(([k, { when = "", each }]) => [k, { when, each }]),
      ),
    );
  });
  test("描いた操作は、遷移の抽出が示したとおりに、どれも地図へ移る", async () => {
    await log();
    for (const n of await t.run<string[]>(visible)) {
      await log();
      await press(n);
      await t.until(`${visible}.includes('奥へ')`);
    }
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
  test("応答で分かれる移動は、確定とせずに条件を示し、見本の応答例のとおりに分かれる", async () => {
    const [ask] = moves().filter(
      (m) => m.by.label === "頼む" && m.kind === "go",
    );
    assert.equal(ask?.grade, "outside");
    assert.match(ask.when.join(), /ask の答え/);
    for (const [answer, to] of [
      ["", "奥へ"],
      ["&answer=v1", "常に"],
    ] as const) {
      await log(answer);
      await press("頼む");
      assert.ok((await t.run<string[]>(visible)).includes(to), to);
    }
    assert.deepEqual([t.errors, t.requests], [[], []]);
  });
  test("配置の検査は、描かれないものも含めたすべての配置を、書いたとおりの条件・繰り返しで返す", async () => {
    const r = await run([
      cli,
      "describe",
      "--root",
      root,
      "--ui",
      quay,
      harbor,
    ]);
    assert.equal(r.code, 0, r.error);
    const found: Record<string, Pick<Place, "when" | "each">> = {},
      seek = (v: unknown): void => {
        if (!v || typeof v !== "object") return;
        const { part, when, each } = v as Place;
        if (typeof part === "string" && part in parts)
          found[part] = {
            ...(when ? { when } : {}),
            ...(each ? { each } : {}),
          };
        for (const x of Object.values(v)) seek(x);
      };
    seek(JSON.parse(r.out));
    assert.deepEqual(
      found,
      Object.fromEntries(
        Object.entries(parts).map(([k, { shown: _, ...rest }]) => [k, rest]),
      ),
    );
  });
});
