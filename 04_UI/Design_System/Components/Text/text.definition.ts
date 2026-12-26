import {variants} from './formats.ts'
import {bind,type Definition} from '../../Contracts/attributes.ts'

const base='Base.Typography.'
export default {
 kind:'Components',owner:'Text',
 contract:'視覚階層は書体・サイズ・標準の太さ・標準行高を Base から受ける。太さの指定は Base の太さを直接参照し、文字色・意味・選択・利用箇所固有の行高は親が持つ。',
 attributes:[
  // 標準書式：9 Variant × 4属性。太さの指定は text.css で Base を直接参照し、Variant と組み合わせた値を作らない。
  ...Object.entries(variants).flatMap(([name,{family,scale,weight}])=>{
   const target='[data-text='+name+']'
   return [
    bind(target,'Text','FontFamily','fontFamily',base+family+'.FontFamily',name),
    bind(target,'Text','FontSize','fontSize',base+scale+'.FontSize',name),
    bind(target,'Text','FontWeight','fontWeight',base+weight+'.FontWeight',name),
    bind(target,'Text','LineHeight','lineHeight',base+scale+'.LineHeight',name)
   ]
  }),
 ]
} satisfies Definition
