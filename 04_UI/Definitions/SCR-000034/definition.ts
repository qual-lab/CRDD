import {bind,choose,equals,event,messages,present,raised,str,type Placed,type ScreenDefinition,type Test,type Value} from '@crdd/design'
import type {Message,MessageAnswer,ProfileMethods as Methods,ProfileScope as Scope} from '@ui/Workbench/screens/SCR-000034'
const words=(value:Value):Placed=>({value})
const row={Container:{Direction:'Horizontal',Align:'Center',Wrap:true,Gap:'L4'}}
const text=(id:string,value:Value,props?:Readonly<Record<string,Value>>):Placed=>({part:id,of:'Text.BodyMedium',children:[words(value)],...(props?{props}:{})})
const button=(id:string,variant:'Primary'|'Secondary'|'Danger',label:Value,onClick:Value,more?:Readonly<Record<string,Value>>):Placed=>({part:id,of:'Button.'+variant,props:{onClick,...more},children:[words(label)]})
/** 名前と値の一行。 */
const line=(id:string,name:Value,value:Value,when?:Test):Placed=>({part:id,of:'Frame.Primary',appearance:row,...(when?{when}:{}),children:[text(id+'Name',name,{tone:'Muted'}),text(id+'Value',value,{lines:'Anywhere'})]})
/** 見出しの付いた区画。 */
const section=(id:string,title:Value,children:readonly Placed[],when?:Test):Placed=>({part:id,of:'Frame.Primary',props:{role:'Section',label:title},appearance:{Container:{Gap:'L4',PaddingBlockStart:'L6'}},...(when?{when}:{}),children:[
 {part:id+'Title',of:'Frame.Primary',props:{role:'Heading3'},children:[{part:id+'TitleText',of:'Text.HeadingSmall',children:[words(title)]}]},...children
]})
/** 起きたことの文。 */
const told=(id:string,role:'Status'|'Alert',path:string):Placed=>({part:id,of:'@Region',when:present(path),props:{role},appearance:{Flow:'Text'},children:[words(bind(path))]})
const roles={Administrator:str('Workbench.Profile.Administrator'),Manager:str('Workbench.Profile.Manager'),Developer:str('Workbench.Profile.Developer')} as const
const linkStates={Linked:str('Workbench.Profile.Linked'),Unlinked:str('Workbench.Profile.Unlinked'),Unknown:str('Workbench.Profile.LinkUnknown'),Working:str('Workbench.Profile.LinkWorking')} as const
/** 確認の番号。前の確認と見分ける。 */
let issued=0
/** 答えを受けた確認。二度目の答えで、もう一度要求しない。 */
const answered=new WeakSet<Message>()
export default {
 id:'SCR-000034',
 name:'Profile',
 types:{
  Role:['Administrator','Manager','Developer'],
  // residual は、外した後に Gitホスト側の失効まで確かめられていないこと。failure は、処理を始めた後に分かった、連携を変えられなかった理由。
  Link:[
   {status:['Linked'],account:'text',failure:'text?'},
   {status:['Unlinked'],residual:'boolean?',failure:'text?'},
   {status:['Unknown'],failure:'text?'},
   {status:['Working']}
  ],
  Model:{
   id:'text',name:'text',initials:'text',
   // 共有環境での役割と、Gitホストの連携。使わない単体利用では渡さない。
   role:'Role?',link:'Link?'
  }
 },
 properties:{
  model:{type:'Model',note:'本人の状態'},
  risk:{type:'boolean',default:false,note:'連携を外すと失うかもしれない、未保存の入力がほかの画面にあるか'},
  signOutFailure:{type:'text?',note:'ログアウトできなかった理由'},
  signingOut:{type:'boolean',default:false,note:'ログアウトの結果を待っているか'},
  linkFailure:{type:'text?',state:true,resets:['model.id','model.link.status'],note:'連携の処理を始められなかった理由'},
  linkProblem:{type:'text?',note:'連携を変えられなかった理由。始められなかった理由を先に示す',get:({linkFailure,model}:Scope)=>linkFailure??(model.link&&model.link.status!=='Working'?model.link.failure:undefined)},
  personalFailure:{type:'text?',state:true,resets:['model.id'],note:'本人の手続きを開けなかった理由'},
  request:{type:'Message?',state:true,resets:['model.id','model.link.status'],note:'答えを待つ確認'},
  shared:{type:'boolean',get:({model}:Scope)=>model.role!==undefined,note:'共有環境の本人か。単体利用には、共有のログインがない'},
  role:{type:'str',get:({model}:Scope)=>model.role?roles[model.role]:str('Workbench.Profile.Standalone')},
  linkState:{type:'str?',get:({model}:Scope)=>model.link&&linkStates[model.link.status]},
  account:{type:'text?',get:({model}:Scope)=>model.link?.status==='Linked'?model.link.account:undefined},
  residual:{type:'boolean',get:({model}:Scope)=>model.link?.status==='Unlinked'&&!!model.link.residual}
 },
 events:{
  connect:{returns:'text?',note:'Gitホストの連携を始める要求。始められない理由だけを返す。始めた後の結果は model.link で渡す'},
  disconnect:{returns:'text?',note:'確認の後の、連携を外す要求。始められない理由だけを返す。始めた後の結果は model.link で渡す'},
  signOut:{note:'ログアウトの要求。未保存の入力の確認は、置いた側が行う'},
  openPersonal:{returns:'text?',note:'自分のデータと依頼の画面を開く要求。開けない理由を返す'}
 },
 methods:{
  changeLink:{note:'連携済みなら、外す前に確かめる。そうでなければ連携を始める。処理している間は、重ねて始めない',run:({model,risk,connect,setRequest,setLinkFailure}:Methods)=>{
   switch(model.link?.status){
    case undefined:case 'Working':return
    case 'Linked':setLinkFailure(undefined);setRequest({id:'u'+(++issued),kind:'Workbench.Profile.Unlink',args:{risk}});return
    default:setLinkFailure(connect())
   }
  }},
  answer:{args:['MessageAnswer'],run:({request,setRequest,disconnect,setLinkFailure}:Methods,to:MessageAnswer)=>{
   if(!request||request.id!==to.id||answered.has(request))return
   answered.add(request);setRequest(undefined)
   if(to.answer==='confirm')setLinkFailure(disconnect())
  }},
  personal:{run:({openPersonal,setPersonalFailure}:Methods)=>setPersonalFailure(openPersonal())}
 },
 messages:{
  Unlink:{key:'K002',note:'Gitホストの連携を外す前',args:{risk:'boolean'},events:{confirm:{note:'確定'},cancel:{note:'取消。閉じる・Esc も同じ'}},priority:'Normal',composition:{
   part:'Dialog',of:'Dialog.Primary',props:{title:str('Workbench.Profile.UnlinkTitle'),cancel:event('cancel')},children:[
    {part:'Loss',of:'@Text',props:{role:'Paragraph'},appearance:{MarginBlock:{value:1,unit:'em'}},children:[words(str('Workbench.Profile.UnlinkLoss'))]},
    {part:'Risk',of:'@Text',when:bind('args.risk'),props:{role:'Paragraph'},appearance:{MarginBlock:{value:1,unit:'em'}},children:[words(str('Workbench.Profile.UnlinkRisk'))]},
    {part:'Answers',of:'Frame.Primary',appearance:row,children:[
     button('Cancel','Secondary',str('Standard.Action.Cancel'),event('cancel')),
     button('Run','Danger',str('Workbench.Profile.Disconnect'),event('confirm'))
    ]}
   ]
  }}
 },
 composition:{group:[
  {part:'Content',of:'Frame.Primary',appearance:{Container:{WidthMode:'Fill',Gap:'L4',PaddingBlockStart:'L6'}},children:[
   {part:'Person',of:'Frame.Primary',appearance:row,children:[
    {part:'Figure',of:'Avatar.Large',props:{initials:bind('model.initials')}},
    {part:'PersonName',of:'Text.HeadingSmall',props:{lines:'Anywhere'},children:[words(bind('model.name'))]},
    text('PersonRole',bind('role'),{tone:'Muted'})
   ]},
   section('Host',str('Workbench.Profile.Host'),[
    line('HostState',str('Workbench.Profile.HostName'),bind('linkState')),
    line('HostAccount',str('Workbench.Profile.Account'),bind('account'),present('account')),
    {part:'HostGuide',of:'Text.BodySmall',props:{tone:'Muted'},children:[words(str('Workbench.Profile.HostGuide'))]},
    {part:'Residual',of:'@Region',when:bind('residual'),props:{role:'Status'},appearance:{Flow:'Text'},children:[words(str('Workbench.Profile.Residual'))]},
    told('LinkFailure','Alert','linkProblem'),
    {part:'HostActions',of:'Frame.Primary',appearance:row,children:[
     // 連携と解除は、同じ場所の一つの操作にする。連携の状態が変わっても、焦点を失わない。
     button('HostAction','Secondary',choose(equals('model.link.status','Linked'),str('Workbench.Profile.Disconnect'),choose(equals('model.link.status','Working'),str('Workbench.Profile.LinkWorking'),choose(equals('model.link.status','Unknown'),str('Workbench.Profile.Reconnect'),str('Workbench.Profile.Connect')))),event('changeLink'),{unavailable:equals('model.link.status','Working')})
    ]}
   ],present('model.link')),
   section('Personal',str('Workbench.Profile.Personal'),[
    told('PersonalFailure','Status','personalFailure'),
    {part:'PersonalActions',of:'Frame.Primary',appearance:row,children:[button('OpenPersonal','Secondary',str('Workbench.Profile.OpenPersonal'),event('personal'))]}
   ]),
   section('Session',str('Workbench.Profile.Session'),[
    {part:'SessionGuide',of:'Text.BodySmall',props:{tone:'Muted'},children:[words(str('Workbench.Profile.SessionGuide'))]},
    told('SignOutFailure','Alert','signOutFailure'),
    {part:'SessionActions',of:'Frame.Primary',appearance:row,children:[button('SignOut','Secondary',choose('signingOut',str('Workbench.Profile.SigningOut'),str('Workbench.Profile.SignOut')),event('signOut'),{unavailable:bind('signingOut')})]}
   ],bind('shared'))
  ]},
  messages('request',event('answer',raised(0)))
 ]}
} satisfies ScreenDefinition
