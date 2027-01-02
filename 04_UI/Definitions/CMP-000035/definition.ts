import {all,attr,bind,choose,concat,type Definition,event,not,present,solid,str,style} from '@crdd/design'
import type {LinkScope as Scope} from '@ui/Standard/Link'
/** 移る先として使える参照。同じ文書の中、相対の所在、http・https だけを受ける。 */
const usable=(href:string)=>/^(https?:\/\/|#|\.\.?\/|[\w-]+(?:[/.]|$))/i.test(href)&&!/[\x00-\x1f\\]/.test(href)
/** 置いた文に合わせて選べる書式。Text の Variant と同じ名前と値を持つ。 */
const formats={
 DisplayLarge:['Sans','XXLarge'],HeadingLarge:['Sans','XLarge'],HeadingMedium:['Sans','Large'],HeadingSmall:['Sans','Medium'],
 BodyLarge:['Sans','Small'],BodyMedium:['Sans','XSmall'],BodySmall:['Sans','XXSmall'],MonoMedium:['Mono','XSmall'],MonoSmall:['Mono','XXSmall']
} as const
const weights=['Regular','Medium','Semibold','Bold']
const base='Base.Typography.'
const by=(end:string,at:0|1)=>Object.fromEntries(Object.entries(formats).map(([k,v])=>[k,base+v[at]+end]))
const format={Format:bind('textVariant'),Weight:bind('weight')}
const look={Flow:'Inline',Direction:'Horizontal',Align:'Center',Numeric:'Tabular',FontFamily:style('Format.FontFamily'),FontSize:style('Format.FontSize'),LineHeight:style('Format.LineHeight'),FontWeight:style('Weight.FontWeight'),FocusRing:{Offset:{value:2,unit:'px'}}} as const
const content=(at:'Open'|'Broken')=>[
 {part:'Icon',id:`${at}Icon`,of:'Icon.XSmall',when:present('icon'),props:{icon:bind('icon')}},
 {when:present('children'),value:bind('children')},
 {part:'Name',id:`${at}Name`,of:'@Text',when:not(present('children')),props:{spoken:true},children:[{value:bind('label')}]}
] as const
export default {
 kind:'Components',owner:'Link',
 properties:{
  children:'slot?',
  icon:'IconKey?',
  label:{type:'text?',note:'文字を持たない図柄だけのリンクの、読み上げる名前'},
  href:'text',
  external:'boolean?',
  disabled:'boolean?',
  reason:'text?',
  textVariant:{type:'text',of:Object.keys(formats),default:'BodyMedium',note:'文字の書式。置いた文に合わせる'},
  weight:{type:'text',of:weights,default:'Medium'},
  valid:{type:'boolean',get:({href}:Scope)=>usable(href)},
  broken:{get:str('Standard.Link.Broken')},
  newTab:{get:str('Standard.Link.OpensNewTab')}
 },
 events:{
  onClick:{optional:true,returns:'boolean?',note:'押した。画面の中で開いたときは true を返し、移る先へは移らない'}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Text","Fill",{"Default":solid("Base.Interactive.Link.Color"),"Hover":"@Default","Pressed":"@Default","Disabled":solid("Base.Interactive.Disabled.Color"),"Invalid":"@Disabled"}),
   attr("Background","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ItemHover.Color"),"Pressed":"@Hover","Disabled":"@Default"}),
   attr('Format','FontFamily',by('.FontFamily',0),{kinds:true}),
   attr('Format','FontSize',by('.FontSize',1),{kinds:true}),
   attr('Format','LineHeight',by('.LineHeight',1),{kinds:true}),
   attr('Weight','FontWeight',Object.fromEntries(weights.map(w=>[w,base+w+'.FontWeight'])),{kinds:true}),
   attr("Container","Gap","Base.Interactive.Control.Gap"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   // 無効の理由は、無効な Link に焦点を置かずに読めるよう隣に文字で示す。
   attr("Reason","Fill",solid("Base.Structural.Secondary.Color")),
   attr('Reason','FontSize','Base.Typography.XXSmall.FontSize')
  ]}
 },
 // 移る先として使えない参照は、元の文字を残して灰色にし、警告の図柄と説明を添える。移る先は持たず、焦点を受けて理由を読める。
 // 無効は Tab で通過し、理由は、焦点を置かずに読めるよう隣に文字で示す。
 composition:{group:[
  {part:'Container',of:'@Region',root:true,when:bind('valid'),
   props:{role:'Link',to:bind('href'),external:choose(not('disabled'),bind('external')),disabled:bind('disabled'),onPress:event('onClick'),kind:format},appearance:look,
   children:[...content('Open'),{part:'NewTab',of:'@Text',when:bind('external'),props:{spoken:true},children:[{value:bind('newTab')}]}]},
  {part:'Reason',of:'@Text',when:all('valid','disabled',present('reason')),appearance:{PaddingInlineStart:{value:4,unit:'px'}},children:[{value:concat('（',bind('reason'),'）')}]},
  {part:'Tooltip',of:'Tooltip.Primary',when:not('valid'),props:{label:bind('broken'),description:true},children:[
   {part:'Container',id:'Broken',of:'@Region',root:true,props:{invalid:true,tabStop:true,kind:format},appearance:look,
    children:[...content('Broken'),{part:'FaultIcon',of:'Icon.XSmall',props:{icon:'warning'}}]}
  ]}
 ]},
 contrast:[
  {front:'Reason',outside:'部品の面の外に出る文字：置いた場所の面で決まる'}
 ]
} satisfies Definition
