(function (root) {
  'use strict';

  var PARENTS = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
  var DEG = Math.PI / 180;

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function cycleWave(u) {
    var phase, p;
    if (u < 0.42) {
      phase = 'ECCENTRIC';
      p = easeInOut(u / 0.42);
    } else if (u < 0.55) {
      phase = 'PEAK TENSION';
      p = 1;
    } else if (u < 0.88) {
      phase = 'DRIVE / LOCKOUT';
      p = 1 - easeInOut((u - 0.55) / 0.33);
    } else {
      phase = 'RESET / BRACE';
      p = 0;
    }
    return { p: p, phase: phase };
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerp3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

  function vSub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
  function vAdd(a, b) { return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; }
  function vScale(a, s) { return [a[0]*s, a[1]*s, a[2]*s]; }
  function vDot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
  function vCross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
  function vNorm(a) {
    var l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0]/l, a[1]/l, a[2]/l];
  }

  // Analytical 2-Bone 3D Inverse Kinematics (Law of Cosines + Anatomical Pole Vector)
  function solveTwoBoneIK(rootPos, targetPos, polePos, L1, L2) {
    var diff = vSub(targetPos, rootPos);
    var dist = vLen(diff);
    var maxReach = (L1 + L2) * 0.992;
    var minReach = Math.abs(L1 - L2) + 0.025;
    var clamped = Math.max(minReach, Math.min(maxReach, dist));
    var dir = vNorm(diff);
    var endPos = vAdd(rootPos, vScale(dir, clamped));

    var poleVec = vSub(polePos, rootPos);
    var proj = vScale(dir, vDot(poleVec, dir));
    var bend = vSub(poleVec, proj);
    if (vLen(bend) < 1e-4) {
      bend = vCross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    }
    var bendDir = vNorm(bend);

    var cosA = (L1 * L1 + clamped * clamped - L2 * L2) / (2 * L1 * clamped);
    cosA = Math.max(-1, Math.min(1, cosA));
    var sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    var midPos = vAdd(
      rootPos,
      vAdd(vScale(dir, L1 * cosA), vScale(bendDir, L1 * sinA))
    );
    return { mid: midPos, end: endPos };
  }

  function m4AlignBasis(origin, wDir, wUpHint, bindDir, bindUpHint) {
    function basis3(d, up) {
      var x = vNorm(d);
      var z = vCross(x, up);
      if (vLen(z) < 1e-4) z = vCross(x, Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
      z = vNorm(z);
      var y = vNorm(vCross(z, x));
      return [x, y, z];
    }
    var B = basis3(bindDir, bindUpHint);
    var W = basis3(wDir, wUpHint);
    var m = new Float32Array(16);
    for (var col = 0; col < 3; col++) {
      for (var row = 0; row < 3; row++) {
        m[col * 4 + row] = W[0][row] * B[0][col] + W[1][row] * B[1][col] + W[2][row] * B[2][col];
      }
    }
    m[12] = origin[0];
    m[13] = origin[1];
    m[14] = origin[2];
    m[15] = 1;
    return m;
  }

  function m4Id(out) {
    out.fill(0);
    out[0] = out[5] = out[10] = out[15] = 1;
    return out;
  }

  function m4Mul(out, a, b) {
    var a00=a[0],a01=a[1],a02=a[2],a03=a[3],
        a10=a[4],a11=a[5],a12=a[6],a13=a[7],
        a20=a[8],a21=a[9],a22=a[10],a23=a[11],
        a30=a[12],a31=a[13],a32=a[14],a33=a[15];
    for (var col = 0; col < 4; col++) {
      var b0 = b[col*4], b1 = b[col*4+1], b2 = b[col*4+2], b3 = b[col*4+3];
      out[col*4]   = a00*b0 + a10*b1 + a20*b2 + a30*b3;
      out[col*4+1] = a01*b0 + a11*b1 + a21*b2 + a31*b3;
      out[col*4+2] = a02*b0 + a12*b1 + a22*b2 + a32*b3;
      out[col*4+3] = a03*b0 + a13*b1 + a23*b2 + a33*b3;
    }
    return out;
  }

  function m4FromTRS(out, tx, ty, tz, rxDeg, ryDeg, rzDeg) {
    var rx = rxDeg * DEG, ry = ryDeg * DEG, rz = rzDeg * DEG;
    var cx = Math.cos(rx), sx = Math.sin(rx);
    var cy = Math.cos(ry), sy = Math.sin(ry);
    var cz = Math.cos(rz), sz = Math.sin(rz);
    out[0]  = cy * cz + sy * sx * sz;
    out[1]  = cx * sz;
    out[2]  = -sy * cz + cy * sx * sz;
    out[3]  = 0;
    out[4]  = -cy * sz + sy * sx * cz;
    out[5]  = cx * cz;
    out[6]  = sy * sz + cy * sx * cz;
    out[7]  = 0;
    out[8]  = sy * cx;
    out[9]  = -sx;
    out[10] = cy * cx;
    out[11] = 0;
    out[12] = tx;
    out[13] = ty;
    out[14] = tz;
    out[15] = 1;
    return out;
  }

  function sym(cfg) {
    var r = {};
    r[0] = cfg.pelvis || [0,0,0]; r[1] = cfg.spine || [0,0,0];
    r[2] = cfg.chest  || [0,0,0]; r[3] = cfg.neck  || [0,0,0]; r[4] = cfg.head || [0,0,0];
    var ra = cfg.rArm || cfg.arm || [0, 0, -42];
    var la = cfg.lArm || [ra[0], -ra[1], -ra[2]];
    var re = cfg.rElb || cfg.elb || [0, 0, 0];
    var le = cfg.lElb || [re[0], -re[1], -re[2]];
    var rh = cfg.rHip || cfg.hip || [0, 0, 0];
    var lh = cfg.lHip || [rh[0], -rh[1], -rh[2]];
    var rk = cfg.rKnee || cfg.knee || [0, 0, 0];
    var lk = cfg.lKnee || [rk[0], -rk[1], -rk[2]];
    var rf = cfg.rFoot || cfg.foot || [0, 0, 0];
    var lf = cfg.lFoot || [rf[0], -rf[1], -rf[2]];
    r[5] = la; r[6] = le; r[7] = [0,0,0];
    r[8] = ra; r[9] = re; r[10] = [0,0,0];
    r[11] = lh; r[12] = lk; r[13] = lf;
    r[14] = rh; r[15] = rk; r[16] = rf;
    return {
      rots: r,
      pos: cfg.pos || [0, 0, 0],
      ikHands: cfg.ikHands || null,
      ikFeet: cfg.ikFeet || null
    };
  }

  var IDLE_START = sym({ arm: [0, 0, -34], elb: [0, -10, 0], chest: [-2, 0, 0] });
  var IDLE_PEAK  = sym({ arm: [0, 0, -31], elb: [0, -12, 0], chest: [-4, 0, 0] });

  var PROFILES = {
    bench_press: {
      cam: [52, 18, 3.25, 0.66], camPresets: { front: [135, 22], threeq: [52, 18], side: [90, 12] },
      bench: 'flat', ground: false,
      start: sym({
        pelvis: [-90, 0, 0], pos: [0, -0.45, -0.08], chest: [4, 0, 0],
        ikHands: { l: [-0.34, 1.06, -0.34], r: [0.34, 1.06, -0.34], poleL: [-0.62, 0.35, -0.10], poleR: [0.62, 0.35, -0.10] },
        ikFeet:  { l: [-0.24, 0.08, 0.44],  r: [0.24, 0.08, 0.44],  poleL: [-0.26, 0.62, 0.62],  poleR: [0.26, 0.62, 0.62] }
      }),
      peak: sym({
        pelvis: [-90, 0, 0], pos: [0, -0.45, -0.08], chest: [4, 0, 0],
        ikHands: { l: [-0.34, 0.66, -0.30], r: [0.34, 0.66, -0.30], poleL: [-0.56, 0.25, -0.06], poleR: [0.56, 0.25, -0.06] },
        ikFeet:  { l: [-0.24, 0.08, 0.44],  r: [0.24, 0.08, 0.44],  poleL: [-0.26, 0.62, 0.62],  poleR: [0.26, 0.62, 0.62] }
      })
    },
    incline_press: {
      cam: [46, 16, 3.25, 0.88], camPresets: { front: [132, 20], threeq: [46, 16], side: [90, 12] },
      bench: 'incline', ground: false,
      start: sym({
        pelvis: [-52, 0, 0], pos: [0, -0.40, -0.04], chest: [4, 0, 0],
        ikHands: { l: [-0.20, 1.38, -0.14], r: [0.20, 1.38, -0.14], poleL: [-0.58, 0.82, 0.08], poleR: [0.58, 0.82, 0.08] },
        ikFeet:  { l: [-0.24, 0.08, 0.56],  r: [0.24, 0.08, 0.56],  poleL: [-0.26, 0.62, 0.72], poleR: [0.26, 0.62, 0.72] }
      }),
      peak: sym({
        pelvis: [-52, 0, 0], pos: [0, -0.40, -0.04], chest: [4, 0, 0],
        ikHands: { l: [-0.34, 1.00, -0.12], r: [0.34, 1.00, -0.12], poleL: [-0.56, 0.68, 0.06], poleR: [0.56, 0.68, 0.06] },
        ikFeet:  { l: [-0.24, 0.08, 0.56],  r: [0.24, 0.08, 0.56],  poleL: [-0.26, 0.62, 0.72], poleR: [0.26, 0.62, 0.72] }
      })
    },
    pushup: {
      cam: [48, 16, 2.95, 0.44], ground: false,
      start: sym({
        pelvis: [76, 0, 0], pos: [0, -0.50, 0.0],
        ikHands: { l: [-0.28, 0.04, 0.36], r: [0.28, 0.04, 0.36], poleL: [-0.55, 0.45, 0.12], poleR: [0.55, 0.45, 0.12] },
        hip: [4, 0, 0], knee: [4, 0, 0]
      }),
      peak: sym({
        pelvis: [86, 0, 0], pos: [0, -0.74, 0.0],
        ikHands: { l: [-0.28, 0.04, 0.36], r: [0.28, 0.04, 0.36], poleL: [-0.52, 0.40, 0.04], poleR: [0.52, 0.40, 0.04] },
        hip: [2, 0, 0], knee: [4, 0, 0]
      })
    },
    pushup_decline: {
      cam: [48, 16, 3.05, 0.48], box: 'back', ground: false,
      start: sym({
        pelvis: [90, 0, 0], pos: [0, -0.44, 0.0],
        ikHands: { l: [-0.28, 0.04, 0.38], r: [0.28, 0.04, 0.38], poleL: [-0.55, 0.45, 0.14], poleR: [0.55, 0.45, 0.14] },
        hip: [0, 0, 0], knee: [4, 0, 0]
      }),
      peak: sym({
        pelvis: [98, 0, 0], pos: [0, -0.68, 0.0],
        ikHands: { l: [-0.28, 0.04, 0.38], r: [0.28, 0.04, 0.38], poleL: [-0.52, 0.40, 0.06], poleR: [0.52, 0.40, 0.06] },
        hip: [0, 0, 0], knee: [4, 0, 0]
      })
    },
    pike_pushup: {
      cam: [46, 16, 2.95, 0.56], ground: false,
      start: sym({ pelvis: [122,0,0], pos:[0,-0.25,0.0], spine:[14,0,0], arm:[0,-55,75], elb:[0,-10,0], hip:[-82,0,0], knee:[10,0,0] }),
      peak:  sym({ pelvis: [130,0,0], pos:[0,-0.46,0.04], spine:[14,0,0], arm:[0,-22,35], elb:[0,-95,0], hip:[-88,0,0], knee:[14,0,0] })
    },
    dip: {
      cam: [34, 14, 3.05, 0.96], ground: false,
      start: sym({
        pelvis: [12, 0, 0], pos: [0, 0.16, 0.0], hip: [-18, 0, 0], knee: [68, 0, 0],
        ikHands: { l: [-0.30, 1.05, 0.06], r: [0.30, 1.05, 0.06], poleL: [-0.46, 1.25, -0.35], poleR: [0.46, 1.25, -0.35] }
      }),
      peak: sym({
        pelvis: [22, 0, 0], pos: [0, -0.08, 0.0], hip: [-22, 0, 0], knee: [76, 0, 0],
        ikHands: { l: [-0.30, 1.05, 0.06], r: [0.30, 1.05, 0.06], poleL: [-0.46, 1.35, -0.45], poleR: [0.46, 1.35, -0.45] }
      })
    },
    cable_fly: {
      cam: [18, 10, 3.25, 1.02], ground: true,
      start: sym({
        spine: [10, 0, 0], lHip: [-14, 0, 0], lKnee: [18, 0, 0], rHip: [12, 0, 0], rKnee: [10, 0, 0],
        ikHands: { l: [-0.66, 1.34, 0.04], r: [0.66, 1.34, 0.04], poleL: [-0.55, 1.26, -0.28], poleR: [0.55, 1.26, -0.28] }
      }),
      peak: sym({
        spine: [14, 0, 0], lHip: [-14, 0, 0], lKnee: [18, 0, 0], rHip: [12, 0, 0], rKnee: [10, 0, 0],
        ikHands: { l: [-0.07, 1.22, 0.56], r: [0.07, 1.22, 0.56], poleL: [-0.52, 1.24, 0.25], poleR: [0.52, 1.24, 0.25] }
      })
    },
    ohp: {
      cam: [24, 10, 3.45, 1.12], ground: true,
      start: sym({
        knee: [4, 0, 0],
        ikHands: { l: [-0.34, 1.48, 0.16], r: [0.34, 1.48, 0.16], poleL: [-0.44, 1.18, 0.34], poleR: [0.44, 1.18, 0.34] }
      }),
      peak: sym({
        knee: [2, 0, 0],
        ikHands: { l: [-0.34, 2.02, 0.04], r: [0.34, 2.02, 0.04], poleL: [-0.48, 1.72, 0.18], poleR: [0.48, 1.72, 0.18] }
      })
    },
    lateral_raise: {
      cam: [18, 10, 3.25, 1.02], ground: true,
      start: sym({
        spine: [6, 0, 0], knee: [6, 0, 0],
        ikHands: { l: [-0.28, 0.96, 0.14], r: [0.28, 0.96, 0.14], poleL: [-0.46, 1.18, -0.10], poleR: [0.46, 1.18, -0.10] }
      }),
      peak: sym({
        spine: [8, 0, 0], knee: [6, 0, 0],
        ikHands: { l: [-0.74, 1.44, 0.24], r: [0.74, 1.44, 0.24], poleL: [-0.56, 1.48, 0.02], poleR: [0.56, 1.48, 0.02] }
      })
    },
    face_pull: {
      cam: [40, 12, 3.15, 1.02], ground: true,
      start: sym({
        spine: [6, 0, 0], knee: [12, 0, 0], hip: [-10, 0, 0],
        ikHands: { l: [-0.14, 1.38, 0.56], r: [0.14, 1.38, 0.56], poleL: [-0.42, 1.34, 0.24], poleR: [0.42, 1.34, 0.24] }
      }),
      peak: sym({
        spine: [-6, 0, 0], knee: [12, 0, 0], hip: [-10, 0, 0],
        ikHands: { l: [-0.28, 1.62, 0.08], r: [0.28, 1.62, 0.08], poleL: [-0.56, 1.46, -0.12], poleR: [0.56, 1.46, -0.12] }
      })
    },
    pullup: {
      cam: [20, 10, 3.55, 1.24], ground: false,
      start: sym({
        pos: [0, -0.06, 0], knee: [14, 0, 0],
        ikHands: { l: [-0.42, 2.02, 0.0], r: [0.42, 2.02, 0.0], poleL: [-0.56, 1.72, 0.16], poleR: [0.56, 1.72, 0.16] }
      }),
      peak: sym({
        pos: [0, 0.34, 0], chest: [-8, 0, 0], knee: [22, 0, 0],
        ikHands: { l: [-0.42, 2.02, 0.0], r: [0.42, 2.02, 0.0], poleL: [-0.58, 1.62, 0.14], poleR: [0.58, 1.62, 0.14] }
      })
    },
    pulldown: {
      cam: [24, 12, 3.25, 0.98], bench: 'seat', ground: false,
      start: sym({
        pos: [0, -0.28, 0], spine: [-6, 0, 0], hip: [-88, 0, 0], knee: [88, 0, 0],
        ikHands: { l: [-0.44, 1.74, 0.08], r: [0.44, 1.74, 0.08], poleL: [-0.56, 1.44, 0.20], poleR: [0.56, 1.44, 0.20] }
      }),
      peak: sym({
        pos: [0, -0.28, 0], spine: [-14, 0, 0], hip: [-88, 0, 0], knee: [88, 0, 0],
        ikHands: { l: [-0.36, 1.18, 0.12], r: [0.36, 1.18, 0.12], poleL: [-0.54, 1.02, -0.10], poleR: [0.54, 1.02, -0.10] }
      })
    },
    row: {
      cam: [44, 14, 3.15, 0.92], ground: true,
      start: sym({
        spine: [24, 0, 0], chest: [22, 0, 0], hip: [-26, 0, 0], knee: [26, 0, 0],
        ikHands: { l: [-0.30, 0.66, 0.34], r: [0.30, 0.66, 0.34], poleL: [-0.44, 0.98, 0.12], poleR: [0.44, 0.98, 0.12] }
      }),
      peak: sym({
        spine: [24, 0, 0], chest: [20, 0, 0], hip: [-26, 0, 0], knee: [26, 0, 0],
        ikHands: { l: [-0.28, 1.02, 0.20], r: [0.28, 1.02, 0.20], poleL: [-0.46, 1.38, -0.14], poleR: [0.46, 1.38, -0.14] }
      })
    },
    inverted_row: {
      cam: [44, 14, 3.05, 0.56], ground: false,
      start: sym({
        pelvis: [-72, 0, 0], pos: [0, -0.52, 0], hip: [6, 0, 0], knee: [6, 0, 0],
        ikHands: { l: [-0.32, 0.88, -0.24], r: [0.32, 0.88, -0.24], poleL: [-0.50, 0.62, -0.05], poleR: [0.50, 0.62, -0.05] }
      }),
      peak: sym({
        pelvis: [-58, 0, 0], pos: [0, -0.32, 0], hip: [4, 0, 0], knee: [6, 0, 0],
        ikHands: { l: [-0.32, 0.88, -0.24], r: [0.32, 0.88, -0.24], poleL: [-0.52, 0.58, 0.04], poleR: [0.52, 0.58, 0.04] }
      })
    },
    squat: {
      cam: [28, 12, 3.42, 0.90], camPresets: { front: [0, 8], threeq: [28, 12], side: [86, 10] }, ground: true,
      barOnBack: true, // hands are solved from the bar on the upper back, so they never leave it
      start: sym({ hip: [-6, 0, 0], knee: [8, 0, 0] }),
      peak: sym({ spine: [14, 0, 0], chest: [10, 0, 0], hip: [-94, 0, 0], knee: [102, 0, 0] })
    },
    split_squat: {
      cam: [44, 14, 3.30, 0.88], ground: true,
      start: sym({ arm:[0,0,-46], elb:[0,-10,0], lHip:[-18,0,0], lKnee:[20,0,0], rHip:[24,0,0], rKnee:[24,0,0] }),
      peak:  sym({ spine:[10,0,0], arm:[0,0,-46], elb:[0,-10,0], lHip:[-82,0,0], lKnee:[88,0,0], rHip:[20,0,0], rKnee:[96,0,0] })
    },
    rdl: {
      cam: [46, 14, 3.30, 0.90], ground: true,
      start: sym({
        hip: [-6, 0, 0], knee: [10, 0, 0],
        ikHands: { l: [-0.26, 0.86, 0.15], r: [0.26, 0.86, 0.15], poleL: [-0.36, 1.14, -0.14], poleR: [0.36, 1.14, -0.14] }
      }),
      peak: sym({
        spine: [34, 0, 0], chest: [32, 0, 0], hip: [-48, 0, 0], knee: [16, 0, 0],
        ikHands: { l: [-0.26, 0.44, 0.24], r: [0.26, 0.44, 0.24], poleL: [-0.36, 0.78, 0.12], poleR: [0.36, 0.78, 0.12] }
      })
    },
    deadlift: {
      cam: [46, 14, 3.30, 0.88], ground: true,
      start: sym({
        spine: [28, 0, 0], chest: [24, 0, 0], hip: [-78, 0, 0], knee: [66, 0, 0],
        ikHands: { l: [-0.28, 0.36, 0.26], r: [0.28, 0.36, 0.26], poleL: [-0.38, 0.72, 0.06], poleR: [0.38, 0.72, 0.06] }
      }),
      peak: sym({
        spine: [2, 0, 0], chest: [-4, 0, 0], hip: [-4, 0, 0], knee: [6, 0, 0],
        ikHands: { l: [-0.28, 0.86, 0.15], r: [0.28, 0.86, 0.15], poleL: [-0.38, 1.14, -0.12], poleR: [0.38, 1.14, -0.12] }
      })
    },
    calf_raise: {
      cam: [42, 12, 3.20, 0.88], ground: false,
      start: sym({ pos:[0,0.0,0], arm:[0,0,-46], elb:[0,-12,0], foot:[8,0,0] }),
      peak:  sym({ pos:[0,0.12,0], arm:[0,0,-46], elb:[0,-12,0], foot:[-26,0,0] })
    },
    curl: {
      cam: [34, 10, 3.20, 1.02], ground: true,
      start: sym({
        knee: [5, 0, 0],
        ikHands: { l: [-0.28, 0.88, 0.14], r: [0.28, 0.88, 0.14], poleL: [-0.32, 1.12, -0.18], poleR: [0.32, 1.12, -0.18] }
      }),
      peak: sym({
        knee: [5, 0, 0],
        ikHands: { l: [-0.26, 1.38, 0.22], r: [0.26, 1.38, 0.22], poleL: [-0.32, 1.08, -0.10], poleR: [0.32, 1.08, -0.10] }
      })
    },
    triceps_ext: {
      cam: [40, 12, 3.20, 1.02], ground: true,
      start: sym({
        spine: [10, 0, 0], knee: [10, 0, 0],
        ikHands: { l: [-0.16, 1.36, 0.34], r: [0.16, 1.36, 0.34], poleL: [-0.30, 1.12, -0.06], poleR: [0.30, 1.12, -0.06] }
      }),
      peak: sym({
        spine: [10, 0, 0], knee: [10, 0, 0],
        ikHands: { l: [-0.18, 0.84, 0.28], r: [0.18, 0.84, 0.28], poleL: [-0.30, 1.12, -0.06], poleR: [0.30, 1.12, -0.06] }
      })
    },
    aw_pronation: {
      cam: [26, 14, 3.05, 1.06], awTable: true, ground: true,
      start: sym({ spine:[8,12,0], lArm:[0,-10,-46], lElb:[0,-25,0], rArm:[0,-52,-18], rElb:[0,-82,0], knee:[14,0,0] }),
      peak:  sym({ spine:[4,-16,0], lArm:[0,-10,-46], lElb:[0,-25,0], rArm:[0,-72,8], rElb:[0,-118,0], knee:[14,0,0] })
    },
    aw_cupping: {
      cam: [36, 16, 3.05, 1.04], awTable: true, ground: true,
      start: sym({ spine:[14,0,0], lArm:[0,-20,-42], lElb:[0,-45,0], rArm:[0,-68,-12], rElb:[0,-76,0], knee:[16,0,0] }),
      peak:  sym({ spine:[16,-10,0], lArm:[0,-20,-42], lElb:[0,-45,0], rArm:[0,-78,-6], rElb:[0,-108,0], knee:[16,0,0] })
    },
    aw_rising: {
      cam: [36, 12, 3.10, 1.04], ground: true,
      start: sym({ lArm:[0,0,-46], lElb:[0,-15,0], rArm:[0,-30,-40], rElb:[0,-76,0], knee:[8,0,0] }),
      peak:  sym({ lArm:[0,0,-46], lElb:[0,-15,0], rArm:[0,-48,-24], rElb:[0,-112,0], knee:[8,0,0] })
    },
    aw_back_pressure: {
      cam: [40, 14, 3.10, 1.04], awTable: true, ground: true,
      start: sym({ spine:[14,10,0], lArm:[0,-10,-46], lElb:[0,-30,0], rArm:[0,-78,4], rElb:[0,-82,0], knee:[16,0,0] }),
      peak:  sym({ spine:[-12,-14,0], lArm:[0,-10,-46], lElb:[0,-30,0], rArm:[0,-26,-20], rElb:[0,-108,0], knee:[20,0,0] })
    },
    aw_side_pressure: {
      cam: [18, 14, 3.05, 1.06], awTable: true, ground: true,
      start: sym({ spine:[8,18,0], lArm:[0,-10,-46], lElb:[0,-35,0], rArm:[0,-34,-14], rElb:[0,-92,0], knee:[16,0,0] }),
      peak:  sym({ spine:[10,-22,0], lArm:[0,-10,-46], lElb:[0,-35,0], rArm:[0,-98,-8], rElb:[0,-98,0], knee:[18,0,0] })
    },
    kb_swing: {
      cam: [46, 12, 3.25, 0.94], ground: true,
      start: sym({ spine:[30,0,0], chest:[24,0,0], arm:[0,-28,-48], elb:[0,-8,0], hip:[-52,0,0], knee:[26,0,0] }),
      peak:  sym({ spine:[-2,0,0], chest:[-4,0,0], arm:[0,-86,28], elb:[0,-6,0], hip:[-4,0,0], knee:[4,0,0] })
    },
    box_jump: {
      cam: [44, 14, 3.30, 1.00], ground: false,
      start: sym({ pos:[0,-0.24,0], spine:[18,0,0], arm:[0,32,-38], elb:[0,-20,0], hip:[-68,0,0], knee:[74,0,0] }),
      peak:  sym({ pos:[0,0.34,0], spine:[4,0,0], arm:[0,-45,88], elb:[0,-18,0], hip:[-45,0,0], knee:[58,0,0] })
    },
    rotational_punch: {
      cam: [24, 12, 3.20, 1.02], ground: true,
      start: sym({ spine:[6,-26,0], chest:[4,-16,0], lArm:[0,-65,-20], lElb:[0,-104,0], rArm:[0,-42,-28], rElb:[0,-112,0], lHip:[-16,0,0], lKnee:[22,0,0], rHip:[14,0,0], rKnee:[14,0,0] }),
      peak:  sym({ spine:[8,28,0], chest:[6,20,0], lArm:[0,-40,-34], lElb:[0,-112,0], rArm:[0,-92,24], rElb:[0,-8,0], lHip:[-18,0,0], lKnee:[24,0,0], rHip:[16,0,0], rKnee:[16,0,0] })
    },
    medball_slam: {
      cam: [44, 14, 3.30, 0.98], ground: true,
      start: sym({ spine:[-6,0,0], arm:[0,-28,102], elb:[0,-16,0], hip:[-4,0,0], knee:[8,0,0] }),
      peak:  sym({ spine:[30,0,0], chest:[24,0,0], arm:[0,-64,-34], elb:[0,-14,0], hip:[-64,0,0], knee:[58,0,0] })
    },
    boxing_guard: {
      cam: [20, 10, 3.15, 1.04], ground: true,
      start: sym({ spine:[6,-14,0], lArm:[0,-66,-22], lElb:[0,-110,0], rArm:[0,-64,-24], rElb:[0,-112,0], knee:[14,0,0] }),
      peak:  sym({ spine:[8,18,0], lArm:[0,-92,22], lElb:[0,-10,0], rArm:[0,-64,-24], rElb:[0,-114,0], knee:[16,0,0] })
    },
    leg_raise: {
      cam: [44, 12, 3.40, 1.15], ground: false,
      start: sym({ pos:[0,0.02,0], arm:[0,-8,104], elb:[0,-6,0], hip:[-4,0,0], knee:[6,0,0] }),
      peak:  sym({ pos:[0,0.02,0], spine:[-14,0,0], arm:[0,-8,104], elb:[0,-6,0], hip:[-102,0,0], knee:[12,0,0] })
    },
    hollow_plank: {
      cam: [48, 16, 3.05, 0.36], ground: false,
      start: sym({ pelvis:[86,0,0], pos:[0,-0.68,0], arm:[0,-72,18], elb:[0,-90,0], hip:[2,0,0], knee:[4,0,0] }),
      peak:  sym({ pelvis:[82,0,0], pos:[0,-0.64,0], spine:[8,0,0], arm:[0,-72,18], elb:[0,-90,0], hip:[-4,0,0], knee:[4,0,0] })
    }
  };

  function applyChainIK(world, joints, bRoot, bMid, bEnd, targetPos, polePos, bindUp) {
    var rootW = [world[bRoot][12], world[bRoot][13], world[bRoot][14]];
    var bDir1 = vSub(joints[bMid], joints[bRoot]);
    var bDir2 = vSub(joints[bEnd], joints[bMid]);
    var L1 = vLen(bDir1), L2 = vLen(bDir2);
    var res = solveTwoBoneIK(rootW, targetPos, polePos, L1, L2);

    var wDir1 = vSub(res.mid, rootW);
    var wDir2 = vSub(res.end, res.mid);
    var planeNormal = vCross(wDir1, wDir2);
    var upHint = vLen(planeNormal) > 1e-4 ? vCross(planeNormal, wDir1) : [0, 0, 1];
    var upHint2 = vLen(planeNormal) > 1e-4 ? vCross(planeNormal, wDir2) : [0, 0, 1];

    world[bRoot] = m4AlignBasis(rootW, wDir1, upHint, bDir1, bindUp);
    world[bMid]  = m4AlignBasis(res.mid, wDir2, upHint2, bDir2, bindUp);
    world[bEnd]  = m4AlignBasis(res.end, wDir2, upHint2, bDir2, bindUp);
  }

  // Height and depth of a barbell resting on the upper back, following the chest bone as it leans
  function backBar(chest) {
    return [chest[13] + chest[5] * 0.14 - chest[9] * 0.09, chest[14] + chest[6] * 0.14 - chest[10] * 0.09];
  }

  function computeSkinMatrices(joints, profileName, u, isIdle) {
    var prof = isIdle ? { start: IDLE_START, peak: IDLE_PEAK, cam: [0, 2, 3.72, 0.90], ground: true } : (PROFILES[profileName] || PROFILES.squat);
    var wave = cycleWave(u % 1);
    var p = wave.p;

    var world = new Array(17);
    var local = new Float32Array(16);
    var posX = lerp(prof.start.pos[0], prof.peak.pos[0], p);
    var posY = lerp(prof.start.pos[1], prof.peak.pos[1], p);
    var posZ = lerp(prof.start.pos[2], prof.peak.pos[2], p);

    for (var i = 0; i < 17; i++) {
      var ra = prof.start.rots[i] || [0,0,0];
      var rb = prof.peak.rots[i]  || [0,0,0];
      var rx = lerp(ra[0], rb[0], p);
      var ry = lerp(ra[1], rb[1], p);
      var rz = lerp(ra[2], rb[2], p);

      world[i] = new Float32Array(16);
      var par = PARENTS[i];
      if (par === -1) {
        m4FromTRS(world[i], joints[0][0] + posX, joints[0][1] + posY, joints[0][2] + posZ, rx, ry, rz);
      } else {
        var ox = joints[i][0] - joints[par][0];
        var oy = joints[i][1] - joints[par][1];
        var oz = joints[i][2] - joints[par][2];
        m4FromTRS(local, ox, oy, oz, rx, ry, rz);
        m4Mul(world[i], world[par], local);
      }
    }

    if (prof.ground) {
      var minFootY = Math.min(world[13][13], world[16][13]) - 0.078;
      for (var k = 0; k < 17; k++) {
        world[k][13] -= minFootY;
      }
    }

    if (!isIdle && prof.barOnBack) {
      var bar = backBar(world[2]);
      applyChainIK(world, joints, 5, 6, 7, [-0.40, bar[0], bar[1] + 0.02], [-0.52, bar[0] - 0.50, bar[1] - 0.12], [0, 0, 1]);
      applyChainIK(world, joints, 8, 9, 10, [0.40, bar[0], bar[1] + 0.02], [0.52, bar[0] - 0.50, bar[1] - 0.12], [0, 0, 1]);
    }

    if (!isIdle && prof.start.ikHands && prof.peak.ikHands) {
      var tL = lerp3(prof.start.ikHands.l, prof.peak.ikHands.l, p);
      var tR = lerp3(prof.start.ikHands.r, prof.peak.ikHands.r, p);
      var pL = lerp3(prof.start.ikHands.poleL, prof.peak.ikHands.poleL, p);
      var pR = lerp3(prof.start.ikHands.poleR, prof.peak.ikHands.poleR, p);
      applyChainIK(world, joints, 5, 6, 7, tL, pL, [0, 0, 1]);
      applyChainIK(world, joints, 8, 9, 10, tR, pR, [0, 0, 1]);
    }

    if (!isIdle && prof.start.ikFeet && prof.peak.ikFeet) {
      var fL = lerp3(prof.start.ikFeet.l, prof.peak.ikFeet.l, p);
      var fR = lerp3(prof.start.ikFeet.r, prof.peak.ikFeet.r, p);
      var fpL = lerp3(prof.start.ikFeet.poleL, prof.peak.ikFeet.poleL, p);
      var fpR = lerp3(prof.start.ikFeet.poleR, prof.peak.ikFeet.poleR, p);
      applyChainIK(world, joints, 11, 12, 13, fL, fpL, [0, 0, 1]);
      applyChainIK(world, joints, 14, 15, 16, fR, fpR, [0, 0, 1]);
    }

    var flat = new Float32Array(17 * 16);
    var invBind = new Float32Array(16);
    var skin = new Float32Array(16);
    for (var b = 0; b < 17; b++) {
      m4Id(invBind);
      invBind[12] = -joints[b][0];
      invBind[13] = -joints[b][1];
      invBind[14] = -joints[b][2];
      m4Mul(skin, world[b], invBind);
      flat.set(skin, b * 16);
    }

    return { bones: flat, worldJoints: world, p: p, phase: wave.phase, profile: prof };
  }

  var exported = { PROFILES: PROFILES, computeSkinMatrices: computeSkinMatrices, cycleWave: cycleWave, backBar: backBar, solveTwoBoneIK: solveTwoBoneIK };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronPulseKinematics3D = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
