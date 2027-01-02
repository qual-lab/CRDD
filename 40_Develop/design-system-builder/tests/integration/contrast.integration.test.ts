/**
 * @packageDocumentation
 * @responsibility 評価の下地：部品の宣言と構成から決まることを、架空の部品の入れ子で確かめる。
 * @trace ERB-IT-048
 * @level IT
 * @scope 評価の宣言・入れ子・優先順位
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { must } from "../../src/contracts/must.ts";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { area, clean, evaluate, type Evaluated } from "../support/area.ts";
import { minimal, partFiles, writeDefinitions } from "../support/minimal.ts";
const sheet = "solid('Base.Ground.Sheet.Color')",
  ink = "solid('Base.Ground.Ink.Color')",
  page = "solid('Base.Ground.Page.Color')";
/** 置く部品。自身の部位と一緒に、根の中へ並べる。 */
type Slots = Readonly<Record<string, string>>;
/** 評価は定義だけを読む。面の部位は領域、ほかは文字として置き、状態を持つ部品は根で示す。 */
const part = (
  id: string,
  key: string,
  body: string,
  parts: readonly string[],
  slots: Slots = {},
) => {
  const own = parts
      .filter((x) => x !== "Background")
      .map((x) =>
        /^(Band|Veil|Bare|Track)$/.test(x)
          ? `{part:'${x}',of:'@Region'}`
          : `{part:'${x}',of:'@Text',children:[{value:'x'}]}`,
      ),
    put = Object.entries(slots).map(([x, of]) => `{part:'${x}',of:'${of}'}`);
  return partFiles({
    id,
    ui: "UI-000901",
    namespace: "Acme",
    key,
    before: "import {attr,bind,solid,type Definition} from '@crdd/design'\n",
    definition: `{kind:'Components',owner:'${key}',properties:{on:'boolean?',status:'Status?'},types:{Status:['Neutral','Success','Warning','Error']},${body},composition:{part:'Container',of:'@Region',props:{role:'Button',pressed:bind('on'),kind:bind('status')},children:[${[...own, ...put].join(",")}]}}`,
    sample: {},
  });
};
/** 共通の役割へ、読取りに必要のない付随の色を足す。 */
const withFaint = (made: Record<string, string>) => {
  const at = must(
      Object.keys(made).find((x) => x.endsWith("/base.tokens.json")),
    ),
    tokens = JSON.parse(must(made[at]));
  tokens.Semantic.Base.Ground.Faint = {
    Color: {
      $type: "color",
      $value: { colorSpace: "srgb", components: [0.3, 0.3, 0.3], alpha: 1 },
      $description: "付随の色",
      $extensions: { design: { change: "付随の弱さ", incidental: true } },
    },
  };
  return { ...made, [at]: JSON.stringify(tokens) };
};
const files = () => ({
  ...withFaint(minimal()),
  // 読む文字と、付随の色を使う文字を並べて持つ部品。
  ...part(
    "CMP-000918",
    "Label",
    "styles:{Primary:{tokens:[attr('Background','Fill'," +
      sheet +
      "),attr('Caption','Fill'," +
      ink +
      "),attr('Extra','Fill',solid('Base.Ground.Faint.Color'))]}}",
    ["Background", "Caption", "Extra"],
  ),
  // 面を自分で持つ部品。帯の上に載る前景と、選択中には現れない前景、透ける面の下を宣言する。
  ...part(
    "CMP-000911",
    "Cell",
    "styles:{Primary:{tokens:[attr('Background','Fill',{Default:" +
      sheet +
      ",Selected:" +
      page +
      "}),attr('Band','Fill'," +
      page +
      ",{role:'Surface'}),attr('Veil','Fill','Value.None',{role:'Surface'}),attr('Caption','Fill'," +
      ink +
      "),attr('Strip','Fill'," +
      ink +
      "),attr('Hint','Fill'," +
      ink +
      "),attr('Over','Fill'," +
      ink +
      "),attr('Glyph','Fill'," +
      ink +
      ",{graphic:true})]}},contrast:[{front:'Strip',back:'Band'},{front:'Hint',back:'Background',without:'Selected'},{front:'Over',back:'Veil'},{face:'Veil',under:'Band'}]",
    ["Background", "Band", "Veil", "Caption", "Strip", "Hint", "Over", "Glyph"],
  ),
  // そのまま入れる親。自分の面はあるが、中の前景の下地は中の部品が決める。
  ...part(
    "CMP-000912",
    "Rack",
    `styles:{Primary:{tokens:[attr('Background','Fill',${page})]}}`,
    ["Background"],
    { Slot: "Cell.Primary" },
  ),
  // 置き場所を変える親。
  ...part(
    "CMP-000913",
    "Tray",
    "styles:{Primary:{tokens:[attr('Background','Fill'," +
      page +
      "),attr('Slot.Caption','Fill',solid('Base.Ground.Sheet.Color'))]}},contrast:[{front:'Slot.Caption',back:'Background'}]",
    ["Background"],
    { Slot: "Cell.Primary" },
  ),
  // 二段の入れ子。いちばん外側の宣言が優先する。
  ...part(
    "CMP-000914",
    "Cart",
    "styles:{Primary:{tokens:[attr('Background','Fill'," +
      sheet +
      "),attr('Deck.Slot.Caption','Fill',solid('Base.Ground.Ink.Color'))]}},contrast:[{front:'Deck.Slot.Caption',back:'Background'}]",
    ["Background"],
    { Deck: "Tray.Primary" },
  ),
  // 透ける帯。下の面を変える親、下がない帯、帯に置く役割の宣言。
  ...part(
    "CMP-000915",
    "Film",
    "styles:{Primary:{tokens:[attr('Background','Fill'," +
      page +
      "),attr('Band','Fill',solid('Opacity(Base.Ground.Page.Color,40%)'),{role:'Surface'}),attr('Bare','Fill',solid('Opacity(Base.Ground.Page.Color,40%)'),{role:'Surface'}),attr('Caption','Fill'," +
      ink +
      ")]}},contrast:[{face:'Band',under:'Background'},{front:'Caption',back:'Band'},{role:'Base.Ground.Ink.Color',back:'Band',name:'帯の字',kind:'text'},{role:'Base.Ground.Ink.Color',back:'Bare',name:'裸の字',kind:'text'}]",
    ["Background", "Band", "Bare", "Caption"],
  ),
  // 透ける帯をそのまま受け継ぎ、その下の面だけを変える部品。
  ...part(
    "CMP-000916",
    "Pane",
    "styles:{Primary:{extends:{from:'Film.Primary',reason:'試験'},tokens:[attr('Background','Fill'," +
      sheet +
      ")]}}",
    ["Background", "Band", "Bare", "Caption"],
  ),
  // 意味の種別の前景と、操作の状態・同じ種別を持つ面。
  ...part(
    "CMP-000917",
    "Flag",
    "styles:{Primary:{tokens:[attr('Background','Fill',{Default:" +
      sheet +
      ",Hover:" +
      page +
      ",Error:" +
      page +
      "}),attr('Caption','Fill',{Default:" +
      ink +
      ",Error:" +
      ink +
      ",Warning:" +
      ink +
      "})]}}",
    ["Background", "Caption"],
  ),
});
describe("評価の下地", () => {
  let e: Evaluated;
  before(async () => {
    const root = area("contrast");
    writeDefinitions(root, files());
    e = await evaluate(root, "UI-000901");
  });
  after(clean);
  const at = (place: string) =>
      must(e.pairs["nova/dusk"]).filter((p) => p.place.startsWith(place)),
    back = (place: string) =>
      at(place).map((p) => [
        p.place,
        p.back.replace("Semantic.Components.", ""),
      ]);
  test("宣言のない前景は、同じ部品の面に状態ごとに載る", () =>
    assert.deepEqual(back("Cell / Primary / Caption").sort(), [
      [
        "Cell / Primary / Caption / Default",
        "Cell.Primary.Background.Fill.Default",
      ],
      [
        "Cell / Primary / Caption / Selected",
        "Cell.Primary.Background.Fill.Selected",
      ],
    ]));
  test("宣言した面・状態の条件・透ける面の下に従う", () => {
    assert.deepEqual(back("Cell / Primary / Strip"), [
      ["Cell / Primary / Strip", "Cell.Primary.Band.Fill"],
    ]);
    assert.deepEqual(back("Cell / Primary / Hint"), [
      [
        "Cell / Primary / Hint / Default",
        "Cell.Primary.Background.Fill.Default",
      ],
    ]);
    assert.deepEqual(back("Cell / Primary / Over"), [
      ["Cell / Primary / Over", "Cell.Primary.Band.Fill"],
    ]);
  });
  test("図柄は 3:1、文字は 4.5:1 で評価し、部位の名前では決めない", () => {
    assert.deepEqual(
      [...new Set(at("Cell / Primary / Glyph").map((p) => p.kind + p.need))],
      ["graphic3"],
    );
    assert.deepEqual(
      [...new Set(at("Cell / Primary / Caption").map((p) => p.kind + p.need))],
      ["text4.5"],
    );
  });
  test("付随の色は合否に数えず、理由と参考の比を残す", () => {
    const [extra] = at("Label / Primary / Extra"),
      [caption] = at("Label / Primary / Caption");
    assert.equal(must(extra).ratio, null);
    assert.match(must(extra).reason, /付随・装飾/);
    assert.equal(typeof must(extra).reference, "number");
    assert.equal(typeof must(caption).ratio, "number");
  });
  test("中で決まる組は、入れた部品の側で一度だけ数える", () =>
    assert.deepEqual(
      at("Rack").filter((p) => p.kind === "text"),
      [],
    ));
  test("置き場所を変えた親の宣言が、中の部品の宣言より優先する", () =>
    assert.deepEqual(back("Tray / Primary / Slot.Caption"), [
      ["Tray / Primary / Slot.Caption", "Tray.Primary.Background.Fill"],
    ]));
  test("二段の入れ子では、いちばん外側の宣言が優先する", () =>
    assert.deepEqual(back("Cart / Primary / Deck.Slot.Caption"), [
      ["Cart / Primary / Deck.Slot.Caption", "Cart.Primary.Background.Fill"],
    ]));
  test("同じ前景と面でも、透けた先の面が違えば別に数える", () => {
    const film = at("Film / Primary / Caption"),
      pane = at("Pane / Primary / Caption");
    assert.equal(film.length, 1);
    assert.equal(pane.length, 1);
    assert.notEqual(film[0]?.ratio, pane[0]?.ratio);
  });
  test("役割を置く宣言は、下の面・継承・置いた場所の順に下地を決める", () => {
    const ratio = (place: string) => at(place).map((p) => p.ratio);
    // 下の面が決まれば評価し、受け継いだ部品では、その部品の下の面で評価する。
    assert.equal(ratio("帯の字 / Film").length, 1);
    assert.equal(ratio("帯の字 / Pane").length, 1);
    assert.deepEqual(ratio("帯の字 / Film"), ratio("Film / Primary / Caption"));
    assert.deepEqual(ratio("帯の字 / Pane"), ratio("Pane / Primary / Caption"));
    // 下の面がなければ、背景の色を仮定しない。
    const bare = at("裸の字");
    assert.deepEqual(
      bare.map((p) => p.ratio),
      [null],
    );
    assert.match(must(bare[0]).reason, /透けている/);
  });
  test("意味の種別は、同じ種別の面と、操作の状態の面のすべてで評価する", () =>
    assert.deepEqual(
      back("Flag / Primary / Caption").sort(),
      [
        [
          "Flag / Primary / Caption / Default",
          "Flag.Primary.Background.Fill.Default",
        ],
        [
          "Flag / Primary / Caption / Error",
          "Flag.Primary.Background.Fill.Error",
        ],
        [
          "Flag / Primary / Caption / Error × Hover",
          "Flag.Primary.Background.Fill.Hover",
        ],
        [
          "Flag / Primary / Caption / Hover",
          "Flag.Primary.Background.Fill.Hover",
        ],
        [
          "Flag / Primary / Caption / Warning",
          "Flag.Primary.Background.Fill.Default",
        ],
        [
          "Flag / Primary / Caption / Warning × Hover",
          "Flag.Primary.Background.Fill.Hover",
        ],
      ].sort(),
    ));
});
/** 属性の一覧だけを変えた小さな部品。面は Background、ほかは要素に結ぶ。 */
const small = (
  id: string,
  key: string,
  attributes: Record<string, string>,
  rest = "",
  slots: Slots = {},
) =>
  part(
    id,
    key,
    `styles:{Primary:{tokens:[${Object.entries(attributes)
      .map(
        ([k, v]) =>
          `attr('${k}','Fill',${v}${/^(?:Band|Track)$/.test(k) ? ",{role:'Surface'}" : ""})`,
      )
      .join(",")}]}}${rest}`,
    // 置いた部品の初期値（部位の経路）は、置いた部品が描く。
    Object.keys(attributes).filter((k) => !k.includes(".")),
    slots,
  );
