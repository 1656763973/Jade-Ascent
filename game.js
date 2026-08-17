'use strict';
/* 墨剑修仙录 · 真3D第一人称水墨原型（Three.js）
 * 程序化水墨大世界：宣纸底 + 墨色山峦剪影 + 雾；御剑/赶路双第一人称视角；
 * 无畏契约式原始鼠标视角（无加速、线性灵敏度）；大罗金仙飞升彩色宇宙。
 */

// ===================== 基础数据 =====================
const REALMS = ["炼气","筑基","金丹","元婴","化神","炼虚","合体","大乘","渡劫",
                "地仙","天仙","金仙","大罗金仙","仙帝"];
const TIERS  = ["次品","凡品","精品","灵器","仙器","神器"];
const ELEMENTS = { "金":"#d4af37","木":"#4caf50","水":"#2196f3","火":"#f44336",
                   "土":"#8d6e63","光":"#fff176","暗":"#9c27b0","雷":"#7c4dff" };
const SWORD_REALM = 2, UNIVERSE_REALM = 13;
function expNeed(i){ return Math.floor(80*Math.pow(1.55,i)); }
function rand(a,b){ return a+Math.random()*(b-a); }
function clamp(v,a,b){ return v<a?a:v>b?b:v; }
function dist2D(ax,az,bx,bz){ return Math.hypot(ax-bx,az-bz); }

// ===================== 状态 =====================
const G = {
  screen:'title', gender:'男', preset:0,
  realm:3, exp:0, lingShi:120, neiDanLow:0, neiDanHigh:0,
  invincible:false, tier:0, element:'火',
  yaw:0, pitch:0, throttle:0, speed:0, gear:1, locked:false,
  mapR:12000, eyeY:3.4,
  monsters:[], pois:[], trail:[],
  caveQuality:1, meditating:false, activeCave:null, meditateT:0,
  ridingT:0, universeEntered:false,
  keys:{}, mouseX:0, mouseY:0,
  lockTarget:null, mapOpen:false, mapZoom:1, wasLockedBeforeMap:false,
  inSect:false, sectPOI:null, sectReturn:null, sectCamYaw:0, sectCamPitch:0, gait:0
};

// ===================== Three 基础 =====================
const view = document.getElementById('view');
const scene = new THREE.Scene();
const PAPER = 0xf2ece0;
scene.background = new THREE.Color(PAPER);
scene.fog = new THREE.Fog(PAPER, 2200, 11000);

const camera = new THREE.PerspectiveCamera(78, innerWidth/innerHeight, 0.1, 30000);
camera.rotation.order = 'YXZ';
camera.position.set(0, G.eyeY, 0);

const renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(PAPER, 1);
view.appendChild(renderer.domElement);
const canvasEl = renderer.domElement;

// 残影 + 泛光（Bloom）后处理：Bloom 在 RenderPass 之后、Afterimage 之前，
// 使发光粒子/能量在残影中同样带光晕；高阈值避免纸色背景泛白。
let composer=null, afterimagePass=null, bloomPass=null;
function setupPost(){
  composer = new THREE.EffectComposer(renderer);
  composer.addPass(new THREE.RenderPass(scene, camera));
  bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.45, 0.96);
  composer.addPass(bloomPass);
  afterimagePass = new THREE.AfterimagePass(0.0);
  composer.addPass(afterimagePass);
}
setupPost();

addEventListener('resize', ()=>{
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if(composer) composer.setSize(innerWidth, innerHeight);
});

// ===================== 水墨纹理（程序生成，非滤镜） =====================
function cvs(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }

function paperTexture(){
  const c=cvs(512,512), x=c.getContext('2d');
  x.fillStyle='#f2ece0'; x.fillRect(0,0,512,512);
  for(let i=0;i<46;i++){ x.fillStyle='rgba(120,110,90,'+(Math.random()*0.05)+')';
    x.beginPath(); x.arc(Math.random()*512,Math.random()*512,Math.random()*90+15,0,7); x.fill(); }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(60,60); return t;
}
function mountainTexture(){
  const c=cvs(512,256), x=c.getContext('2d');
  x.clearRect(0,0,512,256);
  // 墨色山峦剪影（多层叠加，顶虚底实）
  for(let layer=0; layer<3; layer++){
    x.fillStyle='rgba(22,20,16,'+(0.55-layer*0.12)+')';
    x.beginPath(); x.moveTo(0,256);
    let px=0;
    while(px<512){ const w=70+Math.random()*110, h=70+Math.random()*150*(1-layer*0.25);
      x.quadraticCurveTo(px+w*0.5, 256-h, px+w, 256-Math.random()*24); px+=w; }
    x.lineTo(512,256); x.closePath(); x.fill();
  }
  const t=new THREE.CanvasTexture(c); return t;
}
function pineTexture(){
  const c=cvs(128,256), x=c.getContext('2d'); x.clearRect(0,0,128,256);
  x.fillStyle='rgba(20,18,14,0.9)';
  for(let i=0;i<5;i++){ const y=40+i*42, w=50-i*7;
    x.beginPath(); x.moveTo(64,y); x.lineTo(64-w,y+34); x.lineTo(64+w,y+34); x.closePath(); x.fill(); }
  x.fillRect(60,40,8,210);
  return new THREE.CanvasTexture(c);
}
function creatureTexture(big){
  const c=cvs(128,128), x=c.getContext('2d'); x.clearRect(0,0,128,128);
  x.fillStyle = big? 'rgba(90,20,20,0.92)':'rgba(30,28,24,0.88)';
  x.beginPath(); x.arc(64,72, big?40:30, 0, 7); x.fill();
  // 触须
  x.strokeStyle=x.fillStyle; x.lineWidth=4;
  for(let i=-2;i<=2;i++){ x.beginPath(); x.moveTo(64,40); x.lineTo(64+i*14,8); x.stroke(); }
  x.fillStyle='#f2ece0'; x.beginPath(); x.arc(52,66,6,0,7); x.arc(76,66,6,0,7); x.fill();
  x.fillStyle='#111'; x.beginPath(); x.arc(52,66,3,0,7); x.arc(76,66,3,0,7); x.fill();
  return new THREE.CanvasTexture(c);
}
function labelTexture(text,col){
  const c=cvs(256,64), x=c.getContext('2d'); x.clearRect(0,0,256,64);
  x.fillStyle=col||'#17140f'; x.font='28px "KaiTi",serif'; x.textAlign='center'; x.textBaseline='middle';
  x.fillText(text,128,34);
  return new THREE.CanvasTexture(c);
}
function caveTexture(){
  const c=cvs(160,160), x=c.getContext('2d'); x.clearRect(0,0,160,160);
  x.fillStyle='rgba(20,18,14,0.9)';
  x.fillRect(40,30,12,110); x.fillRect(108,30,12,110);  // 柱
  x.beginPath(); x.moveTo(30,34); x.quadraticCurveTo(80,4,130,34); x.lineTo(130,46); x.quadraticCurveTo(80,20,30,46); x.closePath(); x.fill();
  x.fillStyle='rgba(20,18,14,0.55)'; x.beginPath(); x.ellipse(80,110,26,30,0,0,7); x.fill(); // 洞口
  return new THREE.CanvasTexture(c);
}
function sectTexture(big){
  const c=cvs(200,200), x=c.getContext('2d'); x.clearRect(0,0,200,200);
  x.fillStyle='rgba(20,18,14,0.85)';
  // 飞檐屋顶
  x.beginPath(); x.moveTo(20,90); x.quadraticCurveTo(100,30,180,90); x.lineTo(160,100); x.quadraticCurveTo(100,55,40,100); x.closePath(); x.fill();
  x.fillRect(60,95,80,90);
  x.fillStyle='rgba(20,18,14,0.6)'; x.fillRect(85,120,30,65);
  if(big){ x.lineWidth=3; x.strokeStyle='rgba(20,18,14,0.85)'; x.strokeRect(20,60,160,20); }
  return new THREE.CanvasTexture(c);
}
function townTexture(){
  const c=cvs(200,140), x=c.getContext('2d'); x.clearRect(0,0,200,140);
  x.fillStyle='rgba(20,18,14,0.8)';
  for(let i=0;i<6;i++){ const w=22+Math.random()*10, h=40+Math.random()*50; const px=12+i*30;
    x.fillRect(px,140-h,w,h); x.beginPath(); x.moveTo(px-4,140-h); x.lineTo(px+w/2,140-h-16); x.lineTo(px+w+4,140-h); x.closePath(); x.fill(); }
  return new THREE.CanvasTexture(c);
}
function cloudTexture(){
  const c=cvs(256,128), x=c.getContext('2d'); x.clearRect(0,0,256,128);
  const grad=x.createRadialGradient(128,64,10,128,64,110);
  grad.addColorStop(0,'rgba(80,76,72,0.35)');
  grad.addColorStop(0.5,'rgba(120,114,108,0.18)');
  grad.addColorStop(1,'rgba(180,172,164,0)');
  x.fillStyle=grad; x.fillRect(0,0,256,128);
  x.strokeStyle='rgba(60,56,52,0.22)'; x.lineWidth=2;
  for(let i=0;i<4;i++){ x.beginPath(); x.moveTo(20+rand(0,60),40+rand(-10,30)); x.bezierCurveTo(80+rand(-20,40),20+rand(-10,20),160+rand(-40,20),60+rand(-20,20),240-rand(0,40),40+rand(-10,30)); x.stroke(); }
  return new THREE.CanvasTexture(c);
}
function skyBeastTexture(){
  const c=cvs(160,100), x=c.getContext('2d'); x.clearRect(0,0,160,100);
  x.fillStyle='rgba(24,22,18,0.78)';
  // 鹤/灵兽剪影：长颈、双翼、尾羽
  x.beginPath(); x.moveTo(20,58); x.quadraticCurveTo(40,30,70,42); x.quadraticCurveTo(90,20,130,38); x.quadraticCurveTo(110,55,140,62); x.quadraticCurveTo(100,68,80,58); x.quadraticCurveTo(55,75,30,66); x.quadraticCurveTo(15,62,20,58); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(60,46); x.quadraticCurveTo(35,18,10,28); x.quadraticCurveTo(40,36,58,48); x.fill();
  x.beginPath(); x.moveTo(80,48); x.quadraticCurveTo(115,22,148,34); x.quadraticCurveTo(110,44,82,52); x.fill();
  x.fillStyle='rgba(24,22,18,0.45)'; x.fillRect(95,58,42,3);
  return new THREE.CanvasTexture(c);
}

// ===================== 世界构建 =====================
const worldGroup = new THREE.Group(); scene.add(worldGroup);
const spaceGroup = new THREE.Group(); spaceGroup.visible=false; scene.add(spaceGroup);
const skyGroup = new THREE.Group(); scene.add(skyGroup);
const G_clouds=[], G_beasts=[];
let warpLinesGroup=null, G_warpLines=[];

function spriteAt(tex, x,y,z, sx,sy, fog){
  const m=new THREE.SpriteMaterial({ map:tex, transparent:true, depthWrite:false, fog: fog!==false });
  const s=new THREE.Sprite(m); s.position.set(x,y,z); s.scale.set(sx,sy,1); return s;
}

