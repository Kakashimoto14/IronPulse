(function (root) {
  'use strict';

  var INK = '#F6F4F0';
  var INK_SOFT = '#969DA7';
  var GRID = '#23272C';
  var SURFACE = '#121417';
  var FONT = "Barlow, Roboto, sans-serif";

  function niceNumber(v) {
    return Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);
  }

  // Round tick spacing (1, 2, 2.5, 5 x 10^n) so the axis reads 80, 90, 100 and not 81.7, 88.3
  function tickStep(range) {
    var raw = range / 3;
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) {
      if (steps[i] * mag >= raw) return steps[i] * mag;
    }
    return 10 * mag;
  }

  function drawLineChart(canvas, points, opts) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(3, root.devicePixelRatio || 1);
    var rect = canvas.getBoundingClientRect();
    var W = rect.width || 320;
    var H = rect.height || 168;
    var accent = (opts && opts.color) || '#E8412C';
    var unit = (opts && opts.unit) || '';
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.onpointerdown = canvas.onpointermove = canvas.onpointerleave = null;

    if (!points || points.length === 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = INK_SOFT;
      ctx.font = '500 14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((opts && opts.emptyText) || 'Log a session to see the trend', W * 0.5, H * 0.5);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', (opts && opts.emptyText) || 'No data yet');
      return;
    }

    var vals = points.map(function (p) { return Number(p.value) || 0; });
    var minV = Math.min.apply(null, vals);
    var maxV = Math.max.apply(null, vals);
    if (maxV - minV < 2) { minV = Math.max(0, minV - 1); maxV += 1; }
    var step = tickStep(maxV - minV);
    minV = Math.max(0, Math.floor(minV / step) * step);
    maxV = Math.ceil(maxV / step) * step;

    var padL = 38, padR = 16, padT = 30, padB = 26;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;
    var last = points.length - 1;

    function xFor(i) { return last === 0 ? padL + plotW * 0.5 : padL + (i / last) * plotW; }
    function yFor(v) { return padT + plotH - ((v - minV) / (maxV - minV)) * plotH; }

    function paint(focus) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      ctx.lineWidth = 1;
      ctx.font = '500 11px ' + FONT;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      for (var t = minV; t <= maxV + step * 0.01; t += step) {
        var gy = Math.round(yFor(t)) + 0.5;
        ctx.strokeStyle = GRID;
        ctx.beginPath();
        ctx.moveTo(padL, gy);
        ctx.lineTo(W - padR, gy);
        ctx.stroke();
        ctx.fillStyle = INK_SOFT;
        ctx.fillText(niceNumber(t), padL - 8, gy);
      }

      ctx.beginPath();
      points.forEach(function (p, i) {
        if (i === 0) ctx.moveTo(xFor(i), yFor(vals[i]));
        else ctx.lineTo(xFor(i), yFor(vals[i]));
      });
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      if (focus !== last) {
        ctx.strokeStyle = '#4A5058';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(xFor(focus), padT);
        ctx.lineTo(xFor(focus), padT + plotH);
        ctx.stroke();
      }

      // The selected point (the latest one until the chart is touched) carries the only label
      var fx = xFor(focus), fy = yFor(vals[focus]);
      ctx.beginPath();
      ctx.arc(fx, fy, 5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = SURFACE;
      ctx.stroke();

      var text = niceNumber(vals[focus]) + (unit ? ' ' + unit : '') + '  ' + points[focus].label;
      ctx.font = '600 13px ' + FONT;
      var tw = ctx.measureText(text).width;
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      ctx.fillText(text, Math.max(padL, Math.min(W - padR - tw, fx - tw / 2)), 13);

      ctx.fillStyle = INK_SOFT;
      ctx.font = '500 11px ' + FONT;
      ctx.fillText(points[0].label, padL, H - 10);
      if (last > 0) {
        ctx.textAlign = 'right';
        ctx.fillText(points[last].label, W - padR, H - 10);
      }
    }

    paint(last);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', points.length + ' entries, from ' + niceNumber(vals[0]) + ' to ' + niceNumber(vals[last]) + ' ' + unit);

    function select(e) {
      var x = e.clientX - canvas.getBoundingClientRect().left;
      paint(Math.max(0, Math.min(last, Math.round(((x - padL) / plotW) * last))));
    }
    if (last > 0) {
      canvas.onpointerdown = select;
      canvas.onpointermove = select;
      canvas.onpointerleave = function () { paint(last); };
    }
  }

  root.IronPulseCharts = { drawLineChart: drawLineChart };
})(typeof window !== 'undefined' ? window : globalThis);
