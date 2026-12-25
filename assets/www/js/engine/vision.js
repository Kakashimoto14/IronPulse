(function (root) {
  'use strict';
  /* Pose detection and body cut-out that run entirely on the phone (MediaPipe, Apache 2.0).
     No picture leaves the device. */
  var BASE = 'vendor/vision/', ready = null, pose = null, cut = null;

  // XMLHttpRequest instead of fetch: the app's pages live on file://, which fetch refuses
  function bytes(url) {
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer';
      x.onload = function () { if (x.response && x.response.byteLength) ok(new Uint8Array(x.response)); else no(new Error('missing ' + url)); };
      x.onerror = function () { no(new Error('missing ' + url)); }; x.send();
    });
  }
  function script(url) {
    return new Promise(function (ok, no) { if (root.Vision) return ok(); var s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = function () { no(new Error('missing ' + url)); }; document.head.appendChild(s); });
  }
  function load() {
    if (ready) return ready;
    ready = Promise.all([script(BASE + 'vision_bundle.js'), bytes(BASE + 'vision_wasm_internal.wasm'), bytes(BASE + 'pose_landmarker_lite.task'), bytes(BASE + 'selfie_segmenter.tflite')]).then(function (r) {
      var wasm = URL.createObjectURL(new Blob([r[1]], { type: 'application/wasm' })), files = { wasmLoaderPath: BASE + 'vision_wasm_internal.js', wasmBinaryPath: wasm };
      return root.Vision.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: r[2], delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1, minPoseDetectionConfidence: 0.5 }).then(function (p) {
        pose = p;
        return root.Vision.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetBuffer: r[3], delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
      }).then(function (c) { cut = c; URL.revokeObjectURL(wasm); });
    });
    ready.catch(function () { ready = null; });
    return ready;
  }
  function detect(source) {
    if (!pose) return null;
    var r = pose.detect(source); if (!r.landmarks || !r.landmarks.length) return null;
    return r.landmarks[0].map(function (p) { return { x: p.x, y: p.y, z: p.z, visibility: p.visibility }; });
  }
  /* Cuts the torso and thighs out of a still photo. Returns a list of { w, h, data, x, y, side } with each
     square's place in photo pixels. Three slightly different squares, so one bad edge gets outvoted. */
  function torso(photo, w, h, lm) {
    if (!cut || !lm) return null;
    var sy = (lm[11].y + lm[12].y) / 2 * h, hy = (lm[23].y + lm[24].y) / 2 * h, cx = (lm[23].x + lm[24].x + lm[11].x + lm[12].x) / 4 * w, t = hy - sy;
    return [1.85, 2, 2.2].map(function (k) { return square(photo, Math.round(t * k), cx, sy - t * 0.15 * k); }).filter(Boolean);
  }
  function square(photo, side, cx, top) {
    var x = Math.round(cx - side / 2), y = Math.round(top);
    var c = document.createElement('canvas'); c.width = c.height = 512; var g = c.getContext('2d');
    g.fillStyle = '#777'; g.fillRect(0, 0, 512, 512); g.drawImage(photo, x, y, side, side, 0, 0, 512, 512);
    var out = null;
    cut.segment(c, function (r) { var ms = r.confidenceMasks, m = ms && ms[ms.length - 1]; if (m) out = { w: m.width, h: m.height, data: new Float32Array(m.getAsFloat32Array()), x: x, y: y, side: side }; });
    return out;
  }
  function close() { [pose, cut].forEach(function (t) { if (t) t.close(); }); pose = cut = ready = null; }
  root.IronPulseVision = { load: load, detect: detect, torso: torso, close: close };
})(window);
