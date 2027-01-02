import {any,bind,choose,equals,event,present,str,type Placed,type ScreenDefinition,type Value} from '@crdd/design'
import type {SignInMethods as Methods,SignInScope as Scope} from '@ui/Workbench/screens/SCR-000022'
const words=(value:Value):Placed=>({value})
/** 案内の一段落。 */
const paragraph=(id:string,value:Value):Placed=>({part:id,of:'Frame.Primary',props:{role:'Paragraph'},children:[{part:id+'Text',of:'Text.BodyLarge',children:[words(value)]}]})
/** 縦に積むまとまり。 */
const stack=(gap:string)=>({Container:{WidthMode:'Fill',Gap:gap}})
/** 失敗の文。照合で使えなかった理由は、分けて示さない。 */
const failures={
 Cancelled:str('Workbench.SignIn.Cancelled'),
 Unavailable:str('Workbench.SignIn.Unavailable'),
 Refused:str('Workbench.SignIn.Refused')
} as const
/** 失敗のほかに、始める前に伝えること。 */
const endings={SignedOut:str('Workbench.SignIn.SignedOut'),Expired:str('Workbench.SignIn.Expired')} as const
export default {
 id:'SCR-000022',
 name:'SignIn',
 types:{
  Failure:['Cancelled','Unavailable','Refused'],
  // 直前に使い終えた理由。
  Ending:['SignedOut','Expired'],
  Model:[
   {status:['Ready'],ended:'Ending?'},
   {status:['Waiting']},
   {status:['Matching']},
   {status:['Failed'],reason:'Failure'}
  ]
 },
 properties:{
  model:{type:'Model',note:'本人の確認の状態。Waiting は外部のログインの答えを待つ間、Matching は初回の本人を登録と照合する間'},
  failure:{type:'str?',get:({model}:Scope)=>model.status==='Failed'?failures[model.reason]:undefined},
  ending:{type:'str?',get:({model}:Scope)=>model.status==='Ready'&&model.ended?endings[model.ended]:undefined},
  progress:{type:'str?',get:({model}:Scope)=>model.status==='Waiting'?str('Workbench.SignIn.Waiting'):model.status==='Matching'?str('Workbench.SignIn.Matching'):undefined}
 },
 events:{
  signIn:{note:'外部のログインを始める要求。待っている間の始め直しも同じ要求とし、前の答えは使わない'}
 },
 methods:{
  start:{note:'照合の間は始めない',run:({model,signIn}:Methods)=>{if(model.status!=='Matching')signIn()}},
  focus:{public:true,note:'ログインの操作へ焦点を移す。操作した所が消えた後の行き先に使う',run:({children}:Methods)=>children.Start?.focus()}
 },
 composition:{part:'Content',of:'Frame.Primary',appearance:{Container:{HeightMode:'Fill',Align:'Center',Justify:'Center',Scroll:'Vertical',PaddingBlock:'L8'}},children:[
  {part:'Card',of:'Container.Card',props:{as:'Section',label:str('Workbench.SignIn.Title')},appearance:{Container:{MaxWidth:{value:36,unit:'em'}},Content:{Container:{Gap:'L6',PaddingInline:'L9',PaddingBlock:'L9'}}},children:[
   {part:'Title',of:'Frame.Primary',props:{role:'Heading2'},children:[{part:'TitleText',of:'Text.HeadingLarge',props:{tone:'Strong'},children:[words(str('Workbench.SignIn.Title'))]}]},
   paragraph('Guide',str('Workbench.SignIn.Guide')),
   {part:'Failure',of:'@Region',when:present('failure'),props:{role:'Alert'},appearance:{Flow:'Text'},children:[words(bind('failure'))]},
   {part:'Ended',of:'@Region',when:present('ending'),props:{role:'Status'},appearance:{Flow:'Text'},children:[words(bind('ending'))]},
   {part:'Progress',of:'@Region',when:present('progress'),props:{role:'Status'},appearance:{Flow:'Text'},children:[words(bind('progress'))]},
   {part:'Start',of:'Button.Primary',props:{unavailable:equals('model.status','Matching'),onClick:event('start')},children:[
    words(choose(any(equals('model.status','Waiting'),equals('model.status','Failed')),str('Workbench.SignIn.Restart'),str('Workbench.SignIn.Start')))
   ]},
   {part:'Accounts',of:'Text.BodySmall',props:{tone:'Secondary'},children:[words(str('Workbench.SignIn.Accounts'))]},
   {part:'First',of:'Frame.Primary',appearance:stack('L3'),children:[
    {part:'FirstTitle',of:'Frame.Primary',props:{role:'Heading3'},children:[{part:'FirstTitleText',of:'Text.HeadingSmall',children:[words(str('Workbench.SignIn.FirstTitle'))]}]},
    paragraph('FirstGuide',str('Workbench.SignIn.FirstGuide'))
   ]}
  ]}
 ]}
} satisfies ScreenDefinition
