import type {ExecutionRun} from '@design'
/** UI-000021 の共通枠の見本データ。実行モニターの行と状態は、画面の見本と同じ入力源（URL の data）から決める。
 *  画面（SCR）の見本データ（例：ソース管理の変更・履歴）は各 SCR が持ち、ここから参照しない。 */
export type MonitorSource={status:'Ready';runs:ExecutionRun[]}|{status:'Loading'}|{status:'Failure'}|{status:'Denied'}
export function monitorSample(data:string):MonitorSource{
 if(data==='loading')return {status:'Loading'}
 if(data==='failure')return {status:'Failure'}
 if(data==='denied')return {status:'Denied'}
 const many=data==='busy'||data==='load'
 if(data!=='standard'&&!many)return {status:'Ready',runs:[]}
 // 作業領域は表示中の ui-perf とメイン。表示用の ID は正式な形（TSK-・ATM-）にし、内部のキーと分ける。
 const runs=['差分の初期描画を短縮','権限照合','表示検証','委任範囲の確認','配布物照合','手順の検証','公開前の回帰テスト','導入手順のリンクを検査'].map((title,i):ExecutionRun=>{const task=[184,223,224,225,231,232,204,205][i]!,attempt=i%3+1
  return {key:'run-'+task,workspace:i<4?'ui-perf':'main',task:{key:'task-'+task,display:'TSK-000'+task},attempt:{key:'attempt-'+task+'-'+attempt,display:'ATM-00000'+attempt},title,state:i===0||i===3?'Waiting':'Running',
   ai:i%2?'Codex':'Claude',phase:i===0||i===3?'レビュー':['編集','是正','編集','レビュー'][i%4]!,elapsed:(6+i*5)+'分'}})
 return {status:'Ready',runs}
}
