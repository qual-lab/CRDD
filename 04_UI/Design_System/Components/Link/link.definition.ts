import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Link',
 contract:"遷移だけを担う。内部は同じタブ、外部は別タブ。Hover は背景だけを変え、文字色・下線は変えない。Focus は重ねる。Invalid は検査で拒否した参照先で、Disabled と同じ灰色に警告の図柄を添え、理由は Tooltip で示す。Hover の背景は Invalid に付けない",
 attributes:[
  bind(".ref-link","Text","Color","color",{"Default":"color.focus","Hover":"@Default","Pressed":"@Default","Disabled":"Base.Interactive.Disabled.Color","Invalid":"@Disabled"}),
  bind(".ref-link:not([aria-invalid=true])","Background","Color","backgroundColor",{"Default":"color.clear","Hover":"Base.Interactive.ItemHover.Color","Pressed":"@Hover","Disabled":"@Default"}),
  bind(".ref-link","Container","Gap","gap","space.control-gap"),
  bind(".ref-link","Container","Radius","borderRadius","Base.Interactive.Control.Radius"),
  bind(".ref-link","FocusRing","Color","outlineColor","Base.Interactive.Focus.Color"),
  bind(".ref-link","FocusRing","Width","outlineWidth","Base.Interactive.Focus.Width"),
  // 無効の理由は、無効な Link に焦点を置かずに読めるよう隣に文字で示す。
  bind(".ref-reason","Reason","Color","color","Base.Structural.Muted.Color")
 ]
} satisfies Definition
