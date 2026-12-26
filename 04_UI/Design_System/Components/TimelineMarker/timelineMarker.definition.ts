import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'TimelineMarker',
 contract:"Primary は期限だけの点、Milestone は節目の菱形。見える範囲の外では向きと元の日付を文字で示し、日付がないときは偽の印を描かない。選択と焦点は行が持つ",
 variants:{"Primary":".timeline-marker[data-variant=Primary]","Milestone":".timeline-marker[data-variant=Milestone]"},
 attributes:[
  bind(".timeline-marker","Mark","Color","backgroundColor","Base.Accent.Default.Color",["Primary","Milestone"]),
  bind(".timeline-marker","Mark","Width","--timeline-mark","size.timeline-mark",["Primary","Milestone"])
 ]
} satisfies Definition
