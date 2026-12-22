// ---------- close-up: the real skin and iris head, traced once, carried onto every other shape ----------
// One expensive trace of the full head mesh (an offline path trace: subsurface skin, tear meniscus, lashes, the iris bake
// through the cornea) is the ground truth. The live view draws the same mesh, turns its lids about the corner line by
// this page's lid solve, turns the ball with the gaze, and colours each point with the ray the trace sent to that
// point at rest, times the change in its own lighting (one light, the trace's). Points the trace never saw fall back
// to the trace's average colour for their part.
// the data comes in files under 1 MB each (pack_cu.py): the meshes as 16-bit points, the trace as its own images
let CU=null;
const cuBuild=D=>{
const sec=document.getElementById('cuSec'),cvs=document.getElementById('cuCv'),hud=document.getElementById('cuHud');
const g2=cvs.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
if(!g2){hud.textContent='This browser has no WebGL2, so only the traced picture shows.';}
const M=D.meta;
const bytes=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u.buffer};
const f32=s=>{if(typeof s==='string')return new Float32Array(bytes(s));const q=new Int16Array(bytes(s.d)),o=new Float32Array(q.length);for(let i=0;i<q.length;i++)o[i]=q[i]*s.s;return o};
const u32=s=>typeof s==='string'?new Uint32Array(bytes(s)):Uint32Array.from(new Uint16Array(bytes(s.d)));
const img=(s,t)=>new Promise((r,j)=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>j(new Error('image '+String(s).slice(0,40)));i.src=/\.(jpg|png)$/.test(s)?CU_DATA+s:'data:image/'+t+';base64,'+s});
// the eye's own frame: z along its axis, x toward the ear (+x here), y up
const AX=M.AX,ex0=nrm(sub([1,0,0],mul(AX,AX[0]))),ey0=cross(AX,ex0);
const toE=p=>[dot(p,ex0),dot(p,ey0),dot(p,AX)],R=M.R,k=R/R0;
const CH=M.iris.cornea_h??1.2,CRR=M.iris.cornea_r??7.8;   // cornea apex over the globe and its radius, from the eye model (cu.json)
const ENe=toE(M.EN),EXe=toE(M.EX),tab=lidTable(ENe,EXe,R);
const uE=nrm(sub(ENe,EXe)).map(v=>-v),mE=mul(add(ENe,EXe),.5),vE=nrm(sub(mE,mul(uE,dot(uE,mE)))),wE=cross(uE,vE);
const tOf=p=>{const nn=nrm(cross(uE,sub(p,ENe)));let t=Math.atan2(dot(nn,vE),dot(nn,wE));const t0=tab.ts[0];while(t<t0)t+=Math.PI;while(t>=t0+Math.PI)t-=Math.PI;return t};
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]};
const tU0=med(M.wetU.map(p=>tOf(toE(p)))),tL0=med(M.wetL.map(p=>tOf(toE(p))));
const yU0=yAt(pencil(ENe,EXe,tU0,R,80)),yL0=yAt(pencil(ENe,EXe,tL0,R,80));
const tUr=lookup(tab,yU0),tLr=lookup(tab,yL0),apex=R+1.154*k,shut=SHUT*k;
// which way a turn of the plane turns its points about the corner line (world frame)
const uW=nrm(sub(M.EX,M.EN)),fromE=v=>add(add(mul(ex0,v[0]),mul(ey0,v[1])),mul(AX,v[2]));
const nnAt=t=>fromE(add(mul(wE,Math.cos(t)),mul(vE,Math.sin(t))));
const sgn=dot(rot(nnAt(tU0),uW,.1),nnAt(tU0+.1))>dot(rot(nnAt(tU0),uW,-.1),nnAt(tU0+.1))?1:-1;
const st={mode:'live',yaw:0,pit:0,sac:null,ptr:null,explode:1,wire:true,orb:[.35,-.15],drag:null,dirty:true,key:'',ms:0,kI:1,ready:false};
if(!g2)return{st,M};
const gl=g2;
// ---- shaders ----
const VS=`#version 300 es
precision highp float;precision highp int;
in vec3 aP,aN;in float aW;
uniform mat4 uVP;uniform vec3 uEN,uU,uAXg,uOff;uniform float uDu,uDl,uDuS,uDlS,uR;uniform mat3 uRg;uniform int uKind;
out vec3 vR,vP,vN,vNr,vS,vNs;out float vW,vHug,vLt;
vec3 rotA(vec3 v,vec3 a,float t){float c=cos(t),s=sin(t);return v*c+cross(a,v)*s+a*dot(a,v)*(1.-c);}
float wr(){return aW>25.?1.:aW<-25.?-1.:aW>5.?aW-10.:aW<-5.?aW+10.:aW;}
void lid(float du,float dl,vec3 ax,out vec3 p,out vec3 n){p=aP;n=aN;float w=wr(),a=w>0.?du*w:dl*(-w);
  if(abs(a)>1e-6){float L0=length(aP),kk=clamp(abs(w),0.,1.);
    p=rotA(aP-uEN,uU,a)+uEN;p=mix(p,normalize(p)*L0,kk);n=rotA(aN,uU,a);
    // a lid riding over the cornea keeps its rest height over the eye's surface
    if(kk>.3&&L0<uR+3.){vec3 cc=ax*(uR+CH-CRR),d=p-cc;float need=CRR+(L0-uR);if(dot(p,ax)>0.&&length(p-ax*dot(p,ax))<5.9&&length(d)<need)p=cc+normalize(d)*need;}}}
void main(){
  vec3 p,n;vR=aP;vNr=aN;vW=wr();vHug=abs(aW)>5.&&abs(aW)<25.?1.:0.;vLt=abs(aW)>25.?abs(aW)-30.:0.;vS=aP;vNs=aN;
  if(uKind==1){p=uRg*aP;n=uRg*aN;}
  else{lid(uDu,uDl,uAXg,p,n);lid(uDuS,uDlS,normalize(vec3(${AX[0]},${AX[1]},${AX[2]})),vS,vNs);}
  vP=p;vN=n;gl_Position=uVP*vec4(p+uOff,1.);
}`;
const FS_DEPTH=`#version 300 es
precision highp float;precision highp int;in float vHug;uniform int uKind,uNoHug;out vec4 o;void main(){if(uNoHug==1&&vHug>.5)discard;o=vec4(uKind==1?1.:0.,0,0,1);}`;
const FS_LIVE=`#version 300 es
precision highp float;precision highp int;
in vec3 vR,vP,vN,vNr,vS,vNs;in float vW,vLt;
uniform sampler2D uTr,uRD,uSN,uSR,uIA,uIH,uTS,uRDS,uSS,uEM,uBT;uniform int uHasBall;uniform float uDu,uDl,uDuS,uDlS;uniform vec3 uAX0;
vec3 rotA3(vec3 v,vec3 a,float t){float c=cos(t),s=sin(t);return v*c+cross(a,v)*s+a*dot(a,v)*(1.-c);}uniform mat4 uCam,uLV;uniform vec3 uL,uCamP,uAXg,uE1,uE2,uFallS,uFallE,uPupC;
uniform float uR,uAmb,uKI,uPup,uDiscC,uRad;uniform int uKind,uRtx;out vec4 o;
float lin(float z){float n=100.,f=200.;return 2.*n*f/(f+n-(2.*z-1.)*(f-n));}
float sh(sampler2D m,vec3 p,vec3 n){vec4 c=uLV*vec4(p+n*.04,1.);vec3 s=c.xyz*.5+.5;float v=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)v+=s.z-.0015>texture(m,s.xy+vec2(i,j)/1024.).r?0.:1.;return v/9.;}
const float EXPO=3.14159265; // the traces are exposed so a white diffuser facing the light reads 1
vec3 dec(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c))/EXPO;}
vec3 enc(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
void main(){
  vec3 n=normalize(gl_FrontFacing?vN:-vN),nr=normalize(gl_FrontFacing?vNr:-vNr);
  float sNow=uAmb+max(dot(n,uL),0.)*(uRtx==1?sh(uSN,vP,n):1.);
  vec3 col;
  if(uKind==2){ // lashes: drawn here, shadowed by the same light; dark at the root, paler toward the thinner tip (albedo root 0.15 0.10 0.10 to tip 0.6 0.5 0.5, the 57-person lash reconstruction, CGF 43(2) 15040)
    vec3 al=mix(vec3(.15,.10,.10),vec3(.6,.5,.5),pow(vLt,1.5));vec3 hv=normalize(uL+normalize(uCamP-vP));
    col=al/EXPO*sNow+vec3(.04)*pow(max(dot(n,hv),0.),24.)*(uRtx==1?sh(uSN,vP,n):1.);}
  else{
  if(uRtx==0){ // RTX off: plain raster shading, one light, no shadows, no traced skin, wetness or scattering
    if(uKind==3||length(vR)<uR+.6&&uKind!=1)discard;
    col=(uKind==1?vec3(.604,.559,.439):vec3(.382,.229,.172))/EXPO*sNow;}
  else{
    // reference A: the open trace, seen from the camera at rest; reference B: the shut trace (lids only)
    vec4 c=uCam*vec4(vR,1.);vec2 ug=c.xy/c.w*.5+.5,uv=vec2(ug.x,1.-ug.y);float z=c.z/c.w*.5+.5;
    bool inA=uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.;
    bool vis=inA&&lin(z)<lin(texture(uRD,ug).r)+.08;
    // the white of the eye: where it has not moved on screen the trace is used as it is; once the ball turns, only
    // pixels clear of the lid edges and the inner corner are carried along (the mask), so no lid rides on the ball
    vec4 cn=uCam*vec4(vP,1.);vec2 un=cn.xy/cn.w*.5+.5;bool still=length((un-ug)*vec2(960.,640.))<1.5;
    bool sA=vis&&(uKind!=1||still||texture(uEM,ug).r>.5);
    vec4 cb=uCam*vec4(vS,1.);vec2 gb=cb.xy/cb.w*.5+.5,ub=vec2(gb.x,1.-gb.y);float zb=cb.z/cb.w*.5+.5;
    bool sB=uKind!=1&&ub.x>0.&&ub.x<1.&&ub.y>0.&&ub.y<1.&&lin(zb)<lin(texture(uRDS,gb).r)+.08;
    vec3 ns=normalize(gl_FrontFacing?vNs:-vNs);
    float sRA=uAmb+max(dot(nr,uL),0.)*sh(uSR,vR,nr),sRB=uAmb+max(dot(ns,uL),0.)*sh(uSS,vS,ns);
    vec3 A=dec(texture(uTr,uv).rgb)/max(sRA,.02),B=dec(texture(uTS,ub).rgb)/max(sRB,.02),base;
    float wb=clamp(vW>0.?uDu/uDuS:uDl/uDlS,0.,1.);
    if(uKind==1&&uHasBall==1){ // the eyeball baked alone: every point of it the camera faces, lit by the one light, nothing over it
      base=dec(texture(uBT,uv).rgb)/max(uAmb+max(dot(nr,uL),0.),.02);}
    else if(sA&&sB)base=mix(A,B,wb);else if(sA)base=A;else if(sB)base=B;
    else if(uKind==1){ // white of the eye the trace never saw: the nearest seen white toward the cornea, along its great circle
      base=uFallE;vec3 ax=normalize(cross(vR,uAX0));
      for(int i=1;i<=60;i++){vec3 q=rotA3(vR,ax,float(i)*.015);vec4 cq=uCam*vec4(q,1.);vec2 gq=cq.xy/cq.w*.5+.5;
        if(lin(cq.z/cq.w*.5+.5)<lin(texture(uRD,gq).r)+.08&&texture(uEM,gq).r>.5){vec3 nq=normalize(q);base=dec(texture(uTr,vec2(gq.x,1.-gq.y)).rgb)/max(uAmb+max(dot(nq,uL),0.)*sh(uSR,q,nq),.02);break;}}
    }else{if(uKind==3||length(vR)<uR+.6)discard;base=uFallS;} // lining on the globe the trace never saw: it lies behind the ball
    col=base*sNow;}
    if(uKind==1){
      vec3 q=vP;float az=dot(q,uAXg);vec3 lat=q-uAXg*az;float lr=length(lat);
      vec3 cc=uAXg*(uR+CH-CRR),nc=normalize(q-cc),dv=normalize(q-uCamP);
      if(az>0.&&lr<5.9){
        // the iris bake seen through the cornea (one refracting surface, n 1.336), its tissue moved by the pupil (the even map)
        vec3 rd=refract(dv,nc,1./1.336);vec3 pl=uAXg*(uR+CH-3.6);float t=dot(pl-q,uAXg)/dot(rd,uAXg);vec3 h=q+rd*t;
        vec3 sp=h-uAXg*dot(h,uAXg);float x=dot(sp,uE1),y=dot(sp,uE2),r=length(vec2(x,y));
        float a=5.9,p0=2.3,p1=uPup;vec3 ic;
        if(r<p1){ic=uPupC;}
        else{float r0=a-(a-r)*(a-p0)/(a-p1);vec2 xy=vec2(x,y)*(r0/max(r,1e-4));vec2 tc=vec2((xy.x+6.2)/12.4,(6.2-xy.y)/12.4);
          vec3 al=dec(texture(uIA,tc).rgb);float e=1./256.;
          float hx=texture(uIH,tc+vec2(e,0)).r-texture(uIH,tc-vec2(e,0)).r,hy=texture(uIH,tc-vec2(0,e)).r-texture(uIH,tc+vec2(0,e)).r;
          float s=(${(M.iris.h1-M.iris.h0).toFixed(4)})/(2.*12.4/256.);vec3 nI=normalize(uAXg-uE1*hx*s-uE2*hy*s);
          vec3 lt=-refract(-uL,nc,1./1.336);float li=uAmb+max(dot(nI,lt),0.)*sh(uSN,h,uAXg);
          ic=al*li*uKI;}
        col=mix(ic,col,smoothstep(5.6,5.9,lr));
      }
      if(uRtx==1&&az>0.&&lr<6.2){ // the tear film over the cornea as a mirror (Fresnel, n 1.337: 2.5 % straight on)
        vec3 rf=reflect(dv,nc);float F=.025+.975*pow(1.-max(dot(-dv,nc),0.),5.);
        // the room it mirrors: a dim sky above, a darker floor below, and the upper lid with its lashes, dark skin, over
        // the top of the cornea (where the mirrored ray climbs past the lid's edge). Values in paper-white units, GUESSED.
        float up_=rf.y,lidOcc=smoothstep(.30,.45,up_)*step(0.,rf.z);
        vec3 env=mix(vec3(.10,.10,.11),vec3(.42,.44,.48),smoothstep(-.6,.6,up_));env=mix(env,vec3(.05,.035,.03),lidOcc);
        col+=env/EXPO*F*(1.-smoothstep(5.9,6.2,lr));
        // the light: the 6 degree disc, its rim softened by the tear film's ripple (surface slope spread about 1 degree,
        // GUESSED; tear-film breakup and ripple are measured by interferometry but not as slopes)
        vec3 nt=normalize(nc+.0035*vec3(sin(q.x*9.1+q.y*4.3)+.5*sin(q.y*17.+2.),sin(q.y*8.3-q.x*5.2)+.5*sin(q.x*15.-1.),0.));
        float ca=dot(reflect(dv,nt),uL),w=.003;
        col+=vec3(uRad*F)*smoothstep(uDiscC-w,uDiscC+w,ca)*sh(uSN,vP,nc);}
    }
  }
  // a highlight past white rolls off instead of clipping flat (a film shoulder from 0.8)
  vec3 x=col*EXPO;x=mix(x,.8+.2*(1.-exp(-(x-.8)/.2)),step(.8,x));
  o=vec4(enc(x),1.);
}`;
const FS_CLAY=`#version 300 es
precision highp float;precision highp int;in vec3 vR,vP,vN,vNr,vS,vNs;in float vW;uniform vec3 uCol,uL,uV,uIc,uE1,uE2;uniform int uKind;uniform sampler2D uIA;uniform float uLine;out vec4 o;
void main(){if(uLine>.5){o=vec4(.11,.09,.12,1.);return;}
  vec3 n=normalize(gl_FrontFacing?vN:-vN);float d=.25+.55*max(dot(n,uL),0.)+.3*max(dot(n,uV),0.);vec3 c=uCol;
  if(uKind==5){vec3 q=vR-uIc;vec2 tc=vec2((dot(q,uE1)+6.2)/12.4,(6.2-dot(q,uE2))/12.4);c=texture(uIA,tc).rgb;d=1.;}
  o=vec4(pow(c*d,vec3(1./1.15)),1.);}`;
