import {type Definition} from '../../Contracts/attributes.ts'
// Variant は収め方（Contain・Cover）。寸法・装飾は親が決めるため、Image 固有の Token は持たない。
export default {
 kind:'Components',owner:'Image',
 contract:"Variant は収め方で、Contain は全体を収め、Cover は枠を埋めて切り取る。任意の寸法で描く。代替文を必須とし、装飾（角丸・枠・背景・影・余白）は親が決める。読込失敗では領域を保って欠損の図柄を出し、親の代替表示を優先する。src を変えれば表示し直す。読み込めたら原寸を利用側へ知らせる（拡大・縮小・位置は利用側）。操作を持たない",
 attributes:[]
} satisfies Definition
