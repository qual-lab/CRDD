import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Identifier',
 contract:"Primary は表示だけ、Copyable はコピーの Icon Button を加える。MonoSmall で表示。1つのIDの途中では折り返さず、複合IDは区切りで折り返す。Copyable のコピーは成功の通知と手動の代替を持ち、親の選択・遷移を妨げない",
 variants:{"Primary":".identifier[data-variant=Primary]","Copyable":".identifier[data-variant=Copyable]"},
 attributes:[
  bind(".identifier", "Text", "Color", "color", "Base.Structural.Muted.Color",["Primary","Copyable"])
 ]
} satisfies Definition
