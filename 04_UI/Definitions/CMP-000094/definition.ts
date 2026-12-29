import {attr,bind,present,type Definition} from '@crdd/design'
// 主領域。画面の見出し（Page Header）と、画面全体の条件を上に固定し、残りの高さを本文に使う。
// 本文に何を並べるかは知らない。一つの領域は Frame、並べて配分を変える領域は Split View を置く。
export default {
 kind:'Components',owner:'MainContent',
 properties:{
  title:{type:'slot',note:'画面名'},
  heading:{type:'boolean',default:false,note:'画面名を、画面の見出し（h1）にするか'},
  narrow:{type:'boolean',default:false,note:'狭い幅で見せるか。どの幅を狭いとするかは利用側が決めて渡す'},
  views:{type:'slot?',note:'表示の切替（Tabs など）'},
  actions:{type:'slot?',note:'画面全体への操作'},
  filter:{type:'slot?',note:'画面全体に掛かる条件（Filter Bar など）。一つの一覧だけの条件は、その一覧に置く'},
  panel:{type:'TabPanel.PanelLink?',note:'views の Tabs が本文全体を切り替えるときの、領域の名前と選択中の項目'},
  children:{type:'slot',note:'本文。残りの高さを使い、標準では送らない'}
 },
 styles:{
  Base:{tokens:[
   attr('Area.Container','HeightMode','Value.Fill'),
   attr('Area.Header.Container','Direction','Value.Vertical'),
   attr('Area.Header.Container','Align','Value.Stretch'),
   attr('Area.Header.Container','Wrap','Value.false'),
   attr('Area.Header.Container','MaxHeight','Value.None'),
   attr('Area.HeaderDivider.Line','Width','Value.0'),
   attr('Filter.Container','PaddingBlockEnd','Value.14px'),
   attr('Body.Container','HeightMode','Value.Fill')
  ]}
 },
 composition:{part:'Area',of:'Container.Base',omit:[{parts:['Footer','FooterDivider'],reason:'下に固定する領域を持たない'}],
  // 見出しの帯は、Page Header と条件を縦に積むだけにする。帯の境界線・余白・折返しは Page Header の決まりと重なるため置かない。
  slots:{
   header:[
    {part:'PageHeader',of:'PageHeader.Primary',props:{heading:bind('heading'),narrow:bind('narrow')},slots:{title:[{value:bind('title')}],views:[{value:bind('views'),when:present('views')}],actions:[{value:bind('actions'),when:present('actions')}]}},
    {part:'Filter',of:'Frame.Primary',when:present('filter'),children:[{value:bind('filter')}]}
   ]
  },
  children:[
   {part:'Body',of:'TabPanel.Primary',props:{panel:bind('panel'),tabStop:false},children:[{value:bind('children')}]}
  ]}
} satisfies Definition
