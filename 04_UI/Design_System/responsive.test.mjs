import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
// 表示幅の既定値は閲覧画面（docs.js）を正本とし、レスポンシブ設計の表はその写しとして一致を確かめる。
test('表示幅の既定値はレスポンシブ設計の表と閲覧画面で一致する',()=>{
 const script=readFileSync(new URL('../Assets/Viewer/Scripts/docs.js',import.meta.url),'utf8')
 const block=script.slice(script.indexOf('const viewports={'),script.indexOf('};',script.indexOf('const viewports={')))
 const presets=[...block.matchAll(/\{name:"([^"]+)",w:(\d+),h:(\d+),env:"([^"]+)",purpose:"([^"]+)"\}/g)].map(m=>[m[1],m[2]+' × '+m[3],m[4],m[5]])
 const limit=script.match(/const customLimit=\{w:\[(\d+),(\d+)\],h:\[(\d+),(\d+)\]\}/)
 const page=readFileSync(new URL('./Guidelines/responsive.html',import.meta.url),'utf8')
 const table=page.slice(page.indexOf('<section id="presets"'),page.indexOf('</section>',page.indexOf('<section id="presets"')))
 const rows=[...table.matchAll(/<tr><th scope="row">([^<]+)<\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(m=>[m[1].replace('（既定）',''),m[2],m[3],m[4]])
 assert.equal(presets.length,8)
 assert.deepEqual(rows.slice(0,-1),presets)
 assert.equal(rows.at(-1)[0],'Custom')
 assert.equal(rows.at(-1)[1],`幅 ${limit[1]}〜${limit[2]}・高さ ${limit[3]}〜${limit[4]}`)
 assert.match(table,/Desktop（既定）/)
})

// 共通設計の Preview の表示幅は、閲覧画面の既定の幅と Custom の幅の範囲を写す（D8）。
test('Preview の表示幅の選択肢は閲覧画面の既定の幅と一致する',()=>{
 const script=readFileSync(new URL('../Assets/Viewer/Scripts/docs.js',import.meta.url),'utf8')
 const block=script.slice(script.indexOf('const viewports={'),script.indexOf('};',script.indexOf('const viewports={')))
 const viewer=[...block.matchAll(/"([\w-]+)":\{name:"([^"]+)",w:(\d+),/g)].map(m=>[m[1],m[2],Number(m[3])])
 const source=readFileSync(new URL('./viewports.ts',import.meta.url),'utf8')
 const gallery=[...source.matchAll(/\{key:'([\w-]+)',name:'([^']+)',w:(\d+)\}/g)].map(m=>[m[1],m[2],Number(m[3])])
 assert.deepEqual(gallery,viewer)
 const limit=script.match(/const customLimit=\{w:\[(\d+),(\d+)\]/)
 assert.match(source,new RegExp('customWidth=\\{min:'+limit[1]+',max:'+limit[2]+'\\}'))
})
