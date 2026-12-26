import {bind,type Definition} from '../../Contracts/attributes.ts'
// 文字の大きさ・太さは Text の書式（見出しは Heading、本文は Body Large、行内のコードは Mono Medium）。ここは文書の余白・行の高さ・区切りと強調の色だけを持つ。
const O=".markdown-view"
export default {
 kind:'Components',owner:'MarkdownViewer',
 contract:"Markdown の解析と描画を分け、HTML は原文のまま示す。目次データ・位置の移動・検索の強調を提供し、目次の表示・検索欄・原文の切替は外部。表は Table、画像は Image、コードは Code Viewer。相対パス・アンカー・リンク切れ・権限不足・範囲外を区別する",
 attributes:[
  bind(O,"Text","Color","color","Base.Structural.Foreground.Color"),
  bind(O,"Container","PaddingInline","paddingInline","space.panel-x"),
  bind(O,"Container","PaddingBlock","paddingBlock","space.panel-y"),
  bind(O+" .markdown-body","Body","LineHeight","lineHeight","text.prose-line"),
  bind(O+" .markdown-body","Body","RowGap","rowGap","space.section-y"),
  bind(O+" .markdown-heading","Heading","Color","color","Base.Structural.Strong.Color"),
  bind(O+" .markdown-quote","Quote","Color","borderInlineStartColor","Base.Accent.Default.Color"),
  bind(O+" .markdown-quote","QuoteBackground","Color","backgroundColor","Base.Interactive.ItemHover.Color"),
  bind(O+" .markdown-quote","Quote","PaddingInline","paddingInline","space.code-x"),
  bind(O+" .markdown-quote","Quote","PaddingBlock","paddingBlock","Base.Spacing.L3.Size"),
  bind(O+" .markdown-code","InlineCode","Color","backgroundColor","Base.Interactive.Selected.Color"),
  bind(O+" .markdown-code","InlineCode","PaddingInline","paddingInline","Base.Spacing.L1.Size"),
  bind(O+" .markdown-block-code .code-view","CodeBlock","Color","backgroundColor","Base.Interactive.ItemHover.Color"),
  bind(O+" mark.markdown-hit","Match","Color","backgroundColor","Base.Interactive.Selected.Color"),
  bind(O+" mark.markdown-hit","MatchOutline","Color","outlineColor","Base.Accent.Default.Color"),
  bind(O+" .markdown-notice","Notice","Color","color","Base.Functional.Warning.Color"),
  bind(O+" .markdown-notice","NoticeBackground","Color","backgroundColor","Base.Structural.Raised.Color"),
  bind(O+" .markdown-notice","Notice","PaddingBlock","paddingBlock","space.cell-y"),
  bind(O+" .markdown-flow","Flow","Gap","gap","space.control-gap"),
  bind(O+" .markdown-flow-node","FlowNode","Color","borderColor","Base.Structural.Outline.Color"),
  bind(O+" .markdown-flow-node","FlowNode","PaddingInline","paddingInline","space.cell-x"),
  bind(O+" .markdown-flow-node","FlowNode","PaddingBlock","paddingBlock","space.cell-y"),
  bind(".markdown-view","FocusRing","Offset","outlineOffset","Base.Interactive.FocusInset.Offset"),
  bind(".markdown-heading","HeadingRing","Offset","outlineOffset","Base.Interactive.Focus.Offset"),
  bind(".markdown-heading","Heading","MarginBlock","scrollMarginBlock","Base.Spacing.L4.Size"),
  bind(".markdown-quote","Quote","Width","borderInlineStartWidth","size.rail-marker"),
  bind(".markdown-flow-node","FlowNode","Width","borderWidth","Base.Structural.Divider.Width"),
  bind("mark.markdown-hit[data-current]","CurrentHit","Width","outlineWidth","Base.Interactive.Focus.Width")
 ]
} satisfies Definition