// ===================== 3D 水墨模型工厂（替换平面 billboard） =====================
const inkMats = {
  hard:   new THREE.MeshBasicMaterial({ color:0x14120d }),
  soft:   new THREE.MeshBasicMaterial({ color:0x201c16, transparent:true, opacity:0.92 }),
  foliage:new THREE.MeshBasicMaterial({ color:0x1b2a1c }),
  stone:  new THREE.MeshBasicMaterial({ color:0x2a2620, transparent:true, opacity:0.9 })
};
// 墨松：圆柱树干 + 分层圆锥树冠（立体）
function makeTree(scale){
  scale=scale||1;
  const g=new THREE.Group();
  const h=rand(10,18)*scale;
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.5*scale,0.95*scale,h,6), inkMats.hard);
  trunk.position.y=h/2; g.add(trunk);
  for(let i=0;i<3;i++){
    const ly=h*(0.45+i*0.3), lr=(2.4-i*0.55)*scale;
    const cone=new THREE.Mesh(new THREE.ConeGeometry(lr, h*0.55, 7), inkMats.foliage);
    cone.position.y=ly; g.add(cone);
  }
  return g;
}
// 妖兽：浮空身躯 + 触须 + 双眼（朝 -z 为正面）
function makeMonster(big){
  const sc=big?2.4:1.3, g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,12,9), inkMats.soft);
  body.scale.set(1.3,0.85,1.7); body.position.y=1.4*sc; g.add(body);
  for(let i=0;i<6;i++){
    const a=i/6*Math.PI*2;
    const t=new THREE.Mesh(new THREE.CylinderGeometry(0.05*sc,0.22*sc,sc*1.8,5), inkMats.soft);
    t.position.set(Math.cos(a)*0.6*sc, 1.4*sc-sc*0.9, Math.sin(a)*0.6*sc);
    t.rotation.x=Math.cos(a)*0.5; t.rotation.z=-Math.sin(a)*0.5; g.add(t);
  }
  const eyeMat=new THREE.MeshBasicMaterial({ color: big?0xc0392b:0x6b5b4a, fog:false });
  for(const sx of [-0.35,0.35]){
    const e=new THREE.Mesh(new THREE.SphereGeometry(0.18*sc,8,8), eyeMat);
    e.position.set(sx*sc, 1.7*sc, -1.4*sc); g.add(e);
  }
  return g;
}
// 殿堂：台基 + 墙体 + 立柱 + 四坡屋顶（中式剪影）
function makeHall(scale){
  const grp=new THREE.Group(), w=9*scale, d=13*scale, h=9*scale;
  const base=new THREE.Mesh(new THREE.BoxGeometry(w*1.15,h*0.5,d*1.15), inkMats.stone); base.position.y=h*0.25; grp.add(base);
  const wall=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), inkMats.hard); wall.position.y=h*0.5+h*0.5; grp.add(wall);
  const roof=new THREE.Mesh(new THREE.ConeGeometry(w*1.3, h*0.7, 4), inkMats.hard);
  roof.position.y=h+h*0.35; roof.rotation.y=Math.PI/4; grp.add(roof);
  for(const sx of [-1,1]) for(const sz of [-1,1]){
    const p=new THREE.Mesh(new THREE.BoxGeometry(0.8*scale, h*1.05, 0.8*scale), inkMats.hard);
    p.position.set(sx*(w/2+0.6*scale), h*0.52, sz*(d/2+0.6*scale)); grp.add(p);
  }
  // 暖色窗灯（增强水墨建筑的生活气息）
  const winMat=new THREE.MeshBasicMaterial({ color:0xe8c98f, transparent:true, opacity:0.85 });
  const nWin=Math.max(2, Math.floor(scale));
  for(let i=0;i<nWin;i++){
    const wy=h*0.5 + (i+1)*(h*0.35/(nWin+1));
    for(const sx of [-0.7,0.7]){
      const win=new THREE.Mesh(new THREE.PlaneGeometry(w*0.18, h*0.15), winMat);
      win.position.set(sx*w*0.5, wy, d*0.52); win.rotation.y=sx>0?Math.PI/2:-Math.PI/2; grp.add(win);
    }
  }
  return grp;
}
// 宗门：多层殿宇 + 梯田式院落 + 环山围墙（大气，不再像积木）
function makeSect(big){
  const g=new THREE.Group(), s=big?6.0:4.0;
  // 山形台基
  const baseH=6*s;
  const base=new THREE.Mesh(new THREE.CylinderGeometry(34*s,42*s,baseH,8), inkMats.stone);
  base.position.y=baseH*0.5; g.add(base);
  // 主殿（山顶）
  const main=makeHall(s*1.25); main.position.y=baseH; g.add(main);
  // 两侧偏殿（低一层）
  const wingY=baseH - s*2.5;
  for(const sx of [-1,1]){
    const wing=makeHall(s*0.9); wing.position.set(sx*22*s, wingY, 8*s); wing.rotation.y=-sx*0.25; g.add(wing);
    // 连廊
    const bridge=new THREE.Mesh(new THREE.BoxGeometry(10*s, s*0.6, 4*s), inkMats.hard);
    bridge.position.set(sx*11*s, wingY+s*1.8, 4*s); g.add(bridge);
  }
  // 山门与前殿
  const gate=makeHall(s*0.85); gate.position.set(0, wingY, 26*s); g.add(gate);
  // 多层塔楼
  const nTowers=big?4:2;
  for(let i=0;i<nTowers;i++){
    const a=(i/nTowers+0.125)*Math.PI*2;
    const t=makeHall(s*0.55); t.position.set(Math.cos(a)*30*s, wingY, Math.sin(a)*30*s); t.rotation.y=-a; g.add(t);
  }
  // 环山围墙（方形带角楼）
  const wallH=5*s, wallR=38*s;
  for(const sx of [-1,1]) for(const sz of [-1,1]){
    const corner=new THREE.Mesh(new THREE.BoxGeometry(5*s, wallH*1.6, 5*s), inkMats.hard);
    corner.position.set(sx*wallR, wingY+wallH*0.7, sz*wallR); g.add(corner);
  }
  for(const sx of [-1,1]){
    const w1=new THREE.Mesh(new THREE.BoxGeometry(3*s, wallH, wallR*2), inkMats.hard); w1.position.set(sx*wallR, wingY+wallH*0.5, 0); g.add(w1);
    const w2=new THREE.Mesh(new THREE.BoxGeometry(wallR*2, wallH, 3*s), inkMats.hard); w2.position.set(0, wingY+wallH*0.5, sx*wallR); g.add(w2);
  }
  return g;
}
// 城镇：梁山式层层叠叠屋舍（山城/寨子感，庞大醒目）
function makeTown(){
  const g=new THREE.Group();
  const nRows=Math.ceil(rand(4,7));
  const rowWidth=rand(55,80), tierDepth=rand(45,70);
  const baseScale=rand(3.5,5.0);
  // 山坡台基
  const hillW=nRows*rowWidth*0.9, hillD=nRows*tierDepth*0.9, hillH=nRows*tierDepth*0.32;
  const hill=new THREE.Mesh(new THREE.BoxGeometry(hillW, hillH, hillD), inkMats.stone);
  hill.position.y=hillH*0.45; g.add(hill);
  // 城门楼（最下层正中，朝 +z）
  const gateY=hillH*0.9;
  const gate=makeHall(baseScale*1.35); gate.position.set(0, gateY, hillD*0.5+tierDepth*0.25); g.add(gate);
  // 逐层屋舍
  for(let row=0; row<nRows; row++){
    const y=gateY + row*tierDepth*0.30;
    const z=-(row - (nRows-1)*0.5)*tierDepth*0.85;
    const houses=Math.ceil(rand(5,9));
    for(let i=0; i<houses; i++){
      const s=baseScale*rand(0.75,1.1);
      const h=makeHall(s);
      const x=(i-(houses-1)/2)*rowWidth*rand(0.85,1.15);
      h.position.set(x, y, z+rand(-10,10));
      h.rotation.y=rand(-0.12,0.12); g.add(h);
    }
    // 层间护墙
    const wall=new THREE.Mesh(new THREE.BoxGeometry(hillW*0.95, baseScale*2.4, baseScale*1.3), inkMats.stone);
    wall.position.set(0, y+baseScale*1.1, z+tierDepth*0.42); g.add(wall);
  }
  // 山顶主寨/聚义厅
  const topY=gateY + (nRows-1)*tierDepth*0.30 + baseScale*3.2;
  const keep=makeHall(baseScale*1.5); keep.position.set(0, topY, 0); g.add(keep);
  const keepRoof=new THREE.Mesh(new THREE.ConeGeometry(baseScale*7, baseScale*11, 4), inkMats.hard);
  keepRoof.position.set(0, topY+baseScale*6.5, 0); keepRoof.rotation.y=Math.PI/4; g.add(keepRoof);
  // 两侧旌旗杆（高杆+布条）
  for(const sx of [-1,1]){
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(baseScale*0.08, baseScale*0.08, baseScale*14, 6), inkMats.hard);
    pole.position.set(sx*hillW*0.35, topY+baseScale*5, 0); g.add(pole);
    const banner=new THREE.Mesh(new THREE.BoxGeometry(baseScale*0.15, baseScale*4, baseScale*0.05), new THREE.MeshBasicMaterial({color:0x8a1c1c}));
    banner.position.set(sx*hillW*0.35+sx*baseScale*0.15, topY+baseScale*4, 0); g.add(banner);
  }
  return g;
}
// 洞府：巨石山门 + 幽深洞口
function makeCave(q){
  const g=new THREE.Group(), s=2.6+q*0.45;
  const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(16*s,0), inkMats.stone); rock.position.y=12*s; g.add(rock);
  const opening=new THREE.Mesh(new THREE.SphereGeometry(7*s,14,12), new THREE.MeshBasicMaterial({color:0x070605}));
  opening.position.set(0,10*s,7*s); opening.scale.set(1,1.4,0.5); g.add(opening);
  // 洞口两侧石灯柱
  for(const sx of [-1,1]){
    const pillar=new THREE.Mesh(new THREE.CylinderGeometry(0.8*s,1.0*s,10*s,6), inkMats.hard);
    pillar.position.set(sx*9*s,5*s,8*s); g.add(pillar);
  }
  return g;
}
// 飞行灵兽（3D）：身躯 + 颈首 + 双翼（可扇动，存于 userData.wings）
function makeBeast(){
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,10,8), inkMats.soft); body.scale.set(2.2,0.9,1); body.position.y=0.4; g.add(body);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.5,2,6), inkMats.soft); neck.rotation.z=Math.PI/2.2; neck.position.set(1.6,0.8,0); g.add(neck);
  const head=new THREE.Mesh(new THREE.ConeGeometry(0.5,1.4,6), inkMats.soft); head.rotation.z=-Math.PI/2; head.position.set(2.8,1.1,0); g.add(head);
  const tail=new THREE.Mesh(new THREE.ConeGeometry(0.4,2.4,6), inkMats.soft); tail.rotation.z=Math.PI/2+0.4; tail.position.set(-2.2,-0.1,0); g.add(tail);
  const wingGeo=new THREE.BufferGeometry();
  // 三角翼（平面）
  const v=new Float32Array([0,0,0, 4,0.6,0, 0,0,2.2]); wingGeo.setAttribute('position', new THREE.Float32BufferAttribute(v,3));
  wingGeo.computeVertexNormals();
  const wings=[];
  for(const sz of [1,-1]){
    const pivot=new THREE.Group(); pivot.position.set(-0.4,1.0,0);
    const mesh=new THREE.Mesh(wingGeo, new THREE.MeshBasicMaterial({ color:0x201c16, transparent:true, opacity:0.85, side:THREE.DoubleSide }));
    mesh.scale.z=sz; pivot.add(mesh); g.add(pivot); wings.push(pivot);
  }
  g.userData.wings=wings;
  return g;
}

function buildWorld(){
  // 地面（尺寸随地图翻倍）
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(G.mapR*4, G.mapR*4),
    new THREE.MeshBasicMaterial({ map: paperTexture() }));
  ground.rotation.x=-Math.PI/2; worldGroup.add(ground);

  // 远山（墨色剪影，billboard，受雾影响→融入宣纸）
  const mt=mountainTexture();
  for(let i=0;i<130;i++){
    const ang=rand(0,Math.PI*2), r=rand(1500, G.mapR*0.92);
    const sx=rand(1600,4200), sy=sx*rand(0.4,0.6);
    const s=spriteAt(mt, Math.cos(ang)*r, sy*0.5, Math.sin(ang)*r, sx, sy, true);
    worldGroup.add(s);
  }
  // 墨松（3D 立体树）
  for(let i=0;i<260;i++){
    const ang=rand(0,Math.PI*2), r=rand(200, G.mapR*0.85);
    const sc=rand(0.7,1.8);
    const t=makeTree(sc); t.position.set(Math.cos(ang)*r, 0, Math.sin(ang)*r);
    t.rotation.y=rand(0,Math.PI*2); worldGroup.add(t);
  }
  // 据点：宗门 / 城镇 / 洞府（3D 建筑群）
  G.pois=[];
  const sectNames=['天道宗','玄霄门','太虚观','青冥剑宗','万象阁','无妄寺','寒山派','凌云宗'];
  const townNames=['云来镇','落霞城','碧水村','风陵渡','栖梧城'];
  for(let i=0;i<38;i++){
    // 建筑放大后避免重叠：新据点与已有据点保持最小距离
    let x=0,z=0,ok=false,attempts=0;
    while(!ok && attempts<30){
      const ang=rand(0,Math.PI*2), r=Math.sqrt(Math.random())*G.mapR*0.95;
      x=Math.cos(ang)*r; z=Math.sin(ang)*r; ok=true;
      for(const p of G.pois){ if(Math.hypot(p.x-x,p.z-z)<1400){ ok=false; break; } }
      attempts++;
    }
    const t=Math.random();
    let obj, name, type;
    if(t<0.45){ const q=Math.ceil(rand(1,5)); type='cave'; name='洞府·'+q+'品';
      obj=makeCave(q); obj.position.set(x,11, z); }
    else if(t<0.8){ const big=Math.random()<0.4; type='sect'; name=sectNames[i%sectNames.length]+(big?'（大宗）':'');
      obj=makeSect(big); obj.position.set(x,0, z); }
    else { type='town'; name=townNames[i%townNames.length]; obj=makeTown(); obj.position.set(x,0, z); }
    worldGroup.add(obj);
    const lab=spriteAt(labelTexture(name), x, (type==='cave'?240:type==='sect'?420:460), z, 320, 80, false);
    worldGroup.add(lab);
    G.pois.push({ x, z, type, name, q:(type==='cave'?Math.ceil(rand(1,5)):1), sprite:obj });
  }
  generateSky();
  // 预建宗门内景（PBR 纹理生成较耗时），避免飞行中按 F 时同步卡顿/异常；进入时再定位到具体 POI
  try { buildSectInterior({x:0,z:0}); if(sectGroup) sectGroup.visible=false; }
  catch(e){ console.error('宗门内景预构建失败:', e); }
}

function generateSky(){
  G_clouds.length=0; G_beasts.length=0;
  while(skyGroup.children.length>0) skyGroup.remove(skyGroup.children[0]);
  // 水墨云：低饱和、大尺度、缓慢漂移
  const ct=cloudTexture();
  for(let i=0;i<30;i++){
    const ang=rand(0,Math.PI*2), r=rand(2500,G.mapR*0.92);
    const s=spriteAt(ct, Math.cos(ang)*r, rand(1500,2800), Math.sin(ang)*r, rand(900,1700), rand(360,640), true);
    s.material.opacity=rand(0.35,0.7);
    skyGroup.add(s);
    G_clouds.push({ sprite:s, ang, r, speed:rand(0.0004,0.0016), y:s.position.y, bob:rand(0,Math.PI*2) });
  }
  // 飞行灵兽（3D）：盘旋 + 振翅 + 鲜活轨迹
  for(let i=0;i<16;i++){
    const obj=makeBeast();
    const sc=rand(6,12); obj.scale.set(sc,sc,sc);
    skyGroup.add(obj);
    G_beasts.push({
      obj, ang:rand(0,Math.PI*2), r:rand(3000,G.mapR*0.85), y:rand(1800,3200),
      speed:rand(0.06,0.16)*(Math.random()<0.5?1:-1),
      flap:rand(2,3.4), phase:rand(0,Math.PI*2), t:rand(0,1000),
      dive:rand(0,Math.PI*2)
    });
  }
}

function buildSpace(){
  // 星空
  const N=1400, pos=new Float32Array(N*3);
  for(let i=0;i<N;i++){ const r=rand(3000,12000); const a=rand(0,Math.PI*2), b=rand(-1,1);
    const th=Math.acos(b); pos[i*3]=r*Math.sin(th)*Math.cos(a); pos[i*3+1]=r*Math.cos(th); pos[i*3+2]=r*Math.sin(th)*Math.sin(a); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  spaceGroup.add(new THREE.Points(g, new THREE.PointsMaterial({ color:0xbfe0ff, size:14, sizeAttenuation:true })));
  // 水墨星球（始终灰阶）
  const planet=new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 32),
    new THREE.MeshBasicMaterial({ color:0x6f6f6f }));
  spaceGroup.add(planet); G.planet=planet;
}

