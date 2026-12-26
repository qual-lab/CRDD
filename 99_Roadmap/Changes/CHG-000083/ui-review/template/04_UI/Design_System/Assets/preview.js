// 自己完結する見本。設定は宣言した選択肢だけを読む。
const q=new URLSearchParams(location.search)
const example=document.querySelector("main.product")
const themes=window.designThemes
// 統合時の条件は親、実物だけの表示は明示値を優先し、単独閲覧の選択と混ぜない。
const standalone=window===parent&&!q.has('embed')&&q.get('mode')!=='preview'
const scope='example-axes:'+new URL(document.querySelector('[data-reader]').dataset.base,location.href).href
function initial(key,options,fallback){
 let value=q.get(key)
 if(value===null&&standalone)try{value=sessionStorage.getItem(scope+key)}catch{}
 return value!==null&&Object.hasOwn(options,value)?value:fallback
}
function selectAxis(key,value){
 if(standalone)try{sessionStorage.setItem(scope+key,value)}catch{}
 window.dispatchEvent(new CustomEvent('sample-'+key,{detail:value}))
}
const initialTheme=initial('theme',themes,'default')
const initialBrand=initial('brand',window.designBrands??{},window.defaultBrand)
const providers=window.designBrands??{}
function appearance(update){
 const brand=document.createElement('label')
 brand.append('ブランド ')
 const brands=document.createElement('select')
 for(const [key,value] of Object.entries(providers))brands.add(new Option(value.name,key))
 brands.disabled=brands.length<2
 brand.hidden=!brands.length
 if(initialBrand)brands.value=initialBrand
 brand.append(brands)
 const form=document.createElement('label')
 form.append('テーマ ')
 const select=document.createElement('select')
 for(const [key,value] of Object.entries(themes))select.add(new Option(value,key))
 select.disabled=select.length<2
 select.value=initialTheme
 function apply(){
  update(brands.value,select.value)
 }
 select.onchange=()=>{apply();selectAxis('theme',select.value)}
 brands.onchange=()=>{apply();selectAxis('brand',brands.value)}
 apply()
 form.append(select)
 return [brand,form]
}

function catalog(){
 const tools=document.createElement('div')
 tools.id='page-tools'
 const search=document.createElement('input'),count=document.createElement('output'),clear=document.createElement('button')
 search.type='search'
 search.ariaLabel=search.placeholder='名称・用途'
 clear.textContent='解除'
 const articles=[...document.querySelectorAll('.vd-example article')]
 const key='catalog-search:'+location.pathname
 try{search.value=sessionStorage.getItem(key)||''}catch{}
 function filter(){
  const term=search.value.trim().toLowerCase()
  for(const a of articles)a.hidden=!a.textContent.toLowerCase().includes(term)
  count.textContent=articles.filter(a=>!a.hidden).length+' / '+articles.length+' 件'
  clear.disabled=!search.value
  try{sessionStorage.setItem(key,search.value)}catch{}
 }
 search.oninput=filter
 clear.onclick=()=>{search.value='';filter();search.focus()}
 filter()
 const selectors=appearance((brand,theme)=>{
  for(const frame of document.querySelectorAll('article iframe')){
   const url=new URL(frame.src)
   url.searchParams.set('theme',theme)
   if(brand)url.searchParams.set('brand',brand)
   frame.src=url.href
  }
 })
 tools.append(...selectors,search,count,clear)
 document.querySelector('.vd-example').prepend(tools)
}
if(!example)catalog()
else {
 example.dataset.theme=initialTheme
 if(initialBrand)example.dataset.brand=initialBrand
 for(const name of ["variant","state","data"]){
  const values=JSON.parse(example.dataset[name+"Choices"]||"{}")
  if(Object.hasOwn(values,q.get(name)))example.dataset[name]=q.get(name)
 }
 if(q.get("mode")==="preview"){
  document.body.replaceChildren(example)
  document.body.style.margin="0"
 }else detail()
}

function detail(){
 const tools=document.createElement('div')
 tools.id='page-tools'
 const sections=[...document.querySelectorAll('.doc-section')]
 const nav=document.createElement('nav')
 nav.className='review-nav'
 nav.ariaLabel='章の移動'
 for(const section of sections){
  const button=document.createElement('button')
  button.textContent=section.querySelector('h2').textContent
  button.onclick=()=>{
   section.focus({preventScroll:true})
   section.scrollIntoView()
  }
  nav.append(button)
 }
 function current(){
  const edge=tools.getBoundingClientRect().bottom+16
  const bottom=scrollY+innerHeight>=document.documentElement.scrollHeight-1
  const index=bottom?sections.length-1:Math.max(0,sections.findLastIndex(s=>s.getBoundingClientRect().top<=edge))
  Array.from(nav.children).forEach((b,i)=>b.ariaCurrent=i===index?'location':null)
 }
 const [brand,form]=appearance((b,t)=>{
  for(const node of document.querySelectorAll('.product')){
   if(b)node.dataset.brand=b
   node.dataset.theme=t
  }
 })
 const reset=document.createElement('button')
 reset.textContent='初期状態に戻す'
 const local=document.createElement('div')
 local.className='review-controls'
 const controls=[]
 for(const key of ['variant','state']){
  const items=JSON.parse(example.dataset[key+'Choices']||'{}')
  if(!Object.keys(items).length)continue
  const label=document.createElement('label'),picker=document.createElement('select')
  label.append(key==='variant'?'密度 ':'状態 ',picker)
  for(const [id,title] of Object.entries(items))picker.add(new Option(title,id))
  picker.value=example.dataset[key]||picker.options[0].value
  const start=picker.value
  picker.onchange=()=>{example.dataset[key]=picker.value}
  controls.push(()=>{picker.value=start;picker.onchange()})
  local.append(label,' ')
 }
 reset.onclick=()=>{
  controls.forEach(reset=>reset())
  example.querySelectorAll('form').forEach(f=>{f.reset();f.dispatchEvent(new Event('change'))})
  if(example.querySelector('#pane[aria-expanded=false]'))example.querySelector('#pane').click()
  example.querySelectorAll('details').forEach(d=>d.open=false)
  example.querySelectorAll('.list-body').forEach(d=>d.scrollTop=0)
 }
 local.append(reset)
 example.parentElement.before(local)
 tools.append(nav,brand,form)
 document.querySelector('.vd-example').prepend(tools)
 const pages=window.visualPages
 const own=pages.find(p=>p.id===document.body.dataset.part)
 const uses=pages.filter(p=>p.uses.includes(own.id))
 const groups=[
  ['構成部品',pages.filter(p=>own.uses.includes(p.id))],
  ['使用している Components',uses.filter(p=>p.parent==='components')],
  ['使用している Patterns',uses.filter(p=>p.parent==='patterns')]
 ]
 for(const [label,items] of groups){
  const group=document.createElement('div'),title=document.createElement('dt'),links=document.createElement('dd')
  title.textContent=label+'（'+items.length+'）'
  if(!items.length)links.textContent='記載なし'
  for(const item of items){
   const a=document.createElement('a')
   a.href='../../'+item.path
   a.textContent=item.name+(label==='構成部品'&&item.parent==='patterns'?'（Pattern）':'')
   links.append(a)
  }
  group.append(title,links)
  document.querySelector('.relation-list').append(group)
 }
 addEventListener('scroll',current,{passive:true})
 addEventListener('resize',current)
 addEventListener('load',current)
 current()
}
