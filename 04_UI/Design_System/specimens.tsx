import {useId,useRef,useLayoutEffect,useState,type ReactNode} from 'react'
import {RadioGroup,SegmentedControl,Button,Text,textProps,textVariants,textWeights,textFamilies,type TextVariant,type TextWeight,Badge,badgeVariants,badgeStates,type BadgeVariant,type BadgeState,TextCount,TextField,TextArea,Dialog,Tooltip,IconButton,Checkbox,Avatar,Icon,Link,StateView,ExpansionControl,ZoomControl,Indicator,indicatorMeanings,SinglePane,Select,Identifier,Accordion,DateField,Container,Splitter,type AccordionHandle,type Alignment,type Justify,type Direction,type SpaceValue,type ScrollAxis,type ScrollVisibility} from '@design'
import {CodeSample,MarkdownSample,ImageSample,codeContents,markdownContents,imageContents} from './viewers.tsx'
import type {Key} from './catalog.ts'
import {reading} from './reading.ts'
import {ListItemPreview,ListPreview,ChangedFilePreview,CommitPreview,AttentionPreview,stateSample,stateForms,stateLabels,stateKinds,listScenes,listSample,tableScenes,tableSample,kindList,kindLabel,dues,attentionSample,commitSample,fileSample,itemCell} from './collections.tsx'
import {VariantsAndStates,defined,stateOrder,type Comparison as Plan} from './variants.tsx'
import {monitorCell,monitorSamples} from './examples.tsx'
import {structureKeys,structureOptions,structurePlan,StructurePreview,treeItemCell,dependencyNodeCell,marker} from './structures.tsx'
import {FormField,FormGroup,CheckboxGroup,Breadcrumb} from '@design'
import {Menu,MenuItem,ListMultiSelection,SplitButton,TabsAnchor,Tabs,Divider,RadioButton,AccordionItem,FunctionBar,Image,BrandImage,iconVariants,avatarVariants,imageVariants,type IconVariant,type AvatarVariant,type ImageVariant} from '@design'
// 見本の画像。形の比較に使う架空の図。
const picture=(w:number,h:number)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'"><rect width="'+w+'" height="'+h+'" fill="#005862"/><circle cx="'+w/2+'" cy="'+h/2+'" r="'+Math.min(w,h)/3+'" fill="#46d2ff"/></svg>')
const shapes:Record<string,string>={横長:picture(160,90),正方形:picture(100,100),縦長:picture(90,160),読込失敗:'data:image/png;base64,AAAA'}
// 人物画像の見本。架空の人物の肩から上のオリジナル図で、小さくても顔・髪・肩の輪郭と切り抜きが分かるようにする。製品の既定画像・ブランド素材には使わない。
const portrait='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#cfe3ee"/><path d="M8 64c2-13 12-19 24-19s22 6 24 19z" fill="#2f6f8f"/><path d="M26 40h12v8c-2 3-10 3-12 0z" fill="#e8b48f"/><ellipse cx="32" cy="28" rx="11" ry="13" fill="#f2c4a0"/><path d="M20 29c-2-13 6-19 13-19 9 0 14 7 12 18-2-5-5-8-9-9-4 3-10 5-16 10z" fill="#3a2a22"/><circle cx="28" cy="29" r="1.4" fill="#3a2a22"/><circle cx="36" cy="29" r="1.4" fill="#3a2a22"/><path d="M29 35c2 1.6 4 1.6 6 0" stroke="#b5654a" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>')
const longAlt='第3四半期の来場者数と問い合わせの件数を週ごとに比べた図。前四半期より問い合わせが減っている。'