// ===================== 天空与7挡拉线 =====================
function updateSky(dt){
  // 云缓慢漂移 + 上下浮动
  for(const c of G_clouds){
    c.ang += c.speed*dt;
    c.sprite.position.set(Math.cos(c.ang)*c.r, c.y+Math.sin(Date.now()*0.0005+c.bob)*35, Math.sin(c.ang)*c.r);
    c.sprite.material.rotation = c.ang*0.3;
  }
  // 灵兽：八字盘旋 + 正弦升降 + 俯冲 + 振翅 + 转弯压翼
  for(const b of G_beasts){
    b.t += dt;
    b.ang += b.speed*dt;
    // 八字轨迹（两频率叠加）+ 缓慢俯冲起伏
    const orbitR = b.r + Math.sin(b.t*0.21+b.dive)*900;
    const x = Math.cos(b.ang)*orbitR;
    const z = Math.sin(b.ang)*orbitR + Math.sin(b.ang*2)*700;
    const y = b.y + Math.sin(b.t*0.5 + b.dive)*260 + Math.sin(b.t*0.13)*120;
    b.obj.position.set(x, y, z);
    // 朝向行进切线方向
    const tx = -Math.sin(b.ang)*(orbitR) ; // 近似切线
    const tz = Math.cos(b.ang)*(orbitR) + 2*Math.cos(b.ang*2)*700;
    b.obj.rotation.y = Math.atan2(tx, tz) + (b.speed>0?0:Math.PI);
    // 转弯压翼（倾斜）+ 俯仰
    b.obj.rotation.z = Math.sin(b.ang)*0.5*(b.speed>0?1:-1);
    b.obj.rotation.x = Math.sin(b.t*0.7+b.dive)*0.18;
    // 振翅
    const f=Math.sin(b.t*b.flap + b.phase);
    if(b.obj.userData.wings){
      b.obj.userData.wings[0].rotation.x = f*0.6;
      b.obj.userData.wings[1].rotation.x = -f*0.6;
    }
    if(Math.random()<0.003){ b.speed*=-1; b.dive=rand(0,Math.PI*2); }
  }
}

function spawnWarpLines(dt){
  if(!warpLinesGroup){
    warpLinesGroup=new THREE.Group(); scene.add(warpLinesGroup);
  }
  // 7挡：沿飞行方向放射状拉线（梵高/光速感），线向相机飞来
  const fwd=flyForward();
  const right=new THREE.Vector3().crossVectors(fwd, _up).normalize();
  const up=new THREE.Vector3().crossVectors(right, fwd).normalize();
  const targetCount=80;
  while(G_warpLines.length < targetCount){
    const t=Math.random();
    const spread=rand(30,900);
    const sideOff=(Math.random()-0.5)*spread;
    const upOff=(Math.random()-0.5)*spread*0.6;
    const start=camera.position.clone().add(fwd.clone().multiplyScalar(rand(40,120))).add(right.clone().multiplyScalar(sideOff)).add(up.clone().multiplyScalar(upOff));
    const len=rand(300,1200);
    const geo=new THREE.CylinderGeometry(rand(0.3,1.2), rand(0.05,0.4), len, 4, 1, true);
    // 40% 为墨色拉线（山脉/建筑剪影被拉成黑线），60% 为元素光带（光速感）
    const isDark=Math.random()<0.4;
    const col=isDark ? new THREE.Color(0x0c0b0a) : new THREE.Color(G.element && ELEMENTS[G.element] ? ELEMENTS[G.element] : 0xf2ece0);
    if(!isDark) col.lerp(new THREE.Color(0x1a1815), 0.65);
    const mat=new THREE.MeshBasicMaterial({
      color:col, transparent:true, opacity:isDark?rand(0.45,0.75):rand(0.25,0.55), fog:false,
      blending:isDark?THREE.NormalBlending:THREE.AdditiveBlending, side:THREE.DoubleSide, depthWrite:false
    });
    const mesh=new THREE.Mesh(geo, mat);
    mesh.position.copy(start);
    mesh.lookAt(start.clone().add(fwd));
    mesh.rotateX(Math.PI/2);
    warpLinesGroup.add(mesh);
    G_warpLines.push({ mesh, life:rand(0.25,0.7), speed:rand(1800,3600) });
  }
}
function updateWarpLines(dt){
  if(!warpLinesGroup) return;
  const fwd=flyForward();
  for(const p of G_warpLines){
    p.life-=dt;
    // 线向相机飞行（相机同时向前飞，产生世界被拉成线的光速感）
    p.mesh.position.addScaledVector(fwd, -p.speed*dt);
    p.mesh.material.opacity=clamp(p.life/0.5,0,1)*0.5;
  }
  G_warpLines=G_warpLines.filter(p=>{
    if(p.life<=0){ warpLinesGroup.remove(p.mesh); return false; }
    return true;
  });
}
function maybeStopWarpLines(){
  if(!warpLinesGroup) return;
  for(const p of G_warpLines) warpLinesGroup.remove(p.mesh);
  G_warpLines=[];
}

// ===================== 飞剑（第一人称） =====================
const swordGroup=new THREE.Group();
let swordSheath, swordTipCore, swordHiltGlow;
let swordLen=4.4;
function buildFirstPersonSword(){
  // 清空旧剑身（保留 group 本身，避免重新挂相机）
  while(swordGroup.children.length>0) swordGroup.remove(swordGroup.children[0]);
  const ink=new THREE.MeshBasicMaterial({ color:0x0c0b0a });
  const col=new THREE.Color(ELEMENTS[G.element]||0xff3b30);
  const isThunder=(G.element==='雷');
  const len=isThunder?4.6:4.4; swordLen=len;

  let blade, guard, tipL, tipR, hilt, pommel;
  if(isThunder){
    // 雷属性：佐助草薙剑风格——弯刃、单锋、黑色缠柄、圆镡
    const s=new THREE.Shape();
    const hw=0.10;
    s.moveTo(-hw,0);                  // 刀背根
    s.lineTo(hw*0.92,0);              // 刀刃根（直线切削边）
    s.quadraticCurveTo(hw*0.75, len*0.55, hw*0.22, len*0.82); // 刀刃弧
    s.lineTo(-hw*0.35, len*0.96);     // 刀尖
    s.quadraticCurveTo(-hw*0.85, len*0.55, -hw, 0);           // 刀背弧
    s.closePath();
    blade=new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth:0.026, bevelEnabled:true, bevelThickness:0.006, bevelSize:0.005, bevelSegments:2 }), ink);
    blade.rotation.x=-Math.PI/2;
    // 圆形镡
    guard=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.32,0.04,12), new THREE.MeshBasicMaterial({color:0x111111}));
    guard.rotation.x=Math.PI/2; guard.position.z=0.02;
    // 黑色缠柄纹理（用深色圆柱+环纹暗示）
    hilt=new THREE.Group();
    const hiltCore=new THREE.Mesh(new THREE.CylinderGeometry(0.058,0.062,0.95,10), new THREE.MeshBasicMaterial({color:0x080808}));
    hiltCore.rotation.x=Math.PI/2; hiltCore.position.z=0.52; hilt.add(hiltCore);
    for(let i=0;i<6;i++){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(0.064,0.008,4,10), new THREE.MeshBasicMaterial({color:0x222222}));
      ring.position.z=0.16+i*0.14; ring.rotation.y=Math.PI/2; hilt.add(ring);
    }
    // 刀镡尾（小圆柱）
    pommel=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,0.08,10), new THREE.MeshBasicMaterial({color:0x111111}));
    pommel.rotation.x=Math.PI/2; pommel.position.z=1.02;
  } else {
    // 其他属性：修长直剑（国漫飞剑轮廓）
    const s=new THREE.Shape();
    const hw=0.085;
    s.moveTo(-hw,0); s.lineTo(hw,0);
    s.lineTo(hw*0.42, len*0.76);
    s.quadraticCurveTo(hw*0.10, len*0.94, 0, len);
    s.quadraticCurveTo(-hw*0.10, len*0.94, -hw*0.42, len*0.76);
    s.closePath();
    blade=new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth:0.032, bevelEnabled:true, bevelThickness:0.008, bevelSize:0.006, bevelSegments:2 }), ink);
    blade.rotation.x=-Math.PI/2;
    guard=new THREE.Mesh(new THREE.BoxGeometry(0.48,0.035,0.10), ink); guard.position.z=0.02;
    tipL=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.18,6), ink); tipL.rotation.z=Math.PI/2; tipL.position.set(-0.30,0,0.02);
    tipR=tipL.clone(); tipR.position.x=0.30; tipR.rotation.z=-Math.PI/2;
    hilt=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,0.85,8), ink); hilt.rotation.x=Math.PI/2; hilt.position.z=0.48;
    pommel=new THREE.Mesh(new THREE.SphereGeometry(0.09,8,8), ink); pommel.position.z=0.92;
  }

  // 能量剑鞘/光晕（国漫式光膜，避免与 sprite 粒子中心过曝叠加）
  const sheathGeo=new THREE.CylinderGeometry(0.12,0.20,len*0.86,8,1,true);
  swordSheath=new THREE.Mesh(sheathGeo,
    new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.20, fog:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, depthWrite:false }));
  swordSheath.rotation.x=-Math.PI/2; swordSheath.position.z=-len*0.44;

  // 剑尖能量核
  swordTipCore=new THREE.Mesh(new THREE.SphereGeometry(isThunder?0.16:0.14,12,12),
    new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.55, fog:false, blending:THREE.AdditiveBlending, depthWrite:false }));
  swordTipCore.position.z=-len;

  // 剑柄辉光
  swordHiltGlow=new THREE.Mesh(new THREE.SphereGeometry(0.06,8,8),
    new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.45, fog:false, blending:THREE.AdditiveBlending, depthWrite:false }));
  swordHiltGlow.position.z=0.92;

  swordGroup.add(blade, swordSheath, swordTipCore, guard);
  if(tipL) swordGroup.add(tipL, tipR);
  swordGroup.add(hilt, pommel, swordHiltGlow);
  if(swordGroup.parent!==camera){
    swordGroup.position.set(0, -1.35, -0.45);
    swordGroup.rotation.set(-0.22, 0, 0);
    swordGroup.visible=false;
    camera.add(swordGroup);
  }
}
buildFirstPersonSword();
scene.add(camera);

// 御剑飞行可见角色（第三人称）：水墨道人立于飞剑之上
const avatar=new THREE.Group();
let avatarSwordBlade, avatarSwordGlow, avatarSword;
(function(){
  const ink=new THREE.MeshStandardMaterial({ color:0xb9a890, roughness:0.85, metalness:0.05 });
  // 道人：长袍小头，立于剑上（墨色剪影风格）
  const body=new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.58,1.9,8), ink); body.position.y=1.05;
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.42,10,10), ink); head.position.y=2.15;
  const hat=new THREE.Mesh(new THREE.ConeGeometry(0.52,0.5,8), ink); hat.position.y=2.6;
  // 飞剑：长而薄，横置脚底，剑尖朝前(+z)，角色站在剑身中后部
  const swordLocal=new THREE.Group(); avatarSword=swordLocal;
  avatarSwordBlade=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.12,9.2), ink); avatarSwordBlade.position.set(0,0.06,0.9);
  avatarSwordGlow=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.14,8.8), new THREE.MeshBasicMaterial({color:ELEMENTS[G.element]||0xff3b30, transparent:true, opacity:0.9}));
  avatarSwordGlow.position.set(0,0.08,0.9);
  const guard=new THREE.Mesh(new THREE.BoxGeometry(0.9,0.08,0.2), ink); guard.position.set(0,0.06,-3.8);
  const hilt=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.18,1.5), ink); hilt.position.set(0,0.06,-4.6);
  swordLocal.add(avatarSwordBlade, avatarSwordGlow, guard, hilt);
  avatar.add(body, head, hat, swordLocal);
  avatar.visible=false; scene.add(avatar);
})();

// ===================== 宗门内部（仙宫内景 + 黑神话式第三人称） =====================
let sectGroup=null, sectVideo=null, sectVideoTex=null, sectBackdrop=null, sectDust=[];
const SECT_R=600;     // 藻井天穹半径
const SECT_WALK=198;  // 宗门内可行走半径（限制在殿庭地面内）
const SECT_PLAT={ x:0, z:-55, hx:105, hz:90, top:20 }; // 主台基（可登，立于其上 y=top）
let sectColliders=[]; // 局部坐标碰撞体（相对 sectGroup.position）
// 圆柱碰撞体（柱/坛）：t='c', 半径 r
function colCyl(x,z,r){ sectColliders.push({t:'c',x,z,r}); }
// 盒型碰撞体（墙/廊）：t='b', 半尺寸 hx/hz
function colBox(x,z,hx,hz){ sectColliders.push({t:'b',x,z,hx,hz}); }

// ============ 权威静态碰撞源（局部坐标，相对 sectGroup.position） ============
// 与 buildSectInterior 的几何严格一致；静态定义在文件加载时即就绪，
// 不依赖内景构建是否成功，确保宗门碰撞 100% 生效（彻底杜绝穿模）。
const SECT_COLLIDERS=(function(){
  const A=[];
  // 围墙（盒）：北墙 / 东西墙 / 南侧双段(中门缺口)
  A.push({t:'b',x:0,z:-210,hx:220,hz:4});
  A.push({t:'b',x:-215,z:0,hx:4,hz:220});
  A.push({t:'b',x:215,z:0,hx:4,hz:220});
  A.push({t:'b',x:-118,z:210,hx:97,hz:4});
  A.push({t:'b',x:118,z:210,hx:97,hz:4});
  // 山门柱（圆柱）
  A.push({t:'c',x:-26,z:205,r:4.8},{t:'c',x:26,z:205,r:4.8});
  // 仪仗巨柱 12
  for(let i=0;i<6;i++){ const z=150-i*32; for(const sx of [-30,30]) A.push({t:'c',x:sx,z,r:5}); }
  // 台基栏杆 2（盒）
  A.push({t:'b',x:-104,z:-55,hx:2,hz:85},{t:'b',x:104,z:-55,hx:2,hz:85});
  // 主殿巨柱 4 + 神坛（圆柱）
  A.push({t:'c',x:-62,z:-110,r:8},{t:'c',x:62,z:-110,r:8},{t:'c',x:-62,z:10,r:8},{t:'c',x:62,z:10,r:8});
  A.push({t:'c',x:0,z:-120,r:18});
  // 两侧庑廊墙 2（盒）+ 庑廊柱 16（圆柱）
  A.push({t:'b',x:-150,z:-55,hx:35,hz:75},{t:'b',x:150,z:-55,hx:35,hz:75});
  for(const sx of [-150,150]) for(const sz of [-95,5]) for(const dx of [-30,30]) A.push({t:'c',x:sx+dx,z:sz,r:4});
  return A;
})();

