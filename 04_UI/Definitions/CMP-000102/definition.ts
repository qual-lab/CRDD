import {all,attr,bind,choose,conditional,type Definition,event,not,raised,solid,str,style} from '@crdd/design'
import type {TimePickerMethods as Methods,TimePickerScope as Scope} from '@ui/Standard/TimePicker'
/** 時刻は、0時からの分で計算する。 */
const two=(n:number)=>String(n).padStart(2,'0')
const textOf=(t:number)=>`${two(Math.floor(t/60))}:${two(t%60)}`
/** HH:mm。24:00 は受けず、補正もしない。 */
const timeOf=(t:string|undefined):number|undefined=>{
 const [,h,m]=/^(\d\d):(\d\d)$/.exec(t??'')??[]
 return h!==undefined&&Number(h)<24&&Number(m)<60?Number(h)*60+Number(m):undefined
}
/** いまの時刻。表示を続けても古くならないように、要るときに求める。 */
const clockOf=(now:string|undefined)=>{const d=new Date();return timeOf(now)??d.getHours()*60+d.getMinutes()}
/** 全角、区切りのない数字、1桁の時も読む。分は2桁だけを読み、書きかけを決めない。 */
const readOf=(raw:string):number|undefined=>{
 const t=raw.normalize('NFKC').trim(),[,h,m]=/^(\d{1,2}):(\d\d)$/.exec(t)??/^(\d{1,2})(\d\d)$/.exec(t)??[]
 return h&&m?timeOf(`${h.padStart(2,'0')}:${m}`):undefined
}
const within=(t:number|undefined,{low,high}:{low:number;high:number})=>t!==undefined&&t>=low&&t<=high
type Side='Hours'|'Minutes'
export default {
 kind:'Components',owner:'TimePicker',
 types:{
  TimeRange:{low:'number',high:'number'},
  TimeOption:{id:'text',chosen:'boolean',now:'boolean',disabled:'boolean',reached:'boolean'},
  // 選びかけの時と分、または書きかけの文字。of は、そのとき知らせた値で、値がほかから替われば使わない。ended は、読めないまま書き終えたか。
  TimePicked:{hour:'number?',minute:'number?',of:'text',listed:'boolean?',text:'text?',ended:'boolean?'}
 },
 properties:{
  label:'text',
  value:{type:'text',note:'時刻（HH:mm）。空なら未選択'},
  min:{type:'text?',note:'選べる最初の時刻'},
  max:{type:'text?',note:'選べる最後の時刻'},
  minuteStep:{type:'number',default:1,note:'一覧に並べる分の間隔。直接の入力と、渡した値は制限しない。間隔に合わない値は、一覧に加えて示す'},
  disabled:'boolean?',
  now:{type:'text?',note:'現在時刻。省くと、表示環境の現在時刻'},
  picked:{type:'TimePicked?',state:true},
  range:{type:'TimeRange',get:({min,max}:Scope)=>({low:timeOf(min)??0,high:timeOf(max)??1439})},
  held:{type:'number?',get:({value}:Scope)=>timeOf(value)},
  live:{type:'TimePicked?',get:({picked,value}:Scope)=>picked?.of===value?picked:undefined},
  hour:{type:'number?',get:({live,held}:Scope)=>live?live.hour:held===undefined?undefined:Math.floor(held/60)},
  minute:{type:'number?',get:({live,held}:Scope)=>live?live.minute:held===undefined?undefined:held%60},
  current:{type:'number',note:'描いたときの現在時刻',get:({now}:Scope)=>clockOf(now)},
  hours:{type:'TimeOption[]',get:({hour,range,disabled,current}:Scope)=>{
   const open=(h:number)=>!disabled&&h*60+59>=range.low&&h*60<=range.high,all=Array.from({length:24},(_,h)=>h),reached=hour!==undefined&&open(hour)?hour:all.find(open)
   return all.map(h=>({id:two(h),chosen:h===hour,now:h===Math.floor(current/60),disabled:!open(h),reached:h===reached}))
  }},
  minutes:{type:'TimeOption[]',get:({hour,minute,minuteStep,range,disabled,current}:Scope)=>{
   const step=Math.max(1,Math.floor(minuteStep)),open=(m:number)=>!disabled&&(hour===undefined||within(hour*60+m,range)),
    all=Array.from({length:60},(_,m)=>m).filter(m=>m%step===0||m===minute),reached=minute!==undefined&&open(minute)?minute:all.find(open)
   return all.map(m=>({id:two(m),chosen:m===minute,now:m===current%60,disabled:!open(m),reached:m===reached}))
  }},
  shown:{type:'text',get:({live,hour,minute}:Scope)=>live?.text??(hour===undefined&&minute===undefined?'':`${hour===undefined?'HH':two(hour)}:${minute===undefined?'mm':two(minute)}`)},
  wrong:{type:'boolean',get:({live,hour,minute,range}:Scope)=>live?.text?!!live.ended||live.text.length>=5:hour!==undefined&&minute!==undefined&&!within(hour*60+minute,range)},
  answer:{type:'text',note:'選びかけが指す、選べる時刻。そろわないか選べない間は空',get:({hour,minute,range}:Scope)=>{
   const t=hour===undefined||minute===undefined?undefined:hour*60+minute
   return t!==undefined&&within(t,range)?textOf(t):''
  }}
 },
 events:{
  onChange:{args:['text'],note:'時と分がそろい、選べる時刻になった。そろわないか、選べない間は、空を知らせる'}
 },
 methods:{
  focus:{public:true,note:'選んだ時、なければ最初の選べる時へ焦点を移す',run({hours,children}:Methods){
   const x=hours.find(x=>x.reached)
   if(x)children.Hour(x.id)?.focus()
  }},
  /** 時と分を決める。そろって選べるときだけ、時刻として知らせる。 */
  put:{args:['number?','number?','boolean'],run({value,range,onChange,setPicked}:Methods,hour:number|undefined,minute:number|undefined,listed:boolean){
   const t=hour===undefined||minute===undefined?undefined:hour*60+minute,next=t!==undefined&&within(t,range)?textOf(t):''
   setPicked({hour,minute,of:next,listed})
   if(next!==value)onChange(next)
  }},
  pickHour:{args:['text'],run:({minute,put}:Methods,id:string)=>put(Number(id),minute,true)},
  pickMinute:{args:['text'],run:({hour,put}:Methods,id:string)=>put(hour,Number(id),true)},
  pickNow:{run({now,put}:Methods){const t=clockOf(now);put(Math.floor(t/60),t%60,false)}},
  /** 書きかけの間は、前の時刻のまま決まらないように、空を知らせる。 */
  type:{args:['text'],run({value,put,onChange,setPicked}:Methods,text:string){
   const t=timeOf(text.normalize('NFKC'))
   if(!text)put(undefined,undefined,false)
   else if(t===undefined){setPicked({of:'',text});if(value)onChange('')}
   else put(Math.floor(t/60),t%60,false)
  }},
  /** 書き終えた。読めない文字は、別の時刻へ直さず、誤りとして残す。 */
  settle:{run({live,put,setPicked}:Methods){
   if(!live?.text)return
   const t=readOf(live.text)
   if(t===undefined)setPicked({...live,ended:true})
   else put(Math.floor(t/60),t%60,false)
  }},
  /** 選べる範囲が替わり、選びかけが選べる時刻になったら知らせる。 */
  renew:{run({live,answer,hour,minute,put}:Methods){
   if(live&&answer&&live.of!==answer)put(hour,minute,!!live.listed)
  }},
  /** 一覧で選んだ項目は、もう見えている。ほかの経路で替わったときだけ、先頭へ送る。時と分の選んだ値が、同じ段に並ぶ。 */
  show:{run({live,children}:Methods){
   if(live?.listed)return
   children.Hours.showPicked('Start');children.Minutes.showPicked('Start')
  }},
  keyed:{args:['text','text','boolean','boolean'],returns:'boolean',run({children,hours,minutes}:Methods,side:string,key:string,_shift:boolean,ctrl:boolean){
   const way=({ArrowUp:'Previous',ArrowDown:'Next',Home:'First',End:'Last'} as const)[key]
   if(ctrl)return false
   if(way)return children[side as Side].enter(way)
   if(key==='ArrowRight'&&side==='Hours'){const x=minutes.find(x=>x.reached);if(x)children.Minute(x.id)?.focus();return true}
   if(key==='ArrowLeft'&&side==='Minutes'){const x=hours.find(x=>x.reached);if(x)children.Hour(x.id)?.focus();return true}
   return false
  }}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Structural.Tight.Gap"),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   // 行は標準の操作高で、一度に6行を見せる。高さは行の整数倍にして、止まった行を途中で切らない。Calendar の6週と同じ段に並ぶ。
   attr("Row","Height","Base.Interactive.Control.Height"),
   // 数だけを中央に置くため、左右の余白を持たない。選んだ項目の枠が、面の端にそろう。
   attr("Row","PaddingInline","Value.0px"),
   attr("Chosen","Width","Base.Structural.Divider.Width"),
   attr("Chosen","Fill",solid("Base.Interactive.OnSelected.Color"),{role:"Line"}),
   attr("Column","Height",conditional("Value.216px",{coarse:"Value.264px"})),
   attr("NowName","Fill",solid("Base.Accent.Default.Color")),
   attr('NowName.Text','FontWeight','Base.Typography.Bold.FontWeight'),
   attr('NowChosen.Text','FontWeight','Base.Typography.Bold.FontWeight')
  ]}
 },
 // 面は持たない。時と分を、送れる二つの一覧で並べる。
 composition:{part:'Container',of:'@Region',props:{role:'Group',label:bind('label'),watch:bind('answer'),onSettled:event('renew')},appearance:{Direction:'Vertical',Gap:style('Container.Gap')},children:[
  {part:'Entry',of:'TextField.Primary',props:{label:bind('label'),value:bind('shown'),placeholder:'HH:mm',disabled:bind('disabled'),invalid:bind('wrong'),onChange:event('type'),onCommit:event('settle')}},
  {part:'Columns',of:'@Region',props:{watch:bind('value'),onSettled:event('show')},appearance:{Tracks:['Fill','Fill'],Gap:style('Container.Gap')},children:(['Hours','Minutes'] as const).map(side=>{
   const one=side==='Hours'?'Hour':'Minute',list=side==='Hours'?'hours':'minutes'
   return {part:`${one}Side`,of:'@Region',appearance:{Direction:'Vertical',MinWidth:0},children:[
    {part:`${one}Heading`,of:'@Region',appearance:{TextAlign:'Center'},children:[{part:`${one}Title`,of:'Text.BodySmall',props:{tone:'Secondary'},children:[{value:str(`Standard.Time.${one}`)}]}]},
    {part:side,of:'@Region',props:{role:'Group',label:str(`Standard.Time.${one}`),tabStop:false,onKey:event('keyed',side,raised(0),raised(1),raised(2))},appearance:{Direction:'Vertical',Scroll:'Vertical',Height:style('Column.Height')},children:[
     {part:one,of:'ListItem.Compact',omit:[{parts:['Overline','Title','SupportingText','Chevron'],reason:'数だけを並べる'}],each:{of:bind(list),as:'x',key:bind('x.id')},props:{selected:bind('x.chosen'),disabled:bind('x.disabled'),tabStop:bind('x.reached'),label:choose('x.now',str('Standard.Time.Current',{value:bind('x.id')}),bind('x.id')),onSelect:event(side==='Hours'?'pickHour':'pickMinute',bind('x.id'))},appearance:{Container:{MinHeight:style('Row.Height'),PaddingInline:style('Row.PaddingInline')}},children:[
      // 選んだ項目は、Calendar の日と同じく、面と枠の両方で示す。配色を環境が決めるときも、枠で分かる。
      {part:'Chosen',id:`${one}Chosen`,of:'@Region',when:bind('x.chosen'),props:{decorative:true},appearance:{Position:'Absolute',Left:0,Right:0,Top:0,Bottom:0,Border:{Width:style('Chosen.Width'),Fill:style('Chosen.Fill'),Style:'Solid'}}},
      {part:`${one}Value`,of:'@Region',appearance:{TextAlign:'Center'},children:[
      {part:`${one}Name`,of:'Text.BodyMedium',when:not('x.now'),children:[{value:bind('x.id')}]},
      {part:'NowName',id:`${one}Now`,of:'Text.BodyMedium',when:all('x.now',not('x.chosen')),children:[{value:bind('x.id')}]},
      // 選んだ面の上では、文字の色は選択に従い、太さだけで現在を示す。
      {part:'NowChosen',id:`${one}NowChosen`,of:'Text.BodyMedium',when:all('x.now','x.chosen'),children:[{value:bind('x.id')}]}
     ]}]},
     {part:'Bar',id:`${side}Bar`,of:'ScrollBar.Vertical'}
    ]}
   ]}
  })},
  {part:'ToNow',of:'Button.Secondary',props:{disabled:bind('disabled'),onClick:event('pickNow')},children:[{value:str('Standard.Time.UseNow')}]}
 ]}
} satisfies Definition
