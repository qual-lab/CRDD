import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'FormField',
 contract:"Label、必須、補足、エラーと入力との関連付け（id・aria-describedby）。補足とエラーは行を分ける。未検証の空欄に初期エラーを出さない。無効はエラーより優先。単体入力に外枠を強制しない",
 attributes:[
  bind(".form-field","Container","Gap","gap","space.tight-gap"),
  bind(".form-field>label","Label","Color","color","Base.Structural.Muted.Color"),
  bind(".form-field>small:not([role=alert])","Description","Color","color","Base.Structural.Muted.Color"),
  bind(".form-field>[role=alert]","Message","Color","color","Base.Functional.Invalid.Color")
 ]
} satisfies Definition
