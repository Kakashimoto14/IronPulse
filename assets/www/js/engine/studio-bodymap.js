(function (root) {
  'use strict';

  // Pixel-calibrated anatomical muscle hit & glow ellipses on 360x857 Studio HD Front/Back plates
  // Coordinates are normalized [cx, cy, rx, ry, rotDeg] relative to each 360x857 figure image
  var ZONES = {
    male: {
      front: [
        { id: 'traps',          e: [[0.39, 0.175, 0.055, 0.025, -24], [0.61, 0.175, 0.055, 0.025, 24]] },
        { id: 'upper_chest',    e: [[0.40, 0.222, 0.088, 0.026, -8],  [0.60, 0.222, 0.088, 0.026, 8]] },
        { id: 'mid_chest',      e: [[0.40, 0.258, 0.092, 0.032, 4],   [0.60, 0.258, 0.092, 0.032, -4]] },
        { id: 'front_delts',    e: [[0.27, 0.228, 0.044, 0.042, 12],  [0.73, 0.228, 0.044, 0.042, -12]] },
        { id: 'side_delts',     e: [[0.225, 0.236, 0.036, 0.048, 10], [0.775, 0.236, 0.036, 0.048, -10]] },
        { id: 'biceps',         e: [[0.215, 0.315, 0.044, 0.055, 8],  [0.785, 0.315, 0.044, 0.055, -8]] },
        { id: 'brachioradialis',e: [[0.172, 0.405, 0.038, 0.055, 12], [0.828, 0.405, 0.038, 0.055, -12]] },
        { id: 'wrist_flexors',  e: [[0.145, 0.452, 0.032, 0.042, 10], [0.855, 0.452, 0.032, 0.042, -10]] },
        { id: 'abs',            e: [[0.455, 0.345, 0.042, 0.085, 0],  [0.545, 0.345, 0.042, 0.085, 0]] },
        { id: 'obliques',       e: [[0.355, 0.360, 0.044, 0.072, 8],  [0.645, 0.360, 0.044, 0.072, -8]] },
        { id: 'quads',          e: [[0.385, 0.650, 0.078, 0.085, -4], [0.615, 0.650, 0.078, 0.085, 4]] },
        { id: 'calves',         e: [[0.345, 0.825, 0.046, 0.078, 4],  [0.655, 0.825, 0.046, 0.078, -4]] }
      ],
      back: [
        { id: 'traps',          e: [[0.50, 0.210, 0.135, 0.062, 0]] },
        { id: 'rear_delts',     e: [[0.24, 0.232, 0.055, 0.046, -15], [0.76, 0.232, 0.055, 0.046, 15]] },
        { id: 'rhomboids',      e: [[0.50, 0.278, 0.095, 0.052, 0]] },
        { id: 'lats',           e: [[0.35, 0.312, 0.075, 0.075, -18], [0.65, 0.312, 0.075, 0.075, 18]] },
        { id: 'lower_back',     e: [[0.50, 0.382, 0.092, 0.048, 0]] },
        { id: 'triceps',        e: [[0.205, 0.320, 0.048, 0.060, 12], [0.795, 0.320, 0.048, 0.060, -12]] },
        { id: 'pronators',      e: [[0.160, 0.415, 0.036, 0.055, 12], [0.840, 0.415, 0.036, 0.055, -12]] },
        { id: 'glutes',         e: [[0.415, 0.515, 0.085, 0.064, 0],  [0.585, 0.515, 0.085, 0.064, 0]] },
        { id: 'hamstrings',     e: [[0.395, 0.650, 0.070, 0.078, 0],  [0.605, 0.650, 0.070, 0.078, 0]] },
        { id: 'calves',         e: [[0.370, 0.810, 0.056, 0.076, 4],  [0.630, 0.810, 0.056, 0.076, -4]] }
      ]
    },
    female: {
      front: [
        { id: 'traps',          e: [[0.42, 0.175, 0.046, 0.022, -22], [0.58, 0.175, 0.046, 0.022, 22]] },
        { id: 'upper_chest',    e: [[0.42, 0.228, 0.072, 0.024, -6],  [0.58, 0.228, 0.072, 0.024, 6]] },
        { id: 'mid_chest',      e: [[0.42, 0.268, 0.076, 0.034, 0],   [0.58, 0.268, 0.076, 0.034, 0]] },
        { id: 'front_delts',    e: [[0.31, 0.224, 0.036, 0.036, 10],  [0.69, 0.224, 0.036, 0.036, -10]] },
        { id: 'side_delts',     e: [[0.275, 0.232, 0.030, 0.040, 10], [0.725, 0.232, 0.030, 0.040, -10]] },
        { id: 'biceps',         e: [[0.245, 0.318, 0.034, 0.050, 12], [0.755, 0.318, 0.034, 0.050, -12]] },
        { id: 'brachioradialis',e: [[0.195, 0.405, 0.030, 0.050, 14], [0.805, 0.405, 0.030, 0.050, -14]] },
        { id: 'wrist_flexors',  e: [[0.165, 0.452, 0.026, 0.038, 12], [0.835, 0.452, 0.026, 0.038, -12]] },
        { id: 'abs',            e: [[0.50, 0.362, 0.068, 0.068, 0]] },
        { id: 'obliques',       e: [[0.395, 0.372, 0.036, 0.062, 8],  [0.605, 0.372, 0.036, 0.062, -8]] },
        { id: 'quads',          e: [[0.405, 0.640, 0.072, 0.095, -4], [0.595, 0.640, 0.072, 0.095, 4]] },
        { id: 'calves',         e: [[0.380, 0.822, 0.042, 0.075, 3],  [0.620, 0.822, 0.042, 0.075, -3]] }
      ],
      back: [
        { id: 'traps',          e: [[0.50, 0.205, 0.112, 0.052, 0]] },
        { id: 'rear_delts',     e: [[0.29, 0.228, 0.045, 0.040, -12], [0.71, 0.228, 0.045, 0.040, 12]] },
        { id: 'rhomboids',      e: [[0.50, 0.275, 0.080, 0.048, 0]] },
        { id: 'lats',           e: [[0.385, 0.320, 0.058, 0.064, -14],[0.615, 0.320, 0.058, 0.064, 14]] },
        { id: 'lower_back',     e: [[0.50, 0.385, 0.076, 0.045, 0]] },
        { id: 'triceps',        e: [[0.240, 0.320, 0.038, 0.054, 14], [0.760, 0.320, 0.038, 0.054, -14]] },
        { id: 'pronators',      e: [[0.190, 0.415, 0.030, 0.050, 14], [0.810, 0.415, 0.030, 0.050, -14]] },
        { id: 'glutes',         e: [[0.412, 0.502, 0.088, 0.065, 0],  [0.588, 0.502, 0.088, 0.065, 0]] },
        { id: 'hamstrings',     e: [[0.405, 0.640, 0.066, 0.088, 0],  [0.595, 0.640, 0.066, 0.088, 0]] },
        { id: 'calves',         e: [[0.385, 0.810, 0.048, 0.075, 3],  [0.615, 0.810, 0.048, 0.075, -3]] }
      ]
    }
  };

  function getZoneColor(mId, fatigueMap, selectedMuscle) {
    if (selectedMuscle && selectedMuscle !== 'all' && selectedMuscle === mId) {
      return { fill: 'rgba(232, 65, 44, 0.66)', stroke: 'rgba(255, 120, 100, 0.92)', glow: 14 };
    }
    var val = Number((fatigueMap && fatigueMap[mId]) || 0);
    if (val >= 65) return { fill: 'rgba(232, 65, 44, 0.56)', stroke: 'rgba(255, 110, 95, 0.78)', glow: 10 };
    if (val >= 30) return { fill: 'rgba(245, 158, 11, 0.48)', stroke: 'rgba(252, 211, 77, 0.72)', glow: 8 };
    if (val > 0)   return { fill: 'rgba(16, 185, 129, 0.40)', stroke: 'rgba(110, 231, 183, 0.62)', glow: 6 };
    return null;
  }

  function buildStudioHtml(prefix, sex) {
    var s = sex === 'female' ? 'female' : 'male';
    return '<div class="studio-hd-grid">' +
      '<div class="studio-hd-card" data-' + prefix + '-side="front">' +
        '<img src="img/studio-' + s + '-front.jpg" alt="Front View" draggable="false" />' +
        '<svg class="studio-hd-svg" viewBox="0 0 100 238" preserveAspectRatio="none" id="' + prefix + '-svg-front"></svg>' +
        '<div class="studio-hd-lbl">FRONT</div>' +
      '</div>' +
      '<div class="studio-hd-card" data-' + prefix + '-side="back">' +
        '<img src="img/studio-' + s + '-back.jpg" alt="Back View" draggable="false" />' +
        '<svg class="studio-hd-svg" viewBox="0 0 100 238" preserveAspectRatio="none" id="' + prefix + '-svg-back"></svg>' +
        '<div class="studio-hd-lbl">BACK</div>' +
      '</div>' +
    '</div>';
  }

  function renderStudioOverlays(prefix, sex, fatigueMap, selectedMuscle, onPick) {
    var s = sex === 'female' ? 'female' : 'male';
    ['front', 'back'].forEach(function (side) {
      var svg = document.getElementById(prefix + '-svg-' + side);
      if (!svg) return;
      var zones = (ZONES[s] && ZONES[s][side]) || [];
      var defs = '<defs><filter id="' + prefix + '-gl-' + side + '" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
      var shapes = zones.map(function (z) {
        var style = getZoneColor(z.id, fatigueMap, selectedMuscle);
        return z.e.map(function (el) {
          var cx = (el[0] * 100).toFixed(2);
          var cy = (el[1] * 238).toFixed(2);
          var rx = (el[2] * 100).toFixed(2);
          var ry = (el[3] * 238).toFixed(2);
          var rot = el[4] || 0;
          var tr = rot ? ' transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')"' : '';
          var fill = style ? style.fill : 'rgba(255,255,255,0.001)';
          var stroke = style ? style.stroke : 'none';
          var sw = style ? '0.9' : '0';
          var filt = style ? ' filter="url(#' + prefix + '-gl-' + side + ')"' : '';
          return '<ellipse data-sm="' + z.id + '" cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '"' + tr +
            ' fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filt + ' style="cursor:pointer;" />';
        }).join('');
      }).join('');
      svg.innerHTML = defs + shapes;

      svg.querySelectorAll('[data-sm]').forEach(function (node) {
        node.onclick = function (e) {
          e.stopPropagation();
          if (onPick) onPick(node.getAttribute('data-sm'));
        };
      });
    });
  }

  root.IronPulseStudioMap = {
    buildStudioHtml: buildStudioHtml,
    renderStudioOverlays: renderStudioOverlays,
    ZONES: ZONES
  };
})(typeof window !== 'undefined' ? window : globalThis);
