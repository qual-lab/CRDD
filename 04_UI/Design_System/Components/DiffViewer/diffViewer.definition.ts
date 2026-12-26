import {bind,pass,type Definition} from '../../Contracts/attributes.ts'
// Primary（統合）と Split（左右）は同じ文字・余白・色を使い、Split だけが片側の空き（Placeholder）を持つ。共通の値は Primary を正とし、Split は別名で参照する。
const V=['Primary','Split'] as const
export default {
 kind:'Components',owner:'DiffViewer',
 contract:"複数ファイルの変更前後。統合（Primary）と左右（Split）、折返し・行番号・構文色は入力で決め、ファイルごとの開閉は内部、全開閉・前後の移動は外部の操作帯から使う。未選択・差分なし・取得不能を区別する",
 variants:{"Primary":".diff-view[data-variant=Primary]","Split":".diff-view[data-variant=Split]"},
 attributes:[
  // ファイルの見出し（Accordion Item）は面と同じ地色で、名前を強調色にする（選定案）。Accordion Item の公開入力 appearance へ自身の Token を渡す。
  pass("AccordionItem.appearance","FileHeaderBackground","Color","color.surface",V),
  pass("AccordionItem.appearance","FileHeader","Gap","Base.Spacing.L4.Size",V),
  pass("AccordionItem.appearance","FileHeader","PaddingInline","space.panel-x",V),
  pass("AccordionItem.appearance","FileHeader","PaddingBlock","space.cell-y",V),
  // 旧 Disclosure の見出しと同じ文字の大きさ（ナビゲーション）。名前と補足の行を揃え、見出しの高さを選定案に合わせる。
  pass("AccordionItem.appearance","FileHeader","FontSize","text.nav",V),
  bind(".diff-view .patch-name","FileName","Color","color","Base.Accent.Default.Color",V),
  bind(".diff-view .patch-reveal","Reveal","Color","color","Base.Accent.Default.Color",V),
  bind(".diff-view .increase","Increase","Color","color","Base.Functional.Success.Color",V),
  bind(".diff-view .decrease","Decrease","Color","color","Base.Functional.Error.Color",V),
  bind(".diff-view .code-grid","Code","FontFamily","fontFamily","Base.Typography.Mono.FontFamily",V),
  bind(".diff-view .code-grid","Code","FontSize","fontSize","text.code-size",V),
  bind(".diff-view .code-grid","Code","LineHeight","lineHeight","text.reading",V),
  bind(".diff-view .code-text","Line","PaddingInline","paddingInline","space.code-x",V),
  // 追加・削除の行は背景を描画面へ混ぜた色（追加は Success 14%、削除は Error 12%）にし、＋／−の記号と併用する。
  bind(".diff-view .code-row>*","Line","Color","backgroundColor",{"Added":"color.patch-add","Removed":"color.patch-remove"},V,"data-change"),
  bind(".diff-view .code-mark","Mark","Color","color",{"Added":"Base.Functional.Success.Color","Removed":"Base.Functional.Error.Color"},V,"data-change"),
  bind(".diff-view .code-mark","Mark","PaddingInline","paddingInlineStart","space.cell-x",V),
  bind(".diff-view .code-number","LineNumber","Color","color","Base.Structural.Muted.Color",V),
  bind(".diff-view .code-number","LineNumber","PaddingInline","paddingInline","space.cell-x",V),
  bind(".diff-view [data-syntax=comment]","Comment","Color","color","Base.Structural.Muted.Color",V),
  // 変更範囲（@@ 旧の開始行 新の開始行 @@）の見出しの行。
  bind(".diff-view .diff-range","Range","Color","backgroundColor","Base.Interactive.Selected.Color",V),
  bind(".diff-view .diff-range","Range","PaddingInline","paddingInline","space.code-x",V),
  bind(".diff-view .diff-range","Range","PaddingBlock","paddingBlock","space.hunk-y",V),
  bind(".diff-view .code-placeholder","Placeholder","Color","backgroundColor","color.hover","Split"),
  bind(".diff-view :is(.patch,.diff-range)","FocusRing","Offset","outlineOffset","Base.Interactive.FocusInset.Offset",V),
  bind(".diff-view .patch-reveal","Reveal","PaddingInline","paddingInline","Base.Spacing.L1.Size",V),
  bind(".diff-view .patch-reveal","Reveal","PaddingBlock","paddingBlock","Base.Spacing.L1.Size",V)
 ]
} satisfies Definition
