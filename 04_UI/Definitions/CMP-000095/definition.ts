import {bind,type Definition,event,not,present,raised} from '@crdd/design'
import type {TabPanelMethods as Methods} from '@ui/Standard/TabPanel'
// 切り替える本文。並び・余白・送り方は Frame の属性をそのまま持ち、Tabs の項目との対応と読み上げだけを足す。
export default {
 kind:'Components',owner:'TabPanel',
 types:{
  // name は領域の論理名で、Tabs の panel に渡す名前と同じにする。value はこの本文を出す項目。
  PanelLink:{name:'text',value:'text'}
 },
 properties:{
  panel:{type:'PanelLink?',note:'Tabs との対応。本文を一つだけ置いて切り替えるときの value は選択中の項目、項目ごとに本文を置くときはその項目。省くと、Tabs と結ばないふつうの枠になる'},
  tabStop:{type:'boolean?',default:true,note:'Tab で本文に入れるか。省くと入れる。中の操作から入って送れるときだけ false にする'},
  children:'slot?'
 },
 events:{
  onMeasure:{optional:true,args:['number','number'],note:'本文の実際の大きさ（幅・高さ）'}
 },
 methods:{
  measure:{public:true,returns:'number[]',note:'表示領域での位置と大きさ（左・上・幅・高さ）',run:({children,panel}:Methods)=>(panel?children.Linked:children.Container)?.measure()??[0,0,0,0]},
  holds:{public:true,returns:'boolean',note:'焦点が本文の中にあるか',run:({children,panel}:Methods)=>(panel?children.Linked:children.Container)?.holds()??false},
  focus:{public:true,note:'本文へ焦点を移す',run:({children,panel}:Methods)=>{if(panel)children.Linked?.focus();else children.Container?.focus()}}
 },
 styles:{
  Primary:{extends:{from:'Frame.Primary',reason:'本文の並び・余白・送り方は Frame と同じ'}}
 },
 // Tabs と結ばない間は、意味を持たないふつうの枠として描く。
 composition:{group:[
  {part:'Container',id:'Linked',of:'@Region',root:true,when:present('panel'),props:{role:'TabPanel',panel:bind('panel.name'),item:bind('panel.value'),tabStop:bind('tabStop'),onMeasure:event('onMeasure',raised(0),raised(1))},children:[{value:bind('children')}]},
  {part:'Container',of:'@Region',root:true,when:not(present('panel')),props:{tabStop:false,onMeasure:event('onMeasure',raised(0),raised(1))},children:[{value:bind('children')}]}
 ]}
} satisfies Definition
