import {attr,bind,type Definition,event,present,solid,str} from '@crdd/design'
export default {
 kind:'Components',owner:'Toast',
 types:{ToastTone:['Success','Warning','Error','Accent']},
 properties:{
  tone:{type:'ToastTone',default:'Accent',note:'知らせる内容の種別。待つ順とは関わらない'},
  icon:{type:'IconKey?',note:'種別を示す図柄。意味は本文が文字で持つ'},
  children:'slot',
  action:{type:'slot?',note:'知らせた内容について、すぐ行える操作。ここでしか行えない操作は置かない'}
 },
 events:{
  onClose:{note:'閉じる要求'}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr('Plane','Blur','Base.Structural.Floating.Blur'),
   attr('Plane','Material','Base.Structural.Floating.Material'),
   attr('Plane','Shadow','Base.Structural.Floating.Shadow'),
   attr('Background','Fill',solid('Base.Structural.Floating.Color')),
   attr('Text','Fill',solid('Base.Structural.Strong.Color')),
   attr('Border','Fill',solid('Base.Structural.Outline.Color')),
   attr('Border','Width','Base.Structural.Divider.Width'),
   attr('Border','Style','Value.Solid'),
   attr('Container','Radius','Base.Structural.Surface.Radius'),
   attr('Container','MaxWidth','Value.480px'),
   attr('Container','PaddingInline','Base.Structural.Panel.PaddingInline'),
   attr('Container','PaddingBlock','Value.8px'),
   attr('Container','Gap','Value.12px'),
   attr('Mark','Fill',{Success:solid('Base.Functional.Success.Color'),Warning:solid('Base.Functional.Warning.Color'),Error:solid('Base.Functional.Error.Color'),Accent:solid('Base.Accent.Default.Color')},{graphic:true})
  ]}
 },
 composition:{part:'Container',of:'@Region',props:{role:'Group'},appearance:{Direction:'Horizontal',Align:'Center'},children:[
  {part:'Mark',of:'@Region',when:present('icon'),props:{decorative:true,kind:bind('tone')},children:[{part:'Icon',of:'Icon.Medium',props:{icon:bind('icon')}}]},
  {part:'Message',of:'@Region',appearance:{WidthMode:'Fill'},children:[{part:'Body',of:'Text.BodyMedium',children:[{value:bind('children')}]}]},
  {slot:'action',id:'ActionContent',when:present('action')},
  {part:'Close',of:'IconButton.Primary',props:{label:str('Standard.Action.Close'),onClick:event('onClose')},children:[{part:'CloseIcon',of:'Icon.Small',props:{icon:'close'}}]}
 ]}
} satisfies Definition