const veil = "solid('Opacity(Base.Ground.Page.Color,40%)')",
  /** 標準は淡い面、ホバーは文字と同じ色の面。下の面を取り違えると、読めない組が合格に見える。 */
  turning = `{Default:${sheet},Hover:${ink}}`,
  onBand = "{face:'Band',under:'Background'},{front:'Caption',back:'Band'}";
const placing = (name: string, kind: string) =>
  `{role:'Base.Ground.Ink.Color',back:'Background',name:'${name}',kind:'${kind}'}`;
const traps = (): Record<string, string> => ({
  ...minimal(),
  ...small(
    "CMP-000911",
    "Turn",
    { Background: turning, Band: veil, Caption: ink },
    `,contrast:[${onBand},{role:'Base.Ground.Ink.Color',back:'Band',name:'帯の字',kind:'text'}]`,
  ),
  ...small(
    "CMP-000912",
    "Alarm",
    {
      Background: turning,
      Band: `{Default:${veil},Hover:${veil}}`,
      Caption: `{Default:${ink},Error:${ink}}`,
    },
    `,contrast:[${onBand}]`,
  ),
  ...small(
    "CMP-000913",
    "Mark",
    { Background: sheet, Caption: page },
    `,contrast:[${placing("図柄", "graphic")}]`,
  ),
  ...small("CMP-000914", "Label", { "Slot.Caption": ink }, ``, {
    Slot: "Mark.Primary",
  }),
  ...small(
    "CMP-000915",
    "Both",
    { Background: sheet },
    `,contrast:[${placing("両方の図柄", "graphic")},${placing("両方の文字", "text")}]`,
  ),
  ...small("CMP-000916", "Mist", { Background: veil, Caption: ink }),
  ...small(
    "CMP-000917",
    "Floor",
    { Background: sheet },
    `,contrast:[{face:'Slot.Background',under:'Background'}]`,
    { Slot: "Mist.Primary" },
  ),
  ...small(
    "CMP-000918",
    "Rail",
    { Track: sheet, Background: veil, Caption: ink },
    ",contrast:[{face:'Background',under:'Track'}]",
  ),
  ...small(
    "CMP-000919",
    "Holder",
    { Note: ink },
    `,contrast:[{front:'Note',back:'Slot.Background'}]`,
    { Slot: "Rail.Primary" },
  ),
  ...small(
    "CMP-000920",
    "Bar",
    { Background: sheet },
    `,contrast:[${placing("中の字", "text")}]`,
  ),
  ...small("CMP-000921", "Shell", { "Slot.Background": ink }, ``, {
    Slot: "Bar.Primary",
  }),
  ...small("CMP-000922", "Calm", {
    Background: `{Neutral:${sheet},Success:${ink},Error:${page}}`,
    Caption: `{Neutral:${ink},Error:${ink}}`,
  }),
  ...small("CMP-000923", "Quiet", {
    Background: `{Neutral:${sheet},Error:${page}}`,
    Caption: `{Neutral:${ink},Success:${ink}}`,
  }),
  ...small("CMP-000924", "Still", {
    Background: `{Neutral:${sheet},Success:${page}}`,
    Caption: ink,
  }),
  ...small("CMP-000925", "Plain", { Background: sheet, Icon: ink }),
  // 面・下の面だけが意味の種別を持つ。
  ...small("CMP-000926", "Link", {
    Background: `{Neutral:${sheet},Error:${ink}}`,
    Caption: `{Default:${page},Hover:${ink}}`,
  }),
  ...small(
    "CMP-000927",
    "Belt",
    {
      Background: turning,
      Band: `{Default:${sheet},Error:${veil}}`,
      Caption: ink,
    },
    `,contrast:[${onBand},{role:'Base.Ground.Ink.Color',back:'Band',name:'帯の上の字',kind:'text'}]`,
  ),
  // 標準と Neutral を両方持つ一覧と、Neutral だけを持つ一覧。
  ...small("CMP-000928", "Pair", {
    Background: `{Neutral:${sheet},Success:${page}}`,
    Caption: `{Default:${sheet},Neutral:${ink}}`,
  }),
  // 選択中は現れない前景。選択の値は、下の面と前景だけが持つ。
  ...small(
    "CMP-000929",
    "Gone",
    {
      Background: `{Default:${sheet},Selected:${ink}}`,
      Band: veil,
      Caption: `{Default:${ink},Selected:${page}}`,
    },
    ",contrast:[{face:'Band',under:'Background'},{front:'Caption',back:'Band',without:'Selected'}]",
  ),
  // 基準の状態では現れない前景。基準の値は、ほかの状態の値として残る。
  ...small(
    "CMP-000930",
    "Peek",
    {
      Background: `{Default:${sheet},Hover:${page},Selected:${ink}}`,
      Caption: `{Default:${ink},Focus:${page}}`,
    },
    ",contrast:[{front:'Caption',back:'Background',without:'Default'}]",
  ),
  ...small(
    "CMP-000931",
    "Alert",
    {
      Background: `{Neutral:${sheet},Success:${page},Error:${ink}}`,
      Caption: `{Neutral:${ink},Success:${ink}}`,
    },
    ",contrast:[{front:'Caption',back:'Background',without:'Neutral'}]",
  ),
  ...small(
    "CMP-000934",
    "Lift",
    { Background: `{Default:${ink},Hover:${sheet}}`, Caption: ink },
    ",contrast:[{front:'Caption',back:'Background',without:'Default'}]",
  ),
  ...small(
    "CMP-000935",
    "Hint",
    {
      Background: `{Default:${ink},Hover:${sheet}}`,
      Caption: `{Default:${ink},Error:${ink}}`,
    },
    ",contrast:[{front:'Caption',back:'Background',without:'Default'}]",
  ),
  ...small(
    "CMP-000936",
    "Haze",
    {
      Background: `{Default:${ink},Hover:${sheet}}`,
      Band: veil,
      Caption: `{Default:${ink},Error:${ink}}`,
    },
    ",contrast:[{face:'Band',under:'Background'},{front:'Caption',back:'Band',without:'Default'}]",
  ),
  // 内側の部品が宣言した下の面だけが、選択の値を持つ。
  ...small(
    "CMP-000932",
    "Seg",
    { Background: veil, Track: `{Default:${sheet},Selected:${ink}}` },
    ",contrast:[{face:'Background',under:'Track'}]",
  ),
  ...small(
    "CMP-000933",
    "Hold",
    { Note: ink },
    `,contrast:[{front:'Note',back:'Slot.Background',without:'Selected'}]`,
    { Slot: "Seg.Primary" },
  ),
});
describe("取り違えると合格に見える組", () => {
  let e: Evaluated, lent: Evaluated;
  before(async () => {
    const [root, other] = [area("traps"), area("traps-lent")],
      f = traps(),
      swap = (file: string, from: string, to: string) => {
        const next = must(f[file])
          // 足した前景も、置き場所を持つ。
          .replace(
            "children:[{value:bind('children')}]",
            "children:[{part:'Icon',of:'@Text',children:[{value:bind('children')}]}]",
          )
          .replace(from, to)
          .replace("import {attr,bind,type", "import {attr,bind,solid,type");
        assert.ok(next.includes(to));
        return { [file]: next };
      };
    writeDefinitions(root, f);
    // 寸法の提供元に、評価の宣言とその対象を足す。
    writeDefinitions(other, {
      ...f,
      ...swap(
        "CMP-000901/definition.ts",
        "styles:{Bare:{extends:{from:'Core',reason:'共通の寸法'}}",
        `contrast:[{front:'Icon',outside:'漏れ'},${placing("漏れた字", "text")}],styles:{Bare:{extends:{from:'Core',reason:'共通の寸法'},tokens:[attr('Icon','Fill',${ink}),attr('Background','Fill',${sheet})]}`,
      ),
    });
    [e, lent] = await Promise.all([
      evaluate(root, "UI-000901"),
      evaluate(other, "UI-000901"),
    ]);
  });
  after(clean);
  const rows = (from: Evaluated, place: RegExp) =>
      must(from.pairs["nova/dusk"]).filter((p) => place.test(p.place)),
    /** 場所ごとの、基準に届くか（true・false）と、未評価の理由。 */
    result = (place: RegExp) =>
      Object.fromEntries(
        rows(e, place).map((p) => [
          p.place.replace(/^.* \/ Primary(?: \/ )?/, ""),
          p.ratio === null ? p.reason : p.ratio >= p.need,
        ]),
      );
  test("下の面だけが持つ状態も、その状態の下の面で評価する", () => {
    assert.deepEqual(result(/^Turn \/ Primary \/ Caption/), {
      "Caption / Default": true,
      "Caption / Hover": false,
    });
    assert.deepEqual(result(/^帯の字/), { "": true, Hover: false });
  });
  test("意味の種別と操作の状態の組でも、下の面を操作の状態で選ぶ", () =>
    assert.deepEqual(result(/^Alarm \/ Primary \/ Caption/), {
      "Caption / Default": true,
      "Caption / Hover": false,
      "Caption / Error": true,
      "Caption / Error × Hover": false,
    }));
  test("文字と図柄は、同じ色の組でも別に評価する", () => {
    assert.deepEqual(
      rows(e, /^両方の/)
        .map((p) => p.kind)
        .sort(),
      ["graphic", "text"],
    );
    assert.deepEqual(
      rows(e, /^Label/).map((p) => p.kind),
      ["text"],
    );
  });
  test("使う部品の面を変えたら、その面に置く役割も評価し直す", () =>
    assert.deepEqual(
      rows(e, /^中の字/).map((p) => [
        p.place,
        must(p.ratio ?? undefined) >= p.need,
      ]),
      [
        ["中の字 / Shell / Primary", false],
        ["中の字 / Bar / Primary", true],
      ],
    ));
  test("下の面は、面を持つ部品の内側・外側のどちらに書いても効く", () => {
    for (const place of [/^Floor \/ .*Caption/, /^Holder \/ .*Note/])
      assert.deepEqual(
        rows(e, place).map((p) => p.ratio === null),
        [false],
      );
    assert.deepEqual(
      rows(e, /^Mist \/ .*Caption/).map((p) => p.ratio),
      [null],
    );
  });
  test("基準が Neutral の一覧でも、すべての種別を基準の値と組む", () => {
    assert.deepEqual(result(/^Calm/), {
      "Caption / Neutral": true,
      "Caption / Success": false,
      "Caption / Error": true,
    });
    assert.deepEqual(result(/^Quiet/), {
      "Caption / Neutral": true,
      "Caption / Success": true,
      "Caption / Error": true,
    });
    assert.deepEqual(result(/^Still/), {
      "Caption / Neutral": true,
      "Caption / Success": true,
    });
  });
  test("面か下の面だけが意味の種別を持つときも、操作の状態との組を評価する", () => {
    assert.equal(result(/^Link/)["Caption / Error × Hover"], false);
    assert.equal(result(/^Belt/)["Caption / Error × Hover"], false);
    assert.equal(result(/^帯の上の字/)["Error × Hover"], false);
  });
  test("標準と Neutral の両方を持つ一覧では、どちらの行も残す", () => {
    const pair = result(/^Pair \/ Primary \/ Caption/);
    assert.equal(pair["Caption / Default"], false);
    assert.equal(pair["Caption / Neutral"], true);
  });
  test("現れない状態は、前景・面・下の面のどれが持っていても評価しない", () =>
    assert.deepEqual(result(/^Gone \/ Primary \/ Caption/), {
      "Caption / Default": true,
    }));
  test("基準の状態で現れない前景も、ほかの状態では基準の値で評価する", () => {
    assert.deepEqual(result(/^Peek \/ Primary \/ Caption/), {
      "Caption / Focus": false,
      "Caption / Hover": true,
      "Caption / Selected": false,
    });
    assert.deepEqual(result(/^Lift \/ Primary \/ Caption/), {
      "Caption / Hover": true,
    });
    for (const place of [
      /^Hint \/ Primary \/ Caption/,
      /^Haze \/ Primary \/ Caption/,
    ])
      assert.deepEqual(result(place), {
        "Caption / Error × Hover": true,
        "Caption / Hover": true,
      });
    assert.equal(result(/^Alert/)["Caption / Error"], false);
    assert.equal(result(/^Alert/)["Caption / Neutral"], undefined);
  });
  test("現れない状態は、内側の部品が宣言した下の面のものも書ける", () =>
    assert.deepEqual(result(/^Hold \/ Primary \/ Note/), {
      "Note / Default": true,
    }));
  test("寸法だけを受け継いだ部品へ、提供元の評価の宣言は及ばない", () => {
    const others = (from: Evaluated) =>
      rows(from, /^(?!.*Slab)/)
        .map((p) => `${p.place} ${p.ratio} ${p.reason}`)
        .sort();
    assert.ok(rows(lent, /Slab/).length > rows(e, /Slab/).length);
    assert.deepEqual(others(lent), others(e));
  });
});
