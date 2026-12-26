import {useState} from 'react'
import {Dialog,Button,TextField} from '@design'
/** SCR-000021 の確認ダイアログ。Dialog（CMP-000088）に Button・Text Field を入れて組み立てる（未保存の変更の破棄、削除などの取り消せない操作）。 */
type Decision={title:string;loss:string;action:string;run:()=>void}
export function useUnsavedChanges(){
 const [pending,ask]=useState<Decision>()
 function protect(dirty:boolean,next:Decision){
   if(dirty)ask(next)
   else next.run()
 }
 const dialog=pending&&<Dialog title={pending.title} cancel={()=>ask(undefined)}>
  <p>{pending.loss}</p><div className="tools">
   <Button onClick={()=>ask(undefined)}>キャンセル</Button>
   <Button variant="danger" onClick={()=>{ask(undefined);pending.run()}}>{pending.action}</Button>
  </div></Dialog>
 return {dialog,ask,protect}
}
type Request={title:string;loss:string;action:string;run:()=>void;matchName?:string}
export function useDestructiveAction(allowed:boolean){
 const [request,set]=useState<Request>(),[name,input]=useState('')
 function cancel(){set(undefined);input('')}
 function ask(next:Request){input('');set(next)}
 const enabled=allowed&&(!request?.matchName||request.matchName===name)
 const dialog=request&&<Dialog title={request.title} cancel={cancel}>
  <p>{request.loss}</p>
  {!allowed&&<p role="alert">実行権限がありません。対象を再確認してください。</p>}
  <div className="tools">
   <Button onClick={cancel}>キャンセル</Button>
   {request.matchName&&<TextField label={'対象名：'+request.matchName} value={name} set={input}/>}
   <Button variant="danger" disabled={!enabled} onClick={()=>{if(enabled){cancel();request.run()}}}>{request.action}</Button>
  </div>
 </Dialog>
 return {dialog,ask}
}