export const appearance={secondary:'Secondary',primary:'Primary',danger:'Danger'}
const meaningNames:Record<BadgeState,string>={Neutral:'通常',Accent:'注目',Success:'成功',Warning:'注意',Error:'異常',Muted:'補足'}
const avail=['操作可','無効'],edit=['入力可','エラー','読取専用','無効']
const variantNames=Object.keys(textVariants) as TextVariant[]
const weightLabel:Record<TextWeight,string>={Regular:'Regular 400',Medium:'Medium 500',Semibold:'Semibold 600',Bold:'Bold 700'}
const standard='標準'
const weightOf=(w:string|undefined)=>(textWeights as readonly string[]).includes(w??'')?w as TextWeight:undefined
const leadingChoices=['既定','上書き例']
export const scenarios:Partial<Record<Key,[string,string,string]>>={
 TitleBar:['施設','本館','長い名前'],PageHeader:['更新回数','0 回','10 回'],ToolBar:['変更件数','0 件','10 件'],
 FunctionBar:['現在地','概要','資料']
}
const optionSets:Partial<Record<Key,Record<string,string[]>>>={
 Application:{Variant:['Base','Workbench'],初期表示:['資料','連絡']},RadioGroup:{状況:['未選択','選択済み','無効候補','候補消失']},CheckboxGroup:{状況:['未選択','複数選択','無効項目混在','検証エラー']},
 FormField:{状態:['通常','エラー','無効'],構成:['任意','必須']},FormGroup:{Variant:['Vertical','Horizontal']},
 MenuItem:{初期選択:['なし','あり']},List:{Variant:['Primary','Section'],選択方式:['単一','複数','選択なし'],表示:['通常','データなし','絞り込みで0件']},Table:{表示:['通常','データなし','絞り込みで0件']},
 DiffViewer:{表示:['複数','単一','未選択','差分なし','取得不能']},ExecutionMonitor:{表示例:['通常','実行中のみ','判断待ちのみ','0件','取得中','取得不能','閲覧範囲外']},
 Button:{Variant:[...Object.values(appearance),'Toggle'],操作:avail,選択:['OFF','ON']},
 Text:{Variant:variantNames,Weight:[standard,...textWeights],行間:leadingChoices,内容:['和文','英数字','長文','件数','コード']},
 Badge:{外観:[...badgeVariants],意味:badgeStates.map(k=>meaningNames[k])},
 TextField:{Variant:['Primary','Search'],状態:edit},TextArea:{内容:['本文','JSON'],状態:edit},FilterBar:{対象:['一覧全体','列内']},
 IconButton:{中身:['Icon','Avatar'],動作:['Action','Toggle'],操作:avail},Checkbox:{操作:avail,選択:['OFF','ON']},
 Avatar:{Variant:[...avatarVariants],表示:['頭文字（英数）','頭文字（日本語）','画像','画像の読込失敗','名前なし']},Icon:{Variant:[...iconVariants],図柄:['更新','鍵','検索','ブランド']},
 Image:{Variant:['Contain','Cover'],形:Object.keys(shapes),代替文:['短文','長文']},Link:{移動先:['ページ内','別タブ','不正なURL'],内容:['文字','図柄と文字','図柄'],操作:avail},
 Identifier:{Variant:['Primary','Copyable']},Indicator:{意味:[...indicatorMeanings],置き場所:['TopStart','TopEnd'],表示:['あり','なし']},ExpansionControl:{Variant:['Primary','Item'],状況:['両方押せる','すべて展開済み','すべて折り畳み済み','対象なし']},ZoomControl:{状況:['標準','下限','上限','段の間','無効']},CodeViewer:{内容:Object.keys(codeContents)},MarkdownViewer:{内容:Object.keys(markdownContents)},ImageViewer:{画像:Object.keys(imageContents)},StateView:{状態:stateKinds.map(k=>stateLabels[k]),構成:[...stateForms]},ChangedFileItem:{種別:kindList.map(kindLabel)},
 Accordion:{Mode:['Multiple','Single'],開閉の操作:['Header','Icon']},AccordionItem:{開閉の操作:['Header','Icon'],初期表示:['閉じる','開く'],無効:['なし','あり']},
 Select:{Variant:['Primary','Compact','Plain'],操作:avail},DateField:{Variant:['Date','DateTime'],状態:edit},ListItem:{Variant:['Primary','Compact','Detailed','Base']},
 Splitter:{Variant:['Vertical','Horizontal']},
 // 既定は Variant ごとの既定（向き・揃え・間隔・余白）。見出しと下部を付けると、本文だけがスクロールする。
 Container:{Variant:['Primary','Card','Panel'],見出しと下部:['なし','あり'],本文の量:['少ない','多い'],Direction:['既定','Horizontal','Vertical'],Alignment:['既定','Start','Center','End','Stretch','Baseline'],Justify:['既定','Start','Center','End','SpaceBetween'],Wrap:['OFF','ON'],Gap:['既定','None','L2','L4','L8'],Padding:['既定','None','L2','L4','L8']},
 ScrollBar:{方向:['Vertical','Horizontal','Both'],表示:['Auto','Always','Hidden']},Divider:{Variant:['Horizontal','Vertical'],Length:['Fill','Fixed']},
 SplitButton:{初期選択:['OFF','ON'],無効:['なし','左','右']},
 SegmentedControl:{Variant:['Primary','Compact'],候補:['すべて有効','一つ無効']},
 RadioButton:{操作:avail},
 ...structureOptions
}
export type Settings=Record<string,string>
/** Main Content の Variant ごとの選択肢。Base は狭い幅の方法、Single Pane は配置、Split Pane は初期表示と狭い幅の方法、Three Pane は表示と狭い幅（DrillDown の二段重ね）。 */
const mainContent:Record<string,Record<string,string[]>>={
 Base:{画面全体の条件:['あり','なし'],狭い幅の方法:['Tabs','DrillDown','Stack']},SinglePane:{配置:['全幅','幅制限']},
 SplitPane:{初期表示:['分割','一覧のみ','詳細のみ'],狭い幅の方法:['なし','Tabs','DrillDown','Stack']},ThreePane:{表示:['3列','履歴なし'],狭い幅の方法:['なし','DrillDown']}
}
export const mainContentVariants=Object.keys(mainContent)
export function options(key:Key,c:Settings){
 if(key==='MainContent'){const v=mainContentVariants.includes(c.Variant??'')?c.Variant!:'Base';return [['Variant',mainContentVariants],...Object.entries(mainContent[v]!)] as [string,string[]][]}
 const pair=scenarios[key]
 if(pair)return [[pair[0],pair.slice(1)]] as [string,string[]][]
 return Object.entries(optionSets[key]??{}).map(([k,v])=>[k,v] as [string,string[]]).filter(([k])=>!(key==='Button'&&k==='選択'&&c.Variant!=='Toggle'||key==='Badge'&&k==='意味'&&c.外観!=='Dot'))
}
export function defaults(key:Key){
 const first=Object.fromEntries(options(key,{Variant:key==='MainContent'?'Base':'Toggle',動作:'Toggle',外観:'Dot'}).map(([k,v])=>[k,v[0]!])) as Settings
 // Preview は部品の実際の既定値から始める。Text の既定は BodyLarge。
 return key==='Text'?{...first,Variant:'BodyLarge'}:first
}
const caption='月次報告を確認する'
const words=(k:string,content?:string)=>content==='英数字'?'Spring Expo 2026':content==='長文'?'月次報告の内容と前回からの変更点を確認し、次の会議までに担当者へ結果を共有します。'.repeat(2):content==='件数'?'128 件':content==='コード'||k==='MonoMedium'?'const total = 128':k==='MonoSmall'?'ITEM-000184':k==='DisplayLarge'?'展示会':caption
const variant=(v:string|undefined)=>(Object.keys(appearance) as (keyof typeof appearance)[]).find(k=>appearance[k]===v)??'secondary'
export function Specimen({item,c,update,focus=false,fallback}:{item:Key;c:Settings;update:(value:Settings)=>void;focus?:boolean;fallback:()=>ReactNode}){
 const [n,count]=useState(0),[open,toggle]=useState(false),[q,type]=useState(c.状態==='エラー'?'':'月次報告')
 const disabled=c.操作==='無効',on=c.選択==='ON',change=(v:boolean)=>update({...c,選択:v?'ON':'OFF'})
 const input={value:q,set:type,disabled:c.状態==='無効',readOnly:c.状態==='読取専用','aria-invalid':c.状態==='エラー'||undefined}
 if(structureKeys.has(item))return <StructurePreview item={item} c={c}/>
 switch(item){
 case 'Button':{
  const common={variant:variant(c.Variant),disabled,'data-state':focus?'focus':undefined}
  return c.Variant==='Toggle'?<Button {...common} behavior="Toggle" on={on} change={change}>折り返し</Button>:<><Button {...common} onClick={()=>count(n+1)}>{c.Variant==='Danger'?'変更を破棄':'保存'}</Button>{n>0&&<output>実行 {n} 回</output>}</>}
 case 'Text':{const v=(c.Variant??'BodyLarge') as TextVariant,props=textProps({variant:v,weight:weightOf(c.Weight)})
  // 上書き例は Viewer 内の見本だけ。製品では親の Part が Semantic の行高で上書きする。
  return <span {...props} style={c.行間==='上書き例'?{lineHeight:1.85}:undefined}>{words(v,c.内容)}</span>}
 case 'Badge':return <Badge variant={(badgeVariants as readonly string[]).includes(c.外観??'')?c.外観 as BadgeVariant:'Outlined'} state={badgeStates.find(k=>meaningNames[k]===c.意味)??'Neutral'}>確認状況</Badge>
 case 'TextField':return <><TextField {...input} label={c.Variant==='Search'?'資料を検索':'件名'} variant={c.Variant==='Search'?'Search':'Primary'}/>{input['aria-invalid']&&<span role="alert">入力内容を確認してください。</span>}</>
 case 'TextArea':return c.内容==='JSON'?<TextArea {...input} code rows={6} label="設定（JSON）" value={q==='月次報告'?settingsJson:q}/>:<TextArea {...input} label="本文"/>
 case 'Dialog':return <><Button onClick={()=>toggle(true)}>詳細を開く</Button>{open&&<Dialog title="資料の詳細" cancel={()=>toggle(false)}><TextField label="件名" value={q} set={type}/><Button onClick={()=>toggle(false)}>閉じる</Button></Dialog>}</>
 case 'Tooltip':return <div className="tools"><Tooltip label="最新の集計を取得します" description>{tip=><Button {...tip} onClick={()=>count(n+1)}>再集計 {n||''}</Button>}</Tooltip><IconButton label="再集計" onClick={()=>count(n+1)}><Icon variant="Small" icon="refresh"/></IconButton></div>
 case 'MainContent':if(c.Variant!=='SinglePane')return fallback();return <SinglePane limit={c.配置==='幅制限'}><TextField label="資料名" value={q} set={type}/></SinglePane>
 case 'Checkbox':return <Checkbox label="完了分を含める" checked={on} change={change} disabled={disabled}/>
 case 'Avatar':{const v=c.Variant as AvatarVariant,shown=c.表示
  return <Avatar variant={v} initials={shown==='頭文字（日本語）'?'山田':shown==='名前なし'?'':'YN'} src={shown==='画像'?portrait:shown==='画像の読込失敗'?shapes.読込失敗:undefined} label={shown==='名前なし'?'名前未設定':shown==='頭文字（日本語）'?'山田 直':'Yuki Nakamura'}/>}
 case 'Icon':{const v=c.Variant as IconVariant
  return c.図柄==='ブランド'?<BrandImage variant={v}/>:<Icon variant={v} icon={c.図柄==='更新'?'refresh':c.図柄==='鍵'?'lock':'search'} label={c.図柄!}/>}
 case 'Image':return <span style={{display:'inline-block',width:240,height:160,outline:'1px dashed var(--edge)'}}><Image variant={c.Variant as ImageVariant} src={shapes[c.形!]!} alt={c.代替文==='長文'?longAlt:'来場者数の推移'} width="100%" height="100%"/></span>
 case 'IconButton':{const content=c.中身==='Avatar'?<Avatar variant="Medium" initials="YK"/>:<Icon variant="Small" icon="refresh"/>,name=c.中身==='Avatar'?'プロフィール':c.動作==='Toggle'?'自動更新':'更新'
  return c.動作==='Toggle'?<IconButton label={name} behavior="Toggle" on={open} change={toggle} disabled={disabled}>{content}</IconButton>:<><IconButton label={name} disabled={disabled} onClick={()=>count(n+1)}>{content}</IconButton>{n>0&&<output>{n} 回</output>}</>}
 case 'Identifier':return <Identifier variant={c.Variant as 'Primary'} value="ITEM-000184"/>
 case 'Link':return <Link external={c.移動先==='別タブ'} disabled={c.操作==='無効'} reason={c.操作==='無効'?'権限がありません':undefined} href={c.移動先==='ページ内'?'#gallery':c.移動先==='別タブ'?'../../Tokens/index.html':''} {...(c.内容==='図柄'?{icon:'files' as const,label:'資料を確認'}:{icon:c.内容==='文字'?undefined:'files' as const,children:'資料を確認'})}/>
 case 'Indicator':return indicatorSample((c.意味??'Accent') as 'Accent',c.置き場所==='TopEnd'?'TopEnd':'TopStart',c.表示!=='なし',()=>count(n+1),n)
 case 'ExpansionControl':return c.Variant==='Item'?<ExpansionItem/>:<Expansion key={c.状況} situation={c.状況??'両方押せる'}/>
 case 'ZoomControl':return <Zoom key={c.状況} situation={c.状況??'標準'}/>
 case 'CodeViewer':return <CodeSample key={c.内容} content={c.内容}/>
 case 'MarkdownViewer':return <MarkdownSample key={c.内容} content={c.内容}/>
 case 'ImageViewer':return <ImageSample key={c.画像} content={c.画像}/>
 case 'StateView':{const kind=stateKinds.find(k=>stateLabels[k]===c.状態)??'Empty';return stateSample(kind,(c.構成??'文言のみ') as typeof stateForms[number],()=>count(n+1))??<p>この状態は操作を持たない。</p>}
 case 'ListItem':return <ListItemPreview key={c.Variant} variant={(c.Variant??'Primary') as 'Primary'}/>
 case 'List':return <ListPreview key={(c.Variant??'')+(c.表示??'')} variant={c.Variant==='Section'?'Section':'Primary'} mode={c.選択方式??'単一'} shown={c.表示??'通常'}/>
 case 'Table':return tableSample(c.表示??'通常')
 case 'ChangedFileItem':return <ChangedFilePreview kind={kindList.find(k=>kindLabel(k)===c.種別)??'Added'}/>
 case 'CommitHistoryItem':return <CommitPreview/>
 case 'AttentionItem':return <AttentionPreview/>
 case 'Accordion':return <AccordionPreview key={c.Mode} mode={c.Mode==='Single'?'Single':'Multiple'} trigger={c.開閉の操作==='Icon'?'Icon':'Header'}/>
 case 'AccordionItem':return <AccordionItem key={c.初期表示} title="資料" supplement="第2版" count="3 件" trigger={c.開閉の操作==='Icon'?'Icon':'Header'} initial={c.初期表示==='開く'} disabled={c.無効==='あり'}>月次報告・議事録・添付資料</AccordionItem>
 case 'Container':return <ContainerPreview c={c}/>
 case 'ScrollBar':return <ScrollPreview axis={(c.方向??'Vertical') as ScrollAxis} visibility={(c.表示??'Auto') as ScrollVisibility}/>
 case 'Divider':return dividerCell(c.Variant==='Vertical'?'Vertical':'Horizontal',c.Length==='Fixed'?'Fixed':'Fill')
 case 'Splitter':return <SplitterPreview key={c.Variant} orientation={c.Variant==='Horizontal'?'Horizontal':'Vertical'}/>
 case 'Select':return c.Variant==='Plain'?<div style={{display:'inline-flex',alignItems:'center',gap:8}}><Select variant="Plain" label="施設" disabled={disabled} options={repos} value={open?'west':'main'} change={v=>toggle(v==='west')} manage={()=>count(n+1)}/>{open&&<Badge>共同利用</Badge>}{n>0&&<output>管理を開く {n} 回（値は変えない）</output>}</div>:<Select label="表示" variant={c.Variant as 'Primary'} disabled={disabled} value={open?'all':'self'} set={v=>toggle(v==='all')} options={{all:'全員',self:'自分'}}/>
 case 'DateField':return <DateField label={c.Variant==='Date'?'提出期限':'会議の開始'} {...(c.Variant==='Date'?{min:'2026-04-01',max:'2026-06-30'}:{variant:'DateTime' as const,region:'日本時間'})} value={q==='月次報告'?(c.Variant==='Date'?'2026-04-15':'2026-04-03T10:00'):q} change={type} disabled={input.disabled} readOnly={input.readOnly} {...(c.状態==='エラー'?{error:c.Variant==='Date'?'2026/04/01〜2026/06/30 の日付を入力してください':'開始の日時を入力してください'}:{})}/>
 case 'RadioButton':return <Pair disabled={disabled}/>
 case 'SegmentedControl':{const three=c.Variant==='Compact',some=c.候補==='一つ無効'
  return three?<SegmentedControl variant="Compact" label="名称列の幅" options={{s:'小',m:'中',l:'大'} as Record<string,string>} value={open?'l':'m'} disabled={some?['s']:[]} change={v=>toggle(v==='l')}/>:<SegmentedControl label="日程の単位" options={{d:'日',w:'週'} as Record<string,string>} value={open?'w':'d'} disabled={some?['w']:[]} change={v=>toggle(v==='w')}/>}
 case 'RadioGroup':return <Versions situation={c.状況!}/>
 case 'CheckboxGroup':return <Homework situation={c.状況!}/>
 case 'FormField':return <NameField required={c.構成==='必須'} state={c.状態!}/>
 case 'FormGroup':return <div><FormGroup label="会議の登録" description="日時は地域を含めて保存します" variant={c.Variant as 'Vertical'|'Horizontal'}>
  <FormField label="会議名" required>{f=><TextField {...f} label="会議名" value="定例会議" set={noop}/>}</FormField>
  <FormField label="開始">{f=><DateField {...f} label="開始" variant="DateTime" region="日本時間" value="2026-04-03T10:00" change={noop}/>}</FormField>
  <FormField label="場所">{f=><Select {...f} label="場所" value="a" set={noop} options={{a:'本館 3階',b:'オンライン'}}/>}</FormField>
 </FormGroup></div>
 default:return fallback()
 }
}

