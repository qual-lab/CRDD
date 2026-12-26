import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Dependency',
 contract:"依存の向きを持つ項目の配置・経路・分岐と合流・配線（Edge）・表示範囲・パン・拡大縮小。項目の表示と操作は Dependency Node。選択の経路を他の配線と区別し、関連の参照は配線しない。範囲外の依存は向き・相手・件数・移動先を示す。配置の向き（自動・縦方向・横方向。自動は幅 1020px 未満で縦）・倍率・全体表示・選択した項目への移動を持ち、絞り込みの解除・親の展開・選択の指定は利用側（reveal）。別の項目を選んでも位置・パン・倍率を保ち、経路の表示から戻ると前の状態へ戻す。まとまりの見出しは利用側",
 attributes:[
  // 操作の並び。一覧の行（Tree Item）と同じ横の余白で内側に置き、図の枠に接しない（D trial.27 の依存関係の操作の並び）。
  bind(".dependency-tools","Tools","Gap","gap","space.control-gap"),
  bind(".dependency-tools","Tools","PaddingInline","paddingInline","space.cell-x"),
  bind(".dependency-tools","Tools","PaddingBlock","paddingBlock","space.cell-y"),
  bind(".dependency-canvas","Canvas","Color","backgroundColor","Base.Structural.Raised.Color"),
  bind(".dependency-canvas","Dot","Color","--dependency-dot","Base.Structural.Divider.Color"),
  bind(".dependency","Node","Width","--dependency-node-width","size.dependency-node-width"),
  bind(".dependency","Node","Height","--dependency-node-height","size.dependency-node-height"),
  // Edge は Dependency の部位（旧 Graph Edge）。選択の経路は Highlighted。
  bind(".dependency-edge","Edge","Color","stroke",{"Default":"Base.Structural.Muted.Color","Highlighted":"Base.Accent.Default.Color"}),
  bind(".dependency-edge","Edge","Width","strokeWidth",{"Default":"size.dependency-edge","Highlighted":"size.dependency-edge-highlight"}),
  bind(".dependency-arrow& polygon","Arrow","Color","fill",{"Default":"Base.Structural.Muted.Color","Highlighted":"Base.Accent.Default.Color"}),
  bind(".dependency","Container","Gap","gap","Base.Spacing.L4.Size"),
  bind(".dependency-external","External","Gap","gap","Base.Spacing.L4.Size"),
  // 背景の点の大きさと間隔（図の目盛り）。色は Dot の Color。
  bind(".dependency","Dot","Width","--dependency-dot-size","size.dependency-dot"),
  bind(".dependency","Grid","Width","--dependency-grid","size.dependency-grid")
 ]
} satisfies Definition