function buildSectInterior(poi){
  if(!sectGroup){
    sectGroup=new THREE.Group();
    sectColliders=[]; // 预建/重建时清空，避免重复登记
    // ============ 程序化 PBR 材质（自带回法线/粗糙度，石柱可见颗粒裂纹肌理） ============
    const stone   = pbr(0x9a9183, { rough:0.95, strength:2.6, ns:1.2 });
    const stoneDk = pbr(0x6f675b, { rough:0.95, strength:2.6, ns:1.2 });
    const wood    = pbr(0x4a2e22, { rough:0.8,  strength:2.0 });
    const redLac  = pbr(0x7e1f1f, { rough:0.5,  strength:1.4, metalness:0.05 });
    const gold    = pbr(0xc9a227, { rough:0.35, strength:1.2, metalness:0.85 });
    const roofMat = pbr(0x2b2b36, { rough:0.7,  strength:2.0 });
    const lantern = new THREE.MeshStandardMaterial({ color:0xffcc66, emissive:0xffae3a, emissiveIntensity:1.6, roughness:0.5 });
    const floorMat= pbr(0x90908a, { rough:0.9, strength:2.4, ns:1.0, repeat:10 });

    // ============ 地面 ============
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(440,440), floorMat);
    floor.rotation.x=-Math.PI/2; sectGroup.add(floor);

    // ============ 光照 ============
    sectGroup.add(new THREE.AmbientLight(0x5a5048, 0.75));
    sectGroup.add(new THREE.HemisphereLight(0x9a8d76, 0x201820, 0.55));
    const addLantern=(x,y,z)=>{
      const l=new THREE.Mesh(new THREE.SphereGeometry(2.4,12,12), lantern); l.position.set(x,y,z); sectGroup.add(l);
      const pl=new THREE.PointLight(0xffb060, 2.2, 260, 2); pl.position.set(x,y,z); sectGroup.add(pl);
    };

    // ============ 围墙（南面留中门） ============
    const wall=(x,z,w,h,d)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), stone); m.position.set(x,h/2,z); sectGroup.add(m); };
    wall(0,-210,440,46,8);   colBox(0,-210,220,4);   // 北墙
    wall(-215,0,8,46,440);   colBox(-215,0,4,220);   // 西墙
    wall(215,0,8,46,440);    colBox(215,0,4,220);    // 东墙
    wall(-118,210,194,46,8); colBox(-118,210,97,4);  // 南墙(左，中门缺口)
    wall(118,210,194,46,8);  colBox(118,210,97,4);   // 南墙(右)

    // ============ 山门（南入口） ============
    for(const sx of [-26,26]){ const p=new THREE.Mesh(new THREE.CylinderGeometry(4,4.6,64,32), redLac); p.position.set(sx,32,205); sectGroup.add(p); colCyl(sx,205,4.8); }
    const gateRoof=new THREE.Mesh(new THREE.BoxGeometry(80,10,26), roofMat); gateRoof.position.set(0,70,205); sectGroup.add(gateRoof);
    const gateRidge=new THREE.Mesh(new THREE.BoxGeometry(84,4,8), gold); gateRidge.position.set(0,76,205); sectGroup.add(gateRidge);

    // ============ 仪仗巨柱（两列，从山门到主殿） ============
    for(let i=0;i<6;i++){ const z=150-i*32;
      for(const sx of [-30,30]){
        const c=new THREE.Mesh(new THREE.CylinderGeometry(4.2,5,66,36), redLac); c.position.set(sx,20,z); sectGroup.add(c); colCyl(sx,z,5);
        const cap=new THREE.Mesh(new THREE.BoxGeometry(12,6,12), gold); cap.position.set(sx,54,z); sectGroup.add(cap);
      }
    }

    // ============ 主台基 + 台阶 + 栏杆（台基可登，不挡；栏杆/殿柱为实体） ============
    const plat=new THREE.Mesh(new THREE.BoxGeometry(210,20,180), stoneDk); plat.position.set(0,10,-55); sectGroup.add(plat);
    for(let s=0;s<6;s++){ const step=new THREE.Mesh(new THREE.BoxGeometry(60,3,8), stone); step.position.set(0,(s+1)*3, 55-s*6); sectGroup.add(step); }
    for(const sx of [-104,104]){ const r=new THREE.Mesh(new THREE.BoxGeometry(4,10,170), wood); r.position.set(sx,25,-55); sectGroup.add(r); colBox(sx,-55,2,85); }

    // ============ 主殿（巨柱 + 梁枋 + 庑殿顶 + 神坛） ============
    for(const sx of [-62,62]) for(const sz of [-110,10]){
      const c=new THREE.Mesh(new THREE.CylinderGeometry(7,8,96,40), redLac); c.position.set(sx,68,sz); sectGroup.add(c); colCyl(sx,sz,8);
      const cap=new THREE.Mesh(new THREE.BoxGeometry(18,7,18), gold); cap.position.set(sx,118,sz); sectGroup.add(cap);
    }
    const beam=new THREE.Mesh(new THREE.BoxGeometry(190,26,180), wood); beam.position.set(0,130,-55); sectGroup.add(beam);
    const roofBase=new THREE.Mesh(new THREE.BoxGeometry(220,10,200), roofMat); roofBase.position.set(0,150,-55); sectGroup.add(roofBase);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(165,70,4), roofMat); roof.rotation.y=Math.PI/4; roof.position.set(0,205,-55); sectGroup.add(roof);
    const roofRidge=new THREE.Mesh(new THREE.BoxGeometry(8,8,235), gold); roofRidge.position.set(0,172,-55); sectGroup.add(roofRidge);
    // 神坛（发光）
    const altar=new THREE.Mesh(new THREE.CylinderGeometry(16,20,14,20), stoneDk); altar.position.set(0,27,-120); sectGroup.add(altar); colCyl(0,-120,18);
    const altarTop=new THREE.Mesh(new THREE.CylinderGeometry(15,15,4,20),
      new THREE.MeshStandardMaterial({ color:0xffd27a, emissive:0xffb347, emissiveIntensity:1.2, roughness:0.4 }));
    altarTop.position.set(0,35,-120); sectGroup.add(altarTop);

    // ============ 两侧庑廊 ============
    for(const sx of [-150,150]){
      const w=new THREE.Mesh(new THREE.BoxGeometry(70,22,150), stoneDk); w.position.set(sx,11,-55); sectGroup.add(w); colBox(sx,-55,35,75);
      const wr=new THREE.Mesh(new THREE.BoxGeometry(90,8,170), roofMat); wr.position.set(sx,30,-55); sectGroup.add(wr);
      for(const sz of [-95,5]){ for(const dx of [-30,30]){
        const c=new THREE.Mesh(new THREE.CylinderGeometry(3.5,4,40,24), redLac); c.position.set(sx+dx,20,sz); sectGroup.add(c); colCyl(sx+dx,sz,4); } }
    }

    // ============ 悬灯 + 点光源 ============
    addLantern(0,120,-55); addLantern(-60,120,-55); addLantern(60,120,-55);
    addLantern(0,58,205); addLantern(-100,30,-55); addLantern(100,30,-55);
    addLantern(-30,60,90); addLantern(30,60,90);

    // ============ 藻井星穹（仙宫天海，非视频球幕） ============
    const dome=new THREE.Mesh(new THREE.SphereGeometry(SECT_R,32,24),
      new THREE.MeshBasicMaterial({ map:celestialTexture(), side:THREE.BackSide, fog:false }));
    dome.position.y=130; sectGroup.add(dome);

    // ============ 灵气粒子 ============
    const gt=glowTexture();
    for(let i=0;i<120;i++){
      const s=new THREE.Sprite(new THREE.SpriteMaterial({ map:gt, color:Math.random()<0.5?0xffd9a0:0xaaccff,
        transparent:true, opacity:rand(0.2,0.45), blending:THREE.AdditiveBlending, depthWrite:false, fog:false }));
      s.scale.setScalar(rand(1,3));
      const rr=Math.sqrt(Math.random())*200, aa=rand(0,Math.PI*2);
      s.position.set(Math.cos(aa)*rr, rand(10,160), Math.sin(aa)*rr);
      s.userData={ vy:rand(1,6), vx:rand(-2,2), vz:rand(-2,2), phase:rand(0,Math.PI*2) };
      sectGroup.add(s); sectDust.push(s);
    }
    scene.add(sectGroup);
  }
  sectGroup.position.set(poi.x,0,poi.z);
}

function nearestSect(){
  let best=null, bd=1e9;
  for(const p of G.pois){ if(p.type!=='sect') continue;
    const d=Math.hypot(p.x-camera.position.x, p.z-camera.position.z); if(d<bd){ bd=d; best=p; } }
  return { poi:best, d:bd };
}

function enterSect(poi){
  try {
    // 先构建/定位场景，成功后再切状态；避免构建失败导致 inSect=true 却还在大世界
    buildSectInterior(poi);
    if(!sectGroup){ toast('宗门场景构建失败，无法进入'); return; }
    G.sectReturn={ x:camera.position.x, z:camera.position.z, yaw:G.yaw, pitch:G.pitch };
    G.sectPOI=poi; G.inSect=true; G.gait=0;
    sectGroup.visible=true;
    worldGroup.visible=false; skyGroup.visible=false;
    if(typeof spaceGroup!=='undefined' && spaceGroup) spaceGroup.visible=false;
    // 玩家从南侧山门进入，面朝大殿（本地 -z 方向）
    avatar.position.set(poi.x, 0, poi.z + 185);
    G.sectCamYaw=0; G.sectCamPitch=0.02; avatar.rotation.y=Math.PI;
    scene.background=new THREE.Color(0x140f17);
    scene.fog=new THREE.Fog(0x140f17, 90, 1100); // 殿庭内轻雾，营造纵深
    camera.fov=62; camera.updateProjectionMatrix();
    avatar.visible=true; swordGroup.visible=false; if(avatarSword) avatarSword.visible=false;
    // 立刻把相机放到角色身后，避免残留飞行高空视角一帧
    const fwd=new THREE.Vector3(-Math.sin(G.sectCamYaw),0,-Math.cos(G.sectCamYaw));
    camera.position.set(avatar.position.x - fwd.x*10.5, avatar.position.y+5.4, avatar.position.z - fwd.z*10.5);
    camera.lookAt(avatar.position.x, avatar.position.y+2.2, avatar.position.z);
    // 角色脚下柔光
    if(!avatar.getObjectByName('footGlow')){
      const fg=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(), color:0x88ccff, transparent:true, opacity:0.30, blending:THREE.AdditiveBlending, depthWrite:false, fog:false}));
      fg.name='footGlow'; fg.scale.set(4.5,4.5,4.5); fg.position.y=0.12; avatar.add(fg);
    }
    if(!G.locked) canvasEl.requestPointerLock();
    toast('入【'+poi.name+'】· 黑神话式第三人称 · 行走/慢跑（宗门内禁飞，御剑需元婴）');
  } catch(e){
    console.error('enterSect 失败:', e);
    G.inSect=false; worldGroup.visible=true; skyGroup.visible=true;
    toast('进入宗门失败: '+e.message);
  }
}

function exitSect(){
  if(window.__sectDbg) window.__sectDbg.style.display='none';
  G.inSect=false;
  sectGroup.visible=false;
  worldGroup.visible=true; skyGroup.visible=true;
  if(typeof spaceGroup!=='undefined' && spaceGroup) spaceGroup.visible=(G.screen==='universe');
  scene.background=new THREE.Color(PAPER);
  scene.fog=new THREE.Fog(PAPER, 2200, 11000);
  camera.fov=78; camera.updateProjectionMatrix();
  camera.position.set(G.sectReturn.x, G.eyeY, G.sectReturn.z);
  G.yaw=G.sectReturn.yaw; G.pitch=G.sectReturn.pitch;
  camera.rotation.set(G.pitch, G.yaw, 0, 'YXZ');
  avatar.visible=false; if(avatarSword) avatarSword.visible=true;
  toast('出宗门 · 恢复第一人称');
}

// 黑神话式第三人称：相机后上方跟随，鼠标控视角；WASD 相机相对移动，Shift 慢跑
function moveSect(dt){
  avatar.visible=true; if(avatarSword) avatarSword.visible=false; swordGroup.visible=false;
  const yaw=G.sectCamYaw;
  const fwd=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  const right=new THREE.Vector3().crossVectors(fwd,_up).normalize();
  const v=new THREE.Vector3();
  if(G.keys['w']) v.add(fwd);
  if(G.keys['s']) v.sub(fwd);
  if(G.keys['d']) v.add(right);
  if(G.keys['a']) v.sub(right);
  const jog=!!G.keys['shift'];
  const speed=jog?13:6;
  if(v.lengthSq()>1e-6){
    v.normalize();
    avatar.position.x+=v.x*speed*dt;
    avatar.position.z+=v.z*speed*dt;
    const tYaw=Math.atan2(v.x, v.z);
    let dy=tYaw-avatar.rotation.y; while(dy>Math.PI)dy-=2*Math.PI; while(dy<-Math.PI)dy+=2*Math.PI;
    avatar.rotation.y+=dy*0.18;
    G.gait+=dt*(jog?16:10);
  } else { G.gait*=0.8; }

  // ---- 碰撞解算：世界坐标 → 局部坐标，与碰撞体求交后推回外缘，杜绝穿模 ----
  const ox=G.sectPOI.x, oz=G.sectPOI.z, R=3.2; // R = 角色半径
  let lx=avatar.position.x-ox, lz=avatar.position.z-oz;
  const preLx=lx, preLz=lz;
  try {
    for(let pass=0; pass<2; pass++){
      for(const c of SECT_COLLIDERS){
        if(c.t==='c'){
          const dx=lx-c.x, dz=lz-c.z, dist=Math.hypot(dx,dz), min=c.r+R;
          if(dist<min){ if(dist<1e-4){ lx=c.x+min; } else { const k=min/dist; lx=c.x+dx*k; lz=c.z+dz*k; } }
        } else {
          const ex=c.hx+R, ez=c.hz+R;
          if(lx>c.x-ex && lx<c.x+ex && lz>c.z-ez && lz<c.z+ez){
            // 在膨胀盒内：沿最小穿透轴推出
            const penX=ex-Math.abs(lx-c.x), penZ=ez-Math.abs(lz-c.z);
            if(penX<penZ) lx=c.x+(lx<c.x?-(ex):ex); else lz=c.z+(lz<c.z?-(ez):ez);
          } else {
            // 在膨胀盒外：处理圆角（最近点距离约束）
            const cx=Math.max(c.x-ex,Math.min(lx,c.x+ex)), cz=Math.max(c.z-ez,Math.min(lz,c.z+ez));
            const ddx=lx-cx, ddz=lz-cz, dd=Math.hypot(ddx,ddz);
            if(dd<R && dd>1e-4){ const k=R/dd; lx=cx+ddx*k; lz=cz+ddz*k; }
          }
        }
      }
    }
  } catch(e){ console.error('碰撞解算异常:', e); }
  avatar.position.x=lx+ox; avatar.position.z=lz+oz;
  const pushTotal=Math.hypot(lx-preLx, lz-preLz); // 本帧被推回位移，>0 即碰撞生效

  // 限制在宗门殿庭内（行走半径）
  const dx=avatar.position.x-ox, dz=avatar.position.z-oz;
  const d=Math.hypot(dx,dz), maxR=SECT_WALK;
  if(d>maxR){ const k=maxR/d; avatar.position.x=ox+dx*k; avatar.position.z=oz+dz*k; }

  // 多级地面：踏上主台基则抬高至台面
  let groundY=0;
  if(Math.abs(lx-SECT_PLAT.x)<SECT_PLAT.hx && Math.abs(lz-SECT_PLAT.z)<SECT_PLAT.hz) groundY=SECT_PLAT.top;
  avatar.position.y=groundY + Math.abs(Math.sin(G.gait))*0.14; // 行走起伏

  // 相机跟随（第三人称后上方）
  const dist=10.5, height=5.4;
  const cp=avatar.position.clone().addScaledVector(fwd,-dist); cp.y=avatar.position.y+height;
  camera.position.copy(cp);
  camera.lookAt(avatar.position.x, avatar.position.y+2.2, avatar.position.z);
  camera.rotateX(G.sectCamPitch);

  // 宗门碰撞诊断 HUD（定位穿模用：colliders>0 且撞墙时 推回>0 即碰撞生效）
  if(!window.__sectDbg){
    window.__sectDbg=document.createElement('div');
    Object.assign(window.__sectDbg.style,{position:'fixed',left:'8px',top:'8px',color:'#7CFC00',
      font:'12px/1.4 monospace',background:'rgba(0,0,0,.65)',padding:'6px 8px',zIndex:9999,whiteSpace:'pre',pointerEvents:'none'});
    document.body.appendChild(window.__sectDbg);
  }
  window.__sectDbg.style.display='block';
  window.__sectDbg.textContent=
    '[宗门碰撞诊断]\n'+
    'colliders='+SECT_COLLIDERS.length+'\n'+
    'sectPOI='+(G.sectPOI?Math.round(G.sectPOI.x)+','+Math.round(G.sectPOI.z):'NULL')+'\n'+
    'local='+lx.toFixed(1)+','+lz.toFixed(1)+'\n'+
    '本帧推回='+pushTotal.toFixed(2);
}

