/* =====================================================================
   八音窍 · 釉面球体圣诞树  (Mochi Tree / 仿 zly747/bayoutree)
   —— 单场景 Three.js 实现：64 颗釉面球 + 松针粒子 + 螺旋缎带 + 星顶
   —— 软体力学：整棵树做悬臂式弯曲(bend) + 鞭梢谐波(whip)，全部由弹簧-阻尼驱动
   ===================================================================== */
(function () {
  'use strict';

  const THREE = window.THREE;
  const loader = document.getElementById('loader');
  if (!THREE) { loader.textContent = 'Three.js 未加载'; return; }

  /* ---------------------------------------------------------------
     0. 小工具
  --------------------------------------------------------------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  // 二阶欠阻尼弹簧积分：返回 [新位置, 新速度]
  function spring(cur, vel, target, k, c, dt) {
    const f = -k * (cur - target) - c * vel;
    const nv = vel + f * dt;
    return [cur + nv * dt, nv];
  }

  /* ---------------------------------------------------------------
     1. 空间常量（锥形树体）
  --------------------------------------------------------------- */
  const BASE_Y = 0.18;   // 底座高度
  const TREE_H = 7.15;   // 树高
  const BASE_R = 3.28;   // 底部半径
  const TURNS = 6.5;     // 螺旋圈数

  // 七层，共 64 颗
  const ORB_TIERS = [
    { h: 0.075, n: 15, s: 1.20 },
    { h: 0.200, n: 13, s: 1.14 },
    { h: 0.325, n: 11, s: 1.08 },
    { h: 0.450, n: 9,  s: 1.02 },
    { h: 0.575, n: 7,  s: 0.96 },
    { h: 0.700, n: 5,  s: 0.90 },
    { h: 0.815, n: 4,  s: 0.84 }
  ];

  // 锥面上任意高度 h(0~1) 的位置
  function conePoint(h, theta, mulR) {
    const y = BASE_Y + h * TREE_H;
    const r = BASE_R * Math.pow(1 - h, 0.88) * (mulR === undefined ? 1 : mulR);
    return new THREE.Vector3(Math.sin(theta) * r, y, Math.cos(theta) * r);
  }
  // 螺旋线取点
  function spiralPoint(h, phase) {
    return conePoint(h, h * TURNS * TAU + phase, 1);
  }

  /* ---------------------------------------------------------------
     1b. 形态：同一套「松针 + 八音窍」可以摆成四种样子
         u = 沿形体的参数，v = 绕轴的角，r = 0(中轴)~1(外缘)
  --------------------------------------------------------------- */
  const SHAPES = ['tree', 'ring', 'spiral', 'ball'];
  const SHAPE_LABEL = { tree: '塔形', ring: '圆环', spiral: '螺旋', ball: '球体' };
  let shapeMode = 'tree';

  const _sp = new THREE.Vector3();
  function shapePoint(u, v, r, out) {
    out = out || _sp;
    if (shapeMode === 'tree') {
      const R = BASE_R * Math.pow(1 - u, 0.88) * r;
      return out.set(Math.sin(v) * R, BASE_Y + u * TREE_H, Math.cos(v) * R);
    }
    if (shapeMode === 'ring') {
      // 竖立的花环：大圆在 XY 平面，管截面绕大圆走
      const Rr = 3.30, rt = 0.90, y0 = BASE_Y + 4.10;
      const a = u * TAU, rr = rt * r;
      const cx = Math.cos(a), cy = Math.sin(a);
      return out.set(
        cx * (Rr + Math.cos(v) * rr),
        y0 + cy * (Rr + Math.cos(v) * rr),
        Math.sin(v) * rr
      );
    }
    if (shapeMode === 'spiral') {
      const turns = 2.6;
      const a = v + u * turns * TAU;
      const Rr = 2.55 * (1 - u * 0.30);
      return out.set(Math.cos(a) * Rr, BASE_Y + 0.55 + u * 6.1, Math.sin(a) * Rr);
    }
    // ball
    const phi = u * Math.PI, th = v;
    const Rr = 2.50 * (0.30 + 0.70 * r);
    return out.set(
      Math.sin(phi) * Math.cos(th) * Rr,
      BASE_Y + 4.2 + Math.cos(phi) * Rr,
      Math.sin(phi) * Math.sin(th) * Rr
    );
  }

  // 一颗球该挂在哪（k = 第几颗，n = 总数）
  function orbSite(k, n, out) {
    out = out || new THREE.Vector3();
    if (shapeMode === 'tree') {
      let idx = 0, ti = 0;
      while (ti < ORB_TIERS.length - 1 && k >= idx + ORB_TIERS[ti].n) {
        idx += ORB_TIERS[ti].n; ti++;
      }
      const tier = ORB_TIERS[ti];
      const i = k - idx;
      const theta = (i / tier.n) * TAU + ti * 0.62 + 0.3 + rand(-0.22, 0.22);
      const coneR = BASE_R * Math.pow(1 - tier.h, 0.88) + 0.10 + rand(-0.26, 0.34);
      return out.set(Math.sin(theta) * coneR, BASE_Y + tier.h * TREE_H + 0.30, Math.cos(theta) * coneR);
    }
    const u = (k + 0.5) / n;
    if (shapeMode === 'ring') {
      // 绕着花环走两圈：前一圈、后一圈，角度错开半个身位
      const idx = Math.floor(k / 2), cnt = Math.ceil(n / 2);
      const a = (idx + 0.5) / cnt;
      const side = (k % 2 === 0) ? 1 : -1;
      return shapePoint(a, side * Math.PI * 0.5, 0.55, out);
    }
    if (shapeMode === 'spiral') {
      return shapePoint(u, 0, 1, out);
    }
    // ball：斐波那契均布
    const yy = 1 - 2 * ((k + 0.5) / n);
    const rr = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = k * Math.PI * (3 - Math.sqrt(5));
    out.set(Math.cos(th) * rr * 2.50, BASE_Y + 4.2 + yy * 2.50, Math.sin(th) * rr * 2.50);
    return out;
  }

  /* ---------------------------------------------------------------
     2. 配色（4 套）
  --------------------------------------------------------------- */
  const PALETTES = [
    {
      name: '松烟香槟',
      skyTop: '#04070a', skyMid: '#0c1516', fog: '#0b1414',
      auroraA: '#e6cfa3', auroraB: '#356e5e', auroraC: '#c7876d',
      foliage: ['#0e2c22', '#255542', '#5b8f76'],
      sparkle: '#f2dcae',
      orbs: ['#f0e2c6', '#b9cdc1', '#c8843f', '#8d2f3e', '#5d7c94', '#25604f'],
      ribbon: ['#ebd4a7', '#8cb5a6'],
      star: '#fff6df', starEmi: '#e0b877',
      floor: '#050a0b', floorGlow: '#e6cfa3',
      envTop: '#f7efe1', envSide: '#8fb3a4',
      swatch: ['#102e26', '#356e5e', '#e6cfa3', '#b84a58']
    },
    {
      name: '月白钛金',
      skyTop: '#06070b', skyMid: '#10141d', fog: '#0e1219',
      auroraA: '#e5d5bc', auroraB: '#62738a', auroraC: '#a88d9c',
      foliage: ['#0d1a24', '#26404f', '#7d95a6'],
      sparkle: '#f6efe2',
      orbs: ['#f8f4ea', '#e0e7ee', '#aab8c6', '#8b98a6', '#c9a06a', '#6f7f92'],
      ribbon: ['#e5d5bc', '#9db4c7'],
      star: '#ffffff', starEmi: '#cfd8e6',
      floor: '#05070a', floorGlow: '#dfe7ee',
      envTop: '#ffffff', envSide: '#a9bccd',
      swatch: ['#1b2c3a', '#7d95a6', '#e5d5bc', '#c9a06a']
    },
    {
      name: '勃艮第鎏金',
      skyTop: '#0b0507', skyMid: '#1a0c11', fog: '#170a10',
      auroraA: '#e3c38d', auroraB: '#8a2d42', auroraC: '#c47d62',
      foliage: ['#260d12', '#4e1e27', '#8b3a42'],
      sparkle: '#f4d79b',
      orbs: ['#f2dfbf', '#d9b273', '#a8443f', '#7c1f2c', '#4a2a2f', '#e9cfa6'],
      ribbon: ['#e3c38d', '#c47d62'],
      star: '#fff2d0', starEmi: '#e0b060',
      floor: '#0a0406', floorGlow: '#e3c38d',
      envTop: '#fdf1de', envSide: '#b8785f',
      swatch: ['#4e1e27', '#8a2d42', '#e3c38d', '#c47d62']
    },
    {
      name: '极夜青瓷',
      skyTop: '#03080a', skyMid: '#0a1a1c', fog: '#081719',
      auroraA: '#bfe3d8', auroraB: '#256b6b', auroraC: '#7fb7a8',
      foliage: ['#051f1d', '#114341', '#2f7d74'],
      sparkle: '#d9f2e6',
      orbs: ['#e9f4ed', '#bcd9cf', '#7fb2a5', '#3f7f79', '#cfa96b', '#1f4f4c'],
      ribbon: ['#bfe3d8', '#7fb7a8'],
      star: '#f2fffa', starEmi: '#a8e0cf',
      floor: '#03080a', floorGlow: '#bfe3d8',
      envTop: '#f4fffb', envSide: '#7fb7a8',
      swatch: ['#114341', '#2f7d74', '#bfe3d8', '#cfa96b']
    }
  ];

  const colorSet = (p) => ({
    skyTop: new THREE.Color(p.skyTop),
    skyMid: new THREE.Color(p.skyMid),
    fog: new THREE.Color(p.fog),
    auroraA: new THREE.Color(p.auroraA),
    auroraB: new THREE.Color(p.auroraB),
    auroraC: new THREE.Color(p.auroraC),
    foliage: p.foliage.map((c) => new THREE.Color(c)),
    sparkle: new THREE.Color(p.sparkle),
    orbs: p.orbs.map((c) => new THREE.Color(c)),
    ribbon: p.ribbon.map((c) => new THREE.Color(c)),
    star: new THREE.Color(p.star),
    starEmi: new THREE.Color(p.starEmi),
    floor: new THREE.Color(p.floor),
    floorGlow: new THREE.Color(p.floorGlow)
  });

  let paletteIdx = 0;
  const curPal = colorSet(PALETTES[0]);
  const dstPal = colorSet(PALETTES[0]);

  /* ---------------------------------------------------------------
     3. 渲染器 / 场景 / 相机
  --------------------------------------------------------------- */
  const canvas = document.getElementById('stage');
  // 手机 / 小屏走"轻量版"：粒子砍半、像素比封顶，帧率才稳
  const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches;
  const LITE = IS_TOUCH || Math.min(window.innerWidth, window.innerHeight) < 720;
  // ?preserve=1 仅为无头截图/调试保留绘制缓冲
  const PRESERVE = /[?&]preserve=1/.test(location.search);
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
    preserveDrawingBuffer: PRESERVE
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LITE ? 1.6 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(new THREE.Color(curPal.fog), 0.0175);

  const FOV = 42;
  const camera = new THREE.PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.1, 160);
  camera.position.set(0, 3.6, 12.4);

  /* ---------------------------------------------------------------
     4. 环境贴图（给釉面球体做高光反射）
  --------------------------------------------------------------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let envRT = null;

  function makeEnvTexture(p) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');

    const lg = g.createLinearGradient(0, 0, 0, 256);
    lg.addColorStop(0, p.envTop);
    lg.addColorStop(0.42, p.skyMid);
    lg.addColorStop(1, '#030507');
    g.fillStyle = lg;
    g.fillRect(0, 0, 512, 256);

    const blob = (x, y, r, col, a) => {
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = a;
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.globalAlpha = 1;
    };
    blob(140, 60, 130, '#ffffff', 0.55);
    blob(370, 84, 150, p.envSide, 0.55);
    blob(256, 190, 170, p.auroraC, 0.3);

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function applyEnv(p) {
    const src = makeEnvTexture(p);
    const rt = pmrem.fromEquirectangular(src);
    if (envRT) envRT.dispose();
    envRT = rt;
    scene.environment = rt.texture;
    src.dispose();
  }
  applyEnv(PALETTES[0]);

  /* ---------------------------------------------------------------
     5. 灯光
  --------------------------------------------------------------- */
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0x18202e, 0.55));

  const keyLight = new THREE.DirectionalLight(0xfff4de, 0.95);
  keyLight.position.set(5.8, 10.2, 7.8);
  scene.add(keyLight);

  const rimLeft = new THREE.PointLight(0xa8d3c4, 1.1, 22);
  rimLeft.position.set(-6.4, 5.2, -4.2);
  scene.add(rimLeft);

  const rimRight = new THREE.PointLight(0xe6cfa3, 1.0, 22);
  rimRight.position.set(6.2, 4.4, -5.0);
  scene.add(rimRight);

  const coreLight = new THREE.PointLight(0xffdf9d, 1.6, 12);
  coreLight.position.set(0, 3.4, 0);
  scene.add(coreLight);

  /* ---------------------------------------------------------------
     6. 极光天幕
  --------------------------------------------------------------- */
  const skyUniforms = {
    uTime: { value: 0 },
    uTop: { value: new THREE.Color(curPal.skyTop) },
    uMid: { value: new THREE.Color(curPal.skyMid) },
    uA1: { value: new THREE.Color(curPal.auroraA) },
    uA2: { value: new THREE.Color(curPal.auroraB) },
    uA3: { value: new THREE.Color(curPal.auroraC) }
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      uniform vec3 uTop, uMid, uA1, uA2, uA3;
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;

        vec3 col = mix(uMid, uTop, smoothstep(0.0, 0.92, y));
        col = mix(col, uMid * 0.42, smoothstep(0.0, -0.4, y));

        float ang = atan(d.z, d.x);
        float b1 = sin(ang * 3.1 + y * 7.4 + uTime * 0.13) * 0.5 + 0.5;
        float b2 = sin(ang * 5.3 - y * 4.2 - uTime * 0.09) * 0.5 + 0.5;
        float mask = smoothstep(-0.06, 0.55, y) * smoothstep(0.98, 0.22, y);

        col += uA1 * pow(b1, 3.0) * mask * 0.085;
        col += uA2 * pow(b2, 4.0) * mask * 0.115;

        float hz = exp(-abs(y) * 8.5);
        col += uA3 * hz * 0.16 + uA1 * exp(-abs(y - 0.13) * 13.0) * 0.07;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(66, 48, 32), skyMat);
  scene.add(skyDome);

  /* ---------------------------------------------------------------
     7. 镜面湖（半透明地板 + 倒影靠 treeGroup 的镜像克隆）
  --------------------------------------------------------------- */
  const RIPPLES = 4;
  const rippleData = [];
  for (let i = 0; i < RIPPLES; i++) rippleData.push(new THREE.Vector4(0, 0, -99, 0));

  const floorUniforms = {
    uTime: { value: 0 },
    uBase: { value: new THREE.Color(curPal.floor) },
    uGlow: { value: new THREE.Color(curPal.floorGlow) },
    uRip: { value: rippleData }
  };

  const floorMat = new THREE.ShaderMaterial({
    uniforms: floorUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vPos;
      void main(){
        vPos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      uniform float uTime;
      uniform vec3 uBase, uGlow;
      uniform vec4 uRip[4];
      void main(){
        float r = length(vPos.xz);
        float fade = smoothstep(30.0, 1.2, r);

        vec3 col = uBase * (0.7 + 0.9 * fade);

        float a = atan(vPos.z, vPos.x);
        float rings = sin(r * 2.6 - uTime * 0.55 + sin(a * 3.0) * 1.1);
        col += uGlow * pow(0.5 + 0.5 * rings, 10.0) * 0.05 * fade;

        for (int i = 0; i < 4; i++){
          vec4 rp = uRip[i];
          float age = uTime - rp.z;
          if (rp.w > 0.001 && age > 0.0 && age < 3.0){
            float d = distance(vPos.xz, rp.xy);
            float rad = age * 3.2;
            float band = exp(-pow((d - rad) * 2.4, 2.0));
            col += uGlow * band * exp(-age * 1.7) * rp.w * 0.6;
          }
        }

        float alpha = 0.84 + 0.14 * (1.0 - fade);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(34, 96), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = 0.001;
  floor.renderOrder = -2;
  scene.add(floor);

  function addRipple(x, z, strength) {
    let oldest = 0;
    for (let i = 1; i < RIPPLES; i++) {
      if (rippleData[i].z < rippleData[oldest].z) oldest = i;
    }
    rippleData[oldest].set(x, z, time, strength);
  }

  /* ---------------------------------------------------------------
     8. 树主体（会被镜像克隆一份做倒影）
  --------------------------------------------------------------- */
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd8b077, metalness: 0.9, roughness: 0.3,
    emissive: 0x1a1208, emissiveIntensity: 1
  });

  /* 8.1 底座 */
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x0a1012, metalness: 0.45, roughness: 0.55,
    envMapIntensity: 0.5, emissive: 0x0c1214, emissiveIntensity: 1
  });

  const baseOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.84, 0.09, 72), plinthMat);
  treeGroup.add(baseOuter);

  const baseInner = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.28, 0.12, 72), plinthMat);
  baseInner.position.y = 0.11;
  treeGroup.add(baseInner);

  [[1.66, 0.088], [1.13, 0.172]].forEach(([rad, y]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.014, 10, 72), goldMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = y;
    treeGroup.add(ring);
  });

  /* 8.2 可弯曲树干 */
  const trunkGeo = new THREE.CylinderGeometry(0.05, 0.13, TREE_H * 0.9, 14, 26);
  trunkGeo.translate(0, BASE_Y + TREE_H * 0.45, 0);
  const trunkRest = Float32Array.from(trunkGeo.attributes.position.array);

  const trunkMesh = new THREE.Mesh(trunkGeo, new THREE.MeshStandardMaterial({
    color: 0x0a0705, metalness: 0.08, roughness: 0.96, envMapIntensity: 0.2,
    emissive: 0x180f07, emissiveIntensity: 0.18
  }));
  treeGroup.add(trunkMesh);

  /* 8.3 树冠命中体（用于"抓住树身拉弯"） */
  const canopyHit = new THREE.Mesh(
    new THREE.ConeGeometry(BASE_R * 0.94, TREE_H * 0.98, 14),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  canopyHit.position.set(0, BASE_Y + TREE_H * 0.48, 0);
  treeGroup.add(canopyHit);

  /* 8.4 松针粒子系统（两个着色器并行：暗部体积 + 亮部星屑） */
  const bendUniform = { value: new THREE.Vector2(0, 0) };
  const whipUniform = { value: new THREE.Vector2(0, 0) };
  const pointScale = { value: 1 };
  const pixelRatioU = { value: renderer.getPixelRatio() };

  const commonVertHead = `
    attribute float aSize;
    attribute float aTone;
    attribute float aSeed;
    uniform float uTime, uPixelRatio, uPointScale, uSparkle;
    uniform vec2 uBend, uWhip;
    varying float vAlpha;
    varying float vTone;
  `;

  const bendCode = `
    float hb = clamp((p.y - ${BASE_Y.toFixed(2)}) / ${TREE_H.toFixed(2)}, 0.0, 1.25);
    vec2 shift = uBend * pow(hb, 1.5) + uWhip * pow(hb, 2.55);
    shift *= 1.0 + length(p.xz) * 0.055;
    p.xz += shift;
    p.y -= 0.11 * dot(shift, shift) * hb;
  `;

  function makeFoliage(count, opts) {
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const tone = new Float32Array(count);
    const seed = new Float32Array(count);

    const TIERS = 12;
    function resample() {
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;

      // 分层：让松针成簇下垂，而不是均匀散点
      const rawH = Math.pow(Math.random(), 0.82);
      const tierF = rawH * TIERS;
      const tierIdx = Math.floor(tierF);
      const tierFrac = tierF - tierIdx;
      const h = clamp((tierIdx + Math.pow(tierFrac, 0.74)) / TIERS, 0.004, 0.995);

      const coneR = BASE_R * Math.pow(1 - h, 0.86);
      const lobes = Math.max(5, Math.round(13 - h * 7));
      const ang = Math.random() * TAU;
      const lobeWave = 0.80 + 0.24 * Math.cos(ang * lobes + tierIdx * 1.15);
      const skirt = 1.08 - 0.30 * tierFrac;

      const radial = Math.pow(Math.random(), 0.44);
      const rCap = coneR * 0.97;
      const rDist = Math.min(rCap, coneR * lobeWave * skirt * (opts.aura ? 1.03 + Math.random() * 0.15 : radial));

      // 枝梢自然下垂
      const droop = -Math.pow(radial, 1.85) * 0.24 * (1 - h * 0.55)
                  + Math.pow(radial, 4.0) * 0.055;

      if (shapeMode !== 'tree') {
        // 非塔形：按形态函数撒点（环 / 螺旋 / 球）
        const uu = Math.pow(Math.random(), 0.92);
        const vv = Math.random() * TAU;
        const rr = (shapeMode === 'ball' ? 0.55 + 0.45 * Math.pow(Math.random(), 0.4) : Math.pow(Math.random(), 0.42));
        shapePoint(uu, vv, rr, _sp);
        const j = opts.aura ? 0.05 : 0.14;
        pos[i3] = _sp.x + rand(-j, j);
        pos[i3 + 1] = _sp.y + rand(-j, j);
        pos[i3 + 2] = _sp.z + rand(-j, j);
      } else {
        pos[i3] = Math.cos(ang) * rDist;
        pos[i3 + 1] = Math.max(0.13, BASE_Y + h * TREE_H + droop);
        pos[i3 + 2] = Math.sin(ang) * rDist;
      }

      size[i] = opts.aura ? rand(0.008, 0.026) : rand(0.016, 0.046);
      tone[i] = Math.random();
      seed[i] = Math.random();
    }
    }
    resample();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

    const uni = {
      uTime: { value: 0 },
      uPixelRatio: pixelRatioU,
      uPointScale: pointScale,
      uSparkle: { value: opts.sparkle },
      uBend: bendUniform,
      uWhip: whipUniform,
      uF1: { value: new THREE.Color(curPal.foliage[0]) },
      uF2: { value: new THREE.Color(curPal.foliage[1]) },
      uF3: { value: new THREE.Color(curPal.foliage[2]) },
      uSpark: { value: new THREE.Color(curPal.sparkle) }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: uni,
      transparent: true,
      depthWrite: false,
      blending: opts.aura ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: commonVertHead + `
        varying vec3 vColor;
        uniform vec3 uF1, uF2, uF3, uSpark;
        void main(){
          vec3 p = position;
          ${bendCode}

          // 呼吸 + 螺旋闪烁波
          p.x += sin(uTime * 1.1 + aSeed * 6.0) * 0.022;
          p.y += cos(uTime * 1.32 + aSeed * 4.4) * 0.018;
          p.z += cos(uTime * 1.04 + aSeed * 5.1) * 0.022;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;

          float tw = pow(0.5 + 0.5 * sin(uTime * 2.15 + aSeed * 12.0), 2.0);
          float px = aSize * uPointScale * uPixelRatio * (1.0 / max(0.6, -mv.z));
          gl_PointSize = clamp(px * (0.7 + 0.55 * tw), 0.4, 24.0);

          float hN = clamp((p.y - ${BASE_Y.toFixed(2)}) / ${TREE_H.toFixed(2)}, 0.0, 1.0);
          vec3 c = mix(uF1, uF2, smoothstep(0.0, 0.72, hN));
          c = mix(c, uF3, smoothstep(0.52, 1.0, hN) * 0.9);
          c *= 0.95 + 0.6 * aTone;
          vColor = mix(c, uSpark, pow(aTone, 6.0) * 0.9);

          vAlpha = (0.30 + 0.70 * tw) * (0.45 + 0.55 * uSparkle);
          vTone = aTone;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vTone;
        void main(){
          vec2 uv = gl_PointCoord * 2.0 - 1.0;
          float d = dot(uv, uv);
          if (d > 1.0) discard;
          float a = pow(1.0 - d, 1.7);
          gl_FragColor = vec4(vColor, a * vAlpha);
        }
      `
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.userData.refill = () => {
      resample();
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
      geo.attributes.aTone.needsUpdate = true;
      geo.attributes.aSeed.needsUpdate = true;
    };
    return pts;
  }

  const foliage = makeFoliage(LITE ? 16000 : 34000, { aura: false, sparkle: 0.55 });
  const sparkles = makeFoliage(LITE ? 5200 : 11000, { aura: true, sparkle: 1.0 });
  treeGroup.add(foliage, sparkles);

  /* 8.4b 松枝体积层：一层极暗的雾状锥体，让粒子云有"实体"的厚度 */
  const MASS_H = TREE_H * 0.96;
  const massGeo = new THREE.ConeGeometry(BASE_R * 0.95, MASS_H, 64, 26, true);
  massGeo.translate(0, BASE_Y + MASS_H * 0.5, 0);

  const massUniforms = {
    uBend: bendUniform,
    uWhip: whipUniform,
    uBase: { value: BASE_Y },
    uH: { value: MASS_H },
    uC1: { value: new THREE.Color(curPal.foliage[0]) },
    uC2: { value: new THREE.Color(curPal.foliage[1]) }
  };

  const massMat = new THREE.ShaderMaterial({
    uniforms: massUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying float vH;
      varying float vF;
      uniform vec2 uBend, uWhip;
      uniform float uBase, uH;
      void main(){
        vec3 p = position;
        ${bendCode}
        vH = clamp((position.y - uBase) / uH, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vF = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vH;
      varying float vF;
      uniform vec3 uC1, uC2;
      void main(){
        vec3 c = mix(uC1, uC2, smoothstep(0.0, 0.9, vH)) * 1.15;
        float a = mix(0.06, 0.62, pow(clamp(vF, 0.0, 1.0), 1.35));
        a *= smoothstep(0.0, 0.10, vH) * (1.0 - smoothstep(0.86, 1.0, vH));
        gl_FragColor = vec4(c, a * 0.85);
      }
    `
  });

  const massMesh = new THREE.Mesh(massGeo, massMat);
  massMesh.renderOrder = -1;
  massMesh.frustumCulled = false;
  treeGroup.add(massMesh);

  /* 8.5 三条螺旋缎带 */
  const ribbonUniforms = {
    uTime: { value: 0 },
    uBend: bendUniform,
    uWhip: whipUniform,
    uA: { value: new THREE.Color(curPal.ribbon[0]) },
    uB: { value: new THREE.Color(curPal.ribbon[1]) }
  };

  function makeRibbon(phase, radMul, tubeR) {
    const pts = [];
    for (let i = 0; i <= 220; i++) {
      const h = (i / 220) * 0.94;
      pts.push(spiralPoint(h, phase).multiplyScalar(1));
    }
    // 半径微调
    pts.forEach((p) => { p.x *= radMul; p.z *= radMul; });

    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 240, tubeR, 8, false);

    const mat = new THREE.ShaderMaterial({
      uniforms: ribbonUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        uniform vec2 uBend, uWhip;
        void main(){
          vec3 p = position;
          ${bendCode}
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uA, uB;
        void main(){
          float flow = pow(0.5 + 0.5 * sin(vUv.x * 34.0 - uTime * 1.8), 3.0);
          float core = sin(vUv.y * 3.14159);
          vec3 col = mix(uA * 0.45, uB * 0.85, flow * 0.85 + 0.1);
          float a = (0.05 + 0.38 * flow) * (0.25 + 0.75 * core);
          gl_FragColor = vec4(col * a, a * 0.85);
        }
      `
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  const ribbonGroup = new THREE.Group();
  ribbonGroup.add(
    makeRibbon(0, 0.93, 0.012),
    makeRibbon(TAU / 3, 0.92, 0.010),
    makeRibbon((TAU * 2) / 3, 0.91, 0.008)
  );
  treeGroup.add(ribbonGroup);

  /* 8.6 光织纹理（点精灵贴图） */
  function makeGlowTexture(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.22, 'rgba(255,255,255,0.62)');
    rg.addColorStop(0.55, 'rgba(255,255,255,0.14)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }
  const glowTex = makeGlowTexture(128);

  /* 8.7 320 颗螺旋小珠 */
  const PEARL_COUNT = 320;
  const pearlPos = new Float32Array(PEARL_COUNT * 3);
  const pearlSeed = new Float32Array(PEARL_COUNT);
  for (let i = 0; i < PEARL_COUNT; i++) {
    const strand = i % 3;
    const h = (i / PEARL_COUNT) * 0.93;
    const p = spiralPoint(h, (strand * TAU) / 3).multiplyScalar(1.03);
    pearlPos[i * 3] = p.x;
    pearlPos[i * 3 + 1] = p.y;
    pearlPos[i * 3 + 2] = p.z;
    pearlSeed[i] = Math.random();
  }
  const pearlGeo = new THREE.BufferGeometry();
  pearlGeo.setAttribute('position', new THREE.BufferAttribute(pearlPos, 3));
  pearlGeo.setAttribute('aSeed', new THREE.BufferAttribute(pearlSeed, 1));

  const pearlUniforms = {
    uTime: { value: 0 },
    uPixelRatio: pixelRatioU,
    uPointScale: pointScale,
    uBend: bendUniform,
    uWhip: whipUniform,
    uColor: { value: new THREE.Color(curPal.ribbon[0]) },
    uTex: { value: glowTex }
  };

  const pearlMat = new THREE.ShaderMaterial({
    uniforms: pearlUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime, uPixelRatio, uPointScale;
      uniform vec2 uBend, uWhip;
      varying float vA;
      void main(){
        vec3 p = position;
        ${bendCode}
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float tw = 0.5 + 0.5 * sin(uTime * 2.6 + aSeed * 18.0);
        float size = 0.052 * (0.7 + 0.5 * tw);
        gl_PointSize = clamp(size * uPointScale * uPixelRatio * (1.0 / max(0.6, -mv.z)), 0.5, 40.0);
        vA = 0.35 + 0.65 * tw;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform vec3 uColor;
      varying float vA;
      void main(){
        vec4 t = texture2D(uTex, gl_PointCoord);
        vec3 col = mix(uColor, vec3(1.0), 0.35);
        gl_FragColor = vec4(col * t.rgb, t.a * vA);
      }
    `
  });

  const pearls = new THREE.Points(pearlGeo, pearlMat);
  pearls.frustumCulled = false;
  treeGroup.add(pearls);

  /* 8.8 星顶 */
  const starGroup = new THREE.Group();
  let starY = BASE_Y + TREE_H + 0.42;
  starGroup.position.set(0, starY, 0);
  treeGroup.add(starGroup);

  const starMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(curPal.star),
    emissive: new THREE.Color(curPal.starEmi),
    emissiveIntensity: 0.55,
    metalness: 0.62,
    roughness: 0.2
  });

  const starA = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), starMat);
  starA.scale.set(0.9, 1.45, 0.5);
  const starB = new THREE.Mesh(new THREE.OctahedronGeometry(0.29, 0), starMat);
  starB.scale.set(1.4, 0.7, 0.46);
  const starC = new THREE.Mesh(new THREE.OctahedronGeometry(0.23, 0), starMat);
  starC.rotation.z = Math.PI * 0.25;
  starC.scale.set(0.95, 0.95, 0.4);
  starGroup.add(starA, starB, starC);

  const haloMat = new THREE.SpriteMaterial({
    map: glowTex, color: new THREE.Color(curPal.starEmi),
    transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(1.15, 1.15, 1);
  starGroup.add(halo);

  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.006, 8, 64), goldMat);
  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.005, 8, 56), goldMat);
  ringInner.rotation.x = Math.PI * 0.32;
  starGroup.add(ringOuter, ringInner);

  /* 8.9 浮尘 */
  const MOTE_COUNT = 420;
  const motePos = new Float32Array(MOTE_COUNT * 3);
  const moteSeed = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i++) {
    const a = Math.random() * TAU;
    const r = 1.4 + Math.pow(Math.random(), 0.6) * 9.5;
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = rand(0.2, 9.5);
    motePos[i * 3 + 2] = Math.sin(a) * r;
    moteSeed[i] = Math.random();
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 1));

  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: pixelRatioU,
      uPointScale: pointScale,
      uColor: { value: new THREE.Color(curPal.auroraA) },
      uTex: { value: glowTex }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime, uPixelRatio, uPointScale;
      varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.08 + aSeed * 0.12), 10.0);
        p.x += sin(uTime * 0.4 + aSeed * 9.0) * 0.35;
        p.z += cos(uTime * 0.33 + aSeed * 7.0) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = pow(0.5 + 0.5 * sin(uTime * 1.4 + aSeed * 20.0), 2.0);
        gl_PointSize = clamp(0.05 * uPointScale * uPixelRatio * (1.0 / max(0.6, -mv.z)), 0.4, 20.0);
        vA = 0.10 + 0.55 * tw;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform vec3 uColor;
      varying float vA;
      void main(){
        vec4 t = texture2D(uTex, gl_PointCoord);
        gl_FragColor = vec4(uColor * t.rgb, t.a * vA);
      }
    `
  });

  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);

/* ---------------------------------------------------------------
     9. 64 颗「八音窍」—— 燕云十六声里那枚自鸣的石窍
       做法：球面 → 每个孔压出漏斗状凹窝 → 删掉孔口内的三角面。
       孔是真几何，带厚而圆润的孔沿；球面双面渲染，
       所以透过孔能看到球对侧的内壁，整颗是空心石窍。
       参照：游戏内道具图 / 官方礼盒图 / 玩家 3D 打印与手作摆件。
  --------------------------------------------------------------- */
  const aoTime = { value: 0 };
  const aoBase = { value: new THREE.Color('#f4eef0') };   // 石胎奶白
  const aoTint = { value: new THREE.Color('#dcc9e6') };   // 虹彩偏色（跟色板走）
  const aoInner = { value: new THREE.Color('#6b5876') };  // 腔体暗部（不纯黑，石头是透的）

  // —— 孔窍布局：8~10 个大窍均布球面（实物就是一颗"多孔的石头球"）
  //    孔口大、孔沿厚而圆润，孔与孔之间留着有肉的筋
  function makeAoyaoHoles() {
    const N = 8 + ((Math.random() * 3) | 0);
    const golden = Math.PI * (3 - Math.sqrt(5));
    const rotY = rand(0, Math.PI * 2);
    const axes = [];
    for (let i = 0; i < N; i++) {
      const y = 1 - ((i + 0.5) / N) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * golden + rotY;
      axes.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize());
    }
    const sizes = axes.map((_, i) => (i < 2 ? rand(0.300, 0.330) : rand(0.245, 0.300)));

    // 轻微抖动后互相排斥，保证孔沿不叠在一起
    for (const a of axes) {
      a.x += rand(-0.09, 0.09);
      a.y += rand(-0.09, 0.09);
      a.z += rand(-0.09, 0.09);
      a.normalize();
    }
    const tmp = new THREE.Vector3();
    for (let it = 0; it < 30; it++) {
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const need = sizes[i] + sizes[j] + 0.075;
          const ang = axes[i].angleTo(axes[j]);
          if (ang >= need) continue;
          tmp.crossVectors(axes[i], axes[j]);
          if (tmp.lengthSq() < 1e-9) continue;
          tmp.normalize();
          const push = (need - ang) * 0.5;
          axes[i].applyAxisAngle(tmp, -push).normalize();
          axes[j].applyAxisAngle(tmp, push).normalize();
        }
      }
    }

    return axes.map((axis, i) => {
      const open = sizes[i];
      const gap = 0.028;
      return { axis, open, socket: open + gap, depth: 0.030 + (open - 0.24) * 0.10 };
    });
  }

  // —— 生成一颗八音窍：石球 → 每个孔压出凹窝 + 外圈隆起 → 带一份"未变形方向"aDir
  const AO_SQUASH = 0.88;   // 上下略压（实物接近正球，只微微扁）

  function makeAoyaoGeometry(holes) {
    const g = new THREE.SphereGeometry(0.5, 96, 64);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const seed = rand(0, 100);
    const dirs = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      n.copy(v).normalize();
      dirs[i * 3] = n.x; dirs[i * 3 + 1] = n.y; dirs[i * 3 + 2] = n.z;

      // 石胎极轻的起伏（孔沿的圆润完全交给着色器做，几何保持光球才不会出现锯齿缺口）
      const lump = 0.006 * Math.sin(n.x * 7.3 + seed) * Math.sin(n.y * 6.1 + 1.7)
                 + 0.003 * Math.sin(n.z * 8.9 + 0.6);
      v.addScaledVector(n, lump);

      v.y *= AO_SQUASH;               // 压扁成珠
      v.x *= 1.02; v.z *= 1.00;
      pos.setXYZ(i, v.x, v.y, v.z);
    }

    g.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
    g.computeVertexNormals();
    if (g.attributes.uv) g.deleteAttribute('uv');
    g.computeBoundingSphere();
    return g;
  }

  // —— 珠光石胎材质（每颗球一份，孔位不同；着色器只编译一次）
  function makeAoyaoMaterial(holes) {
    const uHoles = [];
    for (let i = 0; i < 12; i++) uHoles.push(new THREE.Vector4(0, 1, 0, 2.0));
    for (let i = 0; i < holes.length && i < 12; i++) {
      const h = holes[i];
      uHoles[i].set(h.axis.x, h.axis.y, h.axis.z, Math.cos(h.open));
    }

    // 每颗球一点点色调差：有的偏粉、有的偏青紫，避免一眼看出是同一个模型
    const hs = rand(-1, 1);
    const hue = new THREE.Color(
      1.0 + 0.030 * hs,
      1.0 - 0.014 * Math.abs(hs),
      1.0 - 0.036 * hs
    );

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: aoTime,
        uBase: aoBase,
        uTint: aoTint,
        uInner: aoInner,
        uHue: { value: hue },
        uHoles: { value: uHoles }
      },
      side: THREE.DoubleSide,
      vertexShader: `
        attribute float aSeed;
        attribute vec3 aDir;
        varying vec3 vDir;
        varying vec3 vLp;
        varying vec3 vN;
        varying vec3 vV;
        varying float vSeed;
        void main(){
          vDir = aDir;                 // 未变形的球面方向，用来切正圆孔
          vLp = position;
          vSeed = aSeed;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uBase, uTint, uInner, uHue;
        uniform vec4 uHoles[12];
        uniform float uTime;
        varying vec3 vDir;
        varying vec3 vLp;
        varying vec3 vN;
        varying vec3 vV;
        varying float vSeed;

        // 石面上那道"水波状"的雕刻纹（实物孔与孔之间都是一圈圈流动的刻线）
        float carve(vec3 d){
          vec3 w = d + 0.55 * vec3(
              sin(d.y * 3.7 + vSeed) * sin(d.z * 2.9 + 1.1),
              sin(d.z * 4.1 + vSeed * 1.4) * sin(d.x * 3.4 + 2.2),
              sin(d.x * 3.9 + vSeed * 0.8) * sin(d.y * 3.6 + 0.6));
          return sin(w.x * 9.0 + w.y * 7.6 + w.z * 6.2) * 0.58
               + sin(w.y * 15.0 - w.z * 12.5 + 2.1) * 0.22
               + sin(w.z * 31.0 + w.x * 25.0 + 0.7) * 0.13
               + sin(w.x * 47.0 - w.y * 41.0 + vSeed) * 0.030;
        }

        // 石粒：细到远看是一层哑光颗粒，不是塑料面
        float grain(vec3 d){
          vec3 g = floor(d * 220.0) + vSeed * 7.0;
          return fract(sin(dot(g, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        }

        void main(){
          vec3 dir = normalize(vDir);

          // —— 孔口：按球面方向切正圆（几何是光球，所以孔一定圆）
          vec3 nearAx = vec3(0.0, 1.0, 0.0);
          float nearU = 9.0;          // 最近孔的角度 / 该孔张角
          float edge  = 0.0;
          for (int i = 0; i < 12; i++){
            vec4 H = uHoles[i];
            if (H.w > 1.5) continue;                       // 空槽
            float c = dot(dir, H.xyz);
            if (c > H.w) discard;                          // 孔里：不打这颗像素
            float openI = acos(clamp(H.w, -1.0, 1.0));
            float u = acos(clamp(c, -1.0, 1.0)) / max(openI, 0.001);
            if (u < nearU){ nearU = u; nearAx = H.xyz; }
            edge = max(edge, smoothstep(1.10, 1.005, u));   // 孔沿最里那一圈
          }

          vec3 N = normalize(vN);
          vec3 V = normalize(vV);
          bool front = gl_FrontFacing;
          if (!front) N = -N;

          // 孔沿：法线朝孔轴卷进去，看起来才是一圈厚而圆润的唇
          float lipT = smoothstep(1.55, 1.00, nearU);
          N = normalize(N + nearAx * lipT * 0.42);

          // 雕刻纹的便宜凹凸：沿切向取两次差分扰动法线
          vec3 t1 = normalize(cross(dir, vec3(0.0, 1.0, 0.001)));
          vec3 t2 = normalize(cross(dir, t1));
          float e = 0.035;
          float c0 = carve(dir);
          float c1 = carve(normalize(dir + t1 * e));
          float c2 = carve(normalize(dir + t2 * e));
          vec2 gr = vec2(c1 - c0, c2 - c0) / e;
          N = normalize(N - (t1 * gr.x + t2 * gr.y) * 0.020);
          float rise = smoothstep(-0.55, 0.55, c0);      // 0 = 刻沟，1 = 石脊

          vec3 L  = normalize(vec3(0.34, 0.86, 0.38));
          vec3 L2 = normalize(vec3(-0.60, -0.28, 0.74));

          float diff  = max(dot(N, L), 0.0);
          float diff2 = max(dot(N, L2), 0.0);
          float ndv   = clamp(dot(N, V), 0.0, 1.0);
          float fres  = pow(1.0 - ndv, 2.2);

          // —— 螺钿珍珠母：相位 = 视角 + 流动场 + 刻纹，颜色会随角度走，不是死板的色块
          float flow = sin(dir.x * 3.4 + vSeed) * sin(dir.y * 2.9 + vSeed * 1.3)
                     + sin(dir.z * 3.1 - 0.7) * 0.8;
          float phase = fres * 1.25 + (1.0 - ndv) * 0.55 + flow * 0.26 + vSeed * 0.15;
          vec3 nacre = 0.5 + 0.5 * cos(6.28318 * (phase + vec3(0.0, 0.30, 0.60)));
          nacre = mix(vec3(0.968, 0.955, 0.980), nacre, 0.38);   // 压成珠光，不是塑料彩虹

          // 石脊偏白亮、刻沟偏冷紫
          vec3 stone = mix(vec3(0.855, 0.825, 0.900), vec3(0.990, 0.972, 1.000), rise);
          stone = mix(stone, nacre, 0.44);
          stone = mix(stone, stone * uTint * 1.16, 0.22);

          // 大块的胎色斑：粉、青、淡金，像玉石里沁进去的色，不是满屏彩虹
          float p2 = dot(dir, vec3(0.85, 1.35, 0.62)) * 0.62
                   + sin(dir.x * 2.2 - dir.z * 1.7 + vSeed) * 0.28 + vSeed * 0.6;
          vec3 tintP = 0.5 + 0.5 * cos(6.28318 * (p2 + vec3(0.02, 0.34, 0.66)));
          tintP = mix(vec3(1.0), tintP, 0.55);
          stone = mix(stone, stone * tintP * 1.10, 0.34);

          // 石粒 + 极细石纹：近看有颗粒，远看不脏
          float g1 = grain(dir);
          float g2 = grain(dir * 2.31 + 0.37);
          stone *= 0.978 + 0.038 * g1;
          stone *= 0.992 + 0.014 * g2;

          float vein = abs(sin(dir.x * 6.0 + dir.y * 5.0
                       + sin(dir.z * 4.0 + vSeed) * 1.7 + vSeed * 2.0));
          float vline = smoothstep(0.075, 0.0, vein);
          stone = mix(stone, stone * vec3(0.92, 0.900, 0.955), vline * 0.14);

          vec3 col = stone * uBase * uHue * (0.30 + 0.72 * diff + 0.10 * diff2) * 0.94;
          col *= 0.84 + 0.16 * smoothstep(-0.9, 0.9, N.y);
          col *= 1.0 - (1.0 - rise) * 0.05;              // 刻沟里藏一点暗

          // 珠光边缘（珍珠最认这一层）
          col += nacre * fres * 0.30;

          // 环境天光
          vec3 Rv = reflect(-V, N);
          float sky = smoothstep(-0.7, 1.0, Rv.y);
          col += mix(vec3(0.18, 0.19, 0.28), vec3(0.92, 0.93, 1.00), sky) * (0.07 + 0.24 * fres);

          // 抛光高光：一颗紧的 + 一层柔的
          vec3 H = normalize(L + V);
          float sp = max(dot(N, H), 0.0);
          col += vec3(1.0) * pow(sp, 80.0) * 0.74;
          col += nacre * pow(sp, 11.0) * 0.13;

          // 孔沿那一圈是最薄的，光会透出来 —— 珍珠唇的通透感
          col += vec3(1.00, 0.955, 0.975) * lipT * lipT * 0.05;

          if (front){
            col *= mix(0.62, 1.0, smoothstep(1.0, 1.45, nearU));   // 孔口一圈腔影
            col += vec3(1.0) * edge * 0.22 * (0.3 + 0.7 * fres);   // 孔口薄边一线高光
          } else {
            // 内壁也是珠光的，只是被腔体压暗 —— 孔里是湿润的暗紫，不是黑洞
            float rim = smoothstep(0.0, 0.90, fres);
            vec3 cav = uInner * 0.58 + nacre * 0.05;
            col = mix(cav, cav * 1.25 + nacre * 0.38, rim);
            col *= 0.52 + 0.34 * max(dot(-N, L), 0.0);
          }

          col *= 0.86;
          col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
          gl_FragColor = vec4(pow(col, vec3(0.4545)), 1.0);
        }
      `
    });
  }

  // —— 孔沿的厚唇：每个孔口套一圈小圆环，孔才有"厚而圆润的唇"，不然像贴片
  const AO_LIP_TUBE = 0.018;

  function makeAoyaoLips(holes) {
    const R = 0.5, TUBE = AO_LIP_TUBE;
    const SEG_U = 26, SEG_V = 12;
    const pos = [], nor = [], idx = [];
    const up = new THREE.Vector3(1, 0, 0);

    for (const h of holes) {
      const a = h.axis.clone().normalize();
      const theta = h.open;
      const rH = R * Math.sin(theta);
      const c = a.clone().multiplyScalar(R * Math.cos(theta));

      const u = up.clone().cross(a);
      if (u.lengthSq() < 1e-6) u.set(0, 0, 1);
      u.normalize();
      const w = new THREE.Vector3().crossVectors(a, u).normalize();

      const base = pos.length / 3;
      for (let i = 0; i <= SEG_U; i++) {
        const psi = (i / SEG_U) * TAU;
        const dirR = u.clone().multiplyScalar(Math.cos(psi)).addScaledVector(w, Math.sin(psi));
        for (let j = 0; j <= SEG_V; j++) {
          const phi = (j / SEG_V) * TAU;
          const rr = rH - 0.006 + TUBE * Math.cos(phi);
          const p = c.clone().addScaledVector(dirR, rr).addScaledVector(a, TUBE * Math.sin(phi));
          const n = dirR.clone().multiplyScalar(Math.cos(phi)).addScaledVector(a, Math.sin(phi));
          p.y *= AO_SQUASH;
          n.y /= AO_SQUASH;
          n.normalize();
          pos.push(p.x, p.y, p.z);
          nor.push(n.x, n.y, n.z);
        }
      }
      for (let i = 0; i < SEG_U; i++) {
        for (let j = 0; j < SEG_V; j++) {
          const a0 = base + i * (SEG_V + 1) + j;
          const b0 = base + (i + 1) * (SEG_V + 1) + j;
          idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
        }
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  // 孔唇材质：和石胎同一套珠光，但更亮更润（唇薄、透光）
  function makeAoyaoLipMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { uBase: aoBase, uInner: aoInner },
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vN;
        varying vec3 vV;
        varying vec3 vP;
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          vP = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uBase, uInner;
        varying vec3 vN;
        varying vec3 vV;
        varying vec3 vP;
        void main(){
          vec3 N = normalize(vN);
          vec3 V = normalize(vV);
          if (!gl_FrontFacing) N = -N;
          float ndv = clamp(dot(N, V), 0.0, 1.0);
          float fres = pow(1.0 - ndv, 2.0);

          vec3 L  = normalize(vec3(0.34, 0.86, 0.38));
          vec3 H  = normalize(L + V);
          float diff = max(dot(N, L), 0.0);
          float sp = max(dot(N, H), 0.0);

          vec3 nacre = 0.5 + 0.5 * cos(6.28318 * (fres * 1.35 + ndv * 0.30 + vP.y * 2.2 + vec3(0.0, 0.30, 0.60)));
          nacre = mix(vec3(0.958, 0.946, 0.972), nacre, 0.24);

          vec3 col = nacre * uBase * 0.58 * (0.42 + 0.64 * diff);
          col += nacre * fres * 0.10;
          col += vec3(1.0) * pow(sp, 70.0) * 0.16;
          // 唇内侧（朝孔里那面）压暗，让孔显得深
          col *= mix(0.42, 1.0, smoothstep(-0.45, 0.55, ndv));

          col *= 0.94;
          col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
          gl_FragColor = vec4(pow(col, vec3(0.4545)), 1.0);
        }
      `
    });
  }

  // —— 孔壁：每个孔插一段短管，孔就有了真的厚度（这是"钻孔"和"贴片"的区别）
  function makeAoyaoRings(holes) {
    const seg = 26;
    const pos = [], nor = [], at = [], idx = [];
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();

    for (const h of holes) {
      const r = Math.max(0.02, (0.5 * Math.sin(h.open) - AO_LIP_TUBE + 0.002)) * 0.995;
      const yOut = 0.5 * Math.cos(h.open);
      const depth = 0.15;
      q.setFromUnitVectors(up, h.axis.clone().normalize());
      const base = pos.length / 3;

      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        // 里端（深）
        v.set(cx, yOut - depth, cz).applyQuaternion(q);
        pos.push(v.x * 1.02, v.y * AO_SQUASH, v.z);
        nor.push(0, 1, 0); at.push(0);
        // 外端（孔口）
        v.set(cx, yOut, cz).applyQuaternion(q);
        pos.push(v.x * 1.02, v.y * AO_SQUASH, v.z);
        nor.push(0, 1, 0); at.push(1);
      }
      for (let i = 0; i < seg; i++) {
        const a = base + i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
    g.setIndex(idx);
    return g;
  }

  // 孔壁材质：孔口偏亮、往里迅速变暗 —— 一眼就是"钻进去"的
  const aoHoleMat = new THREE.ShaderMaterial({
    uniforms: {
      uDeep: { value: new THREE.Color('#0b0910') },
      uMouth: { value: new THREE.Color('#2c2634') }
    },
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aT;
      varying float vT;
      varying vec3 vP;
      void main(){
        vT = aT;
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uDeep, uMouth;
      varying float vT;
      varying vec3 vP;
      void main(){
        float t = clamp(vT, 0.0, 1.0);
        vec3 c = mix(uDeep, uMouth, pow(t, 1.7));
        // 孔壁上也有釉一般的虹彩，随圆周角缓慢变
        float ang = atan(vP.z, vP.x);
        vec3 iri = 0.5 + 0.5 * cos(6.28318 * (ang * 0.16 + t * 0.30 + vec3(0.0, 0.33, 0.66)));
        c = mix(c, c * 1.25 + iri * 0.055, 0.55);
        c += vec3(1.0, 0.97, 0.99) * pow(t, 9.0) * 0.10;   // 孔口薄唇透光
        gl_FragColor = vec4(pow(c, vec3(0.4545)), 1.0);
      }
    `
  });

  const capGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.05, 12);
  const threadGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.20, 6);
  const aoLipMat = makeAoyaoLipMaterial();

  const orbs = [];
  const orbMeshes = [];

  function buildOrbs() {
    const total = ORB_TIERS.reduce((a, t) => a + t.n, 0);
    const site = new THREE.Vector3();

    for (let k = 0; k < total; k++) {
      // 塔形按层给大小，其它形态随机一点
      let sMul = 1;
      if (shapeMode === 'tree') {
        let idx = 0, ti = 0;
        while (ti < ORB_TIERS.length - 1 && k >= idx + ORB_TIERS[ti].n) { idx += ORB_TIERS[ti].n; ti++; }
        sMul = ORB_TIERS[ti].s;
      } else {
        sMul = rand(0.76, 0.96);
      }

      orbSite(k, total, site);
      const rest = site.clone();

      const holder = new THREE.Group();
      holder.position.copy(rest);

      const holes = makeAoyaoHoles();
      const body = new THREE.Mesh(makeAoyaoGeometry(holes), makeAoyaoMaterial(holes));
      const scale = 0.57 * sMul;
      body.scale.setScalar(scale);
      body.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));

      // 孔壁（真厚度）
      const rings = new THREE.Mesh(makeAoyaoRings(holes), aoHoleMat);
      body.add(rings);

      // 孔沿厚唇（这一圈圆环是"手工雕出来的石窍"和"贴片塑料球"的分界线）
      const lips = new THREE.Mesh(makeAoyaoLips(holes), aoLipMat);
      body.add(lips);

      // 顶部金盖 + 吊线
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.y = scale * 0.5 * AO_SQUASH + 0.025;
      const thread = new THREE.Mesh(threadGeo, goldMat);
      thread.position.y = scale * 0.5 * AO_SQUASH + 0.12;

      holder.add(body, cap, thread);
      treeGroup.add(holder);

      const orb = {
        holder, body, cap, thread,
        hNorm: 0.5,
        rest: rest.clone(),
        target: rest.clone(),
        scale,
        phase: Math.random() * TAU,
        jiggle: 0, jiggleVel: 0,
        spin: rand(-0.26, 0.26),
        grow: 1
      };
      body.userData.orbIdx = orbs.length;
      orbs.push(orb);
      orbMeshes.push(body);
    }
  }

  // —— 排斥松弛：给一组点 + 半径，互相推开到不重叠
  function relaxPoints(pts, radii, iters) {
    const d = new THREE.Vector3();
    for (let it = 0; it < (iters || 90); it++) {
      let hit = 0;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const need = (radii[i] + radii[j]) * 1.20 + 0.09;
          d.subVectors(pts[j], pts[i]);
          const len = d.length();
          if (len >= need) continue;
          const push = len < 1e-4 ? need * 0.5 : (need - len) * 0.5;
          if (len < 1e-4) d.set(Math.random() - 0.5, 0, Math.random() - 0.5);
          d.normalize();
          const hv = Math.hypot(d.x, d.z) || 1;
          const px = (d.x / hv) * push;
          const pz = (d.z / hv) * push;
          const py = d.y * push * 0.55;
          pts[i].x -= px; pts[i].y -= py; pts[i].z -= pz;
          pts[j].x += px; pts[j].y += py; pts[j].z += pz;
          hit++;
        }
      }
      if (!hit) break;
    }
  }

  function relaxOrbs() {
    relaxPoints(orbs.map((o) => o.rest), orbs.map((o) => o.scale * 0.5), 90);
    for (const o of orbs) {
      o.target.copy(o.rest);
      o.holder.position.copy(o.rest);
    }
  }

  buildOrbs();
  relaxOrbs();

  /* ---------------------------------------------------------------
     9.5 变形：整棵"树"换形态（塔形 / 圆环 / 螺旋 / 球体）
     —— 松针、星屑重撒，球全部重挂并做排斥松弛，避免糊在一起
  --------------------------------------------------------------- */
  const SHAPE_TOP = {
    tree: BASE_Y + TREE_H + 0.42,
    ring: BASE_Y + 4.10 + 3.30 + 0.90 + 0.55,
    spiral: BASE_Y + 0.55 + 6.1 + 0.55,
    ball: BASE_Y + 4.2 + 2.50 + 0.58
  };

  function applyShape(mode) {
    if (!SHAPES.includes(mode)) return;
    shapeMode = mode;
    const isTree = mode === 'tree';

    // 松针 / 星屑重新撒点
    if (foliage.userData.refill) foliage.userData.refill();
    if (sparkles.userData.refill) sparkles.userData.refill();

    // 树干、碰撞体、体积雾、流光缎带只在塔形出现
    trunkMesh.visible = isTree;
    canopyHit.visible = isTree;
    massMesh.visible = isTree;
    ribbonGroup.visible = isTree;

    // 星顶
    starY = SHAPE_TOP[mode];

    // 球重新挂到新形态的槽位上，并整组推开
    const n = orbs.length;
    const site = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      orbSite(k, n, site);
      orbs[k].target.copy(site);
      orbs[k].grow = 0.15;
      orbs[k].jiggleVel -= 4.0;
    }
    relaxPoints(orbs.map((o) => o.target), orbs.map((o) => o.scale * 0.5), 110);

    // 形态切换的瞬间给一点镜头震动感
    state.whipX += rand(-0.25, 0.25);
    state.whipZ += rand(-0.25, 0.25);
  }

  // 供按钮 / 调试调用
  window.__mochiApplyShape = applyShape;

  /* ---------------------------------------------------------------
     10. 倒影：镜像克隆 + 每帧同步变换
  --------------------------------------------------------------- */
  const mirrorGroup = treeGroup.clone(true);
  // 用一个父节点承载 -Y 翻转，避免 syncMirror 覆写镜像组自身的 scale
  const mirrorRoot = new THREE.Group();
  mirrorRoot.scale.set(1, -1, 1);
  mirrorRoot.add(mirrorGroup);
  scene.add(mirrorRoot);

  function syncMirror(a, b) {
    b.position.copy(a.position);
    b.quaternion.copy(a.quaternion);
    b.scale.copy(a.scale);
    const n = Math.min(a.children.length, b.children.length);
    for (let i = 0; i < n; i++) syncMirror(a.children[i], b.children[i]);
  }

  /* ---------------------------------------------------------------
     11. 状态 & 物理
  --------------------------------------------------------------- */
  const state = {
    yaw: 0, yawTarget: 0, yawVel: 0,
    pitch: 0.10, pitchTarget: 0.10, pitchVel: 0,
    // 竖屏（手机）视野窄，得站远一点才装得下整棵树
    dist: LITE ? 19.0 : 15.2, distTarget: LITE ? 19.0 : 15.2, distVel: 0,
    lookY: 3.55, lookYTarget: 3.55, lookYVel: 0,
    // 悬臂弯曲 + 鞭梢谐波（局部坐标系，x/z 两个方向）
    bendX: 0, bendVX: 0,
    bendZ: 0, bendVZ: 0,
    whipX: 0, whipVX: 0,
    whipZ: 0, whipVZ: 0,
    bendDrag: null,
    pointer: { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, active: false },
    lastInteract: -999,
    sound: true,
    lens: 0
  };

  const LENSES = [
    { dist: 12.4, lookY: 3.5, pitch: 0.10 },
    { dist: 9.2, lookY: 1.6, pitch: -0.05 },
    { dist: 6.4, lookY: 5.0, pitch: 0.24 }
  ];

  /* ---------------------------------------------------------------
     12. 音效（WebAudio，无外部资源）
  --------------------------------------------------------------- */
  let audioCtx = null;
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function chime(step, gain) {
    if (!state.sound) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const freq = SCALE[clamp(step, 0, SCALE.length - 1)];

    [1, 2.01, 3.02].forEach((mul, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * mul;
      const amp = (gain === undefined ? 0.16 : gain) / (i * 1.8 + 1);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35 - i * 0.28);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.5);
    });
  }

  function thud() {
    if (!state.sound) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t0);
    osc.frequency.exponentialRampToValueAtTime(52, t0 + 0.4);
    g.gain.setValueAtTime(0.22, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.6);
  }

  /* ---------------------------------------------------------------
     13. 2D 金箔礼花
  --------------------------------------------------------------- */
  const fx = document.getElementById('fx');
  const fxc = fx.getContext('2d');
  let confetti = [];

  function sizeFx() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fx.width = window.innerWidth * dpr;
    fx.height = window.innerHeight * dpr;
    fx.style.width = window.innerWidth + 'px';
    fx.style.height = window.innerHeight + 'px';
    fxc.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  sizeFx();

  const CONFETTI_COLORS = ['#e6cfa3', '#f7efdf', '#8cb5a6', '#c7876d', '#f8ce7a'];

  function burst(x, y, count, power) {
    const n = count || 26;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = rand(2.2, 9.5) * (power || 1);
      confetti.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rand(1, 5),
        w: rand(3, 7),
        h: rand(4, 11),
        rot: Math.random() * TAU,
        vr: rand(-0.3, 0.3),
        life: 1,
        decay: rand(0.006, 0.014),
        color: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0]
      });
    }
    if (confetti.length > 700) confetti = confetti.slice(-700);
  }

  function drawConfetti(dt) {
    fxc.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (!confetti.length) return;
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.vy += 24 * dt;
      p.vx *= 0.985;
      p.vy *= 0.988;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life -= p.decay;
      if (p.life <= 0) { confetti.splice(i, 1); continue; }

      fxc.save();
      fxc.translate(p.x, p.y);
      fxc.rotate(p.rot);
      fxc.globalAlpha = clamp(p.life, 0, 1) * 0.95;
      fxc.fillStyle = p.color;
      fxc.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 1.6)) * 0.9 + 1.2);
      fxc.restore();
    }
  }

  /* ---------------------------------------------------------------
     14. 交互
  --------------------------------------------------------------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmpV = new THREE.Vector3();

  function setNDC(cx, cy) {
    ndc.x = (cx / window.innerWidth) * 2 - 1;
    ndc.y = -(cy / window.innerHeight) * 2 + 1;
  }

  function projectToScreen(v3) {
    tmpV.copy(v3).project(camera);
    return {
      x: (tmpV.x * 0.5 + 0.5) * window.innerWidth,
      y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight
    };
  }

  function pokeOrb(orb, step) {
    orb.jiggleVel -= 7.2;
    const wp = new THREE.Vector3();
    orb.body.getWorldPosition(wp);
    const s = projectToScreen(wp);
    burst(s.x, s.y, 30, 1);
    chime(step, 0.17);
    addRipple(wp.x * 0.6, wp.z * 0.6, 1.0);
  }

  let dragMode = 'none';
  let lastX = 0, lastY = 0;

  // —— 双指捏合缩放（手机上没滚轮）
  const ptrs = new Map();
  let pinchPrev = 0;
  function trackPointer(e) {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size >= 2) {
      const v = Array.from(ptrs.values());
      const d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
      if (pinchPrev > 0 && d > 0) {
        state.distTarget = clamp(state.distTarget * (pinchPrev / d), 5.2, 22);
        state.lastInteract = time;
      }
      pinchPrev = d;
      dragMode = 'none';
      state.bendDrag = null;
    }
  }
  function untrackPointer(e) {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinchPrev = 0;
  }

  canvas.addEventListener('pointerdown', (e) => {
    trackPointer(e);
    if (ptrs.size >= 2) return;                    // 双指专门用来缩放
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    lastX = e.clientX;
    lastY = e.clientY;
    state.lastInteract = time;
    ensureAudio();

    setNDC(e.clientX, e.clientY);
    raycaster.setFromCamera(ndc, camera);

    const hitOrb = raycaster.intersectObjects(orbMeshes, false)[0];
    if (hitOrb) {
      canvas.classList.add('grabbing');
      dragMode = 'orb';
      const orb = orbs[hitOrb.object.userData.orbIdx];
      const step = Math.round(clamp((orb.rest.y - BASE_Y) / TREE_H * 5, 0, 5));
      pokeOrb(orb, step);
      return;
    }

    const hitCanopy = raycaster.intersectObject(canopyHit, false)[0];
    if (hitCanopy) {
      canvas.classList.add('grabbing');
      dragMode = 'bend';
      state.bendDrag = { x0: e.clientX, baseX: state.bendX, baseZ: state.bendZ };
      return;
    }

    canvas.classList.add('grabbing');
    dragMode = 'orbit';
  });

  canvas.addEventListener('pointermove', (e) => {
    if (ptrs.has(e.pointerId)) {
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size >= 2) { trackPointer(e); return; }
    }
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;

    // 指针风速 → 整棵树的弹性摆动
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    const dvx = nx - state.pointer.x;
    const dvy = ny - state.pointer.y;
    state.pointer.x = nx;
    state.pointer.y = ny;

    if (dragMode === 'none') {
      const boost = (Math.abs(nx) < 0.55 && ny > -0.7 && ny < 0.8) ? 1.5 : 0.8;
      state.bendVX += dvx * 26 * boost;
      state.whipVX += dvx * 34 * boost;
      state.bendVZ -= dvy * 9;
      return;
    }

    state.lastInteract = time;

    if (dragMode === 'orbit') {
      state.yawTarget += dx * 0.0062;
      state.yawVel = clamp(dx * 0.0026, -0.09, 0.09);
      state.pitchTarget = clamp(state.pitchTarget + dy * 0.0032, -0.30, 0.72);
      state.whipVX += dx * 0.05;
    } else if (dragMode === 'bend') {
      const d = state.bendDrag;
      const raw = (e.clientX - d.x0) / Math.max(360, window.innerWidth) * 7.2;
      const nxv = Math.tanh(raw / 1.7) * 1.7;
      state.bendX = d.baseX + nxv;
      state.bendZ = d.baseZ + (e.clientY - lastY) * 0.004;
      state.bendVX = 0; state.bendVZ = 0;
    }

    lastX = e.clientX;
    lastY = e.clientY;
  });

  function endDrag(e) {
    if (e && e.pointerId !== undefined) untrackPointer(e);
    canvas.classList.remove('grabbing');
    if (dragMode === 'bend') {
      const snap = Math.abs(state.bendX);
      state.whipVX -= state.bendX * 6.4;
      state.whipVZ -= state.bendZ * 6.4;
      if (snap > 0.3) {
        thud();
        addRipple(state.bendX * 0.7, 0, clamp(snap * 0.6, 0.3, 1));
      }
    }
    dragMode = 'none';
    state.bendDrag = null;
    state.lastInteract = time;
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => {
    state.pointer.x = 0; state.pointer.y = 0;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.distTarget = clamp(state.distTarget + clamp(e.deltaY, -140, 140) * 0.012, 5.2, 22);
    state.lastInteract = time;
  }, { passive: false });

  /* ---------------------------------------------------------------
     15. UI
  --------------------------------------------------------------- */
  const swWrap = document.getElementById('swatches');
  PALETTES.forEach((p, i) => {
    const b = document.createElement('button');
    b.className = 'sw' + (i === 0 ? ' on' : '');
    b.title = p.name;
    b.style.background = `linear-gradient(140deg, ${p.swatch[0]}, ${p.swatch[1]} 48%, ${p.swatch[2]} 78%, ${p.swatch[3]})`;
    b.addEventListener('click', () => setPalette(i));
    swWrap.appendChild(b);
  });

  function setPalette(i) {
    paletteIdx = i;
    const p = PALETTES[i];
    const c = colorSet(p);
    Object.keys(dstPal).forEach((k) => {
      if (Array.isArray(dstPal[k])) dstPal[k].forEach((col, j) => col.copy(c[k][j]));
      else dstPal[k].copy(c[k]);
    });
    applyEnv(p);
    [...swWrap.children].forEach((el, j) => el.classList.toggle('on', j === i));
    chime(3, 0.1);
  }

  document.getElementById('btnRegroup').addEventListener('click', () => {
    ensureAudio();
    const n = orbs.length;
    const site = new THREE.Vector3();
    const spin = rand(0, TAU);
    const cs = Math.cos(spin), sn = Math.sin(spin);

    for (let k = 0; k < n; k++) {
      const o = orbs[k];
      orbSite(k, n, site);
      // 整体随机旋转 + 单球微扰，让每次挂法都不一样
      o.target.set(
        site.x * cs - site.z * sn,
        site.y,
        site.x * sn + site.z * cs
      );
      o.grow = 0.15;
      o.jiggleVel -= 5.5;
      setTimeout(() => chime(k % 6, 0.05), k * 22);
    }

    // 关键：目标点之间也做排斥松弛，否则重挂后又会糊成一坨
    relaxPoints(orbs.map((o) => o.target), orbs.map((o) => o.scale * 0.5), 120);

    addRipple(0, 0, 1);
  });

  const btnShape = document.getElementById('btnShape');
  let shapeIdx = 0;
  btnShape.addEventListener('click', () => {
    ensureAudio();
    shapeIdx = (shapeIdx + 1) % SHAPES.length;
    const mode = SHAPES[shapeIdx];
    applyShape(mode);
    btnShape.textContent = '形态 · ' + SHAPE_LABEL[mode];
    chime(1, 0.08);
  });

  document.getElementById('btnGold').addEventListener('click', () => {
    ensureAudio();
    for (let k = 0; k < 3; k++) {
      setTimeout(() => {
        burst(rand(window.innerWidth * 0.2, window.innerWidth * 0.8),
              rand(window.innerHeight * 0.18, window.innerHeight * 0.42), 42, 1.15);
        chime(2 + k, 0.09);
      }, k * 140);
    }
  });

  const btnLens = document.getElementById('btnLens');
  btnLens.addEventListener('click', () => {
    state.lens = (state.lens + 1) % LENSES.length;
    const L = LENSES[state.lens];
    state.distTarget = L.dist * (LITE ? 1.22 : 1);
    state.lookYTarget = L.lookY;
    state.pitchTarget = L.pitch;
    state.lastInteract = time;
    chime(4, 0.07);
  });

  const btnSound = document.getElementById('btnSound');
  btnSound.addEventListener('click', () => {
    state.sound = !state.sound;
    btnSound.classList.toggle('off', !state.sound);
    if (state.sound) chime(5, 0.12);
  });

  // H 键隐藏界面
  window.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('clean');
  });

  const hint = document.getElementById('hint');
  setTimeout(() => { hint.style.opacity = '0'; }, 9000);

  /* ---------------------------------------------------------------
     16. 调色板平滑过渡
  --------------------------------------------------------------- */
  function lerpColors(a, b, t) {
    Object.keys(a).forEach((k) => {
      if (Array.isArray(a[k])) a[k].forEach((c, i) => c.lerp(b[k][i], t));
      else a[k].lerp(b[k], t);
    });
  }

  function pushColors() {
    skyUniforms.uTop.value.copy(curPal.skyTop);
    skyUniforms.uMid.value.copy(curPal.skyMid);
    skyUniforms.uA1.value.copy(curPal.auroraA);
    skyUniforms.uA2.value.copy(curPal.auroraB);
    skyUniforms.uA3.value.copy(curPal.auroraC);

    floorUniforms.uBase.value.copy(curPal.floor);
    floorUniforms.uGlow.value.copy(curPal.floorGlow);

    scene.fog.color.copy(curPal.fog);

    foliage.material.uniforms.uF1.value.copy(curPal.foliage[0]);
    foliage.material.uniforms.uF2.value.copy(curPal.foliage[1]);
    foliage.material.uniforms.uF3.value.copy(curPal.foliage[2]);
    foliage.material.uniforms.uSpark.value.copy(curPal.sparkle);
    sparkles.material.uniforms.uF1.value.copy(curPal.foliage[0]);
    sparkles.material.uniforms.uF2.value.copy(curPal.foliage[1]);
    sparkles.material.uniforms.uF3.value.copy(curPal.foliage[2]);
    sparkles.material.uniforms.uSpark.value.copy(curPal.sparkle);
    massUniforms.uC1.value.copy(curPal.foliage[0]);
    massUniforms.uC2.value.copy(curPal.foliage[1]);

    ribbonUniforms.uA.value.copy(curPal.ribbon[0]);
    ribbonUniforms.uB.value.copy(curPal.ribbon[1]);
    pearlUniforms.uColor.value.copy(curPal.ribbon[0]);
    moteMat.uniforms.uColor.value.copy(curPal.auroraA);

    // 八音窍本体始终是珠光石色，只借用色板的彩头做一点偏色
    aoTint.value.copy(curPal.orbs[0]).lerp(curPal.auroraA, 0.30);

    starMat.color.copy(curPal.star);
    starMat.emissive.copy(curPal.starEmi);
    haloMat.color.copy(curPal.starEmi);
  }

  /* ---------------------------------------------------------------
     17. 每帧更新
  --------------------------------------------------------------- */
  let time = 0;
  const clock = new THREE.Clock();

  function updateTree(dt) {
    // 弯曲：拖拽时手动控制，否则弹簧回中
    if (dragMode !== 'bend') {
      [state.bendX, state.bendVX] = spring(state.bendX, state.bendVX, 0, 118, 9.5, dt);
      [state.bendZ, state.bendVZ] = spring(state.bendZ, state.bendVZ, 0, 118, 9.5, dt);
    }
    [state.whipX, state.whipVX] = spring(state.whipX, state.whipVX, 0, 176, 12.0, dt);
    [state.whipZ, state.whipVZ] = spring(state.whipZ, state.whipVZ, 0, 176, 12.0, dt);

    state.bendX = clamp(state.bendX, -2.6, 2.6);
    state.whipX = clamp(state.whipX, -2.6, 2.6);

    bendUniform.value.set(state.bendX, state.bendZ);
    whipUniform.value.set(state.whipX, state.whipZ);

    // 树干逐顶点弯曲
    const tArr = trunkGeo.attributes.position.array;
    for (let i = 0; i < tArr.length; i += 3) {
      const rx = trunkRest[i];
      const ry = trunkRest[i + 1];
      const rz = trunkRest[i + 2];
      const h = clamp((ry - BASE_Y) / TREE_H, 0, 1.1);
      const p1 = Math.pow(h, 1.5);
      const p2 = Math.pow(h, 2.55);
      tArr[i] = rx + state.bendX * p1 + state.whipX * p2;
      tArr[i + 2] = rz + state.bendZ * p1 + state.whipZ * p2;
    }
    trunkGeo.attributes.position.needsUpdate = true;

    // 星顶跟随
    const sh = clamp((starY - BASE_Y) / TREE_H, 0, 1.2);
    starGroup.position.set(
      state.bendX * Math.pow(sh, 1.5) + state.whipX * Math.pow(sh, 2.55),
      starY - 0.15 * Math.pow(sh, 3) * (state.bendX * state.bendX + state.bendZ * state.bendZ),
      state.bendZ * Math.pow(sh, 1.5) + state.whipZ * Math.pow(sh, 2.55)
    );
    starGroup.rotation.z = -(state.bendX * 0.05 + state.whipX * 0.09);
    starGroup.rotation.x = (state.bendZ * 0.05 + state.whipZ * 0.09);

    // 球体：悬挂点跟随弯曲 + 摆动 + 果冻形变
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];

      // 位置向目标槽位缓动（"重新挂球"用）
      o.rest.lerp(o.target, Math.min(1, dt * 3.2));
      o.grow = Math.min(1, o.grow + dt * 1.6);

      const h = clamp((o.rest.y - BASE_Y) / TREE_H, 0, 1.25);
      const p1 = Math.pow(h, 1.5);
      const p2 = Math.pow(h, 2.55);
      const bx = state.bendX * p1 + state.whipX * p2;
      const bz = state.bendZ * p1 + state.whipZ * p2;

      // 吊球拖尾摆动
      const sway = Math.sin(time * 1.7 + o.phase) * 0.012;
      o.holder.position.set(
        o.rest.x + bx + sway - state.whipX * 0.06 * p2,
        o.rest.y - 0.11 * (bx * bx + bz * bz) * h + Math.sin(time * 1.4 + o.phase) * 0.018,
        o.rest.z + bz + sway - state.whipZ * 0.06 * p2
      );
      o.holder.rotation.z = clamp(-(state.whipX * 0.16 + state.bendX * 0.05) * p1, -0.5, 0.5);
      o.holder.rotation.x = clamp((state.whipZ * 0.16 + state.bendZ * 0.05) * p1, -0.5, 0.5);

      // 果冻弹簧
      [o.jiggle, o.jiggleVel] = spring(o.jiggle, o.jiggleVel, 0, 210, 8.5, dt);
      o.jiggle = clamp(o.jiggle, -0.55, 0.55);

      const sq = o.jiggle;
      const s = o.scale * o.grow;
      o.body.scale.set(s * (1 + sq * 0.75), s * (1 - sq * 0.95), s * (1 + sq * 0.75));
      o.body.rotation.y += o.spin * dt;
    }
  }

  function updateCamera(dt) {
    // 空闲自动旋转
    if (time - state.lastInteract > 2.6 && dragMode === 'none') {
      state.yawTarget += dt * 0.075;
    }
    [state.yaw, state.yawVel] = spring(state.yaw, state.yawVel, state.yawTarget, 46, 9.0, dt);
    [state.pitch, state.pitchVel] = spring(state.pitch, state.pitchVel, state.pitchTarget, 62, 10.5, dt);
    [state.dist, state.distVel] = spring(state.dist, state.distVel, state.distTarget, 52, 11.0, dt);
    [state.lookY, state.lookYVel] = spring(state.lookY, state.lookYVel, state.lookYTarget, 56, 11.0, dt);

    const cp = Math.cos(state.pitch);
    camera.position.set(
      Math.sin(state.yaw) * cp * state.dist,
      state.lookY + Math.sin(state.pitch) * state.dist,
      Math.cos(state.yaw) * cp * state.dist
    );
    camera.lookAt(0, state.lookY, 0);
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.045);
    time += dt;

    lerpColors(curPal, dstPal, Math.min(1, dt * 3.0));
    pushColors();

    skyUniforms.uTime.value = time;
    floorUniforms.uTime.value = time;
    ribbonUniforms.uTime.value = time;
    pearlUniforms.uTime.value = time;
    moteMat.uniforms.uTime.value = time;
    foliage.material.uniforms.uTime.value = time;
    sparkles.material.uniforms.uTime.value = time;
    aoTime.value = time;

    updateTree(dt);
    updateCamera(dt);

    // 星顶自转 / 光环呼吸
    starA.rotation.y += dt * 0.5;
    starB.rotation.y -= dt * 0.32;
    ringOuter.rotation.z += dt * 0.35;
    ringOuter.rotation.x = Math.PI * 0.5 + Math.sin(time * 0.4) * 0.25;
    ringInner.rotation.y += dt * -0.5;
    const pulse = 1.15 + Math.sin(time * 1.5) * 0.09;
    halo.scale.set(pulse, pulse, 1);

    coreLight.intensity = 1.45 + Math.sin(time * 1.2) * 0.18;

    // 倒影同步
    syncMirror(treeGroup, mirrorGroup);

    drawConfetti(dt);
    renderer.render(scene, camera);
  }

  /* ---------------------------------------------------------------
     18. 自适应
  --------------------------------------------------------------- */
  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LITE ? 1.6 : 2));
    renderer.setSize(w, h, false);
    pixelRatioU.value = renderer.getPixelRatio();
    pointScale.value = (h / 2) / Math.tan((FOV / 2) * Math.PI / 180);
    sizeFx();
  }
  window.addEventListener('resize', onResize);
  onResize();

  /* ---------------------------------------------------------------
     19. 启动
  --------------------------------------------------------------- */
  renderer.compile(scene, camera);
  animate();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => loader.classList.add('gone'));
  });

  // 调试入口
  window.__mochi = { scene, camera, renderer, state, orbs, setPalette };
})();
















