(function (root) {
  'use strict';

  /*
   * The 3D stage: draws the figure and its gear with WebGL 1.
   * Matte studio look, one soft key light with real shadows, a cool rim, black floor.
   */

  var Motion = root.IronPulseMotion, V = Motion.v;
  var MUSCLE_KEYS = ['upper_chest', 'mid_chest', 'front_delts', 'side_delts', 'rear_delts', 'traps', 'lats', 'rhomboids', 'lower_back', 'biceps', 'triceps', 'brachioradialis', 'wrist_flexors', 'pronators', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings', 'calves'];
  var MUSCLE_ATLAS_NAMES = { upper_chest: 'Upper Pectoralis Major', mid_chest: 'Pectoralis Major', front_delts: 'Anterior Deltoid', side_delts: 'Lateral Deltoid', rear_delts: 'Posterior Deltoid', traps: 'Trapezius', lats: 'Latissimus Dorsi', rhomboids: 'Rhomboids', lower_back: 'Erector Spinae', biceps: 'Biceps Brachii', triceps: 'Triceps Brachii', brachioradialis: 'Brachioradialis', wrist_flexors: 'Wrist Flexors', pronators: 'Pronator Teres', abs: 'Rectus Abdominis', obliques: 'External Obliques', glutes: 'Gluteus Maximus', quads: 'Quadriceps', hamstrings: 'Hamstrings', calves: 'Gastrocnemius' };
  var NB = Motion.BONES.length;

  /* ---------- body data ---------- */
  var bodies = {};
  function loadBody(sex) {
    if (bodies[sex]) return bodies[sex];
    var src = root.IronPulseBodies && root.IronPulseBodies[sex];
    if (!src) return null;
    var h = src.head, bin = root.atob(src.b64), buf = new Uint8Array(bin.length), i, o = 0;
    for (i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    function take(Type, n) { var a = new Type(buf.buffer, o, n); o += n * Type.BYTES_PER_ELEMENT; o = (o + 3) & ~3; return a; }
    var n = h.nv, q = take(Uint16Array, n * 3), pos = new Float32Array(n * 3);
    for (i = 0; i < n * 3; i++) pos[i] = q[i] * h.sc[i % 3] + h.lo[i % 3];
    var body = { nv: n, joints: h.joints, pos: pos, bones: take(Uint8Array, n * 4), weights: take(Uint8Array, n * 4), muscle: take(Uint8Array, n * 4), mat: take(Uint8Array, n * 2), hands: {} };
    // Refine torso/ribcage skin weights so raising arms overhead never pulls the lateral pec/armpit wall outward
    if (Motion && Motion.BONE_INDEX && h.joints && h.joints.uarm1L) {
      var bi = Motion.BONE_INDEX, chestBi = bi.chest, u2L = bi.uarm2L, u2R = bi.uarm2R, u1L = bi.uarm1L, u1R = bi.uarm1R;
      var shX = Math.abs(h.joints.uarm1L[0]), shY = h.joints.uarm1L[1];
      var bArr = new Uint8Array(body.bones), wArr = new Uint8Array(body.weights);
      for (i = 0; i < n; i++) {
        var ax = Math.abs(pos[i * 3]), py = pos[i * 3 + 1];
        var mx = Math.max(0, Math.min(1, (shX * 0.98 - ax) / (shX * 0.28)));
        var my = Math.max(0, Math.min(1, (shY - 0.015 - py) / 0.075));
        var mask = mx * mx * (3 - 2 * mx) * my * my * (3 - 2 * my);
        if (mask < 0.01) continue;
        var o4 = i * 4, moved = 0, cSlot = -1, k;
        for (k = 0; k < 4; k++) if (bArr[o4 + k] === chestBi) cSlot = k;
        for (k = 0; k < 4; k++) {
          var bn = bArr[o4 + k], wt = wArr[o4 + k];
          if (!wt) continue;
          var cut = (bn === u2L || bn === u2R) ? Math.round(wt * mask * 0.92) : ((bn === u1L || bn === u1R) ? Math.round(wt * mask * 0.68) : 0);
          if (cut > 0) { wArr[o4 + k] = wt - cut; moved += cut; }
        }
        if (moved > 0) {
          if (cSlot >= 0) wArr[o4 + cSlot] = Math.min(255, wArr[o4 + cSlot] + moved);
          else {
            var minK = 0;
            for (k = 1; k < 4; k++) if (wArr[o4 + k] < wArr[o4 + minK]) minK = k;
            if (wArr[o4 + minK] < 16) { bArr[o4 + minK] = chestBi; wArr[o4 + minK] = moved; }
          }
        }
      }
      body.bones = bArr; body.weights = wArr;
    }
    body.hi = take(Uint16Array, h.nh); body.grip = take(Int16Array, h.nh * 3); body.relax = take(Int16Array, h.nh * 3); body.dm = h.dm / 32767;
    // Precompute 3D bind centroids (left & right hemispheres) for live anatomical callout leader lines
    var centers = {};
    var mSum = [], mCnt = [], mBone = [];
    for (i = 0; i <= MUSCLE_KEYS.length; i++) { mSum.push([0, 0, 0, 0, 0, 0]); mCnt.push([0, 0]); mBone.push([0, 0]); }
    for (i = 0; i < n; i++) {
      var mo = i * 4, mid = body.muscle[mo], mw = body.muscle[mo + 1];
      if (mid > 0 && mid <= MUSCLE_KEYS.length && mw > 140) {
        var side = pos[i * 3] >= 0 ? 0 : 1, base3 = side * 3;
        mSum[mid][base3] += pos[i * 3]; mSum[mid][base3 + 1] += pos[i * 3 + 1]; mSum[mid][base3 + 2] += pos[i * 3 + 2];
        mCnt[mid][side]++;
        if (mCnt[mid][side] === 1 || (mCnt[mid][side] % 17 === 0)) mBone[mid][side] = body.bones[mo];
      }
    }
    MUSCLE_KEYS.forEach(function (mk, idx) {
      var m1 = idx + 1, cL = mCnt[m1][0], cR = mCnt[m1][1];
      centers[mk] = {
        L: cL ? { p: [mSum[m1][0] / cL, mSum[m1][1] / cL, mSum[m1][2] / cL], b: mBone[m1][0] } : null,
        R: cR ? { p: [mSum[m1][3] / cR, mSum[m1][4] / cR, mSum[m1][5] / cR], b: mBone[m1][1] } : null
      };
    });
    body.centers = centers;
    body.idx = take(Uint16Array, h.nt * 3); body.count = h.nt * 3;
    bodies[sex] = body;
    return body;
  }

  // Vertex positions and normals with the hands closed, relaxed or flat
  function handShape(body, left, right) {
    var key = left + '/' + right, i, k;
    if (body.hands[key]) return body.hands[key];
    var pos = new Float32Array(body.pos);
    for (i = 0; i < body.hi.length; i++) {
      var v = body.hi[i], kind = body.pos[v * 3] > 0 ? left : right, src = kind === 'grip' ? body.grip : (kind === 'relax' ? body.relax : null);
      if (src) for (k = 0; k < 3; k++) pos[v * 3 + k] += src[i * 3 + k] * body.dm;
    }
    var nor = new Float32Array(pos.length), ix = body.idx;
    for (i = 0; i < ix.length; i += 3) {
      var a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
      var ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      nor[a] += nx; nor[a + 1] += ny; nor[a + 2] += nz; nor[b] += nx; nor[b + 1] += ny; nor[b + 2] += nz; nor[c] += nx; nor[c + 1] += ny; nor[c + 2] += nz;
    }
    var n8 = new Int8Array(body.nv * 4);
    for (i = 0; i < body.nv; i++) {
      var l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1;
      for (k = 0; k < 3; k++) n8[i * 4 + k] = Math.round(nor[i * 3 + k] / l * 127);
    }
    return (body.hands[key] = { pos: pos, nor: n8 });
  }

  /* ---------- shaders ---------- */
  var SKIN = [
    'attribute vec3 aPos; attribute vec3 aNor; attribute vec4 aBone; attribute vec4 aWeight;',
    'uniform vec4 uDQ[' + NB * 2 + '];',
    'vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }',
    'vec3 dqPos(vec4 r, vec4 d, vec3 v) { return turn(r, v) + 2.0 * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz)); }',
    // Hybrid DQS + LBS skinning: keeps DQS volume on elbows/knees while eliminating high-angle overhead armpit bulging
    'void skin(out vec3 P, out vec3 N) {',
    '  ivec4 b = ivec4(aBone + 0.5) * 2;',
    '  vec4 r0 = uDQ[b.x], r1 = uDQ[b.y], r2 = uDQ[b.z], r3 = uDQ[b.w];',
    '  vec4 d0 = uDQ[b.x + 1], d1 = uDQ[b.y + 1], d2 = uDQ[b.z + 1], d3 = uDQ[b.w + 1];',
    '  vec4 wa = aWeight; wa /= max(dot(wa, vec4(1.0)), 1e-4);',
    '  vec4 w = wa;',
    '  if (dot(r0, r1) < 0.0) w.y = -w.y; if (dot(r0, r2) < 0.0) w.z = -w.z; if (dot(r0, r3) < 0.0) w.w = -w.w;',
    '  vec4 r = r0 * w.x + r1 * w.y + r2 * w.z + r3 * w.w;',
    '  vec4 d = d0 * w.x + d1 * w.y + d2 * w.z + d3 * w.w;',
    '  float l = length(r); vec4 rn = r / l; vec4 dn = d / l;',
    '  vec3 pDQS = dqPos(rn, dn, aPos);',
    '  float bulge = 1.0 - smoothstep(0.70, 0.955, l);',
    '  if (bulge > 0.005) {',
    '    vec3 pLBS = dqPos(r0, d0, aPos) * wa.x + dqPos(r1, d1, aPos) * wa.y + dqPos(r2, d2, aPos) * wa.z + dqPos(r3, d3, aPos) * wa.w;',
    '    P = mix(pDQS, pLBS, bulge * 0.94);',
    '  } else { P = pDQS; }',
    '  N = turn(rn, aNor);',
    '}'
  ].join('\n');
  var VS_BODY = ['precision highp float;', SKIN,
    'attribute vec2 aMat; attribute vec4 aHeat; uniform mat4 uVP; uniform mat4 uLP; uniform float uEffort; uniform vec2 uArmLift; uniform float uShrug; uniform float uScale; uniform float uSex;',
    'varying vec3 vP; varying vec3 vN; varying vec4 vHeat; varying vec2 vMat; varying vec4 vL; varying vec3 vBindP;',
    'void main() { vec3 P, N; skin(P, N); vec3 nU = normalize(N); float cloth = step(1.5, aMat.y);',
    '  float sc = max(uScale, 0.5); vec3 bp = aPos / sc; float ax = abs(bp.x); float lift = bp.x >= 0.0 ? uArmLift.x : uArmLift.y;',
    '  // Pose-space armpit/lat tuck when raising arms overhead (eliminates shoulder-socket overhang)',
    '  float pitX = smoothstep(0.15, 0.215, ax) * (1.0 - smoothstep(0.24, 0.305, ax));',
    '  float pitY = smoothstep(1.195, 1.275, bp.y) * (1.0 - smoothstep(1.33, 1.40, bp.y));',
    '  float pitMask = pitX * pitY * lift;',
    '  P.x -= sign(bp.x) * 0.032 * sc * pitMask; P.y += 0.014 * sc * pitMask;',
    '  // Masculine athletic head/jaw/brow/neck sculpt (male only; widens narrow egg silhouette into square chiseled jaw)',
    '  float isM = 1.0 - step(0.5, uSex);',
    '  if (isM > 0.5 && bp.y > 1.44 && ax < 0.12) {',
    '    float jawM = smoothstep(1.505, 1.545, bp.y) * (1.0 - smoothstep(1.575, 1.615, bp.y)) * smoothstep(0.025, 0.058, ax) * smoothstep(-0.01, 0.08, bp.z);',
    '    float chinM = smoothstep(1.500, 1.525, bp.y) * (1.0 - smoothstep(1.545, 1.575, bp.y)) * (1.0 - smoothstep(0.022, 0.045, ax)) * smoothstep(0.085, 0.135, bp.z);',
    '    float browM = smoothstep(1.618, 1.638, bp.y) * (1.0 - smoothstep(1.652, 1.675, bp.y)) * (1.0 - smoothstep(0.035, 0.062, ax)) * smoothstep(0.085, 0.135, bp.z);',
    '    float noseM = smoothstep(1.565, 1.588, bp.y) * (1.0 - smoothstep(1.622, 1.642, bp.y)) * (1.0 - smoothstep(0.004, 0.016, ax)) * smoothstep(0.115, 0.148, bp.z);',
    '    float neckM = smoothstep(1.445, 1.475, bp.y) * (1.0 - smoothstep(1.505, 1.530, bp.y)) * smoothstep(0.028, 0.055, ax);',
    '    P += nU * (0.0085 * jawM + 0.0065 * chinM + 0.0048 * browM + 0.0055 * noseM + 0.0045 * neckM) * sc;',
    '  }',
    '  // Dynamic upper-trapezius elevation during shrugs',
    '  float trapMask = smoothstep(1.39, 1.45, bp.y) * (1.0 - smoothstep(1.50, 1.54, bp.y)) * smoothstep(0.035, 0.085, ax) * (1.0 - smoothstep(0.15, 0.20, ax));',
    '  P.y += 0.022 * sc * trapMask * uShrug;',
    '  P += nU * (aHeat.a * uEffort * 0.0022 * (1.0 - cloth * 0.7));',
    '  vP = P; vN = N; vHeat = aHeat; vMat = aMat; vBindP = aPos; vL = uLP * vec4(P + nU * 0.006, 1.0); gl_Position = uVP * vec4(P, 1.0); }'].join('\n');
  var VS_PROP = ['precision highp float;',
    'attribute vec3 aPos; attribute vec3 aNor; uniform mat4 uM; uniform mat4 uVP; uniform mat4 uLP;',
    'varying vec3 vP; varying vec3 vN; varying vec4 vL; varying vec3 vO;',
    'void main() { vec4 w = uM * vec4(aPos, 1.0); vP = w.xyz; vO = aPos;',
    '  vec3 a = uM[0].xyz, b = uM[1].xyz, c = uM[2].xyz; vN = normalize(a / dot(a, a) * aNor.x + b / dot(b, b) * aNor.y + c / dot(c, c) * aNor.z);',
    '  vL = uLP * vec4(w.xyz + vN * 0.004, 1.0); gl_Position = uVP * w; }'].join('\n');
  var FS_DEPTH = ['precision highp float;', 'vec4 pack(float d) { vec4 e = fract(d * vec4(1.0, 255.0, 65025.0, 16581375.0)); return e - e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0); }',
    'void main() { gl_FragColor = pack(gl_FragCoord.z); }'].join('\n');
  var VS_BODY_DEPTH = ['precision highp float;', SKIN, 'uniform mat4 uLP;', 'void main() { vec3 P, N; skin(P, N); gl_Position = uLP * vec4(P, 1.0); }'].join('\n');
  var VS_PROP_DEPTH = 'precision highp float; attribute vec3 aPos; uniform mat4 uM; uniform mat4 uLP; void main() { gl_Position = uLP * uM * vec4(aPos, 1.0); }';

  var LIGHTING = [
    'precision highp float;',
    'uniform sampler2D uShadow; uniform vec3 uCam; uniform vec3 uLight; uniform float uTexel; uniform vec3 uFill; uniform vec3 uRimA; uniform vec3 uRimB;',
    'varying vec3 vP; varying vec3 vN; varying vec4 vL;',
    'float unpack(vec4 c) { return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }',
    'float lit(vec2 uv, float z) { return step(z, unpack(texture2D(uShadow, uv))); }',
    'float shadow() {',
    '  vec3 s = vL.xyz / vL.w * 0.5 + 0.5; if (s.x < 0.01 || s.x > 0.99 || s.y < 0.01 || s.y > 0.99) return 1.0;',
    '  float z = s.z - 0.0022, a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283, r = 0.0;',
    '  mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)) * uTexel * 2.4;',
    '  r += lit(s.xy + m * vec2(-0.94, -0.40), z); r += lit(s.xy + m * vec2(0.95, -0.77), z); r += lit(s.xy + m * vec2(-0.09, -0.93), z);',
    '  r += lit(s.xy + m * vec2(0.34, 0.29), z); r += lit(s.xy + m * vec2(-0.91, 0.46), z); r += lit(s.xy + m * vec2(-0.27, 0.05), z);',
    '  r += lit(s.xy + m * vec2(0.97, 0.18), z); r += lit(s.xy + m * vec2(0.20, 0.98), z);',
    '  return r / 8.0;',
    '}',
    'vec3 tone(vec3 c) { c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }',
    // Sculpted studio lighting: soft wrap key, subtle subsurface terminator, dual cool rims
    'vec3 shade(vec3 base, float ao, float rough, float gloss, vec3 N, vec3 X) {',
    '  float sh = shadow(); float d = dot(N, uLight); float key = smoothstep(-0.18, 1.0, d) * mix(0.11, 1.0, sh);',
    '  float wrap = smoothstep(-0.35, 0.45, d) * (1.0 - smoothstep(0.15, 0.85, d)) * mix(0.2, 1.0, sh);',
    '  float sky = 0.5 + 0.5 * N.y; vec3 amb = mix(vec3(0.024, 0.023, 0.025), vec3(0.092, 0.096, 0.108), sky) * ao;',
    '  float fill = max(dot(N, uFill), 0.0) * 0.075 * ao;',
    '  vec3 H = normalize(uLight + X); float sp = pow(max(dot(N, H), 0.0), rough) * gloss * sh;',
    '  float f = pow(1.0 - max(dot(N, X), 0.0), 2.8); float rim = f * (max(dot(N, uRimA), 0.0) + 0.75 * max(dot(N, uRimB), 0.0));',
    '  vec3 litCol = vec3(1.03, 1.0, 0.965) * key * 0.82 * mix(0.42, 1.0, ao) + vec3(0.14, 0.09, 0.08) * wrap * ao + amb + fill;',
    '  return base * litCol + vec3(sp) + vec3(0.64, 0.69, 0.78) * rim * 0.36 * ao;',
    '}'
  ].join('\n');
  var FS_BODY = [LIGHTING,
    'varying vec4 vHeat; varying vec2 vMat; varying vec3 vBindP; uniform vec3 uCloth; uniform float uPulse; uniform vec3 uSkin; uniform float uSex;',
    'float fiberPattern(vec3 bp) {',
    '  float ax = abs(bp.x), y = bp.y, z = bp.z;',
    '  // Fine medical-atlas engraved muscle striations (no thick zebra contour rings)',
    '  float pec = sin((y - ax * 0.22) * 520.0 + sin(ax * 95.0) * 0.35);',
    '  float backV = sin((y * 0.62 + ax * 0.78) * 480.0);',
    '  float delt = sin((y * 0.82 - ax * 0.56 + z * 0.22) * 520.0);',
    '  float limb = sin((ax * 0.92 + z * 0.38) * 560.0 + y * 14.0);',
    '  float core = sin((ax * 0.95 + y * 0.15) * 460.0) * 0.8 + sin(y * 145.0) * 0.2;',
    '  float isTorso = 1.0 - smoothstep(0.17, 0.23, ax);',
    '  float isUpper = smoothstep(1.16, 1.24, y) * (1.0 - smoothstep(1.42, 1.48, y));',
    '  float isDelt = smoothstep(0.16, 0.22, ax) * smoothstep(1.28, 1.36, y) * (1.0 - smoothstep(1.46, 1.52, y));',
    '  float isFront = smoothstep(-0.01, 0.05, z);',
    '  float torsoF = mix(backV, mix(core, pec, isUpper), isFront);',
    '  float f = mix(limb, torsoF, isTorso * smoothstep(0.88, 0.96, y));',
    '  f = mix(f, delt, isDelt);',
    '  float fFine = sin((y * 0.45 - ax * 0.84 + z * 0.32) * 780.0) * 0.22;',
    '  return clamp(0.32 + 0.50 * (0.5 + 0.5 * f) + 0.18 * fFine, 0.0, 1.0);',
    '}',
    'void main() {',
    '  vec3 N = normalize(vN), X = normalize(uCam - vP); if (dot(N, X) < -0.25) N = -N;',
    '  vec3 bp = vBindP; float ax = abs(bp.x), y = bp.y, z = bp.z;',
    '  // Razor-sharp per-pixel athletic shorts & female racerback sports bra (matches IronPulse reference sheet)',
    '  float yTop = mix(1.002, 0.912, uSex), yBot = mix(0.755, 0.700, uSex), xMax = mix(0.225, 0.205, uSex);',
    '  float waistDip = 0.008 * smoothstep(0.04, 0.11, z) * (1.0 - smoothstep(0.03, 0.11, ax));',
    '  float shorts = smoothstep(yBot - 0.003, yBot + 0.003, y) * (1.0 - smoothstep(yTop - waistDip - 0.003, yTop - waistDip + 0.003, y)) * (1.0 - smoothstep(xMax - 0.005, xMax + 0.005, ax));',
    '  float wb = shorts * smoothstep(yTop - waistDip - 0.030, yTop - waistDip - 0.025, y);',
    '  // Red drawstring knot + twin cords + side-hem V-notch + subtle left-thigh pulse emblem',
    '  float cordX = min(abs(bp.x - 0.012), abs(bp.x + 0.012));',
    '  float cords = shorts * smoothstep(0.07, 0.11, z) * (1.0 - smoothstep(0.0045, 0.007, cordX)) * smoothstep(yTop - 0.095, yTop - 0.088, y) * (1.0 - smoothstep(yTop - 0.014, yTop - 0.008, y));',
    '  float knot = shorts * smoothstep(0.07, 0.11, z) * (1.0 - smoothstep(0.012, 0.017, length(vec2(bp.x, (y - (yTop - 0.020)) * 1.4))));',
    '  float notch = shorts * smoothstep(xMax - 0.085, xMax - 0.055, ax) * (1.0 - smoothstep(yBot + 0.024, yBot + 0.030, y)) * (1.0 - smoothstep(0.012, 0.018, abs(z - 0.012)));',
    '  float redTrim = clamp(max(max(cords, knot), notch), 0.0, 1.0);',
    '  // Female charcoal-black racerback sports bra',
    '  float braBand = uSex * smoothstep(1.092, 1.098, y) * (1.0 - smoothstep(1.242, 1.248, y)) * (1.0 - smoothstep(0.175, 0.185, ax));',
    '  float braBackCut = smoothstep(-0.01, 0.03, z) + (1.0 - smoothstep(0.052 + max(0.0, 1.24 - y) * 0.42, 0.062 + max(0.0, 1.24 - y) * 0.42, ax));',
    '  float braStraps = uSex * smoothstep(1.23, 1.24, y) * (1.0 - smoothstep(1.345, 1.355, y)) * smoothstep(0.048, 0.054, ax) * (1.0 - smoothstep(0.088, 0.094, ax)) * (1.0 - smoothstep(-0.08, -0.09, z));',
    '  float bra = clamp(braBand * clamp(braBackCut, 0.0, 1.0) + braStraps, 0.0, 1.0);',
    '  float cloth = clamp(max(shorts, bra), 0.0, 1.0);',
    '  float aoRaw = clamp(vMat.x / 255.0, 0.0, 1.0);',
    '  float ndv = max(dot(N, X), 0.0);',
    '  // Calibrated WeightTraining.guide Medical-Atlas Ecorche (linear-space calibrated for crisp contrast on light studio stage)',
    '  float grooveInk = 1.0 - smoothstep(0.22, 0.68, aoRaw);',
    '  float silInk = 1.0 - smoothstep(0.18, 0.40, ndv);',
    '  float valley = smoothstep(0.14, 0.86, aoRaw);',
    '  vec3 np = bp / mix(1.0, 0.888, uSex); float nax = abs(np.x); float fib = fiberPattern(np);',
    '  float headMask = smoothstep(1.49, 1.535, np.y) * (1.0 - smoothstep(0.085, 0.115, nax));',
    '  // Athletic short-fade haircut & subtle sculpted brow/cheek/jaw shading (WeightTraining.guide look)',
    '  float hairLine = 1.656 - 0.032 * smoothstep(0.025, 0.068, nax) - 0.095 * (1.0 - smoothstep(-0.02, 0.075, np.z));',
    '  float hairCap = headMask * smoothstep(hairLine - 0.006, hairLine + 0.008, np.y);',
    '  float hairFade = headMask * smoothstep(1.565, 1.615, np.y) * (1.0 - smoothstep(0.02, 0.075, np.z)) * smoothstep(0.035, 0.068, nax);',
    '  float hair = clamp(max(hairCap, hairFade * 0.65), 0.0, 1.0);',
    '  float browShd = headMask * (1.0 - hair) * smoothstep(1.612, 1.628, np.y) * (1.0 - smoothstep(1.638, 1.652, np.y)) * smoothstep(0.012, 0.038, nax) * (1.0 - smoothstep(0.048, 0.064, nax)) * smoothstep(0.09, 0.135, np.z);',
    '  float jawShd = headMask * (1.0 - hair) * smoothstep(1.500, 1.518, np.y) * (1.0 - smoothstep(1.535, 1.555, np.y)) * smoothstep(0.025, 0.062, nax);',
    '  float faceMold = 1.0 - 0.28 * browShd - 0.22 * jawShd;',
    '  // Refined anatomical graphite-grey muscle fibers (crisp muscle tone without zebra striping)',
    '  float skinFib = mix(1.0, 0.84 + 0.20 * fib, (1.0 - headMask) * (1.0 - cloth));',
    '  vec3 skinTone = vec3(0.56, 0.59, 0.64) * mix(0.36, 1.12, valley) * skinFib * faceMold;',
    '  float hairGrain = 0.88 + 0.16 * sin((np.x * 420.0 + np.z * 360.0));',
    '  skinTone = mix(skinTone, vec3(0.055, 0.062, 0.075) * hairGrain, hair);',
    '  float rib = 1.0 - 0.12 * wb * sin(y * 620.0);',
    '  vec3 clothCol = mix(vec3(0.045, 0.05, 0.06) * rib, vec3(0.76, 0.05, 0.04), redTrim);',
    '  vec3 clothTone = clothCol * mix(0.55, 1.12, valley);',
    '  vec3 base = mix(skinTone, clothTone, cloth);',
    '  float h = vHeat.a * mix(1.0, 0.45, cloth);',
    '  // Illustrated ecorche active muscle: vivid striated crimson belly fading into pale tendon fascia',
    '  float tendonRim = smoothstep(0.05, 0.24, h) * (1.0 - smoothstep(0.36, 0.66, h));',
    '  float activeFib = mix(0.66, 1.24, fib);',
    '  vec3 bellyCol = vHeat.rgb * mix(0.36, 1.08, valley) * activeFib;',
    '  vec3 tendonCol = vec3(0.76, 0.78, 0.82) * mix(0.78, 1.08, fib);',
    '  vec3 heatCol = mix(bellyCol, tendonCol, tendonRim * 0.42);',
    '  base = mix(base, heatCol, smoothstep(0.04, 0.80, h));',
    '  // Crisp directional medical-atlas studio shading with strong muscle-volume modeling',
    '  float sh = shadow(); float nl = dot(N, uLight);',
    '  float cel = mix(0.30, 1.05, smoothstep(-0.22, 0.72, nl)) * mix(0.68, 1.0, sh);',
    '  float fillL = max(dot(N, uFill), 0.0) * 0.16;',
    '  vec3 c = base * (cel + fillL + 0.11 * (0.5 + 0.5 * N.y));',
    '  // Crisp muscle-separation cavity ink + subtle studio edge rim so the figure pops cleanly off the dark obsidian stage',
    '  vec3 inkCol = vec3(0.03, 0.035, 0.045);',
    '  c = mix(c, inkCol, clamp(grooveInk * 0.62 * (1.0 - cloth * 0.55), 0.0, 0.72));',
    '  float studioRim = pow(1.0 - ndv, 2.6) * (0.28 + 0.35 * max(dot(N, uRimA), 0.0));',
    '  c += vec3(0.58, 0.66, 0.78) * studioRim * (1.0 - cloth * 0.45);',
    '  c += vHeat.rgb * h * activeFib * (0.04 + 0.07 * uPulse);',
    '  gl_FragColor = vec4(tone(c), 1.0);',
    '}'].join('\n');
  var FS_PROP = [LIGHTING,
    'uniform vec3 uColor; uniform vec2 uSurf; uniform float uFloor; uniform vec3 uFloorCol; varying vec3 vO;',
    'void main() {',
    '  vec3 N = normalize(vN), X = normalize(uCam - vP);',
    '  if (uFloor > 0.5) { float r = length(vP.xz); float s = shadow(); float glow = exp(-r * r * 0.52); vec2 g = abs(fract(vP.xz * 2.0 - 0.5) - 0.5); float grid = (1.0 - smoothstep(0.012, 0.028, min(g.x, g.y))) * exp(-r * r * 0.42) * 0.24; float a = max(max(glow * 0.55, grid), (1.0 - s) * 0.75) * smoothstep(2.9, 1.2, r); vec3 c = (uFloorCol * glow + vec3(0.24, 0.25, 0.29) * grid) * mix(0.14, 1.0, s); gl_FragColor = vec4(c * a, a); return; }',
    '  if (dot(N, X) < 0.0) N = -N;',
    '  gl_FragColor = vec4(tone(shade(uColor, 0.9, uSurf.x, uSurf.y, N, X)), 1.0);',
    '}'].join('\n');

  /* ---------- small meshes ---------- */
  function lathe(profile, seg) { // profile: [radius, y] pairs, hard edges between segments
    var pos = [], nor = [], idx = [];
    for (var s = 0; s < profile.length - 1; s++) {
      var a = profile[s], b = profile[s + 1], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1, nr = dy / l, ny = -dr / l, base = pos.length / 3;
      for (var i = 0; i <= seg; i++) {
        var t = i / seg * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
        pos.push(a[0] * c, a[1], a[0] * sn, b[0] * c, b[1], b[0] * sn); nor.push(nr * c, ny, nr * sn, nr * c, ny, nr * sn);
        if (i < seg) { var k = base + i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
      }
    }
    return { pos: pos, nor: nor, idx: idx };
  }
  function roundBox(r) { // unit box whose edge radius is r of each side, normals smoothed
    var pos = [], nor = [], idx = [], n = 5, st = [-0.5, -0.5 + r * 0.35, -0.5 + r, 0.5 - r, 0.5 - r * 0.35, 0.5];
    [[0, 1, 2], [1, 2, 0], [2, 0, 1]].forEach(function (ax) {
      [-1, 1].forEach(function (sg) {
        var base = pos.length / 3;
        for (var i = 0; i <= n; i++) for (var j = 0; j <= n; j++) {
          var p = [0, 0, 0]; p[ax[0]] = sg * 0.5; p[ax[1]] = st[i]; p[ax[2]] = st[j];
          var c = p.map(function (v) { return Math.max(-0.5 + r, Math.min(0.5 - r, v)); }), d = V.norm(V.sub(p, c));
          var q = V.add(c, V.mul(d, r)); pos.push(q[0], q[1], q[2]); nor.push(d[0], d[1], d[2]);
          if (i < n && j < n) { var k = base + i * (n + 1) + j; idx.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1); }
        }
      });
    });
    return { pos: pos, nor: nor, idx: idx };
  }
  function sphere(seg) { var pr = []; for (var i = 0; i <= seg; i++) { var a = -Math.PI / 2 + Math.PI * i / seg; pr.push([Math.cos(a), Math.sin(a)]); } var m = lathe(pr, seg * 2); m.nor = m.pos.slice(); return m; }
  var SHAPES = {
    box: function () { return roundBox(0.04); }, pad: function () { return roundBox(0.22); },
    rod: function () { return lathe([[0, -0.5], [1, -0.5], [1, 0.5], [0, 0.5]], 18); },
    plate: function () { return lathe([[0, -0.5], [0.2, -0.5], [0.22, -0.34], [0.72, -0.34], [0.78, -0.5], [0.97, -0.5], [1, -0.38], [1, 0.38], [0.97, 0.5], [0.78, 0.5], [0.72, 0.34], [0.22, 0.34], [0.2, 0.5], [0, 0.5]], 40); },
    hex: function () { return lathe([[0, -0.5], [0.8, -0.5], [1, -0.34], [1, 0.34], [0.8, 0.5], [0, 0.5]], 6); },
    ball: function () { return sphere(16); }, floor: function () { return { pos: [-3, 0, -3, 3, 0, -3, 3, 0, 3, -3, 0, 3], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], idx: [0, 2, 1, 0, 3, 2] }; }
  };
  var MATERIAL = { // colour, specular power, specular strength
    steel: [[0.50, 0.51, 0.53], 60, 0.75], frame: [[0.040, 0.041, 0.045], 40, 0.16], rubber: [[0.028, 0.028, 0.031], 22, 0.09],
    pad: [[0.055, 0.054, 0.056], 20, 0.10], box: [[0.075, 0.073, 0.072], 14, 0.04], towel: [[0.42, 0.40, 0.37], 8, 0.02], red: [[0.55, 0.018, 0.012], 26, 0.12]
  };

  /* ---------- gear ---------- */
  function Gear() { this.list = []; this.W = null; this.s = 1; }
  function basis(dir) { var u = V.norm(dir), r = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = V.norm(V.cross(r, u)), z = V.cross(x, u); return [x, u, z]; }
  Gear.prototype = {
    put: function (shape, mat, c, b, sx, sy, sz) {
      this.list.push({ shape: shape, mat: mat, m: new Float32Array([b[0][0] * sx, b[0][1] * sx, b[0][2] * sx, 0, b[1][0] * sy, b[1][1] * sy, b[1][2] * sy, 0, b[2][0] * sz, b[2][1] * sz, b[2][2] * sz, 0, c[0], c[1], c[2], 1]) });
    },
    // Fixed pieces are given in male-figure units and scale with the lifter
    box: function (x, y, z, sx, sy, sz, mat) { var k = this.s; this.put('box', mat || 'frame', [x * k, y * k, z * k], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], sx * k, sy * k, sz * k); },
    pad: function (x, y, z, sx, sy, sz) { var k = this.s; this.put('pad', 'pad', [x * k, y * k, z * k], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], sx * k, sy * k, sz * k); },
    slab: function (a, b, w, t, mat) { var k = this.k(a), q = this.k(b), d = V.sub(q, k), u = V.norm(d), x = Math.abs(u[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0], n = V.cross(x, u); this.put(mat === 'pad' ? 'pad' : 'box', mat, V.mul(V.add(k, q), 0.5), [x, u, n], w * this.s, V.len(d), t * this.s); },
    k: function (p) { return p.world ? p : V.mul(p, this.s); },
    rod: function (a, b, r, mat) { a = this.k(a); b = this.k(b); var d = V.sub(b, a); if (V.len(d) < 1e-4) return; this.put('rod', mat || 'steel', V.mul(V.add(a, b), 0.5), basis(d), r, V.len(d), r); },
    cable: function (a, b) { this.rod(a, b, 0.0045, 'steel'); },
    strap: function (a, b) { this.rod(a, b, 0.012, 'towel'); },
    disc: function (c, axis, r, t, mat) { this.put('plate', mat || 'rubber', this.k(c), basis(axis), r * this.s, t * this.s, r * this.s); },
    ball: function (c, r) { r *= this.s; this.put('ball', 'rubber', this.k(c), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], r, r, r); },
    hold: function (s, half, r, mat) { var c = this.W['grip' + s], a = V.mul(this.W['axis' + s], half); this.rod(world(V.sub(c, a)), world(V.add(c, a)), r || 0.013, mat || 'steel'); },
    straightBar: function (half, r) { var l = this.W.gripL, q = this.W.gripR, m = V.mul(V.add(l, q), 0.5), u = V.norm(V.sub(l, q)); this.rod(world(V.sub(m, V.mul(u, half))), world(V.add(m, V.mul(u, half))), r || 0.015, 'steel'); },
    barbell: function (half, plates) {
      var l = this.W.gripL, q = this.W.gripR, m = V.mul(V.add(l, q), 0.5), u = V.norm(V.sub(l, q)), self = this, H = half || 1.05, inner = half ? H - 0.16 : 0.66;
      function at(d) { return world(V.add(m, V.mul(u, d))); }
      this.rod(at(-H), at(H), 0.0135, 'steel');
      var set = [[0.222, 0.036], [0.222, 0.036], [0.165, 0.026]].slice(0, plates || 2); if (half) set = [[0.115, 0.03]];
      [-1, 1].forEach(function (s) {
        self.rod(at(s * (inner - 0.02)), at(s * inner), 0.036, 'steel'); self.rod(at(s * inner), at(s * H), 0.024, 'steel');
        var d = inner; set.forEach(function (p) { self.put('plate', 'rubber', at(s * (d + p[1] / 2)), basis(u), p[0], p[1], p[0]); d += p[1] + 0.003; });
        self.rod(at(s * d), at(s * (d + 0.025)), 0.034, 'steel');
      });
    },
    dumbbellAt: function (c, axis, size) { size = size || 1; c = this.k(c); var u = V.norm(axis), self = this; this.rod(world(V.sub(c, V.mul(u, 0.075))), world(V.add(c, V.mul(u, 0.075))), 0.0145, 'steel'); [-1, 1].forEach(function (s) { self.put('hex', 'rubber', V.add(c, V.mul(u, s * (0.075 + 0.036 * size))), basis(u), 0.064 * size, 0.078 * size, 0.064 * size); }); },
    dumbbell: function (s, size) { this.dumbbellAt(world(this.W['grip' + s]), this.W['axis' + s], size); },
    kettlebell: function (c, dir) { c = this.k(c); var b = V.add(c, V.mul(dir, 0.15)), x = [0.062, 0, 0]; this.put('ball', 'rubber', b, basis(dir), 0.092, 0.092, 0.092); this.rod(world(V.sub(c, x)), world(V.add(c, x)), 0.0155, 'rubber'); this.rod(world(V.add(c, x)), world(V.add(b, V.mul(x, 0.9))), 0.0145, 'rubber'); this.rod(world(V.sub(c, x)), world(V.sub(b, V.mul(x, 0.9))), 0.0145, 'rubber'); }
  };
  function world(p) { var q = [p[0], p[1], p[2]]; q.world = true; return q; }

  /* ---------- matrices ---------- */
  function mat4Mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
  function look(e, t, up) { var z = V.norm(V.sub(e, t)), x = V.norm(V.cross(up || [0, 1, 0], z)), y = V.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]); }
  function persp(f, a, n, r) { var t = 1 / Math.tan(f / 2), o = new Float32Array(16); o[0] = t / a; o[5] = t; o[10] = (r + n) / (n - r); o[11] = -1; o[14] = 2 * r * n / (n - r); return o; }
  function ortho(w, h, n, f) { var o = new Float32Array(16); o[0] = 1 / w; o[5] = 1 / h; o[10] = -2 / (f - n); o[14] = -(f + n) / (f - n); o[15] = 1; return o; }

  function program(gl, vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (it) {
      var s = gl.createShader(it[0]); gl.shaderSource(s, it[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && root.console) root.console.warn('IronPulse shader', gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    ['aPos', 'aNor', 'aBone', 'aWeight', 'aMat', 'aHeat'].forEach(function (n, i) { gl.bindAttribLocation(p, i, n); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p: p, u: u };
  }

  /*
   * options:
   *   get()         -> { sex, move, heat: { muscle: [r, g, b, amount] }, cloth, u }   read every frame
   *   interactive   drag to turn, pinch to zoom
   *   onPick(key)   tap on a muscle
   *   onFrame(info) after every drawn frame
   *   sway          slow drift of the camera
   *   zoom, lift, shift   framing tweaks
   */
  function create(canvas, options) {
    options = options || {};
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !!options.still, powerPreference: 'high-performance' });
    if (!gl) return null;
    var P = { body: program(gl, VS_BODY, FS_BODY), prop: program(gl, VS_PROP, FS_PROP), bodyD: program(gl, VS_BODY_DEPTH, FS_DEPTH), propD: program(gl, VS_PROP_DEPTH, FS_DEPTH) };
    if (!P.body || !P.prop || !P.bodyD || !P.propD) return null;
    var SM = 1024, tex = gl.createTexture(), fb = gl.createFramebuffer(), rb = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SM, SM, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (t) { gl.texParameteri(gl.TEXTURE_2D, t[0], t[1]); });
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SM, SM);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    function buffer(data, target, usage) { var b = gl.createBuffer(); gl.bindBuffer(target || gl.ARRAY_BUFFER, b); gl.bufferData(target || gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); return b; }
    var shapes = {}, models = {}, heatKey = '', heatBuf = gl.createBuffer(), dq = new Float32Array(NB * 8), gear = new Gear();
    function shape(name) {
      if (!shapes[name]) { var m = SHAPES[name](); shapes[name] = { pos: buffer(new Float32Array(m.pos)), nor: buffer(new Float32Array(m.nor)), idx: buffer(new Uint16Array(m.idx), gl.ELEMENT_ARRAY_BUFFER), n: m.idx.length }; }
      return shapes[name];
    }
    function model(sex) {
      if (models[sex]) return models[sex];
      var b = loadBody(sex); if (!b) return null;
      return (models[sex] = { body: b, bone: buffer(b.bones), weight: buffer(b.weights), mat: buffer(b.mat), idx: buffer(b.idx, gl.ELEMENT_ARRAY_BUFFER), hands: {} });
    }
    function hands(m, l, r) { var k = l + r; if (!m.hands[k]) { var s = handShape(m.body, l, r); m.hands[k] = { pos: buffer(s.pos), nor: buffer(s.nor) }; } return m.hands[k]; }
    // Muscle colours are written per vertex, so edges between muscles stay soft
    function setHeat(sex, body, heat) {
      var key = sex + JSON.stringify(heat || {});
      if (key === heatKey) return; heatKey = key;
      var out = new Uint8Array(body.nv * 4), mu = body.muscle, cols = [null];
      MUSCLE_KEYS.forEach(function (k) { cols.push(heat && heat[k] ? heat[k] : null); });
      for (var i = 0; i < body.nv; i++) {
        var o = i * 4, a = cols[mu[o]], b = cols[mu[o + 2]], wa = a ? mu[o + 1] / 255 * a[3] : 0, wb = b ? mu[o + 3] / 255 * b[3] : 0, w = Math.max(wa, wb), t = wa + wb;
        if (t < 0.004) { var z = a || b; if (z) { out[o] = z[0]; out[o + 1] = z[1]; out[o + 2] = z[2]; } continue; }
        for (var c = 0; c < 3; c++) out[o + c] = ((a ? a[c] * wa : 0) + (b ? b[c] * wb : 0)) / t;
        out[o + 3] = w * 255;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, heatBuf); gl.bufferData(gl.ARRAY_BUFFER, out, gl.DYNAMIC_DRAW);
    }
    function attr(i, buf, size, type, normalized) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, !!normalized, type === gl.BYTE ? 4 : 0, 0); }
    function drawBody(pr, m, h, depth) {
      attr(0, h.pos, 3, gl.FLOAT); attr(1, h.nor, 3, gl.BYTE, true); attr(2, m.bone, 4, gl.UNSIGNED_BYTE); attr(3, m.weight, 4, gl.UNSIGNED_BYTE, true);
      if (!depth) { attr(4, m.mat, 2, gl.UNSIGNED_BYTE); attr(5, heatBuf, 4, gl.UNSIGNED_BYTE, true); }
      gl.uniform4fv(pr.u.uDQ, dq); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idx); gl.drawElements(gl.TRIANGLES, m.body.count, gl.UNSIGNED_SHORT, 0);
      for (var i = 2; i < 6; i++) gl.disableVertexAttribArray(i);
    }
    function drawShape(pr, it) { var s = shape(it.shape); attr(0, s.pos, 3, gl.FLOAT); attr(1, s.nor, 3, gl.FLOAT); gl.uniformMatrix4fv(pr.u.uM, false, it.m); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.idx); gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0); }

    var view = { yaw: 30, pitch: 6, zoom: 1, x: 0, y: 0.9, z: 0, h: 1.9, w: 1, moved: false }, target = null, sway = 0, last = null, curMove = '', prevW = null, blendT = 1, velYaw = 0, velPitch = 0;
    // Fit the whole rep in view: project the lifter at three points of the movement and centre the result
    function frameMove(mv, J, k) {
      var c = mv.cam || [30, 6], yaw = options.yaw != null ? options.yaw : c[0], pitch = options.pitch != null ? options.pitch : c[1];
      target = Object.assign({ yaw: yaw, pitch: pitch }, fit(mv, J, k, yaw, pitch));
    }
    function fit(mv, J, k, yaw, pitch) {
      var a = yaw * Math.PI / 180, b = pitch * Math.PI / 180, x = [Math.cos(a), 0, -Math.sin(a)], y = [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)], lo = [9, 9], hi = [-9, -9], cz = 0, n = 0;
      [0, 0.5, 1].forEach(function (p) {
        var W = Motion.solve(J, mv.pose(p), k);
        var held = mv.gear ? [W.gripL, W.gripR].reduce(function (l, g) { return l.concat([V.add(g, [0, 0.17 * k, 0]), V.add(g, [0, -0.1 * k, 0])]); }, []) : [];
        [V.add(W.head.p, V.qRot(W.head.q, [0, 0.16 * k, 0]))].concat(held, ['pelvis', 'gripL', 'gripR', 'footL', 'footR', 'toeL', 'toeR', 'shinL', 'shinR', 'farm1L', 'farm1R'].map(function (b1) { return W[b1].p || W[b1]; })).forEach(function (q) {
          var sx = V.dot(q, x), sy = V.dot(q, y); lo = [Math.min(lo[0], sx), Math.min(lo[1], sy)]; hi = [Math.max(hi[0], sx), Math.max(hi[1], sy)]; cz += q[2]; n++;
        });
      });
      var h = hi[1] - lo[1] + 0.22, w = hi[0] - lo[0] + 0.34, mx = (hi[0] + lo[0]) / 2, my = (hi[1] + lo[1]) / 2;
      // Centre of the view, back in world space and in male units
      return { x: (x[0] * mx + y[0] * my) / k, y: y[1] * my / k, z: (x[2] * mx + y[2] * my) / k, h: Math.max(h, 0.85) / k, w: w / k };
    }

    function draw(state, u) {
      var mv = Motion.MOVES[state.move] || Motion.MOVES.idle, sex = state.sex === 'female' ? 'female' : 'male', m = model(sex);
      if (!m) return null;
      var k = Motion.SCALE[sex], ph = Motion.repPhase(mv, u);
      var goal = (state.badForm && Motion.badPose) ? Motion.badPose(state.move, mv, ph.p) : mv.pose(ph.p);
      var W = Motion.solve(m.body.joints, goal, k, { time: time, effort: ph.effort || 0, idle: !!mv.idle, still: !!options.still });
      if (curMove !== state.move) {
        var first = !curMove;
        if (!first && !options.still && last && last.W) { prevW = last.W; blendT = 0; }
        curMove = state.move; frameMove(mv, m.body.joints, k); view.moved = false;
        if (first || options.still) { Object.assign(view, target); target = null; }
      }
      if (prevW && blendT < 1 && !options.still) {
        var bt = 1 - Math.pow(1 - blendT, 3);
        W = Motion.blend(prevW, W, bt);
        if (blendT >= 0.999) prevW = null;
      }
      Motion.toDualQuats(W, m.body.joints, dq);
      if (target && !view.moved) { var e = 0.12; ['yaw', 'pitch', 'x', 'y', 'z', 'h', 'w'].forEach(function (n) { view[n] += (target[n] - view[n]) * e; }); }

      var dpr = Math.min(options.still ? 3 : 2, root.devicePixelRatio || 1), cw = options.width || canvas.clientWidth || 300, ch = options.height || canvas.clientHeight || 300, w = Math.round(cw * dpr), h = Math.round(ch * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      setHeat(sex, m.body, state.heat);
      var hs = mv.hands, hl = (hs && hs.L) || (typeof hs === 'string' ? hs : 'grip'), hr = (hs && hs.R) || (typeof hs === 'string' ? hs : 'grip'), hb = hands(m, hl, hr);
      gear.list = []; gear.W = {}; gear.s = k;
      Object.keys(W).forEach(function (n) { gear.W[n] = Array.isArray(W[n]) ? world(W[n]) : { p: world(W[n].p), q: W[n].q }; });
      // Gear code mixes figure positions with fixed ones, so hand it figure positions in fixed units
      var G = {}; Object.keys(W).forEach(function (n) { G[n] = Array.isArray(W[n]) ? V.mul(W[n], n.slice(0, 4) === 'grip' ? 1 / k : 1) : { p: V.mul(W[n].p, 1 / k), q: W[n].q }; });
      if (mv.gear) mv.gear(gear, G);

      /* shadow pass */
      var ly = view.yaw * Math.PI / 180, LIGHT = V.norm([-0.62 * Math.cos(ly) + 0.55 * Math.sin(ly), 1.0, 0.62 * Math.sin(ly) + 0.55 * Math.cos(ly)]); // the key light walks round with the camera
      var mid = [view.x * k * 0.5, 0.85 * k, view.z * k * 0.5], lp = mat4Mul(ortho(1.75, 1.75, 0.5, 8), look(V.add(mid, V.mul(LIGHT, 4)), mid));
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SM, SM); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(P.propD.p); gl.uniformMatrix4fv(P.propD.u.uLP, false, lp); gear.list.forEach(function (it) { drawShape(P.propD, it); });
      gl.useProgram(P.bodyD.p); gl.uniformMatrix4fv(P.bodyD.u.uLP, false, lp); drawBody(P.bodyD, m, hb, true);

      /* picture */
      var aspect = w / h, fov = 28 * Math.PI / 180, half = Math.tan(fov / 2), dist = Math.max(view.h, view.w / aspect * 0.94) * k / (2 * half) * (options.zoom || 1) * view.zoom * 1.06 + 0.2;
      var yr = (view.yaw + sway) * Math.PI / 180, pr = view.pitch * Math.PI / 180, t = [view.x * k, view.y * k + (options.lift || 0), view.z * k];
      var eye = V.add(t, [Math.sin(yr) * Math.cos(pr) * dist, Math.sin(pr) * dist, Math.cos(yr) * Math.cos(pr) * dist]);
      if (eye[1] < 0.06) eye[1] = 0.06;
      var pm = persp(fov, aspect, 0.1, 20); pm[8] = options.shift || 0; pm[9] = options.drop || 0;
      var vp = mat4Mul(pm, look(eye, t));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      function cam3(v) { return V.norm([v[0] * Math.cos(ly) + v[2] * Math.sin(ly), v[1], -v[0] * Math.sin(ly) + v[2] * Math.cos(ly)]); }
      function common(q) { gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.uVP, false, vp); gl.uniformMatrix4fv(q.u.uLP, false, lp); gl.uniform3fv(q.u.uCam, eye); gl.uniform3fv(q.u.uLight, LIGHT); gl.uniform3fv(q.u.uFill, cam3([0.75, 0.15, 0.7])); gl.uniform3fv(q.u.uRimA, cam3([0.8, 0.35, -0.75])); gl.uniform3fv(q.u.uRimB, cam3([-0.85, 0.3, -0.6])); gl.uniform1i(q.u.uShadow, 0); gl.uniform1f(q.u.uTexel, 1 / SM); }
      common(P.prop); gl.uniform1f(P.prop.u.uFloor, 1); gl.uniform3fv(P.prop.u.uFloorCol, options.floor || [0.075, 0.074, 0.078]); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      if (eye[1] > 0.01) drawShape(P.prop, { shape: 'floor', m: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) });
      gl.depthMask(true); gl.disable(gl.BLEND); gl.uniform1f(P.prop.u.uFloor, 0);
      gear.list.forEach(function (it) { var a = MATERIAL[it.mat] || MATERIAL.frame; gl.uniform3fv(P.prop.u.uColor, a[0]); gl.uniform2f(P.prop.u.uSurf, a[1], a[2]); drawShape(P.prop, it); });
      var uDirL = V.norm(V.sub(W.farm1L.p, W.uarm1L.p)), uDirR = V.norm(V.sub(W.farm1R.p, W.uarm1R.p));
      var liftL = Math.max(0, Math.min(1, (uDirL[1] + 0.15) / 0.95)), liftR = Math.max(0, Math.min(1, (uDirR[1] + 0.15) / 0.95));
      var shrg = (goal && goal.arms && goal.arms.L && goal.arms.L.shrug) ? Math.max(0, Math.min(1, goal.arms.L.shrug / 24)) : 0;
      common(P.body); gl.uniform3fv(P.body.u.uSkin, [0.84, 0.86, 0.89]); gl.uniform3fv(P.body.u.uCloth, [0.08, 0.085, 0.095]); gl.uniform1f(P.body.u.uSex, sex === 'female' ? 1.0 : 0.0); gl.uniform1f(P.body.u.uPulse, ph.effort != null ? ph.effort : ph.p); gl.uniform1f(P.body.u.uEffort, ph.effort != null ? ph.effort : ph.p); gl.uniform2f(P.body.u.uArmLift, liftL, liftR); gl.uniform1f(P.body.u.uShrug, shrg); gl.uniform1f(P.body.u.uScale, k);
      drawBody(P.body, m, hb, false);
      last = { vp: vp, W: W, sex: sex, eye: eye, hb: hb, m: m };
      return { p: ph.p, phase: ph.phase, breath: ph.breath || '', effort: ph.effort || 0, step: ph.step || 0, u: u };
    }

    // Zero-allocation front-surface depth-windowed muscle picking (eliminates WebGL1 interpolation & back-bleed bugs)
    function pick(x, y) {
      if (!last || !last.m) return null;
      var b = last.m.body, cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1, vp = last.vp, q = dq, eye = last.eye;
      var ex = eye[0], ey = eye[1], ez = eye[2], pos = b.pos, bones = b.bones, mus = b.muscle;
      var vp0 = vp[0], vp1 = vp[1], vp3 = vp[3], vp4 = vp[4], vp5 = vp[5], vp7 = vp[7];
      var vp8 = vp[8], vp9 = vp[9], vp11 = vp[11], vp12 = vp[12], vp13 = vp[13], vp15 = vp[15];
      var cand = [], minD = 1e9, rad = 18;
      for (var i = 0; i < b.nv; i += 2) {
        var o = i * 4, bi = bones[o] * 8;
        var rx = q[bi], ry = q[bi + 1], rz = q[bi + 2], rw = q[bi + 3];
        var dx = q[bi + 4], dy = q[bi + 5], dz = q[bi + 6], dw = q[bi + 7];
        var vx = pos[i * 3], vy = pos[i * 3 + 1], vz = pos[i * 3 + 2];
        // qRot(r, v) + 2*(rw*d - dw*r + cross(r, d))
        var cx1 = ry * vz - rz * vy + rw * vx, cy1 = rz * vx - rx * vz + rw * vy, cz1 = rx * vy - ry * vx + rw * vz;
        var px = vx + 2 * (ry * cz1 - rz * cy1) + 2 * (rw * dx - dw * rx + ry * dz - rz * dy);
        var py = vy + 2 * (rz * cx1 - rx * cz1) + 2 * (rw * dy - dw * ry + rz * dx - rx * dz);
        var pz = vz + 2 * (rx * cy1 - ry * cx1) + 2 * (rw * dz - dw * rz + rx * dy - ry * dx);
        var cw4 = vp3 * px + vp7 * py + vp11 * pz + vp15;
        if (cw4 <= 0.05) continue;
        var sx = ((vp0 * px + vp4 * py + vp8 * pz + vp12) / cw4 * 0.5 + 0.5) * cw;
        var ddx = sx - x; if (ddx < -rad || ddx > rad) continue;
        var sy = (0.5 - (vp1 * px + vp5 * py + vp9 * pz + vp13) / cw4 * 0.5) * ch;
        var ddy = sy - y; if (ddy < -rad || ddy > rad) continue;
        var dd = Math.hypot(ddx, ddy); if (dd > rad) continue;
        var dist = Math.hypot(px - ex, py - ey, pz - ez);
        if (dist < minD) minD = dist;
        cand.push(o, dd, dist);
      }
      if (!cand.length) return null;
      var votes = new Float32Array(MUSCLE_KEYS.length + 1), zLim = minD + 0.075;
      for (var c = 0; c < cand.length; c += 3) {
        if (cand[c + 2] > zLim) continue;
        var co = cand[c], prox = 1.0 - cand[c + 1] / (rad + 2);
        var m1 = mus[co], w1 = mus[co + 1], m2 = mus[co + 2], w2 = mus[co + 3];
        if (m1 > 0 && m1 <= MUSCLE_KEYS.length && w1 > 32) votes[m1] += w1 * prox;
        if (m2 > 0 && m2 <= MUSCLE_KEYS.length && w2 > 48) votes[m2] += w2 * prox * 0.7;
      }
      var best = 0, bv = 0;
      for (var k = 1; k < votes.length; k++) if (votes[k] > bv) { bv = votes[k]; best = k; }
      return best > 0 ? MUSCLE_KEYS[best - 1] : null;
    }

    /* touch (suppresses synthetic mouse events after touch so single tap never double-toggles a muscle) */
    var drag = null, pinch = 0, lastTouch = 0;
    function pt(e) { var t = e.touches ? e.touches[0] : e; return [t.clientX, t.clientY]; }
    function down(e) {
      if (e.type === 'touchstart') lastTouch = Date.now();
      else if (Date.now() - lastTouch < 700) return;
      if (e.touches && e.touches.length === 2) { drag = null; pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); return; }
      var p = pt(e); drag = { x: p[0], y: p[1], sx: p[0], sy: p[1], far: 0, mode: e.touches ? null : 'turn' };
    }
    function move(e) {
      if (e.type === 'touchmove') lastTouch = Date.now();
      else if (Date.now() - lastTouch < 700) return;
      if (e.touches && e.touches.length === 2 && pinch) { var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); view.zoom = Math.max(0.35, Math.min(1.6, view.zoom * pinch / Math.max(1, d))); view.moved = true; pinch = d; if (e.cancelable) e.preventDefault(); return; }
      if (!drag) return;
      var p = pt(e), dx = p[0] - drag.x, dy = p[1] - drag.y; drag.x = p[0]; drag.y = p[1]; drag.far = Math.max(drag.far, Math.hypot(p[0] - drag.sx, p[1] - drag.sy));
      if (drag.far < 6) return;
      // A sideways drag turns the figure, a vertical one still scrolls the page
      if (!drag.mode) drag.mode = Math.abs(p[0] - drag.sx) > Math.abs(p[1] - drag.sy) || options.freeDrag ? 'turn' : 'scroll';
      if (drag.mode === 'scroll') return;
      view.moved = true; velYaw = -dx * 0.5; velPitch = dy * 0.3; view.yaw += velYaw; view.pitch = Math.max(-4, Math.min(55, view.pitch + velPitch)); if (e.cancelable) e.preventDefault();
    }
    function up(e) {
      if (e && e.type === 'touchend') lastTouch = Date.now();
      else if (Date.now() - lastTouch < 700) return;
      pinch = 0; if (drag && drag.far < 12 && options.onPick) { var r = canvas.getBoundingClientRect(), k = pick(drag.sx - r.left, drag.sy - r.top); if (k) options.onPick(k); } drag = null;
    }
    function wheel(e) { view.zoom = Math.max(0.35, Math.min(1.6, view.zoom * (e.deltaY > 0 ? 1.06 : 0.94))); view.moved = true; e.preventDefault(); }
    var L = options.interactive ? [[canvas, 'mousedown', down], [root, 'mousemove', move], [root, 'mouseup', up], [canvas, 'touchstart', down], [canvas, 'touchmove', move], [canvas, 'touchend', up]] : [];
    if (options.interactive && options.wheel) L.push([canvas, 'wheel', wheel]);
    L.forEach(function (l) { l[0].addEventListener(l[1], l[2], { passive: l[1] === 'touchstart' || l[1] === 'touchend' }); });

    /* loop */
    var raf = 0, lastT = 0, u = options.u || 0, playing = true, speed = 1, visible = true, time = 0, ready = false, lost = false, dead = false, io = null;
    var calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm && options.sway) { playing = false; u = 0.24; }
    if (root.IntersectionObserver) { io = new root.IntersectionObserver(function (e) { visible = e[e.length - 1].isIntersecting; }); io.observe(canvas); }
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; });
    function tick(t) {
      if (dead) return; raf = root.requestAnimationFrame(tick);
      var dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
      if (!visible || lost || root.document.hidden) return;
      var st = options.get(), mv = Motion.MOVES[st.move] || Motion.MOVES.idle;
      if (!calm) time += dt;
      if (options.sway && !calm) sway = Math.sin(time * 0.3) * options.sway;
      if (blendT < 1) blendT = Math.min(1, blendT + dt / 0.34);
      if (!drag && (Math.abs(velYaw) > 0.01 || Math.abs(velPitch) > 0.01)) {
        var damp = Math.exp(-dt * 7.5);
        view.yaw += velYaw * (dt * 45); view.pitch = Math.max(-4, Math.min(55, view.pitch + velPitch * (dt * 30)));
        velYaw *= damp; velPitch *= damp;
      }
      if (playing) u = (u + dt / 3.4 * (mv.speed || 1) * speed) % 1;
      var info = draw(st, u);
      if (info && !ready) { ready = true; canvas.classList.add('is-ready'); }
      if (info && options.onFrame) options.onFrame(info);
    }
    if (!options.still) raf = root.requestAnimationFrame(tick);
    return {
      render: function (state, at) { return draw(state, at); },
      play: function (v) { playing = v; }, isPlaying: function () { return playing; }, speed: function (s) { speed = s; }, getSpeed: function () { return speed; }, seek: function (v) { u = Math.max(0, Math.min(0.999, v)); }, getU: function () { return u; },
      face: function (yaw, pitch) {
        var st = options.get(), sex = st.sex === 'female' ? 'female' : 'male', p = pitch == null ? 6 : pitch;
        view.moved = false; view.zoom = 1; view.yaw = ((view.yaw - yaw + 540) % 360) - 180 + yaw; // turn the short way round
        target = Object.assign({ yaw: yaw, pitch: p }, fit(Motion.MOVES[st.move] || Motion.MOVES.idle, loadBody(sex).joints, Motion.SCALE[sex], yaw, p));
      },
      projectLabels: function (ex) {
        if (!last || !last.m || !ex) return [];
        var cMap = last.m.body.centers, vp = last.vp, cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1, q = dq, out = [];
        var items = [];
        (ex.primary || []).forEach(function (k) { items.push({ k: k, tier: 'pri' }); });
        (ex.secondary || []).slice(0, 2).forEach(function (k) { items.push({ k: k, tier: 'sec' }); });
        items.forEach(function (it) {
          var ce = cMap && cMap[it.k]; if (!ce) return;
          var best = null, bestZ = 1e9;
          ['L', 'R'].forEach(function (sd) {
            var c = ce[sd]; if (!c) return;
            var bi = c.b * 8, rx = q[bi], ry = q[bi + 1], rz = q[bi + 2], rw = q[bi + 3], dx = q[bi + 4], dy = q[bi + 5], dz = q[bi + 6], dw = q[bi + 7];
            var vx = c.p[0], vy = c.p[1], vz = c.p[2];
            var cx1 = ry * vz - rz * vy + rw * vx, cy1 = rz * vx - rx * vz + rw * vy, cz1 = rx * vy - ry * vx + rw * vz;
            var px = vx + 2 * (ry * cz1 - rz * cy1) + 2 * (rw * dx - dw * rx + ry * dz - rz * dy);
            var py = vy + 2 * (rz * cx1 - rx * cz1) + 2 * (rw * dy - dw * ry + rz * dx - rx * dz);
            var pz = vz + 2 * (rx * cy1 - ry * cx1) + 2 * (rw * dz - dw * rz + rx * dy - ry * dx);
            var cw4 = vp[3] * px + vp[7] * py + vp[11] * pz + vp[15];
            if (cw4 <= 0.1) return;
            var sx = ((vp[0] * px + vp[4] * py + vp[8] * pz + vp[12]) / cw4 * 0.5 + 0.5) * cw;
            var sy = (0.5 - (vp[1] * px + vp[5] * py + vp[9] * pz + vp[13]) / cw4 * 0.5) * ch;
            var dist = Math.hypot(px - last.eye[0], py - last.eye[1], pz - last.eye[2]);
            if (dist < bestZ) { bestZ = dist; best = { key: it.k, name: MUSCLE_ATLAS_NAMES[it.k] || it.k, tier: it.tier, x: sx, y: sy }; }
          });
          if (best && best.x > 8 && best.x < cw - 8 && best.y > 24 && best.y < ch - 76) out.push(best);
        });
        return out;
      },
      reframe: function () { curMove = curMove ? '\u0000' : ''; },
      isLost: function () { return lost; },
      stop: function () {
        dead = true; root.cancelAnimationFrame(raf); if (io) io.disconnect();
        L.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
        try {
          if (heatBuf) gl.deleteBuffer(heatBuf);
          if (tex) gl.deleteTexture(tex);
          if (fb) gl.deleteFramebuffer(fb);
          if (rb) gl.deleteRenderbuffer(rb);
          Object.keys(shapes).forEach(function (k) { var s = shapes[k]; gl.deleteBuffer(s.pos); gl.deleteBuffer(s.nor); gl.deleteBuffer(s.idx); });
          Object.keys(models).forEach(function (k) {
            var m = models[k]; gl.deleteBuffer(m.bone); gl.deleteBuffer(m.weight); gl.deleteBuffer(m.mat); gl.deleteBuffer(m.idx);
            Object.keys(m.hands).forEach(function (hk) { gl.deleteBuffer(m.hands[hk].pos); gl.deleteBuffer(m.hands[hk].nor); });
          });
          Object.keys(P).forEach(function (k) { if (P[k] && P[k].p) gl.deleteProgram(P[k].p); });
        } catch (ignored) {}
        var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
      }
    };
  }

  // Colours for muscles in a given exercise
  function exerciseHeat(ex, bad) {
    var h = {};
    if (!ex) return h;
    if (bad) {
      (ex.stabilizers || []).forEach(function (m) { h[m] = [168, 118, 48, 0.34]; });
      (ex.secondary || []).forEach(function (m) { h[m] = [225, 126, 22, 0.58]; });
      (ex.primary || []).forEach(function (m) { h[m] = [242, 92, 14, 0.98]; });
      return h;
    }
    // 3-tier educational involvement categories: Stabilizer (steel-blue), Secondary (warm amber), Primary (ecorche crimson)
    (ex.stabilizers || []).forEach(function (m) { h[m] = [78, 138, 204, 0.34]; });
    (ex.secondary || []).forEach(function (m) { h[m] = [214, 86, 36, 0.56]; });
    (ex.primary || []).forEach(function (m) { h[m] = [215, 28, 20, 0.98]; });
    return h;
  }

  root.IronPulseStage = { create: create, exerciseHeat: exerciseHeat, MUSCLE_KEYS: MUSCLE_KEYS, preload: loadBody };
})(typeof window !== 'undefined' ? window : globalThis);
