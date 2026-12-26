import {textProps} from '../Text/formats.ts'
import {Fragment,useState,type SyntheticEvent} from 'react'
import {IconButton} from '../IconButton/IconButton.tsx'
import {Icon} from '../Icon/Icon.tsx'
import {usePressable} from '../../Contracts/pressable.ts'
// 単一の ID は途中で折り返さない。複数の ID を区切った値は区切りの後でだけ折り返す。
const separators=/(\s*[／/→>,、]\s*)/
// コピー操作は親の選択・遷移へ伝えない。
const isolate=(e:SyntheticEvent)=>{e.stopPropagation();e.preventDefault()}
/** Primary は表示だけ、Copyable はコピーの Icon Button を加えてコピー機能を持つ。
 *  押せる面（選べる Card・押せる行）の中では、Copyable でもコピーを出さず表示だけにする（操作を入れ子にしない）。 */
export function Identifier({value,variant='Primary',copyValue=value}:{value:string;variant?:'Primary'|'Copyable';copyValue?:string}){
 const inside=usePressable(),copy=variant==='Copyable'&&!inside
 const [result,set]=useState<{id:string;ok:boolean}>()
 async function run(e:SyntheticEvent){isolate(e);try{await navigator.clipboard.writeText(copyValue);set({id:copyValue,ok:true})}catch{set({id:copyValue,ok:false})}}
 const parts=value.split(separators)
 return <><code {...textProps({variant:'MonoSmall'})} dir="ltr" className="identifier" data-variant={variant}>{parts.length>1?parts.map((p,i)=>i%2?<Fragment key={i}>{p}<wbr/></Fragment>:<span key={i} className="identifier-part">{p}</span>):value}</code>{copy&&<><IconButton label={copyValue+' をコピー'} onClick={run} onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation()}}><Icon variant="XSmall" icon="copy-id"/></IconButton>{result?.id===copyValue&&<small role="status" onClick={e=>e.stopPropagation()}>{result.ok?'コピーしました':<>手動でコピー<input readOnly aria-label="コピーするID" value={copyValue} onFocus={e=>e.target.select()}/></>}</small>}</>}</>
}
