import {input} from '../Tokens/input.ts'
export {derived,resolveDerived} from '../Tokens/derived.ts'
export type Mode='default'|'cosmos'|'holographic'|'snow'|'sky'|'lagoon'
export const names=Object.fromEntries(Object.entries(input.brands[input.defaultBrand]!.themes).map(([k,v])=>[k,v.name])) as Record<Mode,string>
export {roleNames,applies,type Role} from './roles.ts'
export type Semantic = import('./roles.ts').Role
export const modes=input.modes as Record<Mode,Partial<Record<Semantic,string>> & Record<"canvas"|"primary"|"chrome",string>>
export const shape=input.shape as Record<Mode,{panel:number;control:number}>
export const {css,brands,defaultBrand,exchange}=input
export const defaultMode=input.defaultMode as Mode
if(!Object.hasOwn(names,defaultMode))throw Error('対応外の既定テーマ')
export const mode = ():Mode=>{const id=new URLSearchParams(location.search).get('theme');return id&&Object.hasOwn(names,id)?id as Mode:defaultMode}
export const themes = Object.keys(names) as Mode[]
