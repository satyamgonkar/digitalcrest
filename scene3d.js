import * as THREE from './vendor/three.module.min.js';

const canvas = document.getElementById('scene-canvas');
if (canvas) {
  const mode = canvas.dataset.scene === 'hero' ? 'hero' : 'ambient';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isMobile = () => window.innerWidth < 760;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    document.body.classList.add('webgl-fallback');
  }

  if (renderer) {
    document.body.classList.add('webgl-ready');
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x030912, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x030912, mode === 'hero' ? 0.032 : 0.044);

    const camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      100
    );

    // Master world group gently shifts with pointer & scroll
    const world = new THREE.Group();
    scene.add(world);

    // ---------- Lighting Rig (catches beveled 3D logo facets cleanly) ----------
    const ambientLight = new THREE.AmbientLight(0x285699, 1.35);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0x8ed2ff, 0x051024, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0x8ed2ff, 2.6);
    keyLight.position.set(8, 10, 9);
    scene.add(keyLight);

    const brassLight = new THREE.PointLight(0xd4af6a, 3.8, 32, 1.4);
    brassLight.position.set(6.5, 4.2, 5.2);
    scene.add(brassLight);

    const rimLight = new THREE.PointLight(0x2176ff, 4.2, 36, 1.35);
    rimLight.position.set(-4.5, 2.5, -2.5);
    scene.add(rimLight);

    // ---------- 1. Architectural Perspective Horizon Floor (matches OG image) ----------
    const floorGroup = new THREE.Group();
    floorGroup.position.set(0, -3.5, -2.2);
    world.add(floorGroup);

    const gridPositions = [];
    const gridW = 38;
    const gridD = 28;
    const stepX = 1.9;
    const stepZ = 1.75;

    for (let x = -gridW / 2; x <= gridW / 2; x += stepX) {
      gridPositions.push(x, 0, -gridD / 2, x, 0, gridD / 2);
    }
    for (let z = -gridD / 2; z <= gridD / 2; z += stepZ) {
      gridPositions.push(-gridW / 2, 0, z, gridW / 2, 0, z);
    }

    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPositions, 3));
    const gridMat = new THREE.LineBasicMaterial({
      color: 0x3b8aff,
      transparent: true,
      opacity: mode === 'hero' ? 0.14 : 0.07,
    });
    const floorGrid = new THREE.LineSegments(gridGeo, gridMat);
    floorGroup.add(floorGrid);

    // Subtle reflective horizon glow plane beneath the 3D crest
    const glowPlaneGeo = new THREE.PlaneGeometry(34, 24);
    glowPlaneGeo.rotateX(-Math.PI / 2);
    const glowUniforms = {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(0x2176ff) },
      uBrass: { value: new THREE.Color(0xd4af6a) },
      uOpacity: { value: mode === 'hero' ? 0.42 : 0.2 },
    };
    const glowPlaneMat = new THREE.ShaderMaterial({
      uniforms: glowUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uPrimary;
        uniform vec3 uBrass;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - vec2(0.62, 0.44);
          float d = length(p * vec2(1.0, 1.35));
          float pulse = 0.88 + 0.12 * sin(uTime * 0.85);
          float core = exp(-d * d * 8.5) * pulse;
          vec3 col = mix(uPrimary, uBrass, smoothstep(0.05, 0.55, vUv.x) * 0.55);
          gl_FragColor = vec4(col, core * uOpacity);
        }
      `,
    });
    const glowPlane = new THREE.Mesh(glowPlaneGeo, glowPlaneMat);
    glowPlane.position.y = -0.02;
    floorGroup.add(glowPlane);

    // ---------- 2. 3D Digital Crest Logo Monument ----------
    const crestGroup = new THREE.Group();
    const heroBaseX = mode === 'hero' ? 3.55 : 2.9;
    const heroBaseY = mode === 'hero' ? 0.45 : 0.25;
    const heroBaseZ = mode === 'hero' ? 0.2 : -3.2;
    crestGroup.position.set(heroBaseX, heroBaseY, heroBaseZ);
    world.add(crestGroup);

    const alphaScale = mode === 'hero' ? 1.0 : 0.42;

    // Helper: create extruded shape + crisp glowing wireframe outline
    const makeExtruded = (shape, extrudeOpts, mat, edgeColor, edgeOpacity) => {
      const geo = new THREE.ExtrudeGeometry(shape, extrudeOpts);
      const mesh = new THREE.Mesh(geo, mat);
      const edges = new THREE.EdgesGeometry(geo, 22);
      const edgeMat = new THREE.LineBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: edgeOpacity * alphaScale,
      });
      const wire = new THREE.LineSegments(edges, edgeMat);
      mesh.add(wire);
      return { mesh, edgeMat };
    };

    const layerBack = new THREE.Group();
    const layerMid = new THREE.Group();
    const layerFront = new THREE.Group();
    crestGroup.add(layerBack, layerMid, layerFront);

    // Shared materials (dark translucent obsidian-cobalt facets that catch light)
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x164a9e,
      emissive: 0x0a2556,
      emissiveIntensity: 0.9,
      roughness: 0.28,
      metalness: 0.65,
      transparent: true,
      opacity: (mode === 'hero' ? 0.88 : 0.36),
    });

    const mountainMat = new THREE.MeshStandardMaterial({
      color: 0x0a244f,
      emissive: 0x071a3a,
      emissiveIntensity: 0.95,
      roughness: 0.34,
      metalness: 0.58,
      transparent: true,
      opacity: (mode === 'hero' ? 0.82 : 0.34),
    });

    const brassFacetMat = new THREE.MeshStandardMaterial({
      color: 0xd4af6a,
      emissive: 0x7b5c26,
      emissiveIntensity: 0.85,
      roughness: 0.24,
      metalness: 0.85,
      transparent: true,
      opacity: (mode === 'hero' ? 0.95 : 0.4),
    });

    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0x1f6fe5,
      emissive: 0x0f3b88,
      emissiveIntensity: 1.05,
      roughness: 0.2,
      metalness: 0.72,
      transparent: true,
      opacity: (mode === 'hero' ? 0.94 : 0.42),
    });

    const monogramMat = new THREE.MeshStandardMaterial({
      color: 0xe6effa,
      emissive: 0x5c89b8,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.5,
      transparent: true,
      opacity: (mode === 'hero' ? 0.92 : 0.38),
    });

    const syncedEdgeMats = [];
    const syncedBrassMats = [];

    // 2a. Concentric orbital telemetry ring behind logo (slow counter-rotation)
    const orbitSegs = 96;
    const orbitPositions = [];
    for (let i = 0; i < orbitSegs; i += 2) {
      const a0 = (i / orbitSegs) * Math.PI * 2;
      const a1 = ((i + 0.9) / orbitSegs) * Math.PI * 2;
      const r = 3.72;
      orbitPositions.push(Math.cos(a0) * r, Math.sin(a0) * r, 0);
      orbitPositions.push(Math.cos(a1) * r, Math.sin(a1) * r, 0);
    }
    const orbitGeo = new THREE.BufferGeometry();
    orbitGeo.setAttribute('position', new THREE.Float32BufferAttribute(orbitPositions, 3));
    const orbitMat = new THREE.LineBasicMaterial({
      color: 0x53a8ff,
      transparent: true,
      opacity: 0.22 * alphaScale,
    });
    const orbitRing = new THREE.LineSegments(orbitGeo, orbitMat);
    orbitRing.position.set(0, 0.12, -0.78);
    layerBack.add(orbitRing);
    syncedEdgeMats.push(orbitMat);

    // Second fine full rim ring for architectural depth
    const rimRingGeo = new THREE.TorusGeometry(3.38, 0.012, 8, 128);
    const rimRingMat = new THREE.MeshBasicMaterial({
      color: 0x8ed2ff,
      transparent: true,
      opacity: 0.16 * alphaScale,
    });
    const rimRing = new THREE.Mesh(rimRingGeo, rimRingMat);
    rimRing.position.set(0, 0.12, -0.58);
    layerBack.add(rimRing);

    // 2b. Outer Circular Crest Arch (solid beveled extrusion matching logo)
    const archR = 3.16;
    const archThick = 0.22;
    const startAng = Math.PI + 0.28;
    const endAng = -0.28;
    const archShape = new THREE.Shape();
    archShape.absarc(0, 0.12, archR, endAng, startAng, false);
    archShape.absarc(0, 0.12, archR - archThick, startAng, endAng, true);
    archShape.closePath();

    const archObj = makeExtruded(
      archShape,
      { depth: 0.26, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 },
      archMat,
      0x8ed2ff,
      0.72
    );
    archObj.mesh.position.z = -0.34;
    layerBack.add(archObj.mesh);
    syncedEdgeMats.push(archObj.edgeMat);

    // 2c. Lower Shield Chevron V-Arc (frames the bottom half of the emblem)
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-2.12, -1.78);
    shieldShape.quadraticCurveTo(0, -3.28, 2.12, -1.78);
    shieldShape.lineTo(1.94, -1.62);
    shieldShape.quadraticCurveTo(0, -2.92, -1.94, -1.62);
    shieldShape.closePath();

    const shieldObj = makeExtruded(
      shieldShape,
      { depth: 0.22, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2 },
      archMat,
      0xd4af6a,
      0.75
    );
    shieldObj.mesh.position.z = -0.24;
    layerBack.add(shieldObj.mesh);
    syncedBrassMats.push(shieldObj.edgeMat);

    // 2d. Horizontal Baseline Horizon Rail
    const baseLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-3.26, -0.82, 0.04),
      new THREE.Vector3(3.26, -0.82, 0.04),
    ]);
    const baseLineMat = new THREE.LineBasicMaterial({
      color: 0x8ed2ff,
      transparent: true,
      opacity: 0.55 * alphaScale,
    });
    layerMid.add(new THREE.Line(baseLineGeo, baseLineMat));
    syncedEdgeMats.push(baseLineMat);

    // 2e. Twin Mountain Peaks (Extruded 3D silhouettes matching brand-logo.png)
    const peaksShape = new THREE.Shape();
    peaksShape.moveTo(-2.72, -0.82);
    peaksShape.lineTo(-1.42, 1.08);
    peaksShape.lineTo(-0.84, 0.36);
    peaksShape.lineTo(-0.04, 2.18);
    peaksShape.lineTo(0.84, 0.44);
    peaksShape.lineTo(0.16, -0.82);
    peaksShape.closePath();

    const peaksObj = makeExtruded(
      peaksShape,
      { depth: 0.34, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 },
      mountainMat,
      0x8ed2ff,
      0.76
    );
    peaksObj.mesh.position.z = -0.18;
    layerMid.add(peaksObj.mesh);
    syncedEdgeMats.push(peaksObj.edgeMat);

    // Right circuit mountain shoulder
    const shoulderShape = new THREE.Shape();
    shoulderShape.moveTo(0.84, -0.82);
    shoulderShape.lineTo(1.32, 0.78);
    shoulderShape.lineTo(2.58, -0.82);
    shoulderShape.closePath();

    const shoulderObj = makeExtruded(
      shoulderShape,
      { depth: 0.3, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.025, bevelSegments: 2 },
      mountainMat,
      0x53a8ff,
      0.7
    );
    shoulderObj.mesh.position.z = -0.14;
    layerMid.add(shoulderObj.mesh);
    syncedEdgeMats.push(shoulderObj.edgeMat);

    // Signature Brass Crest Summit Facet + Small Baseline Brass Triangle
    const summitTri = new THREE.Shape();
    summitTri.moveTo(-0.04, 2.02);
    summitTri.lineTo(0.48, 0.86);
    summitTri.lineTo(0.06, 1.1);
    summitTri.closePath();
    const summitObj = makeExtruded(
      summitTri,
      { depth: 0.14, bevelEnabled: false },
      brassFacetMat,
      0xf5dfb0,
      0.88
    );
    summitObj.mesh.position.z = 0.12;
    layerMid.add(summitObj.mesh);
    syncedBrassMats.push(summitObj.edgeMat);

    const baseTri = new THREE.Shape();
    baseTri.moveTo(0.92, -0.82);
    baseTri.lineTo(1.28, -0.3);
    baseTri.lineTo(1.58, -0.82);
    baseTri.closePath();
    const baseTriObj = makeExtruded(
      baseTri,
      { depth: 0.14, bevelEnabled: false },
      brassFacetMat,
      0xf5dfb0,
      0.78
    );
    baseTriObj.mesh.position.z = 0.12;
    layerMid.add(baseTriObj.mesh);
    syncedBrassMats.push(baseTriObj.edgeMat);

    // Neural-network lattice lines & nodes on left mountain slopes
    const latticePts = [
      [-2.22, -0.42], [-1.6, 0.36],
      [-2.22, -0.42], [-1.24, -0.12],
      [-1.6, 0.36], [-1.02, 0.16],
      [-1.6, 0.36], [-1.24, -0.12],
      [-1.02, 0.16], [-0.44, 1.14],
      [-0.72, 0.74], [-0.14, 1.48],
      [-0.44, 1.14], [-0.14, 1.48],
      [-0.14, 1.48], [0.28, 0.78],
    ];
    const latArr = [];
    for (const [x, y] of latticePts) latArr.push(x, y, 0.21);
    const latGeo = new THREE.BufferGeometry();
    latGeo.setAttribute('position', new THREE.Float32BufferAttribute(latArr, 3));
    const latMat = new THREE.LineBasicMaterial({
      color: 0x8ed2ff,
      transparent: true,
      opacity: 0.65 * alphaScale,
    });
    layerMid.add(new THREE.LineSegments(latGeo, latMat));
    syncedEdgeMats.push(latMat);

    const latNodes = [
      [-2.22, -0.42], [-1.6, 0.36], [-1.24, -0.12],
      [-1.02, 0.16], [-0.44, 1.14], [-0.14, 1.48],
    ];
    const nodeSphereGeo = new THREE.SphereGeometry(0.055, 10, 10);
    const iceNodeMat = new THREE.MeshBasicMaterial({
      color: 0x8ed2ff,
      transparent: true,
      opacity: 0.92 * alphaScale,
    });
    for (const [nx, ny] of latNodes) {
      const s = new THREE.Mesh(nodeSphereGeo, iceNodeMat);
      s.position.set(nx, ny, 0.22);
      layerMid.add(s);
    }

    // 3 Brass PCB circuit traces on right mountain shoulder
    const pcbMat = new THREE.LineBasicMaterial({
      color: 0xd4af6a,
      transparent: true,
      opacity: 0.88 * alphaScale,
    });
    const pcbNodeMat = new THREE.MeshBasicMaterial({
      color: 0xf0d7a1,
      transparent: true,
      opacity: 0.92 * alphaScale,
    });
    syncedBrassMats.push(pcbMat);

    const pcbTraces = [
      [[1.12, 0.2], [1.54, -0.26], [1.54, -0.62]],
      [[1.3, 0.44], [1.8, -0.18], [1.8, -0.66]],
      [[1.52, 0.34], [2.14, -0.46]],
    ];
    for (const path of pcbTraces) {
      const pts = path.map(([x, y]) => new THREE.Vector3(x, y, 0.2));
      layerMid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), pcbMat));
      const end = pts[pts.length - 1];
      const dot = new THREE.Mesh(nodeSphereGeo, pcbNodeMat);
      dot.scale.setScalar(0.9);
      dot.position.copy(end);
      layerMid.add(dot);
    }

    // 2f. Central Extruded DC Monogram (below zigzag notch, non-touching clean walls)
    const dShape = new THREE.Shape();
    dShape.moveTo(-0.78, -0.82);
    dShape.lineTo(-0.78, -0.12);
    dShape.lineTo(-0.62, -0.12);
    dShape.absarc(-0.62, -0.47, 0.35, Math.PI / 2, -Math.PI / 2, true);
    dShape.lineTo(-0.78, -0.82);
    dShape.closePath();
    const dHole = new THREE.Path();
    dHole.moveTo(-0.64, -0.68);
    dHole.lineTo(-0.64, -0.26);
    dHole.lineTo(-0.62, -0.26);
    dHole.absarc(-0.62, -0.47, 0.21, Math.PI / 2, -Math.PI / 2, true);
    dHole.lineTo(-0.64, -0.68);
    dHole.closePath();
    dShape.holes.push(dHole);
    const dObj = makeExtruded(
      dShape,
      { depth: 0.16, bevelEnabled: false },
      monogramMat,
      0x8ed2ff,
      0.55
    );
    dObj.mesh.position.z = 0.22;
    layerFront.add(dObj.mesh);

    const cShape = new THREE.Shape();
    cShape.absarc(0.24, -0.47, 0.35, 0.65, Math.PI * 2 - 0.65, false);
    cShape.absarc(0.24, -0.47, 0.21, Math.PI * 2 - 0.65, 0.65, true);
    cShape.closePath();
    const cObj = makeExtruded(
      cShape,
      { depth: 0.16, bevelEnabled: false },
      monogramMat,
      0x8ed2ff,
      0.55
    );
    cObj.mesh.position.z = 0.22;
    layerFront.add(cObj.mesh);

    // 2g. Hero Diagonal Zigzag Growth Arrow (symmetric beveled 3D extrusion in front plane)
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(-2.12, -0.82);
    arrowShape.lineTo(-0.2, 0.92);
    arrowShape.lineTo(0.32, 0.38);
    arrowShape.lineTo(1.76, 1.84);
    arrowShape.lineTo(1.44, 2.17);
    arrowShape.lineTo(2.76, 2.55);
    arrowShape.lineTo(2.36, 1.23);
    arrowShape.lineTo(2.04, 1.56);
    arrowShape.lineTo(0.32, -0.18);
    arrowShape.lineTo(-0.2, 0.34);
    arrowShape.lineTo(-1.54, -0.82);
    arrowShape.closePath();

    const arrowObj = makeExtruded(
      arrowShape,
      { depth: 0.34, bevelEnabled: true, bevelThickness: 0.055, bevelSize: 0.04, bevelSegments: 3 },
      arrowMat,
      0xd4af6a,
      0.92
    );
    arrowObj.mesh.position.z = 0.28;
    layerFront.add(arrowObj.mesh);
    syncedBrassMats.push(arrowObj.edgeMat);

    // Internal split circuit lanes on the front face of the arrow
    const arrowIcePath = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-1.74, -0.68, 0.69),
        new THREE.Vector3(-0.2, 0.68, 0.69),
        new THREE.Vector3(0.32, 0.16, 0.69),
        new THREE.Vector3(1.9, 1.72, 0.69),
        new THREE.Vector3(2.48, 2.28, 0.69),
      ],
      false,
      'catmullrom',
      0.12
    );
    const arrowBrassPath = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-1.48, -0.72, 0.69),
        new THREE.Vector3(-0.18, 0.46, 0.69),
        new THREE.Vector3(0.32, 0.0, 0.69),
        new THREE.Vector3(2.04, 1.74, 0.69),
        new THREE.Vector3(2.58, 2.38, 0.69),
      ],
      false,
      'catmullrom',
      0.12
    );

    const arrowIceLineMat = new THREE.LineBasicMaterial({
      color: 0xbce6ff,
      transparent: true,
      opacity: 0.92 * alphaScale,
    });
    const arrowBrassLineMat = new THREE.LineBasicMaterial({
      color: 0xf0d7a1,
      transparent: true,
      opacity: 0.92 * alphaScale,
    });
    layerFront.add(
      new THREE.Line(new THREE.BufferGeometry().setFromPoints(arrowIcePath.getPoints(48)), arrowIceLineMat)
    );
    layerFront.add(
      new THREE.Line(new THREE.BufferGeometry().setFromPoints(arrowBrassPath.getPoints(48)), arrowBrassLineMat)
    );

    // Animated workflow pulses travelling up the 3D arrow toward the crest tip
    const pulseCount = mode === 'hero' ? 4 : 2;
    const pulseGeo = new THREE.SphereGeometry(0.085, 12, 12);
    const pulses = [];
    for (let i = 0; i < pulseCount; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf5dfb0 : 0x8ed2ff,
        transparent: true,
        opacity: 0.95 * alphaScale,
      });
      const m = new THREE.Mesh(pulseGeo, mat);
      layerFront.add(m);
      pulses.push({ mesh: m, offset: i / pulseCount, track: i % 2 === 0 ? arrowBrassPath : arrowIcePath });
    }

    // ---------- 3. Floating Signal Nodes (Custom Circular GLSL Points) ----------
    const particleCount = isMobile() ? 180 : mode === 'hero' ? 420 : 200;
    const pPositions = new Float32Array(particleCount * 3);
    const pSizes = new Float32Array(particleCount);
    const pColors = new Float32Array(particleCount * 3);
    const pOffsets = new Float32Array(particleCount);

    const colBlue = new THREE.Color(0x55a8ff);
    const colIce = new THREE.Color(0xbce2ff);
    const colBrass = new THREE.Color(0xd4af6a);

    for (let i = 0; i < particleCount; i += 1) {
      const spreadX = (Math.random() - 0.5) * 28;
      const spreadZ = (Math.random() - 0.5) * 20 - 1.5;
      const spreadY = Math.random() * 8.5 - 2.6;

      pPositions[i * 3] = spreadX;
      pPositions[i * 3 + 1] = spreadY;
      pPositions[i * 3 + 2] = spreadZ;

      pSizes[i] = 1.4 + Math.random() * 3.1;
      pOffsets[i] = Math.random() * Math.PI * 2;

      const pick = Math.random();
      const c = pick > 0.84 ? colBrass : pick > 0.44 ? colIce : colBlue;
      pColors[i * 3] = c.r;
      pColors[i * 3 + 1] = c.g;
      pColors[i * 3 + 2] = c.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(pColors, 3));
    pGeo.setAttribute('aOffset', new THREE.BufferAttribute(pOffsets, 1));

    const pUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uOpacity: { value: mode === 'hero' ? 0.72 : 0.34 },
    };

    const pMat = new THREE.ShaderMaterial({
      uniforms: pUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute vec3 aColor;
        attribute float aOffset;

        uniform float uTime;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vTwinkle;

        void main() {
          vec3 pos = position;
          pos.y += sin(uTime * 0.45 + aOffset) * 0.38;
          pos.x += cos(uTime * 0.22 + aOffset) * 0.18;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * uPixelRatio * (15.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;

          vColor = aColor;
          vTwinkle = 0.52 + 0.48 * sin(uTime * 1.4 + aOffset * 2.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vTwinkle;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(vColor, glow * vTwinkle * uOpacity);
        }
      `,
    });

    const particles = new THREE.Points(pGeo, pMat);
    world.add(particles);

    // ---------- 4. Smooth GPU Liquid Distortion Post-Processing Pass ----------
    const initDpr = Math.min(window.devicePixelRatio || 1, 2);
    const rtWidth = Math.max(1, Math.floor(window.innerWidth * initDpr));
    const rtHeight = Math.max(1, Math.floor(window.innerHeight * initDpr));

    const renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    const postScene = new THREE.Scene();
    const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const TRAIL_SIZE = 6;
    const trail = Array.from({ length: TRAIL_SIZE }, () => new THREE.Vector4(0.5, 0.5, 0, 10));
    const trailVel = Array.from({ length: TRAIL_SIZE }, () => new THREE.Vector2(0, 0));
    let trailHead = 0;
    let lastTrailUv = { x: 0.5, y: 0.5, time: 0 };

    const postUniforms = {
      tScene: { value: renderTarget.texture },
      uResolution: { value: new THREE.Vector2(rtWidth, rtHeight) },
      uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
      uTime: { value: 0 },
      uScrollVel: { value: 0 },
      uLiquidStrength: { value: mode === 'hero' ? 0.85 : 0.5 },
      uTrail: { value: trail },
      uTrailVel: { value: trailVel },
      uShiftPrimary: { value: new THREE.Color(0x2183ff) },
      uShiftBrass: { value: new THREE.Color(0xd4af6a) },
    };

    const postMat = new THREE.ShaderMaterial({
      uniforms: postUniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform vec2 uResolution;
        uniform float uAspect;
        uniform float uTime;
        uniform float uScrollVel;
        uniform float uLiquidStrength;
        uniform vec4 uTrail[6];
        uniform vec2 uTrailVel[6];
        uniform vec3 uShiftPrimary;
        uniform vec3 uShiftBrass;

        varying vec2 vUv;

        vec2 liquidFlow(vec2 uv, float t) {
          vec2 p = uv * vec2(uAspect, 1.0);
          float w1 = sin(p.y * 4.8 + t * 0.65 + cos(p.x * 3.8 - t * 0.42));
          float w2 = cos(p.x * 4.2 - t * 0.58 + sin(p.y * 5.2 + t * 0.46));
          return vec2(w1, w2) * 0.0018;
        }

        void main() {
          vec2 uv = vUv;
          vec2 offset = vec2(0.0);
          float energy = 0.0;

          if (uLiquidStrength > 0.001) {
            offset += liquidFlow(uv, uTime) * uLiquidStrength;

            float sWave = sin(uv.y * 5.5 - uTime * 3.2) * uScrollVel;
            offset.x += sWave * 0.0018 * uLiquidStrength;
            energy += abs(uScrollVel) * 0.08;

            for (int i = 0; i < 6; i++) {
              vec4 node = uTrail[i];
              float strength = node.z;
              if (strength <= 0.001) continue;

              vec2 diff = uv - node.xy;
              vec2 aspectDiff = vec2(diff.x * uAspect, diff.y);
              float dist = length(aspectDiff);
              float age = node.w;

              float radius = 0.04 + age * 0.22;
              float ring = exp(-pow((dist - radius) * 11.5, 2.0));
              float core = exp(-dist * dist * 16.0);
              float wave = sin(dist * 34.0 - age * 14.0);

              vec2 dir = dist > 0.0001 ? aspectDiff / dist : vec2(0.0);
              vec2 pull = uTrailVel[i] * core * 0.72;
              vec2 ripple = dir * (wave * ring * 0.012 + core * 0.006);

              float contrib = strength * uLiquidStrength;
              offset += (ripple + pull) * contrib;
              energy += (ring * 0.75 + core) * contrib;
            }
          }

          offset = clamp(offset, vec2(-0.04), vec2(0.04));
          vec2 sampleUv = clamp(uv + offset, vec2(0.001), vec2(0.999));

          float chroma = (0.0005 + min(energy, 1.2) * 0.0014) * uLiquidStrength;
          vec2 chromaDir = length(offset) > 0.0001 ? normalize(offset) : vec2(1.0, 0.35);

          float r = texture2D(tScene, clamp(sampleUv + chromaDir * chroma, vec2(0.001), vec2(0.999))).r;
          float g = texture2D(tScene, sampleUv).g;
          float b = texture2D(tScene, clamp(sampleUv - chromaDir * chroma * 1.15, vec2(0.001), vec2(0.999))).b;
          float a = texture2D(tScene, sampleUv).a;

          vec3 col = vec3(r, g, b);

          float sheen = clamp(energy * 0.12, 0.0, 0.2) * uLiquidStrength;
          vec3 tint = mix(uShiftPrimary, uShiftBrass, smoothstep(0.42, 0.95, uv.x));
          col += tint * sheen * (0.4 + length(offset) * 16.0);

          gl_FragColor = vec4(col, a);
        }
      `,
    });

    const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
    postScene.add(postQuad);

    // ---------- Pointer & Scroll State ----------
    const pointerNdc = { x: 0, y: 0, tx: 0, ty: 0 };
    let maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    let targetScroll = 0;
    let smoothScroll = 0;
    let prevScrollY = window.scrollY;
    let scrollVelocity = 0;
    let isTabVisible = !document.hidden;
    let rafId = null;

    const measureMaxScroll = () => {
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };
    if ('ResizeObserver' in window) {
      new ResizeObserver(measureMaxScroll).observe(document.body);
    }

    const updateScrollTarget = () => {
      const currentY = window.scrollY;
      const dy = currentY - prevScrollY;
      prevScrollY = currentY;
      scrollVelocity = THREE.MathUtils.clamp(scrollVelocity + dy * 0.0007, -0.45, 0.45);
      targetScroll = Math.min(1, Math.max(0, currentY / maxScroll));
    };

    window.addEventListener('scroll', updateScrollTarget, { passive: true });
    window.addEventListener(
      'load',
      () => {
        measureMaxScroll();
        updateScrollTarget();
      },
      { passive: true }
    );
    measureMaxScroll();
    updateScrollTarget();
    smoothScroll = targetScroll;

    window.addEventListener(
      'pointermove',
      (e) => {
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        const uvX = e.clientX / w;
        const uvY = 1.0 - e.clientY / h;

        pointerNdc.tx = uvX * 2 - 1;
        pointerNdc.ty = uvY * 2 - 1;

        const now = performance.now();
        const vx = THREE.MathUtils.clamp(uvX - lastTrailUv.x, -0.06, 0.06);
        const vy = THREE.MathUtils.clamp(uvY - lastTrailUv.y, -0.06, 0.06);
        const moveDist = Math.hypot(vx, vy);

        if (moveDist > 0.004 && now - lastTrailUv.time > 34) {
          trail[trailHead].set(uvX, uvY, Math.min(1.0, 0.36 + moveDist * 13.0), 0.0);
          trailVel[trailHead].set(vx * 1.35, vy * 1.35);
          trailHead = (trailHead + 1) % TRAIL_SIZE;
          lastTrailUv = { x: uvX, y: uvY, time: now };
        }
      },
      { passive: true }
    );

    window.addEventListener(
      'pointerleave',
      () => {
        pointerNdc.tx = 0;
        pointerNdc.ty = 0;
      },
      { passive: true }
    );

    // ---------- Camera & 3D Logo Scroll Choreography ----------
    const applyCamera = (s, t) => {
      const mobile = isMobile();

      if (mode === 'hero') {
        const scaleTarget = mobile ? 0.68 : 1.0;
        crestGroup.scale.setScalar(scaleTarget);

        // Glide crest smoothly from hero right position toward balanced backdrop depth as user scrolls
        crestGroup.position.x = THREE.MathUtils.lerp(mobile ? 0.35 : 3.55, mobile ? 0.0 : 1.35, s);
        crestGroup.position.y = THREE.MathUtils.lerp(mobile ? 0.85 : 0.45, 0.95, s) + Math.sin(t * 0.6) * 0.14;
        crestGroup.position.z = THREE.MathUtils.lerp(0.2, -2.4, s);

        // Elegant interactive tilt + scroll turn (keeps logo crisp and recognizable!)
        crestGroup.rotation.y =
          -0.24 + Math.sin(s * Math.PI * 1.35) * 0.42 + pointerNdc.x * 0.24 + Math.sin(t * 0.32) * 0.04;
        crestGroup.rotation.x = 0.06 - s * 0.14 - pointerNdc.y * 0.14;
        crestGroup.rotation.z = Math.sin(t * 0.25) * 0.02;

        // Subtle exploded-view parallax breathing along Z on scroll
        const spread = s * 0.55;
        layerBack.position.z = -spread * 0.8;
        layerFront.position.z = spread * 0.65;

        camera.position.set(
          pointerNdc.x * 0.75 + Math.sin(t * 0.22) * 0.18,
          0.95 + pointerNdc.y * 0.4 + s * 1.35,
          (mobile ? 13.8 : 11.4) + s * 2.2
        );
        camera.lookAt(mobile ? 0.1 : 1.35, 0.05, -0.4);
      } else {
        const scaleTarget = mobile ? 0.62 : 0.95;
        crestGroup.scale.setScalar(scaleTarget);
        crestGroup.position.set(mobile ? 0.2 : 2.9, 0.25 + Math.sin(t * 0.5) * 0.12, -3.4);
        crestGroup.rotation.y = -0.2 + s * 0.55 + pointerNdc.x * 0.18;
        crestGroup.rotation.x = 0.05 - pointerNdc.y * 0.1;

        camera.position.set(
          pointerNdc.x * 0.6 + Math.sin(t * 0.16) * 0.22,
          1.2 + pointerNdc.y * 0.32 + s * 0.6,
          mobile ? 14.5 : 12.6
        );
        camera.lookAt(0.5, 0.1, -2.6);
      }

      // Orbit the background brass accent light gently with pointer
      brassLight.position.set(6.5 + pointerNdc.x * 2.8, 4.2 + pointerNdc.y * 1.8, 5.2);
      orbitRing.rotation.z = -t * 0.12;
      rimRing.rotation.z = t * 0.06;
    };

    // Synchronized color-shift stops matching script.js
    const paletteStops = [
      { primary: new THREE.Color(0x2183ff), ice: new THREE.Color(0x8ed2ff), brass: new THREE.Color(0xd4af6a) },
      { primary: new THREE.Color(0x0ea5d8), ice: new THREE.Color(0x72ecff), brass: new THREE.Color(0xe2d2a8) },
      { primary: new THREE.Color(0x6366f1), ice: new THREE.Color(0xb0b8ff), brass: new THREE.Color(0xdfa778) },
      { primary: new THREE.Color(0x2183ff), ice: new THREE.Color(0x8ed2ff), brass: new THREE.Color(0xd4af6a) },
    ];

    const cPrimary = new THREE.Color();
    const cIce = new THREE.Color();
    const cBrass = new THREE.Color();

    const applyColorShift = (elapsed) => {
      const cycle = ((smoothScroll * 1.85 + elapsed * 0.045) % 1 + 1) % 1;
      const seg = cycle * (paletteStops.length - 1);
      const idx = Math.min(paletteStops.length - 2, Math.floor(seg));
      const f = seg - idx;
      const ease = f * f * (3 - 2 * f);

      const a = paletteStops[idx];
      const b = paletteStops[idx + 1];

      cPrimary.lerpColors(a.primary, b.primary, ease);
      cIce.lerpColors(a.ice, b.ice, ease);
      cBrass.lerpColors(a.brass, b.brass, ease);

      glowUniforms.uPrimary.value.copy(cPrimary);
      glowUniforms.uBrass.value.copy(cBrass);
      postUniforms.uShiftPrimary.value.copy(cPrimary);
      postUniforms.uShiftBrass.value.copy(cBrass);
      keyLight.color.copy(cIce);
      brassLight.color.copy(cBrass);
      rimLight.color.copy(cPrimary);
      gridMat.color.copy(cPrimary);
      arrowMat.emissive.copy(cPrimary).multiplyScalar(0.45);
      archMat.emissive.copy(cPrimary).multiplyScalar(0.28);

      for (let i = 0; i < syncedEdgeMats.length; i += 1) {
        syncedEdgeMats[i].color.copy(i % 2 === 0 ? cIce : cPrimary);
      }
      for (let i = 0; i < syncedBrassMats.length; i += 1) {
        syncedBrassMats[i].color.copy(cBrass);
      }
    };

    const clock = new THREE.Clock();
    let prevElapsed = 0;
    const pulsePos = new THREE.Vector3();

    const renderFrame = (elapsed, dt, useLiquid = true) => {
      applyColorShift(elapsed);

      glowUniforms.uTime.value = elapsed;
      pUniforms.uTime.value = elapsed;

      // Move luminous data pulses upward along the 3D logo growth arrow
      for (const p of pulses) {
        const u = (elapsed * 0.28 + p.offset) % 1;
        p.track.getPointAt(u, pulsePos);
        p.mesh.position.copy(pulsePos);
        const fade = Math.sin(u * Math.PI);
        p.mesh.scale.setScalar(0.55 + fade * 0.85);
        p.mesh.material.opacity = fade * 0.95 * alphaScale;
      }

      scrollVelocity *= Math.exp(-6.5 * dt);
      const trailDecay = Math.exp(-2.8 * dt);
      const velDecay = Math.exp(-5.0 * dt);
      for (let i = 0; i < TRAIL_SIZE; i += 1) {
        trail[i].w += dt * 1.45;
        trail[i].z *= trailDecay;
        trailVel[i].multiplyScalar(velDecay);
      }

      postUniforms.uTime.value = elapsed;
      postUniforms.uScrollVel.value = scrollVelocity;
      postUniforms.uLiquidStrength.value = useLiquid ? (mode === 'hero' ? 0.85 : 0.5) : 0.0;

      applyCamera(smoothScroll, elapsed);

      renderer.setRenderTarget(renderTarget);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);
    };

    const tick = () => {
      if (!isTabVisible || reducedMotion.matches) {
        rafId = null;
        return;
      }

      const elapsed = clock.getElapsedTime();
      const dt = Math.min(0.05, Math.max(0.001, elapsed - prevElapsed));
      prevElapsed = elapsed;

      const ptrEase = 1 - Math.exp(-4.5 * dt);
      const scrollEase = 1 - Math.exp(-5.5 * dt);
      pointerNdc.x += (pointerNdc.tx - pointerNdc.x) * ptrEase;
      pointerNdc.y += (pointerNdc.ty - pointerNdc.y) * ptrEase;
      smoothScroll += (targetScroll - smoothScroll) * scrollEase;

      renderFrame(elapsed, dt, true);
      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (reducedMotion.matches) {
        applyCamera(0, 1.2);
        renderFrame(1.2, 0.016, false);
        return;
      }
      if (rafId === null && isTabVisible) {
        prevElapsed = clock.getElapsedTime();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener(
      'resize',
      () => {
        measureMaxScroll();
        const w = window.innerWidth;
        const h = Math.max(1, window.innerHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        const rw = Math.max(1, Math.floor(w * dpr));
        const rh = Math.max(1, Math.floor(h * dpr));
        renderTarget.setSize(rw, rh);
        postUniforms.uResolution.value.set(rw, rh);
        postUniforms.uAspect.value = w / h;
        pUniforms.uPixelRatio.value = dpr;
        if (reducedMotion.matches) renderFrame(1.2, 0.016, false);
      },
      { passive: true }
    );

    document.addEventListener('visibilitychange', () => {
      isTabVisible = !document.hidden;
      if (isTabVisible) {
        start();
      } else if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    });

    reducedMotion.addEventListener('change', () => {
      if (reducedMotion.matches) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        renderFrame(1.2, 0.016, false);
      } else {
        start();
      }
    });

    start();
  }
}
