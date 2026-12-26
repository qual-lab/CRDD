import {useState} from 'react'
import type {Display} from './SplitPane.tsx'
export function useSplitPane(narrow=false){
 const [display,show]=useState<Display>('both')
 return {display,show,view:narrow&&display==='both'?'list' as const:display,detail:display==='detail'}
}
