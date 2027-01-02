/**
 * 組み込みの要素に共通の構造の CSS。
 *
 * @responsibility 並び・送り・大きさの方式・見せ方・文字の選択・送りの棒を、要素の種類と data 属性だけで決める。部品の名前と見た目の値は持たない。
 * @trace ARCH-000003
 */
/** 部品の規則が上書きできるよう、要素の種類の規則は詳細度を上げない。 */
const base = [
  ".ui-region{display:flex;flex-direction:column;position:relative;box-sizing:border-box;min-inline-size:0;margin:0;padding:0;border:0 solid;list-style:none;text-align:inherit}",
  // 文の流れの中に置いた領域は、折り返しを外側に合わせる。
  "span.ui-region{overflow-wrap:inherit}",
  "button.ui-region{background:none;color:inherit;font:inherit;align-items:stretch;vertical-align:middle}",
  // 文の流れの中に置いた選択の並びは、ボタンと同じ高さにそろえる。
  "fieldset.ui-region{vertical-align:middle}",
  "legend.ui-region{padding-inline:2px}",
  // 浮かせた領域の位置は、起点と画面の端から決める。
  ".ui-region[popover]{position:fixed;inset:auto;overscroll-behavior:contain}",
  ".ui-region[popover]:not(:popover-open){display:none}",
  ".ui-region[role=tooltip]{pointer-events:none}",
  ".ui-region[data-layer]{background:none;color:inherit}",
  // 重ねた飾りは、下の操作を妨げない。
  ".ui-region[data-over]{pointer-events:none}",
  // 流れの中に置いたときも、起点との間を空ける。
  ".ui-region[data-layer]:not([popover]){inline-size:max-content;margin-block-start:var(--anchor-offset)}",
  "dialog.ui-region{position:fixed;inset:0 4%;margin:auto;inline-size:fit-content;block-size:fit-content}",
  "dialog.ui-region:not([open]){display:none}",
  "dialog.ui-region::backdrop{background:var(--scrim-fill)}",
  "[data-rule]{align-self:stretch;flex:none}",
  "[data-rule]:is([data-width=Fixed],[data-height=Fixed]){align-self:center}",
  // 中身の幅の比で割り付ける表。
  "table.ui-region{display:table;border-collapse:collapse}",
  "tbody.ui-region{display:table-row-group}",
  "tr.ui-region{display:table-row}",
  ":is(td,th).ui-region{display:table-cell;font-weight:inherit;text-align:start}",
  "a.ui-region{color:inherit;text-decoration:none}",
  ":is(h1,h2,h3,h4,h5,h6).ui-region{color:inherit}",
  ":is(h1,h2,h3,h4,h5,h6).ui-region.ui-region{font-size:inherit;font-weight:inherit}",
  ":where(button,a[href],[data-press]).ui-region{cursor:pointer}",
  ":is(:disabled,[aria-disabled=true]).ui-region{cursor:not-allowed}",
  "[data-drag]{touch-action:none}",
  // 引いて動かせる区切りは、動く向きを示す。
  "[data-drag][role=separator][aria-orientation=vertical]{cursor:col-resize}",
  "[data-drag][role=separator][aria-orientation=horizontal]{cursor:row-resize}",
  // 広い面は、つかんで動かす。見せるための文字は選ばせず、写せると宣言した文字と入力欄だけを残す。
  ".ui-canvas[data-live]{cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none}",
  ".ui-canvas{overflow:auto;display:block;flex:1 1 auto;min-block-size:0}",
  ".ui-canvas:focus-within{overscroll-behavior:contain}",
  ".ui-canvas :is(input,textarea,[contenteditable]){-webkit-user-select:text;user-select:text}",
  ".ui-canvas [data-selectable=true]{cursor:text}",
  ".ui-canvas[data-hand],.ui-canvas[data-hand] *{cursor:grab}",
  ".ui-canvas[data-panning],.ui-canvas[data-panning] *{cursor:grabbing}",
  ".ui-canvas-stage{position:relative}",
  ".ui-canvas-map{position:absolute;transform-origin:0 0}",
  ".ui-text{margin:0;box-sizing:border-box;border:0 solid}",
  ":is(h1,h2,h3,h4,h5,h6,strong,small,code).ui-text{font:inherit;color:inherit}",
  "mark.ui-text{background:none;color:inherit}",
  // 印の付いた一覧は、ブラウザーの印と字下げを使い、項目の中は文の流れのまま置く。
  ":is(ul,ol).ui-region{display:block;list-style:revert;padding-inline-start:revert}",
  // 文の中に置いた画像だけの領域は、文字の高さの中央にそろえる。
  ".ui-region:has(>:is(img,[role=img]):only-child){vertical-align:middle}",
  "li.ui-region{display:list-item;list-style:revert}",
  // 空の行の高さは、写す文字に含まれない印で保つ。
  '.ui-text[data-lines^=Source]:empty::before{content:"\\200b"}',
  ".ui-image{display:inline;box-sizing:border-box;flex:none}",
  ".ui-shape{display:block;box-sizing:border-box;overflow:visible;fill:none;stroke:none;stroke-linecap:round;stroke-linejoin:round}",
  // 縦横の比を保たずに広げた図形でも、中の線の太さは変えない。
  "svg[preserveAspectRatio=none] *{vector-effect:non-scaling-stroke}",
  // 属性で決めた端の形を、上の規則より優先する。
  ".ui-shape[stroke-linecap],.ui-shape>[stroke-linecap]{stroke-linecap:butt}",
  ".ui-shape .ui-shape{display:inline}",
  ".ui-input{box-sizing:border-box;margin:0;padding:0;border:0 solid;background:none;color:inherit;font:inherit;min-inline-size:0;min-block-size:0;max-inline-size:100%}",
  "input.ui-input:where(:not([type=checkbox],[type=radio])){padding:1px 2px}",
  "textarea.ui-input{display:block;resize:vertical}",
  ".ui-input:is([type=checkbox],[type=radio]){flex:none}",
  ".ui-input::placeholder{color:var(--hint-fill,inherit);opacity:1}",
  // 検索語を消す操作は、定義が置く。
  ".ui-input::-webkit-search-cancel-button{display:none}",
  "label.ui-region:has(.ui-input:is([type=checkbox],[type=radio])){cursor:pointer}",
  "label.ui-region:has(.ui-input:is([type=checkbox],[type=radio]):disabled){cursor:default}",
  // 入力を包む領域は、焦点の線を中の入力の代わりに描く。
  "[data-ringed]:is(:has(.ui-input:focus-visible),[data-focus=true]){outline-style:solid;outline-offset:-3px}",
  "[data-ringed] .ui-input:focus-visible{outline:none}",
].map((x) => `:where(.system) ${x}`);
/** 並びの向きと送り。 */
const flow = [
  "[data-direction=Horizontal]{flex-direction:row}",
  "[data-direction=Vertical]{flex-direction:column}",
  "[data-items]{flex-wrap:wrap}",
  "[data-items]>*{flex:1 1 var(--item-width);min-inline-size:0}",
  "[data-scroll=Vertical]{overflow:hidden auto}",
  "[data-scroll=Horizontal]{overflow:auto hidden}",
  "[data-scroll=Both]{overflow:auto}",
  "[data-snap=Children]{scroll-snap-type:x proximity}",
  "[data-snap=Children]>*{scroll-snap-align:start}",
  "[data-scrollbar=Always][data-scroll=Vertical]{overflow-y:scroll}",
  "[data-scrollbar=Always][data-scroll=Horizontal]{overflow-x:scroll}",
  "[data-scrollbar=Always][data-scroll=Both]{overflow:scroll}",
  // 切り替えの項目は、横へ送るときと同じ幅でそろえるとき、文字を折り返さない。
  "[role=tablist][data-scroll=Horizontal]>*{flex-shrink:0}",
  "[role=tablist]:is([data-scroll=Horizontal],[data-columns=Two],[data-columns=Three],[data-columns=Four]){white-space:nowrap}",
  // 同じ幅でそろえる並び。間隔は、並びの間隔を描く規則が渡す。子が自身の間隔を持っても変わらないように、幅は並びの側で決める。
  "[data-columns=Two]{--columns:2}",
  "[data-columns=Three]{--columns:3}",
  "[data-columns=Four]{--columns:4}",
  ":is([data-columns=Two],[data-columns=Three],[data-columns=Four]){--column-size:calc((100% - (var(--columns) - 1) * var(--column-gap,0px)) / var(--columns))}",
  ":is([data-columns=Two],[data-columns=Three],[data-columns=Four])>*{flex:0 0 var(--column-size)}",
  // 帯の中で、ほかの領域の後の行を幅いっぱいに使う。
  "[data-placement=Below]{order:1;inline-size:100%}",
  // 行の末尾へ寄せる。前の空きを自身が持つため、折り返した行でも末尾にそろう。
  "[data-placement=End]{margin-inline-start:auto}",
  "[data-scrollbar=Hidden]{scrollbar-width:none}",
  "[data-scrollbar=Hidden]::-webkit-scrollbar{display:none}",
  // 縦積みの子は中身の高さのまま並べる。残りの高さを使う子は HeightMode の Fill で示す。
  "[data-direction=Vertical]>*{flex:0 1 auto}",
].map((x) => `.system .ui-region${x}`);
const sized = ".system.system.system.system.system",
  row = ".ui-region[data-direction=Horizontal]>",
  column = ".ui-region:not([data-direction=Horizontal])>";
