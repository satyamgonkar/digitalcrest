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
    scene.fog = new THREE.FogExp2(0x030912, mode === 'hero' ? 0.038 : 0.048);

    const camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      100
    );

    // Master world group gently shifts with pointer & scroll
    const world = new THREE.Group();
    scene.add(world);

    // ---------- 1. Custom GLSL Topographic Crest Terrain ----------
    const terrainSegs = isMobile() ? 76 : 128;
    const terrainGeo = new THREE.PlaneGeometry(34, 24, terrainSegs, terrainSegs);
    terrainGeo.rotateX(-Math.PI / 2);

    const terrainUniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(2.6, -1.0) },
      uPointerActive: { value: 0 },
      uScroll: { value: 0 },
      uCalm: { value: mode === 'hero' ? 0 : 0.45 },
      uIntensity: { value: mode === 'hero' ? 1.0 : 0.52 },
      uShiftSlope: { value: new THREE.Color(0x0e3070) },
      uShiftPrimary: { value: new THREE.Color(0x2183ff) },
      uShiftIce: { value: new THREE.Color(0x8ed2ff) },
      uShiftBrass: { value: new THREE.Color(0xd4af6a) },
    };

    const terrainMat = new THREE.ShaderMaterial({
      uniforms: terrainUniforms,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform vec2 uPointer;
        uniform float uPointerActive;
        uniform float uScroll;
        uniform float uCalm;

        varying float vHeight;
        varying vec2 vWorldXZ;
        varying float vFogDepth;

        float crestHeight(vec2 p, float t) {
          float waveScale = mix(1.0, 0.52, uCalm);

          // Organic fluid domain warping so ridges flow like liquid metal
          vec2 q = vec2(
            sin(p.y * 0.24 + t * 0.36) * 0.85 + cos(p.x * 0.18 - t * 0.22) * 0.55,
            cos(p.x * 0.22 - t * 0.31) * 0.85 + sin(p.y * 0.2 + t * 0.27) * 0.55
          ) * waveScale;
          vec2 wp = p + q * 0.62;

          // Twin summit ridges shifted right-of-center for hero balance
          vec2 peakA = wp - vec2(3.6, -1.8);
          float ridgeA = exp(-dot(peakA, peakA) * 0.042) * 3.95;

          vec2 peakB = wp - vec2(-4.4, -4.8);
          float ridgeB = exp(-dot(peakB, peakB) * 0.032) * 2.25;

          vec2 spine = vec2(wp.x * 0.16, wp.y * 0.42 + sin(wp.x * 0.22 + t * 0.25) * 0.65);
          float centralRidge = exp(-spine.y * spine.y * 0.35) * 0.98;

          float waves =
            sin(wp.x * 0.42 + t * 0.55) * cos(wp.y * 0.38 - t * 0.32) * 0.48 * waveScale +
            sin(wp.x * 0.92 - wp.y * 0.68 + t * 0.52) * 0.22 * waveScale +
            cos((wp.x + wp.y) * 0.24 - t * 0.24) * 0.38;

          // Subtle scroll ripple transformation
          float scrollMorph = sin(wp.x * 0.55 + uScroll * 6.2831) * 0.26 * (1.0 - uCalm * 0.55);

          // Interactive cursor elevation ripple
          vec2 dP = p - uPointer;
          float pDist = length(dP);
          float ripple = exp(-pDist * pDist * 0.12) * sin(pDist * 2.1 - t * 3.6) * 0.72 * uPointerActive;

          return ridgeA + ridgeB + centralRidge + waves + scrollMorph + ripple;
        }

        void main() {
          vec3 pos = position;
          float h = crestHeight(pos.xz, uTime);
          pos.y += h;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          vHeight = h;
          vWorldXZ = pos.xz;
          vFogDepth = -mvPosition.z;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uScroll;
        uniform vec3 uShiftSlope;
        uniform vec3 uShiftPrimary;
        uniform vec3 uShiftIce;
        uniform vec3 uShiftBrass;

        varying float vHeight;
        varying vec2 vWorldXZ;
        varying float vFogDepth;

        void main() {
          // Derivative anti-aliased topographic contour isolines
          float contourFreq = 2.6;
          float scaled = vHeight * contourFreq;
          float distToLine = abs(fract(scaled - 0.5) - 0.5) / max(fwidth(scaled), 0.0001);
          float line = 1.0 - smoothstep(0.0, 1.35, distToLine);

          // Secondary major contour every 4 levels
          float majorScaled = vHeight * (contourFreq * 0.25);
          float distMajor = abs(fract(majorScaled - 0.5) - 0.5) / max(fwidth(majorScaled), 0.0001);
          float majorLine = 1.0 - smoothstep(0.0, 1.65, distMajor);

          // Subtle architectural grid underneath
          vec2 g = abs(fract(vWorldXZ * 0.5 - 0.5) - 0.5) / max(fwidth(vWorldXZ * 0.5), vec2(0.0001));
          float grid = 1.0 - min(min(g.x, g.y), 1.0);
          grid = smoothstep(0.15, 0.85, grid) * 0.14;

          float hNorm = clamp((vHeight + 0.6) / 5.1, 0.0, 1.0);

          vec3 valley = vec3(0.015, 0.042, 0.085);
          vec3 slope  = uShiftSlope;
          vec3 cobalt = uShiftPrimary;
          vec3 ice    = uShiftIce;
          vec3 brass  = uShiftBrass;

          // Base terrain surface shading
          vec3 baseCol = mix(valley, slope, smoothstep(0.0, 0.72, hNorm));
          baseCol = mix(baseCol, cobalt * 0.38, smoothstep(0.62, 1.0, hNorm));

          // Luminous contour lines transitioning into champagne brass at peak crest
          float brassBand = smoothstep(0.68, 0.9, hNorm);
          vec3 lineColor = mix(cobalt, ice, smoothstep(0.25, 0.75, hNorm));
          lineColor = mix(lineColor, brass, brassBand * 0.88);

          // Slow travelling elevation sheen wave
          float pulse = 0.82 + 0.18 * sin(vWorldXZ.x * 0.35 - uTime * 0.9 + uScroll * 4.0);

          vec3 color = baseCol;
          color += grid * slope * 1.1;
          color = mix(color, lineColor, (line * 0.72 + majorLine * 0.92) * pulse * uIntensity);

          // Edge fade for seamless abyssal horizon
          float radial = length(vWorldXZ * vec2(0.056, 0.08));
          float edgeFade = 1.0 - smoothstep(0.58, 1.05, radial);

          // Distance depth fog
          float fogFactor = exp(-pow(vFogDepth * 0.036, 2.0));
          float alpha = clamp(edgeFade * (0.86 + majorLine * 0.14), 0.0, 1.0) * uIntensity;

          color = mix(vec3(0.012, 0.035, 0.071), color, fogFactor);
          gl_FragColor = vec4(color, alpha);
        }
      `,
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.position.set(0, -1.85, -1.5);
    world.add(terrainMesh);

    // ---------- 2. Sculpted Floating Contour Strata Stack (Hero Landmark) ----------
    const strataGroup = new THREE.Group();
    strataGroup.position.set(mode === 'hero' ? 4.4 : 3.2, mode === 'hero' ? 1.85 : 1.1, mode === 'hero' ? 0.8 : -4.2);
    strataGroup.rotation.set(0.32, -0.25, -0.14);
    world.add(strataGroup);

    const strataCount = mode === 'hero' ? 11 : 6;
    const strataRings = [];

    for (let i = 0; i < strataCount; i += 1) {
      const t = i / Math.max(1, strataCount - 1);
      // Tapered organic topographic disc stack (narrower toward summit crest)
      const radius = (mode === 'hero' ? 3.45 : 2.9) * (1.0 - Math.pow(t, 1.35) * 0.68) + 0.35;
      const segs = 128;
      const positions = [];

      for (let s = 0; s < segs; s += 1) {
        const a = (s / segs) * Math.PI * 2;
        const warp =
          1 +
          Math.sin(a * 3 + i * 0.55) * 0.09 +
          Math.cos(a * 5 - i * 0.4) * 0.045;
        positions.push(Math.cos(a) * radius * warp, 0, Math.sin(a) * radius * warp);
      }

      const ringGeo = new THREE.BufferGeometry();
      ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

      const isBrassCrest = i === strataCount - 2 || i === strataCount - 1;
      const ringColor = isBrassCrest ? 0xd4af6a : t > 0.45 ? 0x62b4ff : 0x1d75ff;
      const baseOpacity = (mode === 'hero' ? 0.82 : 0.32) * (0.28 + t * 0.72);

      const ringMat = new THREE.LineBasicMaterial({
        color: ringColor,
        transparent: true,
        opacity: isBrassCrest ? baseOpacity : baseOpacity * 0.82,
      });

      const loop = new THREE.LineLoop(ringGeo, ringMat);
      loop.position.y = (t - 0.35) * (mode === 'hero' ? 3.15 : 2.2);
      loop.userData = { baseY: loop.position.y, phase: i * 0.48, speed: 0.14 + t * 0.18, dir: i % 2 === 0 ? 1 : -1 };
      strataGroup.add(loop);
      strataRings.push(loop);
    }

    // Precision inner summit core wireframe (subtle diamond/octahedral crest beacon)
    const coreGeo = new THREE.OctahedronGeometry(mode === 'hero' ? 0.62 : 0.45, 0);
    const coreWire = new THREE.EdgesGeometry(coreGeo);
    const coreMat = new THREE.LineBasicMaterial({
      color: 0xd4af6a,
      transparent: true,
      opacity: mode === 'hero' ? 0.88 : 0.38,
    });
    const coreMesh = new THREE.LineSegments(coreWire, coreMat);
    coreMesh.position.y = mode === 'hero' ? 2.15 : 1.45;
    strataGroup.add(coreMesh);

    // Connecting vertical axis spines around the floating strata
    const spinePositions = [];
    for (let k = 0; k < 4; k += 1) {
      const ang = (k / 4) * Math.PI * 2 + 0.4;
      const r = mode === 'hero' ? 3.8 : 3.2;
      spinePositions.push(Math.cos(ang) * r, -1.6, Math.sin(ang) * r);
      spinePositions.push(Math.cos(ang) * (r * 0.25), mode === 'hero' ? 2.6 : 1.8, Math.sin(ang) * (r * 0.25));
    }
    const spineGeo = new THREE.BufferGeometry();
    spineGeo.setAttribute('position', new THREE.Float32BufferAttribute(spinePositions, 3));
    const spineMat = new THREE.LineBasicMaterial({
      color: 0x3b8aff,
      transparent: true,
      opacity: mode === 'hero' ? 0.18 : 0.08,
    });
    strataGroup.add(new THREE.LineSegments(spineGeo, spineMat));

    // ---------- 3. Floating Signal Nodes (Custom Circular GLSL Points) ----------
    const particleCount = isMobile() ? 220 : mode === 'hero' ? 520 : 240;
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
      const spreadY = Math.random() * 7.5 - 1.2;

      pPositions[i * 3] = spreadX;
      pPositions[i * 3 + 1] = spreadY;
      pPositions[i * 3 + 2] = spreadZ;

      pSizes[i] = 1.4 + Math.random() * 3.4;
      pOffsets[i] = Math.random() * Math.PI * 2;

      const pick = Math.random();
      const c = pick > 0.86 ? colBrass : pick > 0.45 ? colIce : colBlue;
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
      uOpacity: { value: mode === 'hero' ? 0.78 : 0.36 },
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
          pos.y += sin(uTime * 0.45 + aOffset) * 0.42;
          pos.x += cos(uTime * 0.22 + aOffset) * 0.2;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * uPixelRatio * (15.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;

          vColor = aColor;
          vTwinkle = 0.55 + 0.45 * sin(uTime * 1.4 + aOffset * 2.0);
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

    // ---------- 4. GPU Liquid Distortion Post-Processing Pass ----------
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

    // Ring buffer of 6 recent pointer fluid impulses (x, y in UV, strength, age)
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
      uLiquidStrength: { value: mode === 'hero' ? 1.0 : 0.65 },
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

        // Smooth ambient fluid displacement field
        vec2 liquidFlow(vec2 uv, float t) {
          vec2 p = uv * vec2(uAspect, 1.0);
          float w1 = sin(p.y * 5.2 + t * 0.72 + cos(p.x * 4.1 - t * 0.45));
          float w2 = cos(p.x * 4.6 - t * 0.64 + sin(p.y * 5.8 + t * 0.51));
          return vec2(w1, w2) * 0.0028;
        }

        void main() {
          vec2 uv = vUv;
          vec2 offset = vec2(0.0);
          float energy = 0.0;

          if (uLiquidStrength > 0.001) {
            // Subtle breathing liquid refraction across the 3D scene
            offset += liquidFlow(uv, uTime) * uLiquidStrength;

            // Gentle silk scroll-velocity wave (no harsh wobble)
            float sWave = sin(uv.y * 5.5 - uTime * 3.2) * uScrollVel;
            offset.x += sWave * 0.0018 * uLiquidStrength;
            energy += abs(uScrollVel) * 0.08;

            // Cursor fluid wake trail (swirl + radial ripple + directional drag)
            for (int i = 0; i < 6; i++) {
              vec4 node = uTrail[i];
              float strength = node.z;
              if (strength <= 0.001) continue;

              vec2 diff = uv - node.xy;
              vec2 aspectDiff = vec2(diff.x * uAspect, diff.y);
              float dist = length(aspectDiff);
              float age = node.w;

              // Expanding liquid ring + Gaussian wake envelope
              float radius = 0.04 + age * 0.22;
              float ring = exp(-pow((dist - radius) * 11.5, 2.0));
              float core = exp(-dist * dist * 16.0);
              float wave = sin(dist * 34.0 - age * 14.0);

              vec2 dir = dist > 0.0001 ? aspectDiff / dist : vec2(0.0);
              vec2 pull = uTrailVel[i] * core * 0.85;
              vec2 ripple = dir * (wave * ring * 0.016 + core * 0.008);

              float contrib = strength * uLiquidStrength;
              offset += (ripple + pull) * contrib;
              energy += (ring * 0.8 + core) * contrib;
            }
          }

          // Clamp distortion safely to keep edges clean
          offset = clamp(offset, vec2(-0.045), vec2(0.045));
          vec2 sampleUv = clamp(uv + offset, vec2(0.001), vec2(0.999));

          // Velocity-coupled chromatic refraction split (subtle prism edge)
          float chroma = (0.0005 + min(energy, 1.2) * 0.0014) * uLiquidStrength;
          vec2 chromaDir = length(offset) > 0.0001 ? normalize(offset) : vec2(1.0, 0.35);

          float r = texture2D(tScene, clamp(sampleUv + chromaDir * chroma, vec2(0.001), vec2(0.999))).r;
          float g = texture2D(tScene, sampleUv).g;
          float b = texture2D(tScene, clamp(sampleUv - chromaDir * chroma * 1.15, vec2(0.001), vec2(0.999))).b;
          float a = texture2D(tScene, sampleUv).a;

          vec3 col = vec3(r, g, b);

          // Delicate specular liquid sheen along ripple crests
          float sheen = clamp(energy * 0.14, 0.0, 0.22) * uLiquidStrength;
          vec3 tint = mix(uShiftPrimary, uShiftBrass, smoothstep(0.42, 0.95, uv.x));
          col += tint * sheen * (0.4 + length(offset) * 18.0);

          gl_FragColor = vec4(col, a);
        }
      `,
    });

    const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
    postScene.add(postQuad);

    // ---------- Pointer & Scroll State ----------
    const pointerNdc = { x: 0, y: 0, tx: 0, ty: 0 };
    const raycaster = new THREE.Raycaster();
    const hitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.85);
    const hitPoint = new THREE.Vector3();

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
    window.addEventListener('load', () => {
      measureMaxScroll();
      updateScrollTarget();
    }, { passive: true });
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

        // Feed liquid distortion impulse trail when pointer moves
        const now = performance.now();
        const vx = THREE.MathUtils.clamp(uvX - lastTrailUv.x, -0.06, 0.06);
        const vy = THREE.MathUtils.clamp(uvY - lastTrailUv.y, -0.06, 0.06);
        const moveDist = Math.hypot(vx, vy);

        if (moveDist > 0.004 && now - lastTrailUv.time > 34) {
          trail[trailHead].set(uvX, uvY, Math.min(1.0, 0.38 + moveDist * 14.0), 0.0);
          trailVel[trailHead].set(vx * 1.4, vy * 1.4);
          trailHead = (trailHead + 1) % TRAIL_SIZE;
          lastTrailUv = { x: uvX, y: uvY, time: now };
        }

        raycaster.setFromCamera(new THREE.Vector2(pointerNdc.tx, pointerNdc.ty), camera);
        if (raycaster.ray.intersectPlane(hitPlane, hitPoint)) {
          terrainUniforms.uPointer.value.set(hitPoint.x, hitPoint.z);
          terrainUniforms.uPointerActive.value = 1.0;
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

    // ---------- Camera Choreography Keyframes (Home scroll journey) ----------
    const camPosHero = [
      new THREE.Vector3(0.2, 4.1, 13.6),
      new THREE.Vector3(-2.6, 3.2, 9.8),
      new THREE.Vector3(2.4, 7.1, 10.6),
      new THREE.Vector3(-1.4, 3.7, 11.2),
      new THREE.Vector3(0.0, 5.8, 14.0),
    ];
    const camLookHero = [
      new THREE.Vector3(1.6, 0.5, -1.0),
      new THREE.Vector3(0.4, -0.3, -2.2),
      new THREE.Vector3(1.2, -0.2, -1.5),
      new THREE.Vector3(2.2, 0.6, -0.4),
      new THREE.Vector3(0.6, 0.4, -1.4),
    ];

    const posA = new THREE.Vector3();
    const posB = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    const applyCamera = (s, t) => {
      if (mode === 'hero') {
        const seg = s * (camPosHero.length - 1);
        const i = Math.min(camPosHero.length - 2, Math.floor(seg));
        const frac = seg - i;
        const eased = frac * frac * (3 - 2 * frac);

        posA.lerpVectors(camPosHero[i], camPosHero[i + 1], eased);
        posB.lerpVectors(camLookHero[i], camLookHero[i + 1], eased);

        // Mobile pulls slightly back and centers monolith neatly
        const mobilePull = isMobile() ? 3.2 : 0;
        camera.position.set(
          posA.x + pointerNdc.x * 1.15 + Math.sin(t * 0.25) * 0.22,
          posA.y + pointerNdc.y * 0.65,
          posA.z + mobilePull
        );

        lookTarget.set(
          posB.x + (isMobile() ? 0.5 : 0) + pointerNdc.x * 0.35,
          posB.y + pointerNdc.y * 0.2,
          posB.z
        );
        camera.lookAt(lookTarget);

        // Smoothly harmonize terrain calm through process/closing stages
        const calmTarget = s > 0.58 ? (s - 0.58) / 0.42 : 0;
        terrainUniforms.uCalm.value += (calmTarget * 0.65 - terrainUniforms.uCalm.value) * 0.05;

        // Fan contour strata gracefully as visitor scrolls
        strataGroup.position.x = THREE.MathUtils.lerp(isMobile() ? 1.8 : 4.4, 2.2, s);
        strataGroup.position.y = THREE.MathUtils.lerp(isMobile() ? 2.4 : 1.85, 2.45, s);
        strataGroup.rotation.y = -0.25 + s * 1.35 + pointerNdc.x * 0.18;
        strataGroup.rotation.x = 0.32 - s * 0.22 - pointerNdc.y * 0.12;
      } else {
        camera.position.set(
          pointerNdc.x * 0.8 + Math.sin(t * 0.16) * 0.35,
          4.8 + pointerNdc.y * 0.4 - s * 0.8,
          14.8 + (isMobile() ? 2.5 : 0)
        );
        camera.lookAt(0.5, 0.2, -2.5);
        strataGroup.rotation.y = -0.2 + s * 0.7 + t * 0.08;
      }
    };

    // Synchronized color-shift stops (Cobalt -> Arctic Cyan -> Royal Indigo -> Champagne Horizon)
    const paletteStops = [
      {
        slope: new THREE.Color(0x0e3070),
        primary: new THREE.Color(0x2183ff),
        ice: new THREE.Color(0x8ed2ff),
        brass: new THREE.Color(0xd4af6a),
      },
      {
        slope: new THREE.Color(0x083e57),
        primary: new THREE.Color(0x0ea5d8),
        ice: new THREE.Color(0x72ecff),
        brass: new THREE.Color(0xe2d2a8),
      },
      {
        slope: new THREE.Color(0x26246d),
        primary: new THREE.Color(0x6366f1),
        ice: new THREE.Color(0xb0b8ff),
        brass: new THREE.Color(0xdfa778),
      },
      {
        slope: new THREE.Color(0x0e3070),
        primary: new THREE.Color(0x2183ff),
        ice: new THREE.Color(0x8ed2ff),
        brass: new THREE.Color(0xd4af6a),
      },
    ];

    const cSlope = new THREE.Color();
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

      cSlope.lerpColors(a.slope, b.slope, ease);
      cPrimary.lerpColors(a.primary, b.primary, ease);
      cIce.lerpColors(a.ice, b.ice, ease);
      cBrass.lerpColors(a.brass, b.brass, ease);

      terrainUniforms.uShiftSlope.value.copy(cSlope);
      terrainUniforms.uShiftPrimary.value.copy(cPrimary);
      terrainUniforms.uShiftIce.value.copy(cIce);
      terrainUniforms.uShiftBrass.value.copy(cBrass);
      postUniforms.uShiftPrimary.value.copy(cPrimary);
      postUniforms.uShiftBrass.value.copy(cBrass);
      coreMat.color.copy(cBrass);

      for (let i = 0; i < strataRings.length; i += 1) {
        const ring = strataRings[i];
        const t = i / Math.max(1, strataRings.length - 1);
        const isBrass = i === strataRings.length - 2 || i === strataRings.length - 1;
        ring.material.color.copy(isBrass ? cBrass : t > 0.45 ? cIce : cPrimary);
      }
    };

    const clock = new THREE.Clock();
    let prevElapsed = 0;

    const renderFrame = (elapsed, dt, useLiquid = true) => {
      applyColorShift(elapsed);

      terrainUniforms.uTime.value = elapsed;
      terrainUniforms.uScroll.value = smoothScroll;
      terrainUniforms.uPointerActive.value *= Math.exp(-2.4 * dt);
      pUniforms.uTime.value = elapsed;

      // Frame-rate-independent decay for scroll velocity & fluid trail impulses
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
      postUniforms.uLiquidStrength.value = useLiquid ? (mode === 'hero' ? 1.0 : 0.65) : 0.0;

      for (const ring of strataRings) {
        ring.rotation.y = elapsed * ring.userData.speed * ring.userData.dir;
        ring.position.y =
          ring.userData.baseY +
          Math.sin(elapsed * 0.75 + ring.userData.phase) * 0.1 +
          (mode === 'hero' ? smoothScroll * (ring.userData.baseY * 0.32) : 0);
      }

      coreMesh.rotation.y = elapsed * 0.42;
      coreMesh.rotation.x = elapsed * 0.24;

      applyCamera(smoothScroll, elapsed);

      // Render 3D scene -> offscreen target -> liquid distortion pass to screen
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

      // Frame-rate-independent exponential damping (consistent across 60Hz/120Hz/144Hz)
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
