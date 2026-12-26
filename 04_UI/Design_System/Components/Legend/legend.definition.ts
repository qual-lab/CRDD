import {bind,type Definition} from '../../Contracts/attributes.ts'
export default {
 kind:'Components',owner:'Legend',
 contract:"凡例の並び。Primary（横に並べて折り返す）／Vertical（縦）／Spread（両端に広げる）。項目は Legend Item。図とは独立し、系列の型に依存しない。一つの凡例を複数の図で共有できる",
 variants:{"Primary":".legend[data-variant=Primary]","Vertical":".legend[data-variant=Vertical]","Spread":".legend[data-variant=Spread]"},
 attributes:[
  bind(".legend","Container","Gap","gap","space.tight-gap",['Primary','Vertical','Spread'])
 ]
} satisfies Definition