/** 大きさの方式。Hug は中身、Fill は並びの残り（並びと交わる向きは枠いっぱい）、Fixed は指定した寸法。部品自身の寸法の規則より優先する。 */
const sizes = [
  "[data-width=Auto]{inline-size:auto}",
  "[data-width=Hug]{inline-size:fit-content;flex-shrink:0}",
  "[data-width=Fill]{inline-size:100%}",
  "[data-width=Fill]:not(.ui-region){min-inline-size:0}",
  "[data-width=Fixed]{flex-shrink:0}",
  "[data-height=Auto]{block-size:auto}",
  "[data-height=Hug]{block-size:fit-content}",
  "[data-height=Fill]{block-size:100%}",
  "[data-height=Fill]{min-block-size:0}",
  `${row}[data-width=Fill]{flex:calc(var(--width-weight)*1000) 1 var(--width-basis,0px);inline-size:auto}`,
  `${row}:is([data-width=Fixed],[data-width=Hug]){flex-grow:0;flex-basis:auto}`,
  `${row}[data-height=Fill]{block-size:auto;align-self:stretch}`,
  `${column}[data-height=Fill]{flex:calc(var(--height-weight)*1000) 1 0%;block-size:auto}`,
  // 区切りの線は、置いた並びに合わせて伸ばす（割合の高さは、親の高さが決まらないと効かない）。
  "[data-rule][data-width=Fill]{inline-size:auto}",
  "[data-rule][data-height=Fill]{block-size:auto}",
  `${column}:is([data-height=Fixed],[data-height=Hug]){flex:0 0 auto}`,
].map((x) => `${sized} ${x}`);
/** 末尾を残して始まりを省く文字（lines の OneEnd）。並びの向きを逆にするため、前後の見えない印（LRM）で、記号と数字の位置を保つ。 */
const ends = [
  '.system.system [data-lines=OneEnd]::before,.system.system [data-lines=OneEnd]::after{content:"\\200e"}',
];
/** 見せ方。どの部品の根でも、自身の並べ方や状態の規則より優先する。 */
const shown = [
  ".system [data-visibility=Hidden]{visibility:hidden!important}",
  ".system [data-visibility=Collapsed]{display:none!important}",
  ".system :where(span,code,a,b,strong,small)[data-sized]:not(.ui-region){display:inline-block}",
  ".system [data-selectable=true]{-webkit-user-select:text;user-select:text}",
  ".system [data-selectable=false]{-webkit-user-select:none;user-select:none}",
  // 強制配色では面の色が消えるため、線と、種別を色で示す飾りは文字の色で塗る。
  "@media(forced-colors:active){.system :is([data-rule],.ui-region[aria-hidden=true][data-kind]){background:CanvasText!important}}",
  // 図柄は、強制配色でも指定の色が残る。環境の色になった面に溶けないように、置いた所の文字の色で描く。
  "@media(forced-colors:active){.system.system.system.system svg{color:inherit}}",
  ".system ::-webkit-scrollbar-corner{background:transparent}",
  // 強制配色では、利用者の環境の色を使う。生成した値の規則より詳細度を上げる。
  "@media(forced-colors:active){.system.system.system.system *::-webkit-scrollbar-thumb:is(:vertical,:horizontal){background:CanvasText}.system.system.system.system *::-webkit-scrollbar-track:is(:vertical,:horizontal){background:Canvas}}",
  // 片側だけの角丸。反対の側の角は丸めない。
  ".system [data-corners=Start]{border-start-end-radius:0!important;border-end-end-radius:0!important}",
  ".system [data-corners=End]{border-start-start-radius:0!important;border-end-start-radius:0!important}",
  ".system .visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}",
];
export const structureCSS = [
  ...base,
  ...flow,
  ...sizes,
  ...ends,
  ...shown,
].join("\n");
