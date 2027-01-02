import {all,any,attr,bind,choose,concat,type Definition,equals,event,foldCase,not,type Placed,present,raised,solid,str,style,type Test,type Value} from '@crdd/design'
import type {DiffCell,DiffEntry,DiffFile,DiffLine,DiffPart,DiffPlace,DiffPoint,DiffRow,DiffSpot,DiffViewerMethods as Methods,DiffViewerScope as Scope,DiffViewerSummary,Hunk,Patch} from '@ui/Standard/DiffViewer'
// Primary（統合）と Split（左右）は同じ文字・余白・色を使い、Split だけが片側の空き（Placeholder）を持つ。共通の値は Primary を正とし、Split は別名で参照する。
// 行の原文と構文の色は Code Viewer（Line）が描く。行の並べ方（番号・記号・左右の対応）はここで決める。
const outside:DiffPoint={file:-1,hunk:-1}
const nowhere:DiffPlace={key:'',hunk:-1}
/** start・lines だけの差分は、一つの変更範囲として読む。 */
const hunksOf=(p:Patch):readonly Hunk[]=>p.hunks??[{start:p.start??{before:1,after:1},lines:p.lines??[]}]
/** 位置の前後を比べる値。ファイルの見出しは、最初の変更範囲より前にある。 */
const rank=(c:DiffPoint)=>c.file*1e6+c.hunk
/** 一度に描く、入力の行の数。画面の一枚分より少し多い。変更範囲の意味とは関係しない、描画だけの区切り。 */
const batch=64
const same=(x:DiffLine)=>x.before!==null&&x.before===x.after
/** 変更範囲の一部の行。at は変更範囲の先頭から数えた行、left・right はその行の番号。統合は削除・追加を縦に並べ、左右は対応する行を同じ行に置いて、片側だけの行の向かいを空ける。 */
function rowsOf(lines:readonly DiffLine[],split:boolean,at:number,left:number,right:number):DiffRow[]{
 return lines.flatMap((x,i):DiffRow[]=>{
  const {before,after}=x,plain=same(x),id=at+i,old=before===null?null:left++,now=after===null?null:right++
  const cell=(id:DiffCell['id'],change:DiffCell['change'],numbers:readonly (number|null)[],code:string|null):DiffCell=>
   ({id,change,empty:code===null,numbers:numbers.map((value,at)=>({at,value})),code:code??''})
  if(split)return [{id:String(id),cells:[cell('Before',plain?'Context':'Removed',[old],before),cell('After',plain?'Context':'Added',[now],after)]}]
  if(plain)return [{id:String(id),cells:[cell('Both','Context',[old,now],before)]}]
  return [
   ...(before===null?[]:[{id:id+'-',cells:[cell('Both','Removed',[old,null],before)]}]),
   ...(after===null?[]:[{id:id+'+',cells:[cell('Both','Added',[null,now],after)]}])
  ]
 })
}
/** 語と一致するところを、先頭から順に数える。stop を書くと、その番号の一致で止め、場所を返す。一致の並びは作らない。変更なしの行は、一度だけ数える。 */
function search(files:readonly Patch[],word:string,stop=Infinity):{count:number;spot?:DiffSpot}{
 let count=0
 for(let file=0;file<files.length;file++){
  const hunks=hunksOf(files[file]!)
  for(let hunk=0;hunk<hunks.length;hunk++){
   const lines=hunks[hunk]!.lines
   for(let line=0;line<lines.length;line++){
    const x=lines[line]!
    for(const text of same(x)?[x.before]:[x.before,x.after]){
     if(!text)continue
     const plain=foldCase(text)
     for(let i=plain.indexOf(word),hit=0;i>=0;i=plain.indexOf(word,i+word.length),hit++)
      if(++count===stop)return {count,spot:{file,hunk,line,hit,change:same(x)?'Context':text===x.before?'Removed':'Added'}}
    }
   }
  }
 }
 return {count}
}
/** 一致のある行と欄の id。 */
const cellOf=({line,change}:DiffSpot,split:boolean):[string,DiffCell['id']]=>split?[String(line),change==='Added'?'After':'Before']:[line+({Context:'',Removed:'-',Added:'+'} as const)[change],'Both']
/** 一致のある欄にだけ、その行の中の何番目かを書いた、描く単位。 */
const marked=(part:DiffPart,spot:DiffSpot,split:boolean):DiffPart=>{
 const [row,cell]=cellOf(spot,split)
 return {...part,rows:part.rows.map(r=>r.id===row?{...r,cells:r.cells.map(c=>c.id===cell?{...c,hit:spot.hit}:c)}:r)}
}
/** 写すための文。ファイルのパス・変更範囲の始まり・記号を付けた行を並べる。表示の形・開閉・描いたかどうかによらない。 */
const textOf=(files:readonly Patch[])=>files.map(f=>[f.path,...hunksOf(f).filter(h=>h.lines.length).flatMap(({start,lines})=>[`@@ -${start.before} +${start.after} @@`,
 ...lines.flatMap(x=>same(x)?[' '+x.before]:[...(x.before===null?[]:['-'+x.before]),...(x.after===null?[]:['+'+x.after])])])].join('\n')+'\n').join('\n')
