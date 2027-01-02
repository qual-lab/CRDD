import {all,any,attr,bind,choose,type Definition,event,not,solid,str,style} from '@crdd/design'
import type {CalendarMethods as Methods,CalendarScope as Scope} from '@ui/Standard/Calendar'
/** 日付は、1970-01-01 からの日数で計算する。時刻と地域の差を持ち込まない。 */
const dayMs=86400000
const textOf=(d:number)=>new Date(d*dayMs).toISOString().slice(0,-14)
/** 実在する日付だけを日数にする。 */
const dayOf=(t:string|undefined):number|undefined=>{
 const n=/^\d{4}-\d\d-\d\d$/.test(t??'')?Date.parse(`${t}T00:00Z`)/dayMs:Number.NaN
 return Number.isInteger(n)&&textOf(n)===t?n:undefined
}
const first=dayOf('0001-01-01')??0,last=dayOf('9999-12-31')??0
const within=(d:number,low:number,high:number)=>Math.max(low,Math.min(high,d))
/** 月は、0年1月から数えた番号で計算する。 */
const monthOf=(d:number)=>{const [y=0,m=1]=textOf(d).split('-').map(Number);return y*12+m-1}
const monthText=(m:number)=>`${String(Math.floor(m/12)).padStart(4,'0')}-${String(m%12+1).padStart(2,'0')}`
const startOf=(m:number)=>dayOf(`${monthText(m)}-01`)??first
/** 月の中の同じ日。ない日は、月の末日にする。 */
const sameDay=(m:number,d:number)=>{const a=startOf(m);let n=a+d-startOf(monthOf(d));while(monthOf(n)>m)n--;return n}
/** 0 が日曜の曜日。1970-01-01 は木曜。 */
const weekdayOf=(d:number)=>(((d+4)%7)+7)%7
const written=(locale:string,o:Intl.DateTimeFormatOptions)=>{const f=new Intl.DateTimeFormat(locale,{...o,calendar:'gregory',timeZone:'UTC'});return (d:number)=>f.format(d*dayMs)}
/** 日の数だけ。言語によって付く「日」などを除く。 */
const dayName=(locale:string)=>{const f=new Intl.DateTimeFormat(locale,{day:'numeric',calendar:'gregory',timeZone:'UTC'});return (d:number)=>f.formatToParts(d*dayMs).find(x=>x.type==='day')?.value??''}
const here=()=>{const n=new Date();return Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())/dayMs}
/** いまの日付。表示を続けても古くならないように、要るときに求める。 */
const todayOf=(today:string|undefined)=>dayOf(today)??here()
const columns=['Fill','Fill','Fill','Fill','Fill','Fill','Fill'] as const
export default {
 kind:'Components',owner:'Calendar',
 types:{
  CalendarRange:{low:'number',high:'number'},
  CalendarDay:{id:'text',text:'text',name:'text',label:'text',outside:'boolean',today:'boolean',chosen:'boolean',disabled:'boolean',reached:'boolean'},
  CalendarWeek:{id:'text',days:'CalendarDay[]'},
  CalendarOption:{id:'text',label:'text',disabled:'boolean'}
 },
 properties:{
  label:'text',
  value:{type:'text',note:'選んだ日付（YYYY-MM-DD）。空なら未選択'},
  min:{type:'text?',note:'選べる最初の日付'},
  max:{type:'text?',note:'選べる最後の日付'},
  disabled:'boolean?',
  month:{type:'text?',requires:['onMonthChange'],note:'表示する月（YYYY-MM）。渡すと、利用側が表示する月を持つ'},
  today:{type:'text?',note:'今日の日付。省くと、表示環境の今日'},
  weekStart:{type:'number?',note:'週の始まりの曜日。0 が日曜、6 が土曜。省くと言語の習慣に従う'},
  locale:{type:'text',condition:'Locale'},
  moved:{type:'number?',state:true,resets:['value'],note:'前後へ送って表示している月'},
  at:{type:'number?',state:true,resets:['value'],note:'キーで移した焦点の日。選択とは別に動く'},
  chosen:{type:'number?',get:({value}:Scope)=>dayOf(value)},
  now:{type:'number',note:'描いたときの今日',get:({today}:Scope)=>todayOf(today)},
  range:{type:'CalendarRange',get:({min,max}:Scope)=>({low:dayOf(min)??first,high:dayOf(max)??last})},
  shown:{type:'number',get:({month,moved,chosen,now,range}:Scope)=>{
   const given=dayOf(`${month}-01`)
   return given===undefined?(moved??monthOf(chosen??within(now,range.low,range.high))):monthOf(given)
  }},
  // 焦点を受ける日は、いつも一つ。月を送った直後は、選んだ日・今日・月の最初の選べる日の順で決める。
  reached:{type:'number',get:({at,chosen,now,range,shown}:Scope)=>[at,chosen,now].find(d=>d!==undefined&&monthOf(d)===shown)??within(startOf(shown),Math.min(range.low,startOf(shown+1)-1),last)},
  from:{type:'number',get:({weekStart,locale}:Scope)=>{
   const l=new Intl.Locale(locale) as Intl.Locale&{getWeekInfo?:()=>{firstDay:number};weekInfo?:{firstDay:number}}
   return (weekStart??(l.getWeekInfo?.()??l.weekInfo)?.firstDay??0)%7
  }},
  weekdays:{type:'CalendarOption[]',get:({from,locale}:Scope)=>{
   const short=written(locale,{weekday:'short'}),start=first-weekdayOf(first)+7+from
   return columns.map((_,i)=>({id:String(i),label:short(start+i),disabled:false}))
  }},
  weeks:{type:'CalendarWeek[]',get:({shown,from,locale,now,chosen,disabled,range,reached}:Scope)=>{
   const begin=startOf(shown),start=begin-((weekdayOf(begin)-from+7)%7),full=written(locale,{dateStyle:'full'}),name=dayName(locale)
   return Array.from({length:6},(_,w)=>({id:String(w),days:Array.from({length:7},(_,i)=>{
    const d=start+w*7+i
    return {id:String(i),text:textOf(d),name:name(d),label:full(d),outside:monthOf(d)!==shown,today:d===now,chosen:d===chosen,disabled:!!disabled||d<range.low||d>range.high,reached:d===reached}
   })}))
  }},
  title:{type:'text',get:({locale,shown}:Scope)=>written(locale,{year:'numeric',month:'long'})(startOf(shown))},
  year:{type:'text',get:({shown}:Scope)=>String(Math.floor(shown/12))},
  monthId:{type:'text',get:({shown}:Scope)=>String(shown%12)},
  years:{type:'CalendarOption[]',get:({shown,range,locale}:Scope)=>{
   const y=Math.floor(shown/12),low=Math.floor(monthOf(range.low)/12),high=Math.floor(monthOf(range.high)/12),name=written(locale,{year:'numeric'})
   return Array.from({length:21},(_,i)=>y-10+i).filter(x=>x===y||(x>=low&&x<=high)).map(x=>({id:String(x),label:name(startOf(x*12)),disabled:false}))
  }},
  months:{type:'CalendarOption[]',get:({shown,range,locale}:Scope)=>{
   const name=written(locale,{month:'long'})
   return Array.from({length:12},(_,i)=>shown-shown%12+i).map(m=>({id:String(m%12),label:name(startOf(m)),disabled:m<monthOf(range.low)||m>monthOf(range.high)}))
  }},
  before:{type:'boolean',get:({shown,range}:Scope)=>shown>monthOf(range.low)},
  after:{type:'boolean',get:({shown,range}:Scope)=>shown<monthOf(range.high)}
 },
 events:{
  onChange:{args:['text'],note:'日付を選んだ'},
  onPick:{optional:true,note:'日を押した。選んでいる日でも知らせるので、選び終えたら閉じる使い方に使う'},
  onMonthChange:{optional:true,args:['text'],note:'表示する月を替えた。選択は変わらない'}
 },
 methods:{
  focus:{public:true,note:'選んだ日、なければ今日か表示中の月の日へ焦点を移す',run({weeks,children}:Methods){
   for(const w of weeks)for(const d of w.days)if(d.reached)children.Day(w.id,d.id)?.focus()
  }},
  /** 表示だけを替える。 */
  turn:{args:['number'],run({shown,range,setMoved,setAt,onMonthChange}:Methods,to:number){
   const next=within(to,monthOf(range.low),monthOf(range.high))
   if(next===shown)return
   setMoved(next);setAt(undefined)
   onMonthChange?.(monthText(next))
  }},
  step:{args:['number'],run:({shown,turn}:Methods,by:number)=>turn(shown+by)},
  pickYear:{args:['text'],run:({shown,turn}:Methods,id:string)=>turn(Number(id)*12+shown%12)},
  pickMonth:{args:['text'],run:({shown,turn}:Methods,id:string)=>turn(shown-shown%12+Number(id))},
  showToday:{run({today,turn,setAt}:Methods){const d=todayOf(today);turn(monthOf(d));setAt(d)}},
  move:{args:['number'],run({range,turn,setAt,focus,afterUpdate}:Methods,to:number){
   const d=within(to,range.low,range.high)
   turn(monthOf(d));setAt(d)
   afterUpdate(()=>focus())
  }},
  keyed:{args:['text','boolean','boolean'],returns:'boolean',run({reached,from,disabled,move}:Methods,key:string,shift:boolean,ctrl:boolean){
   if(ctrl||disabled)return false
   const at=(weekdayOf(reached)-from+7)%7,month=(by:number)=>sameDay(within(monthOf(reached)+by*(shift?12:1),monthOf(first),monthOf(last)),reached)
   const to=key==='ArrowLeft'?reached-1:key==='ArrowRight'?reached+1:key==='ArrowUp'?reached-7:key==='ArrowDown'?reached+7:key==='Home'?reached-at:key==='End'?reached+6-at:key==='PageUp'?month(-1):key==='PageDown'?month(1):undefined
   if(to===undefined)return false
   move(to)
   return true
  }},
  choose:{args:['text'],run({value,shown,turn,setAt,focus,afterUpdate,onChange,onPick}:Methods,text:string){
   const d=dayOf(text)
   if(text!==value)onChange(text)
   onPick?.()
   if(d===undefined)return
   setAt(d)
   if(monthOf(d)===shown)return
   // 月の外の日を選ぶと、表の中の位置が替わる。値が同じでもその月を示し、焦点を選んだ日へ移す。
   turn(monthOf(d));setAt(d)
   afterUpdate(()=>focus())
  }}
 },
 styles:{
  Primary:{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Container","Gap","Base.Structural.Tight.Gap"),
   attr("Text","Fill",solid("Base.Structural.Foreground.Color")),
   attr("Weekday","Fill",solid("Base.Structural.Secondary.Color")),
   attr("Cell","Height","Base.Interactive.Control.Height"),
   attr("Day","Radius","Base.Interactive.Control.Radius"),
   attr("DayBackground","Fill",{"Default":"Value.None","Hover":solid("Base.Interactive.ActionHover.Color"),"Pressed":"@Hover","Disabled":"@Default","Selected":solid("Base.Interactive.Selected.Color"),"SelectedHover":solid("Base.Interactive.SelectedHover.Color"),"SelectedPressed":"@SelectedHover","SelectedDisabled":"@Selected"}),
   // 選んだ日は、面と枠の両方で示す。配色を環境が決めるときも、枠で分かる。
   attr("DayBorder","Width",{"Default":"Value.0","Selected":"Base.Structural.Divider.Width"}),
   attr("DayBorder","Fill",solid("Base.Interactive.OnSelected.Color")),
   attr("DayName","Fill",{"Default":solid("Base.Structural.Foreground.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")}),
   attr("OutsideName","Fill",{"Default":solid("Base.Structural.Secondary.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")}),
   attr("TodayName","Fill",{"Default":solid("Base.Accent.Default.Color"),"Selected":solid("Base.Interactive.OnSelected.Color")}),
   attr("Day","Opacity",{"Default":"Value.1","Disabled":"Base.Interactive.Disabled.Opacity"}),
   attr("FocusRing","Fill",solid("Base.Interactive.Focus.Color")),
   attr("FocusRing","Width","Base.Interactive.Focus.Width"),
   attr("TodayMark","Height","Value.2px"),
   attr('TodayName.Text','FontWeight','Base.Typography.Bold.FontWeight')
  ]}
 },
 // 面は持たない。置いた場所の面（ページ、Popover、Dialog）の上に、月の操作と日付の表だけを描く。
 composition:{part:'Container',of:'@Region',props:{role:'Group',label:bind('label')},appearance:{Direction:'Vertical',Gap:style('Container.Gap')},children:[
  {part:'Bar',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',Justify:'SpaceBetween',Gap:style('Container.Gap')},children:[
   {part:'Previous',of:'IconButton.Primary',props:{label:str('Standard.Calendar.PreviousMonth'),disabled:any('disabled',not('before')),onClick:event('step',-1)},children:[{part:'PreviousIcon',of:'Icon.Small',props:{icon:'previous-column'}}]},
   {part:'Period',of:'@Region',appearance:{Direction:'Horizontal',Align:'Center',Gap:style('Container.Gap')},children:[
    {part:'Year',of:'Select.Compact',omit:[{parts:['Label','ManageItem'],reason:'名前は読み上げだけで示し、選択肢を管理する画面はない'}],props:{label:str('Standard.Calendar.Year'),showLabel:false,options:bind('years'),value:bind('year'),disabled:bind('disabled'),onChange:event('pickYear')}},
    {part:'Month',of:'Select.Compact',omit:[{parts:['Label','ManageItem'],reason:'名前は読み上げだけで示し、選択肢を管理する画面はない'}],props:{label:str('Standard.Calendar.Month'),showLabel:false,options:bind('months'),value:bind('monthId'),disabled:bind('disabled'),onChange:event('pickMonth')}}
   ]},
   {part:'Next',of:'IconButton.Primary',props:{label:str('Standard.Calendar.NextMonth'),disabled:any('disabled',not('after')),onClick:event('step',1)},children:[{part:'NextIcon',of:'Icon.Small',props:{icon:'next-column'}}]}
  ]},
  {part:'Title',of:'@Text',props:{role:'Status',spoken:true},children:[{value:bind('title')}]},
  {part:'Grid',of:'@Region',props:{role:'Table',labelledBy:'Title',onKey:event('keyed')},appearance:{Direction:'Vertical'},children:[
   {part:'Names',of:'@Region',props:{role:'Row'},appearance:{Tracks:columns,Align:'Center',Text:{Fill:style('Weekday.Fill')}},children:[
    {part:'Weekday',of:'@Region',each:{of:bind('weekdays'),as:'name',key:bind('name.id')},props:{role:'ColumnHeader'},appearance:{TextAlign:'Center'},children:[{part:'WeekdayName',of:'Text.BodySmall',children:[{value:bind('name.label')}]}]}
   ]},
   {part:'Week',of:'@Region',each:{of:bind('weeks'),as:'week',key:bind('week.id')},props:{role:'Row'},appearance:{Tracks:columns,Align:'Stretch'},children:[
    // 今日の印は、選択と重ねても両方が分かるように、日付の下の線で示す。
    {part:'Cell',of:'@Region',each:{of:bind('week.days'),as:'day',key:bind('day.id')},props:{role:'Cell',current:choose('day.today','date')},appearance:{Height:style('Cell.Height')},children:[
     {part:'Day',of:'@Region',props:{role:'Button',label:choose('day.today',str('Standard.Calendar.Today',{date:bind('day.label')}),bind('day.label')),pressed:bind('day.chosen'),disabled:bind('day.disabled'),tabStop:bind('day.reached'),onPress:event('choose',bind('day.text'))},
      appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',WidthMode:'Fill',Height:{value:100,unit:'%'},Radius:style('Day.Radius'),Opacity:style('Day.Opacity'),Fill:style('DayBackground.Fill'),Border:{Width:style('DayBorder.Width'),Fill:style('DayBorder.Fill'),Style:'Solid'},FocusRing:{Fill:style('FocusRing.Fill'),Width:style('FocusRing.Width')}},children:[
      {part:'DayName',of:'Text.BodyMedium',when:not(any('day.today','day.outside')),children:[{value:bind('day.name')}]},
      {part:'OutsideName',of:'Text.BodyMedium',when:all('day.outside',not('day.today')),children:[{value:bind('day.name')}]},
      {part:'TodayName',of:'Text.BodyMedium',when:bind('day.today'),children:[{value:bind('day.name')}]},
      {part:'TodayMark',of:'@Region',when:bind('day.today'),props:{role:'Rule'},appearance:{Position:'Absolute',Left:{value:30,unit:'%'},Right:{value:30,unit:'%'},Bottom:{value:4,unit:'px'},Height:style('TodayMark.Height'),Fill:'Current'}}
     ]}
    ]}
   ]}
  ]},
  {part:'ToToday',of:'Button.Secondary',props:{disabled:bind('disabled'),onClick:event('showToday')},children:[{value:str('Standard.Calendar.ShowToday')}]}
 ]}
} satisfies Definition
