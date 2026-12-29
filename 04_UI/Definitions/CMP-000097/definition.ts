import {any,bind,equals,event,not,str,type Definition} from '@crdd/design'
import type {MultiSelectionControlScope as Scope} from '@ui/Standard/MultiSelectionControl'
// 複数選択の切替と、すべて選択・選択解除のメニュー。何が選ばれているかは利用側が持ち、件数だけを受け取る。
export default {
 kind:'Components',owner:'MultiSelectionControl',
 properties:{
  pressed:{type:'boolean',note:'複数選択にしているか'},
  count:{type:'number',note:'いま選べる対象の件数'},
  selectedCount:{type:'number',note:'そのうち選択中の件数'},
  disabled:'boolean?',
  // 対象が0件でも、複数選択の解除は残す。
  locked:{type:'boolean',get:({count,pressed}:Scope)=>count===0&&!pressed},
  empty:{type:'boolean',get:({count}:Scope)=>count===0},
  full:{type:'boolean',get:({count,selectedCount}:Scope)=>selectedCount===count}
 },
 events:{
  onPressedChange:{args:['boolean']},
  apply:{args:['boolean'],note:'まとめて選ぶ。true はすべて選択、false は選択解除'}
 },
 styles:{
  Primary:{}
 },
 composition:{part:'Control',of:'SplitButton.Primary',props:{
  label:str('Standard.Selection.Multiple'),menuLabel:str('Standard.Selection.Menu'),pressed:bind('pressed'),onPressedChange:event('onPressedChange'),
  disabled:bind('disabled'),toggleDisabled:bind('locked'),menuDisabled:bind('empty'),
  items:[
   {label:str('Standard.Action.SelectAll'),disabled:any(not('pressed'),'full'),run:event('apply',true)},
   {label:str('Standard.Action.ClearSelection'),disabled:any(not('pressed'),equals('selectedCount',0)),run:event('apply',false)}
  ]
 }}
} satisfies Definition