const FS_TEX=`#version 300 es
precision highp float;precision highp int;in vec2 vT;uniform sampler2D uT;out vec4 o;void main(){o=texture(uT,vT);}`;
const VS_TEX=`#version 300 es
in vec2 aQ;out vec2 vT;void main(){vT=vec2(aQ.x*.5+.5,.5-aQ.y*.5);gl_Position=vec4(aQ,0,1);}`;
const prog=(v,f)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const sh=gl.createShader(t);gl.shaderSource(sh,s.replace('\n','\n#define CH '+CH.toFixed(4)+'\n#define CRR '+CRR.toFixed(4)+'\n'));gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(sh));gl.attachShader(p,sh)}
  gl.bindAttribLocation(p,0,'aP');gl.bindAttribLocation(p,1,'aN');gl.bindAttribLocation(p,2,'aW');gl.bindAttribLocation(p,0,'aQ');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))console.error(gl.getProgramInfoLog(p));
  const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name]=gl.getUniformLocation(p,a.name)}return{p,u}};
const PD=prog(VS,FS_DEPTH),PL=prog(VS,FS_LIVE),PC=prog(VS,FS_CLAY),PT=prog(VS_TEX,FS_TEX);
// ---- meshes ----
const mkMesh=(m,kind,wire)=>{const P_=f32(m.p),N_=f32(m.n),W_=m.w?f32(m.w):new Float32Array(P_.length/3),F_=u32(m.f);
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  [[P_,3],[N_,3],[W_,1]].forEach(([a,s],i)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,s,gl.FLOAT,false,0,0)});
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,F_,gl.STATIC_DRAW);
  let eb=null,ne=0;if(wire){const S=new Set(),E_=[];for(let i=0;i<F_.length;i+=3)for(let j=0;j<3;j++){let a=F_[i+j],b=F_[i+(j+1)%3];if(a>b)[a,b]=[b,a];const key=a*1048576+b;if(!S.has(key)){S.add(key);E_.push(a,b)}}
    eb=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,eb);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(E_),gl.STATIC_DRAW);ne=E_.length;gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib)}
  gl.bindVertexArray(null);return{vao,ib,eb,n:F_.length,ne,kind,P:P_}};
