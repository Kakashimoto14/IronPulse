#!/usr/bin/env bash
# Fetches the on-device pose detector used by Body check into assets/www/vendor/vision.
# MediaPipe Tasks Vision and its two models are Apache 2.0. Every download is pinned by checksum.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="assets/www/vendor/vision"
PKG_URL="https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.35.tgz"
PKG_SHA="84597a25e13d123b5f4cbe768bb72e97a2c28c7a465f0ace287d8cbe5246bff0"
MODEL_URL="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"
MODEL_SHA="59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"
CUT_URL="https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite"
CUT_SHA="191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b"

if [ -f "$OUT/.done" ] && [ "$(cat "$OUT/.done")" = "$PKG_SHA $MODEL_SHA $CUT_SHA" ]; then exit 0; fi
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
curl -fsSL --retry 4 -o "$TMP/pkg.tgz" "$PKG_URL"
curl -fsSL --retry 4 -o "$TMP/pose.task" "$MODEL_URL"
curl -fsSL --retry 4 -o "$TMP/cut.tflite" "$CUT_URL"
echo "$PKG_SHA  $TMP/pkg.tgz" | sha256sum -c --quiet
echo "$MODEL_SHA  $TMP/pose.task" | sha256sum -c --quiet
echo "$CUT_SHA  $TMP/cut.tflite" | sha256sum -c --quiet
mkdir "$TMP/x" "$TMP/out" && tar xzf "$TMP/pkg.tgz" -C "$TMP/x"
cp "$TMP/x/package/LICENSE" "$TMP/out/" 2>/dev/null || true
# The package ships CommonJS; wrap it so a plain script tag can load it from file://
{ echo 'var Vision=(function(){var exports={},module={exports:exports};'; cat "$TMP/x/package/vision_bundle.cjs"; printf '\nreturn module.exports;})();\n'; } > "$TMP/out/vision_bundle.js"
cp "$TMP/x/package/wasm/vision_wasm_internal.js" "$TMP/x/package/wasm/vision_wasm_internal.wasm" "$TMP/out/"
cp "$TMP/pose.task" "$TMP/out/pose_landmarker_lite.task"
cp "$TMP/cut.tflite" "$TMP/out/selfie_segmenter.tflite"
echo "$PKG_SHA $MODEL_SHA $CUT_SHA" > "$TMP/out/.done"
rm -rf "$OUT"; mkdir -p "$(dirname "$OUT")"; cp -r "$TMP/out" "$OUT"
echo "Pose detector ready in $OUT"
