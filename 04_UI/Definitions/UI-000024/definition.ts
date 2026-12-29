import {attr,solid,type UIDefinition} from '@crdd/design'
export default {
 id:'UI-000024',
 defaultLocale:'ja-JP',
 namespace:'Standard',
 defaultBrand:'crdd',
 // 狭い幅は表示領域の幅、粗い入力は主な入力で決まる別の条件。どの値を変えるかは、それぞれの Token が持つ。
 conditions:{
  narrow:{basis:'viewport',maxWidth:880},
  coarse:{pointer:'coarse'}
 },
 // 画面全体の下地と、部品が自身の値を持たないときの文字・焦点の枠。
 styles:{tokens:[
  attr('Background','Fill','Base.Structural.Canvas.Fill'),
  attr('Text','Fill',solid('Base.Structural.Foreground.Color')),
  attr('Text','FontFamily','Base.Typography.Sans.FontFamily'),
  attr('Text','FontSize','Base.Typography.Body.FontSize'),
  attr('Text','LineHeight','Base.Typography.Small.LineHeight'),
  attr('FocusRing','Fill',solid('Base.Interactive.Focus.Color')),
  attr('FocusRing','Width','Base.Interactive.Focus.Width')
 ]}
} satisfies UIDefinition
