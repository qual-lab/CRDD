import {readFileSync,statSync} from 'node:fs'
import {resolve} from 'node:path'
import {validateIcons} from '../Design_System/metadata.ts'
import type {Identity} from './Assets/proof.ts'

export function checkBrand(brand:Identity,dir:string){
 if(!brand.name||!brand.logo||!/^[-\w]+\.(jpg|png|svg)$/.test(brand.logo)||
   !statSync(resolve(dir,brand.logo),{throwIfNoEntry:false})?.isFile())throw Error('必須のブランド素材がありません')
 validateIcons(brand.icons)
}
export function brands(root:string){
 const dir=resolve(root,'../Assets/Brand')
 const text=readFileSync(resolve(dir,'identity.js'),'utf8')
 const identity:Identity=JSON.parse(text.match(/^window.designIdentity=(.+);/m)?.[1]??'null')
 checkBrand(identity,dir)
 // 登録時の原本を改変せず、単独閲覧用の同梱素材と照合。
 const copy=resolve(root,'../Design_System/Assets/Brands/crdd')
 for(const [original,file] of [[identity.logo,'crdd.jpg'],['crdd-brand-icon-400x400.jpg','crdd-small.jpg']] as const)
  if(!readFileSync(resolve(dir,original)).equals(readFileSync(resolve(copy,file))))throw Error('ブランド原本との不一致: '+file)

 return identity
}
