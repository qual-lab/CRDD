import type {ReactNode,MouseEvent} from 'react'
import {ListItem} from '../ListItem/ListItem.tsx'
import {Tooltip} from '../../Components/Tooltip/Tooltip.tsx'
import {textProps} from '../Text/formats.ts'
import './changed_file_item.css'
/** 作業ツリー・履歴の変更ファイルの行。List Item の Primary を使い、先頭（Leading）の変更の印・表題のファイル名・補足のフォルダー・末尾の補足だけを持つ。
 *  印の色は変更の種別ごとに持ち、Hover・選択・焦点でも変えない。種別の名前は読み上げ用の文字と説明で示す（色だけに頼らない）。行の名前は内容から作り、末尾の補足も読み上げる。
 *  詰めた行間は List Item の公開入力（lineSpacing の Tight）で渡し、名前とフォルダーの1行の省略は自身の要素で持つ（List Item の内部の要素を指定しない）。 */
export const changeKinds={
 Added:['A','追加'],Modified:['M','変更'],Deleted:['D','削除'],Renamed:['R','名前変更'],
 Untracked:['?','未追跡'],Conflicted:['!','競合'],Submodule:['S','サブモジュール'],Unknown:['—','種別不明']
} as const
export type ChangeKind=keyof typeof changeKinds
/** フォルダーが3階層を超え、30文字を超えるときは、先頭と末尾の階層だけを残す（例：src/…/view/）。 */
export function folder(path:string){
 const dir=path.slice(0,path.lastIndexOf('/')+1),parts=dir.split('/').filter(Boolean)
 return !dir?'./':parts.length>3&&dir.length>30?parts[0]+'/…/'+parts.at(-1)+'/':dir
}
/** lines は追加・削除した行数。Diff Viewer の件数と同じ書式（+n −n）と同じ色の元（成功・異常の機能色）で末尾に示す。trailing はその後ろに置く。 */
export function ChangedFileItem({kind,path,lines,trailing,selected,select,disabled,state}:{kind:ChangeKind;path:string;lines?:{added:number;removed:number}|undefined;trailing?:ReactNode;
 selected:boolean;select:(event:MouseEvent<HTMLButtonElement>)=>void;disabled?:boolean|undefined;state?:'hover'|'press'|'focus'|undefined}){
 const [mark,name]=changeKinds[kind]??changeKinds.Unknown
 return <ListItem className="changed-file" lineSpacing="Tight" title={<span className="changed-file-name">{path.split('/').at(-1)!}</span>} supporting={<span className="changed-file-folder">{folder(path)}</span>}
  leading={<><Tooltip label={name}>{tip=><span {...tip} {...textProps({variant:'MonoMedium',weight:'Bold'})} className="changed-file-status" data-status={kind.toLowerCase()} aria-hidden="true">{mark}{kind==='Conflicted'?' 競合':''}</span>}</Tooltip><span className="visually-hidden">{name}</span></>}
  trailing={lines||trailing!==undefined?<>{lines&&<span className="changed-file-lines"><span {...textProps({variant:'BodySmall'})} className="changed-file-increase">+{lines.added}</span> <span {...textProps({variant:'BodySmall'})} className="changed-file-decrease">−{lines.removed}</span></span>}{trailing}</>:undefined} selected={selected} select={select} disabled={disabled} state={state}/>
}
