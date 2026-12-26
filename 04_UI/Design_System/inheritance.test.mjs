import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {input} from './Tokens/input.ts'
import {resolveTokens} from './Tokens/compiler.ts'
import {expand} from './Contracts/attributes.ts'
import {definitions} from './Contracts/registry.ts'
import {catalog} from './catalog.ts'

// CMP 間の Token 継承と、各 Variant が自身の Token で描くこと（UI 工程の追加指示「CMP間のToken継承と描画・利用関係の是正」）。
const registered=new Map(catalog.map(x=>[x.key,x.path.split('/')[0]]))
const custom=new Set(catalog.filter(x=>x.category==='Custom').map(x=>x.key))
const themes=input.semantic.crdd
const entry=key=>input.entries.find(e=>e.key===key)
const L='Semantic.Components.ListItem.',C='Semantic.Components.ChangedFileItem.Primary.'
const resolved=(mode,key)=>JSON.stringify(themes[mode].usage[key].$value)

test('Changed File Item / Primary は List Item / Primary を継承し、余白・状態の印・行数だけを自身で持つ',()=>{
 const d=definitions.find(x=>x.owner==='ChangedFileItem')
 assert.deepEqual(d.inherits.map(i=>[i.variant,i.from,i.fromVariant]),[['Primary','ListItem','Primary']])
 assert(d.inherits[0].reason)
 // 背景（全状態）・焦点・文字・印・補足の色は継承元の Token への別名。
 for(const s of ['Default','Hover','Pressed','Disabled','Selected','SelectedHover','SelectedPressed','SelectedDisabled'])
  assert.equal(entry(C+'Background.Color.'+s).alias,L+'Primary.Background.Color.'+s)
 for(const k of ['FocusRing.Color','FocusRing.Width','Text.Color','Indicator.Width','Indicator.Color','SupportingText.Color','Container.MinHeight','Container.Gap'])
  assert.equal(entry(C+k).alias,L+'Primary.'+k)
 // 余白は自身の値（作業ツリーの密度）。
 assert.equal(entry(C+'Container.PaddingBlock').recipe,'space.cell-y')
 assert.equal(entry(C+'Container.PaddingInline').recipe,'space.file-x')
 // 状態の印・増減の行数は自身の属性で、継承の対象外。
 for(const k of ['Status.Color.Added','Increase.Color','Decrease.Color'])assert(!entry(C+k).inherited,k)
 // 経路：描画 → ChangedFileItem/Primary → ListItem/Primary → ListItem/Base → Semantic Base。
 assert.equal(entry(L+'Primary.Background.Color.Hover').alias,L+'Base.Background.Color.Hover')
 assert(entry(L+'Base.Background.Color.Hover').alias.startsWith('Semantic.Base.'))
 // 全テーマで継承元と同じ値に解決し、余白は継承元と別の値になる。
 for(const mode of Object.keys(themes)){
  for(const k of ['Background.Color.Hover','Background.Color.Selected','FocusRing.Color','Container.MinHeight'])
   assert.equal(resolved(mode,C+k),resolved(mode,L+'Primary.'+k),mode+' '+k)
  assert.notEqual(resolved(mode,C+'Container.PaddingInline'),resolved(mode,L+'Primary.Container.PaddingInline'))
 }
 // 行の間隔（lineSpacing="Tight"）は公開入力のまま。
 assert.match(readFileSync('Components/ChangedFileItem/ChangedFileItem.tsx','utf8'),/lineSpacing="Tight"/)
})

test('継承元の変更は派生先へ伝わり、派生先の変更は継承元と兄弟の Variant を変えない',()=>{
 for(const mode of Object.keys(themes)){
  // Semantic 間の別名だけを残し、それ以外（基本色・式・固定値）は解決済みの値に置き換えて、別名の経路だけを解き直す。
  const m=themes[mode]
  const base=Object.fromEntries(Object.entries(m.declarations).map(([k,v])=>typeof v.$value==='string'&&v.$value.startsWith('{Semantic.')?[k,v]:[k,m.usage[k]??m.tokens[k]]))
  const primitives={}
  const fixed={$type:'color',$value:{colorSpace:'srgb',components:[0.1,0.2,0.3],alpha:1}}
  const run=patch=>resolveTokens({...primitives,...base,...patch})
  const up=run({[L+'Primary.Background.Color.Hover']:fixed})
  assert.deepEqual(up[C+'Background.Color.Hover'].$value,fixed.$value,mode)
  const down=run({[C+'Background.Color.Hover']:fixed})
  const before=run({})
  for(const k of [L+'Primary.Background.Color.Hover',L+'Base.Background.Color.Hover',L+'Compact.Background.Color.Hover',L+'Detailed.Background.Color.Hover'])
   assert.deepEqual(down[k].$value,before[k].$value,mode+' '+k)
 }
})

