import {bind,type Definition} from '../../Contracts/attributes.ts'
const v='.split-handle[data-orientation=Vertical]',h='.split-handle[data-orientation=Horizontal]'
// 押している間（ドラッグ中）は Pressed。焦点の輪は境界そのものに描く。
export default {
 kind:'Components',owner:'Splitter',
 contract:"Horizontal（上下に分ける）・Vertical（左右に分ける）。Default・Hover・Pressed と焦点。ポインター・矢印・Home／End で値を変え、変化を通知する。ドラッグ中の Esc は元の値へ戻す。比率・上下限・開閉・狭い幅での切替・復元は利用側が持ち、親の DOM の兄弟の数から配置を推測しない。操作できないときは描かない",
 attributes:[
  bind(v,"Container","Width","--split-band","size.split-hit","Vertical"),
  bind(h,"Container","Height","--split-band","size.split-band","Horizontal"),
  bind(v,"HitArea","Width","--split-hit","size.split-hit","Vertical"),
  bind(h,"HitArea","Height","--split-hit","size.split-hit","Horizontal"),
  bind(v,"Grip","Width","--split-grip-thickness","size.grip","Vertical"),
  bind(v,"Grip","Height","--split-grip-length","size.handle","Vertical"),
  bind(h,"Grip","Width","--split-grip-length","size.handle","Horizontal"),
  bind(h,"Grip","Height","--split-grip-thickness","size.grip","Horizontal"),
  bind(v+"::after","Grip","Radius","borderRadius","size.grip-radius","Vertical"),
  bind(h+"::after","Grip","Radius","borderRadius","size.grip-radius","Horizontal"),
  bind(v+"&::after","Grip","Color","backgroundColor",{"Default":"Base.Structural.Outline.Color","Hover":"Base.Accent.Default.Color","Pressed":"Base.Accent.Default.Color"},"Vertical"),
  bind(h+"&::after","Grip","Color","backgroundColor",{"Default":"Base.Structural.Outline.Color","Hover":"Base.Accent.Default.Color","Pressed":"Base.Accent.Default.Color"},"Horizontal"),
  bind(v,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color","Vertical"),
  bind(h,"FocusRing","Color","outlineColor","Base.Interactive.Focus.Color","Horizontal")
 ]
} satisfies Definition
