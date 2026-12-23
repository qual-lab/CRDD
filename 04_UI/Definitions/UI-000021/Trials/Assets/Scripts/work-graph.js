// trial.14 専用。所属の集計と、実行依存・関連の描画を分ける。
window.workGraph=(()=>{
 // 表示上のまとまり。実際の所属先・作業・依存先には加えない。
 const collections=new Map([
  ["outside",{id:"outside",kind:"Group",name:"マイルストーンに未所属",members:"Objective",requires:[]}],
  ["solo",{id:"solo",kind:"Group",name:"目標に未所属 · 単発タスク",members:"Task",requires:[]}]
 ]);
 const pathLabel="先行・後続をたどる";
 const legend='<footer class="wg-key"><span>選択したタスクの依存</span><span>その他の依存</span><strong></strong></footer>';
 function create(c){
  const {one,get,esc}=c,view=()=>c.view,selected=()=>get(view().id);
  let state,box,watch,prevWidth,frame,model;
  const sessions=new WeakMap();
  const blankLayout=()=>({pan:new Map(),zoom:new Map(),y:0,dir:"auto"});
  const layout=()=>state.path||state;
  const group=r=>r.kind==="Task"?r.parent||"solo":r.id;
  const ancestor=r=>r.kind==="Group"?r.id:c.ms(r)?.id||(r.kind==="Task"&&!r.parent?"solo":"outside");
  const title=r=>business.display(r.id)+"　"+esc(r.name);
  const byId=(id)=>box?.querySelector('[data-entry="'+CSS.escape(id)+'"]');
  const tool=(action,label,attrs="")=>'<button type="button" data-g="'+esc(action)+'" '+attrs+'>'+label+'</button>';
  const statusOrder=["完了","実行中","判断待ち","未試行","受付済み"];
  const mark=s=>({"完了":"✓","判断待ち":"●","実行中":"▶","未試行":"○","受付済み":"◷"})[s]||"•";
  function toolbar(){
   return '<div class="wg-tools" role="group" aria-label="グラフの表示操作"><select aria-label="表示方向" data-direction><option value="auto">自動</option><option value="v">縦方向</option><option value="h">横方向</option></select>'+
    '<div class="wg-zoom">'+tool("minus","−",'aria-label="対象を縮小"')+'<output></output>'+tool("plus","＋",'aria-label="対象を拡大"')+'</div>'+
    tool("fit","全体",'title="対象グループを枠に収める"')+tool("focus","選択へ",'title="選択中の項目へ移動"')+
    '</div>';
  }
  function disconnect(){
   watch?.disconnect();cancelAnimationFrame(frame);box=null;
  }
  function snapshot(){
   if(!box?.clientHeight)return;
   const l=layout();l.y=box.scrollTop;l.width=box.clientWidth;
   for(const zone of box.querySelectorAll(".wg-zone"))l.pan.set(zone.dataset.zone,zone.scrollLeft);
   l.anchor=anchor();
  }
  function anchor(){
   const bounds=box.getBoundingClientRect();
   const inView=node=>node&&node.getBoundingClientRect().bottom>bounds.top&&node.getBoundingClientRect().top<bounds.bottom;
   let el=byId(view().id);
   if(!inView(el))el=[...box.querySelectorAll("[data-entry]")].find(inView);
   if(!el)return null;
   const r=el.getBoundingClientRect();
   return {id:el.dataset.entry,y:r.top-bounds.top,x:r.left-bounds.left};
  }
  function restoreAnchor(a){
   if(!a)return;
   const el=byId(a.id);if(!el)return;
   const r=el.getBoundingClientRect(),b=box.getBoundingClientRect();
   box.scrollTop+=r.top-b.top-a.y;
   const zone=el.closest(".wg-zone");
   if(zone)zone.scrollLeft+=r.left-b.left-a.x;
  }
  function index(){
   const rows=c.data.rows,visible=new Set(c.rows().map(r=>r.id));
   const restricted=visible.size!==rows.length;
   const children=new Map(),tasks=[],next=new Map();
   for(const r of rows){
    if(!children.has(r.parent))children.set(r.parent,[]);
    children.get(r.parent).push(r);
    if(r.kind!=="Task")continue;
    tasks.push(r);
    for(const src of r.requires){
     if(!next.has(src))next.set(src,[]);
     next.get(src).push(r.id);
    }
   }
   const kids=id=>children.get(id)||[];
   const items=o=>kids(o).filter(r=>r.kind==="Task");
   const groups=rows.filter(r=>r.kind==="Milestone").map(m=>({m,id:m.id,objs:kids(m.id)}));
   groups.push({id:"outside",objs:kids(null).filter(r=>r.kind==="Objective")});
   for(const g of collections.values()){
    if(kids(null).some(r=>r.kind===g.members&&(visible.has(r.id)||items(r.id).some(t=>visible.has(t.id)))))visible.add(g.id);
   }
   return {groups,items,next,tasks,visible,restricted};
  }
  function chain(id,edges){
   const found=new Set(),queue=[id];
   while(queue.length)for(const item of edges(queue.pop()))if(!found.has(item)){found.add(item);queue.push(item)}
   return found;
  }
  function route(){
   const id=view().id,up=chain(id,k=>get(k)?.requires||[]),down=chain(id,k=>model.next.get(k)||[]);
   return {id,up,down};
  }
  function pathItems(){
   const {id,up,down}=route(),ids=new Set([id,...up,...down]);
   for(const n of down)for(const p of get(n).requires)ids.add(p);
   return model.tasks.filter(t=>ids.has(t.id));
  }
  const isOpen=id=>!state.closed.has(id);
  function reveal(r){
   if(r.kind==="Group")return;
   if(r.kind!=="Milestone")state.closed.delete(ancestor(r));
   if(r.kind==="Task"||r.kind==="Objective")state.closed.delete(group(r));
  }
  function label(action,text,id,open){
   return tool(action,'<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m5 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    'class="wg-toggle" aria-label="'+esc(text)+' の開閉" aria-expanded="'+open+'" data-toggle="'+esc(id)+'"');
  }
  function heading(id,name,info,cls){
   const open=isOpen(id);
   return '<div class="wg-band '+cls+'" data-band="'+esc(id)+'">'+label("fold:"+id,business.id(id),id,open)+
     '<button class="wg-name" data-entry="'+esc(id)+'" data-w="pick:'+esc(id)+'"><b>'+name+
     '</b></button><div class="wg-info">'+info+'</div></div>';
  }
  function summary(tasks,total){
   const counts=new Map();
   for(const t of tasks)counts.set(t.state,(counts.get(t.state)||0)+1);
   const detail=[...counts].sort(([a],[b])=>statusOrder.indexOf(a)-statusOrder.indexOf(b));
   const names=esc(detail.map(([s,n])=>s+" "+n+"件").join("、"));
   const waiting=tasks.find(t=>t.state==="判断待ち");
   return '<span>'+(model.restricted?"表示 "+tasks.length+" / 全"+total:total)+' タスク</span>'+
    (tasks.length?'<span class="wg-meter" tabindex="0" role="img" aria-label="'+names+'" title="'+names+'">'+detail.map(([s,n])=>'<i data-state="'+esc(s)+'" style="flex:'+n+'"></i>').join("")+'</span>':"")+
    (waiting?tool("go:"+waiting.id,"判断待ち "+counts.get("判断待ち"),'class="wg-wait" title="最初の判断待ちを確認"'):"");
  }
  function zone(id,items){
   if(!items.length)return emptyList("該当するタスクはありません");
   model.zones.set(id,items);
   return '<div class="wg-zone" data-zone="'+esc(id)+'" tabindex="0" aria-label="'+esc(business.id(id))+' の依存関係"><div class="wg-track"><div class="wg-map"></div></div></div>';
  }
  function standard(){
   const {visible,restricted,items}=model;
   let out="";
   for(const {m,id,objs} of model.groups){
    const groups=objs.map(o=>({o,all:items(o.id)})).map(g=>({...g,shown:g.all.filter(t=>visible.has(t.id))}))
     .filter(g=>visible.has(g.o.id)||g.shown.length);
    if(!groups.length&&!visible.has(id))continue;
    const n=groups.reduce((n,g)=>n+g.shown.filter(t=>t.state==="判断待ち").length,0);
    out+=heading(id,m?title(m):get(id).name,
     '<span>'+(restricted?"表示 "+groups.length+" / 全"+objs.length:objs.length)+' 目標</span><span class="'+(n?"wg-hot":"")+'">判断待ち '+n+'</span>',"wg-mile");
    if(!isOpen(id))continue;
    if(!groups.length)out+=emptyList("該当する目標はありません");
    for(const {o,all,shown} of groups){
     out+=heading(o.id,title(o),'<span class="wg-state">'+esc(window.workViews.label(o.state))+'</span>'+summary(shown,all.length),"wg-obj");
     if(isOpen(o.id))out+=zone(o.id,shown);
    }
   }
   const all=items(null),solo=all.filter(t=>visible.has(t.id));
   if(solo.length){
    out+=heading("solo",get("solo").name,summary(solo,all.length),"wg-mile");
    if(isOpen("solo"))out+=zone("solo",solo);
   }
   return out||emptyList("条件に一致する項目はありません",'<button type="button" class="chip" data-w="clear">条件を解除</button>');
  }
  // 依存の深さで列（縦配置では段）を決め、合流直前に並列の起点を置く。
  function geometry(items,vertical,available){
   const ids=new Set(items.map(t=>t.id)),levels=new Map();
   function rank(t,seen=new Set()){
    if(levels.has(t.id))return levels.get(t.id);
    if(seen.has(t.id))return 0;
    seen.add(t.id);
    const n=Math.max(0,...t.requires.filter(p=>ids.has(p)).map(p=>1+rank(get(p),seen)));
    levels.set(t.id,n);return n;
   }
   items.forEach(t=>rank(t));
   const cols=[];
   for(const t of items){
    let n=levels.get(t.id);
    const targets=(model.next.get(t.id)||[]).filter(k=>ids.has(k));
    if(!n&&targets.length)n=Math.max(0,Math.min(...targets.map(k=>levels.get(k)))-1);
    (cols[n]??=[]).push(t);
   }
   const w=vertical?Math.min(212,Math.max(144,Math.floor((available-64)/2))):212,h=w<180?94:80;
   const dx=w+(vertical?Math.min(86,Math.max(18,available-2*w-80)):66);
   const dy=h+(vertical?46:36),points=new Map();
   const max=Math.max(...cols.map(a=>a.length)),grid=cols.length===1;
   const perRow=Math.max(1,Math.floor((available-10)/(w+20)));
   const count=grid?Math.min(perRow,items.length):max;
   const wide=vertical?count:cols.length;
   const horizontalStep=!grid&&!vertical?Math.max(dx,Math.min(w+100,Math.floor((available-60-w)/(cols.length-1)))):dx;
   const width=grid?count*(w+20)+10:wide===1?w+40:(wide-1)*horizontalStep+w+44;
   let height=0;
   cols.forEach((col,k)=>col.forEach((t,i)=>{
    const across=i+(vertical||k===0?0:(max-col.length)/2);
    const x=grid?15+(i%perRow)*(w+20):22+(vertical?i+(max-col.length)/2:k)*horizontalStep;
    const y=grid?16+Math.floor(i/perRow)*(h+16):24+(vertical?k:across)*dy;
    height=Math.max(height,y+h+(grid?16:24));points.set(t.id,{x,y,w,h});
   }));
   return {points,width,height,vertical};
  }
  function wire(a,b,j,total,vertical){
   const shift=(j-(total-1)/2)*(vertical?54:34);
   const x=vertical?a.x+a.w/2:a.y+a.h/2,y=vertical?a.y+a.h:a.x+a.w;
   const u=(vertical?b.x+b.w/2:b.y+b.h/2)+shift,v=(vertical?b.y:b.x)-2;
   const pt=(i,j)=>vertical?i+" "+j:j+" "+i;
   const mid=(y+v)/2,r=Math.min(9,Math.abs(u-x)/2,(v-y)/4),d=Math.sign(u-x)*r;
   if(Math.abs(u-x)<1)return "M"+pt(x,y)+" L"+pt(u,v);
   return "M"+pt(x,y)+" L"+pt(x,mid-r)+" Q"+pt(x,mid)+" "+pt(x+d,mid)+
    " L"+pt(u-d,mid)+" Q"+pt(u,mid)+" "+pt(u,mid+r)+" L"+pt(u,v);
  }
  function wires(items,g,index){
   let paths="";
   for(const t of items){
    const to=g.points.get(t.id),sources=t.requires.filter(id=>g.points.has(id));
    sources.forEach((id,i)=>{
     const d=wire(g.points.get(id),to,i,sources.length,g.vertical);
     paths+='<path data-from="'+esc(id)+'" data-to="'+esc(t.id)+'" d="'+d+'"/>';
    });
   }
   if(!paths)return "";
   return '<svg aria-hidden="true" width="'+g.width+'" height="'+g.height+'"><defs>'+
    ["base","on"].map(k=>'<marker id="wg-'+k+index+'" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" viewBox="0 0 10 10" orient="auto" refX="9" refY="5"><polygon points="0,1 10,5 0,9" class="'+k+'"/></marker>').join("")+'</defs>'+paths+'</svg>';
  }
  function boundary(items){
   const ids=new Set(items.map(t=>t.id)),refs=[];
   for(const t of items){
    const edge=(id,dir)=>{
     if(!get(id)||ids.has(id))return;
     const name=(business.id(get(id).parent)||"単発")+" / "+business.id(id);
     refs.push(tool("go:"+id,esc(dir==="先行"?name+" → "+business.id(t.id):business.id(t.id)+" → "+name),'class="wg-ref"'));
    };
    t.requires.forEach(id=>edge(id,"先行"));
    (model.next.get(t.id)||[]).forEach(id=>edge(id,"後続"));
   }
   return refs.length?'<div class="wg-cross">範囲外の依存 '+refs.length+'件 '+refs.join("")+'</div>':"";
  }
  function task(t,p){
   return '<button class="wg-node" data-w="pick:'+esc(t.id)+'" data-entry="'+esc(t.id)+'" title="'+esc(t.name)+'" style="left:'+p.x+'px;top:'+p.y+'px;width:'+p.w+'px;height:'+p.h+'px">'+
    '<span>'+business.display(t.id)+'<span data-state="'+esc(t.state)+'">'+mark(t.state)+' '+esc(t.state)+'</span></span><strong>'+esc(t.name)+'</strong></button>';
  }
  function renderZone(zone,items,index){
   const l=layout(),id=zone.dataset.zone,track=zone.firstChild,map=track.firstChild;
   const vertical=l.dir==="v"||l.dir==="auto"&&box.clientWidth<1020;
   const g=geometry(items,vertical,zone.clientWidth);
   let zoom=l.zoom.get(id)||1;
   if(zoom==="fit")zoom=Math.min(1.5,(zone.clientWidth-4)/g.width,Math.max(140,box.clientHeight-100)/g.height);
   const w=Math.ceil(g.width*zoom),h=Math.ceil(g.height*zoom);
   track.style.cssText="width:"+w+"px;height:"+h+"px";
   map.style.cssText="width:"+g.width+"px;height:"+g.height+"px;transform:scale("+zoom+")";
   zone.scrollLeft=l.pan.get(id)||0;
   zone.onscroll=()=>{l.pan.set(id,zone.scrollLeft);l.anchor=anchor()};
   zone.dataset.scale=zoom;
   const virtual=items.length>100;
   const data={items,g,index,map,zone,zoom,virtual};
   model.drawn.set(id,data);
   map.innerHTML=wires(items,g,index)+(virtual?"":items.map(t=>task(t,g.points.get(t.id))).join(""));
   if(!state.path)zone.insertAdjacentHTML("afterend",boundary(items));
   const activate=()=>{if(l.active!==id){l.active=id;paintSelection()}};
   zone.onfocusin=activate;
   zone.onpointerdown=e=>{
    activate();
    if(e.button!==0||e.pointerType!=="mouse"||e.target.closest("button")||e.clientY-zone.getBoundingClientRect().top>=zone.clientHeight)return;
    const x=e.clientX+zone.scrollLeft,y=e.clientY+box.scrollTop;
    zone.setPointerCapture(e.pointerId);
    zone.onpointermove=ev=>{if(zone.hasPointerCapture(ev.pointerId)){zone.scrollLeft=x-ev.clientX;box.scrollTop=y-ev.clientY}};
    zone.onlostpointercapture=()=>zone.onpointermove=null;
   };
  }
  function windowNodes(){
   if(!box?.clientHeight)return;
   const top=box.getBoundingClientRect().top;
   for(const {items,g,map,virtual,zoom} of model.drawn.values()){
    if(!virtual)continue;
    const y=map.getBoundingClientRect().top-top;
    const visible=items.filter(t=>{const p=g.points.get(t.id),a=y+p.y*zoom;return a<box.clientHeight+240&&a+p.h*zoom>-240});
    const live=new Set(visible.map(t=>t.id));
    const rendered=new Set();
    for(const el of map.querySelectorAll(".wg-node")){
     if(!live.has(el.dataset.entry)&&document.activeElement!==el)el.remove();else rendered.add(el.dataset.entry);
    }
    for(const t of visible)if(!rendered.has(t.id))map.insertAdjacentHTML("beforeend",task(t,g.points.get(t.id)));
   }
  }
  function paintSelection(){
   const {id,up,down}=route(),r=selected();
   for(const e of box.querySelectorAll("[data-entry]")){
    const key=e.dataset.entry;e.setAttribute("aria-pressed",String(key===id));e.classList.toggle("wg-after",down.has(key));
   }
   for(const {map,index} of model.drawn.values()){
    for(const e of map.querySelectorAll("path")){
     const {from,to}=e.dataset;
     const hot=(up.has(from)&&(up.has(to)||to===id))||((id===from||down.has(from))&&down.has(to));
     e.classList.toggle("wg-on",hot);
     e.setAttribute("marker-end","url(#wg-"+(hot?"on":"base")+index+")");
    }
   }
   for(const el of box.querySelectorAll("[data-band]")){
    const k=el.dataset.band;
    const hidden=k!==id&&r.kind!=="Group"&&!isOpen(k)&&(k===ancestor(r)||k===group(r));
    el.classList.toggle("wg-here",hidden);
    const toggle=el.querySelector(".wg-toggle");
    toggle.setAttribute("aria-label",(collections.get(k)?.name||business.id(k))+" の開閉"+(hidden?" · 選択中の "+business.id(id)+" を含む":""));
   }
   const summary=one(".wg-key strong");
   summary.textContent=r.kind==="Group"?r.name:business.id(id)+(r.kind==="Task"?"　→　後続 "+down.size+" 件":"");
   const active=target(),scale=active?.zoom||1;
   one('[data-g="focus"]').textContent=model.visible.has(id)?"選択へ":"絞り込みを解除して選択へ";
   const focus=one('[data-g="focus"]');
   focus.title=model.visible.has(id)?"選択中の項目へ移動":"絞り込みを解除して選択中の項目へ移動";
   focus.setAttribute("aria-label",focus.title);
   one(".wg-zoom output").textContent=Math.round(scale*100)+"%";
   for(const btn of one(".wg-tools").querySelectorAll("[data-g=minus],[data-g=plus],[data-g=fit]")){
    btn.disabled=!active||btn.dataset.g==="minus"&&scale<=.25||btn.dataset.g==="plus"&&scale>=2;
    btn.title=(btn.dataset.g==="fit"?"グループ全体を表示":"倍率を変更")+" · "+(active?.zone.dataset.zone||"展開なし");
   }
   const related=one(".wg-key .wg-related");
   if(related?.dataset.from!==id||state.path){
    related?.remove();
    if(r.related&&get(r.related)&&!state.path)summary.insertAdjacentHTML("beforebegin",
     '<details class="wg-related" data-from="'+esc(id)+'"><summary>関連</summary><div>'+business.display(id)+'<i></i>'+tool("go:"+r.related,business.display(r.related),'class="wg-ref"')+'</div></details>');
   }
   const pathButton=one('[data-g="path"]');
   pathButton.disabled=c.editing||(!state.path&&r.kind!=="Task");
   pathButton.title=c.editing?"編集を保存するか、閉じてから切り替えます":state.path?"元の選択と表示位置に戻る":r.kind==="Task"?"選択したタスクと先行・後続、合流に必要なタスクだけを表示":"タスクを選択してください";
  }
  function target(){
   if(state.path)return model.drawn.get("path");
   const r=selected();
   return model.drawn.get(layout().active)||model.drawn.get(group(r))||[...model.drawn.values()].find(d=>ancestor(d.items[0])===r.id)||model.drawn.values().next().value;
  }
  function redraw(at=null){
   if(!box?.clientWidth)return;
   const l=layout(),width=box.clientWidth;
   model.zones=new Map();model.drawn=new Map();
   box.innerHTML=state.path?zone("path",state.path.items.map(get).filter(Boolean)):standard();
   const dir=one("[data-direction]");
   dir.value=l.dir;dir.options[0].textContent=width<1020?"自動・縦":"自動・横";
   one('[data-g="path"]').textContent=state.path?"標準に戻る":pathLabel;
   for(const key of ["open","close"])one('[data-g="'+key+'"]').hidden=!!state.path;
   const groups=box.querySelectorAll(".wg-zone");
   groups.forEach((area,i)=>renderZone(area,model.zones.get(area.dataset.zone),i));
   box.scrollTop=l.y;windowNodes();restoreAnchor(at);windowNodes();paintSelection();
   prevWidth=width;
  }
  function move(id){
   const data=model.drawn.get(state.path?"path":group(get(id)));
   if(data?.virtual&&!byId(id)){
    const p=data.g.points.get(id);
    if(p)box.scrollTop+=data.map.getBoundingClientRect().top-box.getBoundingClientRect().top+p.y*data.zoom-box.clientHeight/2;
    windowNodes();paintSelection();
   }
   const el=byId(id);if(!el)return;
   const r=el.getBoundingClientRect(),b=box.getBoundingClientRect();
   if(r.top<b.top||r.bottom>b.top+box.clientHeight)box.scrollTop+=r.top-b.top+(r.height-box.clientHeight)/2;
   const area=el.closest(".wg-zone");
   if(area&&(r.left<b.left||r.right>b.left+box.clientWidth))area.scrollLeft+=r.left-b.left+(r.width-area.clientWidth)/2;
   el.focus({preventScroll:true});
  }
  function act(key){
   const [op,arg]=key.split(":"),v=view(),l=layout(),r=selected();
   snapshot();
   let at=l.anchor;
   if(op==="fold"){
    const head=box.querySelector('[data-band="'+CSS.escape(arg)+'"]');
    const y=head.getBoundingClientRect().top;
    if(isOpen(arg))state.closed.add(arg);else state.closed.delete(arg);
    redraw();
    const button=box.querySelector('[data-toggle="'+CSS.escape(arg)+'"]');
    box.scrollTop+=button.closest(".wg-band").getBoundingClientRect().top-y;
    button.focus({preventScroll:true});return;
   }
   if(op==="path"){
    if(c.editing)return;
    if(state.path){
     const saved=state.path;state.path=null;
     v.id=saved.id;v.z=saved.z;v.opened=saved.opened;v.jump=saved.jump;
     c.draw();return;
    }
    c.savePosition();
    state.path={...blankLayout(),items:pathItems().map(t=>t.id),id:v.id,z:v.z,opened:v.opened,jump:v.jump};
    redraw();move(r.id);return;
   }
   if(op==="close"){state.closed=new Set(model.keys);l.y=0;at=null}
   if(op==="open")state.closed.clear();
   if(op==="direction")l.dir=arg;
   if(op==="focus"||op==="go"){
    const id=arg||r.id,t=get(id);if(!t)return;
    if(!state.path){
     if(!model.visible.has(id)){
      v.filter=c.blank();c.savePosition();c.draw();
      at=null;
     }
     reveal(t);
     l.active=group(t);redraw(at);
    }
    move(id);
    if(id!==r.id)c.handle("pick:"+id);
    return;
   }
   if(["plus","minus","fit"].includes(op)){
    const data=target();if(!data)return;
    const id=data.zone.dataset.zone;
    l.zoom.set(id,op==="fit"?"fit":Math.min(2,Math.max(.25,Math.round((data.zoom+(op==="plus" ? .1 : -.1))*100)/100)));
    if(op==="fit")l.pan.set(id,0);
    redraw(at);
    if(op==="fit"){
     const z=model.drawn.get(id).zone,b=box.getBoundingClientRect(),a=z.getBoundingClientRect();
     z.scrollLeft=0;
     if(a.top<b.top||a.bottom>b.bottom)box.scrollTop+=a.top-b.top-12;
    }
    return;
   }
   redraw(at);
  }
  function mount(el){
   disconnect();box=el;
   const v=view(),a=v.local.Graph;
   model=index();model.drawn=new Map();
   model.keys=["outside","solo",...c.data.rows.filter(r=>r.kind!=="Task").map(r=>r.id)];
   state=sessions.get(a);
   if(!state){
    state={...blankLayout(),closed:new Set(model.keys),filter:""};
    sessions.set(a,state);reveal(selected());
   }
   if(state.path&&!state.path.items.includes(v.id))state.path=null;
   const filter=model.restricted?JSON.stringify(v.filter):"";
   if(filter!==state.filter){
    if(!state.filter)state.beforeFilter={closed:new Set(state.closed),y:state.y};
    state.path=null;state.filter=filter;state.anchor=null;state.y=0;
    if(filter){state.closed=new Set(model.keys);for(const id of model.visible)reveal(get(id))}
    else if(state.beforeFilter)Object.assign(state,state.beforeFilter);
   }
   const header=one(".wg-tools");
   header.querySelector("select").onchange=e=>act("direction:"+e.target.value);
   box.closest(".ws-left").onclick=e=>{const b=e.target.closest("[data-g]");if(b){e.stopPropagation();act(b.dataset.g)}};
   box.onscroll=()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{if(box?.clientWidth){if([...model.drawn.values()].some(d=>d.virtual)){windowNodes();paintSelection()}layout().anchor=anchor();layout().y=box.scrollTop}});
   };
   const l=layout();
   prevWidth=0;redraw(l.width&&l.width!==box.clientWidth?l.anchor:null);snapshot();
   watch=new ResizeObserver(()=>{
    if(!box?.clientWidth||prevWidth===box.clientWidth)return;
    const active=box.contains(document.activeElement)?document.activeElement.dataset.entry:null;
    const pivot=layout().anchor||anchor();
    redraw(pivot);snapshot();
    if(active)byId(active)?.focus({preventScroll:true});
   });
   watch.observe(box);
  }
  function select(){
   if(state.path&&!state.path.items.includes(view().id)){state.path=null;redraw()}
   layout().active=group(selected());paintSelection();snapshot();
  }
  return {toolbar,legend,mount,disconnect,remember:snapshot,select};
 }
 return {create,collection:id=>collections.get(id)};
})();
