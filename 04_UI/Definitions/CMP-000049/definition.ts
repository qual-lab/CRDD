import type {TreeItemMethods as Methods,TreeItemScope as Scope} from '@ui/Standard/TreeItem'
import {all,any,attr,bind,choose,type Definition,equals,event,not,present,solid,style,type Test} from '@crdd/design'
const ways:Readonly<Record<string,'Next'|'Previous'|'First'|'Last'>>={ArrowDown:'Next',ArrowUp:'Previous',Home:'First',End:'Last'}
const is=(variant:string)=>equals('variant',variant)
/** 列を持つ行。 */
const cells=any(is('Grid'),is('Timeline'))
/** 選択の印。閉じた枝の中に選択があるときも、印だけを残す。 */
const marked=any('selected','contains')
const cover={Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,ZIndex:-1} as const
const named=(part:string,at:string)=>({part,...(at?{id:part+at}:{})})
const marker=(at:string)=>({...named('Indicator',at),of:'@Region',props:{decorative:true},appearance:{Position:'Absolute',Left:0,Top:0,Bottom:0}}) as const
/** 深さに応じた字下げ・開閉・名称。開閉の印は押せる範囲だが、別の操作にはしない（行の中に操作を入れ子にしない）。キーボードは、行の左右の矢印で開閉する。 */
const lead=(at:string,align:Test|'Center'='Center')=>({...named('Lead',at),of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',WidthMode:'Fill'},children:[
 {...named('Depth',at),of:'@Region',props:{decorative:true},appearance:{WidthMode:'Fixed',Width:{value:bind('indent'),unit:'px'}}},
 {...named('Toggle',at),of:'@Region',props:{role:'Hit',disabled:not(bind('row.expandable')),isolated:bind('row.expandable'),onPress:event('onToggle')},appearance:{Direction:'Horizontal',Align:align==='Center'?align:choose(align,'Start','Center'),Justify:'Center',WidthMode:'Fixed',HeightMode:'Fill',Width:style('Disclosure.Width'),Text:{Fill:style('Disclosure.Fill')}},children:[{...named('Mark',at),of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',MinHeight:style('Disclosure.MinHeight')},children:[
  {...named('Disclosure',at),of:'ExpansionControl.Item',when:bind('row.expandable'),omit:[{parts:['Toggle'],reason:'開閉は行・見出しが受け、図柄は飾りとして置く'}],props:{expanded:bind('row.expanded')}}
 ]}]},
 {...named('Content',at),of:'@Text',props:{lines:'Anywhere'},appearance:{WidthMode:'Fill'},children:[{value:bind('children')}]}
]}) as const
// 4つの Variant に共通の属性は Primary の値を他が別名で参照する。行の高さは Variant ごとに持つ。
// Base は選択の面・状態・焦点の輪を行の部分に描き、行の下の内容には描かない。
export default {
 kind:'Components',owner:'TreeItem',
 // 階層の一行。Primary は単独の行、Grid は列を持つ行、Timeline は名称の領域と時間の領域を持つ行。
 // Base は行の中の配置（children）と、開いたときに行の下に出す内容（below）を利用側が渡す。
 // 葉は開閉を出さず、名称の開始位置を兄弟と揃える。選択は背景と左端の印で示し、文字の色・太さは変えない。
 types:{
  Way:['Next','Previous','First','Last','Child','Parent'],
  TreeRow:{id:'text',depth:'number',expandable:'boolean',expanded:'boolean',setSize:'number?',position:'number?'}
 },
 // 公開入力。Web の型と照合する。
 properties:{
  row:'TreeRow',
  children:'slot',
  cells:{type:'slot[]?',note:'Grid の2列目以降。列の幅・並びは、行を置く側が持つ'},
  schedule:{type:'slot?',note:'Timeline の時間の領域'},
  below:{type:'slot?',note:'Base だけ。開いたときに行の下に出す内容。行の選択・焦点の表示には含めない'},
  nameWidth:{type:'number?',note:'Grid と Timeline の、名称の領域の幅'},
  selected:'boolean?',
  focused:'boolean?',
  contains:{type:'boolean?',note:'閉じた枝の中に選択がある。背景は変えず、左端の印だけを残す'},
  label:{type:'text?',note:'行の読み上げ名。省くと内容（名称・状態・補足）をそのまま読ませる'},
  disabled:'boolean?',
  level:{type:'number',get:({row}:Scope)=>row.depth+1},
  indent:{type:'number',get:({row,styles}:Scope)=>row.depth*styles.Indent.Width},
  nameSize:{type:'number',get:({nameWidth}:Scope)=>nameWidth??0},
  held:{type:'boolean',state:true,default:false,note:'行の下の内容の中に焦点がある'}
 },
 events:{
  onSelect:{optional:true,args:['Press']},
  onToggle:{optional:true},
  onMove:{optional:true,args:['Way'],note:'矢印・Home・End で、焦点を移す先を指した'}
 },
 methods:{
  focus:{public:true,note:'行へ焦点を移す',run:({children}:Methods)=>children.Container.focus()},
  // 右は閉じた枝を開き、開いた枝では最初の子へ。左は開いた枝を閉じ、それ以外は親へ。
  steer:{args:['text'],returns:'boolean',run:({row,onToggle,onMove}:Methods,key:string)=>{
   const to=key==='ArrowRight'?row.expandable&&'Child':key==='ArrowLeft'?'Parent':ways[key]
   if(to===undefined)return false
   if(key==='ArrowRight'&&row.expandable&&!row.expanded||key==='ArrowLeft'&&row.expanded)onToggle?.()
   else if(to)onMove?.(to)
   return true
  }},
  hold:{args:['boolean'],run:({setHeld}:Methods,on:boolean)=>setHeld(on)},
  // 行の下の内容の中に焦点があるまま枝が閉じたら、焦点を行へ戻す。
  settle:{run:({held,row,setHeld,children}:Methods)=>{if(held&&!row.expanded){setHeld(false);children.Container.focus()}}}
 },
 styles:{
  Base:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","MinHeight","Base.Interactive.Row.MinHeight"),
   attr("Container","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Container","PaddingBlock","Base.Structural.Cell.PaddingBlock"),
   // Base の焦点の線は行の内側に描く（行の境界と重ねない）。
   attr("FocusRing","Offset","Value.-3px")
  ]},
  Primary:{select:{},tokens:[
   attr("Container","MinHeight","Base.Interactive.Row.MinHeight")
  ]},
  Grid:{tokens:[
   attr("Container","MinHeight","Base.Structural.TreeRow.Height"),
   attr("Container","ColumnGap","Base.Structural.Tight.Gap"),
   // Grid の名称の領域は押せる範囲として上下に余白を持つ（選定版の名称ボタンの上下余白と同じ値）。
   attr("Content","PaddingBlock","Base.Structural.Cell.PaddingBlock")
  ]},
  Timeline:{extends:{from:'Base',parts:['@Frame.Base'],reason:'枠の属性は Base と同じ'},tokens:[
   attr("Container","MinHeight","Value.50px"),
   // Timeline の名称の領域は横に移動しても読めるよう、背景を不透明にし、時間の領域との境に線を置く。
   attr("NameArea","Fill",solid("Base.Structural.Canvas.Color"),{role:"Surface"}),
   attr("NameArea","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Divider","Fill",solid("Base.Structural.Outline.Color"),{side:"InlineEnd"}),
   attr("Divider","Width","Base.Structural.Divider.Width",{side:"InlineEnd"}),
   attr("RowDivider","Fill",solid("Base.Structural.Divider.Color"),{side:"BlockEnd"}),
   attr("RowDivider","Width","Base.Structural.Divider.Width",{side:"BlockEnd"})
  ]},
  'Primary, Grid':{extends:{from:'Base',parts:['Container','@Frame.Base'],reason:'枠の属性は Base と同じ'},tokens:[
   attr("Container","PaddingInline","Base.Structural.Cell.PaddingInline"),
   attr("Container","PaddingBlock","Base.Structural.Cell.PaddingBlock")
  ]},
  'Primary, Grid, Timeline, Base':{tokens:[
   attr("Indent","Width","Value.16px"),
   attr("Disclosure","Width","Value.24px"),
   attr("Disclosure","Fill",solid("Base.Structural.Muted.Color"),{graphic:true}),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ActionHover.Color"),"Selected":solid("Base.Interactive.Selected.Color"),"SelectedHover":solid("Base.Interactive.SelectedHover.Color")}),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Indicator","Width","Base.Interactive.Marker.Width"),
   attr("Indicator","Fill",solid("Base.Interactive.Indicator.Color"),{role:"Surface"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width")
  ]},
  'Base, Primary, Grid, Timeline':{tokens:[
   attr("Disclosure","MinHeight","Value.28px")
  ]}
 },
 // Base だけは、開いたときの内容を行（treeitem）の外の関連領域に置き、図や操作を押せる面の中に入れない。本文は行の名前を持つ。
 composition:{group:[
  {part:'Container',of:'@Region',root:true,props:{role:choose(cells,'Row','TreeItem'),label:bind('label'),level:bind('level'),expanded:choose(bind('row.expandable'),bind('row.expanded')),selected:choose(bind('selected'),true,false),count:bind('row.setSize'),position:bind('row.position'),disabled:bind('disabled'),tabStop:choose(bind('focused'),true,false),ownKeys:true,watch:bind('row.expanded'),onSettled:event('settle'),onKey:event('steer'),onPress:event('onSelect')},
   appearance:choose(is('Grid'),{Tracks:'Parent',Span:'All',Align:'Center',WidthMode:'Fill',ZIndex:0},choose(is('Timeline'),{Tracks:[{value:bind('nameSize'),unit:'px'},'Fill'],Align:'Stretch',WidthMode:'Fill',ZIndex:1,BlockEnd:{Fill:style('RowDivider.Fill'),Width:style('RowDivider.Width')}},{Direction:'Horizontal',Align:'Center',WidthMode:'Fill',ZIndex:0})),children:[
    {part:'Background',id:'RowBackground',of:'@Region',when:not(is('Timeline')),props:{decorative:true},appearance:cover},
    {...marker(''),when:all(marked,not(is('Timeline')))},
    {...lead('',is('Base')),when:not(cells)},
    // Grid の2列目以降は、置いた側の列に続けて並べる。
    {group:[
     {part:'Cell',of:'@Region',props:{role:'GridCell'},appearance:choose(present('nameWidth'),{Direction:'Horizontal',Align:'Center',Width:{value:bind('nameWidth'),unit:'px'}},{Direction:'Horizontal',Align:'Center'}),children:[lead('Named')]},
     {part:'Cell',id:'OtherCell',of:'@Region',when:present('cells'),each:{of:bind('cells'),as:'cell',index:'at',key:bind('at')},props:{role:'GridCell'},appearance:{Direction:'Horizontal',Align:'Center'},children:[{value:bind('cell')}]}
    ],when:is('Grid')},
    // Timeline の名称は横に移動しても左に残す。選択の面は、名称と時間の領域に分けて描き、時間の目盛りの線を隠さない。
    {part:'NameArea',of:'@Region',when:is('Timeline'),props:{role:'GridCell'},appearance:{Direction:'Horizontal',Align:'Center',Position:'Sticky',Left:0,ZIndex:1,InlineEnd:{Fill:style('Divider.Fill'),Width:style('Divider.Width')}},children:[
     {part:'Background',of:'@Region',props:{decorative:true},appearance:cover},
     {...marker('Name'),when:marked},
     lead('Dated')
    ]},
    {part:'Schedule',of:'@Region',when:is('Timeline'),props:{role:'GridCell'},appearance:{ZIndex:0},children:[
     {part:'Background',id:'ScheduleBackground',of:'@Region',props:{decorative:true},appearance:cover},
     {value:bind('schedule')}
    ]}
   ]},
  {part:'Below',of:'@Region',when:all(is('Base'),bind('row.expanded'),present('below')),props:{role:'Region',labelledBy:'Container',onFocus:event('hold',true),onBlur:event('hold',false)},children:[{value:bind('below')}]}
 ]}
} satisfies Definition
