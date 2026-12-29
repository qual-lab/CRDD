import {all,attr,bind,choose,type Definition,not,present} from '@crdd/design'
import type {IconScope as Scope} from '@ui/Standard/Icon'
/** 図柄の一辺。大きさの段階ごとに決める。 */
const edge={XXSmall:'Value.12px',XSmall:'Value.16px',Small:'Value.20px',Medium:'Value.24px',Large:'Value.32px',XLarge:'Value.40px',XXLarge:'Value.48px'} as const
// 幅と高さは Variant ごとに一つの寸法から作る。寸法は Icon が持ち、Base へ上げない。
export default {
 kind:'Components',owner:'Icon',
 types:{Drawing:{path:'text',viewBox:'text',fill:'text?'}},
 properties:{
  icon:{type:'IconKey?',note:'登録した図柄のキー。ブランドの差し替えを含む',excludes:['source','src']},
  source:{type:'Drawing?',note:'登録していない図柄の線の経路。fill を書くと、線ではなく面で描く',excludes:['icon','src']},
  src:{type:'text?',note:'画像の所在',excludes:['icon','source']},
  label:{type:'text?',note:'読み上げの名前。省くと、装飾として読み上げから外す'},
  view:{type:'number[]',get:({source}:Scope)=>(source?.viewBox??'0 0 24 24').split(/[\s,]+/).map(Number),note:'経路の座標の範囲'}
 },
 styles:Object.fromEntries(Object.entries(edge).map(([name,size])=>[name,{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[attr("Container","Width",size),attr("Container","Height",size),attr("Plane","Shadow","Value.None")]}])),
 // 影は、図柄の形に沿わせる。
 // 図柄は登録キー・経路・画像のどれか一つ。どれも同じ寸法で、状態を持たない。
 composition:{group:[
  {part:'Symbol',of:'@Image',root:true,when:present('icon'),props:{symbol:bind('icon'),alt:bind('label')}},
  {part:'Drawn',of:'@Shape',root:true,when:present('source'),props:{role:'Path',view:bind('view'),path:bind('source.path'),label:bind('label')},
   appearance:choose(present('source.fill'),{Fill:'Current'},{Border:{Fill:'Current',Width:{value:1.7,unit:'px'}}})},
  {part:'Picture',of:'@Image',root:true,when:all(present('src'),not(present('icon')),not(present('source'))),props:{source:bind('src'),alt:bind('label')},appearance:{Fit:'Contain'}}
 ]}
} satisfies Definition