/** 変更範囲の概要。前だけ・後だけの行を数え（変わらない行は数えない）、描く単位の始まりの番号と行数を、先頭からの一度の走査で決める。 */
function outline({start,lines}:Hunk,split:boolean){
 let {before:left,after:right}=start,removed=0,added=0
 const parts=Array.from({length:Math.ceil(lines.length/batch)},(_,i)=>{
  const at=i*batch,own=lines.slice(at,at+batch),[l,r]=[left,right]
  let count=0
  for(const x of own){
   const plain=same(x)
   if(x.before!==null){left++;if(!plain)removed++}
   if(x.after!==null){right++;if(!plain)added++}
   count+=split||plain||x.before===null||x.after===null?1:2
  }
  return {count,line:own.some(x=>x.after!==null)?r:l,rows:rowsOf(own,split,at,l,r)}
 })
 return {before:start.before,after:start.after,removed,added,parts,end:{before:left-1,after:right-1}}
}
/** 文字の幅の見積り。wide は、幅の広い文字が半角のいくつ分か。タブは次の区切りまで送る。 */
const width=(text:string,wide:number)=>/[\t\u1100-\uffff]/.test(text)?[...text].reduce((at,c)=>c==='\t'?at+4-at%4:at+(c>='\u1100'?wide:1),0):text.length
/** 列の幅を決める行。描く単位ごとに同じ物を見せずに置き、ほかの単位と列をそろえる。幅の広い文字の比は書体で違うため、両端の見積りで一つずつ選ぶ。 */
function rulerOf(hunks:readonly Hunk[],ends:readonly Hunk['start'][],split:boolean):DiffRow[]{
 const widest=[1,2].map(wide=>({wide,text:'',most:0}))
 for(const h of hunks)for(const x of h.lines)for(const text of [x.before,x.after])if(text)for(const w of widest){
  const size=width(text,w.wide)
  if(size>w.most){w.most=size;w.text=text}
 }
 const last=(side:'before'|'after')=>ends.reduce((most,e)=>Math.max(most,e[side]),0)
 return [...new Set(widest.map(w=>w.text))].flatMap((text,at)=>rowsOf([{before:text,after:text}],split,at,last('before'),last('after')))
}
const total=(list:readonly number[])=>list.reduce((a,b)=>a+b,0)
/** 本文の列。折り返さないときは、いちばん長い行の幅まで広げる。 */
const column={weight:1,min:choose('wrap',undefined,'Hug')}
/** 行の並び。at を書くのは、幅だけを決める見えない行で、色を付けず、折り返すときは本文も入れない。変更前・変更後の対応する行は同じ行に置き、番号と記号は選択・コピーに含めない。 */
const rows=(at:string,of:string):Placed=>{
 const both=choose('lineNumbers',3,2)
 const line=(id:string,when:Test,props:Readonly<Record<string,Value>>={},found:Readonly<Record<string,Value>>={}):Placed=>{
  const named=(part:string)=>({part,...(id?{id:id+part}:{})})
  return {...named('Line'),of:'@Region',when,props:{kind:bind('cell.change'),...props},appearance:{Position:'Static',Tracks:'Parent',Span:choose(equals('variant','Split'),both,'All')},children:[
   {...named('LineNumber'),of:'@Text',when:bind('lineNumbers'),each:{of:bind('cell.numbers'),as:'number',key:bind('number.at')},props:{decorative:true,selectable:false},appearance:{TextAlign:'End',Numeric:'Tabular'},children:[{value:bind('number.value')}]},
   {...named('Mark'),of:'@Text',props:{role:choose(equals('cell.change','Context'),'Inline','Picture'),decorative:equals('cell.change','Context'),
    label:choose(equals('cell.change','Removed'),str('Standard.DiffViewer.Removed'),choose(equals('cell.change','Added'),str('Standard.DiffViewer.Added'))),kind:bind('cell.change'),lines:'Source',selectable:false},
    children:[{value:choose(equals('cell.change','Removed'),'−',choose(equals('cell.change','Added'),'+',' '))}]},
   {...named('Written'),of:'CodeViewer.Line',props:{code:at?choose('wrap','',bind('cell.code')):bind('cell.code'),language:bind('entry.file.language'),path:bind('entry.file.path'),wrap:bind('wrap'),highlight:at?false:bind('highlight'),...found}}
  ]}
 }
 return {group:[
  {group:[
   {part:'Placeholder',...(at?{id:at+'Placeholder'}:{}),of:'@Region',when:all(equals('variant','Split'),bind('cell.empty')),props:{decorative:true},appearance:{Position:'Static',Span:both}},
   line(at,at?not(bind('cell.empty')):not(any(bind('cell.empty'),present('cell.hit')))),
   // 一致のある行だけは、送る先と、焦点を受ける所になる。ほかの行には、その準備をさせない。
   ...(at?[]:[line('Hit',present('cell.hit'),{role:'Group',tabStop:false,label:str('Standard.DiffViewer.Match',{current:bind('at'),total:bind('matches')})},{query:bind('word'),hit:bind('cell.hit')})])
  ],each:{of:bind('row.cells'),as:'cell',key:bind('cell.id')}}
 ],each:{of:bind(of),as:'row',key:bind('row.id')}}
}
export default {
 kind:'Components',owner:'DiffViewer',
 types:{
  DiffUnit:['file','change'],Direction:[1,-1],
  DiffViewerStatus:['Unselected','Empty','Error'],
  DiffLine:{before:'text|empty',after:'text|empty'},
  DiffStart:{before:'number',after:'number'},
  Hunk:{start:'DiffStart',lines:'DiffLine[]'},
  Patch:{path:'text',language:'text?',start:'DiffStart?',lines:'DiffLine[]?',hunks:'Hunk[]?'},
  DiffViewerSummary:{files:'number',query:'text',matches:'number',current:'number',path:'text?',open:'number',canExpand:'boolean',canCollapse:'boolean',previousFile:'boolean',nextFile:'boolean',previousChange:'boolean',nextChange:'boolean'},
  DiffPoint:{file:'number',hunk:'number'},
  // 覚えておく位置。並びの番号ではなくファイルで持ち、ほかのファイルが増減しても、同じファイルを指す。
  DiffPlace:{key:'text',hunk:'number'},
  // 一致の場所。line は変更範囲の先頭から、hit はその行の先頭から、0 から数える。
  DiffSpot:{file:'number',hunk:'number',line:'number',hit:'number',change:'DiffChange'},
  DiffChange:['Context','Removed','Added'],
  DiffSide:['Both','Before','After'],
  DiffNumber:{at:'number',value:'number|empty'},
  DiffCell:{id:'DiffSide',change:'DiffChange',empty:'boolean',numbers:'DiffNumber[]',code:'text',hit:'number?'},
  DiffRow:{id:'text',cells:'DiffCell[]'},
  DiffPart:{count:'number',line:'number',rows:'DiffRow[]'},
  DiffHunk:{before:'number',after:'number',removed:'number',added:'number',parts:'DiffPart[]',end:'DiffStart'},
  DiffFile:{key:'text',path:'text',language:'text?',name:'text',nested:'boolean',removed:'number',added:'number',count:'number',late:'boolean',parted:'boolean',hunks:'DiffHunk[]',ruler:'DiffRow[]'},
  DiffPiece:{at:'number',reserve:'number?',part:'DiffPart'},
  DiffRange:{at:'number',hunk:'DiffHunk',pieces:'DiffPiece[]'},
  DiffEntry:{at:'number',open:'boolean',reserve:'number?',file:'DiffFile',ranges:'DiffRange[]'}
 },
 properties:{
  memoryId:'text?',
  files:{type:'Patch[]',note:'ファイルごとの差分。hunks を渡すと複数の変更範囲、start・lines だけなら一つの変更範囲。一行の組は、前だけが削除、後だけが追加、同じ文字列は変更なし、異なれば置き換え。language を省くと、パスの拡張子から決める。中身が同じ間は同じ配列を渡す（替わると、検索の現在の位置を捨てる）。同じ path を二つ入れない'},
  status:{type:'DiffViewerStatus?',note:'表示できない理由。Unselected はファイル未選択、Empty は差分なし、Error は取得不能'},
  wrap:{type:'boolean',default:false},
  lineNumbers:{type:'boolean',default:true},
  highlight:{type:'boolean',default:true},
  label:{type:'text',default:str('Standard.DiffViewer.Label')},
  query:{type:'text',default:'',note:'渡した差分の本文から探す語。大文字と小文字は区別しない。閉じたファイルと、まだ描いていない所も探す。前後の空白は除く'},
  header:'slot?',
  footer:'slot?',
  group:{type:'text',default:'files',note:'開閉を覚える、差分の集まりの名前'},
  message:'slot?',
  closed:{type:'text[]',state:true,initial:():string[]=>[]},
  cursor:{type:'DiffPlace',state:true,initial:():DiffPlace=>nowhere,note:'最後に移動したか、焦点を置いた位置。hunk が -1 のときは、ファイルの見出し'},
  at:{type:'number',state:true,default:0,resets:['query','files'],note:'いま見ている一致。1 から数え、まだ移っていなければ 0'},
  word:{type:'text',get:({query}:Scope)=>foldCase(query.trim())},
  matches:{type:'number',get:({files,word}:Scope)=>word?search(files,word).count:0},
  spot:{type:'DiffSpot?',get:({files,word,at}:Scope)=>word&&at?search(files,word,at).spot:undefined},
  shown:{type:'DiffFile[]',get:({files,group,variant}:Scope):DiffFile[]=>files.map(f=>{
    const cut=f.path.lastIndexOf('/')+1
    const split=variant==='Split',own=hunksOf(f),hunks=own.map(h=>outline(h,split)),parts=hunks.flatMap(h=>h.parts),count=total(parts.map(p=>p.count)),parted=parts.length>1
    return {key:group+':'+f.path,path:f.path,language:f.language,name:f.path.slice(cut),nested:cut>0,removed:total(hunks.map(h=>h.removed)),added:total(hunks.map(h=>h.added)),count,parted,late:parted&&count>batch,hunks,ruler:parted?rulerOf(own,hunks.map(h=>h.end),split):[]}
  })},
  entries:{type:'DiffEntry[]',note:'本文は見える所へ近づいてから作る。長い本文は、さらに描く単位ごとに作る。移った先と、その直前は、待たずに作る（直前が後からできると、移った先がずれる）',get:({shown,closed,here,spot,variant,styles}:Scope)=>{
   const shut=new Set(closed),line=styles.Code.FontSize*styles.Code.LineHeight,range=line+styles.Range.PaddingBlock*2
   return shown.map((file,at):DiffEntry=>{
    const open=!shut.has(file.key),now=here.file===at,before=open&&here.hunk<0&&here.file===at+1,first=Math.max(here.hunk,0),end=file.hunks.length-1
    return {at,open,file,
     reserve:now||before?undefined:file.hunks.length*range+file.count*line,
     ranges:file.hunks.map((hunk,to)=>{
      const found=spot?.file===at&&spot.hunk===to?spot:undefined,part=found?Math.floor(found.line/batch):-2
      return {at:to,hunk,pieces:hunk.parts.map((p,i)=>({at:i,part:found&&i===part?marked(p,found,variant==='Split'):p,reserve:!file.late||i===part||i===part-1||now&&first===to&&i===0||i===hunk.parts.length-1&&(now&&here.hunk===to+1||before&&to===end)?undefined:p.count*line}))}
     })
    }
   })
  }},
  here:{type:'DiffPoint',get:({files,group,cursor}:Scope)=>{const file=files.findIndex(f=>group+':'+f.path===cursor.key);return file<0?outside:{file,hunk:cursor.hunk}}},
  summary:{type:'DiffViewerSummary',get:({files,group,closed,here,query,matches,at}:Scope):DiffViewerSummary=>{
   const shut=new Set(closed),open=files.filter(f=>!shut.has(group+':'+f.path)).length,now=rank(here),ranks=files.flatMap((f,file)=>hunksOf(f).map((_,hunk)=>rank({file,hunk})))
   return {files:files.length,query,matches,current:at,path:files[here.file]?.path,open,canExpand:open<files.length,canCollapse:open>0,previousFile:here.file>0,nextFile:here.file<files.length-1,previousChange:ranks.some(x=>x<now),nextChange:ranks.some(x=>x>now)}
  }},
  report:{type:'text',get:({summary}:Scope)=>JSON.stringify(summary)},
  trouble:{type:'DiffViewerStatus?',get:({files,status}:Scope)=>status??(files.length?undefined:'Unselected')}
 },
 events:{
  reveal:{optional:true,args:['text'],note:'ファイルのある場所を示す操作。省くと、操作を出さない'},
  onStatusChange:{optional:true,args:['DiffViewerSummary'],note:'外部の操作帯が使う、現在の状態。matches は、渡された語 query の一致の数、current は 1 から数えた現在の一致（まだ移っていなければ 0）、path は最後に移ったか、焦点を置いたファイル'},
  onCopied:{optional:true,args:['boolean'],note:'写す操作が終わった。写せたか'}
 },
 methods:{
  focus:{public:true,note:'差分の本文（スクロールする領域）へ焦点を移す',run:({children}:Methods)=>{children.Files?.focus()}},
  expandAll:{public:true,note:'すべてのファイルを開く。',run:({shown,setClosed}:Methods)=>{const here=new Set(shown.map(f=>f.key));setClosed(old=>old.filter(k=>!here.has(k)))}},
  collapseAll:{public:true,note:'すべてのファイルを閉じる。',run:({shown,setClosed}:Methods)=>setClosed(old=>[...new Set([...old,...shown.map(f=>f.key)])])},
  find:{public:true,args:['Direction'],note:'前後の一致へ移る。端の次は、反対の端へ続く。閉じたファイルは開き、一致のある所だけを作る。焦点は移さない',run:({files,word,matches,at,spot,setAt,visit}:Methods,direction:1|-1)=>{
   if(!matches)return
   const next=at?(at-1+direction+matches)%matches+1:direction>0?1:matches,to=next===at?spot:search(files,word,next).spot
   if(!to)return
   setAt(next);visit(to,false)
  }},
  focusMatch:{public:true,note:'いま見ている一致を見える所へ送り、その行へ焦点を移す。閉じたファイルは開く',run:({spot,visit}:Methods)=>{if(spot)visit(spot,true)}},
  visit:{args:['DiffSpot','boolean'],run:({variant,shown,locate,open,afterUpdate,children}:Methods,to:DiffSpot,focus:boolean)=>{
   const key=shown[to.file]?.key
   if(key===undefined)return
   locate(to.file,to.hunk);open(key)
   afterUpdate(()=>{
    const part=Math.floor(to.line/batch),[row,cell]=cellOf(to,variant==='Split')
    children.HitWritten(key,to.hunk,part,row,cell)?.show()
    if(focus)children.HitLine(key,to.hunk,part,row,cell)?.focus()
   })
  }},
  copyAll:{public:true,note:'渡したすべての差分を、記号を付けた文にして写す。Git のパッチとしては使えない',run:({files,children}:Methods)=>children.Clipboard?.copy(textOf(files))},
  copyFile:{public:true,note:'最後に移ったか、焦点を置いたファイル（状態の path）の差分だけを写す。なければ何もしない',run:({files,here,children}:Methods)=>{const own=files[here.file];if(own)children.Clipboard?.copy(textOf([own]))}},
  move:{public:true,args:['DiffUnit','Direction'],note:'前後のファイル・変更へ移る。移る先がなければ何もしない',run:({shown,here,go}:Methods,unit:'file'|'change',direction:1|-1)=>{
   if(unit==='file'){const file=here.file<0?(direction>0?0:-1):here.file+direction;if(shown[file])go(file,-1);return}
   const all=shown.flatMap((f,file)=>f.hunks.map((_,hunk)=>({file,hunk}))),next=direction>0?all.find(x=>rank(x)>rank(here)):all.findLast(x=>rank(x)<rank(here))
   if(next)go(next.file,next.hunk)
  }},
  // 開いた後に描いた位置へ移す。変更範囲は表示領域の上端、ファイルは見出しへ焦点を移す（ページ全体は送らない）。
  go:{args:['number','number'],run:({shown,locate,open,afterUpdate,children}:Methods,file:number,hunk:number)=>{
   const key=shown[file]?.key
   if(key===undefined)return
   locate(file,hunk)
   open(key)
   afterUpdate(()=>{
    if(hunk<0){children.File(key)?.reveal();children.File(key)?.focus();return}
    const range=children.RangeRow(key,hunk)
    range?.reveal(0);range?.focus()
   })
  }},
  open:{args:['text'],run:({setClosed}:Methods,key:string)=>setClosed(old=>old.includes(key)?old.filter(k=>k!==key):old)},
  locate:{args:['number','number'],run:({shown,setCursor}:Methods,file:number,hunk:number)=>{const key=shown[file]?.key;if(key!==undefined)setCursor(old=>old.key===key&&old.hunk===hunk?old:{key,hunk})}},
  turn:{args:['text','number','boolean'],run:({locate,setClosed}:Methods,key:string,file:number,open:boolean)=>{locate(file,-1);setClosed(old=>open?old.filter(x=>x!==key):[...old,key])}},
  tell:({summary,onStatusChange}:Methods)=>onStatusChange?.(summary)
 },
 styles:{
  'Primary, Split':{extends:{from:'Container.Panel',parts:['@Frame.Base'],reason:'外枠は部位 Panel が引き受ける'},tokens:[
   // ファイルの見出し（Accordion Item）は面と同じ地色で、名前を強調色にする（選定案）。Accordion Item の公開入力 appearance へ自身の Token を渡す。
   // 操作帯（Header）と下部（Footer）の高さの上限・送り方と、本文の余白は外枠の Container の公開入力へ渡す。
   // ファイルの並び（内側の Container）。面の残りの高さを使い、長い行は横にも送る。
   // 見出しの文字はナビゲーションと同じ大きさ。名前と補足の行を揃え、見出しの高さを選定案に合わせる。
   attr("Reveal","Fill",solid("Base.Accent.Default.Color")),
   attr("Increase","Fill",solid("Base.Change.Added.Color")),
   attr("Decrease","Fill",solid("Base.Change.Removed.Color")),
   attr("Code","FontFamily","Base.Typography.Mono.FontFamily"),
   attr("Code","FontSize","Base.Typography.Code.FontSize"),
   attr("Code","LineHeight","Value.1.65"),
   // 追加・削除の行は、行番号と注釈が読める濃さの面（Change.AddedSurface・RemovedSurface）にし、＋／−の記号と併用する。
   attr("Line","Fill",{"Added":solid("Base.Change.AddedSurface.Color"),"Removed":solid("Base.Change.RemovedSurface.Color")},{role:"Surface",kinds:true}),
   attr("Mark","Fill",{"Added":solid("Base.Change.Added.Color"),"Removed":solid("Base.Change.Removed.Color")},{kinds:true}),
   attr("Mark","PaddingInline","Base.Structural.Cell.PaddingInline",{side:"InlineStart"}),
   attr("LineNumber","Fill",solid("Base.Structural.Secondary.Color")),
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
   // 縦に並べて送るため、中身より低くしない。
   attr('File.Container','HeightMode','Value.Hug'),
   attr('File.HeaderText','Fill',{Default:solid('Base.Accent.Default.Color')}),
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
  {part:'Clipboard',of:'@Text',props:{spoken:true,onCopied:event('onCopied')}},
  {part:'Files',of:'Container.Base',omit:[{parts:["Header","HeaderDivider","Footer","FooterDivider"],reason:"見出しと下部は Panel が持つ"}],props:{label:bind('label'),memoryId:bind('memoryId')},children:[
   {part:'State',of:'StateView.Primary',when:present('trouble'),omit:[{parts:["Description"],reason:"説明を持たない状態だけを示す"}],
    props:{kind:choose(equals('trouble','Error'),'Failure',choose(equals('trouble','Empty'),'Empty','Unselected'))},
    slots:{message:[
     {value:bind('message'),when:present('message')},
     {value:choose(equals('trouble','Error'),str('Standard.DiffViewer.Failure'),choose(equals('trouble','Empty'),str('Standard.DiffViewer.Empty'),str('Standard.DiffViewer.Unselected'))),when:not(present('message'))}
    ]}},
   // 並びを一つの枠で包み、見出しの欄に渡す文字（増減の数）へも、この部品の色を届ける。
   {part:'List',of:'@Region',when:not(present('trouble')),appearance:{Position:'Static',HeightMode:'Hug'},children:[
    {part:'File',of:'AccordionItem.Primary',each:{of:bind('entries'),as:'entry',key:bind('entry.file.key')},omit:[{parts:["Region.Footer","Region.FooterDivider","Disclosure.Trigger","Disclosure.Icon"],reason:"ファイルは下部を持たず、開閉は見出し全体で受ける"}],
      props:{expanded:bind('entry.open'),onExpandedChange:event('turn',bind('entry.file.key'),bind('entry.at'),raised(0))},
      slots:{
       title:[{value:bind('entry.file.name')}],
       supplement:[{part:'FilePath',of:'Text.BodySmall',when:bind('entry.file.nested'),children:[{value:bind('entry.file.path')}]}],
       count:[
        {part:'Increase',of:'Text.BodySmall',children:[{value:concat('+',bind('entry.file.added'))}]},
        {value:' '},
        {part:'Decrease',of:'Text.BodySmall',children:[{value:concat('−',bind('entry.file.removed'))}]}
       ],
       actions:[{part:'Reveal',of:'@Region',when:present('reveal'),props:{role:'Button',label:str('Standard.DiffViewer.RevealFile',{path:bind('entry.file.path')}),onPress:event('reveal',bind('entry.file.path'))},children:[{value:str('Standard.DiffViewer.Reveal')}]}]
      },children:[
       {part:'Patch',of:'@Region',props:{label:str('Standard.DiffViewer.FileDiff',{path:bind('entry.file.path')}),reserve:bind('entry.reserve'),reserveLabel:str('Standard.DiffViewer.ShowFile',{path:bind('entry.file.path')}),onFocused:event('locate',bind('entry.at'),-1)},appearance:{Scroll:'Horizontal',Flow:'Text',FocusRing:{Offset:style('FocusRing.Offset')}},children:[
        // 行の面は、本文の焦点の線の下に描く。中身は一つなので、並べずに流して置く。並べると、単位を一つ作るたびに、全部の行を測り直す。
        {part:'Code',of:'@Region',appearance:{Position:'Static',WidthMode:'Fill',MinWidth:choose('wrap',0,'Hug')},children:[
         {group:[
          {part:'RangeRow',of:'@Region',props:{role:'Group',tabStop:false,onFocused:event('locate',bind('entry.at'),bind('range.at'))},
           appearance:{Position:'Static',Fill:style('Range.Fill'),PaddingInline:style('Range.PaddingInline'),PaddingBlock:style('Range.PaddingBlock'),FocusRing:{Offset:style('FocusRing.Offset')}},children:[
           {part:'Range',of:'Text.MonoMedium',props:{lines:'Keep'},children:[{value:concat('@@ −',bind('range.hunk.before'),',',bind('range.hunk.removed'),' +',bind('range.hunk.after'),',',bind('range.hunk.added'),' @@')}]}]},
          {part:'Piece',of:'@Region',each:{of:bind('range.pieces'),as:'piece',key:bind('piece.at')},props:{reserve:bind('piece.reserve'),reserveLabel:str('Standard.DiffViewer.ShowRest',{path:bind('entry.file.path'),line:bind('piece.part.line')})},appearance:{Position:'Static',Tracks:choose(equals('variant','Split'),choose('lineNumbers',['Hug','Hug',column,'Hug','Hug',column],['Hug',column,'Hug',column]),choose('lineNumbers',['Hug','Hug','Hug',column],['Hug',column]))},children:[
           {part:'Ruler',of:'@Region',when:bind('entry.file.parted'),props:{decorative:true},appearance:{Position:'Static',Tracks:'Parent',Span:'All',Height:0,Overflow:'Clip',Visibility:'Hidden'},children:[rows('Ruler','entry.file.ruler')]},
           rows('','piece.part.rows')
          ]}
         ],each:{of:bind('entry.ranges'),as:'range',key:bind('range.at')}}
        ]}
       ]}
      ]}
   ]}
  ]}
 ]},
 contrast:[
  {front:['Mark','LineNumber','Written.Comment'],back:'Line'},
  {front:['File.HeaderText','Reveal','Increase','Decrease'],back:'File.TriggerBackground'}
 ]
} satisfies Definition
