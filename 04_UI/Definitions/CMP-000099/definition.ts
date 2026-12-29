import {all,attr,bind,type Definition,event,not,present,raised} from '@crdd/design'
import type {Left,MessageAreaMethods as Methods,MessageAreaScope as Scope,MessageKind,MessageRequest} from '@ui/Standard/MessageArea'
const order=['Critical','High','Normal','Low']
/** 見せる一件を選ぶ。requests は着いた順。shown は今見せている一件、answering は Critical に中断された、応答を待つ一件。 */
export function selectMessage({requests,kinds,blocked,shown,answering}:{requests:readonly MessageRequest[];kinds:readonly MessageKind[];blocked:boolean;shown?:string|undefined;answering?:string|undefined}):MessageRequest|undefined{
 // 知らない種類の要求は、選ばない。
 const known=requests.flatMap((request)=>{
   const kind=kinds.find(x=>x.kind===request.kind)
   return kind?[{request,kind,rank:order.indexOf(kind.priority)}]:[]
  }),
  // 別の対話が操作を止めている間は、Critical だけを見せる。
  able=known.filter(x=>!blocked||x.rank===0),
  now=able.find(x=>x.request.id===shown),
  kept=able.find(x=>x.request.id===answering),
  // 同じ順なら、着いた順のまま残る。
  [first]=[...able].sort((a,b)=>a.rank-b.rank||b.kind.level-a.kind.level)
 if(!first||first.rank===0)return now?.rank===0?now.request:first?.request
 // 応答を待つ一件は、Critical のほかには譲らない。中断の後も、先に戻す。
 if(kept)return kept.request
 if(now&&(now.kind.modal||now.rank<=first.rank))return now.request
 return first.request
}
export default {
 kind:'Components',owner:'MessageArea',
 types:{
  MessagePriority:order,
  MessageKind:{kind:'text',priority:'MessagePriority',level:'number',modal:'boolean',duration:'number?'},
  MessageRequest:{id:'text',kind:'text'},
  Left:{id:'text',ms:'number'}
 },
 properties:{
  requests:{type:'MessageRequest[]',note:'待っている要求。着いた順に並べる。答えた・時間が過ぎた・有効でなくなった要求は、利用側が外す'},
  kinds:{type:'MessageKind[]',note:'種類ごとの優先順位・見せる時間と、応答するまで操作を止めるか。構成の定義から作った一覧（messageKinds）を渡す'},
  children:{type:'slot',properties:{shown:{type:'text',note:'見せる要求の id'}},note:'選んだ一件の中身。いつも一件だけを受ける'},
  blocked:{type:'boolean',condition:'ModalBlocked',note:'外の対話が操作を止めているか'},
  last:{type:'text?',state:true,note:'いま見せ終えた描画の一件'},
  answering:{type:'text?',state:true,note:'応答を待つ一件。Critical が割り込んでも覚えておく'},
  left:{type:'Left[]',state:true,default:[],note:'途中で外した通知の、残りの時間'},
  chosen:{type:'MessageRequest?',get:({requests,kinds,blocked,last,answering}:Scope)=>selectMessage({requests,kinds,blocked,shown:last,answering})},
  shown:{type:'text?',get:({chosen}:Scope)=>chosen?.id},
  kind:{type:'MessageKind?',get:({chosen,kinds}:Scope)=>kinds.find(x=>x.kind===chosen?.kind)},
  modal:{type:'boolean',get:({kind}:Scope)=>kind?.modal??false},
  time:{type:'number?',get:({kind,left,shown}:Scope)=>kind?.duration===undefined?undefined:left.find(x=>x.id===shown)?.ms??kind.duration}
 },
 events:{
  onElapsed:{args:['text'],note:'見せておく時間が過ぎた要求。取消でも同意でもない'}
 },
 methods:{
  settle:{note:'見せた一件を覚える。応答を待つ一件は、Critical に替わっても覚えておく',run:({shown,kind,setLast,setAnswering}:Methods)=>{
   setLast(shown)
   if(kind?.priority!=='Critical')setAnswering(kind?.modal?shown:undefined)
  }},
  keep:{args:['text','number'],note:'途中で外れた通知の、残りの時間を覚える',run:({requests,setLeft}:Methods,id:string,ms:number)=>setLeft((old:readonly Left[])=>[...old.filter(x=>x.id!==id&&requests.some(r=>r.id===x.id)),...requests.some(r=>r.id===id)?[{id,ms}]:[]])}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr('Notice','PaddingInline','Base.Structural.Panel.PaddingInline'),
   attr('Notice','PaddingBlock','Base.Structural.Panel.PaddingBlock')
  ]}
 },
 // 読み上げの領域は、通知が届く前から置く。対話は自分で読み上げを移すため、その外に置く。
 composition:{part:'Container',of:'@Region',props:{watch:bind('shown'),onSettled:event('settle')},children:[
  {part:'Notices',of:'@Region',props:{role:'Status'},children:[
   {part:'Notice',of:'@Region',when:all(present('shown'),not('modal')),identity:bind('shown'),props:{returnFocus:true,duration:bind('time'),onElapsed:event('onElapsed',bind('shown')),onPaused:event('keep',bind('shown'),raised(0))},children:[{slot:'children',id:'NoticeContent',props:{shown:bind('shown')}}]}
  ]},
  {part:'Question',of:'@Region',when:all(present('shown'),'modal'),identity:bind('shown'),children:[{slot:'children',id:'QuestionContent',props:{shown:bind('shown')}}]}
 ]}
} satisfies Definition
