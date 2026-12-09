'use strict';
/* gl.js —— 渲染器：背景夜空 → 3D 笔触（树/雪地/底座/金线）与精灵 → 后期（模糊、辉光、玻璃球、雾面写字）
   约定：所有纹理预乘 alpha，混合统一用 ONE, ONE_MINUS_SRC_ALPHA；
   笔触/精灵输出 (rgb*a, a*occ)：occ=0 为纯发光叠加，occ=1 为正常覆盖。 */

const M = {
  persp(fovy, aspect, n, f) {
    const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
    o[0] = t / aspect; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  lookAt(e, a, up) {
    let zx = e[0] - a[0], zy = e[1] - a[1], zz = e[2] - a[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  inv(m) {
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10,
      b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12,
      b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30,
      b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    d = d ? 1 / d : 0;
    return new Float32Array([
      (a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d,
      (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d,
      (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d,
      (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d,
      (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d,
      (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d,
      (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d,
      (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d]);
  },
  xf(m, x, y, z) {
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]];
  },
  ident() { const o = new Float32Array(16); o[0] = o[5] = o[10] = o[15] = 1; return o; },
};

const GL = (() => {
  let gl = null, cv, W = 1, H = 1;
  const P = {};
  let quad, layers = [], spVBO, spIBO, atlas, textTex;
  const SP_CAP = 5000, SP_F = 11;
  let fbS, fbH, fbA, fbB;

  const HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
  const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
`;
  const VS_FULL = `attribute vec2 aP;varying vec2 vUV;void main(){vUV=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`;

  /* 背景：暖炭黑底 + 酒红雾 + 粉紫极光帘 + 画布竖纹 */
  const FS_BG = HEAD + NOISE + `
uniform vec2 uRes;uniform float uT;uniform vec3 uLook;
void main(){
  vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  vec2 q=p+vec2(-uLook.x*.22,uLook.y*.3);
  vec3 col=mix(vec3(.030,.024,.030),vec3(.080,.050,.058),smoothstep(.8,-.45,q.y));
  vec2 w=q-vec2(0.,-.28);col+=vec3(.15,.05,.065)*exp(-dot(w,w)*2.4)*.75;
  float x=q.x*1.25+.18*sin(q.y*2.2+uT*.05);
  float band=fbm(vec2(x*2.3+uT*.018,q.y*.55-uT*.012));
  float cur=smoothstep(.38,.86,band)*exp(-pow((q.y-.2)*2.1,2.))*(.6+.4*sin(x*3.1+uT*.07));
  col+=mix(vec3(.34,.11,.24),vec3(.10,.22,.25),smoothstep(-.05,.55,q.y-x*.15))*cur*uLook.z;
  float sc=vn(vec2(gl_FragCoord.x*.33,gl_FragCoord.y*.004+3.));
  col*=.92+.13*sc;
  col*=1.-.5*smoothstep(.3,1.3,length(p*vec2(.85,1.)));
  gl_FragColor=vec4(col,1.);
}`;

  /* 笔触：沿 3D 曲线在屏幕空间展开成带状，按组进度“画”出来；颜色随主题波前从树顶往下变换
     分组 0~7 在水晶球里（随球摇晃，5 除外）；8~11 是球外的冰湖世界（固定不动，远处罩一层夜雾） */
  const VS_STROKE = `
attribute vec3 aPos;attribute vec3 aTan;attribute vec4 aSU;attribute vec4 aCA;attribute vec4 aCB;attribute vec4 aM;attribute vec2 aM2;
uniform mat4 uVP;uniform mat4 uModel;uniform vec2 uRes;uniform float uFocal;uniform float uT;uniform float uNear;
uniform float uProg[12];uniform float uTheme;
varying vec4 vCol;varying vec3 vUVS;varying float vLoc;varying float vOcc;
void main(){
  int gi=int(aM.y+.5);float prog=0.;
  for(int i=0;i<12;i++){if(i==gi)prog=uProg[i];}
  float span=.14;float loc=clamp((prog*(1.+span)-aM.z)/span,0.,1.);
  vec3 P=aPos;float sw=aM.w*aSU.y;
  P.x+=sin(uT*1.1+aPos.y*.8+aSU.w*6.28)*sw*.07;
  P.z+=cos(uT*.9+aPos.y*.6+aSU.w*4.)*sw*.05;
  vec3 T=aTan;
  if(gi!=5&&gi<8){P=(uModel*vec4(P,1.)).xyz;T=(uModel*vec4(T,0.)).xyz;}
  float h01=1.-clamp(aPos.y/12.,0.,1.);
  float tm=clamp((uTheme*1.5-h01)/.5,0.,1.);
  float wf=exp(-pow((uTheme*1.5-h01-.25)*6.,2.))*sin(3.14159*clamp(uTheme,0.,1.));
  vec3 col=mix(aCA.rgb,aCB.rgb,tm)*(1.+wf*.5)+vec3(1.,.85,.9)*wf*.08;
  float al=mix(aCA.a,aCB.a,tm);
  float wid=mix(aSU.z,aM2.y,tm);
  vec4 c0=uVP*vec4(P,1.);vec4 c1=uVP*vec4(P+T*.04,1.);
  float w0=max(c0.w,.001),w1=max(c1.w,.001);
  vec2 s0=c0.xy/w0*uRes,s1=c1.xy/w1*uRes;
  vec2 d=s1-s0;float L=length(d);d=L>1e-5?d/L:vec2(1.,0.);
  float px=max(wid*uFocal/w0,.75);
  float fade=smoothstep(uNear,uNear*3.5,c0.w);
  float hz=(gi>=8&&gi!=11)?smoothstep(34.,330.,c0.w)*.7:0.;
  col=mix(col,vec3(.07,.05,.072),hz);
  gl_Position=c0;gl_Position.xy+=vec2(-d.y,d.x)*aSU.x*px/uRes*c0.w;
  if(c0.w<.05)gl_Position=vec4(0.,0.,2.,1.);
  vCol=vec4(col,al*fade*step(.0005,loc));
  vUVS=vec3(aSU.y,aSU.x,aSU.w);vLoc=loc*1.06;vOcc=aM.x*mix(1.,.9,tm);
}`;
  const FS_STROKE = HEAD + `
varying vec4 vCol;varying vec3 vUVS;varying float vLoc;varying float vOcc;
float h11(float n){return fract(sin(n)*43758.5453);}
float n11(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h11(i),h11(i+1.),f);}
void main(){
  float u=vUVS.x,v=vUVS.y,sd=vUVS.z;
  float rev=1.-smoothstep(vLoc-.04,vLoc,u);
  if(rev<=0.||vCol.a<=0.)discard;
  float e=1.-v*v;
  float br=n11(v*7.+sd*91.)*.55+n11(v*19.+sd*37.)*.45;
  float dry=smoothstep(.12+.45*u,.55+.4*u,br+.25*n11(u*12.+sd*13.));
  float a=vCol.a*smoothstep(0.,.55,e)*mix(.3,1.,dry)*rev;
  gl_FragColor=vec4(vCol.rgb*a,a*vOcc);
}`;

  const VS_SPRITE = `
attribute vec3 aPos;attribute vec2 aUV;attribute vec4 aCol;attribute vec2 aX;
uniform mat4 uVP;varying vec2 vUV;varying vec4 vCol;varying float vOcc;
void main(){gl_Position=uVP*vec4(aPos,1.);vUV=aUV;vCol=aCol;vOcc=aX.x;}`;
  const FS_SPRITE = HEAD + `
uniform sampler2D uTex;varying vec2 vUV;varying vec4 vCol;varying float vOcc;
void main(){vec4 t=texture2D(uTex,vUV);float a=vCol.a;gl_FragColor=vec4(t.rgb*vCol.rgb*a,t.a*a*vOcc);}`;

  const FS_DOWN = HEAD + `
uniform sampler2D uT;uniform vec2 uTexel;varying vec2 vUV;
void main(){vec2 o=uTexel*.5;
  gl_FragColor=(texture2D(uT,vUV+vec2(-o.x,-o.y))+texture2D(uT,vUV+vec2(o.x,-o.y))+texture2D(uT,vUV+vec2(-o.x,o.y))+texture2D(uT,vUV+vec2(o.x,o.y)))*.25;}`;
  const FS_BLUR = HEAD + `
uniform sampler2D uT;uniform vec2 uDir;varying vec2 vUV;
void main(){
  vec4 s=texture2D(uT,vUV)*.2270;
  s+=(texture2D(uT,vUV+uDir*1.3846)+texture2D(uT,vUV-uDir*1.3846))*.3162;
  s+=(texture2D(uT,vUV+uDir*3.2308)+texture2D(uT,vUV-uDir*3.2308))*.0703;
  gl_FragColor=s;}`;

  /* 合成：玻璃球（折射/菲涅尔/高光/雾面/雾上写字）+ 辉光 + 闪白 + 暗角 + 颗粒 */
  const FS_COMP = HEAD + NOISE + `
varying vec2 vUV;
uniform sampler2D uScene,uBlur,uText;
uniform mat4 uInvVP,uVP;uniform vec3 uCam,uGC;uniform float uGR,uPxA,uT;uniform vec2 uRes;
uniform vec4 uFx;uniform vec4 uTx;uniform float uShine;
void main(){
  vec3 col=texture2D(uScene,vUV).rgb;vec3 bl=texture2D(uBlur,vUV).rgb;
  vec4 wp=uInvVP*vec4(vUV*2.-1.,1.,1.);wp.xyz/=wp.w;
  vec3 rd=normalize(wp.xyz-uCam);
  vec3 oc=uCam-uGC;float b=dot(oc,rd);float c=dot(oc,oc)-uGR*uGR;float h=b*b-c;
  float inside=step(c,0.);
  if(h>0.&&uFx.w>0.){
    float sq=sqrt(h);float t=inside>.5?-b+sq:-b-sq;
    if(t>0.){
      vec3 P=uCam+rd*t;vec3 N=normalize(P-uGC);
      float ndv=clamp(abs(dot(N,rd)),0.,1.);float fres=pow(1.-ndv,2.2);
      float m=smoothstep(uGC.y-8.7,uGC.y-7.5,P.y)*uFx.w;
      m*=smoothstep(0.,3.*uGR*length(oc)*uPxA,h);
      float out1=1.-inside;
      if(out1>.5){
        vec4 a0=uVP*vec4(P,1.);vec4 a1=uVP*vec4(P+N,1.);
        vec2 ns=a1.xy/max(a1.w,.01)-a0.xy/max(a0.w,.01);float nl=length(ns);ns=nl>1e-5?ns/nl:vec2(0.);
        vec2 off=ns*fres*.03*m;
        col=texture2D(uScene,vUV-off).rgb;bl=texture2D(uBlur,vUV-off).rgb;
      }
      float fn=fbm(N.xy*3.2+N.z*2.1+7.);
      float fog=uFx.x*(.72+.38*fn);
      float edge=0.,tmv=0.;
      if(uTx.x>0.&&N.z>.05&&out1>.5){
        vec2 tuv=vec2(N.x/1.62+.5,.5-(N.y-.1)*1.6/1.62);
        if(tuv.x>0.&&tuv.x<1.&&tuv.y>0.&&tuv.y<1.){
          float tm=texture2D(uText,tuv).a*smoothstep(.05,.3,N.z);tmv=tm*uTx.x;
          float tm2=texture2D(uText,tuv+vec2(.0025,.004)).a;
          edge=max(tm2-tm,0.)*uTx.x;
          fog*=1.-tm*.94*uTx.x;
          float dd=length((tuv-uTx.yz)*vec2(1.6,1.));
          col+=vec3(1.,.9,.95)*exp(-dd*dd*1400.)*uTx.w;
        }
      }
      vec3 frosted=bl*.7+vec3(.74,.71,.77)*.36+fn*.05;
      col=mix(col,frosted,clamp(fog,0.,1.)*m);
      col*=1.-tmv*.3*m;col+=vec3(1.,.82,.9)*tmv*.05*m;
      col+=vec3(.95,.92,.96)*edge*.6*m;
      col+=vec3(.82,.86,.95)*fres*.26*m*(inside>.5?.3:1.);
      col=mix(col,vec3(.86,.86,.9)*(.6+.4*fn),fres*fres*.32*m*(.45+.55*fn));
      vec3 R=reflect(rd,N);
      float sp=pow(max(dot(R,normalize(vec3(-.55,.62,.56))),0.),140.)*.75+pow(max(dot(R,normalize(vec3(.7,.38,.6))),0.),400.)*.6;
      float arc=dot(N,normalize(vec3(-.62,.52,.6)));
      float band=smoothstep(.80,.86,arc)*(1.-smoothstep(.88,.95,arc));
      col+=vec3(1.)*(sp+band*.1)*m*out1;
      // 擦亮玻璃：一道斜着扫过球面的亮光（uShine 从 0 走到 1）
      if(uShine>0.&&uShine<1.){
        float sx=dot(N.xy,vec2(.8,.6))-(uShine*3.-1.5);
        col+=vec3(1.,.97,.98)*(exp(-sx*sx*90.)*.55+exp(-sx*sx*7.)*.1)*m*out1*sin(3.14159*uShine);
      }
    }
  }
  col+=max(bl-.6,0.)*uFx.z*1.4;
  col+=vec3(.86,.9,1.)*uFx.y;
  vec2 p=vUV-.5;col*=1.-.55*dot(p,p);
  col+=(h21(vUV*uRes+fract(uT*7.)*91.)-.5)*.028;
  gl_FragColor=vec4(col,1.);
}`;

  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.slice(0, 200));
    return s;
  }
  function prog(vs, fs, attrs) {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i), name = info.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u, n: attrs.length };
  }
  function tex(w, h, linear = true) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function fbo(w, h) {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    const t = tex(w, h), f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { f, t, w, h };
  }
  function freeFbo(o) { if (o) { gl.deleteFramebuffer(o.f); gl.deleteTexture(o.t); } }

  function init(canvas) {
    cv = canvas;
    const opt = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    gl = cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
    if (!gl) return false;
    try {
      P.bg = prog(VS_FULL, FS_BG, ['aP']);
      P.stroke = prog(VS_STROKE, FS_STROKE, ['aPos', 'aTan', 'aSU', 'aCA', 'aCB', 'aM', 'aM2']);
      P.sprite = prog(VS_SPRITE, FS_SPRITE, ['aPos', 'aUV', 'aCol', 'aX']);
      P.down = prog(VS_FULL, FS_DOWN, ['aP']);
      P.blur = prog(VS_FULL, FS_BLUR, ['aP']);
      P.comp = prog(VS_FULL, FS_COMP, ['aP']);
    } catch (e) { console.error(e); return false; }
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    spVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, spVBO);
    gl.bufferData(gl.ARRAY_BUFFER, SP_CAP * 4 * SP_F * 4, gl.DYNAMIC_DRAW);
    const idx = new Uint16Array(SP_CAP * 6);
    for (let i = 0; i < SP_CAP; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    spIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, spIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    textTex = tex(4, 4);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }

  /* 笔触分层：每层 { data: Float32Array（每顶点 24 个 float）, orders: 8 个 Uint16Array 索引（按 8 个方位从远到近）}
     每层各自一份顶点缓冲，所以每层顶点数都可以接近 65000（Uint16 索引上限） */
  function setStrokes(list) {
    layers = list.map(({ data, orders }) => {
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const ibos = orders.map((o) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, o, gl.STATIC_DRAW);
        return b;
      });
      return { vbo, ibos, count: orders[0].length };
    });
  }
  function upload(t, canvas, premul) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }
  function setAtlas(canvas) {
    atlas = tex(4, 4);
    upload(atlas, canvas, true);
  }
  function setText(canvas) { upload(textTex, canvas, false); }

  function resize(w, h) {
    if (w === W && h === H && fbS) return;
    W = w; H = h; cv.width = w; cv.height = h;
    [fbS, fbH, fbA, fbB].forEach(freeFbo);
    fbS = fbo(w, h); fbH = fbo(w / 2, h / 2); fbA = fbo(w / 4, h / 4); fbB = fbo(w / 4, h / 4);
  }

  function attribs(n) {
    for (let i = 0; i < 8; i++) { if (i < n) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); }
  }
  function fullscreen(pr) {
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    attribs(1);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function target(o) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, o ? o.f : null);
    gl.viewport(0, 0, o ? o.w : W, o ? o.h : H);
  }
  function bindTex(unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }

  function drawSprites(F, first, count) {
    if (count <= 0) return;
    const p = P.sprite; gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u.uVP, false, F.vp);
    gl.uniform1i(p.u.uTex, 0); bindTex(0, atlas);
    gl.bindBuffer(gl.ARRAY_BUFFER, spVBO);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, spIBO);
    attribs(4);
    const S = SP_F * 4;
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, S, 12);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, S, 20);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, S, 36);
    gl.drawElements(gl.TRIANGLES, count * 6, gl.UNSIGNED_SHORT, first * 12);
  }

  function drawStrokes(F, li) {
    const ly = layers[li];
    if (!ly || !ly.count) return;
    const p = P.stroke; gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u.uVP, false, F.vp);
    gl.uniformMatrix4fv(p.u.uModel, false, F.model);
    gl.uniform2f(p.u.uRes, W / 2, H / 2);
    gl.uniform1f(p.u.uFocal, F.focal);
    gl.uniform1f(p.u.uT, F.time);
    gl.uniform1f(p.u.uNear, F.near);
    gl.uniform1fv(p.u.uProg, F.prog);
    gl.uniform1f(p.u.uTheme, F.theme);
    gl.bindBuffer(gl.ARRAY_BUFFER, ly.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ly.ibos[F.order]);
    attribs(7);
    const S = 96;
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, S, 24);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, S, 40);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, S, 56);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, S, 72);
    gl.vertexAttribPointer(6, 2, gl.FLOAT, false, S, 88);
    gl.drawElements(gl.TRIANGLES, ly.count, gl.UNSIGNED_SHORT, 0);
  }

  /* F.passes：按顺序执行的绘制步骤，['s', 起始精灵, 数量] 画精灵，['l', 层号] 画一层笔触 */
  function render(F) {
    // 1. 场景画进全分辨率缓冲
    target(fbS);
    let p = P.bg; gl.useProgram(p.p);
    gl.uniform2f(p.u.uRes, W, H); gl.uniform1f(p.u.uT, F.time); gl.uniform3fv(p.u.uLook, F.look);
    gl.disable(gl.BLEND); fullscreen(); gl.enable(gl.BLEND);

    const nSp = Math.min(F.nSprites, SP_CAP);
    if (nSp > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, spVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, F.sprites.subarray(0, nSp * 4 * SP_F));
    }
    for (const step of F.passes) {
      if (step[0] === 's') { const a = Math.min(step[1], SP_CAP); drawSprites(F, a, Math.min(step[2], SP_CAP - a)); }
      else drawStrokes(F, step[1]);
    }

    // 2. 模糊链（用于雾面玻璃和辉光）
    gl.disable(gl.BLEND);
    p = P.down; gl.useProgram(p.p); gl.uniform1i(p.u.uT, 0);
    target(fbH); bindTex(0, fbS.t); gl.uniform2f(p.u.uTexel, 1 / W, 1 / H); fullscreen();
    target(fbA); bindTex(0, fbH.t); gl.uniform2f(p.u.uTexel, 1 / fbH.w, 1 / fbH.h); fullscreen();
    p = P.blur; gl.useProgram(p.p); gl.uniform1i(p.u.uT, 0);
    for (let i = 0; i < 2; i++) {
      const s = 1 + i * 1.5;
      target(fbB); bindTex(0, fbA.t); gl.uniform2f(p.u.uDir, s / fbA.w, 0); fullscreen();
      target(fbA); bindTex(0, fbB.t); gl.uniform2f(p.u.uDir, 0, s / fbA.h); fullscreen();
    }

    // 3. 合成到屏幕
    target(null);
    p = P.comp; gl.useProgram(p.p);
    gl.uniform1i(p.u.uScene, 0); gl.uniform1i(p.u.uBlur, 1); gl.uniform1i(p.u.uText, 2);
    bindTex(0, fbS.t); bindTex(1, fbA.t); bindTex(2, textTex);
    gl.uniformMatrix4fv(p.u.uInvVP, false, F.invVP);
    gl.uniformMatrix4fv(p.u.uVP, false, F.vp);
    gl.uniform3fv(p.u.uCam, F.cam);
    gl.uniform3fv(p.u.uGC, F.globe.c);
    gl.uniform1f(p.u.uGR, F.globe.r);
    gl.uniform1f(p.u.uPxA, F.pxA);
    gl.uniform1f(p.u.uT, F.time);
    gl.uniform2f(p.u.uRes, W, H);
    gl.uniform4fv(p.u.uFx, F.fx);
    gl.uniform4fv(p.u.uTx, F.tx);
    if (p.u.uShine) gl.uniform1f(p.u.uShine, F.shine == null ? -1 : F.shine);
    fullscreen();
    gl.enable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
  }

  return { init, setStrokes, setAtlas, setText, resize, render, SP_F, SP_CAP, get gl() { return gl; } };
})();
