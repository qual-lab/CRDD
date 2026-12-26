import {useId,useLayoutEffect,useRef,useState} from 'react'
import {Splitter} from '../../Components/Splitter/Splitter.tsx'
import type {Display} from './SplitPane.tsx'
import {NarrowBar,paneProps,showsPane,type Narrow} from './MainContent.tsx'
/** Main Content / Three Pane。Split Pane を受け継ぐ。領域を三つにし、境界を二つ持つ。狭い幅は narrow（通常は DrillDown を二段重ね、一覧→中間→詳細と一段ずつ進み戻る）か、旧来の phone（0〜2 の段階）で見せる。
 *  phone の段階を利用側の Tabs で切り替える場合は、Tabs の panel（項目 i → panel+'-'+i）と同じ接頭辞を panel に渡し、各領域を tabpanel にする。 */
export function ThreePane({display,hideFirst=false,phone,narrow,panel:outer,children,memory}:{panel?:string|undefined;memory?:{current:[number,number,number[]]|null};display:Display;hideFirst?:boolean;phone?:number|undefined;narrow?:Narrow|undefined;children:[React.ReactNode,React.ReactNode,React.ReactNode]}){
 const [a,left]=useState(memory?.current?.[0]??24),[b,middle]=useState(memory?.current?.[1]??28),[two,change]=useState(memory?.current?.[2]??[46,38])
 useLayoutEffect(()=>{if(memory)memory.current=[a,b,two]},[a,b,two,memory])
 const first=narrow?showsPane(narrow,0):phone!==undefined?phone===0:!hideFirst&&display!=='detail'
 const second=narrow?showsPane(narrow,1):phone!==undefined?phone===1:display!=='detail'
 const third=narrow?showsPane(narrow,2):phone!==undefined?phone===2:display!=='list'
 // 狭い幅は一列に並べる（Stack は縦に積む）。
 const one=!!narrow
 const all=!one&&first&&second&&third
 const root=useRef<HTMLDivElement>(null),own=useId(),panel=outer??own
 const pane=(i:number)=>outer&&phone!==undefined?{role:'tabpanel',id:outer+'-'+i,'aria-labelledby':outer+'-'+i+'-tab-'+i}:paneProps(narrow,panel,i)
 const [available,measure]=useState(0)
 useLayoutEffect(()=>{
   const el=root.current!
   function sync(){
     const gutter=el.querySelector<HTMLElement>('[role=separator]:not([hidden])')?.offsetWidth??0
     measure(Math.max(0,el.clientWidth-gutter*(all?2:1)))
   }
   sync()
   const observer=new ResizeObserver(sync)
   observer.observe(el)
   return ()=>observer.disconnect()
 },[all,first,second,third])
 // 狭い見本は横にスクロールさせ、中央の選択操作と件数を隠さない。
 const multi=!one&&second&&(first||third)
 const minFiles=first?276:280
 const floor=multi?Math.ceil(minFiles/(all ? 0.60 : 0.75))+(all?2:1)*20:0
 const minB=available?Math.min(all?60:75,Math.ceil(minFiles*100/available)):28
 const A=Math.min(a,100-minB-22)
 const B=Math.max(minB,Math.min(b,100-A-22))
 const n=first?Math.min(two[0]!,100-minB):Math.max(minB,two[1]!)
 const cols=all?[A,B,100-A-B]:multi?[n,100-n]:[100]
 return <div className="three-frame">{narrow&&<NarrowBar narrow={narrow} panel={panel}/>}<div ref={root} className="division three" data-narrow={narrow?.method} style={{minWidth:floor,gridTemplateColumns:cols.map(x=>'minmax(0,'+x+'fr)').join(' var(--between) ')}}>
 <div {...pane(0)} hidden={!first}>{children[0]}</div>
 <Splitter label="履歴の幅" value={all?A:n} min={18} max={all?100-B-22:100-minB} change={v=>all?left(v):change([v,two[1]!])} length={()=>available} hidden={one||!first||!second}/>
 <div {...pane(1)} hidden={!second}>{children[1]}</div>
 <Splitter label="変更ファイルの幅" value={all?B:n} min={minB} max={all?100-A-22:75} change={v=>all?middle(v):change([two[0]!,v])} length={()=>available} hidden={one||!second||!third}/>
 <div {...pane(2)} hidden={!third}>{children[2]}</div></div></div>
}
