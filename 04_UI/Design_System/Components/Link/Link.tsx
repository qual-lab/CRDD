import {textProps,type Variant as TextVariant,type Weight as TextWeight} from '../Text/formats.ts'
import {Icon} from '../Icon/Icon.tsx'
import {Tooltip} from '../../Components/Tooltip/Tooltip.tsx'
import type {IconKey} from '../../Assets/Icons/symbols.ts'
import type {MouseEvent,ReactNode} from 'react'
// 遷移だけを担う。ダイアログ・展開・編集の開始は Button、別タブへの複製は Icon Button を使う。
// 内部の参照は同じタブ、外部は別タブで開く。
const valid=(href:string)=>/^(https?:\/\/|#|\.\.?\/|[\w-]+(?:[/.]|$))/i.test(href)&&!/[\x00-\x1f\\]/.test(href)
const block=(e:MouseEvent)=>e.preventDefault()
/** onClick は画面内で開く遷移（文書内の見出し・同じリポジトリのファイル）に使い、ブラウザーの遷移を止めてよい。文字を持たない図柄だけのリンクは、読み上げる名前（label）を必須にする。textVariant・weight は文字の書式で、Link の Variant（Primary）とは別。 */
type Content={children:ReactNode;icon?:IconKey|undefined;label?:undefined}|{children?:undefined;icon:IconKey;label:string}
export function Link({href,children,icon,label:name,external=false,disabled=false,reason,textVariant:variant='BodyMedium',weight='Medium',onClick}:Content&{onClick?:((e:MouseEvent<HTMLAnchorElement>)=>void)|undefined;href:string;external?:boolean;disabled?:boolean;reason?:string|undefined;textVariant?:TextVariant;weight?:TextWeight}){
 const content=<>{icon&&<Icon variant="XSmall" icon={icon}/>}{children??<span className="visually-hidden">{name}</span>}</>
 // URL の検査で拒否した参照は Invalid とする。元の名前を残して灰色にし、警告の図柄を添え、理由は Tooltip で示す。移動先は持たず、文字の選択・コピーは妨げない。
 if(!valid(href))return <Tooltip label="参照先を確認できません" description>{events=><span {...textProps({variant,weight})} {...events} className="ref-link" aria-invalid="true" tabIndex={0}>{content}<Icon variant="XSmall" icon="warning"/></span>}</Tooltip>
 const label=external?'（別タブで開く）':''
 // 無効は Tab で通過し、クリック・Enter でも移動しない。理由は無効な操作に焦点を置かずに読めるよう、隣に文字で示す。
 if(disabled)return <><a {...textProps({variant,weight})} className="ref-link" aria-disabled="true" role="link" onClick={block}>{content}{label&&<span className="visually-hidden">{label}</span>}</a>{reason&&<small className="ref-reason">（{reason}）</small>}</>
 return <a {...textProps({variant,weight})} className="ref-link" href={href} onClick={onClick} target={external?'_blank':undefined} rel={external?'noopener noreferrer':undefined}>{content}{label&&<span className="visually-hidden">{label}</span>}</a>
}
