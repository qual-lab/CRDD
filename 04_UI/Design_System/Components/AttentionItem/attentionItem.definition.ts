import {bind,type Definition} from '../../Contracts/attributes.ts'
// List Item の Detailed との差（期限の3段階の色）だけを持つ。
export default {
 kind:'Components',owner:'AttentionItem',
 contract:"判断待ち・宿題の行。List Item の Detailed に、上の補足（期限と参照 ID）、表題、下の補足を置き、行の高さは内容で変わる。期限は期限切れ・今日・それ以降の3段階で色を持ち、期限切れは太字。段階の名前は文字で示す",
 attributes:[
  bind(".attention-due","Due","Color","color",{"Overdue":"Base.Functional.Error.Color","Today":"Base.Functional.Warning.Color","Later":"Base.Structural.Muted.Color"},"Primary","data-due")
 ]
} satisfies Definition
