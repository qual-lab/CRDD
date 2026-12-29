/**
 * @packageDocumentation
 * @responsibility 文言を使う、架空の製品。共通の UI（Acme）が意味を一つ、製品（Bazaar）が二つ持ち、構成の条件・部品の既定値・処理の結果・読み上げだけの文字・固有の描画から使う。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備
 * @boundary メモリ内。ファイルへの書込みは writeDefinitions が行う
 */
import assert from "node:assert/strict";
import { console_, hall, knob, study, withMethods } from "./methods.ts";
const json = (v: unknown) => `${JSON.stringify(v, null, 1)}\n`;
export const acmeStrings = "UI-000901/Strings/strings.json",
  bazaarStrings = "UI-000902/Strings/strings.json",
  dictionaryOf = (ui: string, brand: string, locale: string) =>
    `${ui}/Brands/${brand}/Strings/${locale}.json`;
export const acmeDrafts = {
    "Action.Close": { draft: "閉じる", description: "開いたものを閉じる操作" },
  },
  bazaarDrafts = {
    "Door.Leave": { draft: "部屋を出る", description: "今の部屋を離れる操作" },
    "Format.Rooms": {
      draft: "{rooms} の {count} 部屋",
      description: "選べる部屋の名前と数",
      parameters: {
        rooms: { type: "list", example: "東、西" },
        count: "number",
      },
    },
  };
/** 元の定義の一部を変える。変わらない指定は、試験の誤りとして止める。 */
export function change(
  files: Record<string, string>,
  edits: readonly (readonly [file: string, from: string, to: string])[],
): Record<string, string> {
  const out = { ...files };
  for (const [file, from, to] of edits) {
    const old = out[file] ?? "",
      next = old.replace(from, () => to);
    assert.notEqual(next, old, `${file} ${from}`);
    out[file] = next;
  }
  return out;
}
export function withStrings(): Record<string, string> {
  const at = (id: string) => `${id}/definition.ts`;
  return {
    ...change(withMethods(), [
      [
        at("UI-000901"),
        '"id":"UI-000901"',
        '"id":"UI-000901","defaultLocale":"ja-JP"',
      ],
      // 条件の両側と、処理の結果。
      [at(console_), "import {attr,", "import {str,attr,"],
      [
        at(console_),
        "role:'Button',onPress:event('later')}",
        "role:'Button',onPress:event('later'),label:choose(bind('open'),str('Acme.Action.Close'),str('Bazaar.Door.Leave'))}",
      ],
      [at(console_), "attr,bind,call,", "attr,bind,call,choose,"],
      [
        at(console_),
        "said:{type:'text',state:true,default:''}}",
        "said:{type:'text',state:true,default:''},told:{type:'str?',state:true}}",
      ],
      [
        at(console_),
        " conceal({setOpen}:Methods){setOpen(false)},",
        " conceal({setOpen,setTold}:Methods){setOpen(false);setTold(str('Acme.Action.Close'))},",
      ],
      [
        at(console_),
        " {part:'Said',of:'@Text',children:[{value:bind('said')}]},",
        " {part:'Said',of:'@Text',children:[{value:bind('said')}]},{part:'Told',of:'@Text',when:present('told'),children:[{value:bind('told')}]},",
      ],
      // 部品の既定値。
      [
        at(knob),
        "properties:{label:'text'}",
        "properties:{label:{type:'text',default:str('Bazaar.Door.Leave')},hint:{get:str('Acme.Action.Close')}}",
      ],
      [at(knob), "import {attr", "import {str,attr"],
      [
        at(knob),
        "role:'Button',onPress",
        "role:'Button',title:bind('hint'),onPress",
      ],
      // 画面。引数を持つ文。
      [at(study), "import {bind,", "import {str,bind,"],
      [
        at(study),
        "{part:'Where',of:'Knob.Primary',props:{label:bind('room.name')}}",
        "{part:'Where',of:'Knob.Primary',props:{label:bind('room.name')}},{part:'Rooms',of:'Knob.Primary',props:{label:str('Bazaar.Format.Rooms',{rooms:bind('items'),count:bind('items.length')})}}",
      ],
    ]),
    [acmeStrings]: json(acmeDrafts),
    [bazaarStrings]: json(bazaarDrafts),
  };
}
export { hall };
