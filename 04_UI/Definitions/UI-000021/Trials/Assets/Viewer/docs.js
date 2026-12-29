// 配布元は template/04_UI/Assets/Viewer。対象別の選択肢は設計文書から読む。
(() => {
"use strict";
const current = new URLSearchParams(location.search);
function allowed(key, choices) {
  const value = current.get(key);
  return value !== null && Object.hasOwn(choices, value) ? value : key==="theme"?"default":Object.keys(choices)[0];
}
const product = document.querySelector("main.product");
const themes=window.designThemes||{};
function clearTheme(){
  document.querySelector(".vd-warning")?.remove();
  current.delete("theme");
  const url=new URL(location.href);
  if(!url.searchParams.has("theme")&&!url.searchParams.has("brand"))return;
  url.searchParams.delete("brand");
  url.searchParams.delete("theme");
  try{history.replaceState(history.state,"",url)}catch{location.replace(url)}
}
if(current.has("theme")&&!Object.hasOwn(themes,current.get("theme"))){
  const warning=create("div",document.body,{className:"vd-warning",role:"status"},"指定されたテーマは無効です。Default で表示しています。");
  create("button",warning,{onclick:()=>warning.remove(),ariaLabel:"閉じる"},"×");
}
// 試作の宣言は列挙値だけ。表示もイベント処理も枠単位で分離する。
function validTrialState(state){
  const token=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,48}$/.test(s);
  const label=s=>typeof s==="string"&&s.length>0&&s.length<=120;
  const entries=x=>x&&Object.getPrototypeOf(x)===Object.prototype&&
    Object.entries(x).every(([k,v])=>token(k)&&label(v));
  return Array.isArray(state?.fields)&&entries(state.actions)&&
    new Set(state.fields.map(f=>f?.id)).size===state.fields.length&&
    state.fields.every(f=>token(f.id)&&label(f.label)&&entries(f.options)&&
      token(f.value)&&Object.hasOwn(f.options,f.value)&&token(f.base)&&Object.hasOwn(f.options,f.base)&&
      Array.isArray(f.local)&&f.local.every(token));
}
function installTrialSettings({read,apply,run}){
  const initial=read();
  if(!validTrialState(initial))throw Error("試作条件の定義を確認してください");
  const values={};
  for(const f of initial.fields){
    const key="test."+f.id,value=current.get(key);
    if(current.getAll(key).length===1&&Object.hasOwn(f.options,value)&&!f.local.includes(value))values[f.id]=value;
  }
  if(Object.keys(values).length)apply(values,true);
  if(window===parent)return;
  // file: は同じ null origin になる。親を照合し、この文書だけの通信路を受け取る。
  function connect(e){
    if(e.source!==parent||e.origin!==(location.protocol==="file:"?"null":location.origin)||e.data!=="visual-design:connect"||!e.ports[0])return;
    removeEventListener("message",connect);
    const port=e.ports[0];
    let previous="";
    function notify(result){
      const state=read(),key=JSON.stringify(state);
      if(result!==undefined||key!==previous)port.postMessage({state,result});
      previous=key;
    }
    port.onmessage=({data})=>{
      const {fields,actions}=read();
      if(data?.action&&Object.hasOwn(actions,data.action))return notify(run(data.action)||"操作を実行しました。");
      if(data?.values&&Object.entries(data.values).every(([k,v])=>fields.some(f=>f.id===k&&typeof v==="string"&&Object.hasOwn(f.options,v)))){
        return notify(apply(data.values,false)||"条件を適用しました。");
      }
      notify("対象の状態が変わりました。設定を開き直してください。");
    };
    let timer;
    const sync=()=>{clearTimeout(timer);timer=setTimeout(()=>notify(),0)};
    for(const event of ["input","change","click","close","keyup"])document.addEventListener(event,sync,true);
    notify();
  }
  addEventListener("message",connect);
}
if(product){
  window.installTrialSettings=installTrialSettings;
  window.addEventListener("load",()=>{
    if(parent!==window&&!product.hidden)parent.postMessage("visual-design:ready","*");
  },{once:true});
  if(!document.querySelector(".doc")){
    product.dataset.theme=allowed("theme",themes);
    return;
  }
}
const registered=window.designBrands||{};
const available=Object.fromEntries(Object.entries(registered).filter(([,v])=>!v.reason).map(([id,v])=>[id,v.name]));
const options = {...(product?.hasAttribute("data-brand-axis")?{brand:available}:{}),theme:themes};
for (const key of ["variant","state","data"]) {
  const choices = product?.getAttribute("data-"+key+"-choices");
  if (choices) options[key] = JSON.parse(choices);
}
// 表示幅の既定値。見本を確かめるための代表の大きさ（CSS px）で、Breakpoint ではない（Guidelines の「レスポンシブ設計」）。
const viewports={
  "desktop-wide":{name:"Desktop Wide",w:1920,h:1080,env:"大きな外部モニター",purpose:"広い画面で行の長さと余白が間延びしないか"},
  "desktop":{name:"Desktop",w:1440,h:900,env:"一般的なデスクトップ・ノートPC",purpose:"標準の見え方"},
  "laptop":{name:"Laptop",w:1280,h:640,env:"小さめのノートPC・高さの低い窓",purpose:"高さが低いときに主要な操作が隠れないか"},
  "tablet-landscape":{name:"Tablet Landscape",w:1024,h:768,env:"タブレットの横向き・狭い窓",purpose:"広い画面の構成を保てるか"},
  "tablet-portrait":{name:"Tablet Portrait",w:768,h:1024,env:"タブレットの縦向き",purpose:"狭い幅の方法へ切り替わるか"},
  "mobile-large":{name:"Mobile Large",w:430,h:932,env:"大きめのスマートフォン",purpose:"狭い幅で一つの領域を読めるか"},
  "mobile":{name:"Mobile",w:390,h:844,env:"標準的なスマートフォン",purpose:"狭い幅の標準の見え方"},
  "mobile-compact":{name:"Mobile Compact",w:360,h:800,env:"小さめのスマートフォン",purpose:"既定で最も狭い幅で省略・はみ出しがないか"}
};
const widths={...Object.fromEntries(Object.entries(viewports).map(([k,v])=>[k,v.name+" · "+v.w+" × "+v.h])),custom:"Custom（数値で指定）"};
const customLimit={w:[320,3840],h:[320,2160]};
const zooms={fit:"Fit","0.25":"25%","0.5":"50%","0.75":"75%","1":"100%","1.5":"150%","2":"200%"};
const viewportOf=(width,custom)=>viewports[width]||{name:"Custom",w:custom.w,h:custom.h};
// URL の width は既定値の名前か幅の数値。既定値と同じ幅の数値（旧 1440 など）はその既定値、既定値にない数値（旧 720 など）は Custom として開き、高さは height（既定 900）。
function restoreViewport(params){
  const width=params.get("width"),w=Number(width),h=Number(params.get("height"));
  const within=(n,[min,max])=>Number.isInteger(n)&&n>=min&&n<=max;
  const preset=Object.hasOwn(viewports,width)?width:Object.keys(viewports).find(k=>String(viewports[k].w)===width);
  if(preset)return {width:preset,custom:{w:viewports[preset].w,h:viewports[preset].h}};
  if(within(w,customLimit.w))return {width:"custom",custom:{w,h:within(h,customLimit.h)?h:900}};
  return {width:"desktop",custom:{w:1440,h:900}};
}
// 表示幅の選択。Custom のときだけ幅と高さの数値の欄を出す。数値の欄は表示幅の一部で、操作の項目を増やさない。
function viewportField(row,state,change){
  const select=field(row,"width","表示幅",widths,state.width,update);
  const box=create("span",row,{className:"customSize",hidden:state.width!=="custom"});
  const input=(label,key)=>create("input",create("label",box,{},label),{type:"number",step:1,min:customLimit[key][0],max:customLimit[key][1],required:true,value:state.custom[key],ariaLabel:"表示の"+label+"（"+customLimit[key].join("〜")+"px）",onchange:update});
  const w=input("幅","w"),h=input("高さ","h");
  const about=create("small",row,{className:"viewportNote"});
  function describe(){const v=viewports[select.value];about.textContent=v?"想定："+v.env+"／確認："+v.purpose:"幅と高さを CSS px で指定";select.title=about.textContent}
  function update(event){
    if(event?.target===select&&select.value==="custom"&&viewports[state.width]){w.value=viewports[state.width].w;h.value=viewports[state.width].h}
    box.hidden=select.value!=="custom";describe();
    if(!box.hidden)for(const n of [w,h])if(!n.checkValidity()){n.reportValidity();return}
    state.width=select.value;state.custom={w:Number(w.value),h:Number(h.value)};change();
  }
  describe();
  return {select,get value(){return state.width},set disabled(x){select.disabled=w.disabled=h.disabled=x}};
}

function bindPan(area,pan) {
  pan.setAttribute("aria-pressed","false");
  function toggle(active){
    area.classList.toggle("pan",active);
    pan.setAttribute("aria-pressed",String(active));
    if(active)area.focus({preventScroll:true});
  }
  pan.onclick=()=>toggle(!area.classList.contains("pan"));
  area.onkeydown=e=>{
    if(e.target!==area||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==="Escape"&&area.classList.contains("pan")){
      toggle(false);pan.focus();return;
    }
    const by={ArrowLeft:[-64,0],ArrowRight:[64,0],ArrowUp:[0,-64],ArrowDown:[0,64]};
    if(Object.hasOwn(by,e.key)){
      e.preventDefault();area.scrollBy(...by[e.key]);
    }
  };
  let drag;
  area.onpointerdown=e=>{
    if(!area.classList.contains("pan") || e.button!==0)return;
    drag=[e.clientX+area.scrollLeft,e.clientY+area.scrollTop];
    area.setPointerCapture(e.pointerId);
  };
  area.onpointermove=e=>{if(drag){area.scrollLeft=drag[0]-e.clientX;area.scrollTop=drag[1]-e.clientY}};
  area.onlostpointercapture=()=>drag=null;
}
function create(tag,parent,attrs={},label=""){
  const e=document.createElement(tag);
  Object.assign(e,attrs);e.textContent=label;parent.append(e);return e;
}
function field(row,key,label,values,start,change){
  const holder=create("label",row,{},label);
  const s=create("select",holder,{name:key});
  const entries=Object.entries(values);
  if(key==="zoom")entries.sort(([a],[b])=>(a==="fit"?0:Number(a))-(b==="fit"?0:Number(b)));
  for(const [value,caption] of entries)s.add(new Option(caption,value,false,start===value));
  s.disabled=entries.length<2;
  s.onchange=change;return s;
}
function heading(){
  const nav=document.querySelector(".doc nav");
  const brand=nav.querySelector("strong");
  const info=window.designIdentity;
  if(!document.querySelector(".trialPanel")&&!product?.dataset.plan){
    const box=create("div",nav,{className:"identity"});
    brand.after(box);
    const title=create("details",box);
    const name=info.name+"　"+info.target;
    create("summary",title,{title:name},name);
    create("small",box,{},info.kind+" · 資料 "+document.body.dataset.version);
  }
  if(/^[\w.-]+\.(png|jpe?g|webp)$/i.test(info.logo)){
    const img=new Image();
    img.alt="";
    img.onload=()=>brand.prepend(img);
    img.src=new URL(info.logo,document.querySelector('script[src$="/identity.js"]').src).href;
  }
}
function help(bar,message){
  const note=document.querySelector(".guide")||create("details",bar,{className:"guide"});
  if(!note.querySelector("summary"))create("summary",note,{},"使い方");
  create("p",note,{},message+" Pan中は矢印で移動、Escで解除。");
  (product?bar:document.querySelector(".boardPage .top,.top")).append(note);
}
function cluster(line,kind,label){
  return create("div",line,{className:"group "+kind,role:"group",ariaLabel:label});
}

function fitFrame(area,paper,frame,readout,size,zoom){
  const {w,h}=size;
  const z=zoom==="fit"?Math.min(1,area.clientWidth/w,area.clientHeight/h):Number(zoom);
  Object.assign(frame.style,{width:w+"px",height:h+"px",transform:"scale("+z+")"});
  Object.assign(paper.style,{width:Math.floor(w*z)+"px",height:Math.floor(h*z)+"px"});
  readout.textContent=size.name+" "+w+" × "+h+" · "+Math.round(z*100)+"%";
}

// 試行は選択肢と相対参照のみ。操作体系は登録内容から生成しない。
function catalogOf(root){
  const source=root.querySelector('script.trialSources[type="application/json"]');
  const catalog=JSON.parse(source.textContent);
  function check(ok,label){if(!ok)throw Error("登録を確認してください："+label)}
  const text=s=>typeof s==="string"&&s.trim()&&!/[<>]/.test(s);
  const key=s=>text(s)&&/^[a-zA-Z][\w-]*$/.test(s)&&!Object.hasOwn(Object.prototype,s);
  function shape(o,fields){
    check(o&&typeof o==="object"&&!Array.isArray(o),"登録形式");
    for(const k of Object.keys(o))check(fields.includes(k),"未定義の項目 "+k);
  }
  function choices(o){
    shape(o,Object.keys(o));
    for(const [id,name] of Object.entries(o))check(key(id)&&text(name),id);
  }
  function unique(items,label){
    check(Array.isArray(items)&&new Set(items.map(i=>i.id)).size===items.length,label+" の重複または書式");
  }
  check(!root.hasAttribute("data-theme")&&!root.querySelector(".trialTools>*"),"操作・既定テーマの上書き");
  choices(themes);
  check(!Object.keys(themes).length||themes.default==="Default","default / Default が必要です");
  unique(catalog,"UI-ID");
  for(const unit of catalog){
    shape(unit,["id","name","screens","datasets","plans","principles","typography","states","appearance","references"]);
    for(const k of ["principles","typography","states","appearance"])check(!(k in unit)||text(unit[k]),k);
    if(unit.references){
      shape(unit.references,["principles","typography","states","appearance","spacing"]);
      for(const href of Object.values(unit.references)){
        check(typeof href==="string"&&/^(?:[\w-]+\/)*[\w-]+\.html(?:#[\w-]+)?$/.test(href),"共通設計の参照先");
      }
    }
    check(/^UI-(?:\d{6}|XXXXXX)$/.test(unit.id)&&text(unit.name),"対象");
    choices(unit.screens);choices(unit.datasets);
    check(!Object.keys(unit.datasets).length||unit.datasets.standard==="標準","標準の検証データセット");
    unique(unit.plans,"案");
    for(const plan of unit.plans){
      shape(plan,["id","name","brands","entry","revision","history","previews","intent","flow","returnPath","tradeoff","design","layout","hierarchy","adaptation"]);
      check(typeof plan.entry==="string"&&/^(?:[\w-]+\/)*[\w-]+\.html$/.test(plan.entry),"案の入口");
      if("brands" in plan)check(Array.isArray(plan.brands)&&plan.brands.every(key)&&new Set(plan.brands).size===plan.brands.length,"ブランド指定");
      if("revision" in plan)check(text(plan.revision),"試行版");
      if("history" in plan)check(Array.isArray(plan.history)&&plan.history.every(item=>Array.isArray(item)&&item.length===2&&item.every(text)),"変更履歴");
      check(key(plan.id)&&text(plan.name),"案");
      for(const k of ["intent","flow","returnPath","tradeoff","design","layout","hierarchy","adaptation"]){
        check(!(k in plan)||text(plan[k]),k);
      }
      shape(plan.previews,Object.keys(unit.screens));
      for(const entries of Object.values(plan.previews)){
        if(typeof entries==="string"){
          check(key(entries),"画面の開始条件");
          continue;
        }
        shape(entries,Object.keys(unit.datasets));
        for(const scene of Object.values(entries)){
          check(scene===null||key(scene),"試作の開始条件");
        }
      }
    }
  }
  return catalog;
}
// 設定のない試作には入口を作らない。製品のHTMLや入力内容は取得しない。
function trialSettings(frame,box,pan,open,name,url,reset,save){
  let port,state,button,panel,warning;
  function close(){
    panel?.remove();panel=null;
    button.setAttribute("aria-expanded","false");
    button.focus({preventScroll:true});
  }
  function toggle(){
    if(panel)return close();
    button.setAttribute("aria-expanded","true");
    panel=create("section",box,{className:"trialSettings",ariaLabel:"試作設定 · "+name});
    box.querySelector(".caption").after(panel);
    const header=create("div",panel,{className:"caption"});
    create("h3",header,{},name+" の試作設定");
    create("button",header,{type:"button",onclick:close},"閉じる");
    panel.onkeydown=e=>{if(e.key==="Escape"){e.preventDefault();close()}};
    const fields=create("div",panel,{className:"trialChoices"});
    const inputs=state.fields.map(f=>[f,field(fields,f.id,f.label,f.options,f.value,()=>{})]);
    if(state.hint)create("p",panel,{},state.hint);
    const controls=create("div",panel,{className:"controls"});
    if(inputs.length)create("button",controls,{className:"trialApply",onclick:()=>{
      const values=Object.fromEntries(inputs.filter(([f,s])=>s.value!==f.value).map(([f,s])=>[f.id,s.value]));
      if(Object.keys(values).length)port.postMessage({values});
      else close();
    }},"適用");
    create("button",controls,{onclick:close},"キャンセル");
    const once=create("div",panel,{className:"controls trialOnce"});
    create("strong",once,{},"一度だけ実行");
    for(const [action,label] of Object.entries(state.actions)){
      create("button",once,{onclick:()=>port.postMessage({action})},label);
    }
    create("button",once,{onclick:reset},"この枠を初期化");
    create("p",panel,{},"別タブには適用済みの条件のみ渡します。一度だけの操作・入力・閲覧位置は引き継ぎません。初期化はこの枠を現在のデータセットで開き直します。");
    (inputs[0]?.[1]||header.querySelector("button")).focus({preventScroll:true});
  }
  function receive({data}){
    if(!validTrialState(data?.state))return;
    state=data.state;
    if(!state.fields.length&&!Object.keys(state.actions).length)return;
    if(!button){
      button=create("button",pan.parentNode,{type:"button",className:"trialSetup",onclick:toggle,ariaLabel:name+" の試作設定"},"試作設定");
      button.setAttribute("aria-expanded","false");
      pan.before(button);
      warning=create("p",box,{className:"trialMessage",role:"status"});
      box.querySelector(".caption").after(warning);
    }
    const dest=new URL(url),local=[],applied=[];
    for(const f of state.fields){
      if(f.value===f.base)continue;
      applied.push(f.label+"："+f.options[f.value]);
      if(f.local.includes(f.value))local.push(f.options[f.value]);
      else dest.searchParams.set("test."+f.id,f.value);
    }
    button.title=applied.join(" ／ ");
    button.classList.toggle("configured",!!applied.length);
    if(local.length){
      open.removeAttribute("href");open.setAttribute("aria-disabled","true");
    }else{
      open.href=dest.href;open.removeAttribute("aria-disabled");
    }
    save(dest.search);
    if(panel&&data.result!==undefined)close();
    warning.textContent=local.length?"「"+local.join("・")+"」はこの枠の操作履歴が必要です。別タブでは再現できないため、他の条件を選んでください。":
      data.result||"";
    warning.hidden=!warning.textContent;
  }
  function connect(){
    port?.close();
    const channel=new MessageChannel();
    port=channel.port1;port.onmessage=receive;
    frame.contentWindow.postMessage("visual-design:connect","*",[channel.port2]);
  }
  return {connect,dirty:()=>state?.dirty,stop:()=>port?.close()};
}
// 組立比較と個別定義は、接続した見本から未保存の有無だけを受け取る。
function watchDraft(frame,name){
  let port,dirty=false;
  const leave=e=>{if(dirty){e.preventDefault();e.returnValue=true}};
  window.addEventListener("beforeunload",leave);
  frame.onload=()=>{
    port?.close();
    const channel=new MessageChannel();
    port=channel.port1;
    port.onmessage=({data})=>{if(typeof data?.state?.dirty==="boolean")dirty=data.state.dirty};
    frame.contentWindow.postMessage("visual-design:connect","*",[channel.port2]);
  };
  return {name,dirty:()=>dirty,stop(){window.removeEventListener("beforeunload",leave);frame.onload=null;port?.close()}};
}
function mayReplace(items){
  const dirty=items.filter(f=>f.dirty()).map(f=>f.name);
  return !dirty.length||confirm(dirty.join("、")+" の未保存の入力と下書きを破棄して開き直しますか？\nこの操作で実際のデータは変更されません。");
}
function trials(root){
  const assemblyObservers=[];
  for(const node of root.querySelectorAll("script[data-usage]")){
    const box=root.querySelector(".usage")
    if(!box)continue
    if(!node.dataset.parts){box.textContent="利用索引を読み込めませんでした。";continue}
    const {parts,screens,materials=[]}=JSON.parse(node.dataset.parts)
    const byId=new Map(parts.map(p=>[p.id,p]))
    const link=(row,url,label)=>create("a",row,{href:url,target:"_blank",rel:"noopener"},label)
    function reaches(id,wanted,skip=[]){
      return byId.get(id).components.some(child=>!skip.includes(child)&&(child===wanted||reaches(child,wanted)))
    }
    function renderPart(parent,part){
      const row=create("div",parent,{className:"part",id:"ref-"+part.id})
      create("strong",row,{},part.id+"　"+part.name+" · 第"+part.revision+"版")
      if(/^(CMP|PAT)-\d{6}\/(component|pattern)_definition\.md$/.test(part.definition))
        link(row,"Definitions/"+part.definition,"定義 MD ↗")
      if(/^(Components|Patterns)\/\w+\/\w+\.html$/.test(part.sample))
        link(row,"Design_System/"+part.sample,"見本 "+part.assetVersion+" ↗")
      if(part.components.length){
        const detail=create("div",row,{className:"children"})
        create("span",detail,{},"構成部品")
        for(const id of part.components)create("a",detail,{href:"#ref-"+id},byId.get(id).name)
      }
      const containers=parts.filter(p=>p.components.includes(part.id))
      if(containers.length){
        const used=create("div",row,{className:"via"})
        create("span",used,{},"内包先：")
        for(const p of containers)create("a",used,{href:"#ref-"+p.id},p.name+"　")
      }
      const users=create("div",row,{className:"users"})
      for(const screen of screens){
        if(!/^SCR-\d{6}$/.test(screen.id))continue
        // frame は所属する UI 定義の共通枠を経由する利用で、画面の直接の利用とは分けて示す。
        // 同じ部品へ直接と共通枠の両方から届く場合は経路をすべて示し、画面は一つとして数える。
        const frame=screen.frame||[],shared=screen.owner+" の共通枠"
        const use=[...(screen.parts.includes(part.id)?["直接"]:[]),...(frame.includes(part.id)?[shared]:[]),
          ...screen.parts.filter(id=>reaches(id,part.id,screen.unused?.[id])).map(id=>id+" 経由"),
          ...frame.filter(id=>reaches(id,part.id,screen.frameUnused?.[id])).map(id=>shared+"の "+id+" 経由")]
        if(use.length)link(users,"Definitions/"+screen.id+"/screen_definition.html",screen.name+" ↗　"+use.join("・"))
      }
      if(!users.children.length)users.textContent="利用画面の登録なし"
    }
    for(const screen of screens){
      const view=create("div",box,{className:"uses"})
      create("strong",view,{},screen.name+" の直接参照")
      for(const id of screen.parts)create("a",view,{href:"#ref-"+id},byId.get(id).name)
      if(screen.frame?.length){
        const shared=create("div",box,{className:"uses frame"})
        create("strong",shared,{},screen.name+" の共通枠（"+screen.owner+"）経由")
        for(const id of screen.frame)create("a",shared,{href:"#ref-"+id},byId.get(id).name)
      }
    }
    for(const part of parts)renderPart(box,part)
    const material=root.querySelector("[data-materials]")
    if(material){
      for(const {key,name,ids,renderers,rendererByOwner={}} of materials){
        const row=create("div",material,{className:"uses"})
        row.dataset.symbol=key
        create("strong",row,{},name+"　"+key)
        if(!ids.length){create("span",row,{},"画面への組込なし");continue}
        for(const id of renderers)create("a",row,{href:"#ref-"+id},"描画："+byId.get(id).name)
        for(const p of parts)if(ids.includes(p.id)){
          create("a",row,{href:"#ref-"+p.id},"指定："+p.name)
          for(const owner of parts.filter(x=>x.components.includes(p.id)&&screens.some(s=>s.parts.includes(x.id)&&!s.unused?.[x.id]?.includes(p.id)||(s.frame||[]).includes(x.id)&&!s.frameUnused?.[x.id]?.includes(p.id))))create("a",row,{href:"#ref-"+owner.id},owner.name)
        }
        const hits=(list,unused,id)=>list.some(src=>src===id||reaches(src,id,unused?.[src]))&&!unused?.[id]?.includes(rendererByOwner[id])
        for(const s of screens)if(ids.includes(s.id)||ids.some(id=>hits(s.parts,s.unused,id)||hits(s.frame||[],s.frameUnused,id)))
          link(row,"Definitions/"+s.id+"/screen_definition.html",s.name+" ↗")
      }
    }
  }
  const bar=root.querySelector(".trialTools"),grid=root.querySelector(".trialGrid"),note=root.querySelector(".trialNote");
  let catalog;
  try{catalog=catalogOf(root)}catch(e){bar.replaceChildren();note.textContent=e.message;return}
  const modes={plan:"案比較",theme:"テーマ比較",brand:"ブランド比較",single:"単体表示"};
  const targets=Object.fromEntries(catalog.map(u=>[u.id,u.id+"："+u.name]));
  const palette=Object.keys(themes).length?{default:"Default",...themes}:{};
  const first=o=>Object.keys(o)[0];
  function defaults(u=catalog[0]){
    return {unit:u?.id,mode:"plan",brand:window.defaultBrand,plan:u?.plans[0]?.id,theme:"default",screen:first(u?.screens||{}),
      data:"standard",layout:"all",width:"desktop",custom:{w:1440,h:900},zoom:"fit",percent:100};
  }
  let st={...defaults(),...restoreViewport(current),brand:current.get("brand")||window.defaultBrand,theme:allowed("theme",palette)},back;
  const frames=[],conditionsByFrame=new Map();
  const allowRender=()=>mayReplace([...frames,...assemblyObservers]);
  const unit=()=>catalog.find(u=>u.id===st.unit);
  function resize(){for(const f of frames)f.size();for(const item of assemblyObservers)item.update()}
  root.addEventListener("reader-unit",event=>{
    const {detail}=event;
    if(detail!==st.unit&&catalog.some(u=>u.id===detail))change({target:{name:"unit",value:detail}});
    if(detail&&detail!==st.unit)event.preventDefault();
  });
  function change(e){
    const {name,value}=e.target;
    if(!allowRender()){e.target.value=st[name];e.stopPropagation?.();return}
    if(name==="unit"){st={...defaults(catalog.find(u=>u.id===value)),mode:st.mode,theme:st.theme};back=null}
    else st[name]=value;
    if(name==="first"&&st.second===value)delete st.second;
    render();
    bar.querySelector('[name="'+name+'"]')?.focus({preventScroll:true});
  }
  function switchMode(mode,pick){
    if(mode===st.mode||!allowRender())return;
    const returning=back?.state.mode===mode;
    let saved;
    if(returning){
      saved=back;st=saved.state;back=null;
    }else{
      if(mode==="single"&&pick){
        back={state:{...st},y:scrollY,pos:frames.map(f=>[f.area.scrollLeft,f.area.scrollTop])};
      }else back=null;
      st={...(pick||st),mode};
      delete st.first;delete st.second;
    }
    render();
    bar.querySelector('[aria-selected="true"]').focus({preventScroll:true});
    if(saved){
      frames.forEach((f,i)=>f.area.scrollTo(...saved.pos[i]));
      window.scrollTo(0,saved.y);
    }else if(pick)bar.scrollIntoView({block:"start"});
  }
  function render(){
    for(const f of frames.splice(0))f.stop();
    for(const item of assemblyObservers.splice(0)){item.observer.disconnect();item.stop()}
    bar.replaceChildren();grid.replaceChildren();note.replaceChildren();
    const u=unit(),plans=u?.plans||[],names=Object.fromEntries(plans.map(p=>[p.id,p.name]));
    const supported=plan=>plan?.brands??[window.defaultBrand];
    const selected=plans.find(p=>p.id===st.plan);
    const scope=st.mode==="plan"?plans:[selected];
    const subset=list=>Object.fromEntries(Object.entries(available).filter(([id])=>list.every(p=>supported(p).includes(id))));
    const common=subset(plans),brand=subset(scope);
    const inputs={unit:targets,plan:names,brand,theme:palette,screen:u?.screens||{},data:u?.datasets||{}};
    const hasBrand=!!window.designBrands;
    const possible={plan:plans.length>1&&(!hasBrand||Object.keys(common).length>0),theme:Object.keys(palette).length>1,brand:Object.keys(subset([selected])).length>1,single:true};
    if(!possible[st.mode]){
      note.textContent="共通の比較候補が不足しているため単体表示に戻りました。";
      st.mode="single";inputs.brand=subset([selected]);
    }
    const selection=window.designChoice(inputs.brand,st.brand,window.defaultBrand);
    st.brand=selection.value;
    const single=st.mode==="single",options=inputs[st.mode]||{};
    // 選定後の組立検証。試行の対象・案・比較軸には加えない。
    for(const group of root.querySelectorAll("details[data-assembly]")){
      const target=group.querySelector(".assembly-pair");
      target.replaceChildren();
      group.hidden=group.dataset.assembly!==u?.id||st.mode==="theme";
      group.ontoggle=mount;
      if(!group.hidden&&group.open)mount();
      function mount(){
        if(group.hidden||!group.open||target.childElementCount)return;
        const data=group.dataset.datasets?.split(" ")||[];
        if(!data.includes(st.data)){
          create("p",target,{},"この検証データは組立未対応です。共通の検証データセットを変更してください。");return
        }
        for(const link of group.querySelectorAll("a[data-example]")){
          const url=new URL(link.href);
          url.searchParams.set("theme",st.theme);url.searchParams.set("data",st.data);
          const name=link.textContent;
          const box=create("section",target,{className:"viewer"});
          const head=create("div",box,{className:"controls"});
          create("strong",head,{},name+" · "+palette[st.theme]);
          const pan=create("button",head,{type:"button"},"Pan");
          create("a",head,{href:url.href,target:"_blank",rel:"noopener"},"別タブ ↗");
          const output=create("small",head,{});
          const area=create("div",box,{className:"stage"});
          const paper=create("div",area,{className:"paper"});
          const frame=create("iframe",paper,{title:name,src:url.href});
          bindPan(area,pan);
          const update=()=>fitFrame(area,paper,frame,output,viewportOf(st.width,st.custom),st.zoom==="custom"?st.percent/100:st.zoom);
          const observer=new ResizeObserver(update);
          observer.observe(area);
          assemblyObservers.push({observer,update,...watchDraft(frame,name)});
        }
      }
    }
    for(const section of root.querySelectorAll(".trialRecord")){
      const {unit:owner,log}=section.dataset;
      section.hidden=owner!==u?.id||(log?(!single||log!==st.plan):st.mode!=="plan");
    }
    const missing=[];
    function select(row,key,label,values,fixed){
      const n=Object.keys(values).length;
      if(!n)missing.push(label);
      const valuesShown=!n?{"":key==="brand"?"利用できる設定がありません":"未登録"}:fixed?{"":fixed}:values;
      const el=field(row,key,label,valuesShown,st[key],change);
      el.disabled=!n||!!fixed||n===1;
      return el;
    }
    const head=cluster(bar,"subject","対象とモード");
    select(head,"unit","対象",targets);
    const tabs=create("div",head,{className:"modeTabs",role:"tablist",ariaLabel:"表示モード"});
    for(const [id,name] of Object.entries(modes)){
      const tab=create("button",tabs,{type:"button",role:"tab",tabIndex:id===st.mode?0:-1,onclick:()=>switchMode(id)},name);
      tab.disabled=!possible[id];if(id==="brand"&&!hasBrand)tab.hidden=true;
      tab.setAttribute("aria-selected",String(st.mode===id));
      tab.onkeydown=e=>{
        const keys=Object.keys(modes).filter(k=>possible[k]),i=keys.indexOf(id);
        const next={ArrowLeft:(i+keys.length-1)%keys.length,ArrowRight:(i+1)%keys.length,Home:0,End:keys.length-1}[e.key];
        if(next!==undefined){e.preventDefault();switchMode(keys[next])}
      };
    }
    const conditions=cluster(bar,"conditions","プレビュー条件");
    select(conditions,"plan","案",names,st.mode==="plan"&&plans.length>1?"全案":"");
    if(hasBrand)select(conditions,"brand","ブランド",inputs.brand,st.mode==="brand"?"全ブランド":"");
    select(conditions,"theme","テーマ",palette,st.mode==="theme"&&Object.keys(palette).length>1?"全テーマ":"");
    select(conditions,"screen","画面",inputs.screen);
    select(conditions,"data","検証データセット",inputs.data);
    if(!possible.theme)create("small",conditions,{},"テーマ比較には2件以上必要です");
    if(plans.length===1)create("small",conditions,{},"案比較には2案以上必要です");
    if(hasBrand&&plans.length>1&&!Object.keys(common).length)create("small",conditions,{},"全案に共通するブランドがありません");
    if(!possible.brand&&selection.value)create("small",conditions,{},supported(selected).length===1?"この試行はブランド固定":"ブランド比較には2件以上必要です");
    if(!possible.plan&&plans.length>1)create("small",conditions,{},"全案に共通のブランドがありません。単体で案を選んでください。");
    if(!possible.theme||plans.length===1)create("small",conditions,{},"比較には各軸で2件以上必要です");
    const control=cluster(bar,"position","表示操作");
    let keys=single?[null]:Object.keys(options);
    const lay=select(control,"layout","並べ方",keys.length>2?{all:"すべて",pair:"2つ選ぶ"}:{all:"すべて"},single?"適用なし":"");
    if(!lay.disabled&&st.layout==="pair"){
      const pair=cluster(control,"pair","並べ方の指定");
      if(!keys.includes(st.first))st.first=keys[0];
      const rest={...options};delete rest[st.first];
      if(!Object.hasOwn(rest,st.second))st.second=first(rest);
      select(pair,"first","左",options);select(pair,"second","右",rest);
      keys=[st.first,st.second];
    }
    const width=viewportField(control,st,resize);
    const zoom=field(control,"zoom","倍率",{...zooms,custom:"指定"},st.zoom,updateZoom);
    const custom=create("label",control,{hidden:st.zoom!=="custom"},"％");
    const percent=create("input",custom,{type:"number",min:10,max:300,required:true,value:st.percent,ariaLabel:"倍率（10〜300%）"});
    percent.onchange=updateZoom;
    function updateZoom(){
      custom.hidden=zoom.value!=="custom";
      if(!custom.hidden&&!percent.checkValidity()){percent.reportValidity();return}
      st.zoom=zoom.value;st.percent=Number(percent.value)||100;resize();
    }
    create("button",control,{type:"button",onclick:()=>{if(!allowRender())return;conditionsByFrame.clear();clearTheme();st=defaults();back=null;render();window.scrollTo(0,0)}},"初期化");
    if(missing.length){
      note.textContent=missing.join("・")+"が未登録です。";
      width.disabled=zoom.disabled=true;return;
    }
    grid.dataset.count=keys.length;
    let unsupported=false;
    for(const id of keys){
      const pick=single?st:{...st,[st.mode]:id};
      const plan=plans.find(p=>p.id===pick.plan);
      if(!show(pick,plan,single))unsupported=true;
      if(single)describe(plan);
    }
    if(unsupported&&st.data!=="standard"){
      note.textContent=inputs.screen[st.screen]+" で「"+inputs.data[st.data]+"」を表示できない枠があります。";
      create("button",note,{onclick:()=>{if(!allowRender())return;st.data="standard";render()}},"標準に戻す");
    }
  }
  function describe(plan){
    const u=unit(),notes=create("div",grid,{className:"trialNotes"});
    function column(title,lead){
      const col=create("section",notes);
      create("h3",col,{},title);
      create("p",col,{className:"lead"},lead||"未登録");
      return col;
    }
    function topic(col,title,body){
      if(!body)return;
      create("h4",col,{},title);
      create("p",col,{},body);
    }
    function reference(col,key,label){
      const file=u.references?.[key];
      if(file)create("a",col,{href:"Design_System/"+file,target:"_blank",rel:"noopener"},label+" ↗");
    }
    const intent=column("設計意図",plan.intent);
    topic(intent,"仕事の起点",plan.flow);
    topic(intent,"根拠のたどり方と復帰",plan.returnPath);
    topic(intent,"この案で確かめたいこと",plan.tradeoff);
    const design=column("デザインシステム案",plan.design);
    topic(design,"画面の構成",plan.layout);
    topic(design,"視線の導き方",plan.hierarchy);
    topic(design,"幅が変わったとき",plan.adaptation);

    const common=create("section",notes,{className:"commonNotes"});
    create("h4",common,{},"各案に共通する設計の考え方");
    create("p",common,{},u.principles||"未登録");
    reference(common,"principles","設計原則と実例");
    const rules=create("div",common,{className:"sharedRules"});
    for(const [key,title,label] of [["typography","文字と余白","文字の実寸見本"],["states","状態と次の操作","状態別の文例"],["appearance","配色と識別","ブランド素材の扱い"]]){
      if(!u[key])continue;
      const item=create("div",rules);
      topic(item,title,u[key]);
      reference(item,key,label);
      if(key==="typography")reference(item,"spacing","余白の基準");
    }
    if(plan.history?.length){
      const history=create("section",notes,{className:"commonNotes"});
      create("h3",history,{},"変更履歴");
      for(const [change,reason] of plan.history)topic(history,change,reason);
    }
  }
  function show(pick,plan,single,replace){
    const u=unit(),entry=plan.previews[pick.screen];
    const scene=typeof entry==="string"?entry:entry?.[pick.data];
    const name=plan.name+" · "+themes[pick.theme];
    const box=create("section",grid,{className:"viewer"});
    if(replace)replace.replaceWith(box);
    const row=create("div",box,{className:"caption"});
    const title=create("div",row,{className:"trialTitle"});
    create("h2",title,{},st.mode==="brand"?available[pick.brand]:st.mode==="theme"?themes[pick.theme]:plan.name);
    if(single&&plan.revision)create("small",title,{},"試行版 "+plan.revision);
    const actions=create("div",row,{className:"controls"});
    const failure=why=>create("p",box,{className:"unavailable",role:"status"},why);
    if(!Object.hasOwn(plan.previews,pick.screen)){
      failure("画面無し");
      return true; // データセットを戻しても、この案には画面自体がない。
    }
    if(!single)create("button",actions,{onclick:()=>switchMode("single",pick)},"単体表示");
    if(!scene){
      failure((scene===null?"該当なし":"未試作")+"　"+u.screens[pick.screen]+" / "+u.datasets[pick.data]+" はこの案に"+(scene===null?"該当しません。":"登録されていません。"));
      return false;
    }
    const url=new URL(plan.entry,location.href);
    url.searchParams.set("scene",scene);
    url.searchParams.set("data",pick.data);
    if(plan.brands?.length>1)url.searchParams.set("brand",pick.brand);
    url.searchParams.set("mode","preview");url.searchParams.set("theme",pick.theme);
    const pan=create("button",actions,{type:"button"},"Pan");
    const key=url.href,launch=new URL(url);
    if(conditionsByFrame.has(key))launch.search=conditionsByFrame.get(key);
    const open=create("a",actions,{href:launch.href,target:"_blank",rel:"noopener",ariaLabel:name+" を別タブで開く"},"別タブ ↗");
    const area=create("div",box,{className:"stage",tabIndex:0,ariaLabel:name});
    bindPan(area,pan);
    const paper=create("div",area,{className:"paper"});
    const output=create("output",box);
    // file: の埋め込みでは読込エラーでも load が届く。対象自身の起動通知を照合する。
    let timer,problem;
    function failed(){
      if(problem)return;
      area.hidden=output.hidden=pan.disabled=true;
      problem=failure("読込失敗　試作の起動を確認できません。別タブで確認してください。");
    }
    function ready(e){
      if(e.source!==frame.contentWindow||e.data!=="visual-design:ready")return;
      clearTimeout(timer);problem?.remove();area.hidden=output.hidden=pan.disabled=false;
      window.removeEventListener("message",ready);settings.connect();size();
    }
    const frame=create("iframe",paper,{title:name+" "+u.screens[pick.screen]});
    function reset(){
      if(!mayReplace([item]))return;
      conditionsByFrame.delete(key);item.stop();
      const index=frames.indexOf(item);
      show(pick,plan,single,box);
      frames[index].area.focus({preventScroll:true});
    }
    const settings=trialSettings(frame,box,pan,open,name,url,reset,search=>conditionsByFrame.set(key,search));
    timer=setTimeout(failed,8000);
    window.addEventListener("message",ready);frame.src=launch.href;
    function size(){fitFrame(area,paper,frame,output,viewportOf(st.width,st.custom),st.zoom==="custom"?st.percent/100:st.zoom)}
    const observer=new ResizeObserver(size);
    observer.observe(area);size();
    const item={area,size,box,name,dirty:settings.dirty,stop(){
      settings.stop();clearTimeout(timer);window.removeEventListener("message",ready);observer.disconnect();
    }};
    if(replace)frames[frames.findIndex(f=>f.box===replace)]=item;
    else frames.push(item);
    return true;
  }
  render();
}

function stage(box,source,initial,axis,all,savePick){
  const line=create("div",box,{className:"controls"});
  const controls={};
  const labels={brand:"ブランド",theme:"テーマ",variant:"差分",state:"状態",data:"データ",width:"表示幅"};
  const values={...options,width:widths},vp={width:initial.width,custom:initial.custom};
  const name=axis?create("h2",box,{className:"viewName"}):null;
  if(name)box.prepend(name);
  const conditions=all?null:cluster(line,"conditions","見本条件");
  const position=cluster(line,"position","表示操作");
  for(const [key,list] of Object.entries(values)){
    if(key==="width"){controls.width=all||(axis&&axis!==key)?{value:vp.width}:viewportField(position,vp,size);continue}
    if(all||(axis&&axis!==key)){
      controls[key]={value:initial[key]};
      continue;
    }
    controls[key]=field(key==="width"?position:conditions,key,labels[key],list,initial[key]??Object.keys(list)[0],refresh);
  }
  const zoom=field(position,"zoom","倍率",zooms,"fit",size);
  create("button",position,{type:"button",onclick:()=>{zoom.value="1";size()}},"100%");
  const pan=create("button",position,{type:"button"},"Pan");
  pan.setAttribute("aria-pressed","false");
  const open=create("a",position,{target:"_blank",rel:"noopener"},"別タブ ↗");
  const readout=create("output",position);
  const area=create("div",box,{className:"stage",tabIndex:0});
  area.setAttribute("aria-label","見本。拡大時は矢印キーまたはPanで移動");
  const paper=create("div",area,{className:"paper"});
  const frame=create("iframe",paper,{title:document.title+" 見本"});
  bindPan(area,pan);

  function size(){fitFrame(area,paper,frame,readout,viewportOf(vp.width,vp.custom),zoom.value)}
  // 親子のDOMには触れず、当該見本が定義した公開用の選択値だけを許す。
  const picks=product.dataset.previewPicks?.split(",");
  let pick=initial.pick;
  function selected(event){
    if(event.source!==frame.contentWindow || location.protocol!=="file:" || event.origin!=="null" ||
       event.data?.type!=="preview-pick" || !picks.includes(event.data.value))return;
    pick=event.data.value;
    if(!axis)savePick(pick);
    const url=new URL(open.href);
    url.searchParams.set("pick",pick);
    open.href=url.href;
  }
  if(picks)window.addEventListener("message",selected);
  const guard=watchDraft(frame,document.title);
  function refresh(event){
    if(event?.target.name==="width"){size();return}
    if(event&&!mayReplace([guard])){
      event.target.value=new URL(open.href).searchParams.get(event.target.name);
      return;
    }
    if(name)name.textContent=themes[controls.theme.value]+(axis==="all"||axis==="theme"?"":" · "+values[axis][vp&&axis==="width"?vp.width:controls[axis].value]);
    const url=new URL(source,location.href);
    url.search="?mode=preview";url.hash="";
    if(product.dataset.plan)for(const key of ["scene","data"]){
      if(current.has(key))url.searchParams.set(key,current.get(key));
    }
    for(const key of Object.keys(options))url.searchParams.set(key,controls[key].value);
    if(pick)url.searchParams.set("pick",pick);
    frame.src=open.href=url.href;area.scrollTo(0,0);size();
  }
  const observer=new ResizeObserver(size);
  observer.observe(area);refresh();
  return {...guard,viewport:vp,setCommon(key,value){controls[key].value=value;refresh()},stop(){guard.stop();observer.disconnect();window.removeEventListener("message",selected)}};
}
function docs(){
  const bar=document.querySelector("#tools"),view=document.querySelector("#views");
  const here=location.pathname.split("/").pop();
  const base=Object.fromEntries(Object.entries(options).map(([k,v])=>[k,window.designChoice(v,current.get(k),k==="brand"?window.defaultBrand:k==="theme"?"default":Object.keys(v)[0]).value]));
  Object.assign(base,restoreViewport(current));
  base.pick=product.dataset.previewPicks?.split(",").find(v=>v===current.get("pick"));
  const axes={};
  for (const [key,label] of Object.entries({brand:"ブランド",theme:"テーマ",width:"表示幅",state:"状態",variant:"差分",data:"データ"})){
    if (key==="width" || (options[key] && Object.keys(options[key]).length>1)) axes[key]=label;
  }
  if(Object.keys(themes).length>2) axes.all="全テーマ";
  let release=[];
  const compare=product.dataset.plan?{value:"off"}:field(bar,"axis","比較軸",{off:"単体",...axes},"off",render);
  if(!product.dataset.plan)for(const key of ["brand","theme"]){
    if(options[key]&&Object.keys(options[key]).length===1){
      const name=key==="brand"?"ブランド":"テーマ";
      create("option",compare,{disabled:true,value:key},name+"（1件のため比較不可）");
    }
  }
  const shared=create("div",bar,{className:"conditions"});
  let activeAxis=compare.value;
  create("button",bar,{type:"button",onclick:()=>{if(mayReplace(release))location.replace(here+(current.has("embed")?"?embed=1":""))}},"初期化");
  if(!product.dataset.plan)help(bar,"初期化で既定値へ。再読込はURLの指定に戻り、比較・倍率・移動量は保存しません。");
  function render(){
    // 比較に入る直前の条件を固定し、左右を別々に編集した値は基準へ逆流させない。
    if(!mayReplace(release)){compare.value=activeAxis;return}
    activeAxis=compare.value;
    if(view.children.length===1){
      for(const el of view.querySelectorAll("select"))if(Object.hasOwn(base,el.name)&&el.name!=="width")base[el.name]=el.value;
      if(release[0]?.viewport)Object.assign(base,{width:release[0].viewport.width,custom:release[0].viewport.custom});
    }
    for(const item of release)item.stop();
    view.replaceChildren();
    if(Object.hasOwn(options,"brand")&&!Object.keys(available).length){
      const empty=field(view,"brand","ブランド",{"":"利用できる設定がありません"},"",()=>{});empty.disabled=true;return
    }
    const missing=Object.keys(options).filter(k=>!Object.keys(options[k]).length);
    if(missing.length){
      for(const key of missing)field(view,key,labelsForMissing(key),{"":"利用できる設定がありません"},"",()=>{}).disabled=true;
      return;
    }
    function labelsForMissing(key){return ({theme:"テーマ",data:"データ",state:"状態",variant:"差分"})[key]||key}
    const axis=compare.value==="off"?null:compare.value;
    const all=axis==="all";
    shared.replaceChildren();
    if(axis)for(const [key,label] of [["brand","ブランド"],["theme","テーマ"]]){
      if(!options[key]||key===axis||(all&&key==="theme"))continue;
      let applied=base[key];
      field(shared,key,label,options[key],applied,e=>{
        if(!mayReplace(release)){e.target.value=applied;return}
        applied=e.target.value;
        for(const stage of release)stage.setCommon(key,applied);
      });
    }
    shared.hidden=!shared.children.length;
    view.classList.toggle("pair",!!axis);
    view.classList.toggle("strip",all);
    const setups=[{...base}];
    if(all){
      setups.splice(0,1,...Object.keys(themes).map(theme=>({...base,theme})));
    }else if(axis){
      const values=axis==="width"?["desktop","mobile"]:Object.keys(options[axis]);
      setups[0][axis]=values[0];setups.push({...base,[axis]:values[1]});
    }
    release=setups.map(setup=>stage(create("section",view,{className:"viewer"}),here,setup,axis,all,pick=>{base.pick=pick}));
    return true;
  }
  render();
}

function board(){
  const bar=document.querySelector("#tools");
  const area=document.querySelector(".boardArea");
  const sheet=area.querySelector(".sheet"),paper=sheet.parentElement;
  const tiles=[...sheet.querySelectorAll(".tile")];
  const browse=cluster(bar,"conditions","対象と見本条件");
  const position=cluster(bar,"position","表示操作");
  const scope=field(browse,"scope","表示",{all:"すべて",screen:"画面",system:"Design System"},"all",filter);
  const group=field(browse,"group","画面の分類",{ui:"操作環境",area:"機能領域",screen:"画面別"},"ui",layout);
  const density=field(browse,"density","密度",{2:"標準",3:"コンパクト",1:"大きく"},"2",size);
  const set=Object.keys(themes).length>1?
    field(browse,"theme","全体テーマ",themes,allowed("theme",themes),refresh):
    {value:Object.keys(themes)[0]};
  const q=create("input",create("label",browse,{},"検索"),{type:"search",placeholder:"名前・IDで絞り込む"});
  q.oninput=filter;
  const zoom=field(position,"zoom","Board 倍率",{fit:"全体",0.5:"50%",0.75:"75%",1:"100%",1.5:"150%",2:"200%"},"1",size);
  const pan=create("button",position,{type:"button"},"Pan");
  bindPan(area,pan);
  create("button",position,{type:"button",onclick:()=>{
    q.value="";scope.value="all";group.value="ui";density.value="2";
    zoom.value="1";clearTheme();set.value="default";
    area.classList.remove("pan");pan.setAttribute("aria-pressed","false");
    layout();
  }},"Reset");
  const count=create("output",position);
  if(!document.querySelector(".trialPanel"))help(bar,"Reset は既定値へ。再読込はURLのテーマに戻り、検索・分類・倍率・移動量は保存しません。");
  create("button",area.querySelector(".empty"),{type:"button",onclick:()=>{q.value="";filter();q.focus()}},"検索をクリア");
  function layout(){
    const buckets=new Map();
    sheet.replaceChildren();
    for (const tile of tiles){
      const {ui,area:region}=tile.dataset;
      const title=!ui?"Design System":group.value==="ui"?ui:
        ui+" / "+region+(group.value==="screen"?" / "+tile.querySelector(".caption").textContent:"");
      if(!buckets.has(title)){
        const section=create("section",sheet);
        create("h2",section,{},title);
        buckets.set(title,create("div",section,{className:"tiles"}));
      }
      buckets.get(title).append(tile);
    }
    filter();
  }
  function filter(){
    group.disabled=scope.value==="system";
    const term=q.value.trim().toLowerCase();
    let n=0;
    for(const tile of tiles){
      const kind=tile.dataset.ui?"screen":"system";
      const words=[tile.dataset.ui,tile.dataset.area,tile.querySelector("a").textContent].join(" ");
      tile.hidden=(scope.value!=="all"&&scope.value!==kind)||!words.toLowerCase().includes(term);
      if(!tile.hidden)n++;
    }
    for(const section of sheet.children)section.hidden=!section.querySelector(".tile:not([hidden])");
    count.textContent=n+" 件";
    area.querySelector(".empty").hidden=n!==0;
    area.scrollTo(0,0);
    refresh();
  }
  function refresh(){
    for (const tile of tiles){
      const doc=tile.querySelector("[data-doc]")||tile.querySelector("a"),open=tile.querySelector("[data-preview]")||tile.querySelector("a:last-child");
      const url=new URL(doc.href);
      url.search="?theme="+encodeURIComponent(set.value);doc.href=url.href;
      url.searchParams.set("mode","preview");open.href=url.href;
      if(tile.hidden)continue;
      const thumb=tile.querySelector(".thumb");
      const frame=thumb.querySelector("iframe")||create("iframe",thumb,{tabIndex:-1,title:doc.textContent});
      if(frame.src!==url.href)frame.src=url.href;
    }
    size();
  }
  function size(){
    const w=area.clientWidth;
    sheet.style.width=w+"px";
    sheet.style.setProperty("--columns",Math.max(1,Math.min(Number(density.value),Math.floor(w/330))));
    for (const frame of sheet.querySelectorAll(".thumb iframe")) {
      frame.style.transform="scale("+frame.parentElement.clientWidth/1100+")";
    }
    const h=sheet.offsetHeight;
    const z=zoom.value==="fit"?Math.min(1,area.clientHeight/Math.max(h,1)):Number(zoom.value);
    sheet.style.transform="scale("+z+")";
    paper.style.width=Math.floor(w*z)+"px";
    paper.style.height=Math.ceil(h*z)+"px";
  }
  new ResizeObserver(size).observe(area);
  layout();
}

const reader=document.querySelector("script[data-reader]");
if(!reader&&(!product||current.get("mode")!=="preview"))heading();
if(product){
  for(const [key,list] of Object.entries(options))product.dataset[key]=allowed(key,list);
  if(current.get("mode")==="preview"){
    document.querySelector(".doc").remove();
    product.hidden=false;
  }else docs();
}else{
  const root=document.querySelector(".trialPanel");
  const overview=document.querySelector(".boardPage");
  if(root){
    let mounted=false;
    const show=()=>{
      const comparison=[...root.querySelectorAll("details[data-assembly]")].find(item=>item.id&&"#"+item.id===location.hash);
      let section=document.getElementById(location.hash.slice(1))?.closest("details[data-index]");
      const visible=/^#ref-(CMP|PAT)-\d{6}$/.test(location.hash)||!!section||!!comparison||(!reader&&!overview)||/^#trials(?:\/|$)/.test(location.hash)||(!reader&&!location.hash&&root.dataset.default==="trials");
      root.hidden=!visible;
      if(overview){
        overview.hidden=visible;
        for(const link of document.querySelectorAll(".routes a[href^='#']")){
          if((link.hash==="#trials")===visible)link.setAttribute("aria-current","page");
          else link.removeAttribute("aria-current");
        }
      }
      if(visible&&!mounted){trials(root);mounted=true}
      section??=document.getElementById(location.hash.slice(1))?.closest("details[data-index]");
      if(section){section.open=true;document.getElementById(location.hash.slice(1)).scrollIntoView()}
      if(comparison&&!comparison.hidden){comparison.open=true;comparison.scrollIntoView({block:"start"})}
    };
    show();
    root.addEventListener("reader-unit",()=>{if(!mounted)show()});
    window.addEventListener("hashchange",show);
  }
  if(document.querySelector(".boardArea"))board();
}
})();
