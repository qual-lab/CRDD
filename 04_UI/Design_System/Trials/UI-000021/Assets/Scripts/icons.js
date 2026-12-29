const symbols={
  lock:"M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
  expandAll:"M5 9l7-7 7 7M5 15l7 7 7-7",
  collapseAll:"M5 3l7 7 7-7M5 21l7-7 7 7",
  previousColumn:"M15 5l-7 7 7 7",
  nextColumn:"M9 5l7 7-7 7",
  "copyID":"M9 9h12v12H9zM15 6V3H3v12h3",
  "detach":"M14 3h7v7M21 3L10 14M11 5H4v15h15v-7",
  "openDetail":"M3 4h18v16H3zM14 4v16M10 9l-3 3 3 3",
  "hideDetail":"M3 4h18v16H3zM14 4v16M7 9l3 3-3 3",
  "maximize":"M3 10V4h6m6 0h6v6m0 4v6h-6m-6 0H3v-6",
  "split":"M3 4h18v16H3zM12 4v16",
  "up":"M6 15l6-6 6 6",
  "users": "M4 20v-2a6 6 0 0 1 12 0v2M10 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8M16 4a4 4 0 0 1 0 7M17 13a6 6 0 0 1 4 6v1",
  "summary": "M3 3h7v8H3z M14 3h7v5h-7z M3 15h7v6H3z M14 12h7v9h-7z",
  "road": "M3 4h18M4 8h8v3H4z M10 14h10v3H10z M7 20h6",
  "work": "M5 4h15v16H4V4z M8 2v4m8-4v4M8 13l3 3 5-6",
  "topics": "M3 4h18v13H10l-6 4v-4H3z M7 9h10m-10 4h6",
  "meet": "M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2c0-7 16-7 16 0v2M18 5q5 4 0 7m2 3q3 2 2 5",
  "changes": "M4 6h16l-4-4m4 16H4l4 4M20 6l-4 4M4 18l4-4",
  "files": "M2 5h8l2 3h10v12H2zM3 11h18",
  "git": "M6 3v12m0-2C6 9 18 15 18 7M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  "repo": "M5 19V5q0-2 3-2h11v18H7a2 2 0 0 1 0-4h12M9 7h6",
  "workspace": "M2 6h8l2 2h10v12H2zM7 12l3 2-3 2m6 0h4",
  "settings": "M3 6h4m4 0h10M3 12h11m4 0h3M3 18h6m4 0h8 M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M13 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  "down": "M6 9l6 6 6-6",
  "right": "M9 5l7 7-7 7",
  "go": "M3 12h17m-7-7 7 7-7 7",
  "back": "M21 12H4m7 7-7-7 7-7",
  "close": "M5 5l14 14M19 5L5 19",
  "spark": "M10 4Q10 13 2 13Q10 13 10 22Q10 13 18 13Q10 13 10 4M19 2v6m-3-3h6",
  "monitor": "M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M12 16v4m-4 0h8M7 12V9m5 3V7m5 5v-2",
  "signal": "M2 12h5l3-8 4 16 3-8h5",
  "refresh": "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  "time": "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
  "check": "M4 12l5 5L20 6",
  "flag": "M5 22V3c5-4 9 4 15 0v11c-6 4-10-4-15 0",
  "menu": "M3 6h18M3 12h18M3 18h18",
  "palette": "M12 21a9 9 0 1 1 9-9q0 4-5 3t-2 4q1 2-2 2M6 11h1m2-4h1m4 0h1m2 4h1",
  "pin": "M12 2l9 9-5 1-4 5-5-5 5-4zM3 21l6-6"
};
// 全幅時はボタンを作らず、復帰は詳細ヘッダーだけに置く。
function paneControl(mode,button,name){
 return mode==="right"?'<span class="pane-space" aria-hidden="true"></span>':button(paneToggle(mode,name));
}
function paneToggle(mode,name="詳細"){
 return mode==="left"?paneIcon("openDetail",name+"を開く"):paneIcon("hideDetail",name+"を閉じる");
}
function paneSize(mode,name="詳細"){
 return mode==="right"?paneIcon("split","分割に戻す"):paneIcon("maximize",name+"を全幅で表示");
}
function paneIcon(name,label){
 return '<span class="pane-icon" title="'+label+'">'+icon(name,18)+'<span class="pane-name">'+label+'</span></span>';
}
function icon(id,n=17){
  return '<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[id]+'"/></svg>';
}
