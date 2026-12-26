import {bind,type Definition} from '../../Contracts/attributes.ts'
// Vertical と Horizontal は外観の値を共有し、並べる向きだけが違う。2番目の Variant は先頭の値を参照する。
const both=['Vertical','Horizontal'] as const
export default {
 kind:'Components',owner:'FormGroup',
 contract:"項目群の見出し（fieldset・legend）、項目の間隔、Vertical／Horizontal（横は狭い幅で折り返す）。列数・画面幅に応じた配分は Form Layout、条件分岐は利用側",
 variants:{"Vertical":".form-group[data-variant=Vertical]","Horizontal":".form-group[data-variant=Horizontal]"},
 attributes:[
  bind(".form-group","Border","Color","borderColor","Base.Structural.Outline.Color",both),
  bind(".form-group","Border","Width","borderWidth","Base.Structural.Divider.Width",both),
  bind(".form-group","Border","Style","borderStyle","line.solid",both),
  bind(".form-group","Container","Radius","borderRadius","Base.Structural.Surface.Radius",both),
  bind(".form-group","Container","PaddingInline","paddingInline","space.card-x",both),
  bind(".form-group","Container","PaddingBlock","paddingBlock","space.card-y",both),
  bind(".form-group","Container","Gap","gap","space.tight-gap",both),
  bind(".form-group>.form-group-items","Items","Gap","gap","space.panel-x",both),
  bind(".form-group>small","Description","Color","color","Base.Structural.Muted.Color",both)
 ]
} satisfies Definition
