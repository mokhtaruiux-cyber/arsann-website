/* Scene 03 (Blender v10 work copy) material finish. glTF cannot carry Blender's procedural nodes, so the look-defining ones are rebuilt here:
 * braided rein, skin depth fixes, shemagh check, hooves and the bay horse coat. Values were tuned against the Blender render, not guessed. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as THREE from 'three';
// ---- procedural braided-leather rein (replaces the plain gold material in the preview only)
function braidTex(): THREE.CanvasTexture{const W=256,H=512,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d')!,d=x.createImageData(W,H);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const u=i/W,v=j/H;
  const ch=Math.abs(u-.5)*2;                       // 0 centre .. 1 edge
  const ph=(v*8+ch*1.0)%1;                         // chevron phase (V-shaped plaits)
  const strand=Math.sin(ph*Math.PI);               // 0..1 across one plait
  const groove=Math.pow(1-strand,3);
  const shade=.55+.45*strand-.35*groove;
  const k=(j*W+i)*4;d.data[k]=205*shade+45;d.data[k+1]=112*shade+22;d.data[k+2]=48*shade+8;d.data[k+3]=255}
 x.putImageData(d,0,0);const tx=new THREE.CanvasTexture(c);tx.wrapS=tx.wrapT=THREE.RepeatWrapping;tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=8;return tx}
function braidBump(): THREE.CanvasTexture{const W=256,H=512,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d')!,d=x.createImageData(W,H);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const u=i/W,v=j/H,ch=Math.abs(u-.5)*2,ph=(v*8+ch)%1,s=Math.sin(ph*Math.PI),g=Math.round(255*(.15+.85*s));const k=(j*W+i)*4;d.data[k]=d.data[k+1]=d.data[k+2]=g;d.data[k+3]=255}
 x.putImageData(d,0,0);const tx=new THREE.CanvasTexture(c);tx.wrapS=tx.wrapT=THREE.RepeatWrapping;return tx}
const BRAID={rep:[6,1],swap:true};
export function applyBraid(root: THREE.Object3D){const map=braidTex(),bump=braidBump();
 root.traverse((o: any)=>{if(o.isMesh&&(/Rein.rope/.test(o.name)||/warm gold/.test(o.material?.name||''))){
  const m=o.material.clone();m.color.set(0xffffff);m.map=map.clone();m.bumpMap=bump.clone();m.bumpScale=2.5;m.roughness=.55;m.metalness=0;
  for(const k of['map','bumpMap']){const tx=m[k] as THREE.Texture;tx.repeat.set(BRAID.rep[0],BRAID.rep[1]);if(BRAID.swap){tx.rotation=Math.PI/2;tx.center.set(.5,.5);tx.repeat.set(BRAID.rep[1],BRAID.rep[0])}tx.needsUpdate=true}
  m.needsUpdate=true;o.material=m;}})}

// BLEND materials from Blender have depthWrite off in three.js, so the hidden inside faces (eye sockets / mouth) paint over the skin.
// Skin becomes opaque; hair cards use alpha-test instead of blending.
export function fixSkin(root: THREE.Object3D){root.traverse((o: any)=>{if(!(o.isMesh&&o.material&&/^Human\./.test(o.material.name)))return;const m=o.material;
  if(/body|shoes/.test(m.name)){m.transparent=false;m.alphaTest=0;m.depthWrite=true}
  else if(/high-poly/.test(m.name)){m.transparent=false;m.alphaTest=0.5;m.depthWrite=true;m.roughness=.25}
  else if(/beard|moustache|short01/.test(m.name)){m.transparent=false;m.alphaTest=0.45;m.alphaToCoverage=true;m.depthWrite=true;m.side=THREE.DoubleSide;m.roughness=.8}
  m.needsUpdate=true})}

// glTF cannot carry Blender's procedural nodes, so the preview rebuilds the two look-defining ones:
// Shemagh_RedCheck (red/white check) and horse.body.pattern (dark brown coat)
export function fixLooks(root: THREE.Object3D){root.traverse((o: any)=>{if(!o.isMesh||!o.material)return;const m=o.material;
 if(/Ghutra/i.test(o.name)){
   m.map=null;m.color.set(0xffffff);m.roughness=.85;m.metalness=0;m.side=THREE.DoubleSide;
   m.onBeforeCompile=(sh: any)=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvOP=position;');
     sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vOP;').replace('#include <map_fragment>',
      'vec3 q=floor(vOP*48.);float ck=mod(q.x+q.y+q.z,2.);vec3 red=vec3(.62,.015,.03),wht=vec3(.92,.90,.88);diffuseColor.rgb=mix(wht,red,ck);')};
   m.needsUpdate=true}
 if(m.name==='horse.hair.export'||m.name==='horse.hair.export.tail'){m.transparent=false;m.alphaTest=.38;m.alphaToCoverage=true;m.depthWrite=true;m.side=THREE.DoubleSide;m.roughness=.72;m.metalness=0;m.needsUpdate=true}
 if(m.name==='horse_hooves'){m.map=null;m.color.setRGB(.02,.02,.02);m.roughness=.45;m.needsUpdate=true}
 if(m.name==='horse.body.pattern'){m.transparent=false;m.alphaTest=0;m.alphaMap=null;m.opacity=1;m.depthWrite=true;m.side=THREE.FrontSide;m.map=null;m.bumpMap=null;m.normalMap=null;m.roughnessMap=null;m.vertexColors=false;m.color.setRGB(1,1,1);m.roughness=.85;m.metalness=0;
   m.onBeforeCompile=(sh: any)=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <skinning_vertex>','#include <skinning_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
     sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <map_fragment>',
      'float hh=smoothstep(.22,.85,vWp.y);vec3 brown=vec3(.062,.027,.015);vec3 dark=vec3(.010,.006,.005);vec3 q3=vWp*vec3(420.,140.,420.);float n1=fract(sin(dot(floor(q3.xy),vec2(12.9898,78.233))+floor(q3.z)*37.7)*43758.5453);float n2=fract(sin(dot(floor(vWp.xz*4.),vec2(41.3,17.9))+floor(vWp.y*4.)*5.1)*9421.7);vec3 coat=brown*(.9+.2*n1)*(.9+.2*n2)*(1.+.5*smoothstep(1.0,1.4,vWp.y));diffuseColor.rgb=mix(dark,coat,hh);').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat fr=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),2.5);totalEmissiveRadiance+=vec3(.10,.052,.028)*fr*smoothstep(.22,.85,vWp.y);')};
   m.needsUpdate=true}
})}

/** ARS-167 (?p7=-deserthold, master plan §46.18): the walk's exported channels include every bone of both rigs, and most of them hold one
 *  value for the whole loop (horse 1,066 of 1,369, rider 205 of 240, lead 35 of 84: bones the walk does not move). The mixer evaluated
 *  and wrote all of them every frame. A channel whose keys are all equal is applied once here, to its own node, and taken out of its clip;
 *  the channels that move play as before, so every frame's pose is the same. A channel shared by two clips (blended by the mixer), a
 *  morph-weight channel and one whose node cannot be found are left alone. Call before the mixer is made. Returns how many were held. */
export function holdStillChannels(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
  const uses = new Map<string, number>(); for (const c of clips) for (const t of c.tracks) uses.set(t.name, (uses.get(t.name) ?? 0) + 1);
  let held = 0;
  for (const c of clips) c.tracks = c.tracks.filter(t => {
    if (uses.get(t.name) !== 1) return true;
    const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name);
    const size = propertyName === 'quaternion' ? 4 : propertyName === 'position' || propertyName === 'scale' ? 3 : 0;
    if (!size || t.values.length !== t.times.length * size) return true;   // weights, or a cubic-spline track (tangents per key)
    const v = t.values; for (let i = size; i < v.length; i++) if (v[i] !== v[i % size]) return true;   // exactly equal keys only
    const node = THREE.PropertyBinding.findNode(root, nodeName) as THREE.Object3D | undefined; if (!node) return true;
    (node[propertyName as 'position' | 'quaternion' | 'scale'] as THREE.Vector3 | THREE.Quaternion).fromArray(v, 0);
    held++; return false;
  });
  return held;
}
