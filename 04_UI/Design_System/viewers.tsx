// Viewer の見本で使う外部の操作帯。Viewer はボタンを持たないため、見本でも利用側と同じく外側で組み立てる。
import {useRef,useState,type ReactNode} from 'react'
import {Button,DiffViewer,CodeViewer,MarkdownViewer,ImageViewer,ZoomControl,TextField,Select,IconButton,Icon,ExpansionControl,Container,Text,imageZoom,type Patch,type MarkdownViewerHandle,type MarkdownViewerStatus,type ImageViewerHandle,type ZoomState,type FollowResult,type Reference,type DiffViewerHandle,type DiffViewerStatus,type DiffViewerVariant,type DiffViewerState} from '@design'
export const samplePatches=(paths:readonly string[]):Patch[]=>paths.map((path,i)=>i%2?{path,lines:[['const limit = 50','const limit = 100'],['return rows','return rows.filter(row => row.visible).slice(0, limit)'],[null,'// 非表示の項目を除いた先頭100件を返す']]}
 :{path,hunks:[{start:[3,3],lines:[['import {rows} from "./rows"','import {rows} from "./rows"'],['const limit = 50',null],[null,'const limit = 100'],['export function page() {','export function page() {']]},
  {start:[20,20],lines:[['  return rows','  return rows'],['    .slice(0, limit)','    .filter(row => row.visible)'],[null,'    .slice(0, limit) // 表示する項目を先頭から最大100件にしぼり、残りは次のページで読み込む']]}]})
const none:DiffViewerStatus={files:0,open:0,canExpand:false,canCollapse:false,previousFile:false,nextFile:false,previousChange:false,nextChange:false}
/** 差分の操作帯：左右比較・折り返し・行番号の切替、全開閉（Expansion Control）、前後のファイル・前後の変更（Icon Button の対）。 */
export function DiffBand({control,status,split,setSplit,wrap,setWrap,numbers,setNumbers,title,extra}:{control:{current:DiffViewerHandle|null};status:DiffViewerStatus;split:boolean;setSplit?:((v:boolean)=>void)|undefined;wrap:boolean;setWrap:(v:boolean)=>void;numbers?:boolean;setNumbers?:((v:boolean)=>void)|undefined;title?:ReactNode;extra?:ReactNode}){
 const move=(unit:'file'|'change',d:1|-1)=>control.current?.move(unit,d)
 return <Container direction="Vertical" width="Fill" align="Stretch" gap="L2">
  <Container width="Fill" justify="SpaceBetween" align="Center" gap="L4" wrap>{title}
   <Container gap="L4" align="Center" wrap>{setSplit&&<Button behavior="Toggle" on={split} change={setSplit}>左右比較</Button>}<Button behavior="Toggle" on={wrap} change={setWrap}>折り返し</Button>{setNumbers&&<Button behavior="Toggle" on={numbers??true} change={setNumbers}>行番号</Button>}{extra}</Container></Container>
  <Container width="Fill" justify="SpaceBetween" align="Center" gap="L4" wrap><Text variant="BodySmall">選択 {status.files} ファイル</Text>
   <Container gap="L2" align="Center" wrap><ExpansionControl label="ファイルの開閉" expand={()=>control.current?.expandAll()} collapse={()=>control.current?.collapseAll()} canExpand={status.canExpand} canCollapse={status.canCollapse}/>
    <span role="group" aria-label="ファイルの移動"><IconButton label="前のファイル" disabled={!status.previousFile} onClick={()=>move('file',-1)}><Icon variant="Small" icon="previous-file"/></IconButton><IconButton label="次のファイル" disabled={!status.nextFile} onClick={()=>move('file',1)}><Icon variant="Small" icon="next-file"/></IconButton></span>
    <span role="group" aria-label="変更の移動"><IconButton label="前の変更" disabled={!status.previousChange} onClick={()=>move('change',-1)}><Icon variant="Small" icon="previous-change"/></IconButton><IconButton label="次の変更" disabled={!status.nextChange} onClick={()=>move('change',1)}><Icon variant="Small" icon="next-change"/></IconButton></span></Container></Container>
 </Container>
}
/** 見本の差分。Variant を固定する場合は variant を渡す（左右比較の切替を出さない）。 */
export function DiffSample({files,variant,state,height=460}:{files:Patch[];variant?:DiffViewerVariant|undefined;state?:DiffViewerState|undefined;height?:number}){
 const control=useRef<DiffViewerHandle>(null),[status,report]=useState(none)
 const [split,setSplit]=useState(variant==='Split'),[wrap,setWrap]=useState(false),[numbers,setNumbers]=useState(true)
 return <div style={{height}}><DiffViewer variant={variant??(split?'Split':'Primary')} files={files} state={state} wrap={wrap} lineNumbers={numbers} control={control} status={report}
  header={<DiffBand control={control} status={status} split={split} setSplit={variant?undefined:setSplit} wrap={wrap} setWrap={setWrap} numbers={numbers} setNumbers={setNumbers} title={<strong>変更前 → 変更後</strong>}/>}/></div>
}

