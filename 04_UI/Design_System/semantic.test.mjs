import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {availability} from './Components/List/selection.ts'
import {input} from './Tokens/input.ts'
import {compile,resolveTokens} from './Tokens/compiler.ts'
import {expand,previewRows} from './Contracts/attributes.ts'
import {definitions} from './Contracts/registry.ts'
import {catalog,isPattern} from './catalog.ts'
const read=file=>JSON.parse(readFileSync('Tokens/'+file,'utf8'))
test('表示件数だけから左右の無効を決める',()=>{
 for(const [count,on,left,right] of [[0,false,true,true],[0,true,false,true],[1,false,false,false],[8,true,false,false]])
  assert.deepEqual(availability(count,on),{toggleDisabled:left,menuDisabled:right})
})
test('全モードの所有者・部位・状態・解決値を往復する',()=>{
 assert.equal(Object.keys(input.colors).length,142)
 for(const group of Object.values(input.semantic))for(const m of Object.values(group)){
  const resolved=m.usage
  for(const e of input.entries){
   assert.equal(resolved[e.key].$type,e.type)
   assert.equal(e.key,['Semantic',catalog.find(x=>x.key===e.owner).path.split('/')[0],e.owner,e.variant,e.part,e.property,e.state].filter(Boolean).join('.'))
   // 各 Variant は自身の Token で描く（共通の値は別名で受け継ぐが、描画の参照は自身の Token）。
   // 子の公開入力へ渡す属性（pass）は描画の規則を作らず、所有者の TSX が token() で渡す。
   if(e.input)assert.match(readFileSync(new URL('./'+catalog.find(x=>x.key===e.owner).path.replace(/[^/]+$/,'')+e.owner+'.tsx',import.meta.url),'utf8'),/\btoken\(/,e.key)
   else assert(input.css.includes('var(--'+e.key.replaceAll('.','-')+')'),e.key)
   // 別名は Base、同じ属性の状態、同じ所有者の別の Variant の同じ属性、または継承（inherits）で受け継いだ元の部品の属性だけを指す。
   const head=k=>k.slice(0,k.lastIndexOf('.')),target=input.entries.find(x=>x.key===e.alias)
   const sameOwner=target&&target.owner===e.owner&&target.part===e.part&&target.property===e.property&&target.state===e.state
   assert(!e.alias||e.alias.startsWith('Semantic.Base.')||head(e.alias)===head(e.key)||sameOwner||e.inherited&&target&&target.owner!==e.owner&&e.inherited===e.alias,e.key)
   if(!e.inherited&&target)assert.equal(target.owner,e.owner,'継承の宣言のない別の部品の参照: '+e.key)
   assert(e.variant,e.key)
  }
 }
})
test('不正な所有者・重複・状態不足と型不一致を拒否',()=>{
 const registered=new Map(catalog.map(x=>[x.key,x.path.split('/')[0]]))
 for(const mutate of [d=>d.owner='Unknown',d=>d.attributes.push(d.attributes[0]),d=>d.attributes[0].source={Hover:'color.ink'},d=>d.attributes[0].property='HeaderBackgroundColor']){
  const list=structuredClone(definitions);mutate(list.find(d=>d.owner==='Button'));assert.throws(()=>expand(list,registered))
 }
 for(const target of ['missing','A','B'])assert.throws(()=>resolveTokens({A:{$type:'number',$value:'{'+target+'}'},B:{$type:'fontWeight',$value:600}}))
})
test('別ブランドの同名、専用テーマ、文字と寸法の上書き。未提供の組は生成しない',()=>{
 const result=compile(file=>{
  if(file==='Brands/demo/identity.tokens.json')return {brand:read('Brands/crdd/identity.tokens.json').brand,size:{control:{$type:'dimension',$value:{value:38,unit:'px'}}}}
  if(file==='Brands/demo/Themes/ink.tokens.json')return {...read('Brands/crdd/Themes/default.tokens.json'),text:{nav:{$type:'dimension',$value:{value:16,unit:'px'}}}}
  const obj=read(file)
  if(file==='resolver.json'){
   obj.modifiers.brand={default:'crdd',contexts:{crdd:obj.sets.brand.sources,demo:[{$ref:'Brands/demo/identity.tokens.json'}]}}
   delete obj.sets.brand;obj.resolutionOrder[1].$ref='#/modifiers/brand'
   obj.modifiers.theme.contexts.ink=[{$ref:'Brands/demo/Themes/ink.tokens.json'}]
  }
  if(file==='Brands/assets.json')obj.demo={...obj.crdd,themes:{default:{name:'Default',source:'snow'},ink:{name:'Ink',source:'ink',profile:'default'}}}
  return obj
 })
 const {demo,crdd}=result.semantic
 assert.deepEqual(Object.keys(demo),['default','ink'])
 assert(!crdd.ink)
 assert.notDeepEqual(demo.default.tokens['Semantic.Base.Structural.Canvas.Color'],crdd.default.tokens['Semantic.Base.Structural.Canvas.Color'])
 assert.equal(demo.default.tokens['Semantic.Base.Interactive.Control.Height'].$value.value,38)
 assert.equal(demo.ink.usage['Semantic.Components.Tabs.Primary.Text.FontSize'].$value.value,16)
 assert(result.css.includes('[data-brand="demo"][data-mode="ink"]'))
})
test('適用先と見本の行・状態を同じ展開結果から取得する',()=>{
 const rows=owner=>previewRows(input.entries,owner)
 assert(rows('Button').every(row=>row.columns.length>0&&row.variant))
 assert(rows('IconButton').some(r=>r.variant==='Navigation'&&r.selected&&r.columns.includes('Focus')))
 assert(rows('MenuItem').some(r=>r.selected&&r.columns.includes('Focus')))
 const extra=input.entries.filter(e=>e.owner==='Button'&&e.variant==='Primary'&&e.state!=='Disabled').map(e=>({...e,variant:'Trial'}))
 const result=previewRows([...input.entries,...extra],'Button').find(r=>r.variant==='Trial')
 assert(result.columns.includes('Pressed')&&!result.columns.includes('Disabled'))
})
test('二値操作の選択中無効・補助領域と、0件時の解除を維持する',async()=>{
 const {availability}=await import('./Components/List/selection.ts')
 assert.deepEqual(availability(0,false),{toggleDisabled:true,menuDisabled:true})
 assert.deepEqual(availability(0,true),{toggleDisabled:false,menuDisabled:true})
 for(const owner of ['Button','IconButton'])assert(input.entries.some(e=>e.owner===owner&&e.variant==='Toggle'&&e.state==='SelectedDisabled'))
 assert(input.entries.some(e=>e.owner==='SplitButton'&&e.part==='Divider'))
})
const published=["Semantic.Base.Structural.Canvas.Color","Semantic.Base.Structural.Surface.Color","Semantic.Base.Structural.Raised.Color","Semantic.Base.Structural.Floating.Color","Semantic.Base.Structural.Floating.Radius","Semantic.Base.Structural.OnBand.Color","Semantic.Base.Structural.Foreground.Color","Semantic.Base.Structural.Strong.Color","Semantic.Base.Structural.Muted.Color","Semantic.Base.Structural.Divider.Color","Semantic.Base.Structural.Outline.Color","Semantic.Base.Accent.Default.Color","Semantic.Base.Interactive.Disabled.Color","Semantic.Base.Interactive.Focus.Color","Semantic.Base.Interactive.FocusOnBand.Color","Semantic.Base.Interactive.ActionHover.Color","Semantic.Base.Interactive.ItemHover.Color","Semantic.Base.Interactive.Selected.Color","Semantic.Base.Interactive.OnSelected.Color","Semantic.Base.Interactive.Indicator.Color","Semantic.Base.Interactive.SelectedHover.Color","Semantic.Base.Functional.Success.Color","Semantic.Base.Functional.Warning.Color","Semantic.Base.Functional.Error.Color","Semantic.Base.Functional.Invalid.Color","Semantic.Base.Functional.Danger.Color","Semantic.Base.Data.Primary.Color","Semantic.Base.Data.Secondary.Color","Semantic.Base.Spacing.L1.Size","Semantic.Base.Spacing.L2.Size","Semantic.Base.Spacing.L3.Size","Semantic.Base.Spacing.L4.Size","Semantic.Base.Spacing.L5.Size","Semantic.Base.Spacing.L6.Size","Semantic.Base.Spacing.L7.Size","Semantic.Base.Spacing.L8.Size","Semantic.Base.Spacing.L9.Size","Semantic.Base.Interactive.Control.Height","Semantic.Base.Structural.Surface.Radius","Semantic.Base.Interactive.Control.Radius","Semantic.Base.Structural.Divider.Width","Semantic.Base.Interactive.Focus.Width","Semantic.Base.Interactive.Focus.Offset","Semantic.Base.Interactive.FocusInset.Offset","Semantic.Base.Interactive.Disabled.Opacity","Semantic.Base.Structural.Backdrop.Blur","Semantic.Base.Structural.Surface.Shadow","Semantic.Base.Structural.Floating.Shadow","Semantic.Base.Typography.Sans.FontFamily","Semantic.Base.Typography.Mono.FontFamily","Semantic.Base.Typography.XXSmall.FontSize","Semantic.Base.Typography.XXSmall.LineHeight","Semantic.Base.Typography.XSmall.FontSize","Semantic.Base.Typography.XSmall.LineHeight","Semantic.Base.Typography.Small.FontSize","Semantic.Base.Typography.Small.LineHeight","Semantic.Base.Typography.Medium.FontSize","Semantic.Base.Typography.Medium.LineHeight","Semantic.Base.Typography.Large.FontSize","Semantic.Base.Typography.Large.LineHeight","Semantic.Base.Typography.XLarge.FontSize","Semantic.Base.Typography.XLarge.LineHeight","Semantic.Base.Typography.XXLarge.FontSize","Semantic.Base.Typography.XXLarge.LineHeight","Semantic.Base.Typography.Regular.FontWeight","Semantic.Base.Typography.Medium.FontWeight","Semantic.Base.Typography.Semibold.FontWeight","Semantic.Base.Typography.Bold.FontWeight"]
test('公開役割の集合・効果と全用途の経路を確認',()=>{
 const themes=input.semantic.crdd
 assert.equal(Object.keys(themes).length,6)
 for(const [theme,m] of Object.entries(themes)){
  assert.deepEqual(Object.keys(m.tokens).sort(),published.slice().sort())
  assert.equal(m.tokens['Semantic.Base.Structural.Backdrop.Blur'].$value.value,theme==='cosmos'?20:theme==='holographic'?16:0)
  assert.equal(m.tokens['Semantic.Base.Structural.Surface.Shadow'].$value.length,theme==='holographic'?2:0)
  for(const [key,links] of Object.entries(m.links)){
   for(const dest of links)assert(dest in m.declarations||Object.hasOwn(input.colors,dest),key+' → '+dest)
   if(links.length>1)assert(m.expressions[key],key)
  }
 }
})
test('一つの役割を変えても偶然同色の別の役割を変更しない',()=>{
 const before=input.semantic.crdd.lagoon
 for(const name of ['Interactive.Focus.Color','Functional.Error.Color','Structural.Canvas.Color','Structural.Divider.Width']){
  const key='Semantic.Base.'+name
  const token=name.endsWith('.Color')?{$type:'color',$value:'{Primitive.Color.Transparent}'}:{$type:'dimension',$value:{value:7,unit:'px'}}
  const after=compile(undefined,{lagoon:{[name]:token}}).semantic.crdd.lagoon
  assert.notDeepEqual(before.tokens[key],after.tokens[key])
  for(const k in before.usage){
   const inherits=k=>before.links[k].some(x=>x===key||x in before.usage&&inherits(x))
   if(inherits(k))assert.notDeepEqual(after.usage[k],before.usage[k],k)
   else assert.deepEqual(after.usage[k],before.usage[k],k)
  }
 }
})
test('間隔の段階を変えると、その段階を参照する利用側だけが変わる',()=>{
 const before=input.semantic.crdd.lagoon,key='Semantic.Base.Spacing.L4.Size'
 const after=compile(undefined,{lagoon:{'Spacing.L4.Size':{$type:'dimension',$value:{value:7,unit:'px'}}}}).semantic.crdd.lagoon
 const changed=Object.keys(before.usage).filter(k=>JSON.stringify(before.usage[k])!==JSON.stringify(after.usage[k]))
 assert(changed.some(k=>k.startsWith('Semantic.Components.Container.')),'Container に届く')
 const inherits=k=>before.links[k].some(x=>x===key||x in before.usage&&inherits(x))
 for(const k of changed)assert(inherits(k),k)
})
test('横・縦余白と選択線・期間角を別々に変えられる',()=>{
 const after=compile(file=>{
  const data=read(file)
  if(file==='Semantic/Base/layout.tokens.json'){
   data.space['dialog-x'].$value.value=32
   data.space['state-x'].$value.value=24
   data.size.marker.$value.value=6
  }
  return data
 })
 for(const mode of Object.keys(after.semantic.crdd)){
  const a=input.semantic.crdd[mode].usage,b=after.semantic.crdd[mode].usage
  for(const k of ['Components.StateView','Components.Dialog']){
   const key='Semantic.'+k+'.Primary.Container.Padding'
   assert.notDeepEqual(a[key+'Inline'],b[key+'Inline'])
   assert.deepEqual(a[key+'Block'],b[key+'Block'])
  }
  assert.equal(b['Semantic.Components.ListItem.Primary.Indicator.Width'].$value.value,6)
  assert.equal(b['Semantic.Components.TimelineBar.Primary.Bar.Radius'].$value.value,3)
 }
})
test('配置の間隔・入力・浮遊面・分布の余白はそれぞれ自身の利用側だけ変える',()=>{
 // 余白を受け取る所有者。所有者だけの項目は Primary の Container（Table は Cell）の、余白の種類に応じた属性。別の属性で受け取る所有者は完全な名前で示す。
 const expectedUses={
  'cell-y':'Dependency.Primary.Tools.PaddingBlock Checkbox RadioButton ChangedFileItem Table Select.Plain TextArea Tabs.Anchor TreeItem TreeItem.Grid TreeItem.Base TreeItem.Grid.Content.PaddingBlock Timeline.Primary.Tools.PaddingBlock TreeGrid.Primary.Header.PaddingBlock Board.Primary.Tools.PaddingBlock DiffViewer.Primary.FileHeader.PaddingBlock DiffViewer.Split.FileHeader.PaddingBlock CodeViewer.Primary.Lines.PaddingBlock MarkdownViewer.Primary.FlowNode.PaddingBlock MarkdownViewer.Primary.Notice.PaddingBlock',
  'cell-x':'Dependency.Primary.Tools.PaddingInline Checkbox RadioButton Table Select.Plain Tabs.Anchor RadioGroup CheckboxGroup RadioGroup.Primary.Container.PaddingBlock CheckboxGroup.Primary.Container.PaddingBlock TreeItem TreeItem.Grid TreeItem.Base TreeItem.Timeline.NameArea.PaddingInline TreeGrid.Primary.Header.PaddingInline CodeViewer.Primary.LineNumber.PaddingInline DiffViewer.Primary.LineNumber.PaddingInline DiffViewer.Primary.Mark.PaddingInline DiffViewer.Split.LineNumber.PaddingInline DiffViewer.Split.Mark.PaddingInline MarkdownViewer.Primary.FlowNode.PaddingInline Timeline.Primary.Corner.PaddingInline Timeline.Primary.All.PaddingInline',
  'compact-field-x':'Select.Compact','field-x':'TextField TextField.Search TextArea Select DateField.Date DateField.DateTime',
  'tight-gap':'Select.Plain FormField FormGroup.Vertical FormGroup.Horizontal CheckboxGroup RadioGroup DateField.Date DateField.DateTime Menu Breadcrumb.Primary.Separator.PaddingInline List.Section.Header.Gap Legend Legend.Vertical Legend.Spread LegendItem.Square.Container.PaddingInline LegendItem.Square.Container.PaddingBlock LegendItem.Circle.Container.PaddingInline LegendItem.Circle.Container.PaddingBlock LegendItem.Line.Container.PaddingInline LegendItem.Line.Container.PaddingBlock LegendItem.Arrow.Container.PaddingInline LegendItem.Arrow.Container.PaddingBlock TreeGrid.Primary.Header.ColumnGap TreeItem.Grid.Container.ColumnGap WorkCard.Primary.Content.RowGap ExpansionControl ZoomControl',
  'control-gap':'Dependency.Primary.Tools.Gap ListItem ListItem.Compact ListItem.Detailed ListItem.Base ChangedFileItem.Primary.Container.Gap Board BoardColumn.Primary.Stack.Gap BoardColumn.Primary.Stack.PaddingInline BoardColumn.Primary.Stack.PaddingBlock StateView ToolBar MarkdownViewer.Primary.Flow.Gap Link Checkbox RadioButton TextField TextField.Search MenuItem Timeline.Primary.Tools.Gap BarChart BarChart.Grouped BarChart.Stacked BarChart.PercentStacked',
  'popover-x':'Popover','popover-y':'Popover','hunk-y':'Tooltip DiffViewer.Primary.Range.PaddingBlock DiffViewer.Split.Range.PaddingBlock','tab-x':'Tabs','tab-y':'Tabs','tab-gap':'Tabs.Primary.List.Gap',
  // 一覧の行の余白。List Item の Variant ごとの値、List の見出し・子の字下げ、Changed File Item の差だけを持つ。
  'item-x':'ListItem ListItem.Compact ListItem.Base List.Section.Header.PaddingInline','item-y':'ListItem ListItem.Compact ListItem.Base List.Section.Header.PaddingBlock','item-detailed-x':'ListItem.Detailed','item-detailed-y':'ListItem.Detailed','item-detailed-gap':'ListItem.Detailed.Content.RowGap','section-indent':'List.Section.Items.PaddingInline','file-x':'ChangedFileItem'
 }
 const css=readFileSync(new URL('./Foundations/base.css',import.meta.url),'utf8')
 assert.doesNotMatch(css,/(?:gap|padding-inline|padding-left|padding-right):\s*var\(--cell-y\)/)
 // 実行モニターの狭い幅の間隔は部品自身の規則が持ち、置き場所（帯）の規則から子の要素を指定しない。
 assert.doesNotMatch(css,/monitor-trigger/)
 assert.match(readFileSync(new URL('./Components/ExecutionMonitor/execution_monitor.css',import.meta.url),'utf8'),/execution-monitor-trigger\[data-narrow=true\]\{gap:var\(--band-gap\);padding-inline:var\(--monitor-x\)/)
 for(const [part,owners] of Object.entries(expectedUses)){
  const next=compile(file=>{
   const d=read(file)
   if(file==='Semantic/Base/layout.tokens.json')d.space[part].$value.value=23
   return d
  })
  const prop=part.endsWith('gap')?'Gap':part.endsWith('-y')?'PaddingBlock':'PaddingInline'
  const expected=owners.split(' ').map(owner=>'Semantic.'+(catalog.some(x=>x.key===owner.split('.')[0]&&isPattern(x))?'Patterns.':'Components.')+(owner.split('.').length>3?owner:owner+(owner.includes('.')?'':'.Primary')+(owner==='Table'?'.Cell.':'.Container.')+prop))
  for(const [mode,{usage}] of Object.entries(next.semantic.crdd)){
   const before=input.semantic.crdd[mode].usage
   assert.deepEqual(Object.keys(usage).filter(k=>JSON.stringify(usage[k])!==JSON.stringify(before[k])).sort(),expected.sort())
  }
 }
})
test('文字は9つの視覚階層の標準書式36件だけを持ち、太さの指定・色・件数は持たない',()=>{
 const text=input.entries.filter(e=>e.owner==='Text')
 const source=(variant,property)=>text.find(e=>e.variant===variant&&e.property===property)?.recipe
 const scale={DisplayLarge:'XXLarge',HeadingLarge:'XLarge',HeadingMedium:'Large',HeadingSmall:'Medium',BodyLarge:'Small',BodyMedium:'XSmall',BodySmall:'XXSmall',MonoMedium:'XSmall',MonoSmall:'XXSmall'}
 const standard={DisplayLarge:'Semibold',HeadingLarge:'Bold',HeadingMedium:'Semibold',HeadingSmall:'Semibold',BodyLarge:'Regular',BodyMedium:'Regular',BodySmall:'Regular',MonoMedium:'Regular',MonoSmall:'Medium'}
 // 9 Variant × 4属性。Variant と太さを組み合わせた値、意味の色、件数の値はない。
 assert.equal(text.length,36)
 assert.deepEqual([...new Set(text.map(e=>e.variant))].sort(),Object.keys(scale).sort())
 assert(text.every(e=>e.part==='Text'&&e.state===''&&e.target==='[data-text='+e.variant+']'))
 for(const [v,step] of Object.entries(scale)){
  assert.equal(source(v,'FontSize'),'Base.Typography.'+step+'.FontSize',v)
  assert.equal(source(v,'LineHeight'),'Base.Typography.'+step+'.LineHeight',v)
  assert.equal(source(v,'FontFamily'),'Base.Typography.'+(v.startsWith('Mono')?'Mono':'Sans')+'.FontFamily',v)
  assert.equal(source(v,'FontWeight'),'Base.Typography.'+standard[v]+'.FontWeight',v)
 }
 // 太さの指定は Base を直接参照し、数値を書かない。
 const css=readFileSync(new URL('./Components/Text/text.css',import.meta.url),'utf8')
 for(const w of ['Regular','Medium','Semibold','Bold'])assert(css.includes('[data-weight='+w+']{font-weight:var(--Semantic-Base-Typography-'+w+'-FontWeight)}'),w)
 assert(!/font-weight:\s*\d/.test(css))
 // 意味の色・件数は表示を所有する親が持つ。
 const owner=(target)=>input.entries.filter(e=>e.target===target).map(e=>e.owner+'.'+e.variant+'.'+e.part)
 // Badge の丸印は Mark 部位、意味は状態で表し、部位名に意味を入れない。
 assert.deepEqual([...new Set(owner('.tag[data-badge=Dot]&>.tag-mark'))],['Badge.Dot.Mark'])
 // Neutral は Token を持たず、置いた場所の文字色を受け継ぐ（badge.css）。
 assert.deepEqual(input.entries.filter(e=>e.owner==='Badge'&&e.part==='Mark'&&e.property==='Color').map(e=>e.state),['Accent','Success','Warning','Error','Muted'])
 assert(!input.entries.some(e=>e.owner==='Badge'&&e.state==='Neutral'))
 assert(!input.entries.some(e=>/(Good|Warn|Bad|Focus|Muted|Accent)(Mark|Segment|Legend)$/.test(e.part)))
 assert.deepEqual(owner('.filters>.count'),['FilterBar.Primary.Count'])
 assert.deepEqual(owner('.container[data-variant=Panel]>.container-header .count.selection'),['Container.Panel.SelectionCount'])
 assert.deepEqual(owner('.accordion-item .accordion-count').filter((_,i,a)=>a.indexOf(_)===i),['AccordionItem.Primary.Count'])
 assert(!input.entries.some(e=>/data-tone/.test(e.target)))
 // 親の行高上書きは親の Part に置き、Text の名前を書式に持ち込まない。
 // 共通属性は Variant ごとに展開されるため、定義（所有者・対象）単位で数える。
 const parents=[...new Map(input.entries.filter(e=>e.property==='LineHeight'&&e.owner!=='Text'&&/\[data-text\]/.test(e.target)).map(e=>[e.owner+e.target,e])).values()]
 assert.deepEqual(parents.map(e=>e.owner).sort(),['AccordionItem','Badge','Container','Dialog','ListItem'])
 assert.equal(input.conditions.narrow['text.scale-large'].$value.value,17)
 assert.equal(input.conditions.narrow['text.scale-xlarge'].$value.value,18)
 assert.equal(input.conditions.narrow['text.scale-xxlarge'].$value.value,20)
})
test('同じ部位・属性で状態なしの値と状態別の値を混ぜない（状態別の値が出力から消えるため）',()=>{
 const keys=new Set(input.entries.map(e=>e.key))
 const hidden=[...keys].filter(k=>[...keys].some(x=>x!==k&&x.startsWith(k+'.')))
 assert.deepEqual(hidden,[])
})
test('Scroll Bar の標準の指定・角・強制配色を生成物へ出す（構築後の生成物を読む）',()=>{
 const css=readFileSync('Generated/system.css','utf8')
 assert(/@supports not selector\(::-webkit-scrollbar\)\{[^}]*\.system \*\{scrollbar-width:thin;scrollbar-color:/.test(css),'標準の指定')
 assert(/\.system ::-webkit-scrollbar-corner\{background:(transparent|0 0)\}/.test(css),'角')
 assert(/@media ?\(forced-colors:active\)\{\.system\.system\.system\.system \*?::-webkit-scrollbar-thumb:is\(:vertical,:horizontal\)\{background:canvastext\}/i.test(css),'強制配色（生成した Token の指定に負けない詳細度）')
})