test('描画：継承した属性は List Item の描画面へ届き、子孫・兄弟へ漏れない',()=>{
 const css=input.css
 // List Item の描画は局所変数を読み、各 Variant の根が自身の Token を渡す。
 assert.match(css,/\.system\.system \.list-item\{min-height:var\(--bind-ListItem-Container-MinHeight\)\}/)
 for(const v of ['Base','Primary','Compact','Detailed'])
  assert(css.includes(':is(.list-item[data-variant='+v+']){')&&css.includes('--bind-ListItem-Container-MinHeight:var(--Semantic-Components-ListItem-'+v+'-Container-MinHeight)'),v)
 // 派生先の根（Changed File Item の行）だけに派生先の Token を差し込む。
 const inject=css.split('\n').find(l=>l.startsWith('.system.system :is(.list-item[data-variant=Primary]):is(.list-item.changed-file){'))
 assert(inject)
 for(const k of ['Background-Color-Hover','Container-PaddingInline','FocusRing-Color'])assert(inject.includes(':var(--Semantic-Components-ChangedFileItem-Primary-'+k+')'),k)
 // 局所変数は要素の根で決めるため、子の List Item（入れ子）は自身の根で値を選び直す（外側の値を受け継がない）。
 for(const line of css.split('\n').filter(l=>l.includes('--bind-ListItem-')&&l.includes('{--bind-')))
  assert.match(line,/^\.system\.system :is\(\.list-item/,line)
 // 利用側が List Item の内部の変数・要素を指定しない。
 const own=readFileSync('Components/ChangedFileItem/changed_file_item.css','utf8')+readFileSync('Components/ChangedFileItem/changedFileItem.definition.ts','utf8')
 assert.doesNotMatch(own,/--item-[xy]|\.list-item-(content|leading|trailing)\b[^"]*\{[^}]*padding/)
})

test('各 Variant は自身の Token で描き、共通の値は Base が持つ',()=>{
 const css=input.css
 for(const d of definitions){
  const variants=Object.keys(d.variants??{})
  for(const a of d.attributes){
   if('input' in a.binding||a.variant===undefined)continue
   const list=[a.variant].flat()
   if(list.length<2)continue
   const states=a.source&&typeof a.source==='object'?Object.keys(a.source):['']
   for(const v of list)for(const s of states){
    const key=['Semantic',d.kind,d.owner,v,a.part,a.property,...(s&&s!=='Default'||states.length>1?[s]:[])].join('.')
    if(d.variants?.[v]===null)continue
    assert(css.includes('var(--'+key.replaceAll('.','-')+')'),key)
   }
   // 一覧の先頭（Base があれば Base）が値を持ち、他の Variant が別名で受け継ぐ。
   const head=list.includes('Base')?'Base':list[0]
   for(const e of input.entries.filter(e=>e.owner===d.owner&&e.part===a.part&&e.property===a.property&&e.variant===head))
    assert(!e.alias.startsWith('Semantic.'+d.kind+'.'+d.owner+'.')||e.alias.startsWith('Semantic.'+d.kind+'.'+d.owner+'.'+head+'.'),e.key)
  }
  // 描画の対象を持たない Variant は null で明示する（Token を使い切るための描画を作らない）。
  for(const v of variants)assert(d.variants[v]===null||typeof d.variants[v]==='string')
 }
 // List Item・Tree Item の共通属性は Base → 他の Variant の向き（逆向きの別名はない）。
 for(const owner of ['ListItem','TreeItem'])
  assert(!input.entries.some(e=>e.owner===owner&&e.variant==='Base'&&e.alias.startsWith('Semantic.Components.'+owner+'.')&&!e.alias.startsWith('Semantic.Components.'+owner+'.Base.')),owner)
 // Three Pane は Split Pane の Boundary を受け継ぐ。
 assert(input.entries.some(e=>e.owner==='MainContent'&&e.variant==='ThreePane'&&e.part==='Boundary'&&e.alias.includes('.MainContent.SplitPane.Boundary')))
})

test('幅・入力方式の条件は別名を固定値へ置き換えない',()=>{
 const css=input.css
 const blocks=css.split('\n').filter(l=>l.startsWith('@media')||l.startsWith('.system.system.system[data-narrow=true]'))
 const aliases=input.entries.filter(e=>e.alias).map(e=>'--'+e.key.replaceAll('.','-')+':')
 for(const b of blocks)for(const a of aliases)assert(!b.includes(a),a)
})

test('継承の不正を拒否する（欠落・循環・向き・重複・自己・未使用・状態・理由）',()=>{
 const base=()=>structuredClone(definitions)
 const cfi=list=>list.find(d=>d.owner==='ChangedFileItem')
 const run=list=>expand(list,registered,custom)
 assert.doesNotThrow(()=>run(base()))
 const cases={
  継承元なし:l=>{cfi(l).inherits[0].from='Missing'},
  自己:l=>{cfi(l).inherits[0].from='ChangedFileItem';cfi(l).inherits[0].fromVariant='Primary'},
  汎用からCustom:l=>{const t=l.find(d=>d.owner==='TreeItem');t.inherits=[{variant:'Primary',from:'WorkCard',fromVariant:'Primary',parts:['Background'],reason:'x'}]},
  循環:l=>{const a=l.find(d=>d.owner==='CommitHistoryItem');a.variants={Primary:'.commit-history-item'};a.inherits=[{variant:'Primary',from:'ChangedFileItem',fromVariant:'Primary',parts:['Background'],reason:'x'}];cfi(l).inherits.push({variant:'Primary',from:'CommitHistoryItem',fromVariant:'Primary',parts:['Background'],reason:'x'})},
  Patternから:l=>{cfi(l).inherits[0].from='MainContent';cfi(l).inherits[0].fromVariant='Base'},
  重複:l=>{const d=cfi(l);d.attributes.push({...d.attributes.find(a=>a.part==='Status'),part:'Background',property:'Color'})},
  未使用の部位:l=>{cfi(l).inherits[0].parts.push('Nonexistent')},
  未使用の上書き:l=>{cfi(l).inherits[0].override['Nonexistent.Color']='color.ink'},
  未知の状態:l=>{cfi(l).inherits[0].override['Background.Color']={Default:'color.clear',Unknown:'color.ink'}},
  状態をまとめて上書き:l=>{cfi(l).inherits[0].override['Background.Color']='color.clear'},
  理由なし:l=>{cfi(l).inherits[0].reason=''},
  根なし:l=>{delete cfi(l).variants},
  継承元のVariantなし:l=>{cfi(l).inherits[0].fromVariant='Missing'}
 }
  const expected={"継承元なし": "継承元なし", "自己": "継承の循環", "汎用からCustom": "継承の向きが不正", "循環": "継承の循環", "Patternから": "継承の向きが不正", "重複": "継承と固有の属性が重複", "未使用の部位": "継承する属性がない", "未使用の上書き": "外す属性が継承対象にない", "未知の状態": "継承元にない状態", "状態をまとめて上書き": "状態のある属性は状態ごとに外す", "理由なし": "理由がない", "根なし": "根・理由がない", "継承元のVariantなし": "根・理由がない"}
 for(const [name,mutate] of Object.entries(cases)){const l=base();mutate(l);assert.throws(()=>run(l),e=>e.message.includes(expected[name]),name)}
})

test('子の公開入力へ渡す属性（pass）は所有者が token() で渡し、内部の CSS を上書きしない',()=>{
 const pass=input.entries.filter(e=>e.input)
 assert(pass.length)
 for(const owner of new Set(pass.map(e=>e.owner))){
  const path=catalog.find(x=>x.key===owner).path.replace(/[^/]+$/,'')
  const source=readFileSync(path+owner+'.tsx','utf8')
  for(const e of pass.filter(x=>x.owner===owner))assert(source.includes("'"+e.part+"'")||source.includes('"'+e.part+'"'),e.key)
 }
 // Accordion Item → Container、Diff Viewer → Accordion Item は公開入力で渡す（内部の --ch-* や見出しの要素を指定しない）。
 for(const file of ['Components/AccordionItem/accordionItem.definition.ts','Components/DiffViewer/diffViewer.definition.ts','Components/DiffViewer/diff_viewer.css'])
  assert.doesNotMatch(readFileSync(file,'utf8'),/--ch-|\.container-header|\.accordion-item>\.container/,file)
 assert.doesNotMatch(readFileSync('../Definitions/SCR-000021/desk.css','utf8'),/\.commit-info \.accordion-item/)
})

test('仮置きの値（trial.*）を残さず、影・ぼかし・スクロールバーは全テーマの型付きの定義から解決する',()=>{
 const files=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(dir+'/'+f.name):[dir+'/'+f.name])
 for(const f of [...files('Tokens'),...files('Components'),...files('Patterns')].filter(f=>/\.(ts|json|css|tsx)$/.test(f)))
  assert.doesNotMatch(readFileSync(f,'utf8'),/\btrial\.(scroll-size|glass|surface-shadow|card-over-shadow|menu-shadow)\b/,f)
 for(const [mode,m] of Object.entries(themes)){
  const t=JSON.parse(readFileSync('Tokens/Brands/crdd/Themes/'+mode+'.tokens.json','utf8'))
  for(const [g,k,type] of [['size','scroll-bar','dimension'],['blur','backdrop','dimension'],['shadow','surface','shadow'],['shadow','card-hover','shadow'],['shadow','floating','shadow']]){
   assert.equal(t[g][k].$type,type,mode+' '+g+'.'+k)
   // 有効な 0・影なし（空の配列）と欠落を区別する（欠落は定義にない）。
   assert.notEqual(t[g][k].$value,undefined,mode+' '+g+'.'+k)
  }
  assert.equal(m.usage['Semantic.Components.ScrollBar.Vertical.Track.Width'].$value.value,mode==='holographic'?4:mode==='cosmos'?6:8,mode)
  assert.equal(m.tokens['Semantic.Base.Structural.Floating.Shadow'].$value.length,['default','cosmos','holographic'].includes(mode)?1:0,mode)
 }
})

test('意匠を決める直書きの値を Token に置き換えた（構造の 0・割合・座標の計算は残す）',()=>{
 const css=file=>readFileSync('Components/'+file,'utf8')
 const none=[
  ['ProgressBar/progress_bar.css',/gap:8px|48px/],['BoardColumn/board_column.css',/gap:8px/],['Dependency/dependency.css',/gap:8px|1px,transparent|17px/],
  ['LineChart/line_chart.css',/gap:8px/],['DependencyNode/dependency_node.css',/gap:6px/],['WorkTreeItem/work_tree_item.css',/gap:6px/],
  ['Timeline/timeline.css',/gap:4px|padding-inline:(4|6|8)px|line-height:1\.2|gap:0 8px|,8px\)/],['TimelineBar/timeline_bar.css',/7px|padding-inline:4px/],
  ['ExecutionMonitor/execution_monitor.css',/gap:2px|outline-offset:-2px/],['DiffViewer/diff_viewer.css',/outline-offset|padding:2px/],
  ['Tooltip/tooltip.css',/360px|1px solid|5px 10px|font:400/],['BarChart/bar_chart.css',/12px|40px|18px|160px|8px\)|1px\)|padding-inline-end:4px/],
  ['Button/button.css',/outline-offset|\+ 4px/],['FunctionBar/function_bar.css',/32px/],['ImageViewer/image_viewer.css',/outline-offset|16px/],
  ['LegendItem/legend_item.css',/-1px|-4px|4px solid|6px solid/],['MarkdownViewer/markdown_viewer.css',/outline-offset|scroll-margin|3px solid|1px solid|2px solid/],
  ['Popover/popover.css',/145px|340px|12px|margin-top:4px/],['SegmentedControl/segmentedControl.css',/outline-offset:2px\}/],['Select/select.css',/outline-offset:-2px/],
  ['TreeItem/tree_item.css',/28px|,8px\)|1px solid|-3px/],['Timeline/timeline.css',/1px/],['Container/container.css',/-1px/]
 ]
 // 残す直書きは強制色（forced-colors）の代替の線だけ（利用者の設定の色に合わせる線で、Token にしない）。
 const left=readdirSync('Components').filter(d=>!d.includes('.')).flatMap(d=>readdirSync('Components/'+d).filter(f=>f.endsWith('.css')).flatMap(f=>[...css(d+'/'+f).replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/[^;{}]*\b[1-9]\d*px[^;{}]*/g)].map(m=>d+': '+m[0].trim())))
 assert.deepEqual(left,['SegmentedControl: outline:2px solid Highlight','SegmentedControl: outline-offset:-2px'])
 for(const [file,pattern] of none)assert.doesNotMatch(css(file),pattern,file)
})
