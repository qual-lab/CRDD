import {all,attr,bind,call,choose,type Definition,equals,event,not,solid,str,style} from '@crdd/design'
import type {IdentifierMethods as Methods,IdentifierScope as Scope} from '@ui/Standard/Identifier'
const separators=/(\s*[／/→>,、]\s*)/
export default {
 kind:'Components',owner:'Identifier',
 types:{Piece:{at:'number',text:'text',separator:'boolean'}},
 properties:{
  value:'text',
  copyValue:{type:'text?',note:'コピーする値。省くと、表示の値'},
  source:{type:'text',get:({value,copyValue}:Scope)=>copyValue??value},
  // 単一の ID は途中で折り返さない。複数の ID を区切った値は、区切りの後でだけ折り返す。
  pieces:{type:'Piece[]',get:({value}:Scope)=>value.split(separators).map((text,at)=>({at,text,separator:at%2>0}))},
  essential:{type:'boolean',default:false,note:'名前の代わりに示す ID や、読んで照合する値。添えるだけの ID より読みやすい色で示す'},
  inside:{type:'boolean',condition:'Pressable'},
  copied:{type:'boolean?',state:true,resets:['value','copyValue'],note:'コピーの結果。まだ操作していない間は、値がない'}
 },
 methods:{finish:{args:['boolean'],run:({setCopied}:Methods,ok:boolean)=>setCopied(ok)}},
 styles:{
  'Primary, Copyable':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'}},
  // Primary は参照用に添える ID、Copyable は写して照合や検索に使う ID。
  Primary:{tokens:[attr("Text","Fill",solid("Base.Structural.Muted.Color")),attr("Essential","Fill",solid("Base.Structural.Secondary.Color"))],extends:{from:'Text.MonoSmall',parts:["Text"],reason:"根そのものが文字の要素で、書式は識別子（等幅）と同じ"}},
  Copyable:{tokens:[attr("Text","Fill",solid("Base.Structural.Secondary.Color"))],extends:{from:'Text.MonoSmall',parts:["Text"],reason:"根そのものが文字の要素で、書式は識別子（等幅）と同じ"}}
 },
 // 押せる面（選べる Card・押せる行）の中では、Copyable でもコピーを出さず表示だけにする（操作を入れ子にしない）。
 composition:{group:[
  {part:'Text',of:'@Text',root:true,props:{role:'Code',leftToRight:true,onCopied:event('finish')},children:[
   {part:'Piece',of:'@Text',each:{of:bind('pieces'),as:'piece',key:bind('piece.at')},props:{lines:choose('piece.separator',undefined,'Keep'),breaks:bind('piece.separator')},appearance:{Fill:choose('essential',style('Essential.Fill'))},children:[{value:bind('piece.text')}]}
  ]},
  {part:'Copy',of:'IconButton.Primary',when:all(equals('variant','Copyable'),not('inside')),props:{label:str('Standard.Identifier.Copy',{id:bind('source')}),isolated:true,onClick:call('Text.copy',bind('source'))},children:[
   {part:'CopyIcon',of:'Icon.XSmall',props:{icon:'copy-id'}}
  ]},
  {part:'Result',of:'@Text',when:all(equals('variant','Copyable'),not('inside'),equals('copied',true)),props:{role:'Status'},appearance:{FontSize:{value:0.833,unit:'em'}},children:[{value:str('Standard.Identifier.Copied')}]},
  // コピーできないときは、値を選べる欄を出し、手で写せるようにする。
  {part:'Manual',of:'@Region',when:all(equals('variant','Copyable'),not('inside'),equals('copied',false)),props:{role:'Status'},appearance:{Flow:'Inline',FontSize:{value:0.833,unit:'em'}},children:[
   {value:str('Standard.Identifier.CopyManually')},
   {part:'Source',of:'@Input',props:{role:'Text',label:str('Standard.Identifier.CopySource'),value:bind('source'),readOnly:true,onFocus:call('Source.selectAll')},appearance:{Border:{Width:{value:1,unit:'px'}}}}
  ]}
 ]}
} satisfies Definition
