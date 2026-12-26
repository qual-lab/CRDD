import type {Patch} from '@design'
/** Git の変更記号と Changed File Item の変更の種別の対応。意味の対応は画面が持ち、印と色は Changed File Item が持つ。 */
export const kinds = {A:'Added',M:'Modified',D:'Deleted',R:'Renamed','?':'Untracked','!':'Conflicted',S:'Submodule'} as const
export type Kind=keyof typeof kinds
/** 画面の差分は一つの変更範囲（start・lines）で持つ。 */
export type FileChange=Patch & {kind:Kind;partial?:boolean;lines:NonNullable<Patch['lines']>}
export type Commit={body?:string;reference?:string;parent?:string;when?:string;author?:string;id:string;title:string;files:FileChange[]}
export type Page='tree'|'review'|'log'|'subs'|'ignore'
export type Child={name:string;path:string;record:string;head:string;missing:boolean;dirty:boolean}
/** 実行モニターの行は UI-000021 の共通枠の見本データが持ち、この画面のモデルには含めない。 */
export type Model={review:FileChange[];subs:Child[];ignore:string[];standard:string[];base:string|null;source?:{branch:string;head:string;tracking:string|null};index:FileChange[];changes:FileChange[];history:Commit[];status:'ready'|'loading'|'failure'|'denied';revision:number}
export type Command={action:'stage'|'unstage'|'discard';paths:string[]}|{action:'commit';message:string;revision:number}|{action:'refresh'}
/** 画面固有のモデルと操作だけを本文に渡す。共通の状態（外観・作業領域・狭い幅）は UI-000021 の共通枠から読む。 */
export type DeskProps={initialView?:Page;model:Model;execute:(event:Command)=>boolean}
