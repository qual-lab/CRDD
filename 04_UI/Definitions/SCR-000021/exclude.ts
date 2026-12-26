// 画面見本の判定範囲。実ファイルには接続せず、扱えない規則は「判定不能」にする。
export function validate(raw:string){
  if(!raw.trim()||raw.length>4096||/^#|[\x00-\x1f\x7f]/.test(raw))return "コメント・空行・制御文字を除いた4096文字以内の規則を入力してください。";
  if(raw.startsWith("!")){
   const path=raw.slice(1),first=/^\/?([A-Za-z0-9._-]+)(?:\/|$)/.exec(path)?.[1];
   if(!first||!path.startsWith("/")&&!path.replace(/\/$/,"").includes("/")||/^\.(?:\.?|crdd|crdd-tmp|git)$/i.test(first)||first.endsWith("."))return "内部の保護対象を再包含しないことが確認できません。";
  }
 }
 // 単純な固定パス・名前・単一セグメントの * だけを模擬。未対応の規則は否定判定にしない。
 function parse(raw:string){
  const value=raw.replace(/^!/,""),folder=value.endsWith("/"),path=value.replace(/\/$/,"");
  const any=path.startsWith("**/")||!path.includes("/");
  const pattern=path.replace(/^(?:\*\*)?\//,"");
  if(!pattern||(pattern.match(/\*/g)||[]).length>1||/[^\p{L}\p{N}._*/-]/u.test(pattern)||pattern.includes("**")||any&&pattern.includes("/"))return null;
  const match=new RegExp("^"+pattern.replaceAll(".","\\.").replaceAll("*","[^/]*")+"$");
  return {folder,any,pattern,match};
 }

export function judge(path:string,rules:{raw:string;source:string;line:number}[]){
 const parts=path.split('/')
 if(path.length>4096||/^(?:[:/]|[A-Za-z]:)|[\\\x00-\x1f\x7f]/.test(path)||parts.some(x=>!x||x==='.'||x==='..'))return '判定不能 · 相対ファイルパスを指定してください。'
 const compiled=rules.map(r=>({...r,test:parse(r.raw)}))
 if(compiled.some(r=>!r.test))return '判定不能 · 実際の照合結果が必要です。'
 for(let i=0;i<parts.length;i++){
  const name=parts.slice(0,i+1).join('/'),parent=i<parts.length-1
  const rule=compiled.filter(({test:t})=>t&&(parent||!t.folder)&&t.match.test(t.any?parts[i]!:name)).at(-1)
  if(rule&&!rule.raw.startsWith('!')||!parent)return !rule?'除外されません · 一致なし':(rule.raw.startsWith('!')?'再包含':'除外対象')+(parent?' · 親 '+name+'/':'')+' · '+rule.raw+' · '+rule.source+' '+rule.line+' 行目'
 }
}
