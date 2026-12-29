import {bind,str,type UIDefinition} from '@crdd/design'
// 画面を持つ UI。画面を持たない共通の設計では、name より下を書かず、受け継ぐ UI なら Samples/ も置かない。
// ほかの UI を受け継ぐときは id・namespace・inherits を書き、styles は変える属性だけを書く。
// 受け継がないときは inherits を消し、defaultBrand・conditions・styles を書く。Tokens・Brands・Assets と見本台の配色も要る（設計書「定義側の契約」の「共通のUI（継承元）」）。
export default {
 id:'UI-XXXXXX',
 // 出力のフォルダー名と、部品を読み込む名前（@ui/<名前空間>/<部品>）になる。
 namespace:'Product',
 inherits:'UI-000024',
 // 利用者が読む文は Strings/strings.json に、意味ごとに一つ書き、部品と画面から str('<名前空間>.<キー>') で指す。訳は Brands/<ブランド>/Strings/<ロケール>.json に置く（なくても仮文言で表示する）。
 // 製品の既定のロケールが継承元と違うときだけ、defaultLocale を書く。
 // 描画の名前。大文字で始まる英数字。
 name:'ProductApp',
 // 外観をこの UI が決めるときに書く。省くと、置いた側の外観をそのまま使う。
 surface:{brand:bind('brand'),theme:bind('theme'),narrow:bind('narrow')},
 types:{SourceRecord:{id:'text',name:'text',updated:'text?'},Status:['ready','unavailable']},
 properties:{
  brand:'text',
  theme:'text',
  narrow:{type:'boolean',condition:'Narrow'},
  records:'SourceRecord[]',
  status:'Status'
 },
 // 画面（SCR）は、部品と同じ配置の書き方で ID を指して置く。値と通知は、起動する側から UI、UI から画面へ渡す。画面は UI を参照しない。
 // 画面が任意で対応する約束（未保存の確認など）は interfaces に一度だけ書き、配置の supports で名前を指す。
 composition:{part:'Application',of:'Application.Base',props:{narrow:bind('narrow'),label:str('Product.App.Name')},slots:{
  titleBar:[{part:'Name',of:'Text.HeadingSmall',children:[{value:str('Product.App.Name')}]}],
  children:[{part:'Records',of:'SCR-XXXXXX',props:{records:bind('records'),status:bind('status')}}]
 }}
} satisfies UIDefinition
