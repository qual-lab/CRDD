import {attr,bind,choose,type Definition,equals,given,not,present,solid,style} from '@crdd/design'

/** 視覚階層の標準書式。書体・Base の尺度・標準の太さを持つ。用途名・親の名前は持たない。 */
const variants={
 DisplayLarge:{family:'Sans',scale:'XXLarge',weight:'Semibold'},
 HeadingLarge:{family:'Sans',scale:'XLarge',weight:'Bold'},
 HeadingMedium:{family:'Sans',scale:'Large',weight:'Semibold'},
 HeadingSmall:{family:'Sans',scale:'Medium',weight:'Semibold'},
 BodyLarge:{family:'Sans',scale:'Small',weight:'Regular'},
 BodyMedium:{family:'Sans',scale:'XSmall',weight:'Regular'},
 BodySmall:{family:'Sans',scale:'XXSmall',weight:'Regular'},
 MonoMedium:{family:'Mono',scale:'XSmall',weight:'Regular'},
 MonoSmall:{family:'Mono',scale:'XXSmall',weight:'Medium'}
} as const
/** 太さの名前。状態ではなく、どの視覚階層にも親が任意に指定できる。 */
const weights=['Regular','Medium','Semibold','Bold']
const base='Base.Typography.'
export default {
 kind:'Components',owner:'Text',
 types:{TextTone:['Strong','Secondary','Muted','Increase','Decrease']},
 properties:{
  weight:{type:'text?',of:weights,note:'省くと Variant の標準の太さ。置いた側が Text.FontWeight を指定したときは、そちらを使う'},
  tone:{type:'TextTone?',note:'単独で置く文字の、情報としての強さと意味の色。大きさ・太さとは別に決める。Strong は最初に認識してほしいもの、Secondary は主情報の説明、Muted は必要なときだけ参照する付随情報。省くと置いた場所の色。部品の中の文字の色は、その部品が持つ'},
  lines:{type:'text?',of:['One','OneEnd','Keep','Anywhere','Natural','Two','Written','SourceWrapped'],note:'文字の収め方。省くと置いた場所に従う'},
  role:{type:'text?',of:['Block','Paragraph','Heading1','Heading2','Heading3','Strong','Code','Status','Alert'],note:'文字の意味。省くと、文の一部。大きさとは別に決める'},
  children:'slot'
 },
 // 標準書式：Variant ごとに4属性。太さの優先順は、置いた場所の Text.FontWeight、weight で選んだ Weight.FontWeight、Variant の標準。
 styles:Object.fromEntries(Object.entries(variants).map(([name,{family,scale,weight}])=>[name,{...(name==='BodyLarge'?{select:{}}:{}),extends:{from:'Frame.Base',reason:'部品の枠に共通の属性'},tokens:[
  attr('Text','FontFamily',base+family+'.FontFamily'),
  attr('Text','FontSize',base+scale+'.FontSize'),
  attr('Text','FontWeight',base+weight+'.FontWeight'),
  attr('Text','LineHeight',base+scale+'.LineHeight'),
  // weight で選ぶ太さと、tone で選ぶ意味の色。指定がなければ、太さは Variant の標準、色は置いた場所の文字色のまま。
  attr('Weight','FontWeight',Object.fromEntries(weights.map(w=>[w,base+w+'.FontWeight'])),{kinds:true}),
  attr('Tone','Fill',{Strong:solid('Base.Structural.Strong.Color'),Secondary:solid('Base.Structural.Secondary.Color'),Muted:solid('Base.Structural.Muted.Color'),Increase:solid('Base.Change.Added.Color'),Decrease:solid('Base.Change.Removed.Color')},{role:'Text',kinds:true})
 ]}])),
 composition:{part:'Text',of:'@Text',
  props:{
   role:choose(present('role'),bind('role'),choose(equals('variant','MonoMedium'),'Code')),lines:bind('lines'),
   kind:{Weight:choose(not(given('Text.FontWeight')),bind('weight')),Tone:bind('tone')}
  },
  appearance:{Numeric:'Tabular',FontWeight:style('Weight.FontWeight'),Fill:style('Tone.Fill')},
  children:[{value:bind('children')}]
 }
} satisfies Definition
