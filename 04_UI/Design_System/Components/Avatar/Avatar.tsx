import {Text,type TextVariant} from '../Text/Text.tsx'
import {Icon,type IconVariant} from '../Icon/Icon.tsx'
import {Image} from '../Image/Image.tsx'

export const avatarVariants=['Small','Medium','Large','XLarge'] as const
export type AvatarVariant=typeof avatarVariants[number]
const inner:Record<AvatarVariant,[TextVariant,IconVariant]>={Small:['BodySmall','XSmall'],Medium:['BodyMedium','Small'],Large:['BodyLarge','Medium'],XLarge:['HeadingSmall','Large']}
/** 画像、頭文字、人物の図柄の順で表示する。頭文字は呼出し側が作り、最大2文字まで描く。操作を持たず、押せる場所にするときは Icon Button の子にする。 */
export function Avatar({variant='Medium',initials='',src,label}:{variant?:AvatarVariant;initials?:string;src?:string|undefined;label?:string}){
 const [text,icon]=inner[variant],letters=Array.from(initials.trim()).slice(0,2).join('')
 const rest=letters?<Text variant={text} weight="Regular">{letters}</Text>:<Icon variant={icon} icon="person"/>
 return <span className="avatar" data-variant={variant} role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}>
  {src?<Image variant="Cover" src={src} alt="" width="100%" height="100%" fallback={rest}/>:rest}
 </span>
}
