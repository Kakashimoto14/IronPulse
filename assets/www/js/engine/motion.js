(function (root) {
  'use strict';

  /*
   * Movement library and body solver.
   *
   * Each movement is a function of p (0 = start, 1 = end of the working half) that places the pelvis,
   * bends the spine, and says where the hands and feet are. The solver turns that into a full skeleton,
   * so hands stay on the bar and feet stay on the floor for the whole rep.
   *
   * Units are metres on the male figure, floor at y = 0, facing +z, the figure's left is +x.
   */

  var DEG = Math.PI / 180;
  var BONES = ['pelvis', 'spine1', 'spine2', 'chest', 'neck', 'head'];
  ['L', 'R'].forEach(function (s) {
    ['clav', 'delt', 'uarm1', 'uarm2', 'farm1', 'farm2', 'hand', 'thigh', 'shin', 'foot', 'toe'].forEach(function (b) { BONES.push(b + s); });
  });
  var BONE_INDEX = {};
  BONES.forEach(function (b, i) { BONE_INDEX[b] = i; });

  /* ---------- vectors and quaternions ---------- */
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 0, 0]; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function mix3(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function mirror(v) { return [-v[0], v[1], v[2]]; }
  // Part of v that is perpendicular to unit axis u
  function reject(v, u) { return sub(v, mul(u, dot(v, u))); }

  function qMul(a, b) {
    return [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
    ];
  }
  function qInv(q) { return [-q[0], -q[1], -q[2], q[3]]; }
  function qAxis(axis, deg) { var h = deg * DEG / 2, s = Math.sin(h); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(h)]; }
  function qEuler(e) { return qMul(qMul(qAxis([0, 1, 0], e[1]), qAxis([1, 0, 0], e[0])), qAxis([0, 0, 1], e[2])); }
  function qRot(q, v) {
    var t = mul(cross(q, v), 2);
    return add(add(v, mul(t, q[3])), cross(q, t));
  }
  function qNorm(q) { var l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
  function qPart(q, t) { // rotation q scaled by t
    if (q[3] < 0) q = [-q[0], -q[1], -q[2], -q[3]];
    var w = clamp(q[3], -1, 1), h = Math.acos(w), s = Math.sin(h);
    if (s < 1e-5) return [0, 0, 0, 1];
    var k = Math.sin(h * t) / s;
    return [q[0] * k, q[1] * k, q[2] * k, Math.cos(h * t)];
  }
  function qSlerp(a, b, t) {
    var d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { d = -d; b = [-b[0], -b[1], -b[2], -b[3]]; }
    if (d > 0.9995) return qNorm([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)]);
    var th = Math.acos(clamp(d, -1, 1)), s = Math.sin(th);
    var wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb, a[3] * wa + b[3] * wb];
  }
  function qTwist(q, axis) { // the part of q that spins around axis
    var d = q[0] * axis[0] + q[1] * axis[1] + q[2] * axis[2];
    if (Math.abs(d) < 1e-9 && Math.abs(q[3]) < 1e-9) return [0, 0, 0, 1];
    return qNorm([axis[0] * d, axis[1] * d, axis[2] * d, q[3]]);
  }
  // Rotation that carries the frame (x0, y0) onto the frame (x1, y1); y is made perpendicular to x
  function qFrames(x0, y0, x1, y1) {
    var a = frame(x0, y0), b = frame(x1, y1), m = [];
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) m.push(b[0][r] * a[0][c] + b[1][r] * a[1][c] + b[2][r] * a[2][c]);
    var t = m[0] + m[4] + m[8], s;
    if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; }
    if (m[0] > m[4] && m[0] > m[8]) { s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; return [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
    if (m[4] > m[8]) { s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; return [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
    s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; return [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s];
  }
  function frame(x, y) {
    x = norm(x);
    var yy = reject(y, x);
    if (len(yy) < 1e-5) yy = reject(Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], x);
    yy = norm(yy);
    return [x, yy, cross(x, yy)];
  }

  /* ---------- limb solving ---------- */
  function twoBone(from, to, pole, l1, l2) {
    var d = sub(to, from), dist = clamp(len(d), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9985);
    var dir = norm(d), side = reject(pole, dir);
    if (len(side) < 1e-4) side = reject([0, 0, 1], dir);
    side = norm(side);
    var c = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1), s = Math.sqrt(1 - c * c);
    var mid = add(from, add(mul(dir, l1 * c), mul(side, l1 * s)));
    return { mid: mid, end: add(from, mul(dir, dist)), hinge: norm(cross(side, dir)) };
  }

  function solve(J, pose, scale, meta) {
    var W = {}; // bone -> { q, p }
    function at(parent, name) { return add(W[parent].p, qRot(W[parent].q, sub(J[name], J[parent]))); }
    function pt(v) { return mul(v, scale); }

    // Organic secondary motion: subtle breathing, ribcage expansion, and standing weight settle
    var live = meta && !meta.still;
    var br = live ? Math.sin((meta.time || 0) * 1.75) : 0;
    var idleSway = live && meta.idle ? Math.sin((meta.time || 0) * 0.85) : 0;
    var effort = live ? (meta.effort || 0) : 0;
    var baseP = pose.P;
    if (idleSway) baseP = [baseP[0] + idleSway * 0.0045, baseP[1] + Math.abs(idleSway) * 0.0012, baseP[2]];
    var baseR = pose.R || [0, 0, 0];
    if (idleSway) baseR = [baseR[0], baseR[1] + idleSway * 0.9, baseR[2] - idleSway * 0.75];

    W.pelvis = { q: qEuler(baseR), p: pt(baseP) };
    var S = pose.S || [0, 0, 0];
    // Subtle thoracic breathing expansion (chest lifts slightly on inhale, braces on effort)
    var breathPitch = live ? (-1.15 * br * (1 - effort * 0.5)) : 0;
    var parts = [['spine1', 'pelvis', 0.26, 0.15], ['spine2', 'spine1', 0.32, 0.35], ['chest', 'spine2', 0.42, 0.5]];
    parts.forEach(function (it) {
      var sp = [S[0] * it[2] + breathPitch * it[3], S[1] * it[2], S[2] * it[2]];
      W[it[0]] = { p: at(it[1], it[0]), q: qMul(W[it[1]].q, qEuler(sp)) };
    });
    // Natural head/neck horizon stabilization + subtle breath nod
    var N = (pose.N || 0) + (live ? (-breathPitch * 0.45 - S[0] * 0.06) : 0), NY = (pose.NY || 0) + (idleSway ? -idleSway * 1.2 : 0);
    W.neck = { p: at('chest', 'neck'), q: qMul(W.chest.q, qEuler([N * 0.46, NY * 0.45, 0])) };
    W.head = { p: at('neck', 'head'), q: qMul(W.neck.q, qEuler([N * 0.54, NY * 0.55, 0])) };

    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1, A = pose.arms[s], G = pose.legs[s];
      /* arm */
      var j = function (b) { return J[b + s]; };
      var u0 = sub(j('farm1'), j('uarm1')), f0 = sub(j('hand'), j('farm1')), l1 = len(u0), l2 = len(f0);
      var h0 = norm(cross(u0, f0));
      var target = A.g ? pt(A.g) : (A.w ? pt(A.w) : null);
      var rest = at('chest', 'uarm1' + s);
      var aim = target ? norm(sub(target, rest)) : norm(A.u);
      var local = qRot(qInv(W.chest.q), aim);
      var raise = 30 * smooth((local[1] + 0.35) / 1.35) + (A.shrug || 0) + (live ? 1.1 * br : 0);
      var reach = 16 * clamp(local[2], -1, 1) + (A.reach || 0) - (live ? effort * 2.2 * clamp(-local[2], 0, 1) : 0);
      W['clav' + s] = { p: at('chest', 'clav' + s), q: qMul(W.chest.q, qEuler([0, -sg * reach, sg * raise])) };
      var qc = W['clav' + s].q, sh = at('clav' + s, 'uarm1' + s);

      var p0 = J['point' + s], a0 = J['across' + s], n0 = J['palm' + s];
      a0 = norm(reject(a0, p0));
      var hand = 1; // palm normal = hand * cross(a, p)
      if (dot(cross(a0, p0), n0) < 0) hand = -1;
      var off = sub(J['grip' + s], J['hand' + s]);
      var ik, qh, f, mid, end, hinge;
      if (A.u) {
        // Upper arm direction plus elbow angle
        var u = norm(A.u);
        hinge = norm(reject(A.h || [-1, 0, 0], u));
        mid = add(sh, mul(u, l1));
        f = qRot(qAxis(hinge, A.flex || 0), u);
        end = add(mid, mul(f, l2));
      } else {
        var wrist = target;
        for (var i = 0; i < 6; i++) {
          ik = twoBone(sh, wrist, A.e || [0, 0, -1], l1, l2);
          f = norm(sub(ik.end, ik.mid));
          if (A.g) { qh = handTurn(A, f); wrist = sub(target, qRot(qh, off)); }
        }
        mid = ik.mid; end = ik.end; hinge = ik.hinge; f = norm(sub(end, mid));
      }
      function handTurn(arm, fd) {
        if (arm.pt) return qFrames(p0, a0, arm.pt, mul(cross(arm.pt, arm.pn), hand));
        if (!arm.a) return null;
        var p = norm(reject(fd, arm.a));
        return qFrames(a0, p0, arm.a, p);
      }
      qh = handTurn(A, f);
      var qu = qFrames(u0, h0, sub(mid, sh), hinge), qf = qFrames(f0, h0, f, hinge);
      if (!qh) qh = qf;
      if (A.bend) qh = qMul(qAxis(norm(qRot(qh, a0)), A.bend), qh);
      if (A.g && !A.u) { end = sub(target, qRot(qh, off)); }

      var tw = qTwist(qMul(qInv(qf), qh), norm(f0));
      var ua = norm(u0), rel = qMul(qInv(qc), qu), ut = qTwist(rel, ua), sw = qMul(rel, qInv(ut));
      W['uarm1' + s] = { p: sh, q: qMul(qc, qMul(sw, qPart(ut, 0.45))) };
      W['delt' + s] = { p: sh, q: qMul(qc, qPart(qMul(sw, qPart(ut, 0.2)), 0.55)) };
      W['uarm2' + s] = { p: sh, q: qu };
      W['farm1' + s] = { p: mid, q: qMul(qf, qPart(tw, 0.25)) };
      W['farm2' + s] = { p: mid, q: qMul(qf, qPart(tw, 0.7)) };
      W['hand' + s] = { p: end, q: qh };

      /* leg */
      var t0 = sub(j('shin'), j('thigh')), s0 = sub(j('foot'), j('shin')), m1 = len(t0), m2 = len(s0);
      var hip = at('pelvis', 'thigh' + s), knee, ank, hn, qfoot = null, qtoe = null;
      if (G.hip != null) {
        var pq = W.pelvis.q, out = (G.out || 0) * sg;
        // hip flexion swings the thigh forward, out opens it to the side
        var tq = qMul(pq, qMul(qAxis([0, 0, 1], out), qMul(qAxis([1, 0, 0], -G.hip), qAxis([0, 1, 0], (G.turn || 0) * sg))));
        hn = qRot(tq, [1, 0, 0]);
        var td = qRot(tq, [0, -1, 0]);
        knee = add(hip, mul(td, m1));
        ank = add(knee, mul(qRot(qAxis(hn, G.knee || 0), td), m2));
      } else {
        var yaw = (G.yaw == null ? 8 : G.yaw) * sg, lift = G.lift || 0;
        var qy = qAxis([0, 1, 0], yaw), a1;
        if (G.f) {
          var foot0 = J['foot' + s], ball0 = J['toe' + s];
          qfoot = qMul(qMul(qy, qAxis([1, 0, 0], lift)), [0, 0, 0, 1]);
          qtoe = lift > 0 ? qy : qfoot;
          var base = [G.f[0] * scale, foot0[1] + (G.h || 0) * scale, G.f[1] * scale];
          var ball = add(base, qRot(qy, sub(ball0, foot0)));
          a1 = lift > 0 ? add(ball, qRot(qfoot, sub(foot0, ball0))) : base;
        } else {
          a1 = pt(G.ank);
          if (G.foot) { qfoot = qMul(qy, qEuler(G.foot)); qtoe = G.flatToe && G.foot[0] > 0 ? qy : qfoot; }
        }
        var lk = twoBone(hip, a1, G.k || [0.18 * sg, 0, 1], m1, m2);
        knee = lk.mid; ank = lk.end; hn = lk.hinge;
      }
      var x0 = [1, 0, 0];
      W['thigh' + s] = { p: hip, q: qFrames(t0, x0, sub(knee, hip), hn) };
      W['shin' + s] = { p: knee, q: qFrames(s0, x0, sub(ank, knee), hn) };
      if (!qfoot) { qfoot = qMul(W['shin' + s].q, qAxis([1, 0, 0], G.point == null ? 25 : G.point)); qtoe = qMul(qfoot, qAxis([1, 0, 0], G.curl || 0)); }
      W['foot' + s] = { p: ank, q: qfoot };
      W['toe' + s] = { p: at('foot' + s, 'toe' + s), q: qtoe };
      W['grip' + s] = add(end, qRot(qh, off));
      W['axis' + s] = qRot(qh, a0);
      W['palm' + s] = qRot(qh, n0);
    });
    return W;
  }

  // Dual quaternions: 2 vec4 per bone, ready for the vertex shader
  function toDualQuats(W, J, out) {
    out = out || new Float32Array(BONES.length * 8);
    for (var i = 0; i < BONES.length; i++) {
      var b = BONES[i], q = qNorm(W[b].q), t = sub(W[b].p, qRot(q, J[b]));
      var d = qMul([t[0], t[1], t[2], 0], q), o = i * 8;
      out[o] = q[0]; out[o + 1] = q[1]; out[o + 2] = q[2]; out[o + 3] = q[3];
      out[o + 4] = d[0] / 2; out[o + 5] = d[1] / 2; out[o + 6] = d[2] / 2; out[o + 7] = d[3] / 2;
    }
    return out;
  }

  /* ---------- authoring helpers ---------- */
  function both(arm) { // describe the left side, get both
    var r = {};
    Object.keys(arm).forEach(function (k) {
      r[k] = Array.isArray(arm[k]) && arm[k].length === 3 ? mirror(arm[k]) : (k === 'f' ? [-arm[k][0], arm[k][1]] : arm[k]);
    });
    // a rotation axis mirrors with the opposite sign on y and z
    if (Array.isArray(arm.h)) r.h = [arm.h[0], -arm.h[1], -arm.h[2]];
    if (arm.foot) r.foot = arm.foot;
    return { L: arm, R: r };
  }
  function right(arm) { return both(arm).R; }
  var STAND = both({ f: [0.14, 0] });
  var OVER = [-1, 0, 0], UNDER = [1, 0, 0], NEUTRAL = [0, 0, 1];
  function stand(w, z) { return both({ f: [w, z || 0], yaw: 10 }); }
  var SIDE = { u: [0.16, -1, 0.02], flex: 14, a: NEUTRAL };

  /* ---------- gear shared by several movements ---------- */
  var B = 0.44; // bench height
  function flatBench(g, z0, z1) {
    g.pad(0, B - 0.04, (z0 + z1) / 2, 0.29, 0.08, z1 - z0);
    [z0 + 0.16, z1 - 0.16].forEach(function (z) {
      g.box(0, (B - 0.08) / 2, z, 0.06, B - 0.08, 0.06, 'frame');
      g.box(0, 0.025, z, 0.46, 0.05, 0.06, 'frame');
    });
    g.box(0, B - 0.1, (z0 + z1) / 2, 0.06, 0.05, z1 - z0 - 0.3, 'frame');
  }
  function angledBench(g, seatZ, deg, lenBack) {
    var a = deg * DEG, y = B - 0.04, l = lenBack || 0.82;
    g.pad(0, y, seatZ + 0.17, 0.3, 0.08, 0.34);
    g.slab([0, y + 0.02, seatZ - 0.03], [0, y + 0.02 + Math.sin(a) * l, seatZ - 0.03 - Math.cos(a) * l], 0.29, 0.08, 'pad');
    var bz = seatZ - 0.03 - Math.cos(a) * l * 0.62, by = y + Math.sin(a) * l * 0.62;
    g.rod([0, 0.05, bz], [0, by - 0.05, bz], 0.03, 'frame');
    g.rod([0, 0.05, seatZ + 0.18], [0, y - 0.04, seatZ + 0.18], 0.03, 'frame');
    g.box(0, 0.025, (bz + seatZ + 0.18) / 2, 0.06, 0.05, Math.abs(seatZ + 0.18 - bz) + 0.1, 'frame');
    g.box(0, 0.025, bz, 0.5, 0.05, 0.06, 'frame'); g.box(0, 0.025, seatZ + 0.18, 0.42, 0.05, 0.06, 'frame');
  }
  function tower(g, x, z, pulleyY) {
    g.box(x, 1.08, z, 0.09, 2.16, 0.09, 'frame'); g.box(x, 0.03, z, 0.5, 0.06, 0.5, 'frame');
    g.box(x, 0.42, z, 0.26, 0.5, 0.13, 'rubber');
    for (var i = 0; i < 6; i++) g.box(x, 0.2 + i * 0.085, z, 0.275, 0.006, 0.145, 'steel');
    g.box(x, pulleyY, z, 0.12, 0.1, 0.14, 'frame');
  }
  function pullBar(g, y, w) {
    g.rod([-w, y, 0], [w, y, 0], 0.016, 'steel');
    [-w, w].forEach(function (x) { g.rod([x, 0, 0], [x, y + 0.02, 0], 0.032, 'frame'); g.box(x, 0.02, 0, 0.08, 0.04, 0.7, 'frame'); });
  }
  function twoDumbbells(g) { g.dumbbell('L'); g.dumbbell('R'); }

  /* ---------- movements ---------- */
  // cam: [yaw, pitch, distance, look-at height, look-at depth]. lift: true when the first half is the hard half.
  var M = {};
  function def(id, spec) { M[id] = spec; }

  // Pressing on a flat bench. Head towards -z.
  function lying(p, o) {
    return { P: [0, B + 0.092, 0.06], R: [-90, 0, 0], S: [-9, 0, 0], N: 10, legs: both({ f: [0.27, 0.36], yaw: 14, k: [0.35, 0.6, 1] }), arms: both(o(p)) };
  }
  def('bench_press', { cam: [58, 16, 2.9, 0.66, -0.12], gear: function (g) { flatBench(g, -0.82, 0.3); g.barbell(); },
    pose: function (p) { return lying(p, function (t) { return { g: [0.36, mix(1.235, 0.79, t), mix(-0.37, -0.27, t)], a: OVER, e: [1, -0.55, 0.5], reach: -6 }; }); } });
  def('db_bench', { cam: [58, 16, 2.9, 0.66, -0.12], gear: function (g) { flatBench(g, -0.82, 0.3); twoDumbbells(g); },
    pose: function (p) { return lying(p, function (t) { return { g: [mix(0.2, 0.42, t), mix(1.22, 0.8, t), mix(-0.36, -0.29, t)], a: [-1, 0, 0.35], e: [1, -0.6, 0.45], reach: -6 }; }); } });
  def('db_fly', { cam: [30, 28, 2.9, 0.66, -0.12], gear: function (g) { flatBench(g, -0.82, 0.3); twoDumbbells(g); },
    pose: function (p) { return lying(p, function (t) { var a = mix(8, 84, t) * DEG; return { g: [0.19 + Math.sin(a) * 0.5, 0.64 + Math.cos(a) * 0.56, -0.36], a: [0, 0, 1], e: [0.7, -1, 0.3], reach: -4 }; }); } });
  def('skullcrusher', { cam: [66, 14, 2.9, 0.68, -0.15], gear: function (g) { flatBench(g, -0.82, 0.3); g.barbell(0.62, 1); },
    pose: function (p) { return lying(p, function (t) { return { u: [0.02, 1, -0.22], flex: mix(6, 108, t), h: [-1, 0, 0], a: OVER }; }); } });

  function inclined(deg, o) {
    var a = deg * DEG;
    return { P: [0, B + 0.1, 0.1], R: [-(90 - deg), 0, 0], S: [-5, 0, 0], N: 8, legs: both({ f: [0.26, 0.55], yaw: 14, k: [0.3, 0.8, 1] }), arms: both(o(a)) };
  }
  def('incline_press', { cam: [52, 12, 3.0, 0.82, 0.05], gear: function (g) { angledBench(g, 0.02, 38); twoDumbbells(g); },
    pose: function (p) { return inclined(38, function () { return { g: [mix(0.18, 0.34, p), mix(1.42, 1.04, p), mix(0.06, 0.14, p)], a: norm([-0.92, 0, 0.38]), e: [0.85, -0.75, 0.25], reach: -4 }; }); } });
  def('incline_barbell', { cam: [52, 12, 3.0, 0.84, 0.05], gear: function (g) { angledBench(g, 0.02, 34); g.barbell(); },
    pose: function (p) { return inclined(34, function () { return { g: [0.36, mix(1.4, 0.94, p), mix(-0.03, 0.03, p)], a: OVER, e: [1, -0.6, 0.2], reach: -5 }; }); } });
  def('incline_curl', { lift: true, cam: [54, 10, 2.9, 0.8, 0.1], gear: function (g) { angledBench(g, 0.02, 58); twoDumbbells(g); },
    pose: function (p) { return inclined(58, function () { return { u: [0.12, -1, mix(-0.08, 0.02, p)], flex: mix(10, 128, p), h: [-1, 0, 0], a: [1, 0, 0.12] }; }); } });
  def('seated_press', { lift: true, cam: [32, 8, 3.05, 1.0, 0.05], gear: function (g) { angledBench(g, 0.02, 80, 0.72); twoDumbbells(g); },
    pose: function (p) { return { P: [0, B + 0.1, 0.13], R: [-8, 0, 0], S: [-2, 0, 0], legs: both({ f: [0.27, 0.5], yaw: 14 }), arms: both({ g: [mix(0.36, 0.2, p), mix(1.07, 1.62, p), mix(0.13, 0.08, p)], a: OVER, e: [1, -1, 0.15] }) }; } });
  def('chest_press', { lift: true, cam: [58, 10, 2.9, 0.86, 0.15], gear: function (g, W) { angledBench(g, 0.02, 80, 0.72);
      ['L', 'R'].forEach(function (s) { var h = W['grip' + s], x = s === 'L' ? 1 : -1; g.hold(s, 0.09, 0.016, 'rubber'); g.rod([h[0] + x * 0.09, h[1], h[2]], [x * 0.5, 1.5, -0.1], 0.02, 'frame'); g.rod([x * 0.5, 1.5, -0.1], [x * 0.5, 0, -0.42], 0.03, 'frame'); });
      g.rod([-0.5, 1.5, -0.1], [0.5, 1.5, -0.1], 0.03, 'frame'); },
    pose: function (p) { return { P: [0, B + 0.1, 0.13], R: [-8, 0, 0], S: [-3, 0, 0], legs: both({ f: [0.27, 0.5], yaw: 14 }), arms: both({ g: [mix(0.34, 0.27, p), 0.9, mix(0.26, 0.66, p)], a: OVER, e: [1, -0.35, -0.6] }) }; } });

  // Push-ups: one rigid line from heels to head that pivots on the toes.
  function plank(deg, footY, toeZ, handArm, o) {
    o = o || {};
    var a = deg * DEG, d = 0.925; // toes to pelvis along the body
    var P = [0, 0.055 + footY + Math.sin(a) * d + 0.02, toeZ + Math.cos(a) * d];
    return { P: P, R: [90 - deg + (o.pike || 0), 0, 0], S: [o.spine || 0, 0, 0], N: o.neck == null ? -14 : o.neck, arms: handArm,
      legs: both({ f: [0.09, toeZ - 0.13], h: footY, lift: 62, yaw: 0, k: [0, -1, 0.2] }) };
  }
  function floorHands(x, z, e, y, turn) { return both({ w: [x, 0.055 + (y || 0), z - 0.03], pt: norm([turn || 0, -0.02, 1]), pn: [0, -1, 0], e: e, flat: true }); }
  def('pushup', { cam: [62, 14, 2.9, 0.36, 0.05], hands: 'flat', pose: function (p) { return plank(mix(21, 7.5, p), 0, -0.93, floorHands(0.27, mix(0.44, 0.44, p), [0.7, 0.35, -1])); } });
  def('pushup_diamond', { cam: [42, 18, 2.9, 0.36, 0.05], hands: 'flat', pose: function (p) { return plank(mix(21, 8, p), 0, -0.93, floorHands(0.075, 0.42, [0.55, 0.3, -1], 0, -0.55)); } });
  def('pushup_decline', { cam: [62, 14, 3.0, 0.42, 0.05], hands: 'flat', gear: function (g) { g.box(0, 0.19, -1.02, 0.6, 0.38, 0.44, 'box'); },
    pose: function (p) { return plank(mix(6, -5, p), 0.38, -0.94, floorHands(0.26, 0.42, [0.65, 0.3, -1])); } });
  def('pushup_incline', { cam: [62, 12, 3.0, 0.5, 0.05], hands: 'flat', gear: function (g) { g.box(0, 0.2, 0.42, 0.9, 0.4, 0.36, 'box'); },
    pose: function (p) { return plank(mix(38, 25, p), 0, -0.86, floorHands(0.27, 0.38, [0.7, 0.35, -1], 0.4)); } });
  def('pike_pushup', { cam: [66, 10, 2.9, 0.46, 0], hands: 'flat', pose: function (p) {
    return { P: [0, mix(0.86, 0.8, p), mix(-0.12, -0.06, p)], R: [mix(128, 134, p), 0, 0], S: [mix(8, 14, p), 0, 0], N: mix(4, -8, p), arms: floorHands(0.27, mix(0.5, 0.5, p), [1, 0.2, -0.5]),
      legs: both({ f: [0.1, -0.68], lift: 48, yaw: 0, k: [0, 0, 1] }) }; } });
  def('dip', { cam: [40, 10, 3.05, 1.12, 0], gear: function (g) {
      [-0.3, 0.3].forEach(function (x) { g.rod([x, 1.06, -0.36], [x, 1.06, 0.36], 0.018, 'steel'); [-0.32, 0.32].forEach(function (z) { g.rod([x * 1.1, 0, z], [x, 1.06, z], 0.026, 'frame'); }); g.box(x * 1.1, 0.02, 0, 0.07, 0.04, 0.9, 'frame'); }); },
    pose: function (p) { return { P: [0, mix(1.2, 0.95, p), mix(-0.03, -0.1, p)], R: [mix(8, 24, p), 0, 0], S: [mix(2, 8, p), 0, 0], N: -8, arms: both({ g: [0.3, 1.06, 0.02], a: NEUTRAL, e: [0.5, 0.2, -1] }), legs: both({ hip: mix(12, 24, p), knee: mix(70, 82, p), out: 2 }) }; } });
  def('cable_fly', { lift: true, cam: [16, 8, 3.2, 1.02, 0], gear: function (g, W) { tower(g, 0.98, -0.12, 1.5); tower(g, -0.98, -0.12, 1.5); g.cable([0.92, 1.5, -0.12], W.gripL); g.cable([-0.92, 1.5, -0.12], W.gripR); g.hold('L', 0.06); g.hold('R', 0.06); },
    pose: function (p) { var a = mix(-6, 84, smooth(p)) * DEG; return { P: [0, 0.885, 0.05], R: [8, 0, 0], S: [mix(2, 8, p), 0, 0], N: -4, arms: both({ g: [0.2 * (1 - p) + 0.045 * p + Math.cos(a) * 0.5 * (1 - p * 0.6), mix(1.3, 1.12, p), 0.12 + Math.sin(a) * 0.5], a: [0, 1, 0], e: [1, 0.1, -0.8] }),
      legs: { L: { f: [0.12, 0.28], yaw: 6 }, R: { f: [-0.12, -0.26], yaw: 14, lift: 24 } } }; } });

  // Overhead and shoulder work
  def('ohp', { lift: true, cam: [30, 6, 3.35, 1.12, 0], gear: function (g) { g.barbell(); },
    pose: function (p) { return { P: [0, 0.922, 0], R: [-1, 0, 0], S: [mix(-7, -2, p), 0, 0], N: mix(-8, 2, p), arms: both({ g: [0.3, mix(1.42, 2.0, p), mix(0.17, 0.02, p)], a: OVER, e: [0.6, -1, mix(0.7, 0.2, p)] }), legs: stand(0.17) }; } });
  def('lateral_raise', { lift: true, cam: [24, 26, 3.0, 1.0, 0], gear: twoDumbbells,
    pose: function (p) { var a = mix(8, 86, p) * DEG; return { P: [0, 0.918, 0], R: [5, 0, 0], S: [2, 0, 0], arms: both({ u: [Math.sin(a), -Math.cos(a), 0.22], flex: 16, h: [-1, 0, 0], a: [0, 0.12, 1], shrug: -6 * p }), legs: stand(0.13) }; } });
  def('rear_fly', { lift: true, cam: [36, 32, 3.0, 0.86, 0.15], gear: twoDumbbells,
    pose: function (p) { var a = mix(6, 84, p) * DEG; return { P: [0, 0.87, -0.14], R: [58, 0, 0], S: [12, 0, 0], N: -26, arms: both({ u: [Math.sin(a), -Math.cos(a), 0.05], flex: 16, h: [-1, 0, 0], a: [-0.3, 0, 1], reach: -8 * p }), legs: stand(0.14, 0.02) }; } });
  def('shrug', { lift: true, cam: [152, 12, 3.0, 1.0, 0], gear: twoDumbbells,
    pose: function (p) { return { P: [0, 0.925, 0], R: [2, 0, 0], arms: both({ u: [0.14, -1, 0.02], flex: 6, h: [-1, 0, 0], a: NEUTRAL, shrug: 26 * p }), legs: stand(0.13) }; } });
  def('face_pull', { lift: true, cam: [56, 8, 3.1, 1.08, 0.3], gear: function (g, W) { tower(g, 0, 1.12, 1.62); var m = mul(add(W.gripL, W.gripR), 0.5), k = [m[0], m[1] + 0.01, m[2] + 0.16]; g.cable([0, 1.62, 1.06], k); g.rod(k, W.gripL, 0.013, 'rubber'); g.rod(k, W.gripR, 0.013, 'rubber'); g.hold('L', 0.05, 0.015, 'rubber'); g.hold('R', 0.05, 0.015, 'rubber'); },
    pose: function (p) { return { P: [0, 0.9, -0.06], R: [-4, 0, 0], S: [-2, 0, 0], arms: both({ g: [mix(0.08, 0.3, p), mix(1.46, 1.62, p), mix(0.6, 0.14, p)], a: [-0.25, mix(0.6, 1, p), 0], e: [1, 0.25, -0.5], reach: -10 * p }), legs: { L: { f: [0.13, 0.14] }, R: { f: [-0.13, -0.16] } } }; } });

  // Vertical and horizontal pulls
  function hang(p, w, a, e) {
    return { P: [0, mix(1.05, 1.44, p), mix(-0.02, -0.12, p)], R: [mix(2, -14, p), 0, 0], S: [mix(-2, -12, p), 0, 0], N: mix(-4, -6, p), arms: both({ g: [w, 2.12, 0], a: a, e: e }), legs: both({ hip: mix(4, 6, p), knee: mix(18, 42, p), out: 1 }) };
  }
  def('pullup', { lift: true, cam: [150, 4, 3.6, 1.36, 0], gear: function (g) { pullBar(g, 2.12, 0.72); }, pose: function (p) { return hang(p, 0.35, OVER, [1, -0.6, 0.15]); } });
  def('chinup', { lift: true, cam: [30, 4, 3.6, 1.36, 0], gear: function (g) { pullBar(g, 2.12, 0.72); }, pose: function (p) { return hang(p, 0.21, UNDER, [0.25, -0.7, 0.8]); } });
  def('towel_hang', { lift: true, cam: [30, 4, 3.6, 1.36, 0], gear: function (g, W) { pullBar(g, 2.3, 0.72); ['L', 'R'].forEach(function (s) { var h = W['grip' + s]; g.rod([h[0], 2.3, 0], [h[0], h[1] - 0.16, h[2]], 0.022, 'towel'); }); },
    pose: function (p) { var o = hang(0.12 + 0.12 * p, 0.2, OVER, [0.4, -0.7, 0.6]); o.arms = both({ g: [0.19, 2.12, 0.02], a: [0, 1, 0], e: [0.6, -0.6, 0.5] }); return o; } });
  function seatFrame(g) { g.pad(0, 0.44, 0.02, 0.36, 0.08, 0.34); g.box(0, 0.2, 0.02, 0.08, 0.4, 0.08, 'frame'); g.box(0, 0.025, 0.3, 0.1, 0.05, 1.1, 'frame'); }
  def('pulldown', { lift: true, cam: [148, 6, 3.4, 1.1, 0.1], gear: function (g, W) { seatFrame(g); tower(g, 0, 0.82, 2.1); g.box(0, 2.12, 0.46, 0.07, 0.06, 0.8, 'frame'); g.rod([-0.3, 0.64, 0.24], [0.3, 0.64, 0.24], 0.05, 'pad'); g.straightBar(0.62, 0.015); g.cable([0, 2.1, 0.16], mul(add(W.gripL, W.gripR), 0.5)); },
    pose: function (p) { return { P: [0, 0.58, 0], R: [mix(0, -12, p), 0, 0], S: [mix(-2, -9, p), 0, 0], N: mix(-6, 0, p), arms: both({ g: [0.38, mix(1.7, 1.13, p), mix(0.13, 0.13, p)], a: [-1, 0, 0], e: [1, -0.8, -0.1] }), legs: both({ f: [0.17, 0.36], yaw: 10 }) }; } });
  def('straight_arm_pulldown', { lift: true, cam: [64, 6, 3.2, 1.05, 0.25], gear: function (g, W) { tower(g, 0, 0.98, 2.05); g.straightBar(0.4, 0.014); g.cable([0, 2.05, 0.9], mul(add(W.gripL, W.gripR), 0.5)); },
    pose: function (p) { var a = mix(-22, 72, p) * DEG; return { P: [0, 0.9, -0.12], R: [mix(24, 12, p), 0, 0], S: [mix(4, 2, p), 0, 0], N: -10, arms: both({ g: [0.2, 1.3 - Math.sin(a) * 0.56, 0.02 + Math.cos(a) * 0.56], a: OVER, e: [1, 0, -0.4] }), legs: stand(0.13, -0.02) }; } });
  function hinged(o) { return function (p) { var a = o.arm(p); return { P: [0, o.y(p), o.z(p)], R: [o.r(p), 0, 0], S: [o.s ? o.s(p) : 0, 0, 0], N: o.n ? o.n(p) : -18, arms: both(a), legs: both({ f: [o.w || 0.15, 0], yaw: o.yaw == null ? 10 : o.yaw }) }; }; }
  def('row', { lift: true, cam: [58, 24, 3.1, 0.82, 0.12], gear: function (g) { g.barbell(); },
    pose: hinged({ y: function () { return 0.84; }, z: function () { return -0.2; }, r: function () { return 52; }, s: function (p) { return mix(6, 0, p); }, arm: function (p) { return { g: [0.31, mix(0.52, 0.85, p), mix(0.2, 0.05, p)], a: OVER, e: [0.55, 0.7, -0.8], reach: mix(6, -12, p) }; } }) });
  def('db_row', { lift: true, cam: [-52, 10, 2.95, 0.72, 0.1], hands: { L: 'flat' }, gear: function (g) { g.pad(0.14, B - 0.04, 0.02, 0.29, 0.08, 1.15); [-0.36, 0.4].forEach(function (z) { g.box(0.14, 0.18, z, 0.06, 0.36, 0.06, 'frame'); g.box(0.14, 0.025, z, 0.46, 0.05, 0.06, 'frame'); }); g.dumbbell('R'); },
    pose: function (p) { return { P: [0.0, 0.81, -0.3], R: [74, 0, 0], S: [2, mix(0, 4, p), 0], N: -20,
      arms: { L: { w: [0.17, B + 0.055, 0.3], pt: [0, 0, 1], pn: [0, -1, 0], e: [0.8, 0.2, -0.5] }, R: { g: [-0.27, mix(0.38, 0.76, p), mix(0.2, -0.05, p)], a: NEUTRAL, e: [-0.25, 0.8, -0.8], reach: mix(8, -14, p) } },
      legs: { L: { ank: [0.13, B + 0.075, -0.72], k: [0.05, -1, 0.35], point: 55 }, R: { f: [-0.3, -0.34], yaw: 12 } } }; } });
  def('cable_row', { lift: true, cam: [58, 8, 3.1, 0.66, 0.25], gear: function (g, W) { g.pad(0, 0.33, -0.05, 0.32, 0.07, 0.5); g.box(0, 0.15, -0.05, 0.08, 0.3, 0.4, 'frame'); g.box(0, 0.05, 0.6, 0.1, 0.06, 1.3, 'frame'); tower(g, 0, 1.18, 0.62); [-0.14, 0.14].forEach(function (x) { g.slab([x, 0.16, 0.83], [x, 0.42, 0.93], 0.16, 0.03, 'rubber'); }); var m = mul(add(W.gripL, W.gripR), 0.5); g.hold('L', 0.06); g.hold('R', 0.06); g.rod(W.gripL, W.gripR, 0.01, 'steel'); g.cable([0, 0.62, 1.1], m); },
    pose: function (p) { return { P: [0, 0.465, -0.02], R: [mix(6, -4, p), 0, 0], S: [mix(8, -4, p), 0, 0], N: -2, arms: both({ g: [0.065, mix(0.72, 0.7, p), mix(0.68, 0.27, p)], a: [0, 1, 0], e: [0.45, -0.5, -1], reach: mix(8, -14, p) }), legs: both({ ank: [0.13, 0.3, 0.76], foot: [-12, 0, 0], yaw: 4, k: [0.15, 1, 0.1] }) }; } });
  def('chest_supported_row', { lift: true, cam: [58, 12, 3.0, 0.74, 0.15], gear: function (g) { g.slab([0, 0.5, -0.05], [0, 0.92, 0.62], 0.27, 0.08, 'pad'); g.rod([0, 0.05, 0.1], [0, 0.55, 0.1], 0.03, 'frame'); g.rod([0, 0.05, 0.62], [0, 0.88, 0.6], 0.03, 'frame'); g.box(0, 0.025, 0.36, 0.06, 0.05, 0.7, 'frame'); g.box(0, 0.025, 0.62, 0.5, 0.05, 0.06, 'frame'); g.box(0, 0.025, 0.08, 0.5, 0.05, 0.06, 'frame'); twoDumbbells(g); },
    pose: function (p) { return { P: [0, 0.68, -0.10], R: [57, 0, 0], S: [mix(4, -2, p), 0, 0], N: -20, arms: both({ g: [mix(0.25, 0.28, p), mix(0.5, 0.82, p), mix(0.36, 0.12, p)], a: [-0.4, 0, 1], e: [0.6, 0.6, -0.8], reach: mix(8, -14, p) }), legs: both({ f: [0.17, -0.52], lift: 35, yaw: 8 }) }; } });
  def('inverted_row', { lift: true, cam: [60, 10, 3.0, 0.62, -0.1], gear: function (g) { pullBar(g, 0.98, 0.7); },
    pose: function (p) { var a = mix(16, 33, p) * DEG, d = 0.9, hz = 0.95; return { P: [0, 0.09 + Math.sin(a) * d, hz - Math.cos(a) * d], R: [-(90 - mix(16, 33, p)), 0, 0], S: [0, 0, 0], N: 6, arms: both({ g: [0.33, 0.98, 0], a: OVER, e: [1, -0.8, 0.3], reach: -10 * p }), legs: both({ ank: [0.1, 0.09, hz + 0.02], foot: [-62, 0, 0], yaw: 4, k: [0, 1, 0] }) }; } });
  def('back_extension', { lift: true, cam: [66, 8, 3.1, 0.82, 0.1], hands: 'relax', gear: function (g) { g.slab([0, 0.66, -0.2], [0, 0.86, 0.05], 0.42, 0.1, 'pad'); g.rod([0, 0.05, -0.3], [0, 0.7, -0.12], 0.035, 'frame'); g.box(0, 0.03, -0.35, 0.1, 0.06, 1.1, 'frame'); g.slab([-0.2, 0.05, -0.86], [0.2, 0.05, -0.86], 0.3, 0.05, 'frame'); g.rod([-0.22, 0.36, -0.74], [0.22, 0.36, -0.74], 0.045, 'pad'); },
    pose: function (p) { return { P: [0, 0.92, -0.05], R: [mix(116, 50, p), 0, 0], S: [mix(18, -2, p), 0, 0], N: -8, arms: both({ u: qRot(qAxis([1, 0, 0], mix(134, 48, p)), [0.62, -0.55, 0.62]), h: qRot(qAxis([1, 0, 0], mix(134, 48, p)), [-0.5, -0.85, 0.1]), flex: 132 }), legs: both({ ank: [0.1, 0.2, -0.72], foot: [18, 0, 0], yaw: 4, k: [0, 0.6, 1] }) }; } });

  // Squats and lunges
  function squatBody(p, o) {
    return { P: [0, mix(0.918, o.low || 0.46, p), mix(o.z0 || 0, o.z || -0.25, p)], R: [mix(2, o.lean == null ? 33 : o.lean, p), 0, 0], S: [mix(0, o.curl || 2, p), 0, 0], N: mix(0, o.neck == null ? -16 : o.neck, p),
      legs: both({ f: [o.w || 0.19, o.fz || 0], yaw: o.yaw || 20, k: [0.42, 0, 1] }) };
  }
  // A point fixed to the chest, so a bar can ride on the back or the shoulders
  function onChest(pose, v) {
    var q = qEuler(pose.R), p = pose.P;
    [[0.0885, -0.021], [0.0555, 0.0085], [0.0557, -0.0093]].forEach(function (d, i) { p = add(p, qRot(q, [0, d[0], d[1]])); q = qMul(q, qEuler(mul(pose.S, [0.28, 0.3, 0.42][i]))); });
    return { p: add(p, qRot(q, v)), q: q };
  }
  def('squat', { cam: [38, 6, 3.3, 0.88, 0], gear: function (g) { g.barbell(null, 3); },
    pose: function (p) { var o = squatBody(p, {}), c = onChest(o, [0, 0.305, -0.105]); o.arms = both({ g: [0.37, c.p[1], c.p[2]], a: OVER, e: qRot(c.q, [0.5, -1, -0.45]), reach: -12 }); return o; } });
  def('front_squat', { cam: [38, 6, 3.3, 0.88, 0], gear: function (g) { g.barbell(null, 2); },
    pose: function (p) { var o = squatBody(p, { lean: 20, z: -0.2, neck: -8, curl: 0 }), c = onChest(o, [0, 0.29, 0.165]); o.arms = both({ g: [0.245, c.p[1], c.p[2]], a: OVER, e: qRot(c.q, [0.35, -0.1, 1]), shrug: 8 }); return o; } });
  def('goblet_squat', { cam: [38, 6, 3.2, 0.82, 0], gear: function (g, W) { var m = mul(add(W.gripL, W.gripR), 0.5); g.dumbbellAt([m[0], m[1] - 0.06, m[2]], [0, 1, 0], 1.25); },
    pose: function (p) { var o = squatBody(p, { lean: 24, z: -0.21, neck: -10 }), c = onChest(o, [0, 0.21, 0.24]); o.arms = both({ g: [0.065, c.p[1], c.p[2]], a: qRot(c.q, [0.15, 0.6, 0.8]), e: qRot(c.q, [0.35, -1, 0.1]) }); return o; } });
  def('bodyweight_squat', { cam: [38, 6, 3.2, 0.82, 0], hands: 'relax', pose: function (p) { var o = squatBody(p, { lean: 36 }); o.arms = both({ u: mix3([0.16, -1, 0.05], [0.12, -0.05, 1], smooth(p)), flex: 10, h: mix3([-1, 0, 0], [-0.6, 0.8, 0], p) }); return o; } });
  def('pistol', { cam: [48, 6, 3.1, 0.78, 0.05], hands: 'relax', pose: function (p) { return { P: [mix(-0.06, -0.05, p), mix(0.92, 0.42, p), mix(0, -0.17, p)], R: [mix(2, 34, p), 0, 0], S: [mix(0, 16, p), 0, 0], N: mix(0, -18, p), arms: both({ u: mix3([0.2, -1, 0.1], [0.14, -0.05, 1], smooth(p)), flex: 8, h: mix3([-1, 0, 0], [-0.6, 0.8, 0], p) }),
      legs: { R: { f: [-0.09, 0], yaw: 6, k: [-0.12, 0, 1] }, L: { hip: mix(18, 108, p), knee: mix(12, 6, p), out: -2, point: 0 } } }; } });
  def('leg_press', { cam: [68, 8, 3.0, 0.62, 0.1], gear: function (g, W) {
      g.slab([0, 0.3, -0.02], [0, 0.92, -0.62], 0.42, 0.1, 'pad'); g.pad(0, 0.3, 0.12, 0.42, 0.1, 0.32);
      var c = add(mul(add(W.footL.p, W.footR.p), 0.5), [0, 0, 0]), n = norm([0, 0.66, 0.75]), t = [0, 0.75, -0.66], m = add(c, add(mul(n, 0.115), mul(t, 0.05)));
      g.slab(add(m, mul(t, -0.24)), add(m, mul(t, 0.24)), 0.56, 0.04, 'frame');
      [-0.32, 0.32].forEach(function (x) { var q = add(m, [x, 0, 0]); g.rod([x, 0.12, 0.05], [x, 1.42, 1.5], 0.025, 'steel'); g.disc(add(q, mul(n, 0.1)), [1, 0, 0], 0.2, 0.05); });
      g.box(0, 0.04, 0.4, 0.66, 0.08, 1.6, 'frame'); g.rod([-0.32, 0.05, 1.18], [-0.32, 1.42, 1.5], 0.03, 'frame'); g.rod([0.32, 0.05, 1.18], [0.32, 1.42, 1.5], 0.03, 'frame'); g.hold('L', 0.07, 0.016, 'rubber'); g.hold('R', 0.07, 0.016, 'rubber'); },
    pose: function (p) { var d = mix(0.83, 0.47, p); return { P: [0, 0.45, 0.02], R: [-44, 0, 0], S: [4, 0, 0], N: 14, arms: both({ g: [0.27, 0.36, 0.1], a: NEUTRAL, e: [0.6, -0.1, -1] }), legs: both({ ank: [0.15, 0.45 + d * 0.62, 0.02 + d * 0.785], foot: [-41, 0, 0], yaw: 8, k: [0.35, 1, -0.6] }) }; } });
  function lunge(p, o) {
    return { P: [0, mix(o.hi, o.lo, p), mix(o.z0, o.z1, p)], R: [mix(4, o.lean || 12, p), 0, 0], S: [2, 0, 0], N: -6, arms: both(o.arms || { u: [0.13, -1, 0.02], flex: 8, h: [-1, 0, 0], a: NEUTRAL }), legs: { L: { f: [0.11, 0.36], yaw: 2, k: [0.1, 0, 1] }, R: o.back(p) } };
  }
  def('split_squat', { cam: [56, 6, 3.2, 0.78, -0.05], gear: function (g) { flatBenchAcross(g, -0.66); twoDumbbells(g); },
    pose: function (p) { return lunge(p, { hi: 0.86, lo: 0.56, z0: 0.08, z1: 0.0, lean: 17, back: function (t) { return { ank: [-0.12, 0.53, -0.55], foot: [82, 0, 0], yaw: 0, k: [-0.05, -1, 0.7] }; } }); } });
  function flatBenchAcross(g, z) { g.pad(0, B - 0.04, z, 0.9, 0.08, 0.29); [-0.3, 0.3].forEach(function (x) { g.box(x, 0.18, z, 0.06, 0.36, 0.06, 'frame'); g.box(x, 0.025, z, 0.06, 0.05, 0.4, 'frame'); }); }
  def('lunge', { cam: [56, 6, 3.2, 0.8, -0.1], gear: twoDumbbells,
    pose: function (p) { return lunge(p, { hi: 0.84, lo: 0.53, z0: 0.02, z1: -0.02, lean: 8, back: function (t) { return { f: [-0.11, -0.46], yaw: 0, lift: mix(38, 62, t), k: [-0.05, -0.3, 1] }; } }); } });
  def('step_up', { lift: true, cam: [56, 6, 3.3, 0.96, 0.05], gear: function (g) { g.box(0, 0.2, 0.3, 0.6, 0.4, 0.44, 'box'); twoDumbbells(g); },
    pose: function (p) { var q = smooth(p); return { P: [0.02, mix(0.86, 1.31, p), mix(-0.12, 0.2, q)], R: [mix(22, 4, p), 0, 0], S: [2, 0, 0], N: mix(-12, 0, p), arms: both({ u: [0.13, -1, 0.02], flex: 8, h: [-1, 0, 0], a: NEUTRAL }),
      legs: { L: { f: [0.11, 0.22], h: 0.4, yaw: 4, k: [0.08, 0, 1] }, R: { ank: [-0.11, mix(0.075, 0.47, clamp(p * 1.25, 0, 1)), mix(-0.3, 0.14, q)], foot: [mix(24, 6, p) + 40 * Math.sin(p * Math.PI), 0, 0], yaw: 4, k: [-0.05, 0, 1] } } }; } });
  def('leg_extension', { lift: true, cam: [68, 6, 2.9, 0.72, 0.15], gear: function (g, W) { angledBench(g, -0.02, 76, 0.72); ['L', 'R'].forEach(function (s) { g.hold(s, 0.06, 0.016, 'rubber'); }); var a = mul(add(W.footL.p, W.footR.p), 0.5), k = mul(add(W.shinL.p, W.shinR.p), 0.5), d = norm(sub(a, k)), c = add(add(a, mul(d, -0.06)), mul(norm(cross([1, 0, 0], d)), -0.075)); g.rod(add(c, [-0.24, 0, 0]), add(c, [0.24, 0, 0]), 0.045, 'pad'); g.rod(add(c, [0.3, 0, 0]), add(k, [0.23, 0, 0]), 0.018, 'frame'); g.rod(add(c, [0.3, 0, 0]), add(c, [0.2, 0, 0]), 0.018, 'frame'); },
    pose: function (p) { return { P: [0, B + 0.1, 0.09], R: [-11, 0, 0], S: [0, 0, 0], arms: both({ g: [0.23, 0.46, 0.08], a: NEUTRAL, e: [0.5, 0, -1] }), legs: both({ hip: 78, knee: mix(86, 6, p), out: 3, point: -4 }) }; } });
  def('leg_curl', { lift: true, cam: [70, 10, 3.0, 0.56, -0.05], gear: function (g, W) { g.pad(0, B, 0.05, 0.36, 0.09, 1.3); [0.5, -0.35].forEach(function (z) { g.box(0, 0.2, z, 0.07, 0.4, 0.07, 'frame'); g.box(0, 0.025, z, 0.5, 0.05, 0.07, 'frame'); }); var a = mul(add(W.footL.p, W.footR.p), 0.5), k = mul(add(W.shinL.p, W.shinR.p), 0.5), d = norm(sub(a, k)), c = add(add(a, mul(d, -0.05)), mul(norm(cross([1, 0, 0], d)), 0.085)); g.rod(add(c, [-0.24, 0, 0]), add(c, [0.24, 0, 0]), 0.045, 'pad'); g.rod(add(c, [0.24, 0, 0]), add(k, [0.24, 0, 0]), 0.018, 'frame'); },
    pose: function (p) { return { P: [0, B + 0.155, -0.02], R: [87, 0, 0], S: [-4, 0, 0], N: -10, arms: both({ g: [0.2, B - 0.04, 0.68], a: [0, 0, 1], e: [1, -0.3, 0.2] }), legs: both({ hip: -2, knee: mix(8, 108, p), out: 2, point: 6 }) }; } });
  def('standing_calf', { lift: true, cam: [60, 4, 3.1, 0.86, 0], gear: function (g) { g.box(0, 0.06, 0.09, 0.5, 0.12, 0.26, 'box'); twoDumbbells(g); },
    pose: function (p) { var l = mix(-16, 36, p); return { P: [0, 1.0 + 0.145 * (p - 0.2) + 0.03, 0.0], R: [1, 0, 0], arms: both({ u: [0.13, -1, 0.02], flex: 8, h: [-1, 0, 0], a: NEUTRAL }), legs: both(calfFoot(0.11, 0.0, 0.12, l)) }; } });
  function calfFoot(x, z, h, lift) { // pivot on the ball of the foot at any angle
    var a = lift * DEG, dy = 0.0419, dz = -0.1432;
    return { ank: [x, h + 0.0293 + dy * Math.cos(a) - dz * Math.sin(a), z + 0.143 + dy * Math.sin(a) + dz * Math.cos(a)], foot: [lift, 0, 0], yaw: 4, k: [0.05, 0, 1], flatToe: true };
  }
  def('seated_calf', { lift: true, cam: [62, 6, 2.8, 0.66, 0.15], gear: function (g, W) { flatBenchAcross(g, 0.02); g.box(0, 0.05, 0.5, 0.5, 0.1, 0.24, 'box'); ['L', 'R'].forEach(function (s) { var h = W['shin' + s].p; g.dumbbellAt([h[0], h[1] + 0.1, h[2] - 0.05], [1, 0, 0], 0.95); }); },
    pose: function (p) { return { P: [0, B + 0.1, 0.06], R: [2, 0, 0], S: [6, 0, 0], N: 4, arms: both({ g: [0.13, 0.67 + 0.1 * p, 0.42], a: [-1, 0, 0], e: [1, -0.3, -0.6] }), legs: both(calfFoot(0.13, 0.42, 0.1, mix(-14, 34, p))) }; } });

  // Hinges
  def('rdl', { cam: [122, 6, 3.2, 0.86, 0.02], gear: function (g) { g.barbell(null, 3); },
    pose: hinged({ y: function (p) { return mix(0.922, 0.86, p); }, z: function (p) { return mix(0, -0.24, p); }, r: function (p) { return mix(2, 66, p); }, s: function (p) { return mix(-2, 0, p); }, n: function (p) { return mix(0, -24, p); }, w: 0.12, arm: function (p) { return { g: [0.27, mix(0.8, 0.46, p), mix(0.13, 0.13, p)], a: OVER, e: [1, 0, -0.5] }; } }) });
  def('db_rdl', { cam: [122, 6, 3.2, 0.86, 0.02], gear: twoDumbbells,
    pose: hinged({ y: function (p) { return mix(0.922, 0.86, p); }, z: function (p) { return mix(0, -0.24, p); }, r: function (p) { return mix(2, 66, p); }, n: function (p) { return mix(0, -24, p); }, w: 0.12, arm: function (p) { return { g: [mix(0.24, 0.2, p), mix(0.8, 0.44, p), 0.14], a: OVER, e: [1, 0, -0.5] }; } }) });
  def('deadlift', { lift: true, cam: [122, 6, 3.3, 0.82, 0], gear: function (g) { g.barbell(null, 3); },
    pose: hinged({ y: function (p) { return mix(0.62, 0.925, p); }, z: function (p) { return mix(-0.3, 0, smooth(p)); }, r: function (p) { return mix(56, 0, Math.pow(p, 1.35)); }, s: function (p) { return mix(2, -3, p); }, n: function (p) { return mix(-22, 0, p); }, w: 0.13, arm: function (p) { return { g: [0.29, mix(0.225, 0.8, p), mix(0.1, 0.12, p)], a: OVER, e: [1, 0, -0.4] }; } }) });
  def('sumo_deadlift', { lift: true, cam: [36, 6, 3.3, 0.82, 0], gear: function (g) { g.barbell(null, 3); },
    pose: function (p) { return { P: [0, mix(0.56, 0.86, p), mix(-0.2, 0, p)], R: [mix(44, 0, Math.pow(p, 1.3)), 0, 0], S: [mix(2, -3, p), 0, 0], N: mix(-18, 0, p), arms: both({ g: [0.17, mix(0.225, 0.76, p), mix(0.07, 0.12, p)], a: OVER, e: [1, 0, -0.3] }), legs: both({ f: [0.37, -0.04], yaw: 38, k: [1, 0, 0.8] }) }; } });
  def('hip_thrust', { lift: true, cam: [66, 8, 3.0, 0.5, 0.05], gear: function (g, W) { g.pad(0, 0.36, -0.44, 0.95, 0.12, 0.34); g.box(0, 0.15, -0.44, 0.85, 0.3, 0.24, 'frame'); g.barbell(null, 3); var m = mul(add(W.gripL, W.gripR), 0.5); g.rod([-0.17, m[1], m[2]], [0.17, m[1], m[2]], 0.045, 'rubber'); },
    pose: function (p) { var r = mix(-42, -88, p); return { P: [0, mix(0.24, 0.475, p), mix(-0.0, 0.02, p)], R: [r, 0, 0], S: [mix(8, 4, p), 0, 0], N: mix(16, 34, p), arms: both({ g: [0.3, mix(0.37, 0.615, p), mix(0.13, 0.05, p)], a: OVER, e: [1, 0.2, -0.6] }), legs: both({ f: [0.18, 0.42], yaw: 12, k: [0.2, 1, 0.3] }) }; } });
  def('glute_bridge', { lift: true, cam: [66, 12, 2.8, 0.32, 0], hands: 'flat', pose: function (p) { return { P: [0, mix(0.1, 0.33, p), mix(0, 0.03, p)], R: [mix(-90, -114, p), 0, 0], S: [mix(0, 6, p), 0, 0], N: mix(4, 22, p), arms: both({ w: [0.33, 0.04, mix(-0.05, -0.05, p)], pt: [0, 0, 1], pn: [0, -1, 0], e: [1, 0, 0] }), legs: both({ f: [0.15, 0.36], yaw: 6, k: [0.1, 1, 0.2] }) }; } });
  def('kb_swing', { lift: true, speed: 1.35, cam: [60, 6, 3.2, 0.92, 0.1], gear: function (g, W) { var m = mul(add(W.gripL, W.gripR), 0.5), s = mul(add(W.uarm1L.p, W.uarm1R.p), 0.5); g.kettlebell(m, norm(sub(m, s))); },
    pose: function (p) { var a = mix(-24, 84, p) * DEG, r = mix(62, -2, smooth(p * 1.25)), P = [0, mix(0.8, 0.925, smooth(p * 1.4)), mix(-0.25, 0.01, smooth(p * 1.4))], sy = P[1] + 0.44 * Math.cos(r * DEG), sz = P[2] + 0.44 * Math.sin(r * DEG); return { P: P, R: [r, 0, 0], S: [mix(2, -3, p), 0, 0], N: mix(-26, 0, p), arms: both({ g: [0.045, sy - Math.cos(a) * 0.62, sz + Math.sin(a) * 0.62], a: OVER, e: [1, -0.4, 0] }), legs: stand(0.22) }; } });

  // Arms
  def('barbell_curl', { lift: true, cam: [44, 6, 2.9, 1.02, 0], gear: function (g) { g.barbell(0.75, 1); },
    pose: function (p) { return { P: [0, 0.922, 0], R: [0, 0, 0], S: [mix(0, -3, p), 0, 0], arms: both({ u: [0.09, -1, mix(-0.02, 0.12, p)], flex: mix(10, 132, p), h: [-1, 0, 0], a: UNDER }), legs: stand(0.13) }; } });
  def('hammer_curl', { lift: true, cam: [44, 6, 2.9, 1.02, 0], gear: twoDumbbells,
    pose: function (p) { return { P: [0, 0.922, 0], R: [0, 0, 0], S: [mix(0, -3, p), 0, 0], arms: both({ u: [0.12, -1, mix(-0.02, 0.1, p)], flex: mix(8, 126, p), h: [-1, 0, 0], a: qRot(qAxis([1, 0, 0], -mix(8, 126, p)), [0, 0, 1]) }), legs: stand(0.13) }; } });
  def('pushdown', { lift: true, cam: [58, 6, 3.0, 1.06, 0.2], gear: function (g, W) { tower(g, 0, 0.92, 2.02); g.straightBar(0.24, 0.014); g.cable([0, 2.02, 0.84], mul(add(W.gripL, W.gripR), 0.5)); },
    pose: function (p) { return { P: [0, 0.915, -0.04], R: [9, 0, 0], S: [2, 0, 0], N: -6, arms: both({ g: [0.15, mix(1.17, 0.78, p), mix(0.36, 0.26, p)], a: OVER, e: [0.35, -0.5, -1] }), legs: stand(0.13, -0.02) }; } });
  def('overhead_extension', { cam: [66, 6, 3.1, 1.2, 0], gear: function (g, W) { var m = mul(add(W.gripL, W.gripR), 0.5); g.dumbbellAt(add(m, mul(norm(sub(m, mul(add(W.farm1L.p, W.farm1R.p), 0.5))), 0.07)), norm(sub(m, mul(add(W.farm1L.p, W.farm1R.p), 0.5))), 1.1); },
    pose: function (p) { var f = mix(12, 118, p), d = qRot(qAxis([-1, 0, 0], f), [0, 1, 0.02]); return { P: [0, 0.922, 0], R: [0, 0, 0], S: [-2, 0, 0], N: 6, arms: both({ g: [0.05, 1.66 + d[1] * 0.36, 0.0 + d[2] * 0.36], a: [0, d[1], d[2]], e: [0.4, 0.4, 1] }), legs: stand(0.14) }; } });

  // Arm wrestling
  function awTable(g) { g.box(0, 0.98, 0.52, 0.86, 0.05, 0.6, 'frame'); g.pad(-0.22, 1.025, 0.38, 0.19, 0.05, 0.19); g.rod([0.36, 1.0, 0.52], [0.36, 1.2, 0.52], 0.016, 'steel'); [[-0.38, 0.28], [0.38, 0.28], [-0.38, 0.76], [0.38, 0.76]].forEach(function (c) { g.box(c[0], 0.48, c[1], 0.05, 0.96, 0.05, 'frame'); }); }
  function awPose(p, arm, o) {
    o = o || {};
    return { P: [0.02, 0.9, 0.0], R: [6, o.yaw ? o.yaw(p) : 0, 0], S: [mix(6, o.lean || 6, p), o.twist ? o.twist(p) : 0, 0], N: -2, arms: { L: { g: [0.36, 1.14, 0.52], a: [0, 1, 0], e: [1, -0.6, -0.4] }, R: arm }, legs: { L: { f: [0.13, -0.18], yaw: 16 }, R: { f: [-0.13, 0.14], yaw: 4 } } };
  }
  function awHand(p, from, to) { return mix3(from, to, p); }
  var AWE = [-0.5, -1, 0.1];
  def('aw_pronation', { lift: true, cam: [-34, 14, 2.7, 1.12, 0.25], gear: function (g, W) { awTable(g); g.hold('R', 0.05, 0.02, 'rubber'); g.strap(W.gripR, [-0.2, 0.62, 1.0]); g.disc([-0.2, 0.55, 1.0], [0, 0, 1], 0.12, 0.05); g.rod(W.gripR, [-0.2, 1.02, 0.84], 0.012, 'towel'); },
    pose: function (p) { return awPose(p, { g: [-0.2, 1.31, 0.56], a: norm(mix3([0.75, 0.65, 0], [-0.75, 0.65, 0.1], p)), e: AWE }); } });
  def('aw_cupping', { lift: true, cam: [-34, 14, 2.7, 1.12, 0.25], gear: function (g, W) { awTable(g); tower(g, -0.2, 1.36, 1.2); g.hold('R', 0.06, 0.024, 'rubber'); g.cable([-0.2, 1.2, 1.28], W.gripR); },
    pose: function (p) { return awPose(p, { g: [-0.2, mix(1.3, 1.32, p), mix(0.6, 0.53, p)], a: [0.95, 0.3, 0], e: AWE, bend: mix(28, -34, p) }); } });
  def('aw_rising', { lift: true, cam: [-44, 8, 2.9, 1.05, 0.1], gear: function (g, W) { g.hold('R', 0.05, 0.022, 'rubber'); g.strap(W.gripR, add(W.gripR, [0, -0.42, 0])); g.disc(add(W.gripR, [0, -0.48, 0]), [0, 0, 1], 0.13, 0.05); },
    pose: function (p) { return { P: [0, 0.918, 0], R: [2, 0, 0], arms: { L: { u: [0.16, -1, 0], flex: 12, a: NEUTRAL }, R: { g: [-0.24, mix(1.06, 1.16, p), mix(0.34, 0.31, p)], a: norm([0, 1, mix(0.55, -0.45, p)]), e: [-0.3, -1, -0.5] } }, legs: stand(0.13) }; } });
  def('aw_back_pressure', { lift: true, cam: [-34, 14, 2.7, 1.12, 0.25], gear: function (g, W) { awTable(g); tower(g, -0.2, 1.36, 1.2); g.hold('R', 0.06, 0.02, 'rubber'); g.cable([-0.2, 1.2, 1.28], W.gripR); },
    pose: function (p) { var o = awPose(p, { g: [-0.2, mix(1.28, 1.33, p), mix(0.66, 0.43, p)], a: [0.5, 0.86, 0], e: AWE }, { lean: -6 }); o.P[2] = mix(0.02, -0.08, p); return o; } });
  def('aw_side_pressure', { lift: true, cam: [-20, 14, 2.7, 1.12, 0.25], gear: function (g, W) { awTable(g); tower(g, -0.98, 0.5, 1.28); g.hold('R', 0.06, 0.02, 'rubber'); g.cable([-0.9, 1.28, 0.5], W.gripR); },
    pose: function (p) { return awPose(p, { g: [mix(-0.32, 0.0, p), mix(1.32, 1.24, p), 0.54], a: norm([mix(-0.1, 0.6, p), 0.9, 0]), e: AWE }, { twist: function (t) { return mix(-8, 18, t); } }); } });

  // Power, conditioning, boxing
  def('box_jump', { lift: true, speed: 1.2, hands: 'relax', cam: [56, 6, 3.6, 0.95, 0.1], gear: function (g) { g.box(0, 0.22, 0.42, 0.7, 0.44, 0.5, 'box'); },
    pose: function (p) { var fly = Math.sin(clamp((p - 0.25) / 0.75, 0, 1) * Math.PI), q = smooth((p - 0.15) / 0.85), load = p < 0.25 ? 1 - p / 0.25 : 0;
      var fy = 0.44 * q + 0.28 * fly, py = mix(0.66, 0.92, smooth(p / 0.3)) * 1 + fy * 0.9 - 0.24 * smooth((p - 0.7) / 0.3), z = mix(-0.32, 0.3, q);
      return { P: [0, py, z + mix(-0.2, -0.12, p)], R: [mix(42, 24, p) - 14 * fly, 0, 0], S: [6, 0, 0], N: -14, arms: both({ u: mix3([0.25, -0.75, -0.8], [0.25, -0.1, 1], smooth(p * 2)), flex: mix(16, 50, p), h: [-1, 0, 0] }), legs: both({ ank: [0.14, 0.071 + fy, z], foot: [fly * 26, 0, 0], yaw: 8, k: [0.25, 0, 1] }) }; } });
  def('medball_slam', { speed: 1.35, cam: [56, 6, 3.5, 0.98, 0.1], hands: 'relax', gear: function (g, W) { g.ball(mul(add(W.gripL, W.gripR), 0.5), 0.13); },
    pose: function (p) { return { P: [0, mix(0.97, 0.68, p), mix(0, -0.24, p)], R: [mix(-4, 50, p), 0, 0], S: [mix(-10, 24, p), 0, 0], N: mix(0, -14, p), arms: both({ g: [0.13, mix(1.92, 0.4, p), mix(0.04, 0.42, p) + 0.34 * Math.sin(p * Math.PI)], a: qRot(qAxis([1, 0, 0], mix(0, 150, p)), [0, 0.1, -1]), e: [1, 0, mix(0.6, -0.4, p)] }), legs: both({ f: [0.18, 0], yaw: 14, lift: mix(24, 0, clamp(p * 2, 0, 1)) }) }; } });
  function guard(s, o) { var m = s === 'L' ? 1 : -1; return { g: [m * 0.1 + (o && o.x || 0), 1.5, 0.27 + (o && o.z || 0)], a: norm([-m * 0.35, 1, 0.1]), e: [m * 0.55, -1, 0.1] }; }
  function fighter(p, tw, arms) { return { P: [0, 0.86, 0], R: [6, -28 + tw * 0.5, 0], S: [8, tw * 0.6, 0], N: 2, NY: 24 - tw * 0.9, arms: arms, legs: { L: { f: [0.15, 0.25], yaw: 6 - 0, k: [0.1, 0, 1] }, R: { f: [-0.15, -0.24], yaw: 40 - tw * 0.3, lift: 22, k: [-0.5, 0, 1] } } }; }
  def('rotational_punch', { lift: true, speed: 1.4, cam: [-38, 6, 3.2, 1.05, 0.1], gear: function (g, W) { tower(g, -0.2, -1.0, 1.35); g.cable([-0.2, 1.35, -0.92], W.gripR); g.hold('R', 0.05, 0.015, 'rubber'); },
    pose: function (p) { var L = guard('L'), R = guard('R'); R = { g: mix3([-0.2, 1.38, 0.2], [0.0, 1.46, 0.8], p), a: norm(mix3([0.4, 1, 0], [1, 0.12, 0], p)), e: [-0.6, -1, -0.1], reach: 14 * p }; return fighter(p, mix(-8, 46, p), { L: L, R: R }); } });
  def('boxing', { lift: true, speed: 1.6, cam: [28, 6, 3.2, 1.05, 0.1], gear: function (g) { g.dumbbell('L', 0.55); g.dumbbell('R', 0.55); },
    pose: function (p) { var L = { g: mix3([0.1, 1.5, 0.3], [0.04, 1.5, 0.86], p), a: norm(mix3([-0.35, 1, 0.1], [-1, 0.12, 0], p)), e: [0.6, -1, 0], reach: 12 * p }; return fighter(p, mix(2, -10, p), { L: L, R: guard('R', { x: 0.02, z: -0.02 }) }); } });
  def('mountain_climber', { lift: true, speed: 1.6, cam: [62, 12, 2.9, 0.4, 0.05], hands: 'flat', pose: function (p) { var o = plank(22, 0, -0.93, floorHands(0.24, 0.42, [0.5, 0.3, -1]), { pike: 4 });
      var up = function (s, t) { return { ank: [s * 0.1, mix(0.12, 0.26, Math.sin(t * Math.PI / 2)), mix(-0.98, -0.28, t)], foot: [mix(64, 40, t), 0, 0], yaw: 0, k: [0, -0.4, 1] }; }; o.legs = { L: up(1, p), R: up(-1, 1 - p) }; return o; } });

  // Core
  def('leg_raise', { lift: true, cam: [62, 4, 3.6, 1.36, 0.05], gear: function (g) { pullBar(g, 2.24, 0.7); },
    pose: function (p) { return { P: [0, mix(1.17, 1.21, p), mix(-0.02, -0.06, p)], R: [mix(0, -30, smooth(p)), 0, 0], S: [mix(-2, 26, p), 0, 0], N: mix(-4, 4, p), arms: both({ g: [0.26, 2.24, 0], a: OVER, e: [1, -0.3, 0.3] }), legs: both({ hip: mix(2, 76, p), knee: mix(8, 10, p), out: 0, point: 30 }) }; } });
  def('plank', { cam: [64, 12, 2.8, 0.28, 0.05], hold: true, hands: 'grip', pose: function (p) { var o = plank(9.5 + 0.6 * p, 0, -0.93, both({ w: [0.13, 0.075, 0.63], pt: [-0.25, 0.05, 1], pn: [-1, 0, -0.25], e: [0.25, -1, -0.6] }), { spine: 2 + 2 * p, neck: -6 }); return o; } });
  def('side_plank', { cam: [14, 10, 2.8, 0.36, 0], hold: true, hands: { R: 'grip' }, pose: function (p) { var y = 0.33 + 0.02 * p; return { P: [-0.08, y, 0], R: [0, 0, -72 + 0 * p], S: [0, 0, 4], arms: { R: { w: [0.42, 0.05, 0.27], pt: [0, 0, 1], pn: [0, -1, 0], e: [0, -1, -0.8] }, L: { u: [0.25, -1, 0.1], flex: 70, h: [-0.7, 0, 0.7] } },
      legs: { L: { ank: [-0.905, 0.17, 0.03], foot: [0, 0, -72], yaw: 0, k: [0, 0.1, 1] }, R: { ank: [-0.9, 0.06, -0.02], foot: [0, 0, -72], yaw: 0, k: [0, 0.1, 1] } } }; } });
  def('crunch', { lift: true, cam: [66, 12, 2.7, 0.3, -0.05], hands: 'relax', pose: function (p) { var c = -90 + mix(0, 46, p); return { P: [0, 0.098, 0.02], R: [mix(-90, -86, p), 0, 0], S: [mix(0, 42, p), 0, 0], N: mix(6, 14, p), arms: both({ u: qRot(qAxis([1, 0, 0], c), [0.72, 0.62, 0.25]), h: qRot(qAxis([1, 0, 0], c), [0.35, -0.2, -0.9]), flex: 138 }), legs: both({ f: [0.14, 0.4], yaw: 6, k: [0.1, 1, 0.2] }) }; } });
  def('cable_crunch', { lift: true, cam: [62, 8, 3.0, 0.72, 0.25], gear: function (g, W) { tower(g, 0, 0.86, 1.95); var m = mul(add(W.gripL, W.gripR), 0.5), k = [m[0], m[1] + 0.12, m[2] + 0.03]; g.cable([0, 1.95, 0.8], k); g.rod(k, W.gripL, 0.013, 'rubber'); g.rod(k, W.gripR, 0.013, 'rubber'); },
    pose: function (p) { var o = { P: [0, mix(0.5, 0.45, p), mix(-0.04, -0.14, p)], R: [mix(12, 30, p), 0, 0], S: [mix(4, 62, p), 0, 0], N: mix(0, 18, p), legs: both({ ank: [0.11, 0.085, -0.47], foot: [82, 0, 0], yaw: 0, k: [0.05, -1, 0.6] }) }, c = onChest(o, [0.13, 0.5, 0.16]); o.arms = both({ g: c.p, a: qRot(c.q, [0, 1, 0.2]), e: qRot(c.q, [0.5, -0.8, 0.6]) }); return o; } });
  def('dead_bug', { lift: true, cam: [62, 16, 2.8, 0.42, 0], hands: 'relax', pose: function (p) { var a = mix(0, 82, p) * DEG; return { P: [0, 0.1, 0], R: [-90, 0, 0], S: [2, 0, 0], N: 6, arms: { L: { u: [0.05, 1, 0], flex: 6, h: [-1, 0, 0] }, R: { u: [-0.05, Math.cos(a), -Math.sin(a)], flex: 6, h: [-1, 0, 0] } }, legs: { L: { hip: mix(90, 14, p), knee: mix(90, 12, p) }, R: { hip: 90, knee: 90 } } }; } });
  def('russian_twist', { lift: true, cam: [34, 12, 2.7, 0.42, 0.1], hands: 'relax', gear: function (g, W) { g.ball(mul(add(W.gripL, W.gripR), 0.5), 0.1); },
    pose: function (p) { var t = mix(-1, 1, p), o = { P: [0, 0.105, -0.05], R: [-36, 0, 0], S: [12, t * 40, 0], N: 6, legs: both({ ank: [0.1, 0.22, 0.6], foot: [-14, 0, 0], yaw: 4, k: [0.1, 1, 0.3] }) }, c = onChest(o, [0, 0.12, 0.44]); o.arms = { L: { g: add(c.p, qRot(c.q, [0.1, 0, 0])), a: qRot(c.q, [0, 1, 0]), e: qRot(c.q, [1, -0.8, 0]) }, R: { g: add(c.p, qRot(c.q, [-0.1, 0, 0])), a: qRot(c.q, [0, 1, 0]), e: qRot(c.q, [-1, -0.8, 0]) } }; return o; } });
  def('ab_wheel', { cam: [66, 10, 3.0, 0.4, 0.15], gear: function (g, W) { var m = mul(add(W.gripL, W.gripR), 0.5); g.disc(m, [1, 0, 0], 0.095, 0.05); g.rod(W.gripL, W.gripR, 0.014, 'steel'); g.hold('L', 0.06, 0.017, 'rubber'); g.hold('R', 0.06, 0.017, 'rubber'); },
    pose: function (p) { var a = mix(78, 30, p) * DEG, kz = -0.42, ky = 0.06; var P = [0, ky + Math.sin(a) * 0.4215, kz + Math.cos(a) * 0.4215]; return { P: P, R: [mix(62, 78, p), 0, 0], S: [mix(22, 4, p), 0, 0], N: mix(-10, -14, p), arms: both({ g: [0.1, 0.095, mix(0.34, 0.94, p)], a: OVER, e: [1, 0.3, 0] }), legs: both({ ank: [0.1, 0.09, kz - 0.43], foot: [80, 0, 0], yaw: 0, k: [0, -1, 0.4] }) }; } });

  // Standing at ease, used by the body map and the studio
  def('idle', { cam: [0, 3, 3.5, 0.92, 0], idle: true, hands: 'relax', speed: 0.5,
    pose: function (p) { return { P: [0, 0.924, 0], R: [0, 0, 0], S: [mix(0, -1.5, p), 0, 0], arms: both({ u: [0.33, -1, 0.0], flex: 20, h: [-1, 0.35, 0], a: [-0.35, 0, 1], shrug: 1.5 * p }), legs: stand(0.13) }; } });
  // Older names kept so saved plans and links still resolve
  M.calf_raise = M.standing_calf; M.curl = M.hammer_curl; M.triceps_ext = M.pushdown; M.boxing_guard = M.boxing; M.hollow_plank = M.plank;

  /* ---------- rep timing ---------- */
  // Quintic S-curve for heavy controlled eccentric; snappy-to-soft ease for concentric drive
  function easeEcc(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
  function easeCon(t) { t = clamp(t, 0, 1); var s = Math.sin(t * Math.PI * 0.5); return mix(t * t * (3 - 2 * t), s * s, 0.35); }
  // Smooth bone-space pose blending between exercises so transitions glide naturally
  function blend(a, b, t) {
    if (!a) return b;
    var o = {}, k;
    for (k in b) {
      if (!a[k]) { o[k] = b[k]; continue; }
      if (Array.isArray(b[k])) o[k] = mix3(a[k], b[k], t);
      else o[k] = { p: mix3(a[k].p, b[k].p, t), q: qSlerp(a[k].q, b[k].q, t) };
    }
    return o;
  }
  // u runs 0..1 over one rep. Returns position p, phase label, breathing cue, muscular effort (0..1) and cue step.
  function repPhase(m, u) {
    if (m.hold || m.idle) {
      var w = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
      return { p: w, phase: m.hold ? 'Hold' : '', breath: m.hold ? 'Breathe steadily' : '', effort: m.hold ? 0.65 + 0.2 * w : 0, step: 1 };
    }
    var up = 0.30, top = 0.10, down = 0.46;
    if (m.lift) {
      if (u < up) { var t1 = u / up, p1 = easeCon(t1); return { p: p1, phase: 'Lift', breath: 'Exhale', effort: 0.35 + 0.65 * Math.sin(t1 * Math.PI * 0.5), step: 1 }; }
      if (u < up + top) { var t2 = (u - up) / top; return { p: 1 - 0.012 * Math.sin(t2 * Math.PI), phase: 'Squeeze', breath: 'Control', effort: 1.0 - 0.08 * t2, step: 2 }; }
      if (u < up + top + down) { var t3 = (u - up - top) / down, p3 = 1 - easeEcc(t3); return { p: p3, phase: 'Lower slowly', breath: 'Inhale', effort: 0.25 + 0.55 * p3, step: 0 }; }
      var t4 = (u - up - top - down) / (1 - up - top - down);
      return { p: 0.008 * Math.sin(t4 * Math.PI), phase: 'Reset', breath: 'Inhale', effort: 0.12, step: 0 };
    }
    if (u < down) { var e1 = u / down, q1 = easeEcc(e1); return { p: q1, phase: 'Lower slowly', breath: 'Inhale', effort: 0.25 + 0.5 * q1, step: 0 }; }
    if (u < down + top) { var e2 = (u - down) / top; return { p: 1 - 0.01 * Math.sin(e2 * Math.PI), phase: 'Pause', breath: 'Brace', effort: 0.85, step: 1 }; }
    if (u < down + top + up) { var e3 = (u - down - top) / up, q3 = 1 - easeCon(e3); return { p: q3, phase: 'Drive', breath: 'Exhale', effort: 0.45 + 0.55 * Math.sin(e3 * Math.PI), step: 2 }; }
    var e4 = (u - down - top - up) / (1 - down - top - up);
    return { p: 0.008 * Math.sin(e4 * Math.PI), phase: 'Reset', breath: 'Inhale', effort: 0.15, step: 0 };
  }


  // Biomechanical form-fault overlays for the top 16 compound lifts (Good vs. Bad Form toggle)
  var BAD_FAULT = {
    bench_press: function (g, p) { g.spine = (g.spine || 0) - 10 * p; if (g.elL) g.elL = [g.elL[0] + 0.08, g.elL[1] + 0.14, g.elL[2]]; if (g.elR) g.elR = [g.elR[0] - 0.08, g.elR[1] + 0.14, g.elR[2]]; },
    db_bench: function (g, p) { g.spine = (g.spine || 0) - 10 * p; if (g.elL) g.elL = [g.elL[0] + 0.09, g.elL[1] + 0.14, g.elL[2]]; if (g.elR) g.elR = [g.elR[0] - 0.09, g.elR[1] + 0.14, g.elR[2]]; },
    incline_press: function (g, p) { g.spine = (g.spine || 0) - 9 * p; if (g.elL) g.elL = [g.elL[0] + 0.08, g.elL[1] + 0.13, g.elL[2]]; if (g.elR) g.elR = [g.elR[0] - 0.08, g.elR[1] + 0.13, g.elR[2]]; },
    pushup: function (g, p) { if (g.hip) g.hip = [g.hip[0], g.hip[1] - 0.11, g.hip[2]]; g.spine = (g.spine || 0) - 20; g.head = (g.head || 0) + 20; if (g.elL) g.elL = [g.elL[0] + 0.12, g.elL[1] + 0.08, g.elL[2]]; if (g.elR) g.elR = [g.elR[0] - 0.12, g.elR[1] + 0.08, g.elR[2]]; },
    pushup_decline: function (g, p) { if (g.hip) g.hip = [g.hip[0], g.hip[1] - 0.12, g.hip[2]]; g.spine = (g.spine || 0) - 22; g.head = (g.head || 0) + 22; if (g.elL) g.elL = [g.elL[0] + 0.12, g.elL[1] + 0.08, g.elL[2]]; if (g.elR) g.elR = [g.elR[0] - 0.12, g.elR[1] + 0.08, g.elR[2]]; },
    ohp: function (g, p) { g.lean = (g.lean || 0) - 18 * p; g.spine = (g.spine || 0) - 14 * p; g.head = (g.head || 0) + 14 * p; if (g.elL) g.elL = [g.elL[0] + 0.12, g.elL[1], g.elL[2] - 0.08]; if (g.elR) g.elR = [g.elR[0] - 0.12, g.elR[1], g.elR[2] - 0.08]; },
    squat: function (g, p) { g.lean = (g.lean || 0) + 20 * p; g.spine = (g.spine || 0) + 16 * p; g.knL = [-0.28 * p, 0, 1]; g.knR = [0.28 * p, 0, 1]; },
    goblet_squat: function (g, p) { g.lean = (g.lean || 0) + 18 * p; g.spine = (g.spine || 0) + 18 * p; g.knL = [-0.26 * p, 0, 1]; g.knR = [0.26 * p, 0, 1]; },
    deadlift: function (g, p) { g.spine = (g.spine || 0) + 28 * (1 - p * 0.55); g.lean = (g.lean || 0) + 10 * (1 - p * 0.5); g.head = (g.head || 0) - 22; },
    rdl: function (g, p) { g.spine = (g.spine || 0) + 28 * p; g.head = (g.head || 0) - 20 * p; },
    row: function (g, p) { g.spine = (g.spine || 0) + 24; g.lean = (g.lean || 0) - 18 * p; g.head = (g.head || 0) - 16; },
    pullup: function (g, p) { g.lean = (g.lean || 0) - 16 * p; g.spine = (g.spine || 0) - 12 * p; g.head = (g.head || 0) + 18 * p; },
    pulldown: function (g, p) { g.lean = (g.lean || 0) - 22 * p; g.spine = (g.spine || 0) - 14 * p; },
    barbell_curl: function (g, p) { g.lean = (g.lean || 0) - 22 * p; g.spine = (g.spine || 0) - 12 * p; if (g.elL) g.elL = [g.elL[0], g.elL[1] + 0.08 * p, g.elL[2] + 0.14 * p]; if (g.elR) g.elR = [g.elR[0], g.elR[1] + 0.08 * p, g.elR[2] + 0.14 * p]; },
    lunge: function (g, p) { g.lean = (g.lean || 0) + 20 * p; g.spine = (g.spine || 0) + 12 * p; g.knL = [-0.26 * p, 0, 1]; },
    plank: function (g, p) { if (g.hip) g.hip = [g.hip[0], g.hip[1] - 0.14, g.hip[2]]; g.spine = (g.spine || 0) - 20; g.head = (g.head || 0) + 22; }
  };
  function hasBadForm(name) { return !!BAD_FAULT[name]; }
  function badPose(name, mv, p) {
    var g = mv.pose(p);
    var fn = BAD_FAULT[name];
    if (fn) {
      g = Object.assign({}, g);
      fn(g, p);
    }
    return g;
  }

  var api = { BONES: BONES, BONE_INDEX: BONE_INDEX, MOVES: M, solve: solve, blend: blend, toDualQuats: toDualQuats, repPhase: repPhase, hasBadForm: hasBadForm, badPose: badPose, SCALE: { male: 1, female: 0.888 },
    v: { add: add, sub: sub, mul: mul, dot: dot, cross: cross, norm: norm, len: len, qRot: qRot } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.IronPulseMotion = api;
})(typeof window !== 'undefined' ? window : globalThis);
