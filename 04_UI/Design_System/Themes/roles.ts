export const commonRoles={
 canvas:'作業領域の地色',panel:'パネル',raised:'前面の領域',hover:'ポインターを重ねた面',selected:'選択中の面',line:'内部境界',edge:'操作枠',strong:'強調文字',ink:'本文',muted:'補足',focus:'焦点と強調',good:'成功',warn:'注意',bad:'異常',chrome:'サイドバー',topbar:'トップバー','chrome-seam':'操作帯と作業面の接合','chrome-text':'操作帯の文字',primary:'主操作',added:'追加',removed:'削除',surface:'内容の面','surface-line':'面の境界','nav-active':'現在地','nav-over':'移動先の予告','chrome-good':'操作帯の正常','chrome-warn':'操作帯の注意','chrome-edge':'操作帯の境界',thumb:'スクロール位置','thumb-over':'スクロール位置のホバー','thumb-press':'スクロール位置の押下','follow-line':'選択の後続の枠',
 'accent-base':'強調面の原色',fill:'強調面','fill-solid':'強調面（不透明。置いた面の色に依存しない）','accent-line':'強調境界','warning-fill':'警告面',ahead:'進捗の先行',track:'進捗の下地',
 card:'カードの面','card-line':'カードの枠','card-over':'カードのホバー','card-over-line':'カードのホバー枠',
 'floating':'浮いた面','danger-hover':'破棄のホバー','bulk-hover':'一括操作のホバー',
 'action-hover':'操作・行のホバー','marked-hover':'選択中のホバー','path-text':'パス','rename':'情報の区別（改名記号とは別）','patch-add':'追加行','patch-remove':'削除行',
 'mark-good':'追加記号','mark-warn':'変更・競合記号','mark-bad':'削除記号','mark-ink':'通常の強調記号','mark-muted':'未追跡記号','mark-rename-mark':'改名記号',
 'accent-tint':'強調色の薄い面','success-tint':'成功の薄い面','warning-tint':'注意の薄い面','error-tint':'異常の薄い面','muted-tint':'補足の薄い面'
}
// コードの構文色はテーマのキー色と描画面から生成する（Contracts/series.ts の syntaxColors）。テーマ固有の役割としては持たない。
export const extraRoles={'warning-base':'警告面の原色'}
export const roleNames={...commonRoles,...extraRoles}
export type Role=keyof typeof roleNames
export const applies=(key:string,id:string)=>Object.hasOwn(commonRoles,key)||
 (key==='warning-base'&&['default','cosmos','holographic'].includes(id))
