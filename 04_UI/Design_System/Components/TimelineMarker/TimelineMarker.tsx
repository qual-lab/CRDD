import {textProps} from '../Text/formats.ts'
import './timeline_marker.css'
/** 見えている範囲（時間の領域に対する割合）。 */
export type Window=readonly [number,number]
/** 割合の区間を left・width の style にする。 */
export const span=(a:number,b:number)=>({left:a*100+'%',width:Math.max(0,b-a)*100+'%'})
/** 一日だけの印。Primary は期限の点、Milestone は節目の菱形。見える範囲の外では印を描かず、向きと元の日付を文字で示す。
 *  印は種類（label。例：期限・節目）と日付の文字を読み上げ名に持つ。日付がない作業には偽の印を描かない（Timeline が未設定の文字を出す）。選択と焦点は行が持つ。 */
export function TimelineMarker({at,variant='Primary',window=[0,1],dateText,label}:{at:number;variant?:'Primary'|'Milestone';window?:Window|undefined;dateText:string;label?:string|undefined}){
 const [a,b]=window
 if(at<a)return <span {...textProps({variant:'BodySmall'})} className="timeline-outside" data-side="before" style={span(a,a)} title={label}>← {label?label+' ':''}{dateText}</span>
 if(at>b)return <span {...textProps({variant:'BodySmall'})} className="timeline-outside" data-side="after" style={span(b,b)} title={label}>{label?label+' ':''}{dateText} →</span>
 return <span className="timeline-marker" data-variant={variant} style={{left:at*100+'%'}} title={(label?label+' ':'')+dateText} role="img" aria-label={(label?label+' ':'')+dateText}/>
}
