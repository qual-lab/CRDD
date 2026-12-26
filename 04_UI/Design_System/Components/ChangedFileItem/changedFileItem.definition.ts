import {bind,type Definition} from '../../Contracts/attributes.ts'
// List Item の Primary との差だけを持つ。変更の種別の色は種別名を状態として持ち、Hover・選択・焦点でも変えない。
// 詰めた行間は List Item の公開入力（lineSpacing の Tight）で渡し、ここでは子の文字の行間を指定しない。
// 一行の面・文字・焦点・選択の印・高さ・間隔は List Item / Primary を継承し、上下・左右の余白だけを固有の値にする（継承を外す）。
export default {
 kind:'Components',owner:'ChangedFileItem',
 contract:"作業ツリー・履歴の変更ファイルの行。List Item の Primary に、先頭の変更の印（A・M・D・R・?・!・S、不明は —）、表題のファイル名、補足のフォルダー、末尾の補足を置く。印の色は種別ごとに持ち、Hover・選択・焦点でも保つ。種別の名前は読み上げと説明で示す",
 variants:{"Primary":".list-item.changed-file"},
 inherits:[{variant:'Primary',from:'ListItem',fromVariant:'Primary',
  parts:['Container','Background','Text','FocusRing','Indicator','SupportingText'],
  override:{'Container.PaddingBlock':'space.cell-y','Container.PaddingInline':'space.file-x'},
  reason:'変更ファイルの行は一覧の一行（List Item / Primary）の表現を受け継ぎ、作業ツリーの密度に合わせて余白だけを詰める'}],
 attributes:[
  bind(".changed-file-status","Status","Color","color",{"Added":"color.mark-good","Modified":"color.mark-warn","Deleted":"color.mark-bad","Renamed":"color.mark-rename-mark","Untracked":"color.mark-muted","Conflicted":"color.mark-warn","Submodule":"color.mark-ink","Unknown":"color.mark-muted"},"Primary","data-status"),
  // 行数の増減は Diff Viewer の Increase・Decrease と同じ色の元を使い、Hover・選択でも変えない。
  bind(".changed-file-increase","Increase","Color","color","Base.Functional.Success.Color","Primary"),
  bind(".changed-file-decrease","Decrease","Color","color","Base.Functional.Error.Color","Primary")
 ]
} satisfies Definition