function updateSect(dt){
  moveSect(dt);
  // 灵气粒子缓动
  const t=performance.now()*0.001;
  for(const s of sectDust){
    s.position.y+=s.userData.vy*dt*0.15;
    s.position.x+=Math.sin(t+s.userData.phase)*dt*0.3 + s.userData.vx*dt*0.05;
    s.position.z+=Math.cos(t+s.userData.phase)*dt*0.3 + s.userData.vz*dt*0.05;
    if(s.position.y>460) s.position.y=10;
    s.material.opacity=0.15+Math.sin(t*2+s.userData.phase)*0.08;
  }
}

// ===================== 粒子纹理（火焰/光晕用 sprite） =====================
let fireTextureCache, glowTextureCache;
function fireTexture(){
  const c=document.createElement('canvas'); c.width=128; c.height=160;
  const x=c.getContext('2d');
  // 火焰形径向渐变：底部宽，顶部尖
  const grad=x.createRadialGradient(64,120,6, 64,70,58);
  grad.addColorStop(0,'rgba(255,255,240,1)');
  grad.addColorStop(0.15,'rgba(255,220,80,0.95)');
  grad.addColorStop(0.4,'rgba(255,110,30,0.8)');
  grad.addColorStop(0.7,'rgba(200,40,20,0.35)');
  grad.addColorStop(1,'rgba(80,10,0,0)');
  x.fillStyle=grad;
  x.beginPath(); x.moveTo(64,150);
  // 锯齿状火焰轮廓
  const tops=[
    [64,150],[30,135],[42,110],[20,95],[48,75],[35,55],[60,40],[64,20],[68,40],[93,55],[80,75],[108,95],[86,110],[98,135],[64,150]
  ];
  for(const p of tops) x.lineTo(p[0]+rand(-3,3), p[1]+rand(-4,4));
  x.closePath(); x.fill();
  // 柔化
  x.globalCompositeOperation='source-over';
  x.filter='blur(3px)'; x.drawImage(c,0,0); x.filter='none';
  return new THREE.CanvasTexture(c);
}
function glowTexture(){
  const c=document.createElement('canvas'); c.width=128; c.height=128;
  const x=c.getContext('2d');
  const grad=x.createRadialGradient(64,64,4, 64,64,60);
  grad.addColorStop(0,'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35,'rgba(255,255,255,0.45)');
  grad.addColorStop(0.75,'rgba(255,255,255,0.1)');
  grad.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=grad; x.fillRect(0,0,128,128);
  return new THREE.CanvasTexture(c);
}

// 石砖地面纹理（程序化水墨石面 + 砖缝）
function stoneTileTexture(){
  const c=document.createElement('canvas'); c.width=256; c.height=256;
  const x=c.getContext('2d');
  x.fillStyle='#8d8478'; x.fillRect(0,0,256,256);
  for(let i=0;i<1400;i++){ const g=120+Math.floor(Math.random()*50);
    x.fillStyle='rgba('+g+','+(g-6)+','+(g-18)+','+(0.12+Math.random()*0.18)+')';
    x.fillRect(Math.random()*256, Math.random()*256, 2+Math.random()*4, 2+Math.random()*4); }
  x.strokeStyle='rgba(40,34,28,0.55)'; x.lineWidth=3;
  for(let i=0;i<=256;i+=64){ x.beginPath(); x.moveTo(i,0); x.lineTo(i,256); x.stroke();
    x.beginPath(); x.moveTo(0,i); x.lineTo(256,i); x.stroke(); }
  return new THREE.CanvasTexture(c);
}

// 仙宫星穹纹理（深空渐变 + 云气 + 星点），用作藻井天穹
function celestialTexture(){
  const c=document.createElement('canvas'); c.width=1024; c.height=512;
  const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,512);
  g.addColorStop(0,'#0a1430'); g.addColorStop(0.45,'#26345c'); g.addColorStop(0.75,'#6a5a78'); g.addColorStop(1,'#caa07a');
  x.fillStyle=g; x.fillRect(0,0,1024,512);
  // 云气
  for(let i=0;i<60;i++){ const cx=Math.random()*1024, cy=Math.random()*420, r=30+Math.random()*120;
    const rg=x.createRadialGradient(cx,cy,0,cx,cy,r);
    rg.addColorStop(0,'rgba(255,240,220,'+(0.04+Math.random()*0.08)+')'); rg.addColorStop(1,'rgba(255,240,220,0)');
    x.fillStyle=rg; x.beginPath(); x.arc(cx,cy,r,0,7); x.fill(); }
  // 星点
  for(let i=0;i<260;i++){ x.fillStyle='rgba(255,255,255,'+(0.3+Math.random()*0.6)+')';
    x.fillRect(Math.random()*1024, Math.random()*300, 1+Math.random()*2, 1+Math.random()*2); }
  return new THREE.CanvasTexture(c);
}

// ============ 程序化 PBR 石材：高度图 → 法线/粗糙度，肉眼可见颗粒裂纹肌理 ============
function genHeight(size){
  const c=document.createElement('canvas'); c.width=c.height=size; const x=c.getContext('2d');
  // 基础起伏（多层噪声叠加）
  const img=x.createImageData(size,size); const d=img.data;
  for(let y=0;y<size;y++) for(let xx=0;xx<size;xx++){
    let v=128 + Math.sin(xx*0.045)*10 + Math.sin(y*0.06)*10 + Math.sin((xx+y)*0.02)*6 + (Math.random()-0.5)*46;
    v=Math.max(0,Math.min(255,v));
    const i=(y*size+xx)*4; d[i]=d[i+1]=d[i+2]=v; d[i+3]=255;
  }
  x.putImageData(img,0,0);
  // 裂纹（随机游走）
  for(let k=0;k<Math.floor(size*0.16);k++){
    let px=Math.random()*size, py=Math.random()*size, a=Math.random()*Math.PI*2;
    x.strokeStyle='rgba(25,22,20,'+(0.3+Math.random()*0.45)+')'; x.lineWidth=1+Math.random()*2.2;
    x.beginPath(); x.moveTo(px,py);
    const steps=Math.floor(rand(15,70));
    for(let s=0;s<steps;s++){ a+=(Math.random()-0.5)*0.9; px+=Math.cos(a)*2.2; py+=Math.sin(a)*2.2; x.lineTo(px,py); }
    x.stroke();
  }
  // 纤维/石筋（细竖纹，模拟岩理）
  for(let k=0;k<Math.floor(size*0.5);k++){
    const px=Math.random()*size, py=Math.random()*size, len=rand(8,70);
    x.strokeStyle='rgba(255,255,255,'+(0.04+Math.random()*0.07)+')'; x.lineWidth=1;
    x.beginPath(); x.moveTo(px,py); x.lineTo(px+rand(-6,6), py+len); x.stroke();
  }
  // 苔斑（暗绿点）
  for(let k=0;k<Math.floor(size*0.2);k++){
    const px=Math.random()*size, py=Math.random()*size, r=rand(2,6);
    x.fillStyle='rgba(60,80,40,'+(0.1+Math.random()*0.2)+')';
    x.beginPath(); x.arc(px,py,r,0,7); x.fill();
  }
  return c;
}
function heightToNormal(hc, strength){
  const w=hc.width, h=hc.height, s=hc.getContext('2d').getImageData(0,0,w,h).data;
  const out=document.createElement('canvas'); out.width=w; out.height=h; const o=out.getContext('2d');
  const id=o.createImageData(w,h), d=id.data;
  const lum=(xx,yy)=>{ xx=(xx+w)%w; yy=(yy+h)%h; const i=((yy*w+xx)*4); return s[i]/255; };
  for(let y=0;y<h;y++) for(let xx=0;xx<w;xx++){
    const dx=lum(xx+1,yy)-lum(xx-1,yy), dy=lum(xx,yy+1)-lum(xx,yy-1);
    let nx=-dx*strength, ny=-dy*strength, nz=1; const len=Math.hypot(nx,ny,nz);
    const i=(y*w+xx)*4; d[i]=(nx/len*0.5+0.5)*255; d[i+1]=(ny/len*0.5+0.5)*255; d[i+2]=(nz/len*0.5+0.5)*255; d[i+3]=255;
  }
  o.putImageData(id,0,0); return new THREE.CanvasTexture(out);
}
function genRough(size, base){
  const c=document.createElement('canvas'); c.width=c.height=size; const x=c.getContext('2d');
  const img=x.createImageData(size,size), d=img.data;
  for(let i=0;i<size*size;i++){ const v=Math.max(0,Math.min(255,(base*255)+(Math.random()-0.5)*70)); const j=i*4; d[j]=d[j+1]=d[j+2]=v; d[j+3]=255; }
  x.putImageData(img,0,0); return new THREE.CanvasTexture(c);
}
function pbr(baseColor, opts){
  opts=opts||{};
  try {
    const size=opts.size||512, strength=opts.strength||2.2;
    const hc=genHeight(size); const ctx=hc.getContext('2d'); if(!ctx) throw new Error('canvas context');
    const src=ctx.getImageData(0,0,size,size).data;
    const out=document.createElement('canvas'); out.width=out.height=size; const o=out.getContext('2d');
    const id=o.createImageData(size,size), d=id.data;
    const r=(baseColor>>16)&255, g=(baseColor>>8)&255, b=baseColor&255;
    for(let i=0;i<src.length;i+=4){ const f=0.62+src[i]/255*0.6; d[i]=Math.min(255,r*f); d[i+1]=Math.min(255,g*f); d[i+2]=Math.min(255,b*f); d[i+3]=255; }
    o.putImageData(id,0,0);
    const albedoTex=new THREE.CanvasTexture(out);
    const normalTex=heightToNormal(hc, strength);
    const roughTex=genRough(size, opts.rough||0.9);
    const mat=new THREE.MeshStandardMaterial({ map:albedoTex, normalMap:normalTex, roughnessMap:roughTex,
      roughness:1, metalness:opts.metalness||0 });
    mat.normalScale=new THREE.Vector2(opts.ns||1, opts.ns||1);
    if(opts.repeat){ albedoTex.wrapS=albedoTex.wrapT=THREE.RepeatWrapping; albedoTex.repeat.set(opts.repeat,opts.repeat);
      roughTex.wrapS=roughTex.wrapT=THREE.RepeatWrapping; roughTex.repeat.set(opts.repeat,opts.repeat); }
    return mat;
  } catch(e){
    console.error('PBR生成失败，回退到纯色:', e);
    return new THREE.MeshStandardMaterial({ color:baseColor, roughness:opts.rough||0.9, metalness:opts.metalness||0 });
  }
}

function spawnTrail(){
  if(!(G.realm>=SWORD_REALM || G.screen==='universe') || !G.element) return;
  swordGroup.updateWorldMatrix(true, false);
  const col=new THREE.Color(ELEMENTS[G.element]);
  const len=swordLen;

  // 剑尖与剑身世界坐标
  const tipLocal=new THREE.Vector3(0,0,-len);
  tipLocal.applyMatrix4(swordGroup.matrixWorld);
  const baseLocal=new THREE.Vector3(0,0,-0.4);
  baseLocal.applyMatrix4(swordGroup.matrixWorld);
  const dir=new THREE.Vector3().subVectors(tipLocal, baseLocal).normalize();
  const side=new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0,1,0)).normalize();

  // 7 挡（光速）：剑身散发的光与周围世界一样被拉成线，而非保持离散粒子
  if(Math.round(clamp(G.gear,1,7))>=7){
    spawnSwordStreaks(col, baseLocal, tipLocal, dir);
    return;
  }

  if(G.element==='雷') spawnThunderFX(col, baseLocal, tipLocal, dir, side);
  else spawnElementFX(col, baseLocal, tipLocal, dir, side);
}

// 光速挡：从剑身/剑尖射出沿飞行方向拉长的发光条，高速向后（相对相机）飞，
// 配合 AfterimagePass(damp 0.96) 形成与周围一致的"红光拉线"观感。
function spawnSwordStreaks(col, base, tip, dir){
  const right=new THREE.Vector3().crossVectors(dir, _up).normalize();
  const up=new THREE.Vector3().crossVectors(right, dir).normalize();
  const n=Math.ceil(rand(3,5));
  for(let i=0;i<n;i++){
    const start=tip.clone()
      .add(dir.clone().multiplyScalar(rand(-3,9)))
      .add(right.clone().multiplyScalar(rand(-1.0,1.0)))
      .add(up.clone().multiplyScalar(rand(-1.0,1.0)));
    const len=rand(9,24);
    const geo=new THREE.CylinderGeometry(0.07,0.02,len,5,1,true);
    const c=col.clone().lerp(new THREE.Color(0xffffff),0.45);
    const mat=new THREE.MeshBasicMaterial({ color:c, transparent:true, opacity:rand(0.55,0.9), blending:THREE.AdditiveBlending, depthWrite:false, fog:false });
    const mesh=new THREE.Mesh(geo, mat);
    mesh.position.copy(start);
    mesh.lookAt(start.clone().add(dir)); mesh.rotateX(Math.PI/2);  // 长轴向飞行方向
    scene.add(mesh);
    // 高速向后（相对相机）飞，被残影拉成线
    G.trail.push({ mesh, life:rand(0.3,0.6), vel:dir.clone().multiplyScalar(rand(-2800,-1600)), rot:null, grow:1.0 });
  }
}