const noop=()=>{}
const reasons={Accent:'新しい変更があります',Warning:'前回の取得から時間が経っています',Error:'前回の取得に失敗しました'} as const
/** 共通の更新ボタンに重ねた印と、近くに置く理由の文字。印は色だけに頼らず、意味を更新ボタンの説明として読み上げる。 */
export function indicatorSample(meaning:'Accent'|'Warning'|'Error',placement:'TopStart'|'TopEnd',show:boolean,press:()=>void,count=0){
 return <span style={{display:'inline-flex',alignItems:'center',gap:8}}><Indicator meaning={meaning} placement={placement} show={show} description={'更新が必要：'+reasons[meaning]}><IconButton label="更新" onClick={press}><Icon variant="Small" icon="refresh"/></IconButton></Indicator>
  {show&&<Text variant="BodySmall">{reasons[meaning]}</Text>}{count>0&&<output>更新 {count} 回</output>}</span>
}
/** 組の可否は利用側が渡す。対象なしは両方を実際の無効にする。 */
export function Expansion({situation}:{situation:string}){
 const all=['a','b','c'],[open,set]=useState<string[]>(situation==='すべて展開済み'?all:situation==='すべて折り畳み済み'?[]:['a']),none=situation==='対象なし'
 return <span style={{display:'inline-flex',alignItems:'center',gap:8}}><ExpansionControl label="資料の開閉" expand={()=>set(all)} collapse={()=>set([])} canExpand={!none&&open.length<all.length} canCollapse={!none&&open.length>0}/>
  <output>{none?'開閉できる項目なし':'開いている項目 '+open.length+' / '+all.length}</output></span>
}
/** Item 単独の見本。開閉の状態と処理は利用側（ここでは見本）が持ち、label と toggle を渡して開閉の Icon Button として使う。 */
function ExpansionItem(){
 const [open,set]=useState(false),id=useId()
 return <div style={{display:'grid',gap:8,justifyItems:'start'}}><span style={{display:'inline-flex',alignItems:'center',gap:8}}><ExpansionControl variant="Item" expanded={open} label={open?'閉じる':'開く'} toggle={()=>set(!open)} aria-controls={id}/><Text variant="BodyMedium" weight="Semibold">会場の候補</Text></span>
  <div id={id} hidden={!open}>本館 3階・西館 1階・オンライン</div></div>
}
/** 倍率・範囲・処理は利用側が持つ。下限・上限では該当する操作だけを無効にし、段の間（連続操作で得た値）もそのまま示す。 */
export function Zoom({situation}:{situation:string}){
 const start=situation==='下限'?25:situation==='上限'?400:situation==='段の間'?73:100,[value,set]=useState(start),[fits,fit]=useState(0)
 return <span style={{display:'inline-flex',alignItems:'center',gap:8}}><ZoomControl label="画像の表示倍率" value={value} min={25} max={400} change={set} fit={()=>{set(100);fit(fits+1)}} disabled={situation==='無効'}/>
  <output>{situation==='無効'?'対象なし':'倍率 '+Math.round(value)+'%（25〜400%）'+(fits?' ・ 全体表示 '+fits+' 回':'')}</output></span>
}
const repos=[{id:'main',name:'本館'},{id:'west',name:'西館 ・ 共同利用施設と貸出資料の確認窓口',supplement:'共同利用'},{id:'east',name:'東館（休止）',disabled:true}]
// Plain は置いた場所の文字色を受け継ぐ。見本では帯の面と文字の色だけを借りた行と、通常の面の行を並べる（帯の配置・幅の上限などは持ち込まない）。
const band={padding:6,background:'var(--Semantic-Components-TitleBar-Primary-Background-Color)',color:'var(--Semantic-Components-TitleBar-Primary-Text-Color)'}
const settingsJson='{\n  "capacity": 120,\n  "rooms": ["本館 3階"]\n}'
/** 単独の Radio Button を2つ。グループの外枠・見出しを付けない。name は見本ごとに発行する。 */
function Pair({disabled=false}:{disabled?:boolean}){
 const name=useId(),[v,set]=useState('a')
 return <div role="radiogroup" aria-label="確認する版" style={{display:'grid'}}><RadioButton name={name} id="a" label="第1版" description="公開済み" checked={v==='a'} disabled={disabled} change={set}/><RadioButton name={name} id="b" label="第2版" checked={v==='b'} change={set}/></div>
}
/** 固定見本の1セルに1つの Radio Button。name はセルごとに発行し、他のセルの選択を外さない。 */
/** 開いたままのメニューを外枠の下に出す見本で、メニューの高さだけ下に場所を空ける（隣のセルを覆わない）。 */
/** 開いたメニューの高さを下に確保し、右端に揃えたメニューが左へはみ出す幅を表の全セルの左に同じだけ確保する（列の幅を揃える）。 */
function Reserve({children}:{children:ReactNode}){
 const ref=useRef<HTMLSpanElement>(null),[space,set]=useState(0)
 useLayoutEffect(()=>{const el=ref.current!,menu=el.querySelector('.options'),table=el.closest('table')
  set(menu?Math.ceil(menu.getBoundingClientRect().height)+4:0)
  if(menu&&table){const over=Math.ceil(menu.getBoundingClientRect().width-(el.querySelector('.bulk')?.getBoundingClientRect().width??0));if(over>0)table.style.setProperty('--vs-reserve-start',over+'px')}})
 return <span ref={ref} style={{display:'inline-block',paddingBlockEnd:space,paddingInlineStart:'var(--vs-reserve-start,0px)'}}>{children}</span>
}
function RadioCell({on,disabled}:{on:boolean;disabled:boolean}){
 return <RadioButton name={useId()} id="a" label="第1版" checked={on} disabled={disabled} change={noop}/>
}
function Versions({situation}:{situation:string}){
 const base=[{id:'a',label:'第1版',description:'公開済み'},{id:'b',label:'第2版・校正と図版の差し替えを反映した確認用の版'},{id:'c',label:'第3版（非公開）',disabled:situation==='無効候補'}]
 const [value,set]=useState<string|null>(situation==='未選択'?null:situation==='候補消失'?'removed':'b')
 return <RadioGroup label="確認する版" description="選んだ版を会議の資料にします" options={base} value={value} change={set}/>
}
function Homework({situation}:{situation:string}){
 const records=[{id:'h1',label:'名札を用意する'},{id:'h2',label:'資料の図版を差し替える'},{id:'h3',label:'対応済みの確認（変更不可）',disabled:situation==='無効項目混在'},{id:'h4',label:'会場の予約を確認する'}]
 const [picked,pick]=useState<string[]>(situation==='未選択'||situation==='検証エラー'?[]:situation==='無効項目混在'?['h1','h3']:['h1','h2'])
 return <CheckboxGroup label="当日の持ち物" options={records} selected={picked} change={pick} {...(situation==='検証エラー'&&!picked.length?{error:'当日の持ち物を1件以上選んでください'}:{})}/>
}
/** 検証は「確認」の操作と入力の後だけ行う。未操作の空欄に初期エラーを出さない。 */
function NameField({required,state}:{required:boolean;state:string}){
 const [value,set]=useState(state==='エラー'?(required?'':'2026年度第1四半期の月次報告と来期の計画の確認事項および各部署からの共有事項のまとめ'):'月次報告'),[checked,check]=useState(state==='エラー')
 const error=checked&&required&&!value.trim()?'名前を入力してください':(checked||state==='エラー')&&!required&&value.length>40?'40文字以内にしてください':undefined
 // 入力の確かめは欄を離れたときに行う（見本に確かめるための別のボタンを置かない）。状態「エラー」は最初から確かめた結果を示す。
 return <div onBlur={()=>check(true)}>
  <FormField label="表示名" required={required} description="一覧に表示する名前" {...(error?{error}:{})} disabled={state==='無効'}>{f=><TextField {...f} label="表示名" value={value} set={set}/>}</FormField></div>
}
/** 一括の開閉は利用側の操作帯に Expansion Control を置き、Accordion の handle で操作する。Single は一度に一つだけ開くため「すべて展開」を無効にする。無効の項目は一括でも開閉しない。 */
function AccordionPreview({mode,trigger}:{mode:'Single'|'Multiple';trigger:'Header'|'Icon'}){
 const handle=useRef<AccordionHandle>(null),[open,set]=useState<string[]>(['minutes'])
 const items=[{id:'report',title:'月次報告',supplement:'第2版',count:'3 件',body:'前月からの変更点と確認事項。'},{id:'minutes',title:'議事録',count:'2 件',body:'定例会議の記録と確認事項の一覧。'},{id:'archive',title:'保管資料（変更不可）',disabled:true,body:'過去の版。開閉できない。'},{id:'files',title:'添付資料',body:'図版と配布資料。'}]
 return <div style={{inlineSize:'min(440px, 100%)',display:'grid',gap:8}}>
  <Container gap="L2"><ExpansionControl label="資料の開閉" expand={()=>handle.current?.expandAll?.()} collapse={()=>handle.current?.collapseAll()} canExpand={mode==='Multiple'&&items.some(x=>!x.disabled&&!open.includes(x.id))} canCollapse={open.length>0}/><output>開いている項目 {open.length} 件</output></Container>
  <Accordion handle={handle} mode={mode} trigger={trigger} items={items} expanded={open} change={set}/></div>
}
const pick=<T extends string>(v:string|undefined)=>v===undefined||v==='既定'?undefined:v as T
/** 既定（undefined）の指定を渡さない。 */
const given=<T extends object>(o:T)=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==undefined)) as {[K in keyof T]?:Exclude<T[K],undefined>}
/** 実際の配置。見出しと下部は固定し、本文の量が多いときは本文だけがスクロールする（はみ出す向き：横並びで折り返さない、または縦並びで折り返すときは横）。項目の文字の大きさを変えて揃え（Baseline など）を比べる。 */
function ContainerPreview({c}:{c:Settings}){
 const variant=(c.Variant??'Primary') as 'Primary',areas=c.見出しと下部==='あり',many=c.本文の量==='多い'
 const direction=pick<Direction>(c.Direction)??(variant==='Primary'?'Horizontal':'Vertical'),wrap=c.Wrap==='ON'
 const sizes=['BodyLarge','HeadingSmall','BodySmall'] as const
 const items=Array.from({length:many?24:3},(_,i)=><span key={i} style={{outline:'1px dashed var(--edge)',padding:4}}><Text variant={sizes[i%3]}>{['会場','案内','備品'][i%3]+' '+(i+1)}</Text></span>)
 return <div style={{inlineSize:'min(480px, 100%)',blockSize:260,display:'flex',flexDirection:'column',outline:'1px dashed var(--edge)'}}>
  <Container variant={variant} label="準備の項目" height="Fill" direction={direction} wrap={wrap} {...given({align:pick<Alignment>(c.Alignment),justify:pick<Justify>(c.Justify),gap:pick<SpaceValue>(c.Gap),padding:pick<SpaceValue>(c.Padding)})}
   scroll={many?((direction==='Horizontal')!==wrap?'Horizontal':'Vertical'):'None'}
   {...(areas?{header:<Text variant="BodyLarge" weight="Semibold">準備の項目</Text>,footer:<Text variant="BodySmall">{many?'24 件':'3 件'}</Text>}:{})}>{items}</Container></div>
}
/** 実際にスクロールする本文。Hidden はバーを描かないだけで、ホイール・キーでスクロールできる。 */
function ScrollPreview({axis,visibility}:{axis:ScrollAxis;visibility:ScrollVisibility}){
 const wide=axis!=='Vertical',count=axis==='Horizontal'?4:30
 return <div style={{inlineSize:'min(360px, 100%)',blockSize:200,display:'flex',flexDirection:'column',outline:'1px dashed var(--edge)'}}>
  <Container scroll={axis} scrollbar={visibility} height="Fill" direction="Vertical" align="Start" label="準備の項目">{Array.from({length:count},(_,i)=><span key={i} style={wide?{whiteSpace:'nowrap'}:undefined}><Text>{'項目 '+(i+1)+' · 会場の候補と搬入の段取りを比べて、当日の配置図に反映する'+(wide?'（横に長い行）':'')}</Text></span>)}</Container></div>
}
/** 前後の間隔は親が持つ。Fixed の長さは利用側が渡す（見本は 64px）。 */
function dividerCell(variant:'Horizontal'|'Vertical',length:'Fill'|'Fixed'){
 const line=<Divider variant={variant} length={length} size="64px"/>
 return variant==='Vertical'?<div style={{display:'flex',alignItems:'center',gap:8,blockSize:96,inlineSize:200,outline:'1px dashed var(--edge)'}}><span>担当分</span>{line}<span>依頼分</span></div>
  :<div style={{display:'flex',flexDirection:'column',gap:8,inlineSize:200,outline:'1px dashed var(--edge)'}}><span>担当分</span>{line}<span>依頼分</span></div>
}
/** 比率・上下限は利用側が持つ。Vertical は左右、Horizontal は上下に分ける。fixed は Variations の固定見本（小さく描き、値を示さない）。 */
function SplitterPreview({orientation,fixed=false}:{orientation:'Horizontal'|'Vertical';fixed?:boolean}){
 const box=useRef<HTMLDivElement>(null),[value,set]=useState(40),vertical=orientation==='Vertical'
 const region=(name:string)=><div style={{flex:'1 1 0',minInlineSize:0,minBlockSize:0,display:'grid',placeItems:'center',background:'var(--Semantic-Base-Structural-Raised-Color)'}}>{name}</div>
 return <div style={{display:'grid',gap:8,justifyItems:'start'}}><div ref={box} style={{display:'flex',flexDirection:vertical?'row':'column',inlineSize:fixed?200:'min(480px, 100%)',blockSize:fixed?96:220,outline:'1px dashed var(--edge)'}}>
  <div style={{flex:'0 0 '+value+'%',display:'flex',minInlineSize:0,minBlockSize:0}}>{region(vertical?'一覧':'上')}</div>
  <Splitter value={value} change={set} label={vertical?'一覧の幅':'上の領域の高さ'} orientation={orientation} length={()=>(vertical?box.current?.clientWidth:box.current?.clientHeight)??0}/>
  {region(vertical?'詳細':'下')}</div>{!fixed&&<output>{vertical?'一覧の幅':'上の領域の高さ'} {value}%（ドラッグ・矢印・Home／End）</output>}</div>
}
/** 内容・子の部品の状態・配置の属性の違いは Variations に並べず、代表の見本1つにする。違いは Preview で確かめる。 */
const PREVIEW_ONLY=new Set<Key>([])
/** 選択肢が内容や置き場所の場面だけの部品。Preview だけで切り替え、Variations の切替にしない。 */
const CONTENT_ONLY=new Set<Key>(['FilterBar','DiffViewer','CodeViewer','MarkdownViewer','ImageViewer'])
const STACKED=new Set<Key>(['Table','DiffViewer','CodeViewer','MarkdownViewer','ImageViewer','ExecutionMonitor','List','FilterBar','Accordion','TitleBar','FunctionBar','PageHeader','ToolBar','Application','MainContent','Dialog','Popover','Tooltip'])
/** 表示に操作が要るもの。固定見本にすると開いた状態を示せない。 */
const INTERACTIVE=new Set<Key>(['Dialog','Popover','Tooltip'])
const stateNames:Record<string,string>={Default:'Default',Hover:'Hover',Focus:'Focus',Pressed:'Pressed',ReadOnly:'ReadOnly',Disabled:'Disabled',Invalid:'Invalid',Expanded:'Expanded'}
/** skip は表の基準にしない側の要素、states は表に出す状態（既定は定義の全状態）。 */
/** selectable は選択状態の行を作る（'native' は選択をネイティブの checked で示し、Selected の Token を持たない部品）。expandable は開閉状態の行を作る Variant。
 *  scope は状態を付ける比較対象の項目、ring は焦点を受ける要素（複数の操作対象から一つ）、native は描画が実物の属性で示す状態。 */
