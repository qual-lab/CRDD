import {Splitter} from '../../Components/Splitter/Splitter.tsx'
import {useId,useRef,useState} from 'react'
import {NarrowBar,paneProps,showsPane,type Narrow} from './MainContent.tsx'
export type Display='both'|'list'|'detail'
/** Main Content / Split Pane。Base を受け継ぎ、二つの領域を左右に分ける。narrow を渡すと狭い幅の方法（Tabs・DrillDown・Stack）で見せ、領域は描いたまま見せ方だけを変える。 */
export function SplitPane({display,children,ratio,resize,narrow}:{ratio?:number;resize?:(value:number)=>void;display:Display;children:[React.ReactNode,React.ReactNode];narrow?:Narrow|undefined}){
 const [local,setLocal]=useState(50),width=ratio??local,set=resize??setLocal
 const root=useRef<HTMLDivElement>(null),panel=useId()
 // ドラッグの換算に使う長さ（境界を除いた二つの領域の幅）は、この方式が自分の配置から決める。
 const length=()=>{const el=root.current;return el?el.clientWidth-(el.querySelector<HTMLElement>(':scope>[role=separator]')?.offsetWidth??0):0}
 // 狭い幅の切替の操作は並びの前に置く。広い幅に戻しても並びと中身を作り直さない（同じ位置の要素として残す）。
 return <>{narrow&&<NarrowBar narrow={narrow} panel={panel}/>}<div ref={root} className="division" data-display={display} data-narrow={narrow?.method} style={{gridTemplateColumns:'minmax(0,'+width+'fr) var(--between) minmax(0,'+(100-width)+'fr)'}}>
  <div {...paneProps(narrow,panel,0)} hidden={narrow?!showsPane(narrow,0):display==='detail'}>{children[0]}</div>
  <Splitter label="一覧の幅" min={30} max={70} value={width} change={set} length={length} hidden={!!narrow||display!=='both'}/>
  <div {...paneProps(narrow,panel,1)} hidden={narrow?!showsPane(narrow,1):display==='list'}>{children[1]}</div>
 </div></>
}