// 非雷属性：改用 Sprite 软粒子，火属性专门做火焰形态
function spawnElementFX(col, base, tip, dir, side){
  const isFire=(G.element==='火');
  const tex=isFire ? (fireTextureCache||(fireTextureCache=fireTexture())) : (glowTextureCache||(glowTextureCache=glowTexture()));
  const particleCount=isFire?6:5;
  for(let i=0;i<particleCount;i++){
    const t=Math.random();
    const pos=new THREE.Vector3().lerpVectors(base, tip, t);
    pos.add(side.clone().multiplyScalar(rand(-0.2,0.2)));
    pos.add(new THREE.Vector3(rand(-0.12,0.12), rand(-0.1,0.12), rand(-0.12,0.12)));
    const c=isFire ? col.clone() : col.clone().lerp(new THREE.Color(0xffffff),0.35);
    const mat=new THREE.SpriteMaterial({ map:tex, color:c, transparent:true, opacity:rand(0.6,0.9), blending:THREE.AdditiveBlending, depthWrite:false, fog:false });
    const sprite=new THREE.Sprite(mat);
    sprite.position.copy(pos);
    const sc=isFire ? rand(0.35,0.85) : rand(0.25,0.55);
    sprite.scale.set(sc, sc*(isFire?1.5:1.0), 1);
    scene.add(sprite);
    // 火焰向上飘，其他元素向后拖
    const vel=isFire
      ? dir.clone().multiplyScalar(rand(-18,-6)).add(new THREE.Vector3(rand(-4,4), rand(8,18), rand(-4,4)))
      : dir.clone().multiplyScalar(rand(-35,-14)).add(new THREE.Vector3(rand(-5,5), rand(-5,5), rand(-5,5)));
    G.trail.push({ mesh:sprite, life:rand(0.4,0.8),
      vel, rot:null,
      grow:isFire ? rand(1.01,1.06) : rand(0.94,0.99) });
  }
  // 小火星/灵屑（仅火属性用， tiny sprite）
  if(isFire){
    for(let i=0;i<3;i++){
      const pos=new THREE.Vector3().lerpVectors(base, tip, Math.random());
      pos.add(new THREE.Vector3(rand(-0.2,0.2), rand(-0.1,0.1), rand(-0.2,0.2)));
      const mat=new THREE.SpriteMaterial({ map:glowTextureCache||(glowTextureCache=glowTexture()), color:col.clone().lerp(new THREE.Color(0xffaa55),0.3), transparent:true, opacity:rand(0.5,0.8), blending:THREE.AdditiveBlending, depthWrite:false, fog:false });
      const sprite=new THREE.Sprite(mat); sprite.position.copy(pos); sprite.scale.set(0.12,0.12,1);
      scene.add(sprite);
      G.trail.push({ mesh:sprite, life:rand(0.35,0.7), vel:new THREE.Vector3(rand(-5,5), rand(10,22), rand(-5,5)), rot:null, grow:rand(0.9,0.96) });
    }
  }
  // 剑尖柔和辉光（偶发，避免中心过曝）
  if(Math.random()<0.35){
    const mat=new THREE.SpriteMaterial({ map:glowTextureCache||(glowTextureCache=glowTexture()), color:col.clone().lerp(new THREE.Color(0xffffff),0.45), transparent:true, opacity:0.35, blending:THREE.AdditiveBlending, depthWrite:false, fog:false });
    const sprite=new THREE.Sprite(mat); sprite.position.copy(tip); sprite.scale.set(0.55,0.55,1);
    scene.add(sprite);
    G.trail.push({ mesh:sprite, life:rand(0.2,0.4), vel:dir.clone().multiplyScalar(rand(-20,-8)), rot:null, grow:1.04 });
  }
  if(Math.random()<0.12) spawnAuraRing(col);
}

// 雷属性：分叉雷电 + 爆裂火花 + 剑尖电核（高粒子、强闪烁）
function spawnThunderFX(col, base, tip, dir, side){
  spawnLightningArcs(col, base, tip, dir, side, 5);
  spawnLightningSparks(col, tip, 9);
  if(Math.random()<0.6){
    const geo=new THREE.SphereGeometry(rand(0.2,0.36), 8, 8);
    const mat=new THREE.MeshBasicMaterial({ color:col.clone().lerp(new THREE.Color(0xffffff),0.5), transparent:true, opacity:0.55, fog:false, blending:THREE.AdditiveBlending, depthWrite:false });
    const mesh=new THREE.Mesh(geo, mat); mesh.position.copy(tip); scene.add(mesh);
    G.trail.push({ mesh, life:rand(0.15,0.35), vel:dir.clone().multiplyScalar(rand(-25,-8)), rot:null, grow:1.08 });
  }
  if(Math.random()<0.3) spawnAuraRing(col);
}

function spawnLightningArcs(col, base, tip, dir, side, count){
  for(let i=0;i<count;i++){
    const segs=Math.ceil(rand(6,11));
    const pts=[];
    for(let j=0;j<=segs;j++){
      const t=j/segs;
      const p=new THREE.Vector3().lerpVectors(base, tip, t);
      const jitter=(1-t)*0.4 + t*0.12;
      p.add(side.clone().multiplyScalar(rand(-jitter,jitter)));
      p.add(new THREE.Vector3(rand(-jitter*0.6,jitter*0.6), rand(-jitter*0.6,jitter*0.6), rand(-jitter*0.6,jitter*0.6)));
      pts.push(p);
    }
    const geo=new THREE.BufferGeometry().setFromPoints(pts);
    const mat=new THREE.LineBasicMaterial({ color:col, transparent:true, opacity:rand(0.8,1.0), blending:THREE.AdditiveBlending, depthWrite:false });
    const line=new THREE.Line(geo, mat); scene.add(line);
    G.trail.push({ mesh:line, life:rand(0.05,0.16), vel:dir.clone().multiplyScalar(rand(-55,-20)).add(new THREE.Vector3(rand(-12,12),rand(-12,12),rand(-12,12))), rot:null, grow:1.0 });
    // 分叉电芒（从中段甩出短枝）
    if(Math.random()<0.7){
      const fi=Math.floor(segs*(0.3+Math.random()*0.5));
      const start=pts[fi]; const fpts=[start.clone()]; let cur=start.clone();
      for(let k=0;k<4;k++){ cur=cur.clone().add(new THREE.Vector3(rand(-0.5,0.5),rand(-0.5,0.5),rand(-0.5,0.5))); fpts.push(cur); }
      const fgeo=new THREE.BufferGeometry().setFromPoints(fpts);
      const fmat=new THREE.LineBasicMaterial({ color:col.clone().lerp(new THREE.Color(0xffffff),0.3), transparent:true, opacity:0.7, blending:THREE.AdditiveBlending, depthWrite:false });
      const fline=new THREE.Line(fgeo, fmat); scene.add(fline);
      G.trail.push({ mesh:fline, life:rand(0.04,0.12), vel:dir.clone().multiplyScalar(rand(-30,-10)), rot:null, grow:1.0 });
    }
  }
}
function spawnLightningSparks(col, center, count){
  for(let i=0;i<count;i++){
    const geo=new THREE.SphereGeometry(rand(0.04,0.11), 5, 5);
    const mat=new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:rand(0.75,1.0), blending:THREE.AdditiveBlending, depthWrite:false, fog:false });
    const mesh=new THREE.Mesh(geo, mat);
    mesh.position.copy(center).add(new THREE.Vector3(rand(-0.4,0.4), rand(-0.4,0.4), rand(-0.4,0.4)));
    scene.add(mesh);
    const vel=new THREE.Vector3(rand(-22,22), rand(-22,22), rand(-22,22));
    G.trail.push({ mesh, life:rand(0.15,0.4), vel, rot:null, grow:rand(0.86,0.96) });
  }
}

function spawnAuraRing(col){
  swordGroup.updateWorldMatrix(true, false);
  const tipLocal=new THREE.Vector3(0,0,-swordLen);
  tipLocal.applyMatrix4(swordGroup.matrixWorld);
  const geo=new THREE.RingGeometry(0.14,0.26,22);
  const mat=new THREE.MeshBasicMaterial({
    color:col, transparent:true, opacity:0.5, fog:false,
    side:THREE.DoubleSide, blending:THREE.AdditiveBlending, depthWrite:false
  });
  const mesh=new THREE.Mesh(geo, mat);
  mesh.position.copy(tipLocal);
  mesh.lookAt(camera.position);
  scene.add(mesh);
  G.trail.push({ mesh, life:0.55, vel:new THREE.Vector3(0,0,0), rot:new THREE.Vector3(0,0,0), grow:1.045, isRing:true });
}

// ===================== 妖兽 =====================
function spawnMonster(big){
  const ox=camera.position.x+rand(-200,200), oz=camera.position.z+rand(-200,200);
  const obj=makeMonster(big);
  const sc=big?3.0:1.8;
  obj.position.set(ox, big?22:14, oz);
  obj.userData.sc=sc; obj.userData.bob=rand(0,Math.PI*2); obj.userData.spin=rand(-0.3,0.3);
  worldGroup.add(obj);
  G.monsters.push({ sprite:obj, big, hp: big?60:20, r: big?40:26, vx:rand(-15,15), vz:rand(-15,15) });
}
function maybeSpawn(){ if(G.monsters.length<10 && Math.random()<0.04) spawnMonster(Math.random()<0.18); }

// ===================== 攻击 / 战斗 =====================
function attackForward(){
  const fwd=new THREE.Vector3(); camera.getWorldDirection(fwd);
  let best=null, bd=1e9;
  for(const m of G.monsters){
    const d=camera.position.distanceTo(m.sprite.position); if(d>200) continue;
    const to=m.sprite.position.clone().sub(camera.position).normalize();
    if(to.dot(fwd)>0.55 && d<bd){ best=m; bd=d; }
  }
  if(best){ best.hp -= (G.realm>=SWORD_REALM? 22:10);
    if(best.hp<=0) killMonster(best); }
}
function killMonster(m){
  worldGroup.remove(m.sprite); G.monsters=G.monsters.filter(x=>x!==m);
  const ls= m.big? Math.ceil(rand(40,90)) : Math.ceil(rand(2,12));
  G.lingShi+=ls;
  if(m.big){ G.neiDanHigh++; toast('斩大妖！获高品质内丹×1 + 灵石'+ls); }
  else if(Math.random()<0.30){ G.neiDanLow++; toast('获低品内丹×1 + 灵石'+ls); }
  else toast('斩妖 + 灵石'+ls);
}

// ===================== 进度 / 系统 =====================
function addExp(n){
  G.exp+=n;
  while(G.realm<REALMS.length-1 && G.exp>=expNeed(G.realm)){
    G.exp-=expNeed(G.realm); G.realm++;
    if(G.realm===SWORD_REALM){ toast('★ 结丹成功！解锁【御剑飞行】'); }
    if(G.realm===UNIVERSE_REALM){ toast('★ 晋大罗金仙！可按 U 飞升宇宙'); }
    if(G.realm>UNIVERSE_REALM){ toast('★ 晋 '+REALMS[G.realm]+'境'); }
  }
}
function absorbDan(){
  if(G.neiDanHigh>0){ G.neiDanHigh--; addExp(expNeed(G.realm)*0.6); toast('吸收高品质内丹，修为大涨'); }
  else if(G.neiDanLow>0){ G.neiDanLow--; addExp(expNeed(G.realm)*0.2); toast('吸收低品内丹'); }
  else toast('无可吸收之内丹');
}
function takePublicSword(){
  const cost=15; if(G.lingShi<cost){ toast('灵石不足，无法乘坐公共飞剑'); return; }
  G.lingShi-=cost; G.ridingT=6; toast('乘坐公共飞剑（耗灵石'+cost+'），疾行6秒');
}
function nearestCave(){
  let best=null,bd=1e9;
  for(const p of G.pois){ if(p.type!=='cave') continue;
    const d=dist2D(camera.position.x,camera.position.z,p.x,p.z); if(d<bd){bd=d;best=p;} }
  return { poi:best, d:bd };
}
function toggleMeditate(poi){
  G.meditating=!G.meditating;
  if(G.meditating){ G.caveQuality=poi.q; G.activeCave=poi; toast('入洞府打坐（'+poi.q+'品，效率×'+poi.q+'）'); }
  else { toast('出定'); G.activeCave=null; }
}
function enterUniverse(){
  G.screen='universe'; G.universeEntered=true;
  worldGroup.visible=false; skyGroup.visible=false; spaceGroup.visible=true;
  maybeStopWarpLines();
  scene.background=new THREE.Color(0x05060f); scene.fog=new THREE.Fog(0x05060f, 2000, 9000);
  toast('破空而出 · 世界刹那染彩');
}