/** targets は Variant の中で比べる対象（Split Button の左右、Tree Item の葉と子を持つ項目など）。対象ごとに選択・開閉の有無、状態を付ける範囲（scope）と焦点を受ける要素（ring）を持つ。
 *  focusDisabled は、比較対象の項目だけを無効にした列でも、実際に Tab で移る別の項目に焦点を重ねる（排他選択）。 */
/** targets は Variant ごとに変えられる（Container の Card・Panel など）。openDisabled は無効でも開いたままの部品（無効は開閉だけを止める）。 */
/** states は、その対象で成り立つ状態（既定は全て）。操作できる要素を持たない対象（例：現在地だけの Breadcrumb）の Hover は「—」にする。 */
type Target={id:string;label:string;select?:boolean;expand?:boolean;scope?:string;ring?:string;states?:readonly string[]}
type Sample={rows:{id:string;label:string;variant:string;group?:string}[];selectable?:boolean|'native';expandable?:readonly string[];skip?:string;scope?:(variant:string)=>string|undefined;ring?:(variant:string)=>string|undefined;native?:readonly string[];note?:string;states?:readonly string[];selector?:{label:string;values:string[]};targets?:readonly Target[]|((variant:string)=>readonly Target[]);targetLabel?:string;focusDisabled?:boolean;openDisabled?:boolean;draw:(variant:string,selected:boolean,option?:string,row?:string,state?:string,expanded?:boolean,target?:string)=>ReactNode}
const label='実行'
/** 定義に状態を持つ小型の部品。見本は実物で描き、状態は定義の対象要素に固定する。 */
const samples:Partial<Record<Key,Sample>>={
 // 無効は実物の disabled で描く（Tab で通過し、押しても動かない）。選択中の無効は選択の表示を保つ。
 Button:{rows:[...['Primary','Secondary','Danger'].map(v=>({id:v,label:v,variant:v})),{id:'Toggle',label:'Toggle',variant:'Toggle'}],selectable:true,native:['Disabled'],
  draw:(v,on,_o,_r,state)=>{const off=!!state?.endsWith('Disabled');return v==='Toggle'?<Button behavior="Toggle" on={on} change={noop} disabled={off}>折り返し</Button>:<Button variant={v.toLowerCase() as 'primary'} disabled={off}>{v==='Danger'?'変更を破棄':label}</Button>}},
 // Navigation は帯（Function Bar）の上に置いて、現在地の印・図柄・Hover・焦点を帯の色と合わせて比べる。現在地は Toggle の選択ではない。
 IconButton:{rows:[{id:'Primary',label:'Primary',variant:'Primary'},{id:'Toggle',label:'Toggle',variant:'Toggle'},{id:'Navigation',label:'Navigation',variant:'Navigation'}],selectable:true,native:['Disabled'],
  draw:(v,on,_o,_r,state)=>{const off=!!state?.endsWith('Disabled');return v==='Navigation'?<div className="vs-band"><FunctionBar items={[{id:'files',label:'資料',icon:'files',current:on,disabled:off}]} select={noop}/></div>:v==='Toggle'?<IconButton behavior="Toggle" on={on} change={noop} label="自動更新" disabled={off}><Icon variant="Small" icon="refresh"/></IconButton>:<IconButton label="更新" disabled={off}><Icon variant="Small" icon="refresh"/></IconButton>}},
 MenuItem:{rows:[{id:'Primary',label:'Primary',variant:'Primary'},{id:'Next',label:'Next',variant:'Next'}],selectable:true,native:['Disabled'],draw:(v,on,_o,_r,state)=><div style={{inlineSize:180}}>{v==='Next'?<MenuItem icon="settings" next disabled={!!state?.endsWith('Disabled')}>施設を管理</MenuItem>:<MenuItem current={on} supplement="常設" disabled={!!state?.endsWith('Disabled')}>本館</MenuItem>}</div>},
 // 左の切替と右のメニューを操作対象として並べる。状態と焦点は比較する側だけに付け、反対側は既定のまま（左は OFF、右は閉じた状態）にする。
 // 右の開閉状態 ON は、トリガーの開閉とメニューを一致させる。無効にすると閉じる契約のため、右の ON と無効の組合せはない。
 SplitButton:{rows:[{id:'',label:'',variant:'Primary'}],native:['Disabled'],states:['Default','Hover','Pressed','Disabled'],targetLabel:'操作対象',
  targets:[{id:'main',label:'左・主操作',select:true,scope:'.bulk>.action:first-child',ring:'.bulk>.action:first-child'},{id:'menu',label:'右・メニュー',expand:true,scope:'.bulk>.arrow',ring:'.bulk>.arrow'}],
  note:'焦点は比較する側のボタンに重ねる。右の開閉状態 ON でも、焦点は開いたメニューの中の項目ではなく、メニューを開いたトリガーに重ねる（メニューを開いても焦点はトリガーに残る）。',
  draw:(_,on,_o,_r,state,open,target)=>{const off=!!state?.endsWith('Disabled')
   return <Reserve><SplitButton label="複数選択" menuLabel="選択操作" on={on} change={noop} toggleDisabled={target==='main'&&off} menuDisabled={target==='menu'&&off} pinned={!!open} items={[{label:'すべて選択',disabled:false,run:noop},{label:'選択解除',disabled:false,run:noop}]}/></Reserve>}},
 // Variant は Primary だけ。データの状況を比べる対象として行に並べ、閉じた状態・開いた状態（通常のみ）に Default・Hover・Pressed と焦点を重ねる。
 // 取得中・取得不能・閲覧範囲外は件数を出さない。開いた状態は一覧を流れの中に開いたまま並べる。
 // Primary は組の可否（状況）を、Item は行ごとの開閉の図柄を開閉状態の行で比べる。各ボタンの Hover・Pressed・焦点は Icon Button の Variations で確かめる。
 ExpansionControl:{rows:[{id:'Primary',label:'Primary',variant:'Primary'},{id:'Item',label:'Item',variant:'Item'}],states:['Default'],targetLabel:'状況',
  targets:v=>v==='Item'?[{id:'',label:'—',expand:true}]:['両方押せる','すべて展開済み','すべて折り畳み済み','対象なし'].map(x=>({id:x,label:x})),
  note:'Item は置き場所の行の文字色を受け継ぐ。単独で押せる形（label と toggle を渡す）は Icon Button の状態をそのまま使う。',
  draw:(v,_on,_o,_r,_s,open,t)=>v==='Item'?<ExpansionControl variant="Item" expanded={!!open} label={open?'閉じる':'開く'} toggle={noop}/>:<Expansion key={t} situation={t??'両方押せる'}/>},
 ExecutionMonitor:{rows:[{id:'',label:'Primary',variant:'Primary'}],states:['Default','Hover','Pressed'],targetLabel:'データの状況',
  targets:monitorSamples.map(x=>({id:x,label:x,expand:x==='通常',ring:'.execution-monitor-trigger'})),
  note:'焦点は帯の上の入口に重ねる。開いた状態では、実際には焦点が一覧の閉じる操作へ移る（Preview で確かめる）。',
  draw:(_v,_on,_o,_r,_s,open,t)=>monitorCell(t as typeof monitorSamples[number],!!open)},
 // 4つの Variant を行にし、未選択・選択中と操作状態を比べる。中身は Variant の代表の構成。
 ListItem:{rows:(['Primary','Compact','Detailed','Base'] as const).map(v=>({id:v,label:v,variant:v})),selectable:true,native:['Disabled'],draw:(v,on,_o,_r,state)=>itemCell(v as 'Primary',on,!!state?.endsWith('Disabled'))},
 // Variant を行にし、Card は選べるかどうか（Selectable）、Panel は見出し・下部の有無を比べる。選べない Card・Panel・Primary は操作の状態を持たない（—）。
 // 選べる Card は未選択・選択中と Default・Hover・Pressed・Disabled を示す。無効は実物の disabled で描く。中身は Text と Identifier の代表の構成。
 Container:{rows:(['Primary','Card','Panel'] as const).map(v=>({id:v,label:v,variant:v})),native:['Disabled'],states:['Default','Hover','Pressed','Disabled'],targetLabel:'構成',
  targets:v=>v==='Card'?[{id:'static',label:'Selectable OFF',states:['Default']},{id:'select',label:'Selectable ON',select:true}]:v==='Panel'?[{id:'plain',label:'Header・Footer なし',states:['Default']},{id:'areas',label:'Header・Footer あり',states:['Default']}]:[{id:'plain',label:'—',states:['Default']}],
  note:'選べない Card は押せる面ではないため、Hover・Pressed でも既定の見た目のまま（—）。選択状態は親が持ち、Card は選択の表示だけを受け取る。',
  draw:(v,on,_o,_r,state,_open,t)=>{const off=!!state?.endsWith('Disabled'),body=<><Text variant="BodyLarge" weight="Medium">会場を予約する</Text><Identifier value="A-12"/></>
   if(v==='Card')return <div style={{inlineSize:200}}>{t==='select'?<Container variant="Card" selectable selected={on} select={noop} disabled={off} label="会場を予約する">{body}</Container>:<Container variant="Card">{body}</Container>}</div>
   if(v==='Panel')return <div style={{inlineSize:220,blockSize:150,display:'flex',flexDirection:'column'}}><Container variant="Panel" label="資料" {...(t==='areas'?{header:<Text variant="BodyLarge" weight="Semibold">資料</Text>,footer:<Text variant="BodySmall">2 件</Text>}:{})}>{body}</Container></div>
   return <div style={{outline:'1px dashed var(--edge)'}}><Container>{['会場','案内','備品'].map(x=><Text key={x}>{x}</Text>)}</Container></div>}},
 // 3つの Variant ごとに葉と子を持つ項目を並べる。選択と開閉は独立した操作で、葉は開閉を持たない（名称の開始位置はそろえる）。開いた項目は子の行を下に示す。
 TreeItem:{rows:(['Primary','Grid','Timeline','Base'] as const).map(v=>({id:v,label:v,variant:v})),targetLabel:'項目',
  note:'焦点は行に重ねる。開閉の操作（▸）は行の中の別の操作で、Tab では移らず、行で → ← を押して開閉する。開閉を押しても選択は変わらない。Base は行の中の配置を利用側が渡し、開いたときは子の行の代わりに行の下の内容を示す（選択・状態の表示は行の部分だけ）。',
  targets:[{id:'leaf',label:'葉',select:true,scope:'.tree-item[data-row=a]',ring:'.tree-item[data-row=a]'},{id:'branch',label:'子を持つ',select:true,expand:true,scope:'.tree-item[data-row=b]',ring:'.tree-item[data-row=b]'}],
  draw:(v,on,_o,_r,_s,open,target)=>treeItemCell(v,on,!!open,target==='leaf')},
 // 選択中・下流（Highlighted）の印と Hover を比べる。配置と配線は Dependency。
 DependencyNode:{rows:[{id:'',label:'Primary',variant:'Primary'}],selectable:true,targetLabel:'関係',
  targets:[{id:'other',label:'関係なし',select:true},{id:'down',label:'下流（選択の後続）',select:false,states:['Default','Hover']}],
  draw:(_,on,_o,_r,_s,_open,t)=>dependencyNodeCell(on,t==='down')},
 // 4つの印ごとに、押せる項目（絞り込み）と表示だけの項目を並べる。表示だけの項目は無効の見た目を持たない。Arrow は表示だけの印で、経路の強調は Dependency の凡例で示す。
 LegendItem:{rows:(['Square','Circle','Line','Arrow'] as const).map(v=>({id:v,label:v,variant:v})),native:['Disabled'],targetLabel:'操作',states:['Default','Hover','Pressed','Disabled'],
  targets:[{id:'button',label:'押せる'},{id:'display',label:'表示だけ',states:['Default']}],
  draw:(v,_on,_o,_r,state,_open,t)=>v==='Arrow'&&t==='button'?null:marker(v as 'Square',t==='display',!!state?.endsWith('Disabled'))},
 Checkbox:{rows:[{id:'',label:'',variant:'Primary'}],selectable:'native',native:['Disabled'],states:['Default','Hover','Disabled'],
  draw:(_,on,_o,_r,state)=><Checkbox label="完了分を含める" checked={on} disabled={state?.endsWith('Disabled')} change={noop}/>},
 // 日／週は「日」、小／中／大は「中」を比較の対象に固定し、Hover・Pressed・無効は対象の項目だけに付ける。OFF の行は別の項目を選ぶ。
 // 焦点は実際に Tab で移る項目（選択中で有効な項目）に重ねる。OFF の行は選択中の「週」「小」、ON の行は「日」「中」。対象の項目を無効にした列でも、移り先の項目に重ねる。
 SegmentedControl:{rows:[{id:'Primary',label:'Primary',variant:'Primary'},{id:'Compact',label:'Compact',variant:'Compact'}],selectable:true,native:['Disabled'],states:['Default','Hover','Pressed','Disabled'],focusDisabled:true,
  scope:v=>v==='Compact'?'label:nth-child(2)':'label:nth-child(1)',
  draw:(v,on,_o,_r,state)=>{const off=!!state?.endsWith('Disabled')
   return v==='Compact'?<SegmentedControl variant="Compact" label="名称列の幅" options={{s:'小',m:'中',l:'大'} as Record<string,string>} value={on?'m':'s'} disabled={off?['m']:[]} change={noop}/>:<SegmentedControl label="日程の単位" options={{d:'日',w:'週'} as Record<string,string>} value={on?'d':'w'} disabled={off?['d']:[]} change={noop}/>}},
 // 新しい Variant ではなく、使う場面の見本。外枠は押す側（Popover）が持つため、ここでは Viewer の枠だけで囲む。焦点は開いたときに最初に置く項目（現在値、なければ最初の有効な項目）に重ねる。
 Menu:{rows:[{id:'Primary',label:'Primary',variant:'Primary'}],states:['Default'],targetLabel:'場面',
  targets:[{id:'commands',label:'コマンド（無効を含む）',ring:'.cmd-menu>button:enabled'},{id:'choices',label:'管理・現在値・補足',ring:'.cmd-menu>button[aria-current=true]'},{id:'long',label:'長い名前と無効',ring:'.cmd-menu>button:enabled'}],
  draw:(_v,_on,_o,_r,_s,_open,t)=><div className="vs-surface"><Menu>{t==='commands'?<><MenuItem>一括で承認</MenuItem><MenuItem disabled>一括で差し戻す</MenuItem><MenuItem>選択を解除</MenuItem></>
   :t==='choices'?<><MenuItem icon="settings" next>施設を管理</MenuItem><MenuItem current supplement="常設">本館</MenuItem><MenuItem supplement="共同利用">西館</MenuItem></>
   :<><MenuItem disabled>権限がないため開けない施設（閲覧のみ）</MenuItem><MenuItem>展示資料と貸出記録をまとめて管理する長い名前の施設</MenuItem><MenuItem disabled>アーカイブ済み</MenuItem></>}</Menu></div>},
 // 階層の深さを切り替えて比べる。Hover・焦点は末尾の現在地の直前の祖先（操作できる一つ）だけに付け、現在地だけのときは付けない。
 Breadcrumb:{rows:[{id:'Primary',label:'Primary',variant:'Primary'}],states:['Default','Hover'],targetLabel:'階層',note:'比べる対象は現在地の直前の祖先。現在地だけの階層は Hover を持たない。',
  targets:[{id:'only',label:'現在地のみ',states:['Default']},{id:'normal',label:'標準'},{id:'deep',label:'深い階層・長い名前'}].map(t=>({...t,scope:'.crumb li:nth-last-child(2) .crumb-step'})),
  draw:(_v,_on,_o,_r,_s,_open,t)=>{const path=t==='only'?['README.md']:t==='normal'?['資料','2026年度','春の展示会','会場図.pdf']:['資料','2026年度','春の展示会','会場と設営','配置図','改訂の記録','受付と休憩スペースの配置を見直した会場図の改訂版.pdf']
   return <div style={{inlineSize:'min(360px, 60vw)'}}><Breadcrumb label="表示中の位置" parents={path.slice(0,-1).map(name=>({name,select:noop}))} current={path.at(-1)!}/></div>}},
 // 比較の対象は2番目の項目（どちらも日程）に固定する。OFF の行は先頭が選択中・現在地、ON の行は対象が選択中・現在地。Hover・焦点は対象の項目だけに付ける。
 // Anchor は帯だけを描き、節の本文は描かない（catalog.css）。Pressed は Hover と同じ見た目を受け継ぎ、項目ごとの無効は持たないため列にしない。
 Tabs:{rows:[{id:'Primary',label:'Primary',variant:'Primary'},{id:'Anchor',label:'Anchor',variant:'Anchor'}],selectable:true,states:['Default','Hover'],
  note:'比べる対象は2番目の項目（日程）。Pressed は Hover と同じ見た目で、項目ごとの無効は持たない。',
  scope:v=>v==='Anchor'?'.sections nav>button:nth-child(2)':'.tabs>button:nth-child(2)',
  draw:(v,on)=>v==='Anchor'?<TabsAnchor label="詳細内" initial={on?'schedule':'summary'} sections={[{id:'summary',title:'概要',content:null},{id:'schedule',title:'日程',content:null},{id:'venue',title:'会場',content:null},{id:'inquiry',title:'問い合わせ',content:null}]}/>
   :<Tabs label="表示の切替" value={(on?'date':'tree') as string} set={noop} options={{tree:{label:'階層',icon:'hierarchy'},date:{label:'日程',icon:'schedule'},board:{label:'ボード',icon:'board'},graph:{label:'依存関係',icon:'dependency'}}}/>},
 // 三つの Variant とも独自のメニュー。開閉状態 ON はメニューを開いたまま並べ、現在値を示す。Plain は通常の面と帯の上の2つの置き場所で示す。
 Select:{rows:[{id:'Primary',label:'Primary',variant:'Primary'},{id:'Compact',label:'Compact',variant:'Compact'},{id:'Plain',label:'Plain',variant:'Plain'}],
  expandable:['Primary','Compact','Plain'],native:['Disabled','Invalid'],states:['Default','Hover','Pressed','Disabled','Invalid'],targetLabel:'置き場所',
  targets:v=>v==='Plain'?[{id:'surface',label:'通常の面',expand:true},{id:'band',label:'帯の上',expand:true}]:[{id:'',label:'—',expand:true}],
  note:'開閉状態 ON は、どの Variant も同じ独自のメニューを開いたまま並べ、現在値を示す。Plain は置いた場所の文字色を受け継ぐため、通常の面と帯の面の両方に載せて示す。開いた一覧は通常面の前景へ戻る。',
  draw:(v,_on,_o,_r,state,open,target)=>{const off=state==='Disabled'
   return v==='Plain'?<div style={{display:'inline-flex',flexDirection:'column',alignItems:'flex-start',...(target==='band'?band:{})}}><Select variant="Plain" label="施設" options={[repos[0]!,{id:'west',name:'西館',supplement:'共同利用'}]} value="main" change={noop} disabled={off} pinned={!!open}/></div>
   :<div style={{display:'inline-flex',flexDirection:'column',alignItems:'flex-start'}}><Select label="表示" variant={v as 'Primary'} value="all" set={noop} disabled={off} aria-invalid={state==='Invalid'||undefined} pinned={!!open} options={{all:'全員',self:'自分'}}/></div>}},
 // 無効と不正な参照は実物の属性で描く。無効は Tab で通過し、理由を隣に示す。不正な参照は警告を示したまま到達できる。
 Link:{rows:[{id:'',label:'',variant:'Primary'}],native:['Disabled','Invalid'],draw:(_,_on,_o,_r,state)=><Link href={state==='Invalid'?'':'#gallery'} icon="files" disabled={state==='Disabled'} reason={state==='Disabled'?'閲覧権限がありません':undefined}>資料を確認</Link>},
 Identifier:{rows:[{id:'',label:'Primary',variant:'Primary'},{id:'Copyable',label:'Copyable',variant:'Copyable'}],draw:v=><Identifier variant={v as 'Primary'} value="ITEM-000184"/>},
 // 左右・上下の領域の間の境界。つまみの Hover・Pressed と焦点を比べる。
 Splitter:{rows:(['Horizontal','Vertical'] as const).map(v=>({id:v,label:v,variant:v})),states:['Default','Hover','Pressed'],draw:v=><SplitterPreview orientation={v as 'Vertical'} fixed/>},
 RadioButton:{rows:[{id:'',label:'',variant:'Primary'}],selectable:'native',native:['Disabled'],states:['Default','Hover','Disabled'],draw:(_,on,_o,_r,state)=><RadioCell on={on} disabled={!!state?.endsWith('Disabled')}/>},
 // 開閉状態を縦軸にし、見出しに付く状態を横に置く。開いた行は本文を示し、閉じた行は本文を示さない。無効は開閉だけを止めるため、開いた行の無効は本文を示したまま。
 AccordionItem:{rows:[{id:'Primary',label:'Primary',variant:'Primary'}],expandable:['Primary'],native:['Disabled'],states:['Default','Hover','Pressed','Disabled'],openDisabled:true,
  note:'開閉の操作は Header（名前の範囲）。Icon（右端の図柄だけ）は Preview で切り替えて確かめる。無効は開閉だけを止め、本文は読める。',
  draw:(_,_on,_o,_r,state,open)=><div style={{inlineSize:260}}><AccordionItem title="資料" count="3 件" open={!!open} change={noop} disabled={!!state?.endsWith('Disabled')}>月次報告・議事録・添付資料</AccordionItem></div>},
 // 入力の ReadOnly・Disabled・Invalid は実物の属性（readOnly・disabled・aria-invalid）で描く。
 TextField:{rows:[{id:'Primary',label:'Primary',variant:'Primary'},{id:'Search',label:'Search',variant:'Search'}],native:['ReadOnly','Disabled','Invalid'],states:['Default','ReadOnly','Disabled','Invalid'],
  draw:(v,_on,_o,_r,state)=><TextField variant={v as 'Primary'} label={v==='Search'?'資料を検索':'件名'} value={v==='Search'?'月次':'月次報告'} set={noop} readOnly={state==='ReadOnly'} disabled={state==='Disabled'} aria-invalid={state==='Invalid'||undefined}/>},
 TextArea:{rows:[{id:'',label:'',variant:'Primary'}],native:['ReadOnly','Disabled','Invalid'],states:['Default','ReadOnly','Disabled','Invalid'],
  draw:(_v,_on,_o,_r,state)=><TextArea label="本文" value={'月次報告\n前回からの変更点'} set={noop} rows={2} readOnly={state==='ReadOnly'} disabled={state==='Disabled'} aria-invalid={state==='Invalid'||undefined}/>},
 // 並べる向きの Variant。狭い幅での折り返しは表示の条件なので行にせず、Preview の表示幅で確かめる。
 FormGroup:{rows:[{id:'Vertical',label:'Vertical',variant:'Vertical'},{id:'Horizontal',label:'Horizontal',variant:'Horizontal'}],states:['Default'],
  // 表のセルは中身に合わせて縮むため、両方の Variant を同じ幅（画面幅に応じて縮む）で描いて向きの違いだけを比べる。
  draw:v=><div style={{inlineSize:'min(480px, 55vw)'}}><FormGroup label="会議の登録" variant={v as 'Vertical'|'Horizontal'}>
   <FormField label="会議名">{f=><TextField {...f} label="会議名" value="定例会議" set={noop}/>}</FormField>
   <FormField label="場所">{f=><Select {...f} label="場所" value="a" set={noop} options={{a:'本館 3階',b:'オンライン'}}/>}</FormField>
  </FormGroup></div>},
 // 開いたカレンダーはブラウザーが描くため、開閉状態の行を作らない。
 DateField:{rows:[{id:'Date',label:'Date',variant:'Date'},{id:'DateTime',label:'DateTime',variant:'DateTime'}],native:['ReadOnly','Disabled','Invalid'],states:['Default','ReadOnly','Disabled','Invalid'],
  note:'カレンダーの図柄から開く一覧はブラウザーが描くため固定できない。開閉は Preview で操作して確かめる。',
  draw:(v,_on,_o,_r,state)=><DateField label={v==='DateTime'?'会議の開始':'提出期限'} {...(v==='DateTime'?{variant:'DateTime' as const,region:'日本時間'}:{variant:'Date' as const})} value={v==='DateTime'?'2026-04-03T10:00':'2026-04-15'} change={noop} readOnly={state==='ReadOnly'} disabled={state==='Disabled'} aria-invalid={state==='Invalid'||undefined}/>}
}
function stateMatrix(owner:Key,s:Sample):Omit<Plan,'layout'>{
 const {states}=defined(owner)
 // 縦軸は Variant・選択状態・開閉状態の順。選択を持つ Variant は OFF・ON の行にし、ON の行の各列は Selected・SelectedHover・SelectedPressed・SelectedDisabled を示す。
 // Focus は列にせず、表の近くの切替で見本に重ねる。
 const select=(v:string)=>s.selectable==='native'||!!s.selectable&&states(v).has('Selected')
 const expand=(v:string)=>!!s.expandable?.includes(v)
 // 比べる対象（左右・項目の種類）を持つ部品は、対象ごとに選択・開閉の行を作る。持たない部品は Variant だけで決める。
 const own=s.targets,targets=(v:string):readonly Target[]=>(typeof own==='function'?own(v):own)??[{id:'',label:'',select:select(v),expand:expand(v)}]
 const any=s.rows.some(r=>targets(r.variant).some(t=>t.select)),anyOpen=s.rows.some(r=>targets(r.variant).some(t=>t.expand))
 const rows=s.rows.flatMap(r=>{const has=states(r.variant)
  return targets(r.variant).flatMap(t=>{const pair=!!t.select,both=!!t.expand
   return (pair?[false,true]:[false]).flatMap(on=>(both?[false,true]:[false]).map(open=>({...r,id:r.id+(t.id?'@'+t.id:'')+(on?':on':'')+(open?':open':''),label:r.label||r.variant,target:own?t.label||'—':undefined,selection:pair?(on?'ON':'OFF'):any?'—':undefined,expansion:both?(open?'ON':'OFF'):anyOpen?'—':undefined,group:r.group,on,open,has,t})))})})
 // ON の行は、選択中に固有の値がなくても、選択と組み合わせて成り立つ状態を示す（値が同じでも省かない）。
 // 無効にすると閉じる契約のため、開閉状態 ON × Disabled は成り立たない（—）。無効でも開いたままの部品（openDisabled）は除く。
 const ok=(r:typeof rows[number],c:string)=>!(r.open&&c==='Disabled'&&!s.openDisabled)&&(!r.t.states||r.t.states.includes(c))&&(c==='Default'||r.has.has(c)||r.on&&r.has.has('Selected'+c))
 // 焦点は表の近くの切替、開閉は縦軸で示すため、どちらも列にしない。
 const values=stateOrder.filter(c=>c!=='Focus'&&c!=='Expanded'&&(!s.states||s.states.includes(c))&&rows.some(r=>ok(r,c))).map(c=>({id:c,label:stateNames[c]!}))
 const find=(id:string)=>rows.find(r=>r.id===id)!
 const named=(r:{id:string},c:{id:string})=>{const x=find(r.id);return x.on?(c.id==='Default'?'Selected':'Selected'+c.id):c.id}
 return {rows,columns:{label:'State',values},owner,note:s.note,targetLabel:s.targetLabel,selector:s.selector&&{label:s.selector.label,values:s.selector.values.map(v=>({id:v,label:v}))},
  state:named,cellState:named,skip:s.skip,native:s.native,focusable:s.focusDisabled?()=>true:undefined,
  scope:(s.scope||own)&&(r=>{const x=find(r.id);return x.t.scope??s.scope?.(x.variant)}),ring:(s.ring||own)&&(r=>{const x=find(r.id);return x.t.ring??s.ring?.(x.variant)}),
  render:(r,c,o)=>{const x=find(r.id);return ok(x,c.id)?s.draw(x.variant,x.on,o,x.id.replace(/(@\w+)?(:on)?(:open)?$/,''),named(r,c),x.open,x.t.id||undefined):null}}
}
/** Preview の選択肢のうち、値が定義の Variant に当たるもの。比較属性ではなく行にする。 */
// Patterns の Variant は CMP と同じく行に並べ、各行は その Variant の Preview の既定値で描く。
const variantAxis:Partial<Record<Key,{key:string;names:Record<string,string>}>>={
 Application:{key:'Variant',names:{Base:'Base',Workbench:'Workbench'}},
 MainContent:{key:'Variant',names:{Base:'Base',SinglePane:'SinglePane',SplitPane:'SplitPane',ThreePane:'ThreePane'}}
}
/** その Variant を選んだときの Preview の既定値。 */
const variantDefaults=(item:Key,variant:string)=>Object.fromEntries(options(item,{Variant:variant}).map(([k,v])=>[k,k==='Variant'?variant:v[0]!])) as Settings
function axis(item:Key):[string,string[]]|undefined{
 // 内容の場面（scenarios）は Preview だけで切り替え、Variations の切替にしない。
 if(scenarios[item]||CONTENT_ONLY.has(item))return undefined
 const first=Object.entries(optionSets[item]??{})[0]
 return first&&first[1].length>1?first:undefined
}
/** 比較の組立。Variant・State は定義、比較属性は Preview の既存の選択肢から取り、Viewer で作り直さない。 */
export function Comparison({item,stage,pick,render}:{pick?:(kind:string)=>void;item:Key;stage:(x:ReactNode)=>ReactNode;render:(c:Settings)=>ReactNode}){
 const base=defaults(item)
 const custom=structurePlan(item)
 if(custom)return <VariantsAndStates {...custom} stage={stage}/>
 const plan=((): Plan=>{
  if(item==='Text')return {layout:'matrix',pick,
   rows:Object.entries(textFamilies).flatMap(([group,names])=>names.map(v=>({id:v,label:v,group,note:<TextMeta variant={v}/>}))),
   columns:{label:'Weight',values:textWeights.map(w=>({id:w,label:weightLabel[w]}))},
   standard:(r,c)=>textVariants[r.id as TextVariant].weight===c.id,
   render:(r,c)=><Text variant={r.id as TextVariant} weight={c.id as TextWeight}>報告 Aa 123</Text>}
  if(item==='Badge')return {layout:'matrix',rows:badgeVariants.map(v=>({id:v,label:v})),
   columns:{label:'State',values:badgeStates.map(k=>({id:k,label:k}))},
   render:(r,c)=><Badge variant={r.id as BadgeVariant} state={c.id as BadgeState}>確認状況</Badge>}
  // 寸法の Variant を行にし、代表の図柄を列に並べる。図柄は比較の属性で、Variant ではない。
  if(item==='Icon')return {layout:'matrix',rows:iconVariants.map(v=>({id:v,label:v,note:<SizeMeta owner="Icon" variant={v}/>})),
   columns:{label:'図柄',values:[['search','検索'],['refresh','更新'],['settings','設定'],['down','展開'],['brand','ブランド']].map(([id,label])=>({id:id!,label:label!}))},
   render:(r,c)=>c.id==='brand'?<BrandImage variant={r.id as IconVariant}/>:<Icon variant={r.id as IconVariant} icon={c.id as 'search'}/>}
  // Variant（収め方）を行、画像の形と読込失敗を列にする。
  if(item==='Image')return {layout:'matrix',rows:imageVariants.map(v=>({id:v,label:v})),
   columns:{label:'形',values:Object.keys(shapes).map(k=>({id:k,label:k}))},
   render:(r,c)=><span style={{display:'inline-flex',width:96,height:64,outline:'1px dashed var(--edge)'}}><Image variant={r.id as ImageVariant} src={shapes[c.id]!} alt="来場者数の推移" width="100%" height="100%"/></span>}
  if(item==='Avatar')return {layout:'matrix',rows:avatarVariants.map(v=>({id:v,label:v,note:<SizeMeta owner="Avatar" variant={v}/>})),
   columns:{label:'表示',values:[{id:'Image',label:'Image'},{id:'Initials',label:'Initials'},{id:'Fallback',label:'Fallback'}]},
   render:(r,c)=><Avatar variant={r.id as AvatarVariant} initials={c.id==='Initials'?'YK':''} src={c.id==='Image'?portrait:undefined}/>}
  if(item==='Indicator'){
   // 意味の状態だけを持つ部品は Default を作らず、定義の状態を列にする。置き場所は Variant ではなく利用側の指定のため、対象の行に並べる。
   const values=[...defined('Indicator').states('Primary')].map(k=>({id:k,label:k}))
   return {layout:'matrix',targetLabel:'置き場所',rows:[{id:'TopStart',label:'Primary',target:'TopStart（既定）'},{id:'TopEnd',label:'Primary',target:'TopEnd'}],columns:{label:'State',values},render:(r,c)=>indicatorSample(c.id as 'Accent',r.id as 'TopStart',true,noop)}
  }
  // 必須かどうかは Variant ではなく利用側の指定。Primary の中の見出しとして行に並べ、状態を列にする。原因が読める短い値にし、送信の操作は並べない（入力して確かめるのは Preview）。
  if(item==='FormField')return {layout:'matrix',targetLabel:'構成',rows:[{id:'任意',label:'Primary',target:'任意'},{id:'必須',label:'Primary',target:'必須'}],columns:{label:'状態',values:['通常','エラー','無効'].map(v=>({id:v,label:v}))},
   render:(r,c)=>{const required=r.id==='必須',error=c.id!=='エラー'?undefined:required?'定員を入力してください':'半角数字で入力してください'
    return <FormField label="定員" required={required} description={required?'1〜200の半角数字':'空欄なら上限なし'} {...(error?{error}:{})} disabled={c.id==='無効'}>{f=><TextField {...f} label="定員" value={c.id!=='エラー'?'30':required?'':'三十'} set={noop}/>}</FormField>}}
  // 0件の場面は State View を各 Collection の中に組み合わせて示す。Variant を行、場面を列にする。
  if(item==='List')return {layout:'matrix',rows:[{id:'Primary',label:'Primary'},{id:'Section',label:'Section'}],columns:{label:'場面',values:listScenes.map(v=>({id:v,label:v}))},render:(r,c)=>listSample(r.id as 'Primary',c.id)}
  if(item==='Table')return {layout:'matrix',rows:[{id:'Primary',label:'Primary'}],columns:{label:'場面',values:tableScenes.map(v=>({id:v,label:v}))},render:(_,c)=>tableSample(c.id)}
  // 7つの状態は内容の種別で、Variant ではない。状態を比べる対象として行に並べ、構成（文言のみ・説明つき・操作つき）を列にする。
  if(item==='StateView')return {layout:'matrix',targetLabel:'状態',rows:stateKinds.map(k=>({id:k,label:'Primary',target:k})),columns:{label:'構成',values:stateForms.map(v=>({id:v,label:v}))},render:(r,c)=>{const v=stateSample(r.id as 'Empty',c.id as '文言のみ');return v&&<div style={{inlineSize:240}}>{v}</div>}}
  // Custom 部品は自分の差（種別・期限・履歴の線）だけを比べる。操作状態は List Item のものを使い、ここに並べない。
  // 種別は8つあるため行に並べ、未選択・選択中を列にする（幅を超えて表を切らない）。
  if(item==='ChangedFileItem')return {layout:'matrix',targetLabel:'変更の種別',rows:kindList.map(k=>({id:k,label:'Primary',target:kindLabel(k)})),columns:{label:'選択状態',values:[{id:'off',label:'未選択'},{id:'on',label:'選択中'}]},render:(r,c)=>fileSample(r.id as 'Added',c.id==='on',false)}
  // 判断待ち（遷移する行・Chevron あり）と宿題（依頼元・宿題 ID ← 元議題 ID）を比べる対象として行に並べる。
  if(item==='AttentionItem')return {layout:'matrix',targetLabel:'内容',rows:(['decision','action'] as const).flatMap(k=>(['OFF','ON'] as const).map(on=>({id:k+':'+on,label:'Primary',target:k==='decision'?'判断待ち':'宿題',selection:on}))),columns:{label:'期限',values:(Object.keys(dues) as (keyof typeof dues)[]).map(k=>({id:k,label:dues[k]}))},render:(r,c)=>{const [k,on]=r.id.split(':');return attentionSample(c.id as 'Today',on==='ON',k as 'decision')}}
  if(item==='CommitHistoryItem')return {layout:'matrix',rows:[{id:'off',label:'Primary',selection:'OFF'},{id:'on',label:'Primary',selection:'ON'}],columns:{label:'場面',values:[{id:'single',label:'1件'},{id:'pair',label:'高さの違う2件の連続'}]},render:(r,c)=>commitSample(r.id==='on',c.id==='pair')}
  // 線の向きの Variant を行、長さを列にする。状態は Default だけ。
  if(item==='Divider')return {layout:'matrix',rows:[{id:'Horizontal',label:'Horizontal'},{id:'Vertical',label:'Vertical'}],columns:{label:'Length',values:[{id:'Fill',label:'Fill'},{id:'Fixed',label:'Fixed'}]},
   note:'Fixed の長さは利用側が渡す（見本は 64px）。前後の間隔は親の gap が持つ。',render:(r,c)=>dividerCell(r.id as 'Horizontal',c.id as 'Fill')}
  // つまみの色は Token の値で描いた見本。実物はブラウザーが描くため、Hover・Pressed を固定できない。
  if(item==='ScrollBar')return {layout:'matrix',rows:[{id:'Vertical',label:'Vertical'},{id:'Horizontal',label:'Horizontal'}],columns:{label:'Thumb',values:['Default','Hover','Pressed'].map(v=>({id:v,label:v}))},
   note:'実物のスクロールバーはブラウザーが描く擬似要素で、Hover・Pressed の状態を固定できない。ここでは Track の太さ・色と Thumb の色・角丸を Token の値で描いた見本で示し、つまみの長さと位置は仮の値。実際の見た目と操作は Preview でスクロールして確かめる。焦点はスクロールする本文が持つ。',
   render:(r,c)=>scrollSample(r.id as 'Vertical',c.id)}
  const sample=samples[item]
  if(sample)return {layout:'matrix',...stateMatrix(item,sample)}
  const v=variantAxis[item]
  if(v)return {layout:'stacked',rows:Object.entries(v.names).map(([id,label])=>({id,label})),render:r=>render({...base,...variantDefaults(item,r.id),[v.key]:r.id})}
  const a=PREVIEW_ONLY.has(item)?undefined:axis(item),layout=STACKED.has(item)?'stacked':'matrix'
  // 個別の組立を持たない部品は Variant が Primary だけ。行に Primary を示し、Preview の比較属性を列（または上部の切替）にする。
  return {layout,interactive:INTERACTIVE.has(item),rows:[{id:'Primary',label:'Primary'}],
   columns:a&&{label:a[0],values:a[1].map(v=>({id:v,label:v}))},
   render:(_,c)=>render(a?{...base,[a[0]]:c.id}:base)}
 })()
 return <VariantsAndStates {...plan} stage={stage}/>
}
/** Token の値で描いたスクロールバー。Track の上に Thumb を置く。 */
function scrollSample(variant:'Vertical'|'Horizontal',state:string){
 const t=(part:string)=>'var(--Semantic-Components-ScrollBar-'+variant+'-'+part+')',vertical=variant==='Vertical'
 const thickness=t(vertical?'Track-Width':'Track-Height')
 return <div style={{position:'relative',inlineSize:vertical?thickness:140,blockSize:vertical?96:thickness,background:t('Track-Color'),outline:'1px dashed var(--edge)'}}>
  <span style={{position:'absolute',...(vertical?{insetInline:0,insetBlockStart:'20%',blockSize:'40%'}:{insetBlock:0,insetInlineStart:'20%',inlineSize:'40%'}),background:t('Thumb-Color-'+state),borderRadius:t('Thumb-Radius')}}/></div>
}
/** 寸法の Variant の外寸を、選択中のブランド・テーマで解決した Semantic の値から示す（Avatar は枠を含む本体の外寸）。 */
function SizeMeta({owner,variant}:{owner:string;variant:string}){
 const ref=useRef<HTMLSpanElement>(null),[v,set]=useState('')
 useLayoutEffect(()=>{
  const read=()=>{const c=getComputedStyle(ref.current!),p=(n:string)=>c.getPropertyValue('--Semantic-Components-'+owner+'-'+variant+'-Container-'+n).trim();set(p('Width')+' × '+p('Height'))}
  read();const o=new MutationObserver(read);o.observe(document.documentElement,{attributes:true,subtree:true,attributeFilter:['data-mode','data-brand']});return ()=>o.disconnect()
 },[owner,variant])
 return <span ref={ref}>{v}</span>
}
function TextMeta({variant}:{variant:string}){
 const ref=useRef<HTMLSpanElement>(null),[v,set]=useState('')
 useLayoutEffect(()=>{
  const read=()=>{const c=getComputedStyle(ref.current!),p=(n:string)=>c.getPropertyValue('--Semantic-Components-Text-'+variant+'-Text-'+n).trim();set(p('FontSize')+' / '+p('LineHeight'))}
  read();const m=matchMedia('(max-width:880px)');m.addEventListener('change',read);return ()=>m.removeEventListener('change',read)
 },[variant])
 return <span ref={ref}>{v}</span>
}
