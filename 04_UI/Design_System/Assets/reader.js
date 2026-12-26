// 配布時はこのファイルと reader.css を同じ内容で同梱する。
(()=>{
 const doc=document,body=doc.body,query=new URLSearchParams(location.search)
 if(query.get('mode')==='preview')return
 const app=doc.querySelector('script[data-reader]'),kind=app.dataset.reader
 const integrated=kind==='all', embedded=parent!==window&&query.has('embed')
 const trusted=origin=>location.protocol==='file:'?origin==='null'||origin===location.origin:origin===location.origin
 const base=new URL(app.dataset.base,location.href)
 const make=(tag,cls,text)=>{
  const el=doc.createElement(tag);el.className=cls
  if(text)el.textContent=text
  return el
 }
 const pages=window.visualPages||[]
 const registry=JSON.parse(doc.querySelector('script[data-usage]')?.dataset.parts||'{}')
 const records=[]
 const add=(id,parent,name,path='',alias='')=>records.push({id,parent,name,path,alias})
 const get=id=>records.find(x=>x.id===id)
 if(kind!=='screen'){
  add('system','','Design System')
  for(const p of pages){
   const branch=(p.parent==='components'||p.parent==='patterns')&&p.category?'category-'+p.category:''
   if(branch&&!get(branch))add(branch,p.parent,p.category)
   add(p.id,branch||p.parent||'system',p.name,new URL(p.path,base).href,p.id)
  }
 }
 if(integrated){
  add('trials','','Design Trials')
  try{
   const trials=JSON.parse(doc.querySelector('.trialSources')?.textContent||'[]')
   for(const t of trials)add('trial-'+t.id,'trials',t.id+'：'+t.name,'#trials/'+t.id)
  }catch{/* 登録の不備は試行側で通知 */}
 }
 if(kind!=='system'){
  add('screens','','Screen Design')
  for(const s of registry.screens||[]){
   const u=registry.units?.find(x=>x.id===s.owner)
   if(!u)continue
   if(!get(u.id))add(u.id,'screens',u.id+'：'+u.name)
   add(s.id,u.id,s.name.replace(s.id,'').trim()+' · '+s.id,new URL('../Definitions/'+s.id+'/screen_definition.html',base).href)
  }
 }
 const urlKey=url=>records.find(x=>x.path===url.origin.replace(/^null$/,'file://')+url.pathname)?.id
 const own=urlKey(new URL(location.href))||body.dataset.id
 const trail=p=>p?[...trail(get(p.parent)),p]:[]
 const isSystem=p=>trail(p)[0]?.id==='system'
 function title(p,container){
  const path=trail(p).slice(0,-1)
  const crumb=make('div','vd-path')
  for(const x of path){
   const target=x.path||get(x.id==='system'?'guidelines':x.id.startsWith('category-')?x.parent:'')?.path
   const label=make(target?'a':'span','',x.name)
   if(target)label.href=target+(x.id==='concept'?'#concept':'')
   crumb.append(label,'　/　')
  }
  crumb.append(make('strong','',p.name))
  container.prepend(crumb)
  if(kind==='system'){
   const measure=()=>{
    const root=doc.documentElement.style
    root.setProperty('--crumb',crumb.offsetHeight+'px')
    root.setProperty('--tools',(doc.getElementById('page-tools')?.offsetHeight||0)+'px')
   }
   const watch=new ResizeObserver(measure)
   watch.observe(crumb)
   const tools=doc.getElementById('page-tools')
   if(tools)watch.observe(tools)
   measure()
  }
 }
 const main=doc.querySelector('.trialPanel')||doc.querySelector('main:not(.product)')||doc.querySelector('.doc')||doc.querySelector('.vd-example')
 const key='visual-reader:'+base.href+kind
 let state={}
 try{state=JSON.parse(sessionStorage.getItem(key)||'{}')}catch{}
 const last=key+':page'
 if(!state.page)try{state.page=localStorage.getItem(last)}catch{}
 function remember(page){
  state.page=page
  try{localStorage.setItem(last,page)}catch{}
  persist()
 }
 const persist=()=>{try{sessionStorage.setItem(key,JSON.stringify(state))}catch{}}
 state.y??={}
 // タブを持つ資料だけ閲覧位置を分離する。通常の見出しリンクはブラウザの移動を優先。
 const tabs=body.dataset.scrollSections?.split(' ')||[]
 const section=()=>tabs.includes(location.hash.slice(1))?location.hash.slice(1):''
 const savePosition=()=>!tabs.length||!location.hash||!!section()
 const positionKey=(id,tab)=>tab?id+'~'+tab:id
 const launchId=location.hash.slice(1).split('~')[0]
 if(integrated&&isSystem(get(launchId))){
  if(query.has('brand'))state.productBrand=query.get('brand')
  if(query.has('theme'))state.theme=query.get('theme')
 }
 if(!integrated){
  body.classList.add('vd-content')
  if(get(own))title(get(own),kind==='screen'?doc.querySelector('.doc'):main)
  if(own==='concept'&&!embedded){
   const alias={catalog:'components',principles:'principles',spacing:'semantic',inventory:'patterns',validation:'principles',checklist:'principles',inheritance:'principles'}
   const direct=location.hash.slice(1)
   const next=direct?Object.hasOwn(alias,direct)&&get(alias[direct]):!location.search&&get(state.page)
   if(next?.path&&next.id!==own){location.replace(next.path);return}
  }
  if(embedded){
   const send=data=>parent.postMessage({reader:own,...data},'*')
   if(doc.getElementById('brand-mark')){
    addEventListener('message',event=>{
     if(event.source!==parent||!trusted(event.origin)||event.data?.reader!==own)return
     const name=event.data.mark
     if(typeof name!=='string'||!/^[\w.-]+\.(jpg|png|svg)$/i.test(name))return
     const img=make('img','')
     img.src=new URL('../Assets/Brand/'+name,base).href;img.alt=event.data.label||'ブランド';img.width=32
     doc.getElementById('brand-mark').replaceChildren(img)
    })
    send({brand:true})
   }
   doc.addEventListener('click',e=>{
    const a=e.target.closest('a[href]')
    if(!a||e.ctrlKey||e.shiftKey||e.metaKey||a.target)return
    const link=new URL(a.href),id=urlKey(link)
    if(id&&(id!==own||link.hash&&link.hash!==location.hash)){e.preventDefault();send({go:link.hash==='#catalog'?'components':id,anchor:link.hash})}
    else if(!id&&link.pathname!==location.pathname)a.target='_blank'
   })
   addEventListener('sample-anchor',e=>send({section:e.detail}))
   addEventListener('sample-brand',e=>send({productBrand:e.detail}))
   addEventListener('sample-theme',e=>send({theme:e.detail}))
   addEventListener('scroll',()=>{if(savePosition())send({y:scrollY,tab:section()})},{passive:true})
   addEventListener('load',async()=>{
    await doc.fonts.ready
    if(!location.hash||section())scrollTo(0,Number(query.get('position'))||0)
   })
   return
  }
  remember(own)
  addEventListener('sample-theme',e=>{state.theme=e.detail;persist()})
 }
 const side=make('aside','vd-side'),bar=make('header','vd-top'),open=make('button','','☰')
 const mobile=matchMedia('(max-width:800px)')
 body.classList.add('vd')
 body.prepend(bar,side)
 side.id='vd-side';side.setAttribute('aria-label','目次')
 open.setAttribute('aria-controls',side.id);bar.append(open)
 const identity=doc.querySelector('script[src$="/identity.js"]')
 if(identity&&window.designIdentity?.logo){
  const mark=make('img','');mark.alt='';mark.src=new URL(window.designIdentity.logo,identity.src);bar.append(mark)
 }
 bar.append(make('strong','','Visual Design'))
 const input=make('input',''),list=make('div','vd-tree')
 input.type='search';input.placeholder='目次を検索';input.setAttribute('aria-label',input.placeholder)
 side.append(input,list)
 function panel(on){
  side.hidden=!on
  body.classList.toggle('vd-closed',!on)
  open.setAttribute('aria-expanded',String(on))
  open.title=on?'目次を閉じる':'目次を開く';open.setAttribute('aria-label',open.title)
 }
 mobile.onchange=()=>panel(!mobile.matches)
 panel(!mobile.matches)
 open.onclick=()=>{panel(side.hidden);if(!side.hidden)input.focus()}
 side.onkeydown=e=>{if(e.key==='Escape'&&!input.value){panel(false);open.focus()}}
 const expanded=new Set(state.expanded||['system','guidelines','screens','trials',body.dataset.owner])
 let active=own,prior=0
 function draw(reveal=false){
  const q=input.value.trim().toLowerCase()
  const matches=new Set(records.filter(x=>(x.name+' '+x.alias+' '+x.id).toLowerCase().includes(q)).flatMap(trail))
  const at=list.scrollTop
  list.replaceChildren()
  function group(id,depth){
   for(const p of records.filter(x=>x.parent===id&&matches.has(x))){
    const branch=records.some(x=>x.parent===p.id)
    const row=make('div','vd-row'),link=make(p.path?'a':'button','',p.name)
    row.style.paddingLeft=(depth*12)+'px'
    const on=q?true:expanded.has(p.id)
    function flip(){
     if(on)expanded.delete(p.id);else expanded.add(p.id)
     state.expanded=[...expanded];persist();draw()
     list.querySelector('[data-node="'+CSS.escape(p.id)+'"] button')?.focus({preventScroll:true})
    }
    row.dataset.node=p.id
    if(branch){
     const b=make('button','vd-fold',on?'▾':'▸')
     b.setAttribute('aria-expanded',String(on));b.setAttribute('aria-label',p.name+'の目次')
     b.onclick=flip;row.append(b)
    }else row.append(make('span','vd-fold'))
    if(p.path){
     link.href=integrated?(p.path.startsWith('#')?p.path:'#'+p.id):p.path+(kind==='system'&&p.id==='concept'?'#concept':'')
     if(p.id===active){row.classList.add('current');link.setAttribute('aria-current','page')}
     link.onclick=e=>{
     if(integrated&&p.parent==='trials'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!requestUnit(p)){
      e.preventDefault();return
     }
     if(mobile.matches){panel(false);open.focus()}}
    }else link.onclick=flip
    row.append(link);list.append(row)
    if(on)group(p.id,depth+1)
   }
  }
  group('',0)
  if(!list.children.length)list.append(make('p','','該当するページはありません'))
  list.scrollTop=at
  if(reveal)list.querySelector('.current')?.scrollIntoView({block:'nearest'})
 }
 input.oninput=()=>{if(input.value&&!input.dataset.search){prior=list.scrollTop;input.dataset.search='yes'}
 draw();if(!input.value){delete input.dataset.search;list.scrollTop=prior}}
 list.onscroll=()=>{if(!input.value){state.tree=list.scrollTop;persist()}}
 function matchesActive(id){
  const p=get(id)
  return p&&(p.name+' '+p.id).toLowerCase().includes(input.value.trim().toLowerCase())
 }
 function select(id){
  active=id
  if(input.value&&!matchesActive(id)){input.value='';delete input.dataset.search}
  for(const p of trail(get(id)).slice(0,-1))expanded.add(p.id)
  draw(true)
 }
 if(!integrated){
  select(own)
  if(state.tree)list.scrollTop=state.tree
  const record=()=>{if(savePosition()){state.y[positionKey(own,section())]=scrollY;persist()}}
  addEventListener('pagehide',record)
  if(tabs.length)addEventListener('scroll',record,{passive:true})
  if(!location.hash||section())addEventListener('load',()=>scrollTo(0,state.y[positionKey(own,section())]||0))
  return
 }
 const wrap=doc.querySelector('.doc')
 main.addEventListener('change',e=>{if(e.target.name==='unit'&&!e.defaultPrevented)location.hash='trials/'+e.target.value})
 const firstTrial=records.find(x=>x.parent==='trials')
 const marker=make('div','vd-label')
 main.prepend(marker)
 let frame,screen
 const frames=new Map()
 const pathFor=p=>p.path.startsWith('#')?p.path:'#'+p.id
 const requestUnit=p=>main.dispatchEvent(new CustomEvent('reader-unit',{detail:p?.id.slice(6),cancelable:true}))
 // 同じ文書で確定した移動だけを数え、取消時に移動先を上書きしない。
 let cursor=history.state?.readerStep??0,restoring=false
 function route(event){
  if(location.hash==='#brand-proof'&&get('combinations'))history.replaceState(history.state,'','#combinations')
  // 統合した旧ページ（ブランド一覧・テーマ一覧）は、統合先の節へ読み替えて履歴を増やさない。
  const moved={brands:'brand~brands',themes:'brand~themes'}[location.hash.slice(1).split('~')[0]]
  if(moved&&get(moved.split('~')[0]))history.replaceState(history.state,'','#'+(location.hash.includes('~')?moved.split('~')[0]+location.hash.slice(location.hash.indexOf('~')):moved))
  const step=history.state?.readerStep
  if(restoring){
   restoring=false
   if(step===cursor&&location.hash===state.page)return
  }
  const [id,anchor]=location.hash.slice(1).split('~')
  const dest=records.find(x=>x.path==='#'+id)||get(({foundations:'tokens',colors:anchor&&anchor!=='primitive'?'semantic':'primitive',assets:'icons',spacing:'semantic',dimensions:'semantic',shape:'semantic',typography:'semantic',scope:'concept'})[id]||id)||get(id==='catalog'?'components':id?'trials':get('concept')?'concept':'principles')
  const board=id==='board'&&doc.querySelector('.boardPage')
  const trials=!board&&(dest.id==='trials'||dest.parent==='trials')
  const target=dest.id==='trials'?firstTrial:dest
  if(trials&&!requestUnit(target)){
   const delta=Number.isSafeInteger(step)?cursor-step:
    event?.oldURL&&new URL(event.oldURL).hash===state.page?-1:0
   if(delta){restoring=true;history.go(delta)}
   return
  }
  if(Number.isSafeInteger(step))cursor=step
  else{
   if(event)cursor++
   history.replaceState({...history.state,readerStep:cursor},'')
  }
  select(trials?target?.id:dest.id)
  remember(location.hash||'#principles')
  wrap.hidden=!trials&&!board
  if(screen)screen.hidden=true
  if(frame&&frame!==screen){frames.delete(frame.contentWindow);frame.remove()}
  frame=null
  if(board){main.hidden=true;board.hidden=false;return}
  if(trials){
   const p=get(active)
   marker.replaceChildren()
   if(/^ref-(CMP|PAT)-\d{6}$/.test(id))doc.fonts.ready.then(()=>{if(location.hash==='#'+id)doc.getElementById(id)?.scrollIntoView()})
   if(p){
    title(p,marker)
    marker.append(make('h1','',p.name))

   }
   if(!id||id.startsWith('trials'))scrollTo(0,state.y[active]||0)
   return
  }
  if(!dest.path)return
  if(!isSystem(dest)&&screen&&screen.dataset.id===dest.id){
   frame=screen;frame.hidden=false;return
  }
  frame=make('iframe','vd-frame')
  frame.title=dest.name;frame.dataset.id=dest.id
  const src=new URL(dest.path)
  src.searchParams.set('embed','1')
  if(dest.id===launchId&&!isSystem(dest))for(const k of ['brand','theme','state','data','width','height','variant'])if(query.has(k))src.searchParams.set(k,query.get(k))
  if(isSystem(dest)&&state.productBrand)src.searchParams.set('brand',state.productBrand)
  if(isSystem(dest)&&state.theme)src.searchParams.set('theme',state.theme)
  src.searchParams.set('position',state.y[positionKey(dest.id,anchor)]||0)
  if(anchor)src.hash=anchor
  else if(['typography','dimensions','spacing','shape'].includes(id))src.hash=id==='typography'?'scale':id
  frame.src=src.href
  if(!isSystem(dest)){screen?.remove();screen=frame}
  body.append(frame);frames.set(frame.contentWindow,dest)
 }
 addEventListener('message',e=>{
  const page=frames.get(e.source),m=e.data
  if(!page||m?.reader!==page.id||!trusted(e.origin))return
  if(m.brand&&isSystem(page)&&window.designIdentity?.logo)e.source.postMessage({reader:page.id,mark:window.designIdentity.logo,label:window.designIdentity.name},'*')
  if(typeof m.section==='string'&&/^[\w-]+$/.test(m.section)&&isSystem(page)&&e.source===frame?.contentWindow){
   history.replaceState(history.state,'',pathFor(page)+'~'+m.section)
   remember(location.hash)
  }
  if(m.go&&get(m.go)?.path&&e.source===frame?.contentWindow){
   location.hash=pathFor(get(m.go))+(/^#[\w-]+$/.test(m.anchor)?'~'+m.anchor.slice(1):'')
  }
  if(Number.isFinite(m.y))state.y[positionKey(page.id,typeof m.tab==='string'&&/^[\w-]+$/.test(m.tab)?m.tab:'')]=m.y
  if(isSystem(page)&&frame?.contentWindow===e.source&&Object.hasOwn(window.designBrands||{},m.productBrand))state.productBrand=m.productBrand
  if(isSystem(page)&&frame?.contentWindow===e.source&&Object.hasOwn(window.designBrands?.[state.productBrand]?.themes??window.designThemes??{},m.theme))state.theme=m.theme
  persist()
 })
 addEventListener('scroll',()=>{if(!wrap.hidden){state.y[active]=scrollY;persist()}},{passive:true})
 history.scrollRestoration='manual'
 addEventListener('hashchange',route)
 if(!location.hash)history.replaceState(null,'',location.search?'#trials':/^#[\w~/-]+$/.test(state.page)?state.page:get('concept')?'#concept':'#principles')
 route()
 if(state.tree)list.scrollTop=state.tree
})()