const skin=mkMesh(D.skin,0,true),eye=mkMesh(D.eye,1,true),lash=mkMesh(D.lash,2,false),men=mkMesh(D.men,0,true);
// the unfold view's extra parts: the eye split into cornea and sclera at the limbus, the iris disc, the vessels
const split=()=>{const P_=f32(D.eye.p),F_=u32(D.eye.f),cl=Math.cos(31*D2R),a=[],b=[];
  for(let i=0;i<F_.length;i+=3){let s=0;for(let j=0;j<3;j++){const v=F_[i+j];s+=(P_[3*v]*AX[0]+P_[3*v+1]*AX[1]+P_[3*v+2]*AX[2])/Math.hypot(P_[3*v],P_[3*v+1],P_[3*v+2])}(s/3>cl?a:b).push(F_[i],F_[i+1],F_[i+2])}
  return[a,b]};
const [corF,sclF]=split();
const subMesh=(F_,kind)=>{const P_=f32(D.eye.p),N_=f32(D.eye.n),vao=gl.createVertexArray();gl.bindVertexArray(vao);
  [[P_,3],[N_,3],[new Float32Array(P_.length/3),1]].forEach(([a,s],i)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,s,gl.FLOAT,false,0,0)});
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(F_),gl.STATIC_DRAW);gl.bindVertexArray(null);return{vao,n:F_.length,kind}};
const cornea=subMesh(corF,1),sclera=subMesh(sclF,1);
const irisDisc=(()=>{const N=72,p=[],nn=[],f=[];const c=mul(AX,R+CH-3.6);p.push(...c);nn.push(...AX);
  for(let i=0;i<=N;i++){const a=TAU*i/N,q=add(c,add(mul(ex0,5.9*Math.cos(a)),mul(ey0,5.9*Math.sin(a))));p.push(...q);nn.push(...AX);if(i)f.push(0,i,i+1)}
  // the disc's own (x, y) in the iris frame go in as rest positions for the clay shader's texture lookup
  const P_=new Float32Array(p),vao=gl.createVertexArray();gl.bindVertexArray(vao);  [[P_,3],[new Float32Array(nn),3],[new Float32Array(P_.length/3),1]].forEach(([a,s],i)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,s,gl.FLOAT,false,0,0)});
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(f),gl.STATIC_DRAW);gl.bindVertexArray(null);return{vao,n:f.length,kind:5}})();
const ves=(()=>{const P_=f32(D.ves),vao=gl.createVertexArray();gl.bindVertexArray(vao);const N_=new Float32Array(P_.length);for(let i=0;i<P_.length;i+=3){const l=Math.hypot(P_[i],P_[i+1],P_[i+2]);N_[i]=P_[i]/l;N_[i+1]=P_[i+1]/l;N_[i+2]=P_[i+2]/l}
  [[P_,3],[N_,3],[new Float32Array(P_.length/3),1]].forEach(([a,s],i)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,s,gl.FLOAT,false,0,0)});gl.bindVertexArray(null);return{vao,n:P_.length/3}})();
