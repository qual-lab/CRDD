// D案の表示専用。内部参照・URL・保存形式を採番規則に置き換えない。
const business=(()=>{
 const {clock,day,remaining,due,release}=comparisonTime;
 const numbered=(type,n)=>type+"-"+String(Number(n)).padStart(6,"0");
 const plans=new Map([["v1.8",1],["v1.9",2],["Pilot",3],["Load",4]]);
 function id(key){
  if(plans.has(key))return numbered("MLS",plans.get(key));
  const match=/^(OBJ|T|L)-(\d+)$/.exec(key);
  if(!match)return key;
  const [,type,n]=match;
  return numbered(type==="OBJ"?"OBJ":"TSK",+n+(type==="L"?100000:0));
 }
 const attempt=(key,n)=>id(key)+" / "+numbered("ATM",n);
 function history(row,running){
  if(row.kind!=="Task"||row.state==="未試行")return [];
  const record=taskRecords[row.id];
  if(record&&!(row.id==="T-184"&&running))return record.results.map((_,i)=>i+1);
  // 初回の単発実行は受付だけでは試行が成立しない。
  return row.state==="受付済み"?[]:[1];
 }
 function reference(key){
  const [parent,no]=key.split(" · #");
  return no?attempt(parent,no):id(parent);
 }
 function matches(q,key,...terms){
  const term=q.trim().toUpperCase(),name=id(key);
  if(/^\d{1,6}$/.test(term))return Number(name.match(/-(\d{6})/)?.[1])===Number(term);
  return [name,...terms].some(value=>String(value??"").toUpperCase().includes(term));
 }
 // 参照キーと固定語だけを渡す。利用者入力・パス・原文は整形しない。
 function display(key,copy=false){
  const value=id(key);
  if(!/^(MLS|OBJ|TSK|MTG|TOPIC|CHG)-\d{6}( \/ (ATM-\d{6}|宿題 #\d+|議題 \d+))?$/.test(value))throw Error("識別子を確認してください："+value);
  const parts=value.split(" / ").map(x=>'<bdi class="biz-id">'+x+'</bdi>').join(" / ");
  if(!copy)return parts;
  const full=s.repo&&s.repo!=="Atlas"?s.repo+" / "+value:value;
  const safe=full.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
  return parts+'<button type="button" class="biz-copy" data-identifier="'+safe+'" title="IDをコピー" aria-label="'+safe+' をコピー">'+icon("copyID",14)+'</button>';
 }
 let timer;
 document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-identifier]");
  if(!b)return;
  e.stopPropagation();
  const value=b.dataset.identifier;
  try{
   await navigator.clipboard.writeText(value);
   const output=document.querySelector("#copy-result");
   output.textContent="コピーしました："+value;
   clearTimeout(timer);timer=setTimeout(()=>output.textContent="",2400);
  }catch{
   const dialog=document.createElement("dialog"),field=document.createElement("input"),close=document.createElement("button");
   field.value=value;field.readOnly=true;field.setAttribute("aria-label","コピーするID");
   close.textContent="閉じる";close.onclick=()=>dialog.close();
   dialog.append("選択したIDを手動でコピーしてください。",field,close);
   dialog.onclose=()=>{dialog.remove();b.focus({preventScroll:true})};
   document.body.append(dialog);dialog.showModal();field.select();
  }
 },true);
 return {history,reference,clock,day,remaining,due,release,id,attempt,display,matches};
})();
