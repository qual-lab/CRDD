import {bind,choose,equals,event,present,str,type ScreenDefinition} from '@crdd/design'
import type {RecordListMethods as Methods,RecordListScope as Scope} from '@ui/Product/screens/SCR-XXXXXX'
// 所属する UI は screen_definition.md が決める。置く側（UI）の ID・場所・機能の値は書かず、必要な値と通知を自身の properties・events で受ける。
export default {
 id:'SCR-XXXXXX',
 name:'RecordList',
 types:{SourceRecord:{id:'text',name:'text',updated:'text?'},Status:['ready','unavailable'],NoticeKind:['Failure','Empty','NoResults'],Notice:{kind:'NoticeKind',text:'str'}},
 properties:{
  records:'SourceRecord[]',
  status:'Status',
  initialQuery:{type:'text',default:''},
  // 画面の中の状態。最初の値だけを入力から受け、以後は画面が持つ。
  query:{type:'text',state:true,initial:({initialQuery}:Pick<Scope,'initialQuery'>)=>initialQuery},
  found:{type:'SourceRecord[]',get:({records,query}:Scope)=>records.filter(r=>r.name.includes(query.trim()))},
  notice:{type:'Notice?',note:'対象なし・取得不能・条件不一致を区別して伝える',get:({records,status,found}:Scope):Scope['notice']=>
   status==='unavailable'?{kind:'Failure',text:str('Product.Record.Failure')}
   :!records.length?{kind:'Empty',text:str('Product.Record.Empty')}
   :found.length?undefined:{kind:'NoResults',text:str('Product.Record.NoMatches')}}
 },
 // 利用者の操作ごとの処理。画面の外への通知と要求は events に書く。
 // 置いた部品へ頼む処理は、その部品が公開した methods だけを children.<配置名> から呼ぶ。
 methods:{
  search:{args:['text'],run:({setQuery}:Methods,value:string)=>setQuery(value)}
 },
 composition:{part:'Page',of:'Frame.Primary',appearance:{Container:{Direction:'Vertical',Gap:'L2'}},children:[
  {part:'Search',of:'TextField.Search',props:{label:str('Product.Record.Search'),value:bind('query'),onChange:event('search'),disabled:equals('status','unavailable')}},
  {part:'Notice',of:'StateView',when:present('notice'),props:{kind:bind('notice.kind'),message:bind('notice.text')},slots:{
   action:[{part:'Clear',of:'Button.Secondary',when:equals('notice.kind','NoResults'),props:{onClick:event('search','')},children:[{value:str('Product.Record.ClearSearch')}]}]
  }},
  {part:'Row',of:'RecordRow',each:{of:choose(present('notice'),[],bind('found')),as:'x',key:bind('x.id')},props:{name:bind('x.name'),updated:bind('x.updated')}}
 ]}
} satisfies ScreenDefinition
