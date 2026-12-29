import {all,attr,bind,choose,concat,type Definition,equals,event,not,present,raised,solid,str,style} from '@crdd/design'
import type {DiffCell,DiffFile,DiffPoint,DiffRow,DiffViewerMethods as Methods,DiffViewerScope as Scope,DiffViewerSummary,Hunk,Patch} from '@ui/Standard/DiffViewer'
// Primary（統合）と Split（左右）は同じ文字・余白・色を使い、Split だけが片側の空き（Placeholder）を持つ。共通の値は Primary を正とし、Split は別名で参照する。
// 行の原文と構文の色は Code Viewer（Line）が描く。行の並べ方（番号・記号・左右の対応）はここで決める。
const outside:DiffPoint={file:-1,hunk:-1}
/** start・lines だけの差分は、一つの変更範囲として読む。 */
const hunksOf=(p:Patch):readonly Hunk[]=>p.hunks??[{start:p.start??{before:1,after:1},lines:p.lines??[]}]
/** 位置の前後を比べる値。ファイルの見出しは、最初の変更範囲より前にある。 */
const rank=(c:DiffPoint)=>c.file*1e6+c.hunk
/** 一つの変更範囲の行。統合は削除・追加を縦に並べ、左右は対応する行を同じ行に置いて、片側だけの行の向かいを空ける。 */
function rowsOf(h:Hunk,split:boolean):DiffRow[]{
 let {before:left,after:right}=h.start
 return h.lines.flatMap(({before,after},i):DiffRow[]=>{
  const same=before!==null&&before===after,old=before===null?null:left++,now=after===null?null:right++
  const cell=(id:DiffCell['id'],change:DiffCell['change'],numbers:readonly (number|null)[],code:string|null):DiffCell=>
   ({id,change,empty:code===null,numbers:numbers.map((value,at)=>({at,value})),code:code??''})
  if(split)return [{id:String(i),cells:[cell('Before',same?'Context':'Removed',[old],before),cell('After',same?'Context':'Added',[now],after)]}]
  if(same)return [{id:String(i),cells:[cell('Both','Context',[old,now],before)]}]
  return [
   ...(before===null?[]:[{id:i+'-',cells:[cell('Both','Removed',[old,null],before)]}]),
   ...(after===null?[]:[{id:i+'+',cells:[cell('Both','Added',[null,now],after)]}])
  ]
 })
}
/** 変更範囲の中の、前だけ・後だけの行の数。変わらない行は数えない。 */
const changed=(h:Hunk,side:'before'|'after')=>h.lines.filter(x=>x[side]!==null&&x.before!==x.after).length
const total=(list:readonly number[])=>list.reduce((a,b)=>a+b,0)
/** 本文の列。折り返さないときは、いちばん長い行の幅まで広げる。 */
const column={weight:1,min:choose('wrap',undefined,'Hug')}
export default {
 kind:'Components',owner:'DiffViewer',
 types:{
  DiffUnit:['file','change'],Direction:[1,-1],
  DiffViewerStatus:['Unselected','Empty','Error'],
  DiffLine:{before:'text|empty',after:'text|empty'},
  DiffStart:{before:'number',after:'number'},
  Hunk:{start:'DiffStart',lines:'DiffLine[]'},
  Patch:{path:'text',language:'text?',start:'DiffStart?',lines:'DiffLine[]?',hunks:'Hunk[]?'},
  DiffViewerSummary:{files:'number',open:'number',canExpand:'boolean',canCollapse:'boolean',previousFile:'boolean',nextFile:'boolean',previousChange:'boolean',nextChange:'boolean'},
  DiffPoint:{file:'number',hunk:'number'},
  DiffChange:['Context','Removed','Added'],
  DiffSide:['Both','Before','After'],
  DiffNumber:{at:'number',value:'number|empty'},
  DiffCell:{id:'DiffSide',change:'DiffChange',empty:'boolean',numbers:'DiffNumber[]',code:'text'},
  DiffRow:{id:'text',cells:'DiffCell[]'},
  DiffHunk:{at:'number',before:'number',after:'number',removed:'number',added:'number',rows:'DiffRow[]'},
  DiffFile:{key:'text',path:'text',language:'text?',name:'text',nested:'boolean',removed:'number',added:'number',hunks:'DiffHunk[]'},
  DiffEntry:{at:'number',open:'boolean',file:'DiffFile'}
 },
 properties:{
  memoryId:'text?',
  files:{type:'Patch[]',note:'ファイルごとの差分。hunks を渡すと複数の変更範囲、start・lines だけなら一つの変更範囲。一行の組は、前だけが削除、後だけが追加、同じ文字列は変更なし、異なれば置き換え。language を省くと、パスの拡張子から決める'},
  status:{type:'DiffViewerStatus?',note:'表示できない理由。Unselected はファイル未選択、Empty は差分なし、Error は取得不能'},
  wrap:{type:'boolean',default:false},
  lineNumbers:{type:'boolean',default:true},
  highlight:{type:'boolean',default:true},
  label:{type:'text',default:str('Standard.DiffViewer.Label')},
  header:'slot?',
  footer:'slot?',
  group:{type:'text',default:'files',note:'開閉を覚える、差分の集まりの名前'},
  message:'slot?',
  closed:{type:'text[]',state:true,initial:():string[]=>[]},
  cursor:{type:'DiffPoint',state:true,initial:():DiffPoint=>outside,note:'最後に移動したか、焦点を置いた位置。hunk が -1 のときは、ファイルの見出し'},
  shown:{type:'DiffFile[]',get:({files,group,variant}:Scope):DiffFile[]=>files.map(f=>{
    const cut=f.path.lastIndexOf('/')+1
    const hunks=hunksOf(f).map((h,at)=>({at,before:h.start.before,after:h.start.after,removed:changed(h,'before'),added:changed(h,'after'),rows:rowsOf(h,variant==='Split')}))
    return {key:group+':'+f.path,path:f.path,language:f.language,name:f.path.slice(cut),nested:cut>0,removed:total(hunks.map(h=>h.removed)),added:total(hunks.map(h=>h.added)),hunks}
  })},
  entries:{type:'DiffEntry[]',get:({shown,closed}:Scope)=>shown.map((file,at)=>({at,open:!closed.includes(file.key),file}))},
  here:{type:'DiffPoint',get:({files,cursor}:Scope)=>cursor.file<files.length?cursor:outside},
  summary:{type:'DiffViewerSummary',get:({files,group,closed,here}:Scope):DiffViewerSummary=>{
   const open=files.filter(f=>!closed.includes(group+':'+f.path)).length,now=rank(here),ranks=files.flatMap((f,file)=>hunksOf(f).map((_,hunk)=>rank({file,hunk})))
   return {files:files.length,open,canExpand:open<files.length,canCollapse:open>0,previousFile:here.file>0,nextFile:here.file<files.length-1,previousChange:ranks.some(x=>x<now),nextChange:ranks.some(x=>x>now)}
  }},
  report:{type:'text',get:({summary}:Scope)=>JSON.stringify(summary)},
  trouble:{type:'DiffViewerStatus?',get:({files,status}:Scope)=>status??(files.length?undefined:'Unselected')}
 },
 events:{
  reveal:{optional:true,args:['text'],note:'ファイルのある場所を示す操作。省くと、操作を出さない'},
  onStatusChange:{optional:true,args:['DiffViewerSummary'],note:'外部の操作帯が可否を決めるための、現在の状態'}
 },
 methods:{
  focus:{public:true,note:'差分の本文（スクロールする領域）へ焦点を移す',run:({children}:Methods)=>{children.Files?.focus()}},
  expandAll:{public:true,note:'すべてのファイルを開く。',run:({shown,setClosed}:Methods)=>setClosed(old=>old.filter(k=>!shown.some(f=>f.key===k)))},
  collapseAll:{public:true,note:'すべてのファイルを閉じる。',run:({shown,setClosed}:Methods)=>setClosed(old=>[...new Set([...old,...shown.map(f=>f.key)])])},
  move:{public:true,args:['DiffUnit','Direction'],note:'前後のファイル・変更へ移る。移る先がなければ何もしない',run:({shown,here,go}:Methods,unit:'file'|'change',direction:1|-1)=>{
   if(unit==='file'){const file=here.file<0?(direction>0?0:-1):here.file+direction;if(shown[file])go(file,-1);return}
   const all=shown.flatMap((f,file)=>f.hunks.map(h=>({file,hunk:h.at}))),next=direction>0?all.find(x=>rank(x)>rank(here)):all.findLast(x=>rank(x)<rank(here))
   if(next)go(next.file,next.hunk)
  }},
  // 開いた後に描いた位置へ移す。変更範囲は表示領域の上端、ファイルは見出しへ焦点を移す（ページ全体は送らない）。
  go:{args:['number','number'],run:({shown,locate,setClosed,afterUpdate,children}:Methods,file:number,hunk:number)=>{
   const key=shown[file]?.key
   if(key===undefined)return
   locate(file,hunk)
   setClosed(old=>old.includes(key)?old.filter(k=>k!==key):old)
   afterUpdate(()=>{
    if(hunk<0){children.Entry(key)?.reveal(0);children.File(key)?.focus();return}
    const range=children.RangeRow(key,hunk)
    range?.reveal(0);range?.focus()
   })
  }},
  locate:{args:['number','number'],run:({setCursor}:Methods,file:number,hunk:number)=>setCursor(old=>old.file===file&&old.hunk===hunk?old:{file,hunk})},
  turn:{args:['text','number','boolean'],run:({locate,setClosed}:Methods,key:string,file:number,open:boolean)=>{locate(file,-1);setClosed(old=>open?old.filter(x=>x!==key):[...old,key])}},
  tell:({summary,onStatusChange}:Methods)=>onStatusChange?.(summary)
 },
 styles:{
  'Primary, Split':{extends:{from:'Container.Panel',parts:['@Frame.Base'],reason:'外枠は部位 Panel が引き受ける'},tokens:[
   // ファイルの見出し（Accordion Item）は面と同じ地色で、名前を強調色にする（選定案）。Accordion Item の公開入力 appearance へ自身の Token を渡す。
   // 操作帯（Header）と下部（Footer）の高さの上限・送り方と、本文の余白は外枠の Container の公開入力へ渡す。
   // ファイルの並び（内側の Container）。面の残りの高さを使い、長い行は横にも送る。
   // 見出しの文字はナビゲーションと同じ大きさ。名前と補足の行を揃え、見出しの高さを選定案に合わせる。
   attr("FileName","Fill",solid("Base.Accent.Default.Color")),
   attr("Reveal","Fill",solid("Base.Accent.Default.Color")),
   attr("Increase","Fill",solid("Base.Change.Added.Color")),
   attr("Decrease","Fill",solid("Base.Change.Removed.Color")),
   attr("Code","FontFamily","Base.Typography.Mono.FontFamily"),
   attr("Code","FontSize","Base.Typography.Code.FontSize"),
   attr("Code","LineHeight","Value.1.65"),
   // 追加・削除の行は背景を描画面へ混ぜた色（追加は Change.Added 14%、削除は Change.Removed 12%）にし、＋／−の記号と併用する。
   attr("Line","Fill",{"Added":solid("Mix(Base.Change.Added.Color,14%,Base.Structural.PanelSurface.Color)"),"Removed":solid("Mix(Base.Change.Removed.Color,12%,Base.Structural.PanelSurface.Color)")},{role:"Surface",kinds:true}),
   attr("Mark","Fill",{"Added":solid("Base.Change.Added.Color"),"Removed":solid("Base.Change.Removed.Color")},{kinds:true}),
   attr("Mark","PaddingInline","Base.Structural.Cell.PaddingInline",{side:"InlineStart"}),
   attr("LineNumber","Fill",solid("Base.Structural.Muted.Color")),
   attr("LineNumber","PaddingInline","Base.Structural.Cell.PaddingInline"),
   // 構文の色は、行の背景を混ぜる前の面に対して対比を確保する。
   attr("Written.Ground","Fill",solid("Base.Structural.PanelSurface.Color")),
   // 変更範囲（@@ 旧の開始行 新の開始行 @@）の見出しの行。
   attr("Range","Fill","Value.Theme",{role:"Surface"}),
   attr("Range","PaddingInline","Base.Structural.Code.PaddingInline"),
   attr("Range","PaddingBlock","Value.5px"),
   attr("FocusRing","Offset","Base.Interactive.FocusInset.Offset"),
   attr("Reveal","PaddingInline","Base.Spacing.L1.Size"),
   attr("Reveal","PaddingBlock","Base.Spacing.L1.Size"),
   attr('Panel.Content.Container','PaddingInline','Value.0'),
   attr('Panel.Content.Container','PaddingBlock','Value.0'),
   attr('Panel.Content.Container','Gap','Value.0'),
   attr('Files.Container','HeightMode','Value.Fill'),
   attr('Files.Content.Container','Scroll','Value.Both'),
   attr('File.Region.Header.Background','Fill',solid("Base.Structural.PanelSurface.Color")),
   attr('File.Region.Header.Container','Gap','Base.Spacing.L4.Size'),
   attr('File.Region.Header.Container','PaddingBlock','Base.Structural.Cell.PaddingBlock'),
   attr('File.Region.Header','FontSize','Base.Typography.Control.FontSize')
  ]},
  Split:{tokens:[
   attr("Placeholder","Fill",solid("Base.Structural.SubtleSurface.Color"),{role:"Surface"})
  ]}
 },
 // 変更前・変更後の対応する行は一つの格子の同じ行に置き、折り返しても高さをそろえる。番号と記号は、選択・コピーに含めない。
 composition:{part:'Panel',of:'Container.Panel',root:true,props:{label:bind('label')},
  slots:{header:[{value:bind('header')}],footer:[{value:bind('footer')}]},children:[
  {part:'Reporter',of:'@Region',props:{decorative:true,watch:bind('report'),onSettled:event('tell')},appearance:{Position:'Absolute'}},
  {part:'Files',of:'Container.Base',omit:[{parts:["Header","HeaderDivider","Footer","FooterDivider"],reason:"見出しと下部は Panel が持つ"}],props:{label:bind('label'),memoryId:bind('memoryId')},children:[
   {part:'State',of:'StateView.Primary',when:present('trouble'),omit:[{parts:["Description"],reason:"説明を持たない状態だけを示す"}],
    props:{kind:choose(equals('trouble','Error'),'Failure',choose(equals('trouble','Empty'),'Empty','Unselected'))},
    slots:{message:[
     {value:bind('message'),when:present('message')},
     {value:choose(equals('trouble','Error'),str('Standard.DiffViewer.Failure'),choose(equals('trouble','Empty'),str('Standard.DiffViewer.Empty'),str('Standard.DiffViewer.Unselected'))),when:not(present('message'))}
    ]}},
   {part:'Entry',of:'@Region',when:not(present('trouble')),each:{of:bind('entries'),as:'entry',key:bind('entry.file.key')},children:[
    {part:'File',of:'AccordionItem.Primary',omit:[{parts:["Region.Footer","Region.FooterDivider","Disclosure.Toggle"],reason:"ファイルは下部を持たず、開閉は見出し全体で受ける"}],
     props:{expanded:bind('entry.open'),onExpandedChange:event('turn',bind('entry.file.key'),bind('entry.at'),raised(0))},
     slots:{
      title:[{part:'FileName',of:'@Text',props:{role:'Strong'},children:[{value:bind('entry.file.name')}]}],
      supplement:[{part:'FilePath',of:'Text.BodySmall',when:bind('entry.file.nested'),children:[{value:bind('entry.file.path')}]}],
      count:[
       {part:'Increase',of:'Text.BodySmall',children:[{value:concat('+',bind('entry.file.added'))}]},
       {value:' '},
       {part:'Decrease',of:'Text.BodySmall',children:[{value:concat('−',bind('entry.file.removed'))}]}
      ],
      actions:[{part:'Reveal',of:'@Region',when:present('reveal'),props:{role:'Button',label:str('Standard.DiffViewer.RevealFile',{path:bind('entry.file.path')}),onPress:event('reveal',bind('entry.file.path'))},children:[{value:str('Standard.DiffViewer.Reveal')}]}]
     },children:[
      {part:'Patch',of:'@Region',props:{label:str('Standard.DiffViewer.FileDiff',{path:bind('entry.file.path')}),onFocused:event('locate',bind('entry.at'),-1)},appearance:{Scroll:'Horizontal',FocusRing:{Offset:style('FocusRing.Offset')}},children:[
       // 行の面は、本文の焦点の線の下に描く。
       {part:'Code',of:'@Region',appearance:{Position:'Static',Tracks:choose(equals('variant','Split'),choose('lineNumbers',['Hug','Hug',column,'Hug','Hug',column],['Hug',column,'Hug',column]),choose('lineNumbers',['Hug','Hug','Hug',column],['Hug',column])),WidthMode:'Fill',MinWidth:choose('wrap',0,'Hug')},children:[
        {group:[
         {part:'RangeRow',of:'@Region',props:{role:'Group',tabStop:false,onFocused:event('locate',bind('entry.at'),bind('hunk.at'))},
          appearance:{Position:'Static',Span:'All',Fill:style('Range.Fill'),PaddingInline:style('Range.PaddingInline'),PaddingBlock:style('Range.PaddingBlock'),FocusRing:{Offset:style('FocusRing.Offset')}},children:[
          {part:'Range',of:'Text.MonoMedium',props:{lines:'Keep'},children:[{value:concat('@@ −',bind('hunk.before'),',',bind('hunk.removed'),' +',bind('hunk.after'),',',bind('hunk.added'),' @@')}]}]},
         {group:[
          {group:[
           {part:'Placeholder',of:'@Region',when:all(equals('variant','Split'),bind('cell.empty')),props:{decorative:true},appearance:{Position:'Static',Span:choose('lineNumbers',3,2)}},
           {part:'Line',of:'@Region',when:not(bind('cell.empty')),props:{kind:bind('cell.change')},appearance:{Position:'Static',Tracks:'Parent',Span:choose(equals('variant','Split'),choose('lineNumbers',3,2),'All')},children:[
            {part:'LineNumber',of:'@Text',when:bind('lineNumbers'),each:{of:bind('cell.numbers'),as:'number',key:bind('number.at')},props:{decorative:true,selectable:false},appearance:{TextAlign:'End',Numeric:'Tabular'},children:[{value:bind('number.value')}]},
            {part:'Mark',of:'@Text',props:{role:choose(equals('cell.change','Context'),'Inline','Picture'),decorative:equals('cell.change','Context'),
             label:choose(equals('cell.change','Removed'),str('Standard.DiffViewer.Removed'),choose(equals('cell.change','Added'),str('Standard.DiffViewer.Added'))),kind:bind('cell.change'),lines:'Source',selectable:false},
             children:[{value:choose(equals('cell.change','Removed'),'−',choose(equals('cell.change','Added'),'+',' '))}]},
            {part:'Written',of:'CodeViewer.Line',props:{code:bind('cell.code'),language:bind('entry.file.language'),path:bind('entry.file.path'),wrap:bind('wrap'),highlight:bind('highlight')}}
           ]}
          ],each:{of:bind('row.cells'),as:'cell',key:bind('cell.id')}}
         ],each:{of:bind('hunk.rows'),as:'row',key:bind('row.id')}}
        ],each:{of:bind('entry.file.hunks'),as:'hunk',key:bind('hunk.at')}}
       ]}
      ]}
     ]}
   ]}
  ]}
 ]},
 contrast:[
  {front:['Mark','LineNumber','Written.Comment'],back:'Line'},
  {front:['FileName','Reveal','Increase','Decrease'],back:'File.TriggerBackground'}
 ]
} satisfies Definition
