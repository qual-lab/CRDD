/**
 * @packageDocumentation
 * @responsibility 架空の最小の定義一式。CRDD の部品・役割・ブランド・素材の名前を使わず、必須の共通契約だけで組み立てる。 必須なのは、根の部位 Container、属性・状態の型、UI・部品の置き場所、下地と文字の役割、識別色（brand.mark）、幅と入力方式の条件。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
/** 名前だけを変えた構成を比べられるよう、技術名を引数にする。 */
export type Names = {
  ui: string;
  sizer: string;
  bare: string;
  /** ほかの部品が受け継ぎ、自身の根で描く寸法を持つ Variant。 */
  core: string;
  letter: string;
  note: string;
  tile: string;
};
export const names: Names = {
  ui: "Acme",
  sizer: "Slab",
  bare: "Bare",
  core: "Core",
  letter: "Script",
  note: "Note",
  tile: "Tile",
};
const color = (...c: number[]) => ({
    $type: "color",
    $value: { colorSpace: "srgb", components: c, alpha: 1 },
  }),
  px = (value: number) => ({
    $type: "dimension",
    $value: { value, unit: "px" },
  });
const role = (type: string, change: string, more: object = {}) => ({
    $type: type,
    $extensions: { design: { change, ...more } },
  }),
  ui = (v: object) =>
    `import type {UIDefinition} from '@crdd/design'\nexport default ${JSON.stringify(v)} satisfies UIDefinition\n`;
const json = (v: unknown) => `${JSON.stringify(v, null, 1)}\n`;
const part = (id: string, ui: string, namespace: string, key: string) =>
  "# " +
  id +
  " " +
  key +
  "\n\n- " +
  id.slice(0, 3) +
  " ID: `" +
  id +
  "`\n- 定義版: 1\n- 状態: 試験用\n- 所属: [" +
  ui +
  "](../" +
  ui +
  "/ui_definition.md)\n- 技術キー: `Components/" +
  key +
  "`\n- 対象資産版: `t.1`\n- 操作見本: [" +
  key +
  "](../../Design_System/Products/" +
  namespace +
  "/Components/" +
  key +
  "/index.html)\n\n## 概要と責務\n\n" +
  key +
  " の目的。\n\n### 使い方\n\n" +
  key +
  " の使い方。\n\n## 適用条件・保証\n\nなし\n";
/** 見本の掲載情報と値。properties は、対象そのものへ渡す公開入力。 */
const page = (key: string, sample: object, category = "Surfaces") =>
  json({
    page: {
      category,
      path: `Components/${key}/index.html`,
      viewpoint: `${key} を比べる。`,
      format: "arrangement",
    },
    ...sample,
  });
/** 画面の定義書。 */
export const screenDocument = (id: string, ui: string, name: string): string =>
  `# ${id} ${name}\n\n- SCR ID: \`${id}\`\n- 定義版: 1\n- 状態: 試験用\n- 所属: [${ui}](../${ui}/ui_definition.md)\n- 対象資産版: \`t.1\`\n\n## 概要と責務\n\n${name}の目的。\n\n<a id="k001"></a>\n### K001 選び方\n\n${name}の選び方。\n`;
