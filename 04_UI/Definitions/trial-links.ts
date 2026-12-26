import {readFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'

type Trial={id:string;plans:{id:string;entry:string}[];references?:Record<string,string>}
export function validateTrials(root:string,units:{id:string;trial:boolean}[],trials:Trial[]){
 const missing=new Set(units.filter(u=>u.trial).map(u=>u.id))
 for(const trial of trials){
  if(!missing.delete(trial.id))throw Error('試行の重複または所属不明: '+trial.id)
  const plans=new Set<string>()
  for(const plan of trial.plans){
   if(!plan.id||plans.has(plan.id))throw Error('案の重複または未指定: '+trial.id)
   plans.add(plan.id)
   if(!plan.entry.startsWith('Definitions/'+trial.id+'/Trials/')||!/^([\w-]+\/)+[\w-]+\.html$/.test(plan.entry)||!existsSync(resolve(root,'..',plan.entry)))
    throw Error('試行参照の不一致: '+trial.id)
  }
  for(const link of Object.values(trial.references??{})){
   const [page,anchor]=link.split('#')
   if(!page||!/^([\w-]+\/)*[\w-]+\.html(#[\w-]+)?$/.test(link))throw Error('相対参照が不正: '+link)
   const target=resolve(root,'../Design_System',page)
   if(!existsSync(target)||(anchor&&!readFileSync(target,'utf8').includes('id="'+anchor+'"')))
    throw Error('設計参照が不明: '+link)
  }
 }
 if(missing.size)throw Error('試行の未登録: '+[...missing].join(', '))
}
