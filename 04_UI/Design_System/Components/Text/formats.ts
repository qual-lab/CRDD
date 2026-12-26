/** 太さの名前。状態ではなく、どの視覚階層にも親が任意に指定できる。 */
export const weights=['Regular','Medium','Semibold','Bold'] as const
export type Weight=typeof weights[number]

/** 視覚階層の標準書式。書体・Base の尺度・標準の太さを持つ。用途名・親の名前は持たない。 */
export const variants={
 DisplayLarge:{family:'Sans',scale:'XXLarge',weight:'Semibold'},
 HeadingLarge:{family:'Sans',scale:'XLarge',weight:'Bold'},
 HeadingMedium:{family:'Sans',scale:'Large',weight:'Semibold'},
 HeadingSmall:{family:'Sans',scale:'Medium',weight:'Semibold'},
 BodyLarge:{family:'Sans',scale:'Small',weight:'Regular'},
 BodyMedium:{family:'Sans',scale:'XSmall',weight:'Regular'},
 BodySmall:{family:'Sans',scale:'XXSmall',weight:'Regular'},
 MonoMedium:{family:'Mono',scale:'XSmall',weight:'Regular'},
 MonoSmall:{family:'Mono',scale:'XXSmall',weight:'Medium'}
} as const satisfies Record<string,{family:'Sans'|'Mono';scale:string;weight:Weight}>
export type Variant=keyof typeof variants
export const families={Display:['DisplayLarge'],Heading:['HeadingLarge','HeadingMedium','HeadingSmall'],Body:['BodyLarge','BodyMedium','BodySmall'],Mono:['MonoMedium','MonoSmall']} as const satisfies Record<string,readonly Variant[]>

export type FormatProps={variant?:Variant|undefined;weight?:Weight|undefined}
/** weight を省略すると Variant の標準の太さ。指定した場合は Base の太さを直接参照する。 */
export function textProps({variant='BodyLarge',weight}:FormatProps){
 return {'data-text':variant,'data-weight':weight}
}
