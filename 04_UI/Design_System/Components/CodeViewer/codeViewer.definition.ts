import {bind,type Definition} from '../../Contracts/attributes.ts'
// 行の構造（行番号・折返し・構文の区分）は Diff Viewer と共有する内部描画（code_lines.css）。ここは Code Viewer の文字・余白・色だけを持つ。
// 行の高さは置く文脈が決める（Code Viewer は持たず、置かれた場所の行高を受け継ぐ）。
const O=".code-view"
export default {
 kind:'Components',owner:'CodeViewer',
 contract:"原文・コードの読取り。折返し・行番号（既定で表示）・構文色・高さは入力で決め、切替のボタンは持たない。取得不能・空を区別する。単なる Text とは役割を区別",
 attributes:[
  bind(O,"Text","FontFamily","fontFamily","Base.Typography.Mono.FontFamily"),
  bind(O,"Text","FontSize","fontSize","text.code-size"),
  bind(O,"Text","Color","color","Base.Structural.Foreground.Color"),
  bind(O,"Background","Color","backgroundColor","Base.Structural.Surface.Color"),
  bind(O+" .code-grid","Lines","PaddingBlock","paddingBlock","space.cell-y"),
  bind(O+" .code-text","Line","PaddingInline","paddingInline","space.code-x"),
  bind(O+" .code-number","LineNumber","Color","color","Base.Structural.Muted.Color"),
  bind(O+" .code-number","LineNumber","PaddingInline","paddingInline","space.cell-x"),
  bind(O+" [data-syntax=comment]","Comment","Color","color","Base.Structural.Muted.Color")
 ]
} satisfies Definition
