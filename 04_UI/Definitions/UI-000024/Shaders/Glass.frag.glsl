// 磨いた黒いガラスの表面。細い反射と黒縁、四辺の淡い光、内側の陰影だけを描く。
// 背後の画像は読まない。出力はストレートアルファ、座標は左下原点。
// 光源・曲率・色の位置は固定し、uMaterial（strength）は黒縁・反射・淡い光の寄与だけを変える。0 でも元の反射は残る。
// uTint（tint）は、四辺の淡い光の色だけを強める。帯が細くなる小さな面で、光の色と向きを見分けられるようにする。
// scale は面の大きさに応じた帯の縮み、lens は小さな面のガラスの薄さ（薄いほど、広い反射を減らし、光を縁へ集める）。どちらも 155×105 以上で 1 になり、大きな面の姿を変えない。
precision highp float;
uniform vec2 uResolution;
uniform vec2 uSize;
uniform float uRadius;
uniform float uMaterial;
uniform float uTint;
float spot(vec2 p,vec2 center,vec2 w){vec2 delta=(p-center)/w;return exp(-.5*dot(delta,delta));}

float boxSDF(vec2 p,vec2 halfSize,float r){
 vec2 q=abs(p)-halfSize+r;
 return min(max(q.x,q.y),0.)+length(max(q,0.))-r;
}
float lobe(vec3 r,vec3 axis,float power){return pow(max(dot(r,normalize(axis)),0.),power);}
void main(){
 vec2 xy=gl_FragCoord.xy/uResolution*uSize;
 vec2 p=xy-uSize*.5;
 vec2 halfSize=uSize*.5-vec2(.5);
 float radius=min(uRadius,min(halfSize.x,halfSize.y));
 float dist=boxSDF(p,halfSize,radius);
 if(dist>1.){gl_FragColor=vec4(0.);return;}
 float z=-dist;float aa=max(.65,uSize.x/uResolution.x);
 float mask=1.-smoothstep(-aa,aa,dist);
 float scale=clamp(min(halfSize.x/77.,halfSize.y/52.),.28,1.);
 float lens=mix(.42,1.,smoothstep(.4,1.,scale));
 vec2 g=vec2(boxSDF(p+vec2(.35,0.),halfSize,radius)-boxSDF(p-vec2(.35,0.),halfSize,radius),
 boxSDF(p+vec2(0.,.35),halfSize,radius)-boxSDF(p-vec2(0.,.35),halfSize,radius));
 vec2 outwards=g/max(length(g),.0001);
 float curve=clamp(1.-z/(min(7.,uSize.y*.17)*lens),0.,.995);
 float tilt=pow(curve,1.38)*.91+.105*exp(-max(z,0.)/(12.*lens));
 tilt=clamp(tilt,0.,.988);
 vec3 edgeNormal=normalize(vec3(outwards*tilt,sqrt(1.-tilt*tilt)));
 vec2 t=p/halfSize;
 vec2 slope=0.225*t*(.82+.18*dot(t,t));
 vec3 faceNormal=normalize(vec3(slope,1.));
 vec3 n=normalize(edgeNormal+vec3(faceNormal.xy,faceNormal.z-1.)*smoothstep(4.,18.,z));
 vec3 i=vec3(0.,0.,-1.);
 vec3 rr=reflect(i,n);
 vec2 lp=p*vec2(141./max(halfSize.x,1.),96./max(halfSize.y,1.));
 float f0=.03746;
 float f=f0+(1.-f0)*pow(1.-n.z,5.);
 float loc=.07+.93*exp(-pow((lp.x+82.)/73.,2.));
 float upper=lobe(rr,vec3(-.07,.77,-.63),15.)*loc;
 float left=lobe(rr,vec3(-.83,.04,-.55),17.)*(.30+.70*exp(-pow((lp.y-44.)/45.,2.)));
 float lower=lobe(rr,vec3(.13,-.78,-.62),22.)*(.2+.8*exp(-pow((lp.x-88.)/46.,2.)));
 float soft=lobe(rr,vec3(-.30,.45,.84),6.);
 vec3 reflected=(upper*vec3(4.8,4.85,4.95)+left*vec3(3.4,3.5,3.6)+lower*vec3(2.6,2.7,2.85)+soft*.10+vec3(.018));
 float narrow=lobe(rr,vec3(-.03,.76,-.64),52.)*loc;
 reflected+=narrow*vec3(3.,3.05,3.1);
 float polish=lobe(rr,vec3(-.15,.95,-.15),5.5)*loc;
 reflected+=polish*vec3(1.65,1.69,1.75);
  float inside=max(z,0.);
  float topWeight=max(outwards.y,0.)*(.07+.93*exp(-pow((lp.x+86.)/90.,2.)));
  float leftWeight=max(-outwards.x,0.)*(.06+.94*exp(-pow((lp.y-58.)/68.,2.)));
  float angleTop=lobe(rr,vec3(-.05,.68,.73),1.7);
  float angleLeft=lobe(rr,vec3(-.68,.05,.73),1.7);
  float shoulderLight=(topWeight*angleTop+leftWeight*angleLeft*.82)*exp(-inside/(min(12.,uSize.y*.28)*lens))*lens;
  float interiorGain=1.+.65*smoothstep(2.5,7.0,inside)*smoothstep(.42,1.,lens);
  reflected+=shoulderLight*vec3(2.5,2.53,2.6)*smoothstep(.5,2.0,inside)*interiorGain;
 vec2 cornerDistance=max((halfSize-vec2(radius))-abs(p),vec2(0.));
 float cornerLocal=exp(-dot(cornerDistance,cornerDistance)/pow(min(34.,uSize.y*.35),2.));
 float rt=lobe(rr,vec3(.54,.54,-.65),8.);
 float rb=lobe(rr,vec3(.54,-.54,-.65),8.);
 float lb=lobe(rr,vec3(-.54,-.54,-.65),8.);
 float cornerFill=cornerLocal*(rt*1.08+rb*1.34+lb*.78);
 reflected+=cornerFill*vec3(.97,.99,1.);
 float rightFill=lobe(rr,vec3(.78,.0,-.63),14.)*(.045+.11*exp(-pow((lp.y+13.)/63.,2.)));
 reflected+=rightFill*vec3(.97,.99,1.);
 vec3 glass=reflected*f;
 glass+=vec3(.010,.011,.013);
 float face=max(dot(outwards,normalize(vec2(-.65,.75))),0.);
 glass+=vec3(.025,.027,.03)*face*exp(-max(z,0.)/(4.2*lens));
 float opacity=max(1.-.88*(1.-f),max(glass.r,max(glass.g,glass.b)));

 if(uMaterial>0.){
   float d=max(z,0.);
   float side=abs(outwards.y);
   // 細い反射は、画素の間へ落ちて二本分に滲まないよう、外側の一画素の内へ置く。
   float rim=exp(-pow(abs(d-max(1.,1.54*scale))/max(.52,.63*scale),2.));
   float outer=1.-smoothstep(.3*scale,1.6*scale,d);
   float band=exp(-d/(5.*scale))*lens;
   float strength=uMaterial;
   glass*=1.-.87*outer*strength;
   opacity=1.-(1.-opacity)*(1.-.87*outer*strength);
   glass+=strength*(vec3(.84)*rim*(.047+.46*pow(side,3.)*(.65+.35*cos(t.x*3.+outwards.y)))+vec3(.039,.042,.047)*side*band);
   // 薄いガラスは、広い反射の代わりに、光源のある左上から上辺の中央を細く光らせる。
   glass+=strength*(1.-lens)*vec3(.82,.84,.88)*rim*pow(max(outwards.y,0.),2.)*(.10+.62*exp(-pow((t.x+.42)/.52,2.)));
   vec2 uvLocal=t*vec2(160.5,81.5);
   vec3 violet=mix(vec3(.051,.032,.083),vec3(.066,.038,.099),smoothstep(-1.,1.,(uvLocal.x-(158.))/18.))*spot(uvLocal,vec2(158.,12.),vec2(18.,45.))+mix(vec3(.083,.053,.018),vec3(.086,.063,.028),smoothstep(-1.,1.,(uvLocal.x-(-157.))/18.))*spot(uvLocal,vec2(-157.,-1.),vec2(18.,46.));
   vec3 moon=mix(vec3(.014,.070,.077),vec3(.060,.045,.097),smoothstep(-1.,1.,(uvLocal.x-(17.))/100.))*spot(uvLocal,vec2(17.,-80.),vec2(100.,16.))+mix(vec3(.036,.042,.046),vec3(.046,.053,.061),smoothstep(-1.,1.,(uvLocal.x-(-7.))/82.))*spot(uvLocal,vec2(-7.,82.),vec2(82.,16.));
   vec3 iridescence=violet*.78+moon*.80;
   float shade=.23*lens;
   glass+=strength*uTint*iridescence*1.58/lens*smoothstep(-.1,1.4*scale,d)*exp(-pow(abs(d-3.5*scale)/(9.5*scale*lens),2.));
   glass*=1.-shade*exp(-pow(abs(d-5.*scale)/(3.*scale),2.));
   opacity=max(opacity,max(glass.r,max(glass.g,glass.b)));
 }
 gl_FragColor=vec4(clamp(glass/max(opacity,.001),0.,1.),opacity*mask);
}
