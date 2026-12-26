import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'DependencyNode',
 contract:"Dependency の一つの項目。Container の Card（選べる）を操作面として、名称（2行まで）と利用側が渡す補足（Identifier・状態など）を載せる。選択・Hover・Pressed・Disabled・焦点の描画は Card が持つ。固有の差は未選択の後続の枠（選択マークの色 65%・1px）と内側の間隔。配置・配線は Dependency が持つ",
 attributes:[
  bind(".dependency-node","Container","PaddingInline","--dependency-node-x","space.dependency-node-x"),
  bind(".dependency-node","Container","PaddingBlock","--dependency-node-y","space.dependency-node-y"),
  bind(".dependency-node","Container","Gap","--dependency-node-gap","space.dependency-node-gap"),
  bind(".dependency-node [aria-pressed=false] .dependency-node-meta","Meta","Color","color","Base.Structural.Muted.Color"),
  // 未選択の後続の枠。Card の強調の枠（emphasis）へ渡す。選択中は Card の選択の表示を優先する。
  bind(".dependency-node","Highlight","Color","--dependency-node-active","color.follow-line"),
  bind(".dependency-node-meta","Meta","Gap","gap","Base.Spacing.L3.Size")
 ]
} satisfies Definition