// ===================== 输入 =====================
canvasEl.addEventListener('click', ()=>{ if((G.screen==='world'||G.screen==='universe') && !G.locked) canvasEl.requestPointerLock(); });
document.addEventListener('pointerlockchange', ()=>{ G.locked=(document.pointerLockElement===canvasEl); refreshLockUI(); });
addEventListener('mousemove', e=>{
  if(G.locked){
    if(G.inSect){ G.sectCamYaw -= e.movementX*0.0026; G.sectCamPitch=clamp(G.sectCamPitch - e.movementY*0.0022, -0.6, 0.5); }
    else { G.yaw -= e.movementX*0.0022; G.pitch=clamp(G.pitch - e.movementY*0.0022, -1.45, 1.45); }
  } else { G.mouseX=e.clientX; G.mouseY=e.clientY; }
});
addEventListener('mousedown', e=>{
  if(G.mapOpen) return;                 // 大地图打开时不抢鼠标指针
  if(G.screen==='world'||G.screen==='universe'){
    if(G.inSect){ if(!G.locked) canvasEl.requestPointerLock(); }   // 宗门内点击只锁定指针，不攻击
    else if(G.locked) attackForward(); else canvasEl.requestPointerLock();
  }
});
addEventListener('keydown', e=>{
  const k=e.key.toLowerCase(); G.keys[k]=true;
  if(k==='`'||k==='~'){ toggleCheat(); }
  if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k)) e.preventDefault();
  if(G.screen==='world'||G.screen==='universe'){
    if(k==='f'){
      if(G.inSect) exitSect();
      else { const s=nearestSect(); if(s.poi && s.d<=500){ enterSect(s.poi); }
             else { const c=nearestCave(); if(c.poi && c.d<140) toggleMeditate(c.poi);
                    else if(s.poi) toast('距离 '+s.poi.name+' 还有 '+Math.round(s.d)+' 里，需进入 500 里内'); } }
    }
    if(k==='t' && !G.inSect && G.realm<SWORD_REALM) takePublicSword();
    if(k==='b') absorbDan();
    if(k==='u' && !G.inSect && G.realm>=UNIVERSE_REALM && G.screen==='world') enterUniverse();
    if(k==='m' && !G.inSect){ if(G.mapOpen) closeBigMap(); else openBigMap(); }
    if(k==='escape'){ if(G.mapOpen) closeBigMap(); else if(G.inSect) exitSect(); }
    // 属性切换：1 键循环（仅御剑/宇宙状态，需剑已附灵 tier>=3；宗门内禁御剑）
    const flying=(G.realm>=SWORD_REALM || G.screen==='universe');
    if(!G.inSect && k==='1' && flying){ if(G.tier<3) G.tier=3; const keys=Object.keys(ELEMENTS);
      const idx=(keys.indexOf(G.element)+1)%keys.length; G.element=keys[idx];
      buildFirstPersonSword(); if(avatarSwordGlow) avatarSwordGlow.material.color.set(ELEMENTS[G.element]);
      toast('属性切换：'+G.element); }
    // 御剑挡位：Shift 升挡 / L 降挡（离散切换，非长按）
    if(!G.inSect && k==='shift' && flying){ G.gear=clamp(G.gear+1,1,7); toast('挡位 '+G.gear+' / 7'); }
    if(!G.inSect && k==='l' && flying){ G.gear=clamp(G.gear-1,1,7); toast('挡位 '+G.gear+' / 7'); }
  }
});
addEventListener('keyup', e=>{ G.keys[e.key.toLowerCase()]=false; });

// ===================== 作弊器 =====================
function toggleCheat(){
  const el=document.getElementById('cheat'), inp=document.getElementById('cheat-input');
  const open=el.classList.contains('hidden');
  if(open){ el.classList.remove('hidden'); inp.focus(); } else { el.classList.add('hidden'); inp.blur(); }
}
document.getElementById('cheat-input').addEventListener('keydown', e=>{
  if(e.key==='Enter'){ const v=e.target.value.trim(); e.target.value=''; runCheat(v); }
});
function runCheat(cmd){
  if(!cmd) return; const [a,b]=cmd.split(/\s+/);
  switch(a){
    case 'help': toast('inv on/off | realm 0-13 | exp N | ls N | nd N | el 金木水火土光暗雷 | tier 0-5'); break;
    case 'inv': G.invincible=(b==='on'); toast('无敌：'+(G.invincible?'开':'关')); break;
    case 'realm': { const n=clamp(parseInt(b)||0,0,REALMS.length-1); G.realm=n; G.exp=0; toast('境界→'+REALMS[n]); break; }
    case 'exp': addExp(parseInt(b)||0); toast('经验+'+(parseInt(b)||0)); break;
    case 'ls': G.lingShi+=(parseInt(b)||0); toast('灵石+'+(parseInt(b)||0)); break;
    case 'nd': G.neiDanHigh+=(parseInt(b)||0); toast('高品质内丹+'+(parseInt(b)||0)); break;
    case 'el': if(ELEMENTS[b]){ G.element=b; if(G.tier<3) G.tier=3;
      buildFirstPersonSword();
      if(avatarSwordGlow) avatarSwordGlow.material.color.set(ELEMENTS[b]);
      toast('剑属性→'+b+(G.tier<3?'（已升为灵器）':'')); } else toast('属性须为 金木水火土光暗雷'); break;
    case 'tier': { const n=clamp(parseInt(b)||0,0,5); G.tier=n; if(n<3) G.element=null; toast('剑品级→'+TIERS[n]+(n>=3?'（可附属性）':'')); break; }
    default: toast('未知指令，输入 help');
  }
}

// ===================== 移动 =====================
const _up=new THREE.Vector3(0,1,0);
const _q=new THREE.Quaternion();
// 由 yaw/pitch 推导飞行朝向（与相机一致）
function flyForward(){
  const cp=Math.cos(G.pitch), sp=Math.sin(G.pitch);
  return new THREE.Vector3(-cp*Math.sin(G.yaw), sp, -cp*Math.cos(G.yaw));
}
function move3D(dt){
  if(G.inSect){ moveSect(dt); return; }
  const flying = (G.screen==='universe') || (G.realm>=SWORD_REALM);
  avatar.visible = false;
  swordGroup.visible = flying;     // 第一人称：剑横在视野下方

  if(!flying){
    // 第一人称赶路（无畏契约手感）
    const hdir=new THREE.Vector3(); camera.getWorldDirection(hdir); hdir.y=0;
    if(hdir.lengthSq()<1e-6) hdir.set(0,0,-1); hdir.normalize();
    const hright=new THREE.Vector3().crossVectors(hdir,_up).normalize();
    const v=new THREE.Vector3();
    if(G.keys['w']) v.add(hdir); if(G.keys['s']) v.sub(hdir);
    if(G.keys['d']) v.add(hright); if(G.keys['a']) v.sub(hright);
    if(v.lengthSq()>0) v.normalize();
    const sp=70*(G.ridingT>0?2.4:1); G.speed=sp;
    camera.position.addScaledVector(v, sp*dt);
    camera.position.y=G.eyeY;
    const r=Math.hypot(camera.position.x,camera.position.z);
    if(r>G.mapR){ const k=G.mapR/r; camera.position.x*=k; camera.position.z*=k; }
    avatar.position.set(camera.position.x, 0, camera.position.z);
    camera.rotation.set(G.pitch, G.yaw, 0, 'YXZ');
  } else {
    // 第一人称御剑飞行（六挡加速）
    const fwd=flyForward();
    const right=new THREE.Vector3().crossVectors(fwd,_up).normalize();
    const v=new THREE.Vector3();
    if(G.keys['w']) v.add(fwd); if(G.keys['s']) v.sub(fwd);
    if(G.keys['d']) v.add(right); if(G.keys['a']) v.sub(right);
    if(v.lengthSq()>0) v.normalize();
    // 七挡：Shift/L 离散换挡；W/S 仅控制前后，不自动升挡
    const GEAR_SPEED=[0,180,360,620,1050,1700,2600,4200]; // 1~7 挡
    let sp = GEAR_SPEED[Math.round(clamp(G.gear,1,7))] || 180;
    if(G.ridingT>0) sp*=1.6;
    G.speed=sp;
    camera.position.addScaledVector(v, sp*dt);
    if(G.keys[' ']) camera.position.y+=90*dt;
    if(G.keys['c']) camera.position.y-=90*dt;
    if(G.screen!=='universe'){
      const r=Math.hypot(camera.position.x,camera.position.z);
      if(r>G.mapR){ const k=G.mapR/r; camera.position.x*=k; camera.position.z*=k; G.gear=Math.max(1,G.gear-0.5); }
      camera.position.y=clamp(camera.position.y, 20, 1600);
    }
    camera.rotation.set(G.pitch, G.yaw, 0, 'YXZ');
  }
}

function update(dt){
  if(G.screen!=='world' && G.screen!=='universe') return;
  if(G.mapOpen) return;            // 大地图打开时冻结世界
  if(G.inSect){ updateSect(dt); return; }   // 宗门内走专属更新（视频纹理 + 第三人称移动）
  maybeSpawn();
  move3D(dt);

  // 妖兽游荡（3D：漂浮起伏 + 面向玩家 + 缓慢转向）
  for(const m of G.monsters){
    m.sprite.position.x+=m.vx*dt; m.sprite.position.z+=m.vz*dt;
    m.sprite.userData.bob += dt*2;
    m.sprite.position.y = (m.big?22:14) + Math.sin(m.sprite.userData.bob)*2.5;
    const dx=camera.position.x-m.sprite.position.x, dz=camera.position.z-m.sprite.position.z;
    const targetYaw=Math.atan2(dx,dz)+Math.PI; // 正面(-z)朝玩家
    let dy=targetYaw-m.sprite.rotation.y;
    while(dy>Math.PI) dy-=Math.PI*2; while(dy<-Math.PI) dy+=Math.PI*2;
    m.sprite.rotation.y += dy*0.06;
    if(Math.random()<0.01){ m.vx=rand(-15,15); m.vz=rand(-15,15); }
    const r=Math.hypot(m.sprite.position.x,m.sprite.position.z);
    if(r>G.mapR){ m.vx*=-1; m.vz*=-1; }
  }
  // 打坐
  if(G.meditating) addExp(12*G.caveQuality*dt);
  if(G.ridingT>0) G.ridingT-=dt;
  // 飞剑流光
  if(flyingFrame()) spawnTrail();
  for(const p of G.trail){
    p.life-=dt;
    const ratio=clamp(p.life/(p.isRing?0.55:0.75),0,1);
    p.mesh.material.opacity=ratio*(p.isRing?0.5:0.8);
    p.mesh.scale.multiplyScalar(p.grow||0.97);
    if(p.vel) p.mesh.position.addScaledVector(p.vel, dt);
    if(p.rot){ p.mesh.rotation.x+=p.rot.x*dt; p.mesh.rotation.y+=p.rot.y*dt; p.mesh.rotation.z+=p.rot.z*dt; }
  }
  G.trail=G.trail.filter(p=>{ if(p.life<=0){ scene.remove(p.mesh); return false; } return true; });
  // 宇宙星球自转
  if(G.screen==='universe' && G.planet) G.planet.rotation.y+=0.001;

  // 七挡 → 残影强度 + 速度 FOV（7挡=世界拉线/光速残影）
  const flying=(G.screen==='universe')||(G.realm>=SWORD_REALM);
  const gd=Math.min(7, Math.max(1, Math.round(G.gear)));
  let damp=0;
  if(flying){ if(gd>=7) damp=0.96; else if(gd>=6) damp=0.88; else if(gd>=5) damp=0.62; else damp=0; }
  if(afterimagePass) afterimagePass.uniforms['damp'].value = damp;
  const targetFov = (flying? 74 + gd*3.5 : 78);
  if(Math.abs(camera.fov-targetFov)>0.1){ camera.fov=targetFov; camera.updateProjectionMatrix(); }
  // 7挡：天空拉线（速度线/梵高式星轨）
  if(flying && gd>=7) spawnWarpLines(dt); else maybeStopWarpLines();
  updateWarpLines(dt);
  updateSky(dt);
}
function flyingFrame(){ return (G.realm>=SWORD_REALM || G.screen==='universe'); }

// ===================== 渲染循环 =====================
function loop(t){
  const dt=Math.min(0.05, (last? (t-last):16)/1000); last=t;
  update(dt);
  if(composer) composer.render(); else renderer.render(scene, camera);
  if(G.screen==='world'||G.screen==='universe'){ updateHUD(); if(!G.inSect) updateGuide(); }
  requestAnimationFrame(loop);
}
let last=0;
requestAnimationFrame(loop);

// ===================== HUD（DOM） =====================
const hud=document.getElementById('hud'), cross=document.getElementById('crosshair'),
      lockhint=document.getElementById('lockhint'), mm=document.getElementById('minimap'),
      mmx=mm.getContext('2d');
const bigmapEl=document.getElementById('bigmap'), bigmapC=document.getElementById('bigmap-c');
const guide=document.getElementById('guide');
const guideX=guide.getContext('2d');
function resizeGuide(){ guide.width=innerWidth; guide.height=innerHeight; }
resizeGuide();
function refreshLockUI(){ 
  if(G.inSect){ cross.style.opacity=0; lockhint.style.display='none'; }
  else { cross.style.opacity=G.locked?1:0; lockhint.style.display=(G.locked?'none':'block'); }
}
function updateHUD(){
  const flying=(G.screen==='universe')||(G.realm>=SWORD_REALM);
  const L=[
    '境界：'+REALMS[G.realm]+(G.realm>=SWORD_REALM?'（可御剑）':''),
    '修为：'+Math.floor(G.exp)+' / '+expNeed(G.realm),
    '灵石：'+G.lingShi+'   低品内丹：'+G.neiDanLow+'   高品内丹：'+G.neiDanHigh,
    '剑：'+TIERS[G.tier]+(G.element?('·'+G.element):''),
    '挡位：'+Math.min(7,Math.max(1,Math.round(G.gear)))+'/7'+(Math.round(G.gear)>=7?'（拉线/光速）':Math.round(G.gear)>=6?'（光速残影）':''),
    '目标：'+(G.lockTarget? (G.lockTarget.name+'（M解锁）') : '无（M开图锁定）'),
    '无敌：'+(G.invincible?'开':'关')
  ];
  if(G.inSect){
    mmx.clearRect(0,0,156,156); // 宗门内不显示世界小地图，避免宇宙/凡界残留
    const Rs=['第三人称：鼠标转视角','W前/S后/A左/D右 · Shift慢跑','F / Esc 离开宗门'];
    hud.innerHTML='<div>'+L.join('<br>')+'<br>宗门内 · 禁飞（御剑需元婴，宗门外金丹可御）</div>'+
      '<div class="r">'+Rs.join('<br>')+'<br>坐标 ('+Math.round(avatar.position.x-G.sectPOI.x)+', '+Math.round(avatar.position.z-G.sectPOI.z)+')</div>';
    return;
  }
  const R=(G.screen==='universe')
    ? ['彩色宇宙 · 鼠标转视角/W油门 · Shift升挡/L降挡', '离故土：'+Math.round(Math.hypot(camera.position.x,camera.position.z,camera.position.y))+' 里']
    : (flying? ['御剑：鼠标转视角 · W油门/S后退 · Shift升挡/L降挡 · 空格升/C降']
             : ['赶路：W前/S后/A左/D右 · T公共飞剑('+15+')']);
    hud.innerHTML='<div>'+L.join('<br>')+(G.ridingT>0?('<br>公共飞剑疾行 '+G.ridingT.toFixed(1)+'s'):'')+(G.meditating?'<br>打坐中…':'')+'</div>'+
    '<div class="r">'+R.join('<br>')+'<br>坐标 ('+Math.round(camera.position.x)+', '+Math.round(camera.position.z)+')<br>M地图 · F打坐 · B吸收内丹 · `作弊器'+(G.realm>=UNIVERSE_REALM?' · U飞升':'')+'</div>';
  drawMinimap(flying);
}
function drawMinimap(univ){
  mmx.clearRect(0,0,156,156);
  mmx.fillStyle='rgba(242,236,224,.55)'; mmx.beginPath(); mmx.arc(78,78,76,0,7); mmx.fill();
  mmx.strokeStyle='rgba(20,18,14,.5)'; mmx.stroke();
  if(univ){
    const pr=1500, sc=70/(Math.max(Math.hypot(camera.position.x,camera.position.y,camera.position.z),pr*1.5)*1.1+1);
    mmx.fillStyle='#6f6f6f'; mmx.beginPath(); mmx.arc(78+0,78+0,Math.max(3,pr*sc),0,7); mmx.fill();
    mmx.fillStyle='#fff'; mmx.beginPath(); mmx.arc(78+camera.position.x*sc,78+camera.position.z*sc,3,0,7); mmx.fill();
    mmx.fillStyle='#17140f'; mmx.font='11px serif'; mmx.textAlign='center'; mmx.fillText('宇宙',78,150);
  } else {
    const sc=76/G.mapR;
    for(const p of G.pois){ mmx.fillStyle=p.type==='cave'?'#3aa':'#17140f';
      const mx=78+p.x*sc, my=78+p.z*sc; if(Math.hypot(mx-78,my-78)<74){ mmx.beginPath(); mmx.arc(mx,my,2.4,0,7); mmx.fill(); } }
    mmx.fillStyle='#c0392b'; mmx.beginPath(); mmx.arc(78,78,3.5,0,7); mmx.fill();
    mmx.fillStyle='#17140f'; mmx.font='11px serif'; mmx.textAlign='center'; mmx.fillText('凡界',78,150);
  }
}

