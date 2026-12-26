import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import type {Page} from './model.ts'
import {Desk} from './desk.tsx'
import {sample,simulate} from './example.ts'
import {CrddWorkbench} from '../UI-000021/workbench.tsx'
// 起動：ブランド・外観・閲覧画面との連携・離脱の保護・実行モニターは UI-000021 の共通枠が持つ。ここでは画面固有の見本データ（URL の data）と最初の表示（state）だけを決める。
const params=new URLSearchParams(location.search)
const state=params.get('state') as Page
const initialView:Page=['tree','review','log','subs','ignore'].includes(state)?state:'tree'
/** ソース管理の本文。見本のモデルと操作を持ち、Page Header・条件・各表示の領域は Desk が組み立てる。 */
function SourceControlContent(){
 const [m,set]=useState(()=>sample(params.get('data')??'standard'))
 return <Desk initialView={initialView} model={m} execute={event=>{
  if(m.status!=='ready')return false
  set(simulate(m,event));return true
 }}/>
}
createRoot(document.getElementById('screen')!).render(<CrddWorkbench current="git"><SourceControlContent/></CrddWorkbench>)
