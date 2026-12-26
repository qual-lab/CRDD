import {textProps} from '../Text/formats.ts'
import {span,type Window} from '../TimelineMarker/TimelineMarker.tsx'
import './timeline_bar.css'
/** 開始と終了がある期間の帯。位置は時間の領域に対する割合（0〜1）、window は見えている範囲。
 *  見える範囲の外へ続く端は矢じりで示し、全体が外にあるときは帯を描かず、向きと元の日付を文字で示す。
 *  帯は種類（label。例：期間）と日付の文字を読み上げ名に持つ（label を渡しても日付を残す）。開始と終了が同じ日でも最小の幅で描き、幅を負にしない。日付の文字は利用側が渡す。 */
export function TimelineBar({start,end,window=[0,1],startText,endText,label}:{start:number;end:number;window?:Window|undefined;startText:string;endText:string;label?:string|undefined}){
 const s=Math.min(start,end),e=Math.max(start,end),[a,b]=window
 if(e<a)return <span {...textProps({variant:'BodySmall'})} className="timeline-outside" data-side="before" style={span(a,a)} title={label}>← {label?label+' ':''}{endText}</span>
 if(s>b)return <span {...textProps({variant:'BodySmall'})} className="timeline-outside" data-side="after" style={span(b,b)} title={label}>{label?label+' ':''}{startText} →</span>
 const left=Math.max(s,a),right=Math.min(e,b)
 return <span className="timeline-bar" data-before={s<a} data-after={e>b} style={span(left,right)} title={(label?label+' ':'')+startText+' – '+endText} role="img" aria-label={(label?label+' ':'')+startText+' – '+endText}/>
}
