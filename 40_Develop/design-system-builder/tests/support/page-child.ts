/**
 * @packageDocumentation
 * @responsibility 一つの UI の描画を生成し、試験が書いたページと一緒に束ねる子プロセス。製品ごとに名前の解決が違うため、試験の本体とはプロセスを分ける。
 * @trace ERB-ST-050
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { bundle } from "../../src/build/bundle.ts";
import { compose } from "../../src/build/product.ts";
import { must } from "../../src/contracts/must.ts";
const [definitions, ui, area] = process.argv.slice(2) as [
  string,
  string,
  string,
];
const { context } = await compose(definitions, ui, join(area, "work")),
  { input } = await import(
    pathToFileURL(must(context.modules["@product/runtime"])).href
  );
const [brand, { defaultTheme }] = must(
  Object.entries(input.brands as Record<string, { defaultTheme: string }>)[0],
);
writeFileSync(
  join(area, "main.tsx"),
  `import * as parts from '@crdd/design/parts'
import {DesignRoot} from '@crdd/design/web'
import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Page} from './page.tsx'
// 部品の CSS も、本番の利用側と同じ入口から読む。
export {parts}
function Root(){
 const [theme,set]=useState('${defaultTheme}')
 // 試験は、ページを作り直さずにテーマを替える。
 Object.assign(window,{pickTheme:set})
 return <DesignRoot brand="${brand}" theme={theme}><Page/></DesignRoot>
}
createRoot(document.getElementById('gallery')!).render(<Root/>)
`,
);
await bundle(
  context,
  `export const input=${JSON.stringify(input)}`,
  join(area, "main.tsx"),
  { dir: area, name: "page", global: "Page" },
);
writeFileSync(join(area, "themes.css"), input.css);
writeFileSync(
  join(area, "index.html"),
  '<!doctype html>\n<html lang="ja"><head><meta charset="utf-8"><title>試験のページ</title><link rel="stylesheet" href="themes.css"><link rel="stylesheet" href="page.css"></head><body><div id="gallery"></div><script src="page.js"></script></body></html>\n',
);
