import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'StateView',
 contract:"Empty／NoResults／Unselected／Loading／Failure／Denied／Offline の理由を、その領域の中で伝える。Message は必須、Description・Icon・Action は任意。状態の名前を見出しにして文言と重複させない。状態ごとに色・図柄を足さない。背景・枠を持たず中央に寄せる。どの状態で出すか・文言・操作の有無は利用側が決める。焦点は中の操作が持つ",
 attributes:[
  bind(".state-view", "Text", "Color", "color", "Base.Structural.Muted.Color"),
  bind(".state-view", "Container", "PaddingInline", "paddingInline", "space.state-x"),
  bind(".state-view", "Container", "PaddingBlock", "paddingBlock", "space.state-y"),
  bind(".state-view", "Container", "Gap", "rowGap", "space.control-gap")
 ]
} satisfies Definition
