import {bind,type Definition,event,str} from '@crdd/design'
import type {SplitSwitcherMethods as Methods} from '@ui/Standard/SplitSwitcher'
// 左右に並べた二つの領域の、どちらを見せるかを選ぶ。図柄・順序・選択肢の名前だけを決め、見せ方の値は置く側が一つだけ持つ。
// 配置・寸法・配分は Split View、選択の動きと見た目は Segmented Control が受け持つ。
export default {
 kind:'Components',owner:'SplitSwitcher',
 types:{
  // First は左だけ、Both は両方、Second は右だけ。
  SplitShown:['First','Both','Second']
 },
 properties:{
  first:{type:'text',note:'左の領域の名前'},
  second:{type:'text',note:'右の領域の名前'},
  value:{type:'SplitShown',note:'いまの見せ方'}
 },
 events:{
  onChange:{args:['SplitShown'],note:'見せ方を選んだ'}
 },
 methods:{
  choose:{args:['text'],run:({onChange}:Methods,id:string)=>onChange(id==='First'||id==='Second'?id:'Both')}
 },
 styles:{Primary:{}},
 composition:{part:'Choices',of:'SegmentedControl.Icon',root:true,props:{label:str('Standard.Layout.ShownRegion'),value:bind('value'),onChange:event('choose'),options:[
  {id:'First',label:str('Standard.Layout.OnlyRegion',{name:bind('first')}),icon:'split-first'},
  {id:'Both',label:str('Standard.Layout.SideBySide'),icon:'split'},
  {id:'Second',label:str('Standard.Layout.OnlyRegion',{name:bind('second')}),icon:'split-second'}
 ]}}
} satisfies Definition