/** 一つの部品のファイル。definition は定義の本文、sample は見本（sample.json）の page を除く項目。 */
export type PartFiles = {
  id: string;
  ui: string;
  namespace: string;
  key: string;
  definition: string;
  /** 定義の前に置く、表示用の計算など。 */
  before?: string;
  sample: object;
};
export function partFiles(p: PartFiles): Record<string, string> {
  const at = `${p.id}/`;
  return {
    [`${at}component_definition.md`]: part(p.id, p.ui, p.namespace, p.key),
    [`${at}definition.ts`]:
      (p.before ??
        `import {${["attr", "bind", "solid"].filter((x) => p.definition.includes(`${x}(`)).join(",")},type Definition} from '@crdd/design'\n`) +
      "export default " +
      p.definition +
      " satisfies Definition\n",
    [`${at}Samples/sample.json`]: page(p.key, p.sample),
  };
}
/** UI-000901 と部品3件の定義。ファイルの相対パス → 本文。 */
export function minimal(n: Names = names): Record<string, string> {
  const base = "UI-000901",
    own = { ui: base, namespace: n.ui },
    sample = (children: string) => ({ properties: { children } });
  return {
    [`${base}/definition.ts`]: ui({
      id: base,
      namespace: n.ui,
      defaultBrand: "nova",
      conditions: {
        narrow: { basis: "viewport", maxWidth: 500 },
        coarse: { pointer: "coarse" },
      },
    }),
    [`${base}/ui_definition.md`]: `# ${base} ${n.ui}\n`,
    [`${base}/Assets/assets.json`]: json([
      {
        kind: "Logos",
        file: "nova.svg",
        name: "架空の印",
        source: "試験用に作成",
        license: "試験用",
      },
    ]),
    [`${base}/Assets/Logos/nova.svg`]:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M1 1h6v6H1z"/></svg>\n',
    [`${base}/Brands/nova/brand.json`]: json({
      name: "Nova",
      logo: "nova.svg",
      image: "nova.svg",
      icons: {},
      defaultTheme: "dusk",
      themes: { dawn: { name: "Dawn" }, dusk: { name: "Dusk" } },
    }),
    [`${base}/Brands/nova/identity.tokens.json`]: json({
      brand: {
        mark: color(0.2, 0.2, 0.6),
      },
    }),
    [`${base}/Brands/nova/Themes/dawn.tokens.json`]: json({
      Semantic: {
        Base: {
          Ground: {
            Page: { Color: color(1, 1, 1) },
            Ink: { Color: color(0.1, 0.1, 0.1) },
            Sheet: { Color: color(0.9, 0.9, 1) },
          },
        },
      },
    }),
    [`${base}/Brands/nova/Themes/dusk.tokens.json`]: json({
      Semantic: {
        Base: {
          Ground: {
            Page: { Color: color(0, 0, 0) },
            Ink: { Color: color(0.95, 0.95, 0.95) },
            Sheet: { Color: color(0.1, 0.1, 0.3) },
          },
        },
      },
    }),
    [`${base}/Tokens/base.tokens.json`]: json({
      $extensions: {
        design: {
          contrasts: [
            {
              name: "地の文字",
              kind: "text",
              front: ["Ground.Ink.Color"],
              back: ["Ground.Page.Color"],
            },
          ],
        },
      },
      Semantic: {
        Base: {
          Ground: {
            Page: {
              Color: {
                ...role("color", "最背面", { required: "theme", canvas: true }),
                $description: "下地",
              },
            },
            Ink: {
              Color: {
                ...role("color", "読む文字", { required: "theme" }),
                $description: "文字",
              },
            },
            Sheet: {
              Color: {
                ...role("color", "面を分ける", { required: "theme" }),
                $description: "札の面",
              },
            },
          },
          Lettering: {
            Note: {
              FontSize: {
                ...px(15),
                ...role("dimension", "読みやすさ", {
                  conditions: { narrow: px(13).$value },
                }),
                $description: "注記の大きさ",
              },
            },
          },
        },
      },
    }),
    [`${base}/Samples/sample.json`]: json({
      guide: { stage: { text: "Ground.Ink.Color" } },
    }),
    ...partFiles({
      ...own,
      id: "CMP-000901",
      key: n.sizer,
      definition: `{kind:'Components',owner:'${n.sizer}',properties:{children:'slot?'},styles:{${n.bare}:{extends:{from:'${n.core}',reason:'共通の寸法'}},${n.core}:{tokens:[attr('Container','WidthMode','Value.Auto'),attr('Container','HeightMode','Value.Auto'),attr('Container','Width','Value.100%'),attr('Container','Height','Value.100%')]}},composition:{part:'Container',of:'@Region',children:[{value:bind('children')}]}}`,
      sample: sample("土台"),
    }),
    ...partFiles({
      ...own,
      id: "CMP-000902",
      key: n.letter,
      definition: `{kind:'Components',owner:'${n.letter}',properties:{children:'slot?'},styles:{${n.note}:{extends:{from:'${n.sizer}.${n.core}',reason:'共通の寸法'},tokens:[attr('Glyphs','FontSize','Base.Lettering.Note.FontSize'),attr('Glyphs','LineHeight','Value.1.5')]}},composition:{part:'Glyphs',of:'@Text',children:[{value:bind('children')}]}}`,
      sample: sample("文字"),
    }),
    ...partFiles({
      ...own,
      id: "CMP-000903",
      key: n.tile,
      definition: `{kind:'Components',owner:'${n.tile}',properties:{children:'slot?'},styles:{Primary:{extends:{from:'${n.sizer}.${n.core}',reason:'共通の寸法'},tokens:[attr('Background','Fill',solid('Base.Ground.Sheet.Color')),attr('Caption','Fill',solid('Base.Ground.Ink.Color')),attr('Container','PaddingInline','Value.9px')]}},composition:{part:'Container',of:'@Region',children:[{part:'Caption',of:'${n.letter}.${n.note}',children:[{value:bind('children')}]}]}}`,
      sample: sample("札"),
    }),
  };
}
/** 定義の一式を、対象の先頭の 04_UI/Definitions へ書く。 */
export function writeDefinitions(
  root: string,
  files: Readonly<Record<string, string>>,
): void {
  for (const [path, body] of Object.entries(files)) {
    const file = join(root, "04_UI/Definitions", path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
}
/** 共通の定義を受け継ぐ架空の製品。固有の部品を一つ持ち、withPages では画面と試行も一つずつ持つ。 */
export function child(
  {
    id,
    namespace,
    udc,
    key,
    scr,
  }: { id: string; namespace: string; udc: string; key: string; scr?: string },
  n: Names = names,
): Record<string, string> {
  return {
    [`${id}/definition.ts`]: ui({ id, namespace, inherits: "UI-000901" }),
    [`${id}/ui_definition.md`]: `# ${id} ${namespace}\n`,
    ...partFiles({
      id: udc,
      ui: id,
      namespace,
      key,
      // 構成から生成する部品。算出値（get）・状態・処理・条件・繰り返し・差し込み・通知を、一つずつ持つ。
      before:
        "import {all,attr,bind,event,not,present,solid,type Definition} from '@crdd/design'\nimport type {" +
        key +
        "Methods as Methods," +
        key +
        "Scope as Scope} from '@ui/" +
        namespace +
        "/" +
        key +
        "'\nconst limit=3\n",
      definition: `{kind:'Components',owner:'${key}',
properties:{label:'text?',items:'text[]?',children:'slot?',folded:{type:'boolean',state:true,default:false},shown:{type:'text',get:({label}:Scope)=>(label??'').trim()},rows:{type:'Order[]',get:({items}:Scope)=>(items??[]).slice(0,limit).map((name,i)=>({name,order:i+1}))}},
types:{Order:{name:'text',order:'number'}},
events:{onOpen:{args:['text'],optional:true}},
methods:{fold({setFolded}:Methods){setFolded(old=>!old)}},
styles:{Primary:{extends:{from:'${n.sizer}.${n.core}',reason:'共通の寸法'},tokens:[attr('Background','Fill',solid('Base.Ground.Sheet.Color')),attr('Band','Fill',solid('Base.Ground.Page.Color'),{role:'Surface'}),attr('Caption','Fill',solid('Base.Ground.Ink.Color')),attr('Mark','Fill',solid('Base.Ground.Ink.Color'),{graphic:true}),attr('Stray','Fill',solid('Base.Ground.Ink.Color'))]}},
composition:{part:'Container',of:'@Region',children:[{part:'Band',of:'@Region',children:[{part:'Caption',of:'${n.letter}.${n.note}',when:present('shown'),children:[{value:bind('shown')}]},{part:'Aside',of:'${n.letter}.${n.note}',when:present('children'),children:[{value:bind('children')}]}]},{part:'Fold',of:'@Region',props:{role:'Button',expanded:not('folded'),onPress:event('fold')},children:[{value:'畳む'}]},{part:'Row',of:'@Text',when:all(not('folded'),present('rows')),each:{of:bind('rows'),as:'row',key:bind('row.order')},children:[{value:bind('row.name')}]},{part:'Mark',of:'@Text',children:[{value:'*'}]},{part:'Stray',of:'@Text',children:[{value:'外'}]},{part:'Open',of:'@Region',when:present('onOpen'),props:{role:'Button',onPress:event('onOpen',bind('shown'))},children:[{value:'開く'}]}]},contrast:[{front:'Caption',back:'Band'},{front:'Stray',outside:'置く場所で決まる'}]}`,
      sample: { properties: { children: namespace } },
    }),
    ...(scr
      ? {
          [`${scr}/screen_definition.md`]: screenDocument(scr, id, "棚"),
          [`${scr}/definition.ts`]:
            "import {bind,event,type ScreenDefinition} from '@crdd/design'\nimport type {ShelfScope as Scope} from '@ui/" +
            namespace +
            "/screens/" +
            scr +
            "'\nexport default {id:'" +
            scr +
            "',name:'Shelf',properties:{name:'text',items:'text[]',title:{get:({name}:Scope)=>name+'の棚'}},events:{open:{args:['text']}},composition:{part:'Board',of:'" +
            key +
            ".Primary',props:{label:bind('title'),items:bind('items'),onOpen:event('open')}}} satisfies ScreenDefinition\n",
          [`${scr}/Samples/sample.json`]: json({
            properties: { name: "架空", items: ["一", "二"] },
          }),
          [`${id}/Trials/trials.json`]: json({
            id,
            name: namespace,
            themes: { dawn: "Dawn", dusk: "Dusk" },
            screens: { shelf: "棚" },
            datasets: { standard: "標準" },
            plans: [
              {
                id: "one",
                name: "第一案",
                entry: "one.html",
                follows: "fixed",
                brands: ["nova"],
                previews: { shelf: "start" },
              },
            ],
          }),
          [`${id}/Trials/one.html`]:
            '<!doctype html>\n<html lang="ja"><head><meta charset="utf-8"><title>第一案</title></head><body><p id="given"></p><script>document.getElementById("given").textContent=new URLSearchParams(location.search).get("theme")</script></body></html>\n',
        }
      : {}),
  };
}
