// Render pixelado: escena a baja resolución + pasada de normales → contorno de tinta, tramado y color limitado.
import * as T from '../vendor/three.module.min.js';
import { NO_INK } from './geo.js';

const FRAG = `
#include <common>
varying vec2 vUv;
uniform sampler2D tColor, tNormal, tDepth;
uniform vec2 px; uniform float near, far, speed, time, flash, aspect;
float iz(vec2 uv){ float d = texture2D(tDepth, uv).x; return (far - d*(far-near)) / (near*far); }
float bayer(vec2 p){
  ivec2 i = ivec2(mod(p,4.)); int k = i.x + i.y*4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return m[k]/16. - .47;
}
float hash(float n){ return fract(sin(n)*43758.5453); }
void main(){
  vec3 col = texture2D(tColor, vUv).rgb;
  float c = iz(vUv), z = 1./c;
  vec2 dx = vec2(px.x,0.), dy = vec2(0.,px.y);
  // 1/z es lineal en pantalla sobre un plano: su laplaciano solo salta en las siluetas.
  float lx = 2.*c - iz(vUv+dx) - iz(vUv-dx), ly = 2.*c - iz(vUv+dy) - iz(vUv-dy);
  float sil = step(.07, max(lx,ly)*z);
  vec3 n = texture2D(tNormal, vUv).xyz*2.-1.;
  vec3 r = texture2D(tNormal, vUv+dx).xyz*2.-1., u = texture2D(tNormal, vUv+dy).xyz*2.-1.;
  float crease = step(min(dot(n,r), dot(n,u)), .62) * (1.-smoothstep(25.,60.,z));
  float ink = max(sil*(1.-smoothstep(70.,240.,z)*.85), crease*.6);
  col = mix(col, col*vec3(.16,.12,.24), ink);

  col = sRGBTransferOETF(vec4(col,1.)).rgb;
  float g = dot(col, vec3(.3,.59,.11));
  col = mix(vec3(g), col, 1.18);
  const float L = 17.;
  col = floor(col*L + .5 + bayer(gl_FragCoord.xy)*.7)/L;

  // Líneas de velocidad de cómic
  if(speed > .01){
    vec2 q = (vUv-.5)*vec2(aspect,1.);
    float a = atan(q.y,q.x)*22., f = floor(time*16.);
    float h = hash(floor(a)+f*7.1), rad = length(q);
    float w = abs(fract(a)-.5);
    if(h > 1.-speed*.34 && rad > .42+h*.0+hash(floor(a)*3.+f)*.3 && w < (rad-.35)*.55) col = mix(col, vec3(1.), .75);
  }
  col = mix(col, vec3(1.), flash);
  gl_FragColor = vec4(col,1.);
}`;

export class PixelRenderer {
  constructor(canvas) {
    this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = T.BasicShadowMap;
    this.r.setPixelRatio(1);
    this.lines = 270;
    this.color = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    this.normal = new T.WebGLRenderTarget(4, 4, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) });
    this.normalMat = new T.MeshNormalMaterial({ side: T.DoubleSide });
    this.u = {
      tColor: { value: this.color.texture }, tNormal: { value: this.normal.texture }, tDepth: { value: this.normal.depthTexture },
      px: { value: new T.Vector2() }, near: { value: 0.3 }, far: { value: 900 }, speed: { value: 0 }, time: { value: 0 }, flash: { value: 0 }, aspect: { value: 1 },
    };
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, fragmentShader: FRAG,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }',
    }));
    this.quad.frustumCulled = false;
    this.post = new T.Scene();
    this.post.add(this.quad);
    this.postCam = new T.Camera();
  }

  /** Ajusta el lienzo a píxeles enteros de pantalla para que todos midan lo mismo. */
  resize(camera) {
    const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
    const scale = Math.max(1, Math.round((Math.min(H, W * 0.75) * dpr) / this.lines));
    const w = Math.ceil((W * dpr) / scale), h = Math.ceil((H * dpr) / scale);
    this.r.setSize(w, h, false);
    const st = this.r.domElement.style;
    st.width = `${(w * scale) / dpr}px`; st.height = `${(h * scale) / dpr}px`;
    this.color.setSize(w, h); this.normal.setSize(w, h);
    this.u.px.value.set(1 / w, 1 / h);
    this.u.aspect.value = w / h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  render(scene, camera) {
    const { r } = this;
    this.u.near.value = camera.near; this.u.far.value = camera.far;
    camera.layers.enableAll();
    r.setRenderTarget(this.color);
    r.render(scene, camera);

    camera.layers.disable(NO_INK);
    r.shadowMap.autoUpdate = false;
    const { fog } = scene;
    scene.fog = null;
    scene.overrideMaterial = this.normalMat;
    r.setRenderTarget(this.normal);
    r.render(scene, camera);
    scene.overrideMaterial = null;
    scene.fog = fog;
    r.shadowMap.autoUpdate = true;

    r.setRenderTarget(null);
    r.render(this.post, this.postCam);
  }
}
