import type {Mode} from '../Themes/modes.ts'
// 入力順は評価順ではない。sRGBの混合比は左の色の百分率。
// opaque は混合後の非乗算RGBを保持して、不透明度だけを100%とする。
export type MixRecipe=readonly [string,number,string,'opaque'?]
export const mixes={
 'Primitive.Color.Cyan.Sky.Solid':['Primitive.Color.Cyan.Bright.Solid',72,'Primitive.Color.White.Frost.L5','opaque'],
 'Primitive.Color.Green.Mint.Solid':['Primitive.Color.Green.Spring.Solid',72,'Primitive.Color.White.Frost.L5','opaque'],
 'Primitive.Color.Yellow.Honey.Solid':['Primitive.Color.Yellow.Amber.Solid',80,'Primitive.Color.White.Frost.L5','opaque'],
 'Primitive.Color.Red.Peach.Solid':['Primitive.Color.Red.Coral.Solid',78,'Primitive.Color.White.Frost.L5','opaque'],
 'Primitive.Color.Green.Spring.L2':['Primitive.Color.Green.Spring.Solid',10,'Primitive.Color.Transparent'],
 'Primitive.Color.Red.Coral.L2':['Primitive.Color.Red.Coral.Solid',12,'Primitive.Color.Transparent'],
 'Primitive.Color.Blue.Periwinkle.Solid':['Primitive.Color.Blue.Cobalt.Solid',60,'Primitive.Color.White.Pure.Solid'],
 'Primitive.Color.Green.Leaf.Solid':['Primitive.Color.Green.Grass.Solid',72,'Primitive.Color.White.Pure.Solid'],
 'Primitive.Color.Orange.Sand.Solid':['Primitive.Color.Orange.Caramel.Solid',62,'Primitive.Color.White.Pure.Solid'],
 'Primitive.Color.Red.Dusty.Solid':['Primitive.Color.Red.Brick.Solid',78,'Primitive.Color.White.Pure.Solid'],
 'Primitive.Color.Green.Grass.L2':['Primitive.Color.Green.Grass.Solid',10,'Primitive.Color.Transparent'],
 'Primitive.Color.Red.Brick.L2':['Primitive.Color.Red.Brick.Solid',12,'Primitive.Color.Transparent'],
 'Primitive.Color.Cyan.Aqua.Solid':['Primitive.Color.Cyan.Turquoise.Solid',72,'Primitive.Color.White.Ice.Solid'],
 'Primitive.Color.Green.Seafoam.Solid':['Primitive.Color.Green.Emerald.Solid',72,'Primitive.Color.White.Ice.Solid'],
 'Primitive.Color.Orange.Apricot.Solid':['Primitive.Color.Orange.Bright.Solid',80,'Primitive.Color.White.Ice.Solid'],
 'Primitive.Color.Red.Rose.Solid':['Primitive.Color.Red.Pink.Solid',78,'Primitive.Color.White.Ice.Solid'],
 'Primitive.Color.Green.Emerald.L2':['Primitive.Color.Green.Emerald.Solid',10,'Primitive.Color.Transparent'],
 'Primitive.Color.Red.Pink.L2':['Primitive.Color.Red.Pink.Solid',12,'Primitive.Color.Transparent'],
 'Primitive.Color.Teal.Pine.Solid':['Primitive.Color.Teal.Spruce.Solid',72,'Primitive.Color.Navy.Harbor.Solid'],
 'Primitive.Color.Orange.Umber.Solid':['Primitive.Color.Orange.Bronze.Solid',80,'Primitive.Color.Navy.Harbor.Solid'],
 'Primitive.Color.Red.Wine.Solid':['Primitive.Color.Red.Ruby.Solid',78,'Primitive.Color.Navy.Harbor.Solid'],
 'Primitive.Color.Teal.Spruce.L2':['Primitive.Color.Teal.Spruce.Solid',10,'Primitive.Color.Transparent'],
 'Primitive.Color.Red.Ruby.L2':['Primitive.Color.Red.Ruby.Solid',12,'Primitive.Color.Transparent'],
 'Primitive.Color.Teal.Jade.Solid':['Primitive.Color.Teal.Emerald.Solid',72,'Primitive.Color.Navy.Ocean.Solid'],
 'Primitive.Color.Orange.Chestnut.Solid':['Primitive.Color.Orange.Copper.Solid',80,'Primitive.Color.Navy.Ocean.Solid'],
 'Primitive.Color.Red.Berry.Solid':['Primitive.Color.Red.Crimson.Solid',78,'Primitive.Color.Navy.Ocean.Solid'],
 'Primitive.Color.Teal.Emerald.L2':['Primitive.Color.Teal.Emerald.Solid',10,'Primitive.Color.Transparent'],
 'Primitive.Color.Red.Crimson.L2':['Primitive.Color.Red.Crimson.Solid',12,'Primitive.Color.Transparent']
} as const
const purple=(name:string,amount:number)=>'color-mix(in srgb,var(--'+name.replaceAll('.','-')+') '+amount+'%,var(--strong))'
export const derived={
 "fill":"color-mix(in srgb,var(--accent-base) 12%,transparent)",
 // Avatar の面。強調面と同じ割合を内容の面に混ぜた不透明の色で、帯の上でも置いた面に頼らずに読める。
 "fill-solid":"color-mix(in srgb,var(--accent-base) 12%,var(--surface))",
 "accent-line":"color-mix(in srgb,var(--accent-base) 36%,transparent)",
 "floating":"color-mix(in srgb,var(--canvas) 96%,var(--strong))",
 "danger-hover":"color-mix(in srgb,var(--bad) 10%,transparent)",
 "bulk-hover":"color-mix(in srgb,var(--focus) 16%,transparent)",
  "action-hover": "color-mix(in srgb,var(--focus) 13%,var(--canvas))",
  "marked-hover": "color-mix(in srgb,var(--focus) 15%,var(--selected))",
  "path-text": "color-mix(in srgb,var(--muted) 82%,var(--strong))",
  "rename": purple('Primitive.Color.Purple.Violet.Solid',60),
  "patch-add": "color-mix(in srgb,var(--good) 14%,var(--surface))",
  "patch-remove": "color-mix(in srgb,var(--bad) 12%,var(--surface))",
  "mark-good": "color-mix(in srgb,var(--good) 74%,var(--strong))",
  "mark-bad": "color-mix(in srgb,var(--bad) 74%,var(--strong))",
  "mark-warn": "color-mix(in srgb,var(--warn) 74%,var(--strong))",
  "mark-muted": "color-mix(in srgb,var(--muted) 74%,var(--strong))",
  "mark-ink": "color-mix(in srgb,var(--ink) 74%,var(--strong))",
  "mark-rename-mark": purple('Primitive.Color.Purple.Lilac.Solid',74),
  // 意味の色を薄く敷く面。D案の「期限超過」「本日」と同じく文字色の10%。Neutral は置いた場所の文字色（currentColor）の10%を Badge の構造が描く。
  "accent-tint": "color-mix(in srgb,var(--focus) 10%,transparent)",
  "success-tint": "color-mix(in srgb,var(--good) 10%,transparent)",
  "warning-tint": "color-mix(in srgb,var(--warn) 10%,transparent)",
  "error-tint": "color-mix(in srgb,var(--bad) 10%,transparent)",
  "muted-tint": "color-mix(in srgb,var(--muted) 10%,transparent)",
  // スクロールバーのつまみを押している間。Hover より強く、強調色で押している位置を示す。
  "thumb-press": "color-mix(in srgb,var(--focus) 56%,transparent)",
  // 選択の後続（Dependency Node）の枠。選択マークの色を 65% にする（項目の不透明度は変えない）。
  "follow-line": "color-mix(in srgb,var(--focus) 65%,transparent)"
} as const
export const resolveDerived=(id:Mode):Record<string,string>=>({...derived,
 ...(id==='default'?{'thumb-over':'var(--accent-line)'}:{}),
 ...(['default','cosmos','holographic'].includes(id)?{'warning-fill':'color-mix(in srgb,var(--warning-base) 10%,transparent)'}:{'card-over-line':'var(--accent-line)'}),
 'floating':['snow','sky','lagoon'].includes(id)?'color-mix(in srgb,var(--canvas) 100%,transparent)':'color-mix(in srgb,var(--canvas) 96%,var(--strong))',
 ...(['snow','sky','lagoon'].includes(id)?{thumb:'color-mix(in srgb,var(--muted) 56%,var(--raised))'}:{}),
 'mark-rename-mark':['snow','sky','lagoon'].includes(id)?purple('Primitive.Color.Purple.Plum.Solid',74):derived['mark-rename-mark']})
