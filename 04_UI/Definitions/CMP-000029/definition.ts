import {all,attr,bind,choose,type Definition,equals,nodes,not,present,solid} from '@crdd/design'
import type {AvatarScope as Scope} from '@ui/Standard/Avatar'
/** 大きさの段階ごとの、頭文字の書式と図柄。 */
const inner={Small:['BodySmall','XSmall'],Medium:['BodyMedium','Small'],Large:['BodyLarge','Medium'],XLarge:['HeadingSmall','Large']} as const
/** 画像がないときに示すもの。頭文字、なければ人物の図柄。 */
const rest=(at:string)=>Object.entries(inner).flatMap(([size,[text,icon]])=>[
 {part:'Initials',id:`Initials${size}${at}`,of:`Text.${text}`,when:all(equals('variant',size),bind('letters')),children:[{value:bind('letters')}]},
 {part:'Figure',id:`Figure${size}${at}`,of:`Icon.${icon}`,when:all(equals('variant',size),not('letters')),props:{icon:'person'}}
])
/** 図柄の一辺と、円にする角丸。大きさの段階ごとに決める。 */
const edge={Small:'Value.24px',Medium:'Value.32px',Large:'Value.40px',XLarge:'Value.48px'} as const
// 円は寸法と同じ値の角丸で作り、寸法に追従させる。色と枠は全 Variant で共通にする。
// 面は不透明（強調面を内容の面に混ぜた色）にし、帯の上など置いた面の色に頼らずに頭文字を読めるようにする。置き場所から色を変えない。
export default {
 kind:'Components',owner:'Avatar',
 // 公開入力。Web の型と照合する。
 properties:{
  initials:{type:'text',default:'',note:'呼出し側が作る頭文字。最大2文字まで描く'},
  src:'text?',
  label:{type:'text?',note:'読み上げの名前。省くと飾りとして扱う'},
  letters:{type:'text',get:({initials}:Scope)=>Array.from(initials.trim()).slice(0,2).join('')}
 },
 styles:{
  ...Object.fromEntries(Object.entries(edge).map(([name,size])=>[name,{tokens:[attr("Container","Width",size),attr("Container","Height",size),attr("Container","Radius",size),attr('Initials.Text','FontWeight','Base.Typography.Regular.FontWeight')]}])),
  'Small, Medium, Large, XLarge':{extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
   attr("Background","Fill",solid("Mix(Base.Accent.Vivid.Color,12%,Base.Structural.PanelSurface.Color)")),
   attr("Border","Fill",solid("Opacity(Base.Accent.Vivid.Color,36%)")),
   attr("Border","Width","Value.2px"),
   attr("Text","Fill",solid("Base.Accent.Default.Color")),
   attr('Picture.Container','WidthMode','Value.Fill'),
   attr('Picture.Container','HeightMode','Value.Fill')
  ]}
 },
 // 画像、頭文字、人物の図柄の順で表示する。操作を持たず、押せる場所にするときは Icon Button の子にする。
 composition:{part:'Container',of:'@Region',props:{role:choose(present('label'),'Picture','None'),label:bind('label'),decorative:not(present('label'))},
  appearance:{Direction:'Horizontal',Align:'Center',Justify:'Center',Flow:'Inline',Overflow:'Clip'},children:[
   {part:'Picture',of:'Image.Cover',omit:[{parts:['Full','MissingIcon'],reason:'画像がないときは頭文字か人物の図柄を示す'}],when:present('src'),props:{src:bind('src'),alt:'',fallback:nodes(...rest('Fallback'))}},
   {group:rest(''),when:not(present('src'))}
  ]}
} satisfies Definition