const quad=(()=>{const vao=gl.createVertexArray();gl.bindVertexArray(vao);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null);return vao})();
// ---- matrices (column-major) ----
const m4=(a)=>new Float32Array(a);
const mmul=(A,B)=>{const C=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=A[k*4+j]*B[i*4+k];C[i*4+j]=s}return C};
const look=(e,t,up)=>{const z=nrm(sub(e,t)),x=nrm(cross(up,z)),y=cross(z,x);return m4([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])};
const persp=(tx,ty,n,f)=>m4([1/tx,0,0,0,0,1/ty,0,0,0,0,-(f+n)/(f-n),-1,0,0,-2*f*n/(f-n),0]);
const CAM=M.cam,VPc=mmul(persp(M.tn,M.tn/M.aspect,100,200),look(CAM,[CAM[0],CAM[1],CAM[2]-1],[0,1,0]));
const L=nrm(M.light),lx=nrm(cross([0,1,0],L)),ly=cross(L,lx);
const LV=m4([lx[0]/22,ly[0]/22,-L[0]/30,0,lx[1]/22,ly[1]/22,-L[1]/30,0,lx[2]/22,ly[2]/22,-L[2]/30,0,0,0,0,1]);
// ---- render targets ----
const W0=960,H0=640;cvs.width=W0;cvs.height=H0;
const depthT=(w,h)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const[p,v]of[[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
  const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,t,0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return{t,fb,w,h}};
const RD=depthT(W0,H0),RDS=depthT(W0,H0),SR=depthT(1024,1024),SS=depthT(1024,1024),SN=depthT(1024,1024);
const tex=(im,mip)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
let TR=null,TRL=null,TS=null,EM=null,BT=null,IA=null,IH=null,fallS=[.2,.1,.07],fallE=[.4,.38,.33],pupC=[.004,.004,.006],trPix=null;
// ---- per-frame lid and gaze state ----
function lidState(){
  const e1=E[1],b=e1.b||0,m=e1.mod||{u:0,l:0};
  let yaw=st.yaw,pit=st.pit;
  if(st.mode!=='live'||!st.ptr){yaw=e1.yaw;pit=e1.pit}
  const yp=apex*Math.sin(pit*D2R),sh=shut+.4*yp;
  let up=(1-b)*(yU0+(P.mrd1-DEF.mrd1)+yp+m.u)+b*sh,lo=(1-b)*(yL0-(P.mrd2-DEF.mrd2)+.4*yp+m.l)+b*(sh-.05);
  if(up<lo+.05){const c=(up+lo)/2;up=c+.025;lo=c-.025}
  return{du:sgn*(lookup(tab,up)-tUr),dl:sgn*(lookup(tab,lo)-tLr),yaw,pit};
}
const gazeMat=(yaw,pit)=>{ // yaw toward the ear (+x), pitch up, about the eye's own axes
  const a=yaw*D2R,b=pit*D2R,rx=v=>rot(v,ex0,-b),ry=v=>rot(v,ey0,a);const c=[ex0,ey0,AX].map(v=>ry(rx(v)));
  // matrix taking rest to turned: columns = images of the world axes
  const Wx=[1,0,0],Wy=[0,1,0],Wz=[0,0,1],img=w=>{const ce=[dot(w,ex0),dot(w,ey0),dot(w,AX)];return add(add(mul(c[0],ce[0]),mul(c[1],ce[1])),mul(c[2],ce[2]))};
  return[img(Wx),img(Wy),img(Wz)];
};
function setDeform(pr,s,off){
  const G_=gazeMat(s.yaw,s.pit),AXg=add(add(mul(G_[0],AX[0]),mul(G_[1],AX[1])),mul(G_[2],AX[2]));
  gl.uniform3fv(pr.u.uEN,M.EN);gl.uniform3fv(pr.u.uU,uW);gl.uniform1f(pr.u.uDu,s.du);gl.uniform1f(pr.u.uDl,s.dl);gl.uniform1f(pr.u.uDuS,SHUTP.du);gl.uniform1f(pr.u.uDlS,SHUTP.dl);gl.uniform1f(pr.u.uR,R);
  gl.uniformMatrix3fv(pr.u.uRg,false,new Float32Array([...G_[0],...G_[1],...G_[2]]));gl.uniform3fv(pr.u.uAXg,AXg);gl.uniform3fv(pr.u.uOff,off||[0,0,0]);return{G_,AXg}};
const draw=(pr,m,kind)=>{gl.uniform1i(pr.u.uKind,kind);gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0)};
function depthPass(T_,VP,s,withLash){gl.bindFramebuffer(gl.FRAMEBUFFER,T_.fb);gl.viewport(0,0,T_.w,T_.h);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.clear(gl.DEPTH_BUFFER_BIT);gl.colorMask(false,false,false,false);
  gl.useProgram(PD.p);setDeform(PD,s);gl.uniform1i(PD.u.uNoHug,VP===VPc?0:1);gl.uniformMatrix4fv(PD.u.uVP,false,VP);draw(PD,skin,0);draw(PD,men,0);draw(PD,eye,1);if(withLash)draw(PD,lash,2);
  gl.colorMask(true,true,true,true);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
const REST={du:0,dl:0,yaw:0,pit:0},SHUTP={du:M.shut.du,dl:M.shut.dl,yaw:0,pit:0};
function bindT(pr,name,unit,t){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(pr.u[name],unit)}
function live(s,pup){
  depthPass(SN,LV,s,true);
  gl.viewport(0,0,W0,H0);gl.clearColor(.1,.07,.08,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
  const pr=PL;gl.useProgram(pr.p);const{G_,AXg}=setDeform(pr,s);gl.uniformMatrix4fv(pr.u.uVP,false,VPc);gl.uniformMatrix4fv(pr.u.uCam,false,VPc);gl.uniformMatrix4fv(pr.u.uLV,false,LV);
  bindT(pr,'uTr',0,TR);bindT(pr,'uRD',1,RD.t);bindT(pr,'uSN',2,SN.t);bindT(pr,'uSR',3,SR.t);bindT(pr,'uIA',4,IA);bindT(pr,'uIH',5,IH);bindT(pr,'uTS',6,TS);bindT(pr,'uRDS',7,RDS.t);bindT(pr,'uSS',8,SS.t);bindT(pr,'uEM',9,EM);bindT(pr,'uBT',10,BT||TR);gl.uniform1i(pr.u.uHasBall,BT?1:0);gl.uniform1i(pr.u.uRtx,T.rtx?1:0);gl.uniform3fv(pr.u.uAX0,AX);
  const e1=nrm(sub([1,0,0],mul(AX,AX[0]))),e2=cross(AX,e1),tg=v=>add(add(mul(G_[0],v[0]),mul(G_[1],v[1])),mul(G_[2],v[2]));
  gl.uniform3fv(pr.u.uE1,tg(e1));gl.uniform3fv(pr.u.uE2,tg(e2));gl.uniform3fv(pr.u.uL,L);gl.uniform3fv(pr.u.uCamP,CAM);
  gl.uniform3fv(pr.u.uFallS,fallS);gl.uniform3fv(pr.u.uFallE,fallE);gl.uniform3fv(pr.u.uPupC,pupC);
  gl.uniform1f(pr.u.uAmb,.15);gl.uniform1f(pr.u.uKI,st.kI);gl.uniform1f(pr.u.uPup,pup);gl.uniform1f(pr.u.uDiscC,Math.cos(M.disc_deg*D2R));gl.uniform1f(pr.u.uRad,1/(Math.PI*Math.sin(M.disc_deg*D2R)**2));
  draw(pr,skin,0);draw(pr,men,3);draw(pr,eye,1);draw(pr,lash,2);TEAR.draw(VPc);
}
function traced(){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W0,H0);gl.disable(gl.DEPTH_TEST);gl.useProgram(PT.p);bindT(PT,'uT',0,TRL);gl.bindVertexArray(quad);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
function unfold(){
  gl.viewport(0,0,W0,H0);gl.clearColor(.13,.1,.14,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
  const XD=nrm(add(add(AX,mul(ex0,1.2)),mul(ey0,.35))),[a,b]=st.orb,d=260,tg=mul(XD,12*st.explode),eyeP=add(tg,[d*Math.sin(a)*Math.cos(b),d*Math.sin(-b),d*Math.cos(a)*Math.cos(b)]);
  const VP=mmul(persp(.2,.2/1.5,40,520),look(eyeP,tg,[0,1,0]));const pr=PC;gl.useProgram(pr.p);
  gl.uniform3fv(pr.u.uL,L);gl.uniform3fv(pr.u.uV,nrm(eyeP));{const e1=nrm(sub([1,0,0],mul(AX,AX[0])));gl.uniform3fv(pr.u.uE1,e1);gl.uniform3fv(pr.u.uE2,cross(AX,e1));gl.uniform3fv(pr.u.uIc,mul(AX,R+CH-3.6))}bindT(pr,'uIA',0,IA);
  const x=st.explode,parts=[[lash,[.5,.45,.42],42,2],[skin,[.78,.74,.72],28,0],[men,[.7,.8,.9],16,0],[cornea,[.75,.85,.92],8,1],[irisDisc,[1,1,1],0,5],[sclera,[.86,.85,.83],-14,1]];
  setDeform(pr,REST);gl.uniformMatrix4fv(pr.u.uVP,false,VP);
  for(const[m,c,z,kind]of parts){if(kind===5){gl.uniform3fv(pr.u.uOff,[0,0,0]);}
    gl.uniform3fv(pr.u.uOff,mul(XD,z*x));gl.uniform3fv(pr.u.uCol,c);gl.uniform1f(pr.u.uLine,0);gl.uniform1i(pr.u.uKind,kind===5?5:kind);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);
    if(kind===5){// the disc's texture coordinates ride in aP for the clay shader: draw it with its own (x, y)
      gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0)}
    else{gl.uniform1i(pr.u.uKind,kind===2?2:kind);gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0)}
    gl.disable(gl.POLYGON_OFFSET_FILL);
    if(st.wire&&m.eb){gl.uniform1f(pr.u.uLine,1);gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.eb);gl.drawElements(gl.LINES,m.ne,gl.UNSIGNED_INT,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.ib)}}
  gl.uniform3fv(pr.u.uOff,mul(XD,-8*x));gl.uniform3fv(pr.u.uCol,[.55,.08,.07]);gl.uniform1f(pr.u.uLine,0);gl.uniform1i(pr.u.uKind,1);gl.bindVertexArray(ves.vao);gl.drawArrays(gl.LINES,0,ves.n);
}
// ---- load: images, the rest passes (cached: the boundaries never move), the iris calibration against the trace ----
async function init(){
  const[a,b,c,d,e]=await Promise.all([img(D.trace,'jpeg'),img(D.traceLash,'jpeg'),img(D.irisAlb,'png'),img(D.irisH,'png'),img(D.traceShut,'jpeg')]);
  IA=tex(c);IH=tex(d);SRC.rt={open:a,lash:b,shut:e,label:'the offline path tracer'};
  if(D.cyOpen){const[o,l,sh,bl]=await Promise.all([img(D.cyOpen,'jpeg'),img(D.cyLash||D.cyOpen,'jpeg'),img(D.cyShut||D.cyOpen,'jpeg'),D.cyBall?img(D.cyBall,'jpeg'):null]);SRC.cy={open:o,lash:l,shut:sh,ball:bl,label:'Blender Cycles'}}
  const proj=p=>{const v=[p[0]-CAM[0],p[1]-CAM[1],p[2]-CAM[2]];return[(v[0]/-v[2]/M.tn*.5+.5)*W0,(.5-v[1]/-v[2]/(M.tn/M.aspect)*.5)*H0]};
  const dec=v=>{v/=255;return(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)/Math.PI};
  const avg=(p,r)=>{const[x,y]=proj(p).map(Math.round);let s=[0,0,0],n=0;for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){const o=((y+j)*W0+x+i)*4;for(let q=0;q<3;q++)s[q]+=dec(trPix[o+q]);n++}return s.map(v=>v/n)};
  depthPass(RD,VPc,REST,false);depthPass(SR,LV,REST,false);depthPass(RDS,VPc,SHUTP,false);depthPass(SS,LV,SHUTP,false);
  // where the trace saw the white of the eye cleanly: the ball's pixels at rest, shrunk 0.6 mm off every lid edge (the
  // 0.3 mm meniscus and the margin's shading lie on them in the trace) and cleared within 5 mm of the inner corner, where
  // the trace has the caruncle and plica this mesh lacks (lacus 5.0 mm, the eye build's handoff)
  {const fb=gl.createFramebuffer(),ct=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,ct);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W0,H0,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   const db=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,db);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W0,H0);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,ct,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,db);
   gl.viewport(0,0,W0,H0);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.useProgram(PD.p);setDeform(PD,REST);gl.uniform1i(PD.u.uNoHug,0);gl.uniformMatrix4fv(PD.u.uVP,false,VPc);draw(PD,skin,0);draw(PD,men,0);draw(PD,eye,1);
   const m=new Uint8Array(W0*H0*4);gl.readPixels(0,0,W0,H0,gl.RGBA,gl.UNSIGNED_BYTE,m);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   const pxmm=W0/(2*M.tn*(CAM[2]-M.EN[2])),rr=Math.round(.6*pxmm),A=new Uint8Array(W0*H0),Bm=new Uint8Array(W0*H0);
   for(let i=0;i<W0*H0;i++)A[i]=m[4*i]>127?1:0;
   for(let y=0;y<H0;y++)for(let x=0;x<W0;x++){let v=1;for(let k=-rr;k<=rr&&v;k++){const yy=y+k;if(yy<0||yy>=H0||!A[yy*W0+x])v=0}Bm[y*W0+x]=v}
   for(let y=0;y<H0;y++)for(let x=0;x<W0;x++){let v=Bm[y*W0+x];for(let k=-rr;k<=rr&&v;k++){const xx=x+k;if(xx<0||xx>=W0||!Bm[y*W0+xx])v=0}A[y*W0+x]=v}
   const en=proj(M.EN),r5=5*pxmm,out=new Uint8Array(W0*H0*4);for(let y=0;y<H0;y++)for(let x=0;x<W0;x++){const i=y*W0+x,yi=H0-1-y,v=A[i]&&Math.hypot(x-en[0],yi-en[1])>r5?255:0;out[4*i]=v;out[4*i+3]=255}
   EM=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,EM);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W0,H0,0,gl.RGBA,gl.UNSIGNED_BYTE,out);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   st.maskPx=rr;}
  CALIB={proj,dec,avg};await useSource(D.cyOpen?'cy':'rt');
}
let CALIB=null;const SRC={};
async function useSource(k){
  const S_=SRC[k];if(!S_)return;st.src=k;const{proj,dec,avg}=CALIB;
  for(const t of[TR,TRL,TS,BT])if(t)gl.deleteTexture(t);TR=tex(S_.open);TRL=tex(S_.lash);TS=tex(S_.shut);BT=S_.ball?tex(S_.ball):null;
  const c2=document.createElement('canvas');c2.width=W0;c2.height=H0;const x2=c2.getContext('2d');x2.drawImage(S_.open,0,0,W0,H0);trPix=x2.getImageData(0,0,W0,H0).data;
  pupC=avg(mul(AX,R+CH),3);fallE=avg(add(mul(AX,R*Math.cos(.62)),mul(ex0,R*Math.sin(.62))),4);fallS=avg(add(M.EX,[3,6,1]),6);
  // the iris's level: the trace's iris over this page's at rest, in a ring 0.6 to 0.9 of its radius
  st.kI=1;live(REST,2.3);const live_=new Uint8Array(W0*H0*4);gl.readPixels(0,0,W0,H0,gl.RGBA,gl.UNSIGNED_BYTE,live_);
  const ap=proj(mul(AX,R+CH)),rpx=5.9*(W0/(2*M.tn*(CAM[2]-R-CH)));let st_=0,sl=0;
  for(let j=-rpx;j<=rpx;j++)for(let i=-rpx;i<=rpx;i++){const r=Math.hypot(i,j)/rpx;if(r<.6||r>.9||j<0)continue;const x=Math.round(ap[0]+i),y=Math.round(ap[1]+j),o=(y*W0+x)*4,o2=((H0-1-y)*W0+x)*4;
    const lum=(A,k)=>.2126*dec(A[k])+.7152*dec(A[k+1])+.0722*dec(A[k+2]);st_+=lum(trPix,o);sl+=lum(live_,o2)}
  st.kI=sl>0?st_/sl:1;st.calib={trace:st_,live:sl};st.ready=true;st.dirty=true;
  document.querySelectorAll('[data-src]').forEach(b=>{b.style.display=SRC[b.dataset.src]?'':'none';b.setAttribute('aria-pressed',b.dataset.src===k)});
}
// ---- crying on this eye: the tear model, run on the close-up's own lid and skin ----
// rim:   one pool at one pressure; its base radius r0 grows with the excess tear volume (0.9 mm/s while crying, from
//        0.365 mm at rest, PMC1722770 measured); along the lower lid the local radius follows Laplace plus hydrostatics,
//        1/r = 1/r0 - rho g (y_low - y) / gamma (gamma 44 mN/m inferred), so it is fattest at the lid's low point
// spill: where that radius passes 0.825 mm (0.55 x the 1.5 mm spill radius, the model's), or when a blink squeezes it
// drop:  pinned 0.15 s, then sliding down the skin toward 38 mm/s (tau 0.35 s, guessed); above Uc 9 mm/s its rear is a
//        corner with sin(phi) = Uc / U (Le Grand et al. 2005); the wet trail stays and dries over 8 s (guessed)
// the cap's height 0.45 x its half width (a contact angle near 50 degrees on skin, guessed)
const TEAR=(()=>{
  const SP=f32(D.skin.p),h=.25,x0=-24,x1=24,y0=-36,y1=10,nx=Math.round((x1-x0)/h)+1,ny=Math.round((y1-y0)/h)+1,Z=new Float32Array(nx*ny).fill(-1e9);
  for(let i=0;i<SP.length;i+=3){const ix=Math.round((SP[i]-x0)/h),iy=Math.round((SP[i+1]-y0)/h);if(ix<0||iy<0||ix>=nx||iy>=ny)continue;const k=iy*nx+ix;if(SP[i+2]>Z[k])Z[k]=SP[i+2]}
  for(let pass=0;pass<6;pass++){const Z2=Z.slice();for(let iy=0;iy<ny;iy++)for(let ix=0;ix<nx;ix++){const k=iy*nx+ix;if(Z[k]>-1e8)continue;let s=0,c=0;
    for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const jx=ix+dx,jy=iy+dy;if(jx<0||jy<0||jx>=nx||jy>=ny)continue;const z=Z[jy*nx+jx];if(z>-1e8){s+=z;c++}}if(c)Z2[k]=s/c}Z.set(Z2)}
  for(let pass=0;pass<4;pass++){const Z2=Z.slice();for(let iy=1;iy<ny-1;iy++)for(let ix=1;ix<nx-1;ix++){let t_=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)t_+=Z[(iy+dy)*nx+ix+dx];Z2[iy*nx+ix]=t_/9}Z.set(Z2)}   // (smooth: the skin's pores are not the water's bed)
  const LIFT=.25;   // (mm: the lids move up to this much off the rest skin while crying narrows them; the water rides above it)
  const zAt=(x,y)=>{const fx=clamp((x-x0)/h,0,nx-1.001),fy=clamp((y-y0)/h,0,ny-1.001),ix=Math.floor(fx),iy=Math.floor(fy),ax=fx-ix,ay=fy-iy,g=(i,j)=>Z[j*nx+i];
    return (g(ix,iy)*(1-ax)+g(ix+1,iy)*ax)*(1-ay)+(g(ix,iy+1)*(1-ax)+g(ix+1,iy+1)*ax)*ay};
  const nAt=(x,y)=>nrm([-(zAt(x+.3,y)-zAt(x-.3,y))/.6,-(zAt(x,y+.3)-zAt(x,y-.3))/.6,1]);
  const ts={r0:.365,drops:[],last:0,spill:-9,on:false};
  const VSW=`#version 300 es
in vec3 aP,aN;in float aW;uniform mat4 uVP;out vec3 vP,vN;out float vW;void main(){vP=aP;vN=aN;vW=aW;gl_Position=uVP*vec4(aP,1.);}`;
  const FSW=`#version 300 es
precision highp float;in vec3 vP,vN;in float vW;uniform vec3 uL,uCamP;uniform float uRad,uDiscC;out vec4 o;
vec3 enc(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
void main(){vec3 n=normalize(vN),v=normalize(uCamP-vP);if(dot(n,v)<0.)n=-n;float nv=max(dot(n,v),0.),F=.02+.98*pow(1.-nv,5.);
  float kind=floor(vW+.001),a=vW-kind;
  // the light's mirror image (the disc, radiance 1/(pi sin^2 6deg)) and a dim sky in the rest of the mirror
  float spec=uRad*F*smoothstep(uDiscC-.0008,uDiscC+.0008,dot(reflect(-v,n),uL));vec3 refl=kind<0.5?vec3(spec+.35*F+.015):kind<1.5?vec3(spec+.12*F):vec3(.6*spec+.05*F);
  // the water's body: what it refracts from below is darker toward its rim (the lens bends in the dark surroundings)
  float k=kind<0.5?.18+.75*pow(1.-nv,1.5):kind<1.5?.12+.85*pow(1.-nv,1.2):.18;k*=a;
  o=vec4(enc(vec3(.01,.008,.008)*3.14159)*k+enc(refl*3.14159)*a,k);}`;
  const P_=(()=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VSW],[gl.FRAGMENT_SHADER,FSW]]){const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(sh));gl.attachShader(p,sh)}
    gl.bindAttribLocation(p,0,'aP');gl.bindAttribLocation(p,1,'aN');gl.bindAttribLocation(p,2,'aW');gl.linkProgram(p);const u={};for(const nm of['uVP','uL','uCamP','uRad','uDiscC'])u[nm]=gl.getUniformLocation(p,nm);return{p,u}})();
  const vao=gl.createVertexArray(),bufs=[gl.createBuffer(),gl.createBuffer(),gl.createBuffer()];gl.bindVertexArray(vao);
  bufs.forEach((b,i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i==2?1:3,gl.FLOAT,false,0,0)});gl.bindVertexArray(null);
  const wetL=M.wetL;
  function step(s,b){
    const t=now,dt=Math.min(.05,Math.max(0,t-ts.last));ts.last=t;
    ts.r0=T.cry?Math.min(ts.r0+.9*dt,1):ts.r0+(.365-ts.r0)*(1-Math.exp(-dt/2));
    const W=wetL.map(p=>add(rot(sub(p,M.EN),uW,s.dl),M.EN));let il=0;W.forEach((p,i)=>{if(p[1]<W[il][1])il=i});const yl=W[il][1];
    const rl=W.map(p=>1/Math.max(1/ts.r0-9810e-9*(yl-p[1])/44e-6,.5));   // (mm: rho g in N/mm^3, gamma in N/mm)
    if(T.cry&&((rl[il]>.825&&t-ts.spill>.45)||(b>.9&&t-ts.spill>.2))){
      ts.drops.push({x:W[il][0]+(Math.random()-.5)*1.2,y:W[il][1]-.3,v:0,w:1+.4*Math.random(),t0:t,tr:[]});ts.spill=t;ts.r0=Math.max(.365,ts.r0-.35)}
    for(const d of ts.drops){if(t-d.t0>.15)d.v+=(38-d.v)*(1-Math.exp(-dt/.35));d.y-=d.v*dt;
      const L_=d.tr[d.tr.length-1];if(!L_||L_[1]-d.y>.25)d.tr.push([d.x,d.y,t])}
    ts.drops=ts.drops.filter(d=>t-d.tr[d.tr.length-1][2]<8.5&&(d.y>y0+2||t-d.tr[d.tr.length-1][2]<8.5));
    ts.on=T.cry||ts.r0>.38||ts.drops.length>0;ts.W=W;ts.rl=rl;return ts.on;
  }
  function build(){
    const p=[],n=[],w=[],t=now;
    const tri=(a,b,c)=>{for(const q of[a,b,c]){p.push(...q[0]);n.push(...q[1]);w.push(q[2])}};
    // the rim: a fillet between the globe and the lower lid's margin along the wet line; concave at rest, bulging as it swells
    const W=ts.W,bul=clamp((ts.r0-.365)/.6,0,1)*1.4-.25,sec=[];
    for(let i=0;i<W.length;i++){const a=W[i],q=nrm(a);let tw=sub(add(mul(AX,R),[0,0,0]),a);tw=nrm(sub(tw,mul(q,dot(tw,q))));const hh=.8*Math.min(ts.rl[i],2);
      const G=add(mul(q,R+.01),mul(tw,hh)),Fp=add(a,mul(q,hh)),row=[];
      for(let j=0;j<=5;j++){const f=j/5,m=add(mul(G,1-f),mul(Fp,f)),out=nrm(add(q,mul(tw,-1))),bp=add(m,mul(out,bul*hh*4*f*(1-f)*.5));
        const nn=nrm(add(mul(q,1),mul(tw,(f-.5)*-2*(.3+bul))));row.push([bp,nn,.999])}sec.push(row)}
    for(let i=0;i+1<sec.length;i++)for(let j=0;j<5;j++){tri(sec[i][j],sec[i+1][j],sec[i][j+1]);tri(sec[i+1][j],sec[i+1][j+1],sec[i][j+1])}
    // the drops and their wet trails, lying on the skin
    for(const d of ts.drops){
      for(let i=0;i+1<d.tr.length;i++){const[xa,ya,ta]=d.tr[i],[xb,yb]=d.tr[i+1],al=clamp(1-(t-ta)/8,0,1)*.999;if(al<.01)continue;const hw=.2*d.w;
        const A=[xa-hw,ya],B=[xa+hw,ya],C_=[xb-hw,yb],D_=[xb+hw,yb],P3=q=>[[q[0],q[1],zAt(q[0],q[1])+LIFT],nAt(q[0],q[1]),2+al];tri(P3(A),P3(B),P3(C_));tri(P3(B),P3(D_),P3(C_))}
      if(d.y<y0+2)continue;
      const Uc=9,sinp=d.v>Uc?Uc/d.v:1,Lr=d.v>Uc?Math.min(d.w*Math.sqrt(1-sinp*sinp)/sinp,6*d.w):d.w,Hh=.45*d.w,N0=nAt(d.x,d.y),ctr=[d.x,d.y,zAt(d.x,d.y)];
      const rimP=[];for(let k=0;k<=16;k++){const th=Math.PI+Math.PI*k/16;rimP.push([d.x+d.w*Math.cos(th),d.y+d.w*Math.sin(th)])}
      if(d.v>Uc)rimP.push([d.x,d.y+Lr]);else for(let k=1;k<16;k++){const th=Math.PI*k/16;rimP.push([d.x+d.w*Math.cos(th),d.y+d.w*Math.sin(th)])}
      const cy_=d.y+(d.v>Uc?.25*Lr:0),top=[[d.x,cy_,zAt(d.x,cy_)+LIFT+Hh],N0,1.999];
      const ring=rimP.map(([x,y])=>{const z=zAt(x,y)+LIFT,dir=nrm([x-d.x,y-cy_,0]),nn=nrm(add(nAt(x,y),mul(dir,1.2)));return[[x,y,z],nn,1.999]});
      const mid=rimP.map(([x,y])=>{const mx=d.x+.55*(x-d.x),my=cy_+.55*(y-cy_),dir=nrm([x-d.x,y-cy_,0]),nn=nrm(add(nAt(mx,my),mul(dir,.55)));return[[mx,my,zAt(mx,my)+LIFT+.7*Hh],nn,1.999]});
      for(let k=0;k<ring.length;k++){const k2=(k+1)%ring.length;tri(top,mid[k],mid[k2]);tri(mid[k],ring[k],ring[k2]);tri(mid[k],ring[k2],mid[k2])}}
    return[new Float32Array(p),new Float32Array(n),new Float32Array(w)]}
  function draw(VP){if(!ts.on||st.mode!=='live')return;const[p,n,w]=build();if(!w.length)return;
    [p,n,w].forEach((a,i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,bufs[i]);gl.bufferData(gl.ARRAY_BUFFER,a,gl.DYNAMIC_DRAW)});
    gl.useProgram(P_.p);gl.uniformMatrix4fv(P_.u.uVP,false,VP);gl.uniform3fv(P_.u.uL,L);gl.uniform3fv(P_.u.uCamP,CAM);gl.uniform1f(P_.u.uRad,1/(Math.PI*Math.sin(M.disc_deg*D2R)**2));gl.uniform1f(P_.u.uDiscC,Math.cos(M.disc_deg*D2R));
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);if(window.__tearNoDepth)gl.disable(gl.DEPTH_TEST);else gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,w.length);gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);gl.depthFunc(gl.LESS)}
  return{step,draw,ts};
})();
// ---- the loop: redraw only when something moved ----
function frameCU(){
  if(!st.ready||!sec.isConnected)return;
  const r=cvs.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight){return}
  let s=null,key=st.mode;
  if(st.mode==='live'){
    if(st.ptr){const[ty,tp]=st.ptr;if(st.sac){const f=(now-st.sac.t0)/st.sac.d;if(f>=1){st.yaw=st.sac.to[0];st.pit=st.sac.to[1];st.sac=null}else{const q=smooth(f);st.yaw=st.sac.fr[0]+q*(st.sac.to[0]-st.sac.fr[0]);st.pit=st.sac.fr[1]+q*(st.sac.to[1]-st.sac.fr[1])}}
      if(!st.sac){const a=Math.hypot(ty-st.yaw,tp-st.pit);if(a>1.5)st.sac={t0:now,d:(21+2.2*a)/1000,fr:[st.yaw,st.pit],to:[ty,tp]};else{st.yaw=ty;st.pit=tp}}}
    s=lidState();key+=[s.du,s.dl,s.yaw,s.pit,P.pupil].map(v=>v.toFixed(4)).join();if(TEAR.step(s,E[1].b||0))key+=now.toFixed(3);
  }else if(st.mode==='unfold')key+=st.orb.join()+st.explode+st.wire;
  key+=st.src+T.rtx;if(key===st.key&&!st.dirty)return;st.key=key;st.dirty=false;
  const t0=performance.now();
  if(st.mode==='live')live(s,clamp(P.pupil/2,1,4.5));else if(st.mode==='traced')traced();else unfold();
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,PX);st.ms=performance.now()-t0;
  hud.innerHTML=st.mode==='live'?`Drawn in <b>${st.ms.toFixed(1)} ms</b> (${M.counts.skin[1]+M.counts.eye[1]} triangles, one light, its shadow map redrawn each change). Lids turned <b>${(s.du/D2R).toFixed(1)}°</b> upper, <b>${(s.dl/D2R).toFixed(1)}°</b> lower about the corner line.`
    :st.mode==='traced'?`The one expensive trace, by ${SRC[st.src].label}: ${M.counts.skin[1]} skin triangles in view, ${M.counts.lash[0]} lashes, subsurface skin, the iris bake through the cornea. 960 × 640, ${st.src==='cy'?(M.cy?M.cy.note:''):'4 samples, <b>2 min 50 s</b> on 4 cores'}.`
    :`Drawn in <b>${st.ms.toFixed(1)} ms</b>. Drag to turn it.`;
}
// ---- controls ----
const pt=ev=>{const r=cvs.getBoundingClientRect();return[(ev.clientX-r.left)/r.width*2-1,1-(ev.clientY-r.top)/r.height*2]};
cvs.addEventListener('pointermove',ev=>{const[x,y]=pt(ev);
  if(st.mode==='unfold'&&st.drag){st.orb=[st.drag[2]+(x-st.drag[0])*2,clamp(st.drag[3]-(y-st.drag[1])*1.5,-1.2,1.2)];return}
  // the pointer on a screen 150 mm away, the picture spanning 600 x 400 mm of it
  const yl=clamp(Math.atan2(x*300,P.dist)/D2R,-44.4,44.8),pp=clamp(Math.atan2(y*200,P.dist)/D2R,-46.7,27.7);st.ptr=[yl,pp]});
