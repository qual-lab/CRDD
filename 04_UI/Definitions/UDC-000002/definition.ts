import {all,attr,bind,choose,concat,equals,event,not,present,str,style,type Definition,type Str,solid} from '@crdd/design'
import type {ChangeKind,ChangedFileItemProps as Props} from '@ui/Workbench/ChangedFileItem'
/** 変更の種別の記号。Git の表記で、訳さない。 */
const marks:Readonly<Record<ChangeKind,string>>={Added:'A',Modified:'M',Deleted:'D',Renamed:'R',Untracked:'?',Conflicted:'!',Submodule:'S',Unknown:'—'}
/** 変更の種別の名前。 */
const names:Readonly<Record<ChangeKind,Str>>={
 Added:str('Workbench.SourceControl.Change.Added'),
 Modified:str('Workbench.SourceControl.Change.Modified'),
 Deleted:str('Workbench.SourceControl.Change.Deleted'),
 Renamed:str('Workbench.SourceControl.Change.Renamed'),
 Untracked:str('Workbench.SourceControl.Change.Untracked'),
 Conflicted:str('Workbench.SourceControl.Change.Conflicted'),
 Submodule:str('Workbench.SourceControl.Change.Submodule'),
 Unknown:str('Workbench.SourceControl.Change.Unknown')
}
/** フォルダーが3階層を超え、30文字を超えるときは、先頭と末尾の階層だけを残す（例：src/…/view/）。 */
const folderOf=(path:string)=>{
 const dir=path.slice(0,path.lastIndexOf('/')+1),parts=dir.split('/').filter(Boolean)
 return !dir?'./':parts.length>3&&dir.length>30?parts[0]+'/…/'+parts.at(-1)+'/':dir
}
/** 一段の表示で、初めの階層と残りに分ける。狭くなったときは、残りの手前から省き、初めの階層と直近のフォルダーを残す（例：src/…/web/）。 */
const splitFolder=(path:string)=>{const dir=path.slice(0,path.lastIndexOf('/')+1),at=dir.indexOf('/')+1;return {head:dir.slice(0,at),rest:dir.slice(at)}}
/** 一段の表示か。 */
const single=equals('variant','Compact'),double=not(single)
// Primary は二段（ファイル名・フォルダー）、Compact は一段（フォルダー・ファイル名）。どちらを使うかは、一覧の実際の幅から置く側が選ぶ。
// List Item との差だけを持つ。変更の種別の色は種別名を状態として持ち、Hover・選択・焦点でも変えない。
// 詰めた行間は List Item の公開入力（lineSpacing の Tight）で渡し、ここでは子の文字の行間を指定しない。
// 一行の面・文字・焦点・選択の印・高さ・間隔は、根に置いた List Item / Primary の値をそのまま使い、上下・左右の余白だけ初期値を変える。
export default {
 kind:'Components',owner:'ChangedFileItem',
 types:{
  ChangeKind:['Added','Modified','Deleted','Renamed','Untracked','Conflicted','Submodule','Unknown'],
  ChangedLines:{added:'number',removed:'number'}
 },
 properties:{
  kind:'ChangeKind',
  path:'text',
  lines:{type:'ChangedLines?',note:'追加・削除した行数。Diff Viewer の件数と同じ書式（+n −n）で末尾に示す'},
  trailing:{type:'slot?',note:'行数の後ろに置く補足'},
  selected:'boolean',
  disabled:'boolean?',
  changeMark:{get:({kind}:Pick<Props,'kind'>)=>marks[kind]??marks.Unknown},
  changeName:{type:'str',get:({kind}:Pick<Props,'kind'>)=>names[kind]??names.Unknown},
  fileName:{get:({path}:Pick<Props,'path'>)=>path.slice(path.lastIndexOf('/')+1)},
  folder:{get:({path}:Pick<Props,'path'>)=>folderOf(path)},
  place:{get:({path}:Pick<Props,'path'>)=>splitFolder(path),note:'一段で示すフォルダー。文字は省かず、入りきらない分だけを見た目で省く'}
 },
 events:{
  onSelect:{args:['Press'],note:'押したときの修飾キーを渡す（複数の選択に使う）'}
 },
 styles:{
  'Primary, Compact':{tokens:[
   // 記号の色は、表す意味の色に従う。変更済みは注意（Warning）ではないため、テーマが独立した色を決める。読みやすさのための混色は、テーマがここへ直接書く。
   attr("Status","Fill",{"Added":solid("Base.Change.Added.Color"),"Modified":"Value.Theme","Deleted":solid("Base.Change.Removed.Color"),"Renamed":solid("Base.Accent.Default.Color"),"Untracked":solid("Base.Structural.Secondary.Color"),"Conflicted":solid("Base.Functional.Warning.Color"),"Submodule":solid("Base.Structural.Foreground.Color"),"Unknown":solid("Base.Structural.Secondary.Color")},{kinds:true}),
   // 行数の増減は Diff Viewer の Increase・Decrease と同じ色の元を使い、Hover・選択でも変えない。
   attr("Increase","Fill",solid("Base.Change.Added.Color")),
   attr("Decrease","Fill",solid("Base.Change.Removed.Color")),
   attr('Container','PaddingBlock','Base.Structural.Cell.PaddingBlock'),
   attr('Container','PaddingInline','Value.10px'),
   attr('Status.Text','FontWeight','Base.Typography.Bold.FontWeight')
  ]},
  Compact:{tokens:[
   attr('FileName.Text','FontWeight','Base.Typography.Medium.FontWeight')
  ]}
 },
 composition:{
  of:'ListItem.Primary',omit:[{parts:['Chevron'],reason:'押すと同じ画面で差分を示すため、移動の印を置かない'}],props:{lineSpacing:'Tight',divided:single,selected:bind('selected'),onSelect:event('onSelect'),disabled:bind('disabled')},
  slots:{
   leading:[
    {part:'Tooltip',of:'Tooltip.Primary',props:{label:bind('changeName')},children:[
     // 記号は等幅の文字で、同じ位置にそろえる。競合だけは、対応が要ることを文字でも添える。
     {part:'Mark',of:'@Region',props:{decorative:true,kind:{Status:bind('kind')}},appearance:{Flow:'Inline',Direction:'Horizontal',Justify:'Center',Text:{Fill:style('Status.Fill')}},children:[
      {part:'Status',of:'Text.MonoMedium',children:[{value:choose(equals('kind','Conflicted'),concat(bind('changeMark'),' ',bind('changeName')),bind('changeMark'))}]}
     ]}
    ]},
    {part:'Change',of:'@Text',props:{spoken:true},children:[{value:bind('changeName')}]}
   ],
   children:[{part:'PathTip',of:'Tooltip.Primary',when:single,props:{label:bind('path')},children:[
    {part:'Path',of:'@Region',appearance:{Direction:'Horizontal',Align:'Baseline',WidthMode:'Fill',MinWidth:0,Overflow:'Clip'},children:[
     {part:'Folder',id:'FolderHead',of:'Text.BodySmall',when:present('place.head'),props:{tone:'Secondary',lines:'One'},appearance:{Container:{WidthMode:'Hug',MaxWidth:{value:30,unit:'%'}}},children:[{value:bind('place.head')}]},
     {part:'Folder',id:'FolderRest',of:'Text.BodySmall',when:present('place.rest'),props:{tone:'Secondary',lines:'OneEnd'},children:[{value:bind('place.rest')}]},
     {part:'FileName',id:'FileNameLine',of:'Text.BodyMedium',props:{lines:'One'},appearance:{Container:{WidthMode:'Hug',MaxWidth:{value:80,unit:'%'}}},children:[{value:bind('fileName')}]}
    ]}
   ]}],
   title:[{part:'FileName',when:double,of:'@Text',props:{lines:'One'},children:[{value:bind('fileName')}]}],
   supporting:[{part:'Folder',when:double,of:'@Text',props:{lines:'OneEnd'},children:[{value:bind('folder')}]}],
   trailing:[
    {part:'Lines',of:'@Text',when:present('lines'),children:[
     {part:'Increase',of:'Text.BodySmall',children:[{value:concat('+',bind('lines.added'))}]},{value:' '},{part:'Decrease',of:'Text.BodySmall',children:[{value:concat('−',bind('lines.removed'))}]}
    ]},
    {value:bind('trailing'),when:present('trailing')}
   ]
  }
 }
} satisfies Definition
