(function (root) {
  'use strict';

  var MUSCLE_INDEX = {
    upper_chest: 1, mid_chest: 2, front_delts: 3, side_delts: 4, rear_delts: 5,
    traps: 6, lats: 7, rhomboids: 8, lower_back: 9, biceps: 10, triceps: 11,
    brachioradialis: 12, wrist_flexors: 13, pronators: 14, abs: 15, obliques: 16,
    glutes: 17, quads: 18, hamstrings: 19, calves: 20
  };
  var INDEX_TO_MUSCLE = {};
  Object.keys(MUSCLE_INDEX).forEach(function (k) { INDEX_TO_MUSCLE[MUSCLE_INDEX[k]] = k; });

  // Real-Time 8-Channel Plan-Driven 3D Physique Morph Presets
  var PHYSIQUE_MORPHS = {
    aesthetics:    { label: 'V-Taper',       short: 'V-Taper',  a: [ 1.00,  0.62,  0.72,  0.42], b: [-0.88,  0.46,  0.52,  1.00] },
    strength:      { label: 'Strength',      short: 'Strength', a: [ 0.72,  1.00,  0.82,  0.72], b: [ 0.56,  0.98,  0.90,  0.48] },
    mass:          { label: 'Mass Gain',     short: 'Mass',     a: [ 0.94,  0.98,  1.00,  0.80], b: [ 0.14,  0.98,  0.94,  0.72] },
    armwrestling:  { label: 'Arm Wrestling', short: 'Arm Wres', a: [ 0.74,  0.70,  0.96,  1.00], b: [ 0.22,  0.48,  0.50,  0.78] },
    calisthenics:  { label: 'Calisthenics',  short: 'Calisth',  a: [ 0.88,  0.52,  0.68,  0.62], b: [-0.78,  0.26,  0.42,  1.00] },
    athletic:      { label: 'Athletic',      short: 'Athletic', a: [ 0.52,  0.52,  0.52,  0.42], b: [-0.46,  0.98,  0.94,  0.86] },
    combat:        { label: 'Combat',        short: 'Combat',   a: [ 0.62,  0.74,  0.58,  0.62], b: [-0.28,  0.50,  0.60,  0.90] },
    powerbuilding: { label: 'Powerbuilding', short: 'Powerbld', a: [ 0.90,  0.96,  0.92,  0.74], b: [ 0.18,  0.92,  0.86,  0.74] }
  };

  var DECODED_CACHE = {};
  function decodeMesh(sex) {
    var key = sex === 'female' ? 'female' : 'male';
    if (DECODED_CACHE[key]) return DECODED_CACHE[key];
    var src = root.IronPulseMeshes && root.IronPulseMeshes[key];
    if (!src) return null;

    var binStr = atob(src.b64);
    var len = binStr.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
    var dv = new DataView(bytes.buffer);
    var magic = dv.getUint32(0, true);
    var isV22 = (magic === 0x49503232);
    var nVerts = isV22 ? dv.getUint32(4, true) : magic;
    var nTris  = isV22 ? dv.getUint32(8, true) : dv.getUint32(4, true);
    var off = isV22 ? 12 : 8;

    var pos = new Float32Array(nVerts * 3);
    for (var v = 0; v < nVerts * 3; v++) { pos[v] = dv.getInt16(off, true) / 10000.0; off += 2; }
    var nor = new Float32Array(nVerts * 3);
    for (var n = 0; n < nVerts * 3; n++) { nor[n] = dv.getInt8(off) / 127.0; off += 1; }

    var ao = new Float32Array(nVerts);
    var bones = new Float32Array(nVerts * 4);
    var weights = new Float32Array(nVerts * 4);

    if (isV22) {
      for (var a = 0; a < nVerts; a++) ao[a] = bytes[off++] / 255.0;
      for (var bi = 0; bi < nVerts * 4; bi++) bones[bi] = bytes[off++];
      for (var wi = 0; wi < nVerts * 4; wi++) weights[wi] = bytes[off++] / 255.0;
    } else {
      off += nVerts * 2;
      for (var k = 0; k < nVerts; k++) ao[k] = 1.0;
      for (var j0 = 0; j0 < nVerts; j0++) bones[j0 * 4] = bytes[off++];
      for (var j1 = 0; j1 < nVerts; j1++) bones[j1 * 4 + 1] = bytes[off++];
      for (var jw = 0; jw < nVerts; jw++) {
        var wv = bytes[off++] / 255.0;
        weights[jw * 4] = wv; weights[jw * 4 + 1] = 1.0 - wv;
      }
    }

    var idx = new Uint16Array(nTris * 3);
    for (var ti = 0; ti < nTris * 3; ti++) { idx[ti] = dv.getUint16(off, true); off += 2; }

    var out = { nVerts: nVerts, nTris: nTris, pos: pos, nor: nor, ao: ao, bones: bones, weights: weights, idx: idx, joints: src.joints };
    DECODED_CACHE[key] = out;
    return out;
  }

  function m4Perspective(out, fovRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovRad * 0.5);
    var nf = 1.0 / (near - far);
    out.fill(0);
    out[0] = f / aspect; out[5] = f;
    out[10] = (far + near) * nf; out[11] = -1;
    out[14] = (2 * far * near) * nf;
    return out;
  }

  function m4LookAt(out, ex, ey, ez, cx, cy, cz) {
    var zx = ex - cx, zy = ey - cy, zz = ez - cz;
    var zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    var xx = zz, xy = 0, xz = -zx;
    var xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xz /= xl;
    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;
    out[0]=xx; out[1]=yx; out[2]=zx; out[3]=0;
    out[4]=xy; out[5]=yy; out[6]=zy; out[7]=0;
    out[8]=xz; out[9]=yz; out[10]=zz; out[11]=0;
    out[12]=-(xx*ex+xy*ey+xz*ez);
    out[13]=-(yx*ex+yy*ey+yz*ez);
    out[14]=-(zx*ex+zy*ey+zz*ez);
    out[15]=1;
    return out;
  }

  function m4Mul(out, a, b) {
    var r = new Float32Array(16);
    for (var c = 0; c < 4; c++) {
      for (var row = 0; row < 4; row++) {
        r[c*4+row] = a[row]*b[c*4] + a[4+row]*b[c*4+1] + a[8+row]*b[c*4+2] + a[12+row]*b[c*4+3];
      }
    }
    out.set(r);
    return out;
  }

  function m4Box(x, y, z, sx, sy, sz) {
    var m = new Float32Array(16);
    m[0]=sx; m[5]=sy; m[10]=sz; m[15]=1;
    m[12]=x; m[13]=y; m[14]=z;
    return m;
  }

  function m4Segment(ax, ay, az, bx, by, bz, r) {
    var dx = bx - ax, dy = by - ay, dz = bz - az;
    var len = Math.hypot(dx, dy, dz) || 0.001;
    var ux = dx / len, uy = dy / len, uz = dz / len;
    var rx = 0, ry = 1, rz = 0;
    if (Math.abs(uy) > 0.92) { rx = 1; ry = 0; rz = 0; }
    var tx = ry * uz - rz * uy, ty = rz * ux - rx * uz, tz = rx * uy - ry * ux;
    var tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    var fx = uy * tz - uz * ty, fy = uz * tx - ux * tz, fz = ux * ty - uy * tx;
    return new Float32Array([
      tx*r, ty*r, tz*r, 0,
      ux*len, uy*len, uz*len, 0,
      fx*r, fy*r, fz*r, 0,
      (ax+bx)*0.5, (ay+by)*0.5, (az+bz)*0.5, 1
    ]);
  }

  // 4-Bone GPU Skeletal Skinning + 8-Channel Real-Time Plan-Driven Physique Morphing
  var VS_HUMAN = [
    'precision highp float;',
    'attribute vec3 aPos;',
    'attribute vec3 aNor;',
    'attribute float aAO;',
    'attribute vec4 aBones;',
    'attribute vec4 aWeights;',
    'uniform mat4 uViewProj;',
    'uniform mat4 uBones[17];',
    'uniform vec4 uMorphA;',
    'uniform vec4 uMorphB;',
    'uniform float uIsFemale;',
    'varying vec3 vWorldPos;',
    'varying vec3 vNormal;',
    'varying vec3 vLocalPos;',
    'varying float vAO;',
    'void main() {',
    '  vec3 p = aPos;',
    '  float ax = abs(p.x);',
    '  float sx = sign(p.x);',
    '  float y = p.y;',
    '  float z = p.z;',
    '  float femScale = mix(1.0, 0.62, uIsFemale);',
    '  float shLatMask = smoothstep(1.12, 1.44, y) * (1.0 - smoothstep(1.48, 1.56, y)) * smoothstep(0.08, 0.25, ax);',
    '  p.x += sx * shLatMask * uMorphA.x * 0.028 * femScale;',
    '  p += aNor * shLatMask * uMorphA.x * 0.013 * femScale;',
    '  float chestTrapMask = smoothstep(1.25, 1.42, y) * (1.0 - smoothstep(1.48, 1.56, y)) * (1.0 - smoothstep(0.18, 0.28, ax));',
    '  p += aNor * chestTrapMask * uMorphA.y * 0.020 * femScale;',
    '  p.y += smoothstep(1.43, 1.52, y) * (1.0 - smoothstep(1.53, 1.58, y)) * (1.0 - smoothstep(0.10, 0.20, ax)) * uMorphA.y * 0.016 * femScale;',
    '  float armMask = smoothstep(0.24, 0.35, ax) * (1.0 - smoothstep(0.43, 0.51, ax)) * smoothstep(1.12, 1.44, y);',
    '  p += aNor * armMask * uMorphA.z * 0.017 * femScale;',
    '  float foreMask = smoothstep(0.43, 0.51, ax) * (1.0 - smoothstep(0.61, 0.67, ax)) * smoothstep(0.98, 1.32, y);',
    '  p += aNor * foreMask * uMorphA.w * 0.020 * femScale;',
    '  float waistMask = smoothstep(0.98, 1.12, y) * (1.0 - smoothstep(1.18, 1.30, y)) * (1.0 - smoothstep(0.16, 0.24, ax));',
    '  p.x *= (1.0 + waistMask * uMorphB.x * 0.135);',
    '  p.z *= (1.0 + waistMask * uMorphB.x * 0.095);',
    '  float quadMask = smoothstep(0.50, 0.68, y) * (1.0 - smoothstep(0.84, 0.94, y));',
    '  p += aNor * quadMask * uMorphB.y * 0.019 * mix(1.0, 0.80, uIsFemale);',
    '  float calfMask = smoothstep(0.14, 0.32, y) * (1.0 - smoothstep(0.42, 0.49, y));',
    '  float gluteMask = smoothstep(0.82, 0.92, y) * (1.0 - smoothstep(0.98, 1.05, y)) * smoothstep(-0.01, -0.07, z);',
    '  p += aNor * (calfMask * 0.015 + gluteMask * 0.019) * uMorphB.z;',
    '',
    '  int i0 = int(aBones.x + 0.5);',
    '  int i1 = int(aBones.y + 0.5);',
    '  int i2 = int(aBones.z + 0.5);',
    '  int i3 = int(aBones.w + 0.5);',
    '  vec4 w = aWeights;',
    '  float wSum = max(w.x + w.y + w.z + w.w, 0.0001);',
    '  w /= wSum;',
    '  mat4 m0 = uBones[i0];',
    '  mat4 m1 = uBones[i1];',
    '  mat4 m2 = uBones[i2];',
    '  mat4 m3 = uBones[i3];',
    '  vec4 wp = (m0 * vec4(p, 1.0)) * w.x + (m1 * vec4(p, 1.0)) * w.y + (m2 * vec4(p, 1.0)) * w.z + (m3 * vec4(p, 1.0)) * w.w;',
    '  vec3 wn = (mat3(m0) * aNor) * w.x + (mat3(m1) * aNor) * w.y + (mat3(m2) * aNor) * w.z + (mat3(m3) * aNor) * w.w;',
    '  vWorldPos = wp.xyz;',
    '  vNormal = normalize(wn);',
    '  vLocalPos = aPos;',
    '  vAO = aAO;',
    '  gl_Position = uViewProj * wp;',
    '}'
  ].join('\n');

  // Studio Matte Porcelain Mannequin Shader (0=PORCELAIN [21871.jpg], 1=CLAY, 2=SKIN)
  // Bare Hands + Bare Feet (NO shoes, NO gloves), Charcoal Shorts + Crimson Red Drawstring, Female Racerback Sports Bra!
  var FS_HUMAN = [
    'precision highp float;',
    'varying vec3 vWorldPos;',
    'varying vec3 vNormal;',
    'varying vec3 vLocalPos;',
    'varying float vAO;',
    'uniform vec3 uCamPos;',
    'uniform sampler2D uMuscleTex;',
    'uniform float uStyleMode;', // 0.0 = PORCELAIN (21871.jpg Default), 1.0 = CLAY, 2.0 = SKIN
    'uniform float uIsFemale;',
    'uniform float uPulse;',
    'uniform float uPickMode;',
    'uniform float uDefSharp;',
    '',
    'float hash31(vec3 p) {',
    '  p = fract(p * 0.1031);',
    '  p += dot(p, p.yzx + 33.33);',
    '  return fract((p.x + p.y) * p.z);',
    '}',
    'float noise3(vec3 p) {',
    '  vec3 i = floor(p);',
    '  vec3 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float n000 = hash31(i + vec3(0.0,0.0,0.0));',
    '  float n100 = hash31(i + vec3(1.0,0.0,0.0));',
    '  float n010 = hash31(i + vec3(0.0,1.0,0.0));',
    '  float n110 = hash31(i + vec3(1.0,1.0,0.0));',
    '  float n001 = hash31(i + vec3(0.0,0.0,1.0));',
    '  float n101 = hash31(i + vec3(1.0,0.0,1.0));',
    '  float n011 = hash31(i + vec3(0.0,1.0,1.0));',
    '  float n111 = hash31(i + vec3(1.0,1.0,1.0));',
    '  return mix(mix(mix(n000,n100,f.x), mix(n010,n110,f.x), f.y), mix(mix(n001,n101,f.x), mix(n011,n111,f.x), f.y), f.z);',
    '}',
    'float clayHeight(vec3 p) {',
    '  float s1 = noise3(vec3(p.x * 26.0, p.y * 14.0, p.z * 26.0));',
    '  float s2 = noise3(vec3(p.x * 58.0 + 3.1, p.y * 42.0, p.z * 58.0 - 1.7));',
    '  return (1.0 - abs(s1 * 2.0 - 1.0)) * 0.56 + s2 * 0.44;',
    '}',
    '',
    'float classifyMuscle(vec3 p, float isF) {',
    '  float ax = abs(p.x);',
    '  float y = p.y;',
    '  float z = p.z;',
    '  float shX = mix(0.242, 0.178, isF);',
    '  float shY = mix(1.445, 1.430, isF);',
    '  float elX = shX + mix(0.205, 0.188, isF);',
    '  float elY = shY - mix(0.175, 0.176, isF);',
    '  float wrX = elX + mix(0.165, 0.154, isF);',
    '  float wrY = elY - mix(0.158, 0.160, isF);',
    '  float chestW = mix(0.208, 0.146, isF);',
    '  float pelW = mix(0.178, 0.194, isF);',
    '  if (y > 1.545 || y < 0.095) return 0.0;',
    '  vec3 dSh = vec3(ax - shX, (y - (shY - 0.015)) * 0.88, z);',
    '  float rDelt = mix(0.100, 0.075, isF);',
    '  if (length(dSh) < rDelt && ax > shX * 0.72) {',
    '    if (z > 0.024) return 3.0;',
    '    if (z < -0.024) return 5.0;',
    '    return 4.0;',
    '  }',
    '  if (ax > shX + 0.020 && y > 0.88) {',
    '    vec2 ua = vec2(elX - shX, elY - shY);',
    '    float tUa = dot(vec2(ax - shX, y - shY), ua) / dot(ua, ua);',
    '    vec2 fa = vec2(wrX - elX, wrY - elY);',
    '    float tFa = dot(vec2(ax - elX, y - elY), fa) / dot(fa, fa);',
    '    if (tUa >= 0.16 && tUa <= 0.98 && tFa < 0.04) return (z >= -0.004) ? 10.0 : 11.0;',
    '    if (tFa >= 0.04 && tFa <= 0.92) {',
    '      if (z < -0.004) return 14.0;',
    '      return (tFa < 0.50) ? 12.0 : 13.0;',
    '    }',
    '    return 0.0;',
    '  }',
    '  if (y >= 0.95 && y <= 1.545 && ax <= chestW * 1.15) {',
    '    float trapTop = 1.545 - ax * 0.40;',
    '    if (y > 1.435 && y < trapTop && ax < shX * 0.84 && z < 0.035) return 6.0;',
    '    if (z < -0.015 && y >= 1.355 && y <= 1.525 && ax < 0.120 * (1.0 - (1.46 - y) * 1.5)) return 6.0;',
    '    if (z >= 0.015) {',
    '      float pecArcBot = 1.266 + 0.24 * pow(max(0.0, (ax - 0.095) / 0.10), 2.0) + 0.012 * exp(-ax * 48.0);',
    '      float pecArcTop = 1.445 - 0.12 * ax;',
    '      float pecMidSplit = 1.374 - 0.08 * ax;',
    '      if (y >= pecArcBot && y <= pecArcTop && ax > 0.008 && ax < shX * 0.90) return (y >= pecMidSplit) ? 1.0 : 2.0;',
    '      float abW = mix(0.080, 0.060, isF);',
    '      if (y >= 0.985 && y < pecArcBot - 0.005) return (ax < abW) ? 15.0 : 16.0;',
    '    }',
    '    if (z < 0.015) {',
    '      if (y >= 1.255 && y < 1.385 && ax < 0.096) return 8.0;',
    '      if (y >= 1.115 && y < 1.395 && ax >= 0.080) return 7.0;',
    '      if (y >= 0.975 && y < 1.255 && ax < 0.096) return 9.0;',
    '    }',
    '  }',
    '  if (y >= 0.81 && y < 0.995 && z < -0.015 && ax < pelW * 1.12) return 17.0;',
    '  if (y >= 0.52 && y < 0.91 && ax < pelW * 1.32) return (z >= -0.006) ? 18.0 : 19.0;',
    '  if (y >= 0.145 && y < 0.455 && ax < pelW * 1.26) return 20.0;',
    '  return 0.0;',
    '}',
    '',
    'void main() {',
    '  vec3 p = vLocalPos;',
    '  float mId = classifyMuscle(p, uIsFemale);',
    '  if (uPickMode > 0.5) {',
    '    gl_FragColor = vec4(mId / 255.0, 0.0, 0.0, 1.0);',
    '    return;',
    '  }',
    '  vec3 N = normalize(vNormal);',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec4 mData = texture2D(uMuscleTex, vec2((mId + 0.5) / 32.0, 0.5));',
    '  float activeAmt = mData.a;',
    '',
    '  float ax = abs(p.x);',
    '  float y = p.y;',
    '  float z = p.z;',
    '',
    '  float isPorcelain = 1.0 - step(0.5, uStyleMode);',
    '  float isClay      = step(0.5, uStyleMode) * (1.0 - step(1.5, uStyleMode));',
    '  float isSkin      = step(1.5, uStyleMode);',
    '',
    '  // Only apply sculptor clay bump in CLAY mode; PORCELAIN stays silky smooth matte mannequin!',
    '  float hCenter = 0.5;',
    '  if (isClay > 0.5) {',
    '    hCenter = clayHeight(p);',
    '    float eps = 0.0045;',
    '    vec3 gradClay = vec3(clayHeight(p + vec3(eps,0.0,0.0)) - hCenter, clayHeight(p + vec3(0.0,eps,0.0)) - hCenter, clayHeight(p + vec3(0.0,0.0,eps)) - hCenter) / eps;',
    '    vec3 surfGrad = gradClay - N * dot(gradClay, N);',
    '    N = normalize(N - surfGrad * 0.022);',
    '  }',
    '',
    '  // 21871.jpg Signature Sportswear: Charcoal Training Shorts + Crimson Drawstring + Female Racerback Bra + BARE FEET!',
    '  float shortBot = mix(0.735, 0.775, uIsFemale);',
    '  float shortTop = mix(0.992, 1.010, uIsFemale);',
    '  float shortsMask = smoothstep(shortBot - 0.004, shortBot + 0.004, y) * (1.0 - smoothstep(shortTop - 0.004, shortTop + 0.004, y)) * (1.0 - smoothstep(0.24, 0.27, ax));',
    '  float waistBand = smoothstep(shortTop - 0.028, shortTop - 0.023, y) * shortsMask;',
    '  // Crimson-red tied drawstring knot & twin hanging cords at front center waistband!',
    '  float frontFace = smoothstep(0.04, 0.075, z);',
    '  float drawKnot = frontFace * shortsMask * (1.0 - smoothstep(0.011, 0.015, length(vec2(p.x, y - (shortTop - 0.020)))));',
    '  float drawCords = frontFace * shortsMask * smoothstep(shortTop - 0.088, shortTop - 0.082, y) * (1.0 - smoothstep(shortTop - 0.022, shortTop - 0.016, y)) * (1.0 - smoothstep(0.0045, 0.0075, abs(ax - 0.012 - (shortTop - 0.020 - y) * 0.22)));',
    '  float drawLoops = frontFace * shortsMask * (1.0 - smoothstep(0.0045, 0.0072, abs(length(vec2(ax - 0.018, (y - (shortTop - 0.028)) * 1.35)) - 0.014)));',
    '  float redDrawstring = clamp(drawKnot + drawCords + drawLoops, 0.0, 1.0);',
    '  // Subtle crimson side-slit & left-leg IRONPULSE accent',
    '  float sideRedSlit = shortsMask * smoothstep(0.145, 0.165, ax) * (1.0 - smoothstep(0.022, 0.036, abs(z))) * (1.0 - smoothstep(shortBot + 0.030, shortBot + 0.040, y));',
    '  float legLogoRed = frontFace * shortsMask * smoothstep(0.095, 0.100, p.x) * (1.0 - smoothstep(0.132, 0.138, p.x)) * smoothstep(shortBot + 0.022, shortBot + 0.027, y) * (1.0 - smoothstep(shortBot + 0.048, shortBot + 0.054, y));',
    '',
    '  // Female Authentic Racerback Sports Bra (curved front scoop + Y-shaped racerback on rear!)',
    '  float braBand = smoothstep(1.250, 1.256, y) * (1.0 - smoothstep(1.375, 1.382, y)) * (1.0 - smoothstep(0.155, 0.172, ax));',
    '  // Front shoulder straps up to clavicle',
    '  float frontStraps = smoothstep(-0.01, 0.02, z) * smoothstep(1.365, 1.372, y) * (1.0 - smoothstep(1.468, 1.474, y)) * smoothstep(0.056, 0.062, ax) * (1.0 - smoothstep(0.094, 0.100, ax));',
    '  // Rear Y-shaped racerback straps curving inward between shoulder blades!',
    '  float backT = clamp((y - 1.320) / 0.145, 0.0, 1.0);',
    '  float rbWidth = mix(0.052, 0.088, backT);',
    '  float backRacer = (1.0 - smoothstep(-0.02, 0.01, z)) * smoothstep(1.315, 1.322, y) * (1.0 - smoothstep(1.468, 1.474, y)) * (1.0 - smoothstep(rbWidth - 0.004, rbWidth + 0.004, ax));',
    '  // Carve clean scoop neckline in front center & upper back center',
    '  float neckCut = smoothstep(1.378, 1.384, y) * (1.0 - smoothstep(0.044, 0.054, ax)) * smoothstep(-0.01, 0.02, z);',
    '  float braMask = uIsFemale * clamp((braBand + frontStraps + backRacer) * (1.0 - neckCut), 0.0, 1.0);',
    '',
    '  // Soft matte porcelain ambient occlusion + subtle anatomical sulcus',
    '  float cavity = mix(mix(0.54, 0.42, uDefSharp), 1.0, pow(vAO, mix(1.0, 1.25, isClay)));',
    '  float groove = 1.0;',
    '  if (y > 0.99 && y < 1.44 && z > 0.04) {',
    '    groove -= 0.10 * exp(-pow(ax / 0.010, 2.0));',
    '    if (y < 1.26 && ax < 0.075) {',
    '      float abLines = exp(-pow((y - 1.183) / 0.008, 2.0)) + exp(-pow((y - 1.113) / 0.008, 2.0)) + exp(-pow((y - 1.043) / 0.008, 2.0));',
    '      groove -= mix(0.08, 0.035, uIsFemale) * abLines;',
    '    }',
    '    float pecCreaseY = 1.266 + 0.24 * pow(max(0.0, (ax - 0.095) / 0.10), 2.0);',
    '    if (ax < 0.165 && ax > 0.015) groove -= 0.12 * exp(-pow((y - pecCreaseY) / 0.010, 2.0));',
    '  }',
    '  if (y > 0.98 && y < 1.44 && z < -0.04) groove -= 0.13 * exp(-pow(ax / 0.014, 2.0));',
    '  float aoTotal = clamp(cavity * groove, 0.34, 1.0);',
    '',
    '  // Base Material per Finish (NO sneakers — bare matte porcelain / clay / skin feet!)',
    '  vec3 baseCol;',
    '  float specPow = 22.0;',
    '  float specStr = 0.16;',
    '  float clothReveal = (1.0 - activeAmt * 0.85);',
    '  vec3 charcoalCloth = vec3(0.11, 0.12, 0.14);',
    '  vec3 charcoalBand  = vec3(0.16, 0.17, 0.20);',
    '  vec3 redAccent     = vec3(0.86, 0.14, 0.14);',
    '  if (isPorcelain > 0.5) {',
    '    // Smooth Light-Gray Matte Porcelain Mannequin (1:1 match to 21871.jpg!)',
    '    baseCol = vec3(0.84, 0.86, 0.89);',
    '    baseCol = mix(baseCol, mix(charcoalCloth, charcoalBand, waistBand), shortsMask * clothReveal);',
    '    baseCol = mix(baseCol, charcoalCloth * 1.08, braMask * clothReveal);',
    '    baseCol = mix(baseCol, redAccent, clamp(redDrawstring + sideRedSlit + legLogoRed, 0.0, 1.0) * clothReveal);',
    '    specPow = 20.0; specStr = 0.14;',
    '  } else if (isClay > 0.5) {',
    '    vec3 clayHi = vec3(0.87, 0.82, 0.75);',
    '    vec3 clayMid = vec3(0.73, 0.66, 0.59);',
    '    vec3 clayDust = vec3(0.56, 0.49, 0.43);',
    '    baseCol = mix(clayDust, mix(clayMid, clayHi, hCenter), smoothstep(0.32, 0.90, vAO));',
    '    baseCol = mix(baseCol, baseCol * vec3(0.84, 0.82, 0.80), shortsMask * 0.26);',
    '    specPow = 14.0; specStr = 0.09;',
    '  } else {',
    '    baseCol = vec3(0.88, 0.68, 0.55);',
    '    baseCol = mix(baseCol, mix(charcoalCloth, charcoalBand, waistBand), shortsMask * clothReveal);',
    '    baseCol = mix(baseCol, charcoalCloth * 1.08, braMask * clothReveal);',
    '    baseCol = mix(baseCol, redAccent, clamp(redDrawstring + sideRedSlit + legLogoRed, 0.0, 1.0) * clothReveal);',
    '    specPow = 28.0; specStr = 0.22;',
    '  }',
    '',
    '  float fCoord = (mId == 1.0 || mId == 2.0) ? (p.y * 160.0 + ax * 46.0) : (p.x * 120.0 + p.y * 58.0 + p.z * 82.0);',
    '  float fiber = 0.86 + 0.14 * sin(fCoord);',
    '  vec3 activeCol = mData.rgb * fiber;',
    '  vec3 albedo = mix(baseCol, activeCol, activeAmt * 0.88);',
    '',
    '  // Neutral Studio Softbox 3-Point Lighting (matches 21871.jpg overhead-left key + soft wrap fill)',
    '  vec3 L1 = normalize(vec3(-0.48, 0.82, 0.64));',
    '  vec3 L2 = normalize(vec3(0.78, 0.34, -0.45));',
    '  vec3 L3 = normalize(vec3(0.18, -0.20, 0.96));',
    '  float ndl1 = max(dot(N, L1), 0.0);',
    '  float wrap1 = max((dot(N, L1) + 0.34) / 1.34, 0.0);',
    '  float ndl2 = max(dot(N, L2), 0.0);',
    '  float ndl3 = max(dot(N, L3), 0.0);',
    '  float hemi = 0.5 + 0.5 * N.y;',
    '  vec3 H1 = normalize(L1 + V);',
    '  float spec = pow(max(dot(N, H1), 0.0), specPow) * specStr * aoTotal;',
    '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);',
    '',
    '  vec3 ambTint = isClay > 0.5 ? vec3(0.24, 0.21, 0.18) : (isPorcelain > 0.5 ? vec3(0.29, 0.30, 0.33) : vec3(0.34, 0.22, 0.17));',
    '  vec3 keyCol  = isClay > 0.5 ? vec3(1.06, 1.00, 0.92) : vec3(0.95, 0.96, 0.98);',
    '  vec3 fillCol = vec3(0.32, 0.35, 0.40);',
    '  vec3 lighting = ambTint * (0.52 + 0.48 * hemi) + keyCol * mix(ndl1, wrap1, 0.38) + fillCol * ndl2 + vec3(0.18, 0.18, 0.20) * ndl3;',
    '  vec3 col = albedo * lighting * aoTotal;',
    '  col += vec3(0.98, 0.99, 1.0) * spec;',
    '  col += mData.rgb * (activeAmt * (0.09 + 0.11 * uPulse));',
    '  col += mix(vec3(0.74, 0.78, 0.85), mData.rgb, activeAmt * 0.45) * fresnel * 0.24 * aoTotal;',
    '  col = col / (col + vec3(0.58));',
    '  col = pow(max(col, vec3(0.0)), vec3(0.90));',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var VS_PROP = [
    'precision highp float;',
    'attribute vec3 aPos;',
    'attribute vec3 aNor;',
    'uniform mat4 uViewProj;',
    'uniform mat4 uModel;',
    'varying vec3 vWorldPos;',
    'varying vec3 vNormal;',
    'void main() {',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  vNormal = normalize(mat3(uModel) * aNor);',
    '  gl_Position = uViewProj * wp;',
    '}'
  ].join('\n');

  var FS_PROP = [
    'precision highp float;', // phone GPUs run mediump at 16 bits, which breaks up the floor grid
    'varying vec3 vWorldPos;',
    'varying vec3 vNormal;',
    'uniform vec3 uCamPos;',
    'uniform vec3 uColor;',
    'uniform float uMetal;',
    'uniform float uGrid;',
    'void main() {',
    '  if (uGrid > 0.5) {',
    '    // Subtle dark charcoal studio perspective floor grid (matching 21871.jpg!)',
    '    vec2 gx = abs(fract(vWorldPos.xz * 2.5 - 0.5) - 0.5) / 0.025;',
    '    float line = 1.0 - clamp(min(gx.x, gx.y), 0.0, 1.0);',
    '    float rFade = clamp(1.0 - length(vWorldPos.xz) / 1.95, 0.0, 1.0);',
    '    vec3 fCol = mix(uColor, uColor + vec3(0.14, 0.15, 0.17), line * 0.55 * rFade);',
    '    float ring = 1.0 - smoothstep(0.008, 0.022, abs(length(vWorldPos.xz) - 0.92));',
    '    fCol = mix(fCol, vec3(0.55, 0.16, 0.16), ring * 0.42);',
    '    gl_FragColor = vec4(fCol, rFade * 0.92);',
    '    return;',
    '  }',
    '  vec3 N = normalize(vNormal);',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 L1 = normalize(vec3(-0.55, 0.80, 0.60));',
    '  vec3 L2 = normalize(vec3(0.75, 0.30, -0.45));',
    '  float d1 = max(dot(N, L1), 0.0);',
    '  float d2 = max(dot(N, L2), 0.0);',
    '  vec3 H = normalize(L1 + V);',
    '  float spec = pow(max(dot(N, H), 0.0), mix(18.0, 52.0, uMetal)) * mix(0.20, 0.68, uMetal);',
    '  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.24;',
    '  vec3 col = uColor * (0.28 + 0.76 * d1 + 0.24 * d2) + vec3(0.95, 0.95, 0.98) * (spec + rim);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function compileProgram(gl, vsSrc, fsSrc) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
      return s;
    }
    var vs = sh(gl.VERTEX_SHADER, vsSrc), fs = sh(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    var p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }

  function uploadPropGeom(gl, pos, nor, idx) {
    var bp = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
    var bn = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bn); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(nor), gl.STATIC_DRAW);
    var bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { bp: bp, bn: bn, bi: bi, count: idx.length };
  }

  function createBoxGeom(gl) {
    var faces = [
      [[0,0,1],  [-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]],
      [[0,0,-1], [.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]],
      [[1,0,0],  [.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]],
      [[-1,0,0], [-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]],
      [[0,1,0],  [-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]],
      [[0,-1,0], [-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]]
    ];
    var pos = [], nor = [], idx = [];
    faces.forEach(function (f, fi) {
      var n = f[0];
      for (var k = 1; k <= 4; k++) { pos.push(f[k][0], f[k][1], f[k][2]); nor.push(n[0], n[1], n[2]); }
      var b = fi * 4;
      idx.push(b, b+1, b+2, b, b+2, b+3);
    });
    return uploadPropGeom(gl, pos, nor, idx);
  }

  function createCylGeom(gl, segs) {
    var pos = [], nor = [], idx = [];
    for (var i = 0; i <= segs; i++) {
      var a = (i / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca, -0.5, sa, ca, 0.5, sa); nor.push(ca, 0, sa, ca, 0, sa);
    }
    for (var j = 0; j < segs; j++) { var b = j * 2; idx.push(b, b+1, b+3, b, b+3, b+2); }
    var tc = pos.length / 3; pos.push(0, 0.5, 0); nor.push(0, 1, 0);
    for (var t = 0; t <= segs; t++) {
      var a1 = (t / segs) * Math.PI * 2;
      pos.push(Math.cos(a1), 0.5, Math.sin(a1)); nor.push(0, 1, 0);
      if (t > 0) idx.push(tc, tc + t, tc + t + 1);
    }
    var bc = pos.length / 3; pos.push(0, -0.5, 0); nor.push(0, -1, 0);
    for (var bt = 0; bt <= segs; bt++) {
      var a2 = (bt / segs) * Math.PI * 2;
      pos.push(Math.cos(a2), -0.5, Math.sin(a2)); nor.push(0, -1, 0);
      if (bt > 0) idx.push(bc, bc + bt + 1, bc + bt);
    }
    return uploadPropGeom(gl, pos, nor, idx);
  }

  function uploadHumanMesh(gl, data) {
    function makeBuf(arr) {
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return b;
    }
    var bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.idx, gl.STATIC_DRAW);
    return {
      pos: makeBuf(data.pos), nor: makeBuf(data.nor), ao: makeBuf(data.ao),
      bones: makeBuf(data.bones), weights: makeBuf(data.weights),
      idx: bi, count: data.idx.length, joints: data.joints
    };
  }

  // Default to Studio Matte Porcelain Mannequin ('porcelain' | 'clay' | 'athlete')
  var globalStyle = 'porcelain';
  var globalBackdrop = 'dark';
  var globalPhysique = 'aesthetics';
  function setGlobalStyle(st) {
    if (st === 'sculpt') st = 'porcelain';
    if (st === 'porcelain' || st === 'clay' || st === 'athlete') globalStyle = st;
  }
  function getGlobalStyle() { return globalStyle; }
  function setGlobalBackdrop(b) { globalBackdrop = b === 'light' ? 'light' : 'dark'; }
  function getGlobalBackdrop() { return globalBackdrop; }
  function setGlobalPhysique(p) { if (PHYSIQUE_MORPHS[p]) globalPhysique = p; }
  function getGlobalPhysique() { return globalPhysique; }

  function create3DScene(canvas, options) {
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: false });
    if (!gl) return null;

    var progHuman = compileProgram(gl, VS_HUMAN, FS_HUMAN);
    var progProp = compileProgram(gl, VS_PROP, FS_PROP);
    if (!progHuman || !progProp) return null;

    var hLoc = {
      aPos: gl.getAttribLocation(progHuman, 'aPos'),
      aNor: gl.getAttribLocation(progHuman, 'aNor'),
      aAO: gl.getAttribLocation(progHuman, 'aAO'),
      aBones: gl.getAttribLocation(progHuman, 'aBones'),
      aWeights: gl.getAttribLocation(progHuman, 'aWeights'),
      uViewProj: gl.getUniformLocation(progHuman, 'uViewProj'),
      uBones: gl.getUniformLocation(progHuman, 'uBones[0]'),
      uCamPos: gl.getUniformLocation(progHuman, 'uCamPos'),
      uMuscleTex: gl.getUniformLocation(progHuman, 'uMuscleTex'),
      uStyleMode: gl.getUniformLocation(progHuman, 'uStyleMode'),
      uIsFemale: gl.getUniformLocation(progHuman, 'uIsFemale'),
      uPulse: gl.getUniformLocation(progHuman, 'uPulse'),
      uPickMode: gl.getUniformLocation(progHuman, 'uPickMode'),
      uMorphA: gl.getUniformLocation(progHuman, 'uMorphA'),
      uMorphB: gl.getUniformLocation(progHuman, 'uMorphB'),
      uDefSharp: gl.getUniformLocation(progHuman, 'uDefSharp')
    };

    var pLoc = {
      aPos: gl.getAttribLocation(progProp, 'aPos'),
      aNor: gl.getAttribLocation(progProp, 'aNor'),
      uViewProj: gl.getUniformLocation(progProp, 'uViewProj'),
      uModel: gl.getUniformLocation(progProp, 'uModel'),
      uCamPos: gl.getUniformLocation(progProp, 'uCamPos'),
      uColor: gl.getUniformLocation(progProp, 'uColor'),
      uMetal: gl.getUniformLocation(progProp, 'uMetal'),
      uGrid: gl.getUniformLocation(progProp, 'uGrid')
    };

    var boxGeom = createBoxGeom(gl);
    var cylGeom = createCylGeom(gl, 24);

    var muscleTexData = new Uint8Array(32 * 4);
    var muscleTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, muscleTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, muscleTexData);

    var gpuMeshes = {};
    function getGpuMesh(sex) {
      var k = sex === 'female' ? 'female' : 'male';
      if (!gpuMeshes[k]) {
        var dec = decodeMesh(k);
        if (dec) gpuMeshes[k] = uploadHumanMesh(gl, dec);
      }
      return gpuMeshes[k];
    }

    var mode = (options && options.mode) || 'exercise';
    var camYaw = (options && options.initialYaw != null) ? options.initialYaw : (mode === 'explorer' ? 0 : 32);
    var camPitch = (options && options.initialPitch != null) ? options.initialPitch : (mode === 'explorer' ? 2 : 12);
    var camDist = (options && options.initialDist != null) ? options.initialDist : (mode === 'explorer' ? 3.50 : 2.85);
    var camTargetY = (options && options.targetY != null) ? options.targetY : 0.90;
    var userDragged = false;
    var swayDeg = 0;
    var dragging = false;
    var pinchDist = 0;
    var downX = 0, downY = 0, lastX = 0, lastY = 0, movedDist = 0;

    function onDown(e) {
      if (e.touches && e.touches.length === 2) {
        dragging = false;
        pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        return;
      }
      var pt = e.touches ? e.touches[0] : e;
      dragging = true; pinchDist = 0;
      downX = lastX = pt.clientX; downY = lastY = pt.clientY; movedDist = 0;
    }
    function onMove(e) {
      if (e.touches && e.touches.length === 2) {
        var nd = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        if (pinchDist > 0) {
          camDist = Math.max(1.65, Math.min(4.9, camDist * (pinchDist / Math.max(nd, 1))));
          userDragged = true;
        }
        pinchDist = nd;
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (!dragging) return;
      var pt = e.touches ? e.touches[0] : e;
      var dx = pt.clientX - lastX, dy = pt.clientY - lastY;
      lastX = pt.clientX; lastY = pt.clientY;
      movedDist += Math.hypot(dx, dy);
      if (movedDist > 4) {
        userDragged = true;
        camYaw -= dx * 0.56;
        camPitch = Math.max(-16, Math.min(48, camPitch + dy * 0.34));
        if (e.cancelable) e.preventDefault();
      }
    }
    function onUp() {
      pinchDist = 0;
      if (!dragging) return;
      dragging = false;
      if (movedDist < 8 && options && options.onPickMuscle) {
        var rect = canvas.getBoundingClientRect();
        var sx = (downX - rect.left) / rect.width;
        var sy = 1.0 - (downY - rect.top) / rect.height;
        var picked = pickMuscleAt(sx, sy);
        if (picked) options.onPickMuscle(picked);
      }
    }
    function onWheel(e) {
      camDist = Math.max(1.65, Math.min(4.9, camDist + (e.deltaY > 0 ? 0.2 : -0.2)));
      userDragged = true;
      e.preventDefault();
    }

    // Showcase scenes (welcome, today) are decorative: they must never capture a scroll gesture
    var showcase = !!(options && options.showcase);
    if (!showcase) {
      canvas.addEventListener('mousedown', onDown);
      root.addEventListener('mousemove', onMove);
      root.addEventListener('mouseup', onUp);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      canvas.addEventListener('touchstart', onDown, { passive: true });
      canvas.addEventListener('touchmove', onMove, { passive: false });
      canvas.addEventListener('touchend', onUp, { passive: true });
    }

    var lastExerciseId = '';
    var lastSkinResult = null;
    var lastViewProj = new Float32Array(16);
    var lastCamPos = [0, 1.0, 3.4];
    var latestCfg = null;
    var curMorphA = [0.75, 0.72, 0.75, 0.58];
    var curMorphB = [0.0, 0.70, 0.70, 0.75];

    function updateMuscleTexture(cfg, pulse) {
      muscleTexData.fill(0);
      if (mode === 'explorer') {
        var fat = cfg.fatigueMap || {};
        var sel = cfg.selectedMuscle || 'all';
        Object.keys(MUSCLE_INDEX).forEach(function (mKey) {
          var id = MUSCLE_INDEX[mKey];
          var val = Number(fat[mKey]) || 0;
          var r = 0, g = 0, b = 0, a = 0;
          if (sel === mKey) { r = 232; g = 65; b = 44; a = 248; }
          else if (val >= 65) { r = 225; g = 52; b = 40; a = 232; }
          else if (val >= 30) { r = 232; g = 142; b = 34; a = 198; }
          else if (val > 0) { r = 22; g = 180; b = 128; a = 165; }
          muscleTexData[id*4]=r; muscleTexData[id*4+1]=g; muscleTexData[id*4+2]=b; muscleTexData[id*4+3]=a;
        });
      } else if (cfg.exercise) {
        var ex = cfg.exercise;
        (ex.stabilizers || []).forEach(function (mKey) {
          var id = MUSCLE_INDEX[mKey]; if (!id) return;
          muscleTexData[id*4]=86; muscleTexData[id*4+1]=154; muscleTexData[id*4+2]=226; muscleTexData[id*4+3]=85;
        });
        (ex.secondary || []).forEach(function (mKey) {
          var id = MUSCLE_INDEX[mKey]; if (!id) return;
          muscleTexData[id*4]=79; muscleTexData[id*4+1]=124; muscleTexData[id*4+2]=255; muscleTexData[id*4+3]=195;
        });
        (ex.primary || []).forEach(function (mKey) {
          var id = MUSCLE_INDEX[mKey]; if (!id) return;
          var boost = Math.round(215 + pulse * 40);
          muscleTexData[id*4]=232; muscleTexData[id*4+1]=65; muscleTexData[id*4+2]=44; muscleTexData[id*4+3]=boost;
        });
      }
      gl.bindTexture(gl.TEXTURE_2D, muscleTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 32, 1, gl.RGBA, gl.UNSIGNED_BYTE, muscleTexData);
    }

    function drawProp(geom, modelMat, color, metal, isGrid) {
      gl.useProgram(progProp);
      gl.uniform1f(pLoc.uGrid, isGrid ? 1.0 : 0.0);
      gl.uniformMatrix4fv(pLoc.uViewProj, false, lastViewProj);
      gl.uniformMatrix4fv(pLoc.uModel, false, modelMat);
      gl.uniform3fv(pLoc.uCamPos, lastCamPos);
      gl.uniform3fv(pLoc.uColor, color);
      gl.uniform1f(pLoc.uMetal, metal);
      gl.bindBuffer(gl.ARRAY_BUFFER, geom.bp); gl.enableVertexAttribArray(pLoc.aPos); gl.vertexAttribPointer(pLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, geom.bn); gl.enableVertexAttribArray(pLoc.aNor); gl.vertexAttribPointer(pLoc.aNor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geom.bi);
      gl.drawElements(gl.TRIANGLES, geom.count, gl.UNSIGNED_SHORT, 0);
    }

    function draw3DEquipment(cfg, skinRes) {
      var isLight = globalBackdrop === 'light';
      // Studio Charcoal Perspective Grid Floor (matching 21871.jpg!)
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      drawProp(boxGeom, m4Box(0, -0.010, 0, 3.8, 0.008, 3.8), isLight ? [0.72, 0.74, 0.77] : [0.14, 0.15, 0.17], 0.10, true);
      gl.disable(gl.BLEND);

      if (mode === 'explorer' || !cfg.exercise) return;
      var ex = cfg.exercise, prop = ex.equipProp, prof = skinRes.profile, wj = skinRes.worldJoints;
      var lH = [wj[7][12], wj[7][13], wj[7][14]];
      var rH = [wj[10][12], wj[10][13], wj[10][14]];

      if (prof.bench === 'flat') {
        drawProp(boxGeom, m4Box(0, 0.39, -0.18, 0.34, 0.07, 1.18), [0.14, 0.15, 0.19], 0.18);
        drawProp(boxGeom, m4Box(0, 0.20, -0.62, 0.07, 0.39, 0.07), [0.34, 0.36, 0.40], 0.75);
        drawProp(boxGeom, m4Box(0, 0.20,  0.26, 0.07, 0.39, 0.07), [0.34, 0.36, 0.40], 0.75);
        drawProp(boxGeom, m4Box(0, 0.02, -0.62, 0.44, 0.04, 0.09), [0.20, 0.21, 0.25], 0.55);
        drawProp(boxGeom, m4Box(0, 0.02,  0.26, 0.44, 0.04, 0.09), [0.20, 0.21, 0.25], 0.55);
      } else if (prof.bench === 'incline') {
        drawProp(boxGeom, m4Box(0, 0.28, 0.10, 0.34, 0.07, 0.42), [0.14, 0.15, 0.19], 0.18);
        drawProp(boxGeom, m4Box(0, 0.18, 0.12, 0.07, 0.34, 0.07), [0.34, 0.36, 0.40], 0.75);
        drawProp(cylGeom, m4Segment(0, 0.30, -0.05, 0, 0.90, -0.58, 0.14), [0.14, 0.15, 0.19], 0.18);
        drawProp(boxGeom, m4Box(0, 0.38, -0.50, 0.07, 0.78, 0.07), [0.34, 0.36, 0.40], 0.75);
      } else if (prof.bench === 'seat') {
        drawProp(boxGeom, m4Box(0, 0.48, 0.02, 0.36, 0.07, 0.42), [0.14, 0.15, 0.19], 0.18);
        drawProp(boxGeom, m4Box(0, 0.24, 0.02, 0.08, 0.48, 0.08), [0.34, 0.36, 0.40], 0.75);
      }

      if (prof.awTable) {
        drawProp(boxGeom, m4Box(0.10, 1.02, 0.34, 0.82, 0.06, 0.56), [0.14, 0.15, 0.19], 0.2);
        drawProp(boxGeom, m4Box(0.22, 1.07, 0.24, 0.22, 0.04, 0.22), [0.74, 0.19, 0.16], 0.15);
        drawProp(boxGeom, m4Box(-0.26, 0.51, 0.12, 0.05, 1.02, 0.05), [0.30, 0.32, 0.36], 0.72);
        drawProp(boxGeom, m4Box( 0.46, 0.51, 0.12, 0.05, 1.02, 0.05), [0.30, 0.32, 0.36], 0.72);
        drawProp(boxGeom, m4Box(-0.26, 0.51, 0.56, 0.05, 1.02, 0.05), [0.30, 0.32, 0.36], 0.72);
        drawProp(boxGeom, m4Box( 0.46, 0.51, 0.56, 0.05, 1.02, 0.05), [0.30, 0.32, 0.36], 0.72);
      }

      if (prop === 'barbell') {
        var bx = rH[0] - lH[0], by = rH[1] - lH[1], bz = rH[2] - lH[2];
        var bl = Math.hypot(bx, by, bz) || 0.4;
        var ux = bx / bl, uy = by / bl, uz = bz / bl;
        var cx = (lH[0] + rH[0]) * 0.5, cy = (lH[1] + rH[1]) * 0.5, cz = (lH[2] + rH[2]) * 0.5;
        if (prof.barOnBack) {
          var rest = root.IronPulseKinematics3D.backBar(wj[2]);
          cy = rest[0]; cz = rest[1];
        }
        var halfLen = 0.88;
        drawProp(cylGeom, m4Segment(cx - ux*halfLen, cy - uy*halfLen, cz - uz*halfLen, cx + ux*halfLen, cy + uy*halfLen, cz + uz*halfLen, 0.019), [0.64, 0.65, 0.67], 0.86);
        [-1, 1].forEach(function (s) {
          [[0.58, 0.635, 0.21], [0.645, 0.690, 0.16], [0.70, 0.735, 0.115]].forEach(function (pl) {
            drawProp(cylGeom, m4Segment(cx+ux*s*pl[0], cy+uy*s*pl[0], cz+uz*s*pl[0], cx+ux*s*pl[1], cy+uy*s*pl[1], cz+uz*s*pl[1], pl[2]), [0.18, 0.19, 0.21], 0.45);
          });
        });
      } else if (prop === 'dumbbells') {
        [lH, rH].forEach(function (h) {
          drawProp(cylGeom, m4Segment(h[0]-0.11, h[1], h[2], h[0]+0.11, h[1], h[2], 0.016), [0.68, 0.70, 0.72], 0.88);
          drawProp(cylGeom, m4Segment(h[0]-0.13, h[1], h[2], h[0]-0.07, h[1], h[2], 0.072), [0.16, 0.17, 0.20], 0.48);
          drawProp(cylGeom, m4Segment(h[0]+0.07, h[1], h[2], h[0]+0.13, h[1], h[2], 0.072), [0.16, 0.17, 0.20], 0.48);
        });
      } else if (prop === 'pullup_bar') {
        var barY = ex.kinematics === 'inverted_row' ? 0.88 : 2.02;
        drawProp(cylGeom, m4Segment(-0.72, barY, 0, 0.72, barY, 0, 0.022), [0.66, 0.68, 0.72], 0.88);
        drawProp(cylGeom, m4Segment(-0.72, 0, 0, -0.72, barY, 0, 0.028), [0.20, 0.22, 0.26], 0.55);
        drawProp(cylGeom, m4Segment( 0.72, 0, 0,  0.72, barY, 0, 0.028), [0.20, 0.22, 0.26], 0.55);
      } else if (prop === 'dip_bars') {
        [-0.30, 0.30].forEach(function (dx) {
          drawProp(cylGeom, m4Segment(dx, 1.05, -0.35, dx, 1.05, 0.35, 0.022), [0.66, 0.68, 0.72], 0.85);
          drawProp(cylGeom, m4Segment(dx, 0, -0.32, dx, 1.05, -0.32, 0.025), [0.20, 0.22, 0.26], 0.55);
          drawProp(cylGeom, m4Segment(dx, 0,  0.32, dx, 1.05,  0.32, 0.025), [0.20, 0.22, 0.26], 0.55);
        });
      } else if (prop === 'cable' || prop === 'aw_cable') {
        var towZ = ex.kinematics === 'cable_fly' ? -0.35 : 0.72;
        drawProp(boxGeom, m4Box(0, 1.02, towZ, 0.26, 2.04, 0.24), [0.16, 0.17, 0.21], 0.48);
        drawProp(cylGeom, m4Segment(0, 1.35, towZ, rH[0], rH[1], rH[2], 0.008), [0.76, 0.78, 0.82], 0.78);
        if (ex.kinematics === 'cable_fly' || ex.kinematics === 'face_pull' || ex.kinematics === 'pulldown') {
          drawProp(cylGeom, m4Segment(0, 1.35, towZ, lH[0], lH[1], lH[2], 0.008), [0.76, 0.78, 0.82], 0.78);
        }
      } else if (prop === 'aw_belt') {
        drawProp(cylGeom, m4Segment(rH[0], rH[1], rH[2], rH[0], Math.max(0.18, rH[1] - 0.55), rH[2], 0.015), [0.88, 0.24, 0.18], 0.25);
        drawProp(cylGeom, m4Segment(rH[0], Math.max(0.08, rH[1] - 0.62), rH[2], rH[0], Math.max(0.18, rH[1] - 0.52), rH[2], 0.12), [0.16, 0.17, 0.20], 0.55);
      } else if (prop === 'kettlebell' || prop === 'medball') {
        var mx = (lH[0]+rH[0])*0.5, my = (lH[1]+rH[1])*0.5 - 0.05, mz = (lH[2]+rH[2])*0.5;
        drawProp(cylGeom, m4Segment(mx, my-0.10, mz, mx, my+0.10, mz, 0.11), prop === 'medball' ? [0.72, 0.20, 0.16] : [0.16, 0.17, 0.20], 0.45);
      } else if (prop === 'box') {
        drawProp(boxGeom, m4Box(0, 0.22, prof.box === 'back' ? -0.78 : 0.45, 0.55, 0.44, 0.50), [0.16, 0.17, 0.21], 0.25);
      }
    }

    function drawHumanPass(gpuMesh, skinRes, sex, pulse, pickMode) {
      gl.useProgram(progHuman);
      gl.uniformMatrix4fv(hLoc.uViewProj, false, lastViewProj);
      gl.uniformMatrix4fv(hLoc.uBones, false, skinRes.bones);
      gl.uniform3fv(hLoc.uCamPos, lastCamPos);
      var styleNum = globalStyle === 'porcelain' ? 0.0 : (globalStyle === 'clay' ? 1.0 : 2.0);
      gl.uniform1f(hLoc.uStyleMode, styleNum);
      gl.uniform1f(hLoc.uIsFemale, sex === 'female' ? 1.0 : 0.0);
      gl.uniform1f(hLoc.uPulse, pulse);
      gl.uniform1f(hLoc.uPickMode, pickMode ? 1.0 : 0.0);
      gl.uniform4fv(hLoc.uMorphA, curMorphA);
      gl.uniform4fv(hLoc.uMorphB, curMorphB);
      gl.uniform1f(hLoc.uDefSharp, curMorphB[3]);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, muscleTex);
      gl.uniform1i(hLoc.uMuscleTex, 0);

      function bindAttr(loc, buf, size) {
        if (loc < 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      }
      bindAttr(hLoc.aPos, gpuMesh.pos, 3);
      bindAttr(hLoc.aNor, gpuMesh.nor, 3);
      bindAttr(hLoc.aAO, gpuMesh.ao, 1);
      bindAttr(hLoc.aBones, gpuMesh.bones, 4);
      bindAttr(hLoc.aWeights, gpuMesh.weights, 4);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpuMesh.idx);
      gl.drawElements(gl.TRIANGLES, gpuMesh.count, gl.UNSIGNED_SHORT, 0);
    }

    function pickMuscleAt(nx, ny) {
      if (!latestCfg || !lastSkinResult) return null;
      var gpuMesh = getGpuMesh(latestCfg.sex);
      if (!gpuMesh) return null;
      var px = Math.max(0, Math.min(canvas.width - 1, Math.floor(nx * canvas.width)));
      var py = Math.max(0, Math.min(canvas.height - 1, Math.floor(ny * canvas.height)));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      drawHumanPass(gpuMesh, lastSkinResult, latestCfg.sex, 0, true);
      var out = new Uint8Array(4);
      gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return INDEX_TO_MUSCLE[out[0]] || null;
    }

    function renderFrame(cfg, u) {
      latestCfg = cfg;
      var gpuMesh = getGpuMesh(cfg.sex);
      if (!gpuMesh) return null;

      var dpr = Math.min(1.75, root.devicePixelRatio || 1);
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(120, Math.round((rect.width || 320) * dpr));
      var h = Math.max(120, Math.round((rect.height || 260) * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
      }

      var isIdle = (mode === 'explorer');
      var exId = cfg.exercise ? cfg.exercise.id : '';
      var prof = !isIdle ? root.IronPulseKinematics3D.PROFILES[cfg.exercise ? cfg.exercise.kinematics : 'squat'] : null;

      if (!isIdle && exId !== lastExerciseId) {
        lastExerciseId = exId;
        if (prof && prof.cam && !userDragged) {
          camYaw = prof.cam[0];
          camPitch = Math.min(16, prof.cam[1]);
          // Bold commanding framing (~75% of stage height — fixes the tiny figure in v2.2!)
          camDist = Math.max(2.65, Math.min(3.35, prof.cam[2] * 0.96));
          camTargetY = prof.cam[3];
        }
      }

      var skinRes = root.IronPulseKinematics3D.computeSkinMatrices(
        gpuMesh.joints,
        cfg.exercise ? cfg.exercise.kinematics : 'squat',
        u,
        isIdle
      );
      lastSkinResult = skinRes;

      var aspect = w / h;
      var effectiveDist = camDist;
      if (!userDragged && aspect > 1.25) {
        effectiveDist = camDist * (1.0 + (aspect - 1.25) * 0.14);
      }

      if (options && options.distScale) effectiveDist *= options.distScale;

      var yr = (camYaw + swayDeg) * Math.PI / 180;
      var pr = camPitch * Math.PI / 180;
      var cx = Math.sin(yr) * Math.cos(pr) * effectiveDist;
      var cy = camTargetY + Math.sin(pr) * effectiveDist;
      var cz = Math.cos(yr) * Math.cos(pr) * effectiveDist;
      lastCamPos = [cx, cy, cz];

      var proj = new Float32Array(16);
      var view = new Float32Array(16);
      m4Perspective(proj, 35 * Math.PI / 180, aspect, 0.1, 22.0);
      m4LookAt(view, cx, cy, cz, 0, camTargetY, 0);
      m4Mul(lastViewProj, proj, view);

      var physKey = (cfg && cfg.physique) || globalPhysique || 'mass';
      var pm = PHYSIQUE_MORPHS[physKey] || PHYSIQUE_MORPHS.mass;
      for (var mi = 0; mi < 4; mi++) {
        curMorphA[mi] += (pm.a[mi] - curMorphA[mi]) * 0.14;
        curMorphB[mi] += (pm.b[mi] - curMorphB[mi]) * 0.14;
      }
      updateMuscleTexture(cfg, skinRes.p);

      if (canvas.parentElement) {
        canvas.parentElement.classList.toggle('studio-light', globalBackdrop === 'light');
      }

      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);

      draw3DEquipment(cfg, skinRes);
      drawHumanPass(gpuMesh, skinRes, cfg.sex, skinRes.p, false);
      return skinRes;
    }

    var rafId = null, lastTs = 0, u = 0, paused = false, speed = 1.0;
    var elapsed = 0, onScreen = true, firstFrame = true;
    var reduceMotion = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (showcase && reduceMotion) { paused = true; u = 0.3; }

    // Stop drawing while scrolled out of view: saves battery and keeps scrolling smooth
    var viewObserver = null;
    if (root.IntersectionObserver) {
      viewObserver = new root.IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
      });
      viewObserver.observe(canvas);
    }

    function tick(ts) {
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (!onScreen) {
        rafId = root.requestAnimationFrame(tick);
        return;
      }
      if (showcase && !paused) {
        elapsed += dt;
        swayDeg = Math.sin(elapsed * 0.35) * 16;
      }
      if (!paused) u = (u + dt * (mode === 'explorer' ? 0.16 : 0.34) * speed) % 1;
      var cfg = options.getConfig();
      var res = renderFrame(cfg, u);
      if (firstFrame && res) {
        firstFrame = false;
        canvas.classList.add('gl-ready');
      }
      if (options.onFrame && res) options.onFrame(res, u);
      rafId = root.requestAnimationFrame(tick);
    }
    rafId = root.requestAnimationFrame(tick);

    return {
      stop: function () {
        if (rafId) root.cancelAnimationFrame(rafId);
        rafId = null;
        if (viewObserver) viewObserver.disconnect();
        canvas.removeEventListener('mousedown', onDown);
        root.removeEventListener('mousemove', onMove);
        root.removeEventListener('mouseup', onUp);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('touchstart', onDown);
        canvas.removeEventListener('touchmove', onMove);
        canvas.removeEventListener('touchend', onUp);
        try { var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (ignored) {}
      },
      setPaused: function (v) { paused = !!v; },
      isPaused: function () { return paused; },
      setSpeed: function (s) { speed = s; },
      setProgress: function (val) { u = Math.max(0, Math.min(0.999, val)); },
      setCameraAngle: function (yawDeg, pitchDeg) {
        userDragged = true;
        camYaw = yawDeg;
        if (pitchDeg != null) camPitch = pitchDeg;
      },
      setPresetView: function (presetKey) {
        userDragged = true;
        var prof = (latestCfg && latestCfg.exercise)
          ? root.IronPulseKinematics3D.PROFILES[latestCfg.exercise.kinematics]
          : null;
        if (prof && prof.camPresets && prof.camPresets[presetKey]) {
          camYaw = prof.camPresets[presetKey][0];
          camPitch = prof.camPresets[presetKey][1];
        } else if (presetKey === 'front') {
          camYaw = 0; camPitch = 8;
        } else if (presetKey === 'threeq') {
          camYaw = 34; camPitch = 12;
        } else if (presetKey === 'side') {
          camYaw = 86; camPitch = 10;
        }
      }
    };
  }

  root.IronPulse3D = {
    create3DScene: create3DScene,
    setGlobalStyle: setGlobalStyle,
    getGlobalStyle: getGlobalStyle,
    setGlobalBackdrop: setGlobalBackdrop,
    getGlobalBackdrop: getGlobalBackdrop,
    setGlobalPhysique: setGlobalPhysique,
    getGlobalPhysique: getGlobalPhysique,
    PHYSIQUE_MORPHS: PHYSIQUE_MORPHS,
    MUSCLE_INDEX: MUSCLE_INDEX
  };
})(typeof window !== 'undefined' ? window : globalThis);
