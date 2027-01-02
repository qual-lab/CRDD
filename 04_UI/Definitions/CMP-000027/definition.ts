import {all,any,attr,bind,choose,conditional,type Definition,equals,event,not,type Placed,present,raised,sequence,solid,str,style} from '@crdd/design'
import type {DateFieldMethods as Methods,DateFieldScope as Scope} from '@ui/Standard/DateField'
const dayForm=/^(\d{4})-(\d\d)-(\d\d)$/,timeForm=/^([01]\d|2[0-3]):[0-5]\d$/
/** 実在する日付か。ない日を、翌月の日へ補正しない。 */
const isDay=(t:string)=>{const d=new Date(`${t}T00:00Z`);return dayForm.test(t)&&!Number.isNaN(d.getTime())&&d.toISOString().startsWith(t)&&t>='0001'}
const isTime=(t:string)=>timeForm.test(t)
const two=(x:string)=>x.padStart(2,'0')
type Kind=Scope['variant']
/** 入力欄の面・枠・焦点。名前と誤りの文を囲まないように、入力欄の並びへ直に当てる。 */
const face={Background:{Fill:style('Background.Fill')},Border:{Fill:style('Border.Fill'),Width:style('Border.Width'),Style:style('Border.Style')},Radius:style('Container.Radius'),FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width')}}
/** 入力欄の文字。日時は、日付と時刻の間を空ける。 */
const shownOf=(kind:Kind,value:string)=>kind==='DateTime'?value.slice(0,16).replace('T',' '):kind==='Time'?value.slice(0,5):value
/** 正しい形で全体がそろった文字だけを、値として読む。 */
const exact=(kind:Kind,text:string):string|undefined=>{
 const [day='',time='',...rest]=kind==='Time'?['',text]:text.split(' ')
 if(rest.length||(kind!=='Time'&&!isDay(day))||(kind!=='Date'&&!isTime(time))||(kind==='Date'&&time))return undefined
 return kind==='Date'?day:kind==='Time'?time:`${day}T${time}`
}
/** 全角、ほかの区切り、区切りのない数字、1桁の月日と時を、正しい形へそろえてから読む。 */
const loose=(kind:Kind,raw:string):string|undefined=>{
 const t=raw.normalize('NFKC').trim().replace(/[T\s]+/g,' '),
  [,y='',mo='',d='',rest='']=(kind==='Time'?undefined:/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/.exec(t)??/^(\d{4})(\d\d)(\d\d)(.*)$/.exec(t))??[],
  clock=(kind==='Time'?t:rest).trim(),
  [,h='',mi='']=/^(\d{1,2}):(\d\d)$/.exec(clock)??/^(\d{1,2})(\d\d)$/.exec(clock)??[],
  day=y&&`${y}-${two(mo)}-${two(d)}`,time=h&&`${two(h)}:${mi}`
 return clock&&!time?undefined:exact(kind,[day,time].filter(Boolean).join(' '))
}
/** 値のうち、選びかけの日付と時刻の始まり。 */
const dayIn=(kind:Kind,value:string)=>kind==='Time'?'':value.slice(0,10)
const timeIn=(kind:Kind,value:string)=>kind==='Date'?'':kind==='Time'?value.slice(0,5):value.slice(11,16)
const lengthOf=(kind:Kind)=>kind==='Date'?10:kind==='Time'?5:16
const named=(part:string,at:string)=>({part,...(at?{id:part+at}:{})})
const ofDate=equals('variant','Date'),ofTime=equals('variant','Time'),hasTime=not(ofDate)
/** 開いた面の中身。close は、閉じる処理の名前。 */
const picker=(at:string,close:string):readonly Placed[]=>[
 {...named('Body',at),of:'@Region',props:{onSettled:event('enter')},appearance:{Direction:'Vertical',Gap:style('Picker.Gap')},children:[
  {...named('Summary',at),of:'@Region',when:hasTime,props:{role:'Status'},children:[{...named('SummaryText',at),of:'Text.BodyMedium',children:[{value:str('Standard.Time.Selected',{value:choose(present('summary'),bind('summary'),str('Standard.State.Unselected'))})}]}]},
  {...named('Parts',at),of:'@Region',appearance:{Direction:choose('narrow','Vertical','Horizontal'),Align:choose('narrow','Stretch','Start'),Gap:style('Parts.Gap')},children:[
   {...named('Calendar',at),of:'Calendar.Primary',when:not(ofTime),props:{label:bind('label'),value:bind('day'),min:bind('dayMin'),max:bind('dayMax'),today:bind('today'),onChange:choose(ofDate,event('choose',raised(0)),event('pickDay',raised(0))),onPick:choose(ofDate,event(close))},appearance:{Container:{MinWidth:style('DayArea.MinWidth'),WidthMode:'Fill'}}},
   {part:at?'ShortClock':'Clock',...(at?{id:'Clock'+at}:{}),of:'TimePicker.Primary',when:hasTime,props:{label:str('Standard.Time.Name'),value:bind('time'),min:bind('timeMin'),max:bind('timeMax'),minuteStep:bind('minuteStep'),now:bind('now'),onChange:event('pickTime',raised(0))},appearance:{Container:{MinWidth:style('TimeArea.MinWidth')}}}
  ]},
  {...named('Limit',at),of:'Text.BodySmall',when:all(hasTime,present('limit')),props:{tone:'Secondary'},children:[{value:bind('limit')}]},
  {...named('Actions',at),of:'@Region',...(at?{}:{when:any(hasTime,all(not('required'),present('value')))}),appearance:{Direction:'Horizontal',Justify:'End',Gap:style('Picker.Gap')},children:[
   {...named('Clear',at),of:'Button.Secondary',when:all(not('required'),present('value')),props:{onClick:sequence(event('choose',''),event(close))},children:[{value:str('Standard.Action.Clear')}]},
   // 対話では、Esc のない端末でも閉じられるように、いつも置く。
   {...named('Cancel',at),of:'Button.Secondary',...(at?{}:{when:hasTime}),props:{onClick:event(close)},children:[{value:str('Standard.Action.Cancel')}]},
   {...named('Accept',at),of:'Button.Primary',when:hasTime,props:{disabled:not('ready'),onClick:sequence(event('choose',bind('draft')),event(close))},children:[{value:str('Standard.Action.Confirm')}]}
  ]}
 ]}
]
const opener=(at:string,onClick:ReturnType<typeof sequence>,open:'open'|'opened'):Placed=>
 ({...named('Trigger',at),of:'IconButton.Primary',props:{label:bind('openLabel'),expanded:bind(open),disabled:bind('disabled'),onClick},children:[{...named('TriggerIcon',at),of:'Icon.Small',props:{icon:choose(ofTime,'time','calendar')}}]})
// Date・Time・DateTime は外観を共有する。2番目からの Variant は先頭の値を参照する。
export default {
 kind:'Components',owner:'DateField',
 properties:{
  max:'text?',
  min:'text?',
  readOnly:'boolean?',
  label:'text',
  error:'text?',
  value:{type:'text',note:'Date は YYYY-MM-DD、Time は HH:mm、DateTime は YYYY-MM-DDTHH:mm。空なら未入力'},
  required:'boolean?',
  disabled:'boolean?',
  invalid:{type:'boolean?',note:'値に誤りがあるか。枠の色と読み上げの両方に示す'},
  region:{type:'text',variants:['DateTime'],note:'値がどの地域の日時か'},
  minuteStep:{type:'number?',variants:['Time','DateTime'],note:'時刻の一覧に並べる分の間隔。直接の入力は制限しない'},
  today:{type:'text?',variants:['Date','DateTime'],note:'今日の日付。省くと、表示環境の今日'},
  now:{type:'text?',variants:['Time','DateTime'],note:'現在時刻（HH:mm）。省くと、表示環境の現在時刻'},
  pinned:{type:'boolean?',note:'選ぶ面を開いたまま、入力欄の下に重ねて置く。展開した姿を並べて比べるときだけ使い、場所は置く側が空ける'},
  inField:{type:'boolean',condition:'Field',note:'外側（Form Field など）が、入力の名前と説明を示す'},
  narrow:{type:'boolean',condition:'Narrow'},
  typed:{type:'text?',state:true,resets:['value'],note:'書きかけの文字'},
  refused:{type:'text?',state:true,resets:['value'],note:'値にできず、元の値へ戻した文字'},
  opened:{type:'boolean',state:true,default:false},
  day:{type:'text',state:true,resets:['value'],initial:({variant,value}:Pick<Scope,'variant'|'value'>)=>dayIn(variant,value),note:'選びかけの日付'},
  time:{type:'text',state:true,resets:['value'],initial:({variant,value}:Pick<Scope,'variant'|'value'>)=>timeIn(variant,value),note:'選びかけの時刻'},
  named:{get:choose(present('region'),str('Standard.Format.Qualified',{label:bind('label'),detail:bind('region')}),bind('label'))},
  openLabel:{get:choose(ofTime,str('Standard.Time.Open',{label:bind('label')}),choose(ofDate,str('Standard.Calendar.Open',{label:bind('label')}),str('Standard.Calendar.OpenWithTime',{label:bind('label')})))},
  shown:{type:'text',get:({variant,typed,value}:Scope)=>typed??shownOf(variant,value)},
  hint:{type:'text',get:({variant}:Scope)=>variant==='Date'?'YYYY-MM-DD':variant==='Time'?'HH:mm':'YYYY-MM-DD HH:mm'},
  wrong:{type:'boolean',get:({variant,typed,min,max}:Scope)=>{
   if(typed===undefined||typed.length<lengthOf(variant))return false
   const v=exact(variant,typed)
   return v===undefined||(!!min&&v<min)||(!!max&&v>max)
  }},
  dayMin:{type:'text?',get:({min}:Scope)=>min?.slice(0,10)},
  dayMax:{type:'text?',get:({max}:Scope)=>max?.slice(0,10)},
  // 日時では、最初の日と最後の日だけ、選べる時刻が狭まる。
  timeMin:{type:'text?',get:({variant,min,day}:Scope)=>variant==='Time'?min:min&&min.slice(0,10)===day?min.slice(11,16):undefined},
  timeMax:{type:'text?',get:({variant,max,day}:Scope)=>variant==='Time'?max:max&&max.slice(0,10)===day?max.slice(11,16):undefined},
  limit:{get:choose(any(present('timeMin'),present('timeMax')),str('Standard.Time.Limit',{from:choose(present('timeMin'),bind('timeMin'),'00:00'),to:choose(present('timeMax'),bind('timeMax'),'23:59')}))},
  draft:{type:'text',get:({variant,day,time}:Scope)=>variant==='Time'?time:variant==='Date'?day:day&&time?`${day}T${time}`:''},
  summary:{type:'text',get:({variant,day,time}:Scope)=>variant==='Time'?time:day||time?`${day||'YYYY-MM-DD'} ${time||'HH:mm'}`:''},
  ready:{type:'boolean',get:({variant,draft,min,max}:Scope)=>exact(variant,draft.replace('T',' '))!==undefined&&!(min&&draft<min)&&!(max&&draft>max)}
 },
 events:{
  onChange:{args:['text'],note:'選べる値になったか、空になった。書きかけの間は知らせない'}
 },
 methods:{
  accepts:{args:['text?'],returns:'boolean',run:({min,max}:Methods,v:string|undefined)=>v!==undefined&&!(min&&v<min)&&!(max&&v>max)},
  choose:{args:['text'],run:({value,setTyped,setRefused,onChange}:Methods,next:string)=>{setTyped(undefined);setRefused(undefined);if(next!==value)onChange(next)}},
  type:{args:['text'],run({variant,choose,accepts,setTyped,setRefused}:Methods,text:string){
   const v=exact(variant,text)
   if(!text||(v!==undefined&&accepts(v)))return choose(v??'')
   setTyped(text);setRefused(undefined)
  }},
  /** 書き終えた。読めないか選べない文字は、元の値へ戻し、そのことを示す。 */
  settle:{run({variant,typed,choose,accepts,setTyped,setRefused}:Methods){
   if(typed===undefined)return
   const v=loose(variant,typed)
   if(v!==undefined&&accepts(v))return choose(v)
   setTyped(undefined);setRefused(typed)
  }},
  pickDay:{args:['text'],run:({setDay}:Methods,text:string)=>setDay(text)},
  pickTime:{args:['text'],run:({setTime}:Methods,text:string)=>setTime(text)},
  /** 選びかけを、いまの値から始める。 */
  begin:{run:({variant,value,setDay,setTime,setTyped,setRefused}:Methods)=>{
   setDay(dayIn(variant,value));setTime(timeIn(variant,value))
   setTyped(undefined);setRefused(undefined)
  }},
  enter:{run:({variant,pinned,narrow,children}:Methods)=>{
   if(pinned)return
   if(variant==='Time')(narrow?children.ClockDialog:children.Clock)?.focus()
   else (narrow?children.CalendarDialog:children.Calendar)?.focus()
  }},
  show:{run:({setOpened}:Methods)=>setOpened(true)},
  shut:{run:({setOpened}:Methods)=>setOpened(false)}
 },
 styles:{
  'Date, Time, DateTime':{tokens:[
   attr("Background","Fill","Base.Interactive.Field.Fill"),
   attr("Border","Fill",{"Default":solid("Base.Structural.Outline.Color"),"ReadOnly":"@Default","Invalid":solid("Base.Functional.Invalid.Color")}),
   attr("Border","Width","Base.Structural.Divider.Width"),
   attr("Border","Style","Value.Solid"),
   attr("Container","Radius","Base.Interactive.Control.Radius"),
   attr("Container","PaddingInline","Base.Interactive.Field.PaddingInline"),
   attr("Container","Height","Base.Interactive.Control.Height"),
   attr("Container","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("Container","Gap","Base.Structural.Tight.Gap"),
   attr("Message","Fill",solid("Base.Functional.Invalid.Color")),
   // Form Field の中で入力欄の下に示す地域の文。置き場所に依らず Date Field が色を持ち、エラーの文には当てない。
   attr("Message","FontSize","Base.Typography.XXSmall.FontSize"),
   attr("Region","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Region","FontSize","Base.Typography.XXSmall.FontSize"),
   // 記入例は、入力した値と読み分けられる補足の色で示す。
   attr("Hint","Fill",solid("Base.Structural.Secondary.Color"),{role:"Text"}),
   attr("Trigger","Fill",solid("Base.Structural.Secondary.Color"),{graphic:true}),
   attr("Picker","Gap","Base.Spacing.L4.Size"),
   attr("Parts","Gap","Base.Spacing.L8.Size"),
   attr('Popover.Container','MaxWidth','Value.None'),
   attr('Popover.Container','PaddingInline','Base.Structural.Panel.PaddingInline'),
   attr('Popover.Container','PaddingBlock','Base.Structural.Panel.PaddingBlock')
  ]},
  Date:{extends:[{from:'Frame.Base',reason:'部品の枠に共通の属性'},{from:'Text.BodyLarge',parts:['Text'],reason:'入力の文字の書式は、大きめの本文の標準に従う'}]},
  'Date, DateTime':{tokens:[attr("DayArea","MinWidth","Value.280px")]},
  'Time, DateTime':{extends:{from:'Date',parts:['Container','Text','@Frame.Base'],reason:'枠と文字の属性は Date と同じ'},tokens:[
   attr("TimeArea","MinWidth","Value.150px"),
   // 狭い幅では、日付と時刻を縦に積むため、一度に4行だけを見せる。
   attr("ShortClock.Column","Height",conditional("Value.144px",{coarse:"Value.176px"}))
  ]}
 },
 // 直接の入力と、選ぶ面を開く操作を並べる。通常の幅では起点に重ね、狭い幅では対話にする。Form Field の中では、名前・説明・エラーを Form Field が示す。
 composition:{part:'Root',of:'@Region',appearance:{Direction:'Vertical',MinWidth:0,WidthMode:'Fill',Gap:style('Container.Gap')},children:[
  {part:'Name',of:'@Region',when:not('inField'),props:{role:'Label',names:'Input'},children:[
   {part:'Label',of:'Text.BodyMedium',children:[{value:bind('named')},{part:'RequiredMark',of:'@Text',when:bind('required'),props:{decorative:true},children:[{value:str('Standard.State.RequiredMark')}]}]}
  ]},
  {part:'Container',of:'@Region',appearance:{...face,Direction:'Horizontal',Align:'Center',WidthMode:'Fill'},children:[
   {part:'Input',of:'@Input',props:{role:'Text',value:bind('shown'),placeholder:bind('hint'),autoComplete:'off',leftToRight:true,onEdit:event('type'),onCommit:event('settle'),onBlur:event('settle'),required:bind('required'),readOnly:bind('readOnly'),disabled:bind('disabled'),invalid:any('invalid','wrong',present('error')),describedBy:[choose(all('inField',present('region')),'Region'),choose(present('refused'),'Refusal'),choose(all(not('inField'),present('error')),'Message')]},appearance:{WidthMode:'Fill',HeightMode:'Fill'}},
   {part:'Popover',of:'Popover.Primary',when:all(not('readOnly'),any(not('narrow'),'pinned')),props:{label:bind('openLabel'),pinned:choose('pinned','Anchored')},slots:{trigger:[opener('',sequence(event('begin'),event('toggle')),'open')],children:picker('','close')}},
   {...opener('Dialog',sequence(event('begin'),event('show')),'opened'),when:all(not('readOnly'),'narrow',not('pinned'))}
  ]},
  {part:'Dialog',of:'Dialog.Primary',when:all('narrow','opened',not('pinned')),props:{title:bind('named'),cancel:event('shut')},children:picker('Dialog','shut')},
  {part:'Region',of:'@Text',when:all('inField',present('region')),children:[{value:bind('region')}]},
  {part:'Refusal',of:'@Text',when:present('refused'),props:{role:'Alert'},appearance:{Text:{Fill:style('Message.Fill'),FontSize:style('Message.FontSize')}},children:[{value:str('Standard.Format.Refused',{text:bind('refused')})}]},
  {part:'Message',of:'@Text',when:all(not('inField'),present('error')),props:{role:'Alert'},children:[{value:bind('error')}]}
 ]},
 contrast:[
  {front:['Message','Region'],outside:'部品の面の外に出る文字：置いた場所の面で決まる'}
 ]
} satisfies Definition