cvs.addEventListener('pointerleave',()=>{st.ptr=null});
cvs.addEventListener('pointerdown',ev=>{const[x,y]=pt(ev);if(st.mode==='unfold'){st.drag=[x,y,...st.orb];cvs.setPointerCapture(ev.pointerId)}else E.forEach(e=>blink(e,.076,.058,.438))});
cvs.addEventListener('pointerup',()=>{st.drag=null});
document.querySelectorAll('[data-cu]').forEach(b=>b.addEventListener('click',()=>{st.mode=b.dataset.cu;document.querySelectorAll('[data-cu]').forEach(c=>c.setAttribute('aria-pressed',c===b));
  document.getElementById('cuUnfold').style.display=st.mode==='unfold'?'':'none';st.dirty=true}));
document.querySelectorAll('[data-src]').forEach(b=>b.addEventListener('click',()=>useSource(b.dataset.src)));
document.getElementById('cuEx').addEventListener('input',e=>{st.explode=+e.target.value;st.dirty=true});
document.getElementById('cuWire').addEventListener('click',e=>{st.wire=!st.wire;e.target.setAttribute('aria-pressed',st.wire);st.dirty=true});
const go=()=>init().catch(e=>{hud.textContent='Close-up failed to load: '+e.message;console.error(e)});
('requestIdleCallback' in window)?requestIdleCallback(go,{timeout:800}):setTimeout(go,50);
return{st,M,tear:TEAR,useSource,SRC,frame:frameCU,rest:{tU0,tL0,yU0,yL0,sgn},gl,lidState,uW};
};
const CU_DATA='data/';
(async()=>{try{
  const get=n=>fetch(CU_DATA+n).then(r=>{if(!r.ok)throw new Error(n+' '+r.status);return r.json()});
  const[h,skin,eye]=await Promise.all(['cu_head.json','cu_skin.json','cu_eye.json'].map(get));
  const D=Object.assign({skin,eye},h,h.images);delete D.images;
  CU=cuBuild(D);if(window.__eye)window.__eye.cu=CU;
}catch(e){const hd=document.getElementById('cuHud');if(hd)hd.textContent='Close-up failed to load: '+e.message;console.error(e)}})();