// ===================== 捏脸（程序绘制水墨预设） =====================
function drawPortrait(gender, preset, c){
  const x=c.getContext('2d'), w=c.width, h=c.height;
  x.clearRect(0,0,w,h); x.fillStyle='#efe9dc'; x.fillRect(0,0,w,h);
  x.strokeStyle='rgba(0,0,0,.08)'; x.lineWidth=1;
  for(let i=0;i<6;i++){ x.beginPath(); x.moveTo(rand(0,w),0); x.lineTo(rand(0,w),h); x.stroke(); }
  const cx=w/2, cy=h*0.46, r=w*0.26;
  x.fillStyle='#2b2b2b'; x.beginPath(); x.arc(cx,cy,r*1.12,Math.PI,0); x.fill();
  x.fillStyle='#f3e3cf'; x.beginPath(); x.arc(cx,cy,r,0,Math.PI*2); x.fill();
  x.fillStyle='#3a2b22'; x.beginPath(); x.arc(cx-r*0.38,cy-r*0.05,r*0.09,0,7); x.arc(cx+r*0.38,cy-r*0.05,r*0.09,0,7); x.fill();
  x.strokeStyle='#7a4b3a'; x.lineWidth=2; x.beginPath(); x.moveTo(cx-r*0.18,cy+r*0.42); x.quadraticCurveTo(cx,cy+r*0.5,cx+r*0.18,cy+r*0.42); x.stroke();
  x.fillStyle='#2b2b2b';
  if(gender==='男'){
    if(preset===0) x.fillRect(cx-r*0.5,cy-r*1.15,r,r*0.25);
    else if(preset===1){ x.fillStyle='#5b3a29'; x.beginPath(); x.moveTo(cx-r*0.5,cy-r*1.0); x.lineTo(cx,cy-r*1.35); x.lineTo(cx+r*0.5,cy-r*1.0); x.closePath(); x.fill(); }
    else if(preset===2){ x.fillStyle='#3a2b22'; x.beginPath(); x.moveTo(cx-r*0.2,cy+r*0.5); x.quadraticCurveTo(cx,cy+r*1.1,cx+r*0.2,cy+r*0.5); x.fill(); }
    else { x.fillStyle='#6b4f2a'; x.beginPath(); x.moveTo(cx-r*0.9,cy-r*0.7); x.quadraticCurveTo(cx,cy-r*1.5,cx+r*0.9,cy-r*0.7); x.closePath(); x.fill(); }
  } else {
    if(preset===0){ x.beginPath(); x.arc(cx-r*0.7,cy-r*1.05,r*0.35,0,7); x.arc(cx+r*0.7,cy-r*1.05,r*0.35,0,7); x.fill(); }
    else if(preset===1){ x.fillRect(cx-r*1.0,cy-r*0.6,w*0.12,h); x.fillRect(cx+r*0.9,cy-r*0.6,w*0.12,h); }
    else if(preset===2){ x.fillStyle='#b83b3b'; x.fillRect(cx-r*1.1,cy-r*0.95,w*0.18,8); }
    else { x.fillStyle='#c9a13b'; x.beginPath(); x.moveTo(cx-r*0.5,cy-r*1.0); x.lineTo(cx,cy-r*1.5); x.lineTo(cx+r*0.5,cy-r*1.0); x.closePath(); x.fill(); x.fillStyle='#d9534f'; x.beginPath(); x.arc(cx,cy-r*1.2,r*0.12,0,7); x.fill(); }
  }
  x.strokeStyle='rgba(0,0,0,.5)'; x.lineWidth=3; x.strokeRect(2,2,w-4,h-4);
}
const presetLabelsM=['束发','戴冠','蓄须','斗笠'], presetLabelsF=['双髻','垂肩','发带','凤冠'];
function buildPresetRow(){
  const row=document.getElementById('preset-row'); row.innerHTML='';
  const labels=G.gender==='男'?presetLabelsM:presetLabelsF;
  for(let i=0;i<4;i++){
    const card=document.createElement('div'); card.className='card'+(i===G.preset?' sel':'');
    const cv=document.createElement('canvas'); cv.width=110; cv.height=130; drawPortrait(G.gender,i,cv);
    const lbl=document.createElement('div'); lbl.className='lbl'; lbl.textContent=labels[i];
    card.appendChild(cv); card.appendChild(lbl);
    card.onclick=()=>{ G.preset=i; buildPresetRow(); };
    row.appendChild(card);
  }
}

// ===================== 屏幕切换 / UI =====================
function show(id){ ['screen-title','screen-create'].forEach(s=>document.getElementById(s).classList.add('hidden')); if(id) document.getElementById(id).classList.remove('hidden'); }
function toCreate(){ G.screen='create'; show('screen-create'); buildPresetRow(); }
function toWorld(){
  G.screen='world'; show(null);
  buildWorld(); buildSpace();
  skyGroup.visible=true;
  scene.background=new THREE.Color(PAPER); scene.fog=new THREE.Fog(PAPER, 2200, 11000);
  camera.position.set(0,G.eyeY,0); G.yaw=0; G.pitch=0;
  document.getElementById('hud').classList.remove('hidden');
  document.getElementById('minimap').classList.remove('hidden');
  lockhint.classList.remove('hidden'); refreshLockUI();
  toast('入世 · '+REALMS[G.realm]+'境');
}

// ===================== 大地图（M 键） =====================
function openBigMap(){
  G.mapOpen=true;
  G.wasLockedBeforeMap=G.locked;      // 记住按 M 前是否在移动状态
  if(document.pointerLockElement) document.exitPointerLock();
  G.mapZoom=1;
  guide.classList.add('hidden');
  bigmapEl.classList.remove('hidden');
  drawBigMap();
  toast('天地全图 · 滚轮缩放 · 点击点位锁定目标');
}
function closeBigMap(){
  G.mapOpen=false;
  bigmapEl.classList.add('hidden');
  // 如果按 M 前正在移动（鼠标锁定），则自动恢复，W 立刻生效
  if(G.wasLockedBeforeMap && (G.screen==='world'||G.screen==='universe')){
    canvasEl.requestPointerLock();
  }
  G.wasLockedBeforeMap=false;
}
function drawBigMap(){
  const W=bigmapC.width, H=bigmapC.height, x=bigmapC.getContext('2d');
  x.fillStyle='#efe9dc'; x.fillRect(0,0,W,H);
  x.strokeStyle='#17140f'; x.lineWidth=2; x.strokeRect(3,3,W-6,H-6);
  // 比例尺：zoom=1 时世界半径 mapR 刚好充满半画布；zoom 以玩家为中心
  const sc=Math.min(W,H)/2 / G.mapR * G.mapZoom;
  const cx=camera.position.x, cz=camera.position.z;
  const toX=wx=> W/2 + (wx-cx)*sc, toY=wz=> H/2 + (wz-cz)*sc;
  // 据点
  for(const p of G.pois){
    x.fillStyle = p.type==='cave' ? '#1b7a3a' : p.type==='sect' ? '#17140f' : '#8a5a2b';
    x.beginPath(); x.arc(toX(p.x), toY(p.z), 7, 0, 7); x.fill();
    x.fillStyle='#17140f'; x.font='14px serif'; x.textAlign='center';
    x.fillText(p.name, toX(p.x), toY(p.z)-12);
  }
  // 大妖
  for(const m of G.monsters){ if(!m.big) continue;
    x.fillStyle='#c0392b'; x.beginPath(); x.arc(toX(m.sprite.position.x), toY(m.sprite.position.z), 6, 0, 7); x.fill(); }
  // 玩家（固定在地图中心）
  x.fillStyle='#1a6ad6'; x.beginPath(); x.arc(W/2, H/2, 8, 0, 7); x.fill();
  // 锁定高亮
  if(G.lockTarget){ x.strokeStyle='#c0392b'; x.lineWidth=3;
    x.beginPath(); x.arc(toX(G.lockTarget.x), toY(G.lockTarget.z), 14, 0, 7); x.stroke(); }
  // 比例尺文字
  x.fillStyle='#4a4234'; x.font='12px serif'; x.textAlign='left';
  x.fillText('比例尺 ×'+G.mapZoom.toFixed(2)+'  · 滚轮缩放 · M/Esc 关闭', 10, H-10);
}
function clearGuide(){ guideX.clearRect(0,0,guide.width,guide.height); }
function updateGuide(){
  resizeGuide();
  guideX.clearRect(0,0,guide.width,guide.height);
  if(!G.lockTarget || G.screen==='title' || G.screen==='create' || G.mapOpen){ guide.classList.add('hidden'); return; }
  guide.classList.remove('hidden');
  camera.updateMatrixWorld();
  const t=new THREE.Vector3(G.lockTarget.x, G.lockTarget.y, G.lockTarget.z);
  const dist=camera.position.distanceTo(t);
  const camDir=t.clone().sub(camera.position).applyQuaternion(camera.getWorldQuaternion(_q).invert());
  let sx=camDir.x, sy=camDir.y;
  if(camDir.z>=0){ sx=-sx; sy=-sy; }            // 目标在身后→翻转到屏幕边缘方向
  const dirAng=Math.atan2(-sy, sx);            // 屏幕方向角
  // 在屏则贴目标投影点，离屏则置于边缘指向外
  const ndc=t.clone().project(camera);
  const onScreen=(ndc.z<1) && Math.abs(ndc.x)<=1 && Math.abs(ndc.y)<=1;
  let px, py;
  if(onScreen){ px=(ndc.x*0.5+0.5)*guide.width; py=(-ndc.y*0.5+0.5)*guide.height; }
  else { const r=Math.min(guide.width,guide.height)*0.42; px=guide.width/2+Math.cos(dirAng)*r; py=guide.height/2+Math.sin(dirAng)*r; }
  const ang=Math.atan2(py-guide.height/2, px-guide.width/2); // 由中心指向目标
  // 远近决定大小：近→最大(半屏)，远→最小(不小于小地图)
  const maxSize=Math.min(innerWidth,innerHeight)*0.5, minSize=156;
  const size=maxSize + (minSize-maxSize)*clamp(dist/G.mapR,0,1);
  const s=size;
  guideX.save(); guideX.translate(px,py); guideX.rotate(ang);
  guideX.fillStyle='#0c0b0a';
  guideX.beginPath();
  guideX.moveTo(s*0.5,0); guideX.lineTo(s*0.1,-s*0.24); guideX.lineTo(s*0.1,-s*0.10);
  guideX.lineTo(-s*0.5,-s*0.10); guideX.lineTo(-s*0.5,s*0.10);
  guideX.lineTo(s*0.1,s*0.10); guideX.lineTo(s*0.1,s*0.24); guideX.closePath();
  guideX.fill();
  guideX.restore();
  guideX.fillStyle='#0c0b0a'; guideX.font='20px serif'; guideX.textAlign='center';
  guideX.fillText(G.lockTarget.name+' · 距 '+Math.round(dist)+' 里', px, py - s*0.5 - 14);
}
// 大地图点击锁定
bigmapC.addEventListener('click', e=>{
  if(!G.mapOpen) return;
  e.stopPropagation();
  const r=bigmapC.getBoundingClientRect();
  const mx=(e.clientX-r.left)*(bigmapC.width/r.width), my=(e.clientY-r.top)*(bigmapC.height/r.height);
  const W=bigmapC.width, H=bigmapC.height;
  const sc=Math.min(W,H)/2 / G.mapR * G.mapZoom;
  const cx=camera.position.x, cz=camera.position.z;
  const toX=wx=> W/2 + (wx-cx)*sc, toY=wz=> H/2 + (wz-cz)*sc;
  let best=null, bpx=1e9;
  for(const p of G.pois){ const px=toX(p.x), py=toY(p.z); const d=Math.hypot(px-mx, py-my); if(d<bpx){ bpx=d; best={x:p.x,y:0,z:p.z,name:p.name,type:p.type}; } }
  for(const m of G.monsters){ if(!m.big) continue;
    const px=toX(m.sprite.position.x), py=toY(m.sprite.position.z); const d=Math.hypot(px-mx, py-my);
    if(d<bpx){ bpx=d; best={x:m.sprite.position.x,y:m.sprite.position.y,z:m.sprite.position.z,name:'大妖',type:'monster'}; } }
  if(best && bpx < 28){ G.lockTarget=best; closeBigMap(); toast('已锁定目标：'+best.name+' · 按 W 继续移动'); }
  else { toast('请点击靠近某点位（宗门/城镇/洞府/大妖）'); }
});
// 大地图滚轮缩放
bigmapEl.addEventListener('wheel', e=>{
  if(!G.mapOpen) return;
  e.preventDefault();
  const delta = e.deltaY < 0 ? 1.12 : 0.88;
  G.mapZoom = clamp(G.mapZoom * delta, 0.25, 5.0);
  drawBigMap();
}, {passive:false});

document.getElementById('btn-start').onclick=()=>toCreate();
document.querySelectorAll('#gender-row .gender-btn').forEach(b=>{
  b.onclick=()=>{ document.querySelectorAll('#gender-row .gender-btn').forEach(x=>x.classList.remove('sel'));
    b.classList.add('sel'); G.gender=b.dataset.g; buildPresetRow(); };
});
document.getElementById('btn-confirm').onclick=()=>toWorld();

console.log('[墨剑修仙录] 3D 水墨原型已加载');