// Code Viewer の見本の内容。空行・タブ・日本語・長い行・未知の言語・空・取得不能を確かめる。
const ts='import {rows} from "./rows"\n\n/** 表示する項目を先頭から最大100件にしぼる。 */\nexport function page(limit: number = 100): Row[] {\n\tconst visible = rows.filter(row => row.visible)\n\treturn visible.slice(0, limit)\n}'
export const codeContents:Record<string,{code:string|null;language?:string}>={
 'TypeScript':{code:ts,language:'typescript'},
 '空行・タブ・日本語':{code:'# 手順\n\n\t1. 会場を予約する\n\n\t2. 案内状を送る（日本語と English が混在）\n\n',language:'shell'},
 '長い行':{code:'const message = "'+'会場の候補を比べ、配置図に反映してから関係者へ共有します。'.repeat(4)+'"\nconst next = 1',language:'javascript'},
 '未知の言語':{code:'IDENTIFICATION DIVISION.\nPROGRAM-ID. HELLO.\nPROCEDURE DIVISION.\n    DISPLAY "こんにちは".',language:'cobol'},
 '空':{code:''},'取得不能':{code:null}
}
/** コードの操作帯：折り返し・行番号・構文色の切替（Code Viewer は切替のボタンを持たない）。 */
export function CodeSample({content='TypeScript'}:{content?:string|undefined}){
 const [wrap,setWrap]=useState(false),[numbers,setNumbers]=useState(true),[color,setColor]=useState(true)
 const c=codeContents[content]??codeContents.TypeScript!
 return <Container direction="Vertical" align="Stretch" gap="L4"><Container gap="L4" wrap><Button behavior="Toggle" on={wrap} change={setWrap}>折り返し</Button><Button behavior="Toggle" on={numbers} change={setNumbers}>行番号</Button><Button behavior="Toggle" on={color} change={setColor}>構文色</Button></Container>
  <div style={{height:220,display:'flex',flexDirection:'column'}}><CodeViewer code={c.code} language={c.language} wrap={wrap} lineNumbers={numbers} highlight={color} height="Fill"/></div></Container>
}
// Markdown Viewer の見本の文書。相対パス・アンカー・重複見出し・明示アンカー・画像欠損・リンク切れ・権限不足・範囲外を確かめる。
const pixel='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 60"><rect width="160" height="60" fill="#005862"/><path d="M10 45L60 30 90 35 150 12" fill="none" stroke="white" stroke-width="3"/></svg>')
const doc=['# 展示会の準備','','この文書は **準備の手順** と *確認の観点* をまとめます。行内のコードは `npm run build` のように示します。','','## 目次から移動する','','- [手順](#手順) へ移動する','- [二つ目の手順](#手順-1) へ移動する（重複した見出し）','- [明示アンカー](#custom-anchor) へ移動する','- [存在しない見出し](#ない見出し)','','## 手順','','1. 会場を予約する','2. 案内状を送る','   - 送付先を確かめる','','## 手順','','| 項目 | 担当 | 件数 |','|:--|:-:|--:|','| **会場** | 山田 | 2 |','| 案内状 \\| 送付 | `佐藤` | 120 |','','<a id="custom-anchor"></a>','','### 参照','','- [同じ階層の資料](report.md)','- [上の階層の資料](../plan/schedule.md#日程)','- [リンク切れ](missing.md)','- [権限のない資料](private.md)','- [作業領域外](../../outside.md)','- [絶対パス](/etc/hosts)','','> 引用：作業領域の外は開きません。','','```ts','const limit = 100','```','','```mermaid','graph LR','受付 --> 確認 --> 公開','```','','```mermaid','sequenceDiagram','A->>B: 未対応の図','```','','![グラフ](chart.svg) ![欠けた画像](lost.png)','','<b onclick="alert(1)">HTML は原文として示す</b>','','#### 補足（H4）','','##### 注記（H5）','','###### 付記（H6）'].join('\n')
export const markdownContents:Record<string,{source:string|null;state?:'Loading'|'Error'|'Denied'}>={'標準':{source:doc},'長文':{source:doc+'\n\n'+('準備の手順を確かめます。'.repeat(8)+'\n\n').repeat(12)},'空':{source:''},'読込中':{source:null,state:'Loading'},'取得不能':{source:null,state:'Error'},'権限不足':{source:null,state:'Denied'}}
const files:Record<string,FollowResult>={'docs/report.md':'opened','plan/schedule.md':'opened','docs/private.md':'denied'}
/** 文書の操作帯：原文の切替、目次（外部）、ページ内検索と前後の一致。 */
export function MarkdownSample({content='標準'}:{content?:string|undefined}){
 const control=useRef<MarkdownViewerHandle>(null),[st,report]=useState<MarkdownViewerStatus>({toc:[],matches:0,current:0})
 const [raw,setRaw]=useState(false),[query,find]=useState(''),[opened,open]=useState(''),[section,choose]=useState('')
 const c=markdownContents[content]??markdownContents['標準']!
 const follow=(r:Reference):FollowResult=>{if(r.kind!=='file')return 'outside';const result=files[r.path]??'missing';if(result==='opened')open(r.path+(r.anchor?'#'+r.anchor:''));return result}
 return <Container direction="Vertical" align="Stretch" gap="L4">
  <Container gap="L4" align="Center" wrap><Button behavior="Toggle" on={raw} change={setRaw}>原文</Button>
   <Select variant="Compact" label="目次" value={section} options={{'':'目次',...Object.fromEntries(st.toc.map(t=>[t.id,'　'.repeat(t.level-1)+t.text]))}} set={id=>{choose(id);if(id)control.current?.jump(id)}} disabled={raw||!st.toc.length}/>
   <TextField variant="Search" label="ページ内検索" value={query} set={find}/>
   <Text variant="BodySmall">{query?st.current+' / '+st.matches+' 件':''}</Text>
   <IconButton label="前の一致" disabled={!st.matches} onClick={()=>control.current?.find(-1)}><Icon variant="Small" icon="up"/></IconButton>
   <IconButton label="次の一致" disabled={!st.matches} onClick={()=>control.current?.find(1)}><Icon variant="Small" icon="down"/></IconButton></Container>
  <div style={{height:360}}><MarkdownViewer source={c.source} state={c.state} path="docs/guide.md" raw={raw} query={query} control={control} status={report} follow={follow} image={(r)=>r.kind==='file'&&r.path==='docs/chart.svg'?pixel:null}/></div>
  {opened&&<output>開いた参照先：{opened}（見本は未接続）</output>}</Container>
}
// Image Viewer の見本の画像。横長・縦長・小さい画像・大きい画像（全体表示が 10% を下回る）・透過・欠損・未選択を確かめる。
const svg=(w:number,h:number,body:string)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>')
const grid=(w:number,h:number)=>Array.from({length:9},(_,i)=>'<text x="'+(w*(i%3)/3+w/6)+'" y="'+(h*Math.floor(i/3)/3+h/6)+'" font-size="'+Math.max(12,w/40)+'" text-anchor="middle" fill="white">'+(i+1)+'</text>').join('')
export const imageContents:Record<string,string|null>={
 '横長':svg(1200,480,'<rect width="1200" height="480" fill="#005862"/><path d="M40 400L360 300 560 340 1160 80" fill="none" stroke="white" stroke-width="8"/>'+grid(1200,480)),
 '縦長':svg(360,900,'<rect width="360" height="900" fill="#2d4f8a"/>'+grid(360,900)),
 '小さい画像':svg(120,80,'<rect width="120" height="80" fill="#7a4b00"/><circle cx="60" cy="40" r="24" fill="white"/>'),
 '大きい画像':svg(12000,6000,'<rect width="12000" height="6000" fill="#3b5d3a"/>'+grid(12000,6000)),
 '透過':svg(400,300,'<circle cx="200" cy="150" r="110" fill="#c2410c" fill-opacity="0.7"/>'),
 '欠損':'missing-image.png','未選択':null
}
/** 画像の操作帯：倍率（Zoom Control）・原寸・市松の背景の切替。 */
export function ImageSample({content='横長'}:{content?:string|undefined}){
 const control=useRef<ImageViewerHandle>(null),[z,report]=useState<ZoomState>({value:100,min:imageZoom.min,max:imageZoom.max,fit:true}),[checker,setChecker]=useState(content==='透過')
 const src=content in imageContents?imageContents[content]!:imageContents['横長']!
 return <Container direction="Vertical" align="Stretch" gap="L4">
  <Container gap="L4" align="Center" wrap><ZoomControl label="画像の表示倍率" value={z.value} min={z.min} max={z.max} change={p=>control.current?.zoomTo(p)} fit={()=>control.current?.fit()} disabled={!src}/>
   <Button behavior="Toggle" on={!z.fit&&Math.abs(z.value-100)<.5} change={()=>control.current?.actual()} disabled={!src}>原寸</Button>
   <Button behavior="Toggle" on={checker} change={setChecker}>市松の背景</Button></Container>
  <div style={{height:320}}><ImageViewer key={content} src={src} alt={content+'の見本の画像'} checker={checker} control={control} zoom={report}/></div></Container>
}
