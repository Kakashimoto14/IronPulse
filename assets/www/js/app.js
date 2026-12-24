(function (root) {
  'use strict';

  var Data = root.IronPulseData;
  var Prog = root.IronPulseProgression;
  var Builder = root.IronPulseProgram;
  var Rig = root.IronPulseRig;
  var BodyMap = root.IronPulseBodyMap;
  var Charts = root.IronPulseCharts;
  var FX = root.IronPulseFX;
  var selectedChartEx = '';
  var selectedMetricKey = 'weightKg';
  var DB = root.IronPulseDB;
  var Sample = root.IronPulseSample;
  var Updater = root.IronPulseUpdater;
  var Native = DB.Native;
  var updateModalOpen = false;

  var state = DB.loadState();
  var currentTab = 'today';
  var tutorSearch = '';
  var tutorMuscleFilter = 'all';
  var tutorEquipFilter = 'all';
  var activeLoops = [];
  var explorerViewMode = 'studio'; // 'studio' (HD Front+Back Porcelain) | '3d' (360 WebGL Morphing)
  var restTimerInterval = null;
  var sessionClockInterval = null;
  var activeWorkoutExerciseIdx = 0;
  var obStep = 1;
  var obDraft = null;
  var modalOpen = false;
  var victoryOpen = false;
  var onboardingOpen = false;
  var welcomeOpen = false;
  var hero = null; // { canvas, loop, exerciseId } - survives Today re-renders so the 3D view never flashes

  function stopAllLoops() {
    while (activeLoops.length > 0) {
      var lp = activeLoops.pop();
      if (lp && lp.stop) lp.stop();
    }
  }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function unitLabel() {
    return state.profile.unit === 'lb' ? 'lb' : 'kg';
  }

  function displayWeight(kg) {
    var v = Number(kg) || 0;
    if (state.profile.unit === 'lb') return Math.round(v * 2.20462 * 2) / 2;
    return v;
  }

  function toKg(val) {
    var v = Number(val) || 0;
    if (state.profile.unit === 'lb') return Math.round((v / 2.20462) * 4) / 4;
    return v;
  }

  function fmtNumber(n) {
    return Math.round(Number(n) || 0).toLocaleString('en-US');
  }

  function shortDate(value) {
    // Date-only strings are local calendar days; parsing them directly would shift them by the time zone
    var d = typeof value === 'string' ? new Date(value + 'T00:00:00') : new Date(value || Date.now());
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function titleCase(str) {
    return String(str || '').toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); });
  }

  var PHASE_LABELS = {
    'ECCENTRIC': 'Lower',
    'PEAK TENSION': 'Pause',
    'DRIVE / LOCKOUT': 'Lift',
    'RESET / BRACE': 'Reset'
  };
  function phaseLabel(phase) { return PHASE_LABELS[phase] || titleCase(phase); }

  function removeLoop(loop) {
    var idx = activeLoops.indexOf(loop);
    if (idx !== -1) activeLoops.splice(idx, 1);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }


  function buildPhysiqueStripHtml(prefix) {
    var curPhys = (root.IronPulse3D && root.IronPulse3D.getGlobalPhysique()) || state.profile.discipline || 'aesthetics';
    var morphs = (root.IronPulse3D && root.IronPulse3D.PHYSIQUE_MORPHS) || {};
    var order = ['aesthetics', 'strength', 'mass', 'armwrestling', 'calisthenics', 'athletic', 'combat', 'powerbuilding'];
    return '<div class="physique-strip" id="' + prefix + '-physique-strip">' +
      order.map(function (k) {
        var m = morphs[k] || { short: k };
        var isActive = curPhys === k;
        var isPlan = state.profile.discipline === k;
        return '<button type="button" class="physique-chip btn-tactile ' + (isActive ? 'active' : '') + '" data-' + prefix + '-phys="' + k + '">' +
          (isPlan ? '<span class="physique-dot"></span>' : '') + esc(m.short || m.label) +
        '</button>';
      }).join('') +
    '</div>';
  }

  function build3DExplorerHtml(prefix) {
    var stMode = (root.IronPulse3D && root.IronPulse3D.getGlobalStyle()) || 'porcelain';
    var bgMode = (root.IronPulse3D && root.IronPulse3D.getGlobalBackdrop()) || 'dark';
    var modeBar =
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
        '<div class="explorer-mode-bar">' +
          '<button type="button" class="explorer-mode-btn ' + (explorerViewMode === 'studio' ? 'active' : '') + '" data-' + prefix + '-expmode="studio">Muscle map</button>' +
          '<button type="button" class="explorer-mode-btn ' + (explorerViewMode === '3d' ? 'active' : '') + '" data-' + prefix + '-expmode="3d">3D figure</button>' +
        '</div>' +
        '<span style="font-size:13px;color:var(--ink-slate);">' + (explorerViewMode === 'studio' ? 'Front and back' : 'Drag to turn') + '</span>' +
      '</div>';

    var bodyHtml = '';
    if (explorerViewMode === 'studio' && root.IronPulseStudioMap) {
      bodyHtml = root.IronPulseStudioMap.buildStudioHtml(prefix, state.profile.sex);
    } else {
      bodyHtml = '<div class="explorer-3d-stage ' + (bgMode === 'light' ? 'studio-light' : '') + '">' +
        '<canvas id="' + prefix + '-3d-canvas"></canvas>' +
        '<button type="button" class="cam-pill" data-' + prefix + '-bg style="position:absolute;top:10px;right:10px;background:rgba(6,7,9,0.76);color:#F6F4F0;border:1px solid rgba(235,224,212,0.14);">' + (bgMode === 'light' ? 'Dark' : 'Light') + '</button>' +
        '<div class="cam-bar-3d">' +
          '<div class="cam-pill-group">' +
            '<button type="button" class="cam-pill active" data-' + prefix + '-cam="0">Front</button>' +
            '<button type="button" class="cam-pill" data-' + prefix + '-cam="34">3/4</button>' +
            '<button type="button" class="cam-pill" data-' + prefix + '-cam="180">Back</button>' +
          '</div>' +
          '<div class="cam-pill-group">' +
            '<button type="button" class="cam-pill ' + (stMode === 'porcelain' ? 'active' : '') + '" data-' + prefix + '-style="porcelain">Porcelain</button>' +
            '<button type="button" class="cam-pill ' + (stMode === 'clay' ? 'active' : '') + '" data-' + prefix + '-style="clay">Clay</button>' +
            '<button type="button" class="cam-pill ' + (stMode === 'athlete' ? 'active' : '') + '" data-' + prefix + '-style="athlete">Skin</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      buildPhysiqueStripHtml(prefix);
    }
    return '<div id="' + prefix + '-explorer-slot">' + modeBar + bodyHtml + '</div>';
  }

  var explorerScene = null;
  function mount3DExplorer(prefix, fatigue, selectedMuscleOrFn, onPick) {
    function getSel() {
      return typeof selectedMuscleOrFn === 'function' ? selectedMuscleOrFn() : selectedMuscleOrFn;
    }

    // Wire Studio HD <-> 3D Orbit switcher without leaving tab
    document.querySelectorAll('[data-' + prefix + '-expmode]').forEach(function (btn) {
      btn.onclick = function () {
        var nextMode = btn.getAttribute('data-' + prefix + '-expmode');
        if (nextMode === explorerViewMode) return;
        explorerViewMode = nextMode;
        Native.vibrateLight();
        if (explorerScene) { removeLoop(explorerScene); explorerScene.stop(); explorerScene = null; }
        var slot = document.getElementById(prefix + '-explorer-slot');
        if (slot) {
          slot.outerHTML = build3DExplorerHtml(prefix);
          mount3DExplorer(prefix, fatigue, selectedMuscleOrFn, onPick);
        }
      };
    });

    if (explorerViewMode === 'studio' && root.IronPulseStudioMap) {
      var paintMap = function () {
        root.IronPulseStudioMap.renderStudioOverlays(prefix, state.profile.sex, fatigue, getSel(), function (mId) {
          Native.vibrateLight();
          if (onPick) onPick(mId);
          paintMap(); // no-op when the pick moved to another tab
        });
      };
      paintMap();
      return;
    }

    var cv = document.getElementById(prefix + '-3d-canvas');
    if (!cv || !root.IronPulse3D) return;
    var scene = root.IronPulse3D.create3DScene(cv, {
      mode: 'explorer',
      initialYaw: 0,
      initialPitch: 2,
      initialDist: 3.48,
      targetY: 0.90,
      getConfig: function () {
        return {
          sex: state.profile.sex,
          physique: root.IronPulse3D.getGlobalPhysique() || state.profile.discipline,
          fatigueMap: fatigue,
          selectedMuscle: getSel()
        };
      },
      onPickMuscle: function (mId) {
        Native.vibrateLight();
        if (onPick) onPick(mId);
      }
    });
    if (scene) {
      explorerScene = scene;
      activeLoops.push(scene);
      document.querySelectorAll('[data-' + prefix + '-cam]').forEach(function (btn) {
        btn.onclick = function () {
          document.querySelectorAll('[data-' + prefix + '-cam]').forEach(function (x) { x.classList.remove('active'); });
          btn.classList.add('active');
          scene.setCameraAngle(Number(btn.getAttribute('data-' + prefix + '-cam')), 2);
          Native.vibrateLight();
        };
      });
      document.querySelectorAll('[data-' + prefix + '-style]').forEach(function (btn) {
        btn.onclick = function () {
          document.querySelectorAll('[data-' + prefix + '-style]').forEach(function (x) { x.classList.remove('active'); });
          btn.classList.add('active');
          root.IronPulse3D.setGlobalStyle(btn.getAttribute('data-' + prefix + '-style'));
          Native.vibrateLight();
        };
      });
      document.querySelectorAll('[data-' + prefix + '-phys]').forEach(function (btn) {
        btn.onclick = function () {
          document.querySelectorAll('[data-' + prefix + '-phys]').forEach(function (x) { x.classList.remove('active'); });
          btn.classList.add('active');
          root.IronPulse3D.setGlobalPhysique(btn.getAttribute('data-' + prefix + '-phys'));
          Native.vibrateLight();
        };
      });
      var bgBtn = document.querySelector('[data-' + prefix + '-bg]');
      if (bgBtn) {
        bgBtn.onclick = function () {
          var nextBg = root.IronPulse3D.getGlobalBackdrop() === 'light' ? 'dark' : 'light';
          root.IronPulse3D.setGlobalBackdrop(nextBg);
          bgBtn.textContent = nextBg === 'light' ? 'Dark' : 'Light';
          Native.vibrateLight();
        };
      }
    }
  }

  function syncTopBar() {
    var disc = Data.DISCIPLINES[state.profile.discipline] || Data.DISCIPLINES.strength;
    var split = (Builder.SPLIT_STYLES && Builder.SPLIT_STYLES[state.profile.splitStyle || 'auto']) || { short: 'Smart' };
    var sub = document.getElementById('top-discipline-label');
    if (sub) sub.textContent = disc.name + ', ' + state.profile.daysPerWeek + ' days a week';
    if (root.IronPulse3D && root.IronPulse3D.setGlobalPhysique) {
      root.IronPulse3D.setGlobalPhysique(state.profile.discipline || 'aesthetics');
    }
    var mBtn = document.getElementById('btn-model-male');
    var fBtn = document.getElementById('btn-model-female');
    if (mBtn && fBtn) {
      mBtn.classList.toggle('active', state.profile.sex !== 'female');
      fBtn.classList.toggle('active', state.profile.sex === 'female');
    }
  }

  function syncWidgetSnapshot() {
    if (state.isSample) return; // never put sample data on the phone's home screen
    if (!state.program || !state.program.days || state.program.days.length === 0) return;
    var dayIdx = Math.min(state.selectedDayIndex || 0, state.program.days.length - 1);
    var day = state.program.days[dayIdx];
    var disc = Data.DISCIPLINES[state.profile.discipline] || Data.DISCIPLINES.strength;
    var fatigue = Prog.computeMuscleFatigue(state.sessions, Data.EXERCISE_MAP, Date.now(), state.profile.recoveryMode);
    var avgFat = Object.keys(fatigue).length
      ? Math.round(Object.keys(fatigue).reduce(function (a, k) { return a + fatigue[k]; }, 0) / Object.keys(fatigue).length)
      : 0;
    var readiness = Math.max(40, 100 - Math.round(avgFat * 0.6));
    Native.updateWidget(
      day.title,
      day.focus + ' • ' + day.exercises.length + ' lifts',
      disc.short,
      readiness + '%',
      state.sessions.length + ' DONE'
    );
  }

  function setModelSex(sex) {
    state.profile.sex = sex === 'female' ? 'female' : 'male';
    DB.saveState(state);
    Native.vibrateLight();
    syncTopBar();
    if (state.activeWorkout) renderActiveWorkoutBody();
    else renderTab(currentTab, true);
  }

  // ============================================================
  // 0. WELCOME SCREEN & SAMPLE ATHLETE
  // ============================================================
  var WELCOME_LIFTS = ['barbell_squat', 'conventional_deadlift', 'barbell_ohp', 'incline_db_curl'];

  function openWelcome() {
    stopAllLoops();
    welcomeOpen = true;
    document.getElementById('welcome-overlay').classList.add('open');
    var nameEl = document.getElementById('welcome-lift-name');
    var muscleEl = document.getElementById('welcome-lift-muscle');
    var idx = 0;
    var reps = 0;
    var lastU = 0;

    function current() { return Data.EXERCISE_MAP[WELCOME_LIFTS[idx]]; }
    function label() {
      nameEl.textContent = current().name;
      muscleEl.textContent = (Data.MUSCLES[current().primary[0]] || {}).name || '';
    }
    label();
    activeLoops.push(Rig.createTutorLoop(document.getElementById('welcome-canvas'), function () {
      return { exercise: current(), sex: 'male', physique: 'powerbuilding', opts: { showHud: false } };
    }, function (frame, u) {
      // Two reps of each lift, switching between reps so the figure never jumps mid-movement
      if (u < lastU && ++reps % 2 === 0) {
        idx = (idx + 1) % WELCOME_LIFTS.length;
        label();
      }
      lastU = u;
    }, { showcase: true, distScale: root.innerHeight < 700 ? 1.3 : 1.02 }));
  }

  function closeWelcome() {
    welcomeOpen = false;
    stopAllLoops();
    document.getElementById('welcome-overlay').classList.remove('open');
  }

  function closeOnboarding() {
    onboardingOpen = false;
    stopAllLoops();
    document.getElementById('onboarding-overlay').classList.remove('open');
  }

  // The sample athlete replaces the in-memory state only. DB.saveState ignores it,
  // so whatever the user has logged stays untouched in storage.
  function enterSample() {
    if (!state.isSample) DB.saveState(state);
    state = Sample.buildSampleState(DB.DEFAULT_STATE, Date.now());
    selectedChartEx = '';
    closeWelcome();
    closeOnboarding();
    syncSampleBar();
    syncTopBar();
    renderTab('today', true);
  }

  function exitSample() {
    if (document.getElementById('active-overlay').classList.contains('open')) closeActiveOverlay(true);
    state = DB.loadState();
    selectedChartEx = '';
    syncSampleBar();
    syncTopBar();
    if (state.onboarded) renderTab('today', true);
    else openWelcome();
  }

  function syncSampleBar() {
    document.getElementById('sample-bar').classList.toggle('on', !!state.isSample);
    if (state.isSample) {
      document.getElementById('btn-leave-sample').textContent = DB.loadState().onboarded ? 'Back to my data' : 'Build my plan';
    }
  }

  document.getElementById('btn-welcome-start').onclick = function () {
    Native.vibrateLight();
    openOnboarding(false);
  };
  document.getElementById('btn-welcome-sample').onclick = function () {
    Native.vibrateLight();
    enterSample();
  };
  document.getElementById('btn-leave-sample').onclick = function () {
    Native.vibrateLight();
    exitSample();
    if (!state.onboarded) openOnboarding(false);
  };

  // ============================================================
  // 1. FIRST-RUN 6-STEP ATHLETE CALIBRATION ONBOARDING
  // ============================================================
  function openOnboarding(isRecalibrate) {
    if (state.isSample) state = DB.loadState();
    syncSampleBar();
    closeWelcome();
    onboardingOpen = true;
    obStep = 1;
    obDraft = JSON.parse(JSON.stringify(state.profile));
    if (!isRecalibrate && (!obDraft.name || obDraft.name === 'Athlete')) {
      obDraft.name = '';
    }
    var el = document.getElementById('onboarding-overlay');
    el.classList.add('open');
    renderOnboardingStep();
  }

  function renderOnboardingStep() {
    stopAllLoops();
    var titles = [
      '',
      'About you',
      'Your goal',
      'Experience',
      'Equipment',
      'Schedule',
      'Joints to protect'
    ];
    document.getElementById('ob-step-kicker').textContent = 'Step ' + obStep + ' of 6';
    document.getElementById('ob-step-title').textContent = titles[obStep];
    var bar = document.getElementById('ob-step-bar');
    bar.innerHTML = '';
    for (var i = 1; i <= 6; i++) {
      var seg = document.createElement('div');
      seg.className = 'ob-step-seg' + (i < obStep ? ' done' : i === obStep ? ' current' : '');
      bar.appendChild(seg);
    }

    document.getElementById('ob-back').style.visibility = 'visible';
    document.getElementById('ob-next').textContent = obStep === 6 ? 'Build my plan' : 'Continue';

    var box = document.getElementById('ob-content');
    box.className = 'ob-content view-enter';

    if (obStep === 1) {
      box.innerHTML =
        '<div class="tutor-stage" style="margin-bottom:14px;">' +
          '<div class="tutor-canvas-wrap" style="aspect-ratio:16/10;"><canvas id="ob-preview-canvas"></canvas>' +
          '<div class="stage-hud-top">' +
            '<span class="stage-hud-chip">Your 3D coach</span>' +
          '</div></div>' +
        '</div>' +
        '<div class="option-grid" style="margin-bottom:14px;">' +
          '<button type="button" class="option-card btn-tactile ' + (obDraft.sex === 'male' ? 'selected' : '') + '" data-ob-sex="male">' +
            '<div class="option-card-title">Male</div><div class="option-card-sub">Male figure and strength levels</div>' +
          '</button>' +
          '<button type="button" class="option-card btn-tactile ' + (obDraft.sex === 'female' ? 'selected' : '') + '" data-ob-sex="female">' +
            '<div class="option-card-title">Female</div><div class="option-card-sub">Female figure and strength levels</div>' +
          '</button>' +
        '</div>' +
        '<label class="field-label">Your name</label>' +
        '<input id="ob-name" class="iron-input" type="text" placeholder="e.g. Aaron" value="' + esc(obDraft.name) + '" />' +
        '<div class="form-grid-2">' +
          '<div><label class="field-label">Age</label><input id="ob-age" class="iron-input mono" type="number" min="13" max="85" value="' + esc(obDraft.age) + '" /></div>' +
          '<div><label class="field-label">Units</label><div class="option-grid" style="gap:6px;">' +
            '<button type="button" class="btn btn-sm btn-tactile ' + (obDraft.unit === 'kg' ? 'btn-primary' : 'btn-secondary') + '" data-ob-unit="kg">kg</button>' +
            '<button type="button" class="btn btn-sm btn-tactile ' + (obDraft.unit === 'lb' ? 'btn-primary' : 'btn-secondary') + '" data-ob-unit="lb">lb</button>' +
          '</div></div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div><label class="field-label">Height (cm)</label><input id="ob-height" class="iron-input mono" type="number" min="120" max="230" value="' + esc(obDraft.heightCm) + '" /></div>' +
          '<div><label class="field-label" for="ob-weight">Bodyweight (' + obDraft.unit + ')</label><input id="ob-weight" class="iron-input mono" type="number" inputmode="decimal" value="' + (obDraft.unit === 'lb' ? Math.round(obDraft.weightKg * 2.20462) : esc(obDraft.weightKg)) + '" /></div>' +
        '</div>';

      // Start live animated preview canvas
      var cv = document.getElementById('ob-preview-canvas');
      var previewEx = Data.EXERCISE_MAP.barbell_ohp;
      var lp = Rig.createTutorLoop(cv, function () {
        return { exercise: previewEx, sex: obDraft.sex, opts: { showVectors: true } };
      });
      activeLoops.push(lp);

      box.querySelectorAll('[data-ob-sex]').forEach(function (btn) {
        btn.onclick = function () {
          captureStep1Inputs();
          obDraft.sex = btn.getAttribute('data-ob-sex');
          Native.vibrateLight();
          renderOnboardingStep();
        };
      });
      box.querySelectorAll('[data-ob-unit]').forEach(function (btn) {
        btn.onclick = function () {
          captureStep1Inputs();
          obDraft.unit = btn.getAttribute('data-ob-unit');
          Native.vibrateLight();
          renderOnboardingStep();
        };
      });
    } else if (obStep === 2) {
      var html2 = '<div class="h-kicker" style="margin-bottom:12px;font-size:14px;">Pick the one that matters most. You can change it later.</div><div class="option-grid">';
      Object.keys(Data.DISCIPLINES).forEach(function (k) {
        var d = Data.DISCIPLINES[k];
        html2 += '<button type="button" class="option-card btn-tactile ' + (obDraft.discipline === d.id ? 'selected' : '') + '" data-ob-disc="' + d.id + '">' +
          '<div class="option-card-title">' + esc(d.name) + '</div>' +
          '<div class="option-card-sub">' + esc(d.tagline) + '</div>' +
          '<div class="mono" style="font-size:13px;color:var(--ink-chalk);margin-top:6px;">' + d.repRange[0] + ' to ' + d.repRange[1] + ' reps' + '</div>' +
        '</button>';
      });
      html2 += '</div>';
      box.innerHTML = html2;
      box.querySelectorAll('[data-ob-disc]').forEach(function (btn) {
        btn.onclick = function () {
          obDraft.discipline = btn.getAttribute('data-ob-disc');
          Native.vibrateLight();
          renderOnboardingStep();
        };
      });
    } else if (obStep === 3) {
      var exps = [
        { id: 'beginner', title: 'Beginner (under 6 months)', sub: '3 sets on the big lifts, with extra help on technique.' },
        { id: 'intermediate', title: 'Intermediate (6 to 24 months)', sub: '4 sets on the big lifts, adding reps first and then weight.' },
        { id: 'advanced', title: 'Advanced (2 years or more)', sub: 'More weekly sets, closer effort tracking and deload reminders.' }
      ];
      box.innerHTML = '<div class="option-grid single">' + exps.map(function (e) {
        return '<button type="button" class="option-card btn-tactile ' + (obDraft.experience === e.id ? 'selected' : '') + '" data-ob-exp="' + e.id + '">' +
          '<div class="option-card-title">' + e.title + '</div><div class="option-card-sub">' + e.sub + '</div></button>';
      }).join('') + '</div>';
      box.querySelectorAll('[data-ob-exp]').forEach(function (btn) {
        btn.onclick = function () {
          obDraft.experience = btn.getAttribute('data-ob-exp');
          Native.vibrateLight();
          renderOnboardingStep();
        };
      });
    } else if (obStep === 4) {
      var eqs = [
        { id: 'hybrid', title: 'Gym and home', sub: 'Everything: gym lifts, calisthenics, arm wrestling and combat work.' },
        { id: 'gym', title: 'Full gym', sub: 'Barbells, racks, dumbbells, cables and machines.' },
        { id: 'calisthenics', title: 'Pull-up bar at home', sub: 'Bodyweight progressions, pull-ups and dips.' },
        { id: 'dumbbell', title: 'Dumbbells and a bench', sub: 'Dumbbell lifts plus bodyweight staples.' },
        { id: 'armwrestling', title: 'Arm wrestling kit at home', sub: 'Judo belt/strap, loading pin/cable, fat grips, pull-up bar & dumbbells.' }
      ];
      box.innerHTML = '<div class="option-grid single">' + eqs.map(function (e) {
        return '<button type="button" class="option-card btn-tactile ' + (obDraft.equipment === e.id ? 'selected' : '') + '" data-ob-eq="' + e.id + '">' +
          '<div class="option-card-title">' + e.title + '</div><div class="option-card-sub">' + e.sub + '</div></button>';
      }).join('') + '</div>';
      box.querySelectorAll('[data-ob-eq]').forEach(function (btn) {
        btn.onclick = function () {
          obDraft.equipment = btn.getAttribute('data-ob-eq');
          Native.vibrateLight();
          renderOnboardingStep();
        };
      });
    } else if (obStep === 5) {
      box.innerHTML =
        '<label class="field-label">Training days per week</label>' +
        '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:16px;">' +
        [2, 3, 4, 5, 6].map(function (d) {
          return '<button type="button" class="btn btn-sm btn-tactile ' + (obDraft.daysPerWeek === d ? 'btn-primary' : 'btn-secondary') + '" data-ob-days="' + d + '">' + d + '</button>';
        }).join('') + '</div>' +
        '<label class="field-label">Session length</label>' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:16px;">' +
        [30, 45, 60, 90].map(function (m) {
          return '<button type="button" class="btn btn-sm btn-tactile ' + (obDraft.sessionMinutes === m ? 'btn-primary' : 'btn-secondary') + '" data-ob-mins="' + m + '">' + m + ' min</button>';
        }).join('') + '</div>' +
        '<label class="field-label">Sleep</label>' +
        '<div class="option-grid single">' +
          '<button type="button" class="option-card btn-tactile ' + (obDraft.recoveryMode === 'standard' ? 'selected' : '') + '" data-ob-rec="standard">' +
            '<div class="option-card-title">Regular sleep (7 to 9 hours)</div><div class="option-card-sub">Full training volume, muscles count as recovered after 60 hours.</div>' +
          '</button>' +
          '<button type="button" class="option-card btn-tactile ' + (obDraft.recoveryMode === 'shift' ? 'selected' : '') + '" data-ob-rec="shift">' +
            '<div class="option-card-title">Night shift or irregular sleep</div><div class="option-card-sub">About 20% less volume and a longer 76 hour recovery window.</div>' +
          '</button>' +
        '</div>';

      box.querySelectorAll('[data-ob-days]').forEach(function (b) {
        b.onclick = function () { obDraft.daysPerWeek = Number(b.getAttribute('data-ob-days')); Native.vibrateLight(); renderOnboardingStep(); };
      });
      box.querySelectorAll('[data-ob-mins]').forEach(function (b) {
        b.onclick = function () { obDraft.sessionMinutes = Number(b.getAttribute('data-ob-mins')); Native.vibrateLight(); renderOnboardingStep(); };
      });
      box.querySelectorAll('[data-ob-rec]').forEach(function (b) {
        b.onclick = function () { obDraft.recoveryMode = b.getAttribute('data-ob-rec'); Native.vibrateLight(); renderOnboardingStep(); };
      });
    } else if (obStep === 6) {
      var joints = [
        { id: 'shoulders', title: 'Shoulders', sub: 'Swaps heavy overhead work for friendlier pressing.' },
        { id: 'elbows', title: 'Elbows and wrists', sub: 'Avoids lifts that load the elbow and wrist tendons hard.' },
        { id: 'lower_back', title: 'Lower back', sub: 'Prefers supported lifts over heavy loading through the spine.' },
        { id: 'knees', title: 'Knees', sub: 'Swaps jumps and deep loading for controlled strength work.' }
      ];
      var chosen = obDraft.jointSafeguards || [];
      box.innerHTML =
        '<div class="h-kicker" style="margin-bottom:12px;font-size:14px;">Tap any area that gives you trouble. If nothing hurts, just continue.</div>' +
        '<div class="option-grid single">' + joints.map(function (j) {
          var isSel = chosen.indexOf(j.id) !== -1;
          return '<button type="button" class="option-card btn-tactile ' + (isSel ? 'selected' : '') + '" data-ob-joint="' + j.id + '">' +
            '<div class="option-card-title">' + j.title + (isSel ? ' (protected)' : '') + '</div>' +
            '<div class="option-card-sub">' + j.sub + '</div></button>';
        }).join('') + '</div>';

      box.querySelectorAll('[data-ob-joint]').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-ob-joint');
          var idx = obDraft.jointSafeguards.indexOf(id);
          if (idx === -1) obDraft.jointSafeguards.push(id);
          else obDraft.jointSafeguards.splice(idx, 1);
          Native.vibrateLight();
          renderOnboardingStep();
        };
      });
    }
  }

  function captureStep1Inputs() {
    var n = document.getElementById('ob-name');
    var a = document.getElementById('ob-age');
    var h = document.getElementById('ob-height');
    var w = document.getElementById('ob-weight');
    if (n) obDraft.name = (n.value || '').trim();
    if (a) obDraft.age = Math.max(13, Math.min(85, Number(a.value) || 20));
    if (h) obDraft.heightCm = Math.max(120, Math.min(230, Number(h.value) || 173));
    if (w) {
      var kg = Number(w.value) || 0;
      if (obDraft.unit === 'lb') kg = Math.round((kg / 2.20462) * 2) / 2;
      obDraft.weightKg = Math.max(35, Math.min(200, kg || 60));
    }
  }

  document.getElementById('ob-back').onclick = function () {
    if (obStep > 1) {
      obStep--;
      Native.vibrateLight();
      renderOnboardingStep();
    } else {
      Native.vibrateLight();
      closeOnboarding();
      if (state.onboarded) renderTab(currentTab, true);
      else openWelcome();
    }
  };

  document.getElementById('ob-next').onclick = function () {
    if (obStep === 1) captureStep1Inputs();
    if (obStep < 6) {
      obStep++;
      Native.vibrateLight();
      renderOnboardingStep();
    } else {
      stopAllLoops();
      state.profile = obDraft;
      if (!state.profile.name) state.profile.name = 'Athlete';
      state.program = Builder.generateProgram(state.profile);
      state.selectedDayIndex = 0;
      state.onboarded = true;
      if (state.bodyLogs.length === 0) {
        state.bodyLogs.push({ date: todayStr(), weightKg: state.profile.weightKg });
      }
      DB.saveState(state);
      closeOnboarding();
      Native.vibratePR();
      FX.emitVictoryBlast();
      syncTopBar();
      renderTab('today', true);
    }
  };

  // ============================================================
  // 2. TAB ROUTER & VIEWS
  // ============================================================
  function renderTab(tab, force) {
    if (!force && tab === currentTab) return;
    currentTab = tab;
    stopAllLoops();

    document.querySelectorAll('.dock-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });

    var main = document.getElementById('main-view');
    main.classList.remove('view-enter', 'quiet');
    void main.offsetWidth;
    main.classList.add('view-enter');
    main.scrollTop = 0;

    if (tab === 'today') renderToday(main);
    else if (tab === 'tutor') renderTutor(main);
    else if (tab === 'progress') renderProgress(main);
    else if (tab === 'profile') renderProfile(main);
  }

  // --- TAB 1: TODAY DASHBOARD ---
  function creatineLabel() {
    return state.hydration.creatineTaken ? '✓ Creatine taken' : 'Creatine 5 g';
  }

  function mountHero(ex, kept) {
    var stage = document.getElementById('hero-stage');
    if (kept) {
      kept.exerciseId = ex.id;
      hero = kept;
      stage.insertBefore(kept.canvas, stage.firstChild);
      activeLoops.push(kept.loop);
      return;
    }
    var canvas = document.createElement('canvas');
    canvas.className = 'gl-fade';
    stage.insertBefore(canvas, stage.firstChild);
    hero = { canvas: canvas, loop: null, exerciseId: ex.id };
    var self = hero;
    self.loop = Rig.createTutorLoop(canvas, function () {
      return {
        exercise: Data.EXERCISE_MAP[self.exerciseId],
        sex: state.profile.sex,
        physique: state.profile.discipline,
        opts: { showHud: false }
      };
    }, null, { showcase: true, distScale: 0.94 });
    activeLoops.push(self.loop);
  }

  function renderToday(main, inPlace) {
    var keptHero = inPlace && hero && activeLoops.indexOf(hero.loop) !== -1 ? hero : null;
    if (keptHero) removeLoop(keptHero.loop);
    stopAllLoops();
    main.classList.toggle('quiet', !!inPlace);
    if (!state.program) {
      state.program = Builder.generateProgram(state.profile);
      DB.saveState(state);
    }
    var days = state.program.days;
    var dayIdx = Math.min(state.selectedDayIndex || 0, days.length - 1);
    var baseDay = days[dayIdx];
    var dailyMode = state.dailyMode || 'standard';
    var day = Builder.adaptDayForSession ? Builder.adaptDayForSession(baseDay, dailyMode) : baseDay;
    var fatigue = Prog.computeMuscleFatigue(state.sessions, Data.EXERCISE_MAP, Date.now(), state.profile.recoveryMode);
    var deloadAlert = Prog.shouldSuggestDeload(state.sessions);

    var tStr = todayStr();
    if (!state.hydration || state.hydration.date !== tStr) {
      state.hydration = { date: tStr, waterCups: 0, creatineTaken: false };
      DB.saveState(state);
    }

    var totalSessions = state.sessions.length;
    var totalPrs = Object.keys(state.prs || {}).length;
    var avgFatigue = Object.keys(fatigue).length
      ? Math.round(Object.keys(fatigue).reduce(function (a, k) { return a + fatigue[k]; }, 0) / Object.keys(fatigue).length)
      : 0;
    var readiness = Math.max(40, 100 - Math.round(avgFatigue * 0.6));

    var resumeBanner = state.activeWorkout
      ? '<div class="plate plate-amber stagger-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
          '<div><div class="h-kicker" style="color:var(--signal-amber);">Session in progress</div>' +
          '<div class="h-section">' + esc(state.activeWorkout.title) + '</div></div>' +
          '<button type="button" id="btn-resume-active" class="btn btn-primary btn-sm btn-tactile">Resume</button>' +
        '</div>'
      : '';

    var deloadHtml = deloadAlert
      ? '<div class="plate plate-amber stagger-item"><div class="h-kicker" style="color:var(--signal-amber);">Time for an easier week?</div>' +
        '<div style="font-size:13px;margin-top:4px;color:var(--ink-dim);">Your last sessions were close to failure. Switch today to <strong>Recovery</strong>, or take a lighter week.</div></div>'
      : '';

    var dayStripHtml = '<div class="day-strip">' + days.map(function (d, idx) {
      return '<button type="button" class="day-pill btn-tactile ' + (idx === dayIdx ? 'active' : '') + '" data-day-idx="' + idx + '">' +
        '<div class="day-pill-num">Day ' + (idx + 1) + '</div>' +
        '<div class="day-pill-name">' + esc(d.title.split(' ')[0]) + '</div>' +
      '</button>';
    }).join('') + '</div>';

    var modes = (Builder.DAILY_MODES) || {
      standard: { id: 'standard', label: 'Standard' },
      express_30: { id: 'express_30', label: '30m Express' },
      low_fatigue: { id: 'low_fatigue', label: 'Recovery' },
      peak_push: { id: 'peak_push', label: 'Peak Push' }
    };
    var adaptHtml = '<div class="adapt-strip">' +
      ['standard', 'express_30', 'low_fatigue', 'peak_push'].map(function (mk) {
        var m = modes[mk];
        return '<button type="button" class="adapt-btn ' + (dailyMode === mk ? 'active' : '') + '" data-adapt-mode="' + mk + '">' + esc(m.label) + '</button>';
      }).join('') +
    '</div>';

    // Miller's Law Clean 3-Chunk Exercise Rows
    var exListHtml = day.exercises.map(function (item, idx) {
      var ex = Data.EXERCISE_MAP[item.exerciseId];
      var hist = DB.getExerciseHistory(state, item.exerciseId);
      var rec = Prog.recommendNextTarget(hist, item.repRange, ex.bodyweight, ex.category);
      var priName = (Data.MUSCLES[ex.primary[0]] || {}).name || ex.primary[0];
      return '<div class="ex-row btn-tactile stagger-item" data-open-ex="' + ex.id + '">' +
        '<div class="ex-index-pill">' + (idx + 1) + '</div>' +
        '<div style="min-width:0;flex:1;">' +
          '<div class="ex-row-title">' + esc(ex.name) + '</div>' +
          '<div class="ex-row-meta">' + item.sets + ' × ' + item.repRange[0] + '–' + item.repRange[1] + (rec.weight > 0 ? ', ' + displayWeight(rec.weight) + ' ' + unitLabel() : '') + ', ' + fmtTime(item.rest).replace(/^0/, '') + ' rest</div>' +
          '<div class="ex-muscle-line">' +
            '<span class="m-dot"></span><span>' + esc(priName) + '</span>' +
            '<span style="color:var(--ink-slate);">' + esc(rec.badge) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ex-chevron">›</div>' +
      '</div>';
    }).join('');

    var upSt = Updater ? Updater.getStatus() : null;
    var updateBanner = (upSt && upSt.state === 'update_available' && upSt.latest)
      ? '<div class="plate plate-crimson stagger-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
          '<div><div class="h-kicker">Update available</div>' +
          '<div class="h-section">IronPulse ' + esc(upSt.latest.tag) + '</div>' +
          '<div class="mono" style="font-size:11px;color:var(--ink-slate);">v' + esc(upSt.currentVersion) + ' → ' + esc(upSt.latest.tag) + '</div></div>' +
          '<button type="button" id="btn-dash-open-update" class="btn btn-primary btn-sm btn-tactile">Update</button>' +
        '</div>'
      : '';

    var priFocus = (Builder.PRIORITY_FOCUSES && Builder.PRIORITY_FOCUSES[state.profile.priorityMuscle || 'none']) || null;
    var firstEx = Data.EXERCISE_MAP[day.exercises[0].exerciseId];
    var setTotal = day.exercises.reduce(function (n, item) { return n + item.sets; }, 0);
    // 40 seconds of work per set plus the planned rest, to the nearest 5 minutes
    var estMinutes = Math.max(5, Math.round(day.exercises.reduce(function (n, item) { return n + item.sets * (40 + item.rest); }, 0) / 300) * 5);

    main.innerHTML =
      updateBanner +
      resumeBanner +
      deloadHtml +
      '<section class="hero">' +
        '<button type="button" class="hero-stage" id="hero-stage" aria-label="Watch how to do ' + esc(firstEx.name) + '">' +
          '<span class="hero-watch">▶ ' + esc(firstEx.name) + '</span>' +
        '</button>' +
        '<div class="hero-copy">' +
          '<div class="h-kicker" style="font-size:14px;color:var(--ink-dim);">' + (state.isSample ? 'Next session' : 'Next session, ' + esc(state.profile.name)) + '</div>' +
          '<h1 class="hero-title">' + esc(day.title) + '</h1>' +
          '<div class="hero-meta"><span>' + day.exercises.length + ' lifts</span><span>' + setTotal + ' sets</span><span>About ' + estMinutes + ' min</span></div>' +
          '<button type="button" id="btn-start-session" class="btn btn-primary btn-full btn-tactile" style="min-height:54px;font-size:17px;">Start session</button>' +
          dayStripHtml +
          adaptHtml +
        '</div>' +
      '</section>' +

      '<div class="telemetry-strip stagger-item">' +
        '<div class="telemetry-item"><div class="telemetry-val">' + readiness + '%</div><div class="telemetry-lbl">Recovered</div></div>' +
        '<div class="telemetry-item"><div class="telemetry-val">' + totalSessions + '</div><div class="telemetry-lbl">Sessions</div></div>' +
        '<div class="telemetry-item"><div class="telemetry-val">' + totalPrs + '</div><div class="telemetry-lbl">Records</div></div>' +
      '</div>' +

      '<div class="section-bar"><h2 class="h-section">The plan</h2></div>' +
      '<div class="ex-list">' + exListHtml + '</div>' +
      '<div class="utility-row" style="margin:0 0 20px;">' +
        '<button type="button" id="btn-tune-plan" class="btn btn-secondary btn-sm btn-tactile">Change plan' + (priFocus && priFocus.id !== 'none' ? ' (' + esc(priFocus.name) + ')' : '') + '</button>' +
        '<button type="button" id="btn-edit-split" class="btn btn-secondary btn-sm btn-tactile">Edit this day</button>' +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Muscle recovery</h2>' +
          '<div style="font-size:13px;color:var(--ink-slate);margin-top:4px;">' + (Object.keys(fatigue).some(function (k) { return fatigue[k] > 0; }) ? 'Red needs rest, amber is recovering, green is nearly ready.' : 'Log a session and worked muscles light up here.') + '</div>' +
        '</div></div>' +
        build3DExplorerHtml('dash') +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Water and creatine</h2></div></div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
          '<div><div class="stat-val" id="water-count">' + state.hydration.waterCups + ' / 10</div><div class="stat-lbl">Cups of water</div></div>' +
          '<div style="display:flex;gap:8px;">' +
            '<button type="button" id="btn-add-water" class="btn btn-secondary btn-sm btn-tactile">Add cup</button>' +
            '<button type="button" id="btn-toggle-creatine" class="btn btn-secondary btn-sm btn-tactile" aria-pressed="' + state.hydration.creatineTaken + '">' + creatineLabel() + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    var dashUpBtn = document.getElementById('btn-dash-open-update');
    if (dashUpBtn) dashUpBtn.onclick = function () { Native.vibrateLight(); openUpdateModal(); };

    var resBtn = document.getElementById('btn-resume-active');
    if (resBtn) resBtn.onclick = function () { openActiveWorkoutUI(); };

    document.getElementById('btn-start-session').onclick = function () {
      startNewWorkoutSession(day);
    };
    document.getElementById('btn-tune-plan').onclick = function () {
      Native.vibrateLight();
      openProgramTunerModal();
    };
    document.getElementById('btn-edit-split').onclick = function () {
      Native.vibrateLight();
      openSplitEditorModal(dayIdx);
    };
    syncWidgetSnapshot();

    main.querySelectorAll('[data-day-idx]').forEach(function (b) {
      b.onclick = function () {
        state.selectedDayIndex = Number(b.getAttribute('data-day-idx'));
        DB.saveState(state);
        Native.vibrateLight();
        renderToday(main, true);
      };
    });

    main.querySelectorAll('[data-adapt-mode]').forEach(function (b) {
      b.onclick = function () {
        state.dailyMode = b.getAttribute('data-adapt-mode');
        DB.saveState(state);
        Native.vibrateLight();
        renderToday(main, true);
      };
    });

    main.querySelectorAll('[data-open-ex]').forEach(function (row) {
      row.onclick = function () {
        Native.vibrateLight();
        openExerciseTutorModal(row.getAttribute('data-open-ex'));
      };
    });

    document.getElementById('btn-add-water').onclick = function () {
      state.hydration.waterCups = Math.min(20, state.hydration.waterCups + 1);
      DB.saveState(state);
      Native.vibrateLight();
      document.getElementById('water-count').textContent = state.hydration.waterCups + ' / 10';
    };

    document.getElementById('btn-toggle-creatine').onclick = function (e) {
      state.hydration.creatineTaken = !state.hydration.creatineTaken;
      DB.saveState(state);
      Native.vibrateSetDone();
      e.currentTarget.textContent = creatineLabel();
      e.currentTarget.setAttribute('aria-pressed', String(state.hydration.creatineTaken));
    };

    mountHero(firstEx, keptHero);
    document.getElementById('hero-stage').onclick = function () {
      Native.vibrateLight();
      openExerciseTutorModal(firstEx.id);
    };

    mount3DExplorer('dash', fatigue, null, function (muscleId) {
      tutorMuscleFilter = muscleId;
      renderTab('tutor', true);
    });
  }

  // --- TAB 2: ZERO-STUTTER 3D ANATOMICAL TUTOR & 41-EXERCISE LIBRARY (P0 FIXED!) ---
  var EQUIP_LABELS = { armwrestling: 'Arm wrestling' };
  function renderTutor(main) {
    stopAllLoops();

    main.innerHTML =
      '<div class="plate stagger-item">' +
        '<div class="plate-header">' +
          '<div><h1 class="h-section" id="tutor-active-muscle-hdr">Tap a muscle</h1></div>' +
          '<div id="tutor-clear-wrap"></div>' +
        '</div>' +
        build3DExplorerHtml('tutor') +
      '</div>' +

      '<div style="margin-bottom:10px;">' +
        '<input id="tutor-search-input" class="iron-input" type="search" placeholder="Search a lift or muscle" aria-label="Search exercises" value="' + esc(tutorSearch) + '" />' +
      '</div>' +

      '<div class="chip-scroller" id="tutor-equip-chips"></div>' +
      '<div class="section-bar" style="margin-top:4px;"><div class="h-kicker" id="tutor-count-lbl">Guides</div></div>' +
      '<div id="tutor-list-wrap"></div>';

    // Decoupled <16ms partial updater — NEVER tears down or flashes the WebGL 3D scene!
    function updateTutorListOnly() {
      var equipFilters = [
        { id: 'all', label: 'All (' + Data.EXERCISES.length + ')' },
        { id: 'favorites', label: '★ Saved (' + ((state.favorites || []).length) + ')' },
        { id: 'gym', label: 'Gym' },
        { id: 'dumbbell', label: 'Dumbbell' },
        { id: 'calisthenics', label: 'Calisthenics' },
        { id: 'bodyweight', label: 'Bodyweight' },
        { id: 'armwrestling', label: 'Arm Wrestling' },
        { id: 'combat', label: 'Combat' }
      ];

      var filtered = Data.EXERCISES.filter(function (ex) {
        if (tutorEquipFilter === 'favorites') {
          if ((state.favorites || []).indexOf(ex.id) === -1) return false;
        } else if (tutorEquipFilter !== 'all' && ex.equipment !== tutorEquipFilter) return false;
        if (tutorMuscleFilter !== 'all') {
          var hit = ex.primary.indexOf(tutorMuscleFilter) !== -1 || ex.secondary.indexOf(tutorMuscleFilter) !== -1;
          if (!hit) return false;
        }
        if (tutorSearch.trim()) {
          var q = tutorSearch.toLowerCase();
          var inName = ex.name.toLowerCase().indexOf(q) !== -1;
          var inMusc = ex.primary.concat(ex.secondary).some(function (m) {
            return ((Data.MUSCLES[m] && Data.MUSCLES[m].name) || m).toLowerCase().indexOf(q) !== -1;
          });
          if (!inName && !inMusc) return false;
        }
        return true;
      });

      var activeMuscleLabel = tutorMuscleFilter === 'all'
        ? 'Tap a muscle'
        : ((Data.MUSCLES[tutorMuscleFilter] || {}).name || tutorMuscleFilter);

      var hdr = document.getElementById('tutor-active-muscle-hdr');
      if (hdr) hdr.textContent = activeMuscleLabel;

      var clrWrap = document.getElementById('tutor-clear-wrap');
      if (clrWrap) {
        clrWrap.innerHTML = tutorMuscleFilter !== 'all'
          ? '<button type="button" id="btn-clear-muscle" class="btn btn-secondary btn-sm btn-tactile">Clear</button>'
          : '';
        var clrBtn = document.getElementById('btn-clear-muscle');
        if (clrBtn) clrBtn.onclick = function () {
          tutorMuscleFilter = 'all';
          Native.vibrateLight();
          updateTutorListOnly();
          if (explorerViewMode === 'studio' && root.IronPulseStudioMap) {
            mount3DExplorer('tutor', {}, function () { return tutorMuscleFilter; }, function (m) {
              tutorMuscleFilter = tutorMuscleFilter === m ? 'all' : m;
              updateTutorListOnly();
            });
          }
        };
      }

      var chipsEl = document.getElementById('tutor-equip-chips');
      if (chipsEl) {
        chipsEl.innerHTML = equipFilters.map(function (f) {
          return '<button type="button" class="filter-chip btn-tactile ' + (tutorEquipFilter === f.id ? 'active' : '') + '" data-eq-filter="' + f.id + '">' + f.label + '</button>';
        }).join('');
        chipsEl.querySelectorAll('[data-eq-filter]').forEach(function (b) {
          b.onclick = function () {
            tutorEquipFilter = b.getAttribute('data-eq-filter');
            Native.vibrateLight();
            updateTutorListOnly();
          };
        });
      }

      var cntLbl = document.getElementById('tutor-count-lbl');
      if (cntLbl) cntLbl.textContent = filtered.length + (filtered.length === 1 ? ' exercise' : ' exercises') + ' with a 3D guide';

      var listWrap = document.getElementById('tutor-list-wrap');
      if (listWrap) {
        listWrap.innerHTML = filtered.length === 0
          ? '<div class="plate"><div style="color:var(--ink-slate);font-size:13px;">Nothing matches. Clear the muscle or the search to see every exercise.</div></div>'
          : '<div class="ex-list">' + filtered.map(function (ex) {
              var priName = (Data.MUSCLES[ex.primary[0]] || {}).name || ex.primary[0];
              var eqName = ex.equipment.charAt(0).toUpperCase() + ex.equipment.slice(1);
              return '<div class="ex-row btn-tactile" data-open-ex="' + ex.id + '">' +
                '<div style="min-width:0;flex:1;">' +
                  '<div class="ex-row-title">' + esc(ex.name) + '</div>' +
                  '<div class="ex-row-meta">' + esc(EQUIP_LABELS[ex.equipment] || eqName) + ', ' + fmtTime(ex.rest).replace(/^0/, '') + ' rest</div>' +
                  '<div class="ex-muscle-line"><span class="m-dot"></span><span>' + esc(priName) + '</span></div>' +
                '</div>' +
                '<div class="ex-chevron">›</div>' +
              '</div>';
            }).join('') + '</div>';

        listWrap.querySelectorAll('[data-open-ex]').forEach(function (row) {
          row.onclick = function () {
            Native.vibrateLight();
            openExerciseTutorModal(row.getAttribute('data-open-ex'));
          };
        });
      }
    }

    document.getElementById('tutor-search-input').oninput = function (e) {
      tutorSearch = e.target.value;
      updateTutorListOnly();
    };

    updateTutorListOnly();

    // Mount 3D WebGL scene ONCE with live reactive getter for tutorMuscleFilter!
    mount3DExplorer('tutor', {}, function () { return tutorMuscleFilter; }, function (m) {
      tutorMuscleFilter = tutorMuscleFilter === m ? 'all' : m;
      updateTutorListOnly();
    });
  }

  // --- TAB 3: PROGRESS, 1RM STANDARDS & VOLUME ANALYTICS ---
  // Bodyweight lifts logged without added weight are charted in reps, not in kg
  function unitForChart(exId, pts) {
    var ex = Data.EXERCISE_MAP[exId];
    var top = pts.reduce(function (m, p) { return Math.max(m, p.value); }, 0);
    return ex && ex.bodyweight && top < 40 ? 'reps' : unitLabel();
  }

  var BODY_METRICS = [
    { k: 'weightKg', lbl: 'Weight' },
    { k: 'chestCm', lbl: 'Chest' },
    { k: 'armsCm', lbl: 'Arms' },
    { k: 'forearmsCm', lbl: 'Forearms' },
    { k: 'waistCm', lbl: 'Waist' },
    { k: 'thighsCm', lbl: 'Thighs' }
  ];

  function localDayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  }

  // Eight calendar weeks (Monday first). A darker-to-brighter cell means more weight lifted that day.
  function renderWeekGrid() {
    var grid = document.getElementById('week-grid');
    var note = document.getElementById('week-note');
    var byDay = {};
    state.sessions.forEach(function (s) {
      var key = localDayKey(s.completedAt);
      if (!byDay[key]) byDay[key] = { titles: [], kg: 0 };
      byDay[key].titles.push(s.title);
      byDay[key].kg += Number(s.totalVolumeKg) || 0;
    });
    var now = new Date();
    var monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    function dayAt(week, dow) { return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - (7 - week) * 7 + dow); }

    var peak = 0, trained = 0;
    for (var w = 0; w < 8; w++) {
      for (var d = 0; d < 7; d++) {
        var hit = byDay[localDayKey(dayAt(w, d))];
        if (hit) { trained++; peak = Math.max(peak, hit.kg); }
      }
    }

    var html = '<span></span>';
    for (var h = 0; h < 8; h++) html += '<span class="wk-col">' + (h % 2 === 0 ? shortDate(dayAt(h, 0)) : '') + '</span>';
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(function (name, dow) {
      html += '<span class="wk-lbl">' + name + '</span>';
      for (var wk = 0; wk < 8; wk++) {
        var date = dayAt(wk, dow);
        var entry = byDay[localDayKey(date)];
        if (entry) {
          var level = entry.kg > peak * 0.75 ? 3 : entry.kg > peak * 0.5 ? 2 : 1;
          var label = shortDate(date) + ': ' + entry.titles.join(', ') + ', ' + fmtNumber(displayWeight(entry.kg)) + ' ' + unitLabel();
          html += '<button type="button" class="week-cell l' + level + '" aria-label="' + esc(label) + '"></button>';
        } else {
          html += '<span class="week-cell' + (date > now ? ' future' : '') + '"></span>';
        }
      }
    });
    grid.innerHTML = html;

    var summary = trained === 0
      ? 'Each session you log fills a square.'
      : trained + ' training days. Brighter means more weight lifted. Tap a square for the session.';
    note.textContent = summary;
    grid.querySelectorAll('button').forEach(function (cell) {
      cell.onclick = function () {
        var wasOn = cell.classList.contains('sel');
        grid.querySelectorAll('.sel').forEach(function (x) { x.classList.remove('sel'); });
        if (!wasOn) cell.classList.add('sel');
        note.textContent = wasOn ? summary : cell.getAttribute('aria-label');
        Native.vibrateLight();
      };
    });
  }

  function renderProgress(main) {
    var totalVolKg = 0;
    var weeklySetsByGroup = {};
    var weekAgo = Date.now() - 7 * 86400000;

    state.sessions.forEach(function (s) {
      totalVolKg += Number(s.totalVolumeKg) || 0;
      if ((s.completedAt || 0) >= weekAgo) {
        (s.exercises || []).forEach(function (item) {
          var ex = Data.EXERCISE_MAP[item.exerciseId];
          if (!ex) return;
          var doneSets = (item.sets || []).filter(function (st) { return st.done && !st.warmup; }).length;
          // A lift that trains two parts of one group (upper and mid chest) still counts once for that group
          var counted = {};
          ex.primary.forEach(function (m) {
            var grp = (Data.MUSCLES[m] && Data.MUSCLES[m].group) || m;
            if (counted[grp]) return;
            counted[grp] = true;
            weeklySetsByGroup[grp] = (weeklySetsByGroup[grp] || 0) + doneSets;
          });
        });
      }
    });

    // Strength Standards based on logged PRs
    var benchPR = (state.prs.barbell_bench && state.prs.barbell_bench.e1rm) || 0;
    var squatPR = (state.prs.barbell_squat && state.prs.barbell_squat.e1rm) || 0;
    var deadPR = (state.prs.conventional_deadlift && state.prs.conventional_deadlift.e1rm) || 0;
    var bTier = Prog.evaluateStrengthTier(state.profile.sex, state.profile.weightKg, benchPR, 'press');
    var sTier = Prog.evaluateStrengthTier(state.profile.sex, state.profile.weightKg, squatPR, 'squat');
    var dTier = Prog.evaluateStrengthTier(state.profile.sex, state.profile.weightKg, deadPR, 'hinge');

    var groups = ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Forearms', 'Core'];
    var mostSets = Math.max(16, Math.max.apply(null, groups.map(function (g) { return weeklySetsByGroup[g] || 0; })));
    var volBars = groups.map(function (g) {
      var sets = weeklySetsByGroup[g] || 0;
      return '<div class="sets-row">' +
        '<div class="sets-head"><span>' + g + '</span><span>' + sets + (sets === 1 ? ' set' : ' sets') + '</span></div>' +
        '<div class="sets-track"><i style="width:' + Math.min(100, Math.round((sets / mostSets) * 100)) + '%"></i></div>' +
      '</div>';
    }).join('');

    var prList = Object.keys(state.prs || {}).sort(function (a, b) {
      return (state.prs[b].date || 0) - (state.prs[a].date || 0);
    }).slice(0, 6).map(function (exId) {
      var ex = Data.EXERCISE_MAP[exId];
      var pr = state.prs[exId];
      var best = pr.weight > 0 ? displayWeight(pr.weight) + ' ' + unitLabel() + ' × ' + pr.reps : pr.reps + ' reps';
      return '<div class="list-line">' +
        '<div><div class="list-title">' + esc(ex ? ex.name : exId) + '</div><div class="list-sub">' + (pr.date ? shortDate(pr.date) : '') + '</div></div>' +
        '<div class="list-num">' + best + (pr.e1rm > 0 ? '<small>1-rep max ' + displayWeight(pr.e1rm) + ' ' + unitLabel() + '</small>' : '') + '</div>' +
      '</div>';
    }).join('');

    var recentHist = state.sessions.slice().reverse().slice(0, 6).map(function (s) {
      return '<div class="list-line">' +
        '<div><div class="list-title">' + esc(s.title) + '</div>' +
        '<div class="list-sub">' + shortDate(s.completedAt) + ', ' + Math.round((s.durationSec || 0) / 60) + ' min, ' + (s.completedSets || 0) + ' sets</div></div>' +
        '<div class="list-num">' + fmtNumber(displayWeight(s.totalVolumeKg || 0)) + '<small>' + unitLabel() + ' lifted</small></div>' +
      '</div>';
    }).join('');

    var levels = [
      { name: 'Bench press', pr: benchPR, tier: bTier },
      { name: 'Back squat', pr: squatPR, tier: sTier },
      { name: 'Deadlift', pr: deadPR, tier: dTier }
    ].map(function (l) {
      var bar = [0, 1, 2, 3, 4].map(function (i) {
        var fill = !l.pr ? 0 : i < l.tier.level ? 100 : i === l.tier.level ? Math.round(l.tier.progress * 100) : 0;
        return '<i><b style="width:' + fill + '%"></b></i>';
      }).join('');
      return '<div class="level-row">' +
        '<div class="level-head"><span class="level-name">' + l.name + '</span><span class="level-val">' + (l.pr ? displayWeight(l.pr) + ' ' + unitLabel() : 'Not logged') + '</span></div>' +
        '<div class="level-bar" aria-hidden="true">' + bar + '</div>' +
        '<div class="level-foot"><span>' + (l.pr ? titleCase(l.tier.tier) + ', ' + l.tier.ratio + '× bodyweight' : 'Log this lift to see your level') + '</span>' +
          (l.pr && l.tier.nextTier ? '<span>' + titleCase(l.tier.nextTier) + ' at ' + displayWeight(l.tier.nextKg) + ' ' + unitLabel() + '</span>' : '') +
        '</div>' +
      '</div>';
    }).join('');

    main.innerHTML =
      '<div class="telemetry-strip stagger-item">' +
        '<div class="telemetry-item"><div class="telemetry-val">' + state.sessions.length + '</div><div class="telemetry-lbl">Sessions</div></div>' +
        '<div class="telemetry-item"><div class="telemetry-val">' + fmtNumber(displayWeight(totalVolKg)) + '</div><div class="telemetry-lbl">Total ' + unitLabel() + ' lifted</div></div>' +
        '<div class="telemetry-item"><div class="telemetry-val">' + Object.keys(state.prs || {}).length + '</div><div class="telemetry-lbl">Records</div></div>' +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Last 8 weeks</h2></div></div>' +
        '<div class="week-grid" id="week-grid"></div>' +
        '<div class="week-note" id="week-note" aria-live="polite"></div>' +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Strength levels</h2>' +
          '<div class="list-sub">Estimated 1-rep max, compared with your bodyweight</div></div></div>' +
        levels +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header" style="margin-bottom:10px;"><div><h2 class="h-section">Strength over time</h2>' +
          '<div class="list-sub">Estimated 1-rep max. Touch the line to read a day.</div></div></div>' +
        '<select id="chart-ex-select" class="iron-select" aria-label="Exercise" style="margin-bottom:10px;"></select>' +
        '<div class="chart-box"><canvas id="chart-1rm-canvas"></canvas></div>' +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header">' +
          '<div><h2 class="h-section">Body</h2></div>' +
          '<button type="button" id="btn-log-measure" class="btn btn-secondary btn-sm btn-tactile">Log today</button>' +
        '</div>' +
        '<div class="chip-scroller" style="margin-bottom:8px;padding-bottom:4px;">' +
          BODY_METRICS.map(function (m) {
            return '<button type="button" class="filter-chip btn-tactile ' + (selectedMetricKey === m.k ? 'active' : '') + '" data-metric-k="' + m.k + '">' + m.lbl + '</button>';
          }).join('') +
        '</div>' +
        '<div class="chart-box"><canvas id="chart-body-canvas"></canvas></div>' +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Sets this week</h2>' +
          '<div class="list-sub">Per muscle group, last 7 days. About 10 to 20 is a good range for growth.</div></div></div>' +
        volBars +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Latest records</h2></div></div>' +
        (prList || '<div class="empty-note">Your best lifts appear here after your first session.</div>') +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Recent sessions</h2></div></div>' +
        (recentHist || '<div class="empty-note">Nothing logged yet. Start a session from the Today tab.</div>') +
      '</div>';

    renderWeekGrid();

    // Populate 1RM chart dropdown & draw charts
    var loggedIds = [];
    state.sessions.forEach(function (s) {
      (s.exercises || []).forEach(function (it) {
        if (loggedIds.indexOf(it.exerciseId) === -1) loggedIds.push(it.exerciseId);
      });
    });
    var defaults = ['barbell_bench', 'barbell_squat', 'conventional_deadlift', 'aw_belt_pronation', 'pullup'];
    defaults.forEach(function (id) { if (loggedIds.indexOf(id) === -1) loggedIds.push(id); });
    if (!selectedChartEx || loggedIds.indexOf(selectedChartEx) === -1) selectedChartEx = loggedIds[0];

    var selEl = document.getElementById('chart-ex-select');
    if (selEl) {
      selEl.innerHTML = loggedIds.map(function (id) {
        var exObj = Data.EXERCISE_MAP[id];
        return '<option value="' + id + '"' + (id === selectedChartEx ? ' selected' : '') + '>' + esc(exObj ? exObj.name : id) + '</option>';
      }).join('');
      selEl.onchange = function () {
        selectedChartEx = selEl.value;
        draw1RMChart();
      };
    }

    function draw1RMChart() {
      var hist = DB.getExerciseHistory(state, selectedChartEx);
      var pts = [];
      hist.forEach(function (h) {
        var best = 0;
        (h.sets || []).forEach(function (st) {
          if (st.done && !st.warmup) {
            var val = st.weight > 0 ? Prog.epley1RM(st.weight, st.reps) : st.reps;
            if (val > best) best = val;
          }
        });
        if (best > 0) {
          var dt = new Date(h.date || Date.now());
          var exObj = Data.EXERCISE_MAP[selectedChartEx];
          pts.push({
            label: shortDate(dt),
            value: (exObj && exObj.bodyweight && best < 40) ? best : displayWeight(best)
          });
        }
      });
      Charts.drawLineChart(document.getElementById('chart-1rm-canvas'), pts, {
        color: '#E8412C',
        unit: unitForChart(selectedChartEx, pts),
        emptyText: 'Log this lift to see your trend'
      });
    }

    function drawBodyMetricChart() {
      var pts = [];
      if (selectedMetricKey === 'weightKg') {
        (state.bodyLogs || []).forEach(function (b) {
          pts.push({ label: shortDate(b.date), value: displayWeight(b.weightKg) });
        });
      } else {
        (state.measurements || []).forEach(function (m) {
          var val = Number(m[selectedMetricKey]);
          if (val > 0) pts.push({ label: shortDate(m.date), value: val });
        });
      }
      Charts.drawLineChart(document.getElementById('chart-body-canvas'), pts, {
        color: '#E8412C',
        unit: selectedMetricKey === 'weightKg' ? unitLabel() : 'cm',
        emptyText: 'Tap Log today to add a measurement'
      });
    }

    draw1RMChart();
    drawBodyMetricChart();

    main.querySelectorAll('[data-metric-k]').forEach(function (btn) {
      btn.onclick = function () {
        selectedMetricKey = btn.getAttribute('data-metric-k');
        Native.vibrateLight();
        main.querySelectorAll('[data-metric-k]').forEach(function (x) { x.classList.toggle('active', x === btn); });
        drawBodyMetricChart();
      };
    });

    var logMeasBtn = document.getElementById('btn-log-measure');
    if (logMeasBtn) {
      logMeasBtn.onclick = function () {
        Native.vibrateLight();
        openMeasurementsModal();
      };
    }
  }

  // --- TAB 4: ATHLETE PROFILE & SMART PLAN TUNER ---
  function renderProfile(main) {
    stopAllLoops();
    var p = state.profile;
    var disc = Data.DISCIPLINES[p.discipline] || Data.DISCIPLINES.strength;
    var split = (Builder.SPLIT_STYLES && Builder.SPLIT_STYLES[p.splitStyle || 'auto']) || { name: 'Smart Default' };
    var pri = (Builder.PRIORITY_FOCUSES && Builder.PRIORITY_FOCUSES[p.priorityMuscle || 'none']) || { name: 'Balanced' };

    main.innerHTML =
      '<div class="plate stagger-item">' +
        '<div class="plate-header">' +
          '<div><div class="h-display">' + esc(p.name) + '</div></div>' +
          '<span class="badge badge-primary">' + (p.sex === 'female' ? 'Female' : 'Male') + '</span>' +
        '</div>' +
        '<div class="stat-grid-3">' +
          '<div class="stat-cell"><div class="stat-val">' + p.heightCm + '</div><div class="stat-lbl">Height (cm)</div></div>' +
          '<div class="stat-cell"><div class="stat-val">' + displayWeight(p.weightKg) + '</div><div class="stat-lbl">Weight (' + unitLabel() + ')</div></div>' +
          '<div class="stat-cell"><div class="stat-val">' + p.daysPerWeek + '</div><div class="stat-lbl">Days a week</div></div>' +
        '</div>' +
        '<div style="font-size:15px;color:var(--ink-dim);line-height:1.7;margin-bottom:12px;">' +
          '<div><strong>Goal:</strong> ' + esc(disc.name) + '</div>' +
          '<div><strong>Split:</strong> ' + esc(split.name) + '</div><div><strong>Focus:</strong> ' + esc(pri.name) + '</div>' +
          '<div><strong>Equipment:</strong> ' + esc({ hybrid: 'Gym and home', gym: 'Full gym', calisthenics: 'Pull-up bar at home', dumbbell: 'Dumbbells and a bench', armwrestling: 'Arm wrestling kit at home' }[p.equipment] || p.equipment) + '</div><div><strong>Sleep:</strong> ' + (p.recoveryMode === 'shift' ? 'Night shift or irregular' : 'Regular') + '</div>' +
        '</div>' +
        '<div style="font-size:13px;color:var(--ink-slate);margin-bottom:14px;">' + esc(disc.scienceNote) + '</div>' +
        '<button type="button" id="btn-open-tuner-prof" class="btn btn-primary btn-full btn-tactile">Change plan</button>' +
        '<button type="button" id="btn-recalibrate" class="btn btn-secondary btn-full btn-sm btn-tactile" style="margin-top:8px;">Redo the setup questions</button>' +
      '</div>' +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Today\'s weight</h2></div></div>' +
        '<div style="display:flex;gap:8px;">' +
          '<input id="inp-log-bw" class="iron-input mono" type="number" step="0.1" value="' + displayWeight(p.weightKg) + '" />' +
          '<button type="button" id="btn-save-bw" class="btn btn-secondary btn-tactile" style="flex:0 0 110px;">Save</button>' +
        '</div>' +
      '</div>' +

      '<div class="plate stagger-item" id="profile-update-plate">' +
        buildUpdatePlateHtml() +
      '</div>' +

      (state.isSample ? '' :
        '<div class="plate stagger-item">' +
          '<div class="plate-header"><div><h2 class="h-section">Show someone the app</h2>' +
            '<div class="list-sub">Opens a sample athlete with eight weeks of training. Your own data is not touched.</div></div></div>' +
          '<button type="button" id="btn-show-sample" class="btn btn-secondary btn-full btn-sm btn-tactile">Open sample athlete</button>' +
        '</div>') +

      '<div class="plate stagger-item">' +
        '<div class="plate-header"><div><h2 class="h-section">Backup</h2><div class="list-sub">Everything stays on this phone unless you export it.</div></div></div>' +
        '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
          '<button type="button" id="btn-export-json" class="btn btn-secondary btn-sm btn-tactile" style="flex:1;">Export</button>' +
          '<button type="button" id="btn-import-json" class="btn btn-secondary btn-sm btn-tactile" style="flex:1;">Restore</button>' +
        '</div>' +
        '<div class="mono" style="font-size:11px;color:var(--ink-slate);">IronPulse v' + esc(Updater.getCurrentVersion()) + ' (build ' + Updater.getCurrentVersionCode() + ')' + (Updater.getInstalledSigningSha256() ? ' · Key ' + Updater.getInstalledSigningSha256().slice(0, 8).toUpperCase() : '') + '</div>' +
      '</div>';

    document.getElementById('btn-open-tuner-prof').onclick = function () {
      Native.vibrateLight();
      openProgramTunerModal();
    };
    document.getElementById('btn-recalibrate').onclick = function () {
      Native.vibrateLight();
      openOnboarding(true);
    };
    wireUpdatePlateEvents();
    var sampleBtn = document.getElementById('btn-show-sample');
    if (sampleBtn) sampleBtn.onclick = function () { Native.vibrateLight(); enterSample(); };

    document.getElementById('btn-save-bw').onclick = function () {
      var v = Number(document.getElementById('inp-log-bw').value);
      if (v > 25) {
        state.profile.weightKg = toKg(v);
        state.bodyLogs.push({ date: todayStr(), weightKg: state.profile.weightKg });
        DB.saveState(state);
        Native.vibrateSetDone();
        FX.emitSetSparks();
        renderProfile(main);
      }
    };

    document.getElementById('btn-export-json').onclick = function () {
      var json = Native.exportBackup(state);
      openSimpleModal('Keep this somewhere safe', 'Backup ready', '<textarea class="iron-input mono" style="height:200px;font-size:11px;">' + esc(json) + '</textarea>');
    };

    document.getElementById('btn-import-json').onclick = function () {
      openSimpleModal('This replaces what is on this phone', 'Restore backup',
        '<textarea id="import-json-area" class="iron-input mono" style="height:180px;font-size:11px;" placeholder="Paste your IronPulse backup here" aria-label="Backup text"></textarea>' +
        '<button type="button" id="btn-confirm-import" class="btn btn-primary btn-full btn-tactile" style="margin-top:10px;">Restore</button><div id="import-error" role="alert" style="margin-top:10px;font-size:14px;color:#FCA5A5;"></div>'
      );
      document.getElementById('btn-confirm-import').onclick = function () {
        try {
          var parsed = JSON.parse(document.getElementById('import-json-area').value);
          if (!parsed || !parsed.profile) throw new Error('not a backup');
          state = DB.normalizeState(parsed);
          DB.saveState(state);
          closeModal();
          syncSampleBar();
          syncTopBar();
          renderTab('today', true);
          Native.vibratePR();
        } catch (e) {
          document.getElementById('import-error').textContent = 'That is not an IronPulse backup. Copy the whole exported text and try again.';
        }
      };
    };
  }

  // ============================================================
  // 3. ANIMATED EXERCISE TUTOR MODAL (60 FPS + FORM DOCTOR)
  // ============================================================
  function openSimpleModal(kicker, title, html) {
    modalOpen = true;
    document.getElementById('modal-kicker').textContent = kicker;
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = html;
    document.getElementById('modal-backdrop').classList.add('open');
  }

  function closeModal() {
    modalOpen = false;
    updateModalOpen = false;
    stopAllLoops();
    document.getElementById('modal-backdrop').classList.remove('open');
    // Restart active workout loop if active session is open underneath
    if (state.activeWorkout && document.getElementById('active-overlay').classList.contains('open')) {
      mountActiveTutorCanvas();
    } else if (currentTab === 'today' || currentTab === 'tutor') {
      resumeTabScenes();
    }
  }

  // Opening a sheet frees the 3D scenes underneath it; bring them back without losing the scroll position
  function resumeTabScenes() {
    var main = document.getElementById('main-view');
    var top = main.scrollTop;
    if (currentTab === 'today') renderToday(main, true);
    else if (explorerViewMode === '3d') renderTutor(main);
    main.scrollTop = top;
  }

  function openExerciseTutorModal(exId, initialSubTab) {
    var ex = Data.EXERCISE_MAP[exId];
    if (!ex) return;
    stopAllLoops();
    var subTab = initialSubTab || 'about';
    if (!state.favorites) state.favorites = [];
    var isFav = state.favorites.indexOf(ex.id) !== -1;
    var hist = DB.getExerciseHistory(state, ex.id);

    function renderSubView() {
      stopAllLoops();
      var stMode = (root.IronPulse3D && root.IronPulse3D.getGlobalStyle()) || 'porcelain';
      var bgMode = (root.IronPulse3D && root.IronPulse3D.getGlobalBackdrop()) || 'dark';
      var tabsHtml =
        '<div class="ex-subtabs">' +
          '<button type="button" class="ex-subtab-btn ' + (subTab === 'about' ? 'active' : '') + '" data-ex-sub="about">About</button>' +
          '<button type="button" class="ex-subtab-btn ' + (subTab === 'history' ? 'active' : '') + '" data-ex-sub="history">History (' + hist.length + ')</button>' +
          '<button type="button" class="ex-subtab-btn ' + (subTab === 'progress' ? 'active' : '') + '" data-ex-sub="progress">Progress</button>' +
        '</div>';

      var bodyHtml = '';
      if (subTab === 'about') {
        bodyHtml =
          '<div class="tutor-stage">' +
            '<div class="tutor-canvas-wrap ' + (bgMode === 'light' ? 'studio-light' : '') + '"><canvas id="modal-tutor-canvas"></canvas>' +
              '<div class="stage-hud-top">' +
                '<span class="stage-hud-chip"><span class="phase-dot live-dot"></span><span id="modal-phase-lbl">Lower</span></span>' +
                '<span class="stage-hud-chip">Tempo ' + ex.tempo + '</span>' +
              '</div>' +
              '<div class="cam-bar-3d">' +
                '<div class="cam-pill-group">' +
                  '<button type="button" class="cam-pill" data-mcam="front">Front</button>' +
                  '<button type="button" class="cam-pill active" data-mcam="threeq">3/4</button>' +
                  '<button type="button" class="cam-pill" data-mcam="side">Side</button>' +
                '</div>' +
                '<button type="button" id="modal-bg-btn" class="cam-pill" style="pointer-events:auto;background:rgba(7,8,11,0.76);color:#F5F7FA;border:1px solid rgba(255,255,255,0.12);">' + (bgMode === 'light' ? 'Dark' : 'Light') + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="tutor-controls">' +
              '<button type="button" id="modal-play-btn" class="btn btn-secondary btn-sm btn-tactile">Pause</button>' +
              '<div class="speed-group">' +
                '<button type="button" class="speed-btn" data-spd="0.5">0.5×</button>' +
                '<button type="button" class="speed-btn active" data-spd="1">1×</button>' +
                '<button type="button" class="speed-btn" data-spd="1.4">Fast</button>' +
              '</div>' +
              '<div class="speed-group">' +
                '<button type="button" class="speed-btn ' + (stMode === 'porcelain' ? 'active' : '') + '" data-mstyle="porcelain">Porcelain</button>' +
                '<button type="button" class="speed-btn ' + (stMode === 'clay' ? 'active' : '') + '" data-mstyle="clay">Clay</button>' +
                '<button type="button" class="speed-btn ' + (stMode === 'athlete' ? 'active' : '') + '" data-mstyle="athlete">Skin</button>' +
              '</div>' +
            '</div>' +
            '<div class="phase-scrubber">' +
              '<input id="modal-scrubber" type="range" min="0" max="100" value="0" />' +
              '<div class="phase-labels"><span>Start</span><span>Lower</span><span>Bottom</span><span>Finish</span></div>' +
            '</div>' +
          '</div>' +

          '<div class="action-strip">' +
            '<button type="button" id="btn-ex-fav" class="action-tile btn-tactile ' + (isFav ? 'fav-on' : '') + '">' +
              '<span style="font-size:16px;">' + (isFav ? '★' : '☆') + '</span><span>' + (isFav ? 'Saved' : 'Save') + '</span>' +
            '</button>' +
            '<button type="button" id="btn-ex-solo" class="action-tile btn-tactile">' +
              '<span style="font-size:16px;color:var(--signal-crimson);">▶</span><span>Train this</span>' +
            '</button>' +
            '<button type="button" id="btn-ex-hist-jump" class="action-tile btn-tactile">' +
              '<span style="font-size:16px;">↗</span><span>Progress</span>' +
            '</button>' +
          '</div>' +

          '<div class="h-kicker" style="margin-bottom:8px;">Muscles worked</div>' +
          '<div class="badge-row" style="margin-bottom:14px;">' +
            ex.primary.map(function (m) { return '<span class="badge badge-primary">Main: ' + esc((Data.MUSCLES[m] || {}).name || m) + '</span>'; }).join('') +
            ex.secondary.map(function (m) { return '<span class="badge badge-secondary">Helps: ' + esc((Data.MUSCLES[m] || {}).name || m) + '</span>'; }).join('') +
            ex.stabilizers.map(function (m) { return '<span class="badge badge-stabilizer">Steadies: ' + esc((Data.MUSCLES[m] || {}).name || m) + '</span>'; }).join('') +
          '</div>' +

          '<div class="plate" style="padding:14px;margin-bottom:12px;">' +
            '<div class="h-kicker" style="margin-bottom:4px;">Breathing</div>' +
            '<div style="font-size:13px;color:var(--ink-dim);">' + esc(ex.breathing) + '</div>' +
          '</div>' +

          '<div class="h-kicker" style="margin-bottom:8px;">How to do it</div>' +
          '<ul class="cue-list" style="margin-bottom:14px;">' +
            ex.cues.map(function (c, i) {
              return '<li class="cue-item"><span class="cue-num">' + (i + 1) + '</span><span>' + esc(c) + '</span></li>';
            }).join('') +
          '</ul>' +

          '<div class="h-kicker" style="margin-bottom:8px;">Common mistakes</div>' +
          ex.mistakes.map(function (m) {
            return '<div class="mistake-box"><div class="mistake-bad">✕ ' + esc(m.bad) + '</div><div class="mistake-fix">✓ ' + esc(m.fix) + '</div></div>';
          }).join('') +

          '<div class="plate" style="padding:14px;margin-top:12px;margin-bottom:0;">' +
            '<div class="h-kicker" style="margin-bottom:6px;">Easier and harder versions</div>' +
            '<div style="font-size:14px;color:var(--ink-slate);">Easier: <span style="color:var(--ink-chalk);">' + esc(ex.ladder.easier) + '</span></div>' +
            '<div style="font-size:14px;color:var(--ink-slate);margin:4px 0;">This one: <strong style="color:var(--ink-chalk);">' + esc(ex.ladder.current) + '</strong></div>' +
            '<div style="font-size:14px;color:var(--ink-slate);">Harder: <span style="color:var(--ink-chalk);">' + esc(ex.ladder.harder) + '</span></div>' +
          '</div>';
      } else if (subTab === 'history') {
        if (hist.length === 0) {
          bodyHtml = '<div class="plate"><div class="h-section" style="margin-bottom:6px;">Nothing logged yet</div>' +
            '<div style="font-size:13px;color:var(--ink-slate);margin-bottom:14px;">Log a working set of ' + esc(ex.name) + ' and every session shows up here.</div>' +
            '<button type="button" id="btn-ex-solo-empty" class="btn btn-primary btn-full btn-tactile">Train this now</button></div>';
        } else {
          bodyHtml = hist.slice().reverse().map(function (h) {
            var dt = new Date(h.date || Date.now());
            var setsHtml = (h.sets || []).filter(function (s) { return s.done; }).map(function (s, idx) {
              var e1 = s.weight > 0 ? Prog.epley1RM(s.weight, s.reps) : 0;
              return '<div style="display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid var(--line-steel);font-size:13px;">' +
                '<span class="mono" style="color:var(--ink-slate);">' + (s.warmup ? 'Warmup' : ('Set ' + (idx + 1))) + '</span>' +
                '<span class="mono" style="font-weight:700;">' + displayWeight(s.weight) + ' ' + unitLabel() + ' × ' + s.reps + (s.rir ? (', ' + s.rir + ' left') : '') + '</span>' +
                '<span class="mono" style="color:var(--ink-slate);">' + (e1 > 0 ? ('max ' + displayWeight(e1)) : '') + '</span>' +
              '</div>';
            }).join('');
            return '<div class="plate" style="padding:14px;"><div class="h-kicker" style="margin-bottom:8px;">' + dt.toLocaleDateString() + '</div>' + setsHtml + '</div>';
          }).join('');
        }
      } else {
        var pr = state.prs && state.prs[ex.id];
        bodyHtml =
          '<div class="stat-grid-3">' +
            '<div class="stat-cell"><div class="stat-val" style="font-size:17px;">' + (pr ? (displayWeight(pr.e1rm) + ' ' + unitLabel()) : '--') + '</div><div class="stat-lbl">Est. 1-rep max</div></div>' +
            '<div class="stat-cell"><div class="stat-val" style="font-size:17px;">' + (pr ? (displayWeight(pr.weight) + '×' + pr.reps) : '--') + '</div><div class="stat-lbl">Best set</div></div>' +
            '<div class="stat-cell"><div class="stat-val" style="font-size:17px;">' + hist.length + '</div><div class="stat-lbl">Sessions</div></div>' +
          '</div>' +
          '<div class="plate" style="padding:14px;">' +
            '<div class="h-kicker" style="margin-bottom:8px;">Estimated 1-rep max</div>' +
            '<div class="chart-box"><canvas id="modal-ex-1rm-chart"></canvas></div>' +
          '</div>';
      }

      document.getElementById('modal-body').innerHTML = tabsHtml + bodyHtml;

      document.querySelectorAll('[data-ex-sub]').forEach(function (b) {
        b.onclick = function () {
          subTab = b.getAttribute('data-ex-sub');
          Native.vibrateLight();
          renderSubView();
        };
      });

      if (subTab === 'about') {
        var cv = document.getElementById('modal-tutor-canvas');
        var scrub = document.getElementById('modal-scrubber');
        var pLbl = document.getElementById('modal-phase-lbl');
        var loop = Rig.createTutorLoop(cv, function () {
          return { exercise: ex, sex: state.profile.sex, physique: (root.IronPulse3D && root.IronPulse3D.getGlobalPhysique()) || state.profile.discipline, opts: { showVectors: true } };
        }, function (frame, u) {
          if (pLbl) pLbl.textContent = phaseLabel(frame.phase);
          if (scrub && !loop.isPaused()) scrub.value = Math.round(u * 100);
        });
        activeLoops.push(loop);

        document.getElementById('modal-play-btn').onclick = function (e) {
          var next = !loop.isPaused();
          loop.setPaused(next);
          e.target.textContent = next ? 'Play' : 'Pause';
          Native.vibrateLight();
        };
        scrub.oninput = function () {
          loop.setPaused(true);
          document.getElementById('modal-play-btn').textContent = 'Play';
          loop.setProgress(Number(scrub.value) / 100);
        };
        document.querySelectorAll('#modal-body [data-spd]').forEach(function (b) {
          b.onclick = function () {
            document.querySelectorAll('#modal-body [data-spd]').forEach(function (x) { x.classList.remove('active'); });
            b.classList.add('active');
            loop.setSpeed(Number(b.getAttribute('data-spd')));
            Native.vibrateLight();
          };
        });
        document.querySelectorAll('#modal-body [data-mcam]').forEach(function (b) {
          b.onclick = function () {
            document.querySelectorAll('#modal-body [data-mcam]').forEach(function (x) { x.classList.remove('active'); });
            b.classList.add('active');
            if (loop.setPresetView) loop.setPresetView(b.getAttribute('data-mcam'));
            Native.vibrateLight();
          };
        });
        document.querySelectorAll('#modal-body [data-mstyle]').forEach(function (b) {
          b.onclick = function () {
            document.querySelectorAll('#modal-body [data-mstyle]').forEach(function (x) { x.classList.remove('active'); });
            b.classList.add('active');
            if (root.IronPulse3D) root.IronPulse3D.setGlobalStyle(b.getAttribute('data-mstyle'));
            Native.vibrateLight();
          };
        });
        var mBg = document.getElementById('modal-bg-btn');
        if (mBg) {
          mBg.onclick = function () {
            if (!root.IronPulse3D) return;
            var nxt = root.IronPulse3D.getGlobalBackdrop() === 'light' ? 'dark' : 'light';
            root.IronPulse3D.setGlobalBackdrop(nxt);
            mBg.textContent = nxt === 'light' ? 'Dark' : 'Studio';
            Native.vibrateLight();
          };
        }
        document.getElementById('btn-ex-fav').onclick = function () {
          var idx = state.favorites.indexOf(ex.id);
          if (idx === -1) { state.favorites.push(ex.id); isFav = true; }
          else { state.favorites.splice(idx, 1); isFav = false; }
          DB.saveState(state);
          Native.vibrateSetDone();
          renderSubView();
        };
        document.getElementById('btn-ex-solo').onclick = function () {
          closeModal();
          startNewWorkoutSession({
            title: ex.name,
            focus: 'Single exercise',
            exercises: [{ exerciseId: ex.id, sets: 3, repRange: [8, 12], rest: ex.rest || 120, tempo: ex.tempo, rirTarget: '1-2 RIR' }]
          });
        };
        document.getElementById('btn-ex-hist-jump').onclick = function () {
          subTab = 'progress';
          Native.vibrateLight();
          renderSubView();
        };
      } else if (subTab === 'history') {
        var soloEmpty = document.getElementById('btn-ex-solo-empty');
        if (soloEmpty) {
          soloEmpty.onclick = function () {
            closeModal();
            startNewWorkoutSession({
              title: ex.name,
              focus: 'Single exercise',
              exercises: [{ exerciseId: ex.id, sets: 3, repRange: [8, 12], rest: ex.rest || 120, tempo: ex.tempo, rirTarget: '1-2 RIR' }]
            });
          };
        }
      } else if (subTab === 'progress' && Charts) {
        var pts = [];
        hist.forEach(function (h) {
          var best = 0;
          (h.sets || []).forEach(function (st) {
            if (st.done && !st.warmup) {
              var val = st.weight > 0 ? Prog.epley1RM(st.weight, st.reps) : st.reps;
              if (val > best) best = val;
            }
          });
          if (best > 0) {
            var dt = new Date(h.date || Date.now());
            pts.push({ label: shortDate(dt), value: (ex.bodyweight && best < 40) ? best : displayWeight(best) });
          }
        });
        Charts.drawLineChart(document.getElementById('modal-ex-1rm-chart'), pts, {
          color: '#E8412C',
          unit: unitForChart(ex.id, pts),
          emptyText: 'Log this lift to see your trend'
        });
      }
    }

    openSimpleModal(EQUIP_LABELS[ex.equipment] || titleCase(ex.equipment), ex.name, '');
    renderSubView();
  }

  // ============================================================
  // 4. ACTIVE WORKOUT LOGGER (FOCUS MODE + HYPE FX + TEMPO RAIL)
  // ============================================================
  function startNewWorkoutSession(day) {
    var exercises = day.exercises.map(function (item) {
      var ex = Data.EXERCISE_MAP[item.exerciseId];
      var hist = DB.getExerciseHistory(state, item.exerciseId);
      var rec = Prog.recommendNextTarget(hist, item.repRange, ex.bodyweight, ex.category);
      var sets = [];
      for (var i = 0; i < item.sets; i++) {
        sets.push({
          warmup: false,
          weight: rec.weight,
          reps: rec.reps,
          rir: '1-2',
          done: false,
          isPR: false
        });
      }
      return {
        exerciseId: ex.id,
        repRange: item.repRange,
        rest: item.rest,
        tempo: item.tempo,
        targetBadge: rec.badge,
        targetReason: rec.reason,
        sets: sets
      };
    });

    state.activeWorkout = {
      title: day.title,
      focus: day.focus,
      startedAt: Date.now(),
      exercises: exercises,
      newPRs: []
    };
    activeWorkoutExerciseIdx = 0;
    DB.saveState(state);
    Native.vibrateSetDone();
    openActiveWorkoutUI();
  }

  function openActiveWorkoutUI() {
    if (!state.activeWorkout) return;
    Native.setKeepScreenOn(true);
    document.getElementById('active-session-title').textContent = state.activeWorkout.title;
    document.getElementById('active-overlay').classList.add('open');
    startSessionClock();
    renderActiveWorkoutBody();
  }

  function startSessionClock() {
    if (sessionClockInterval) clearInterval(sessionClockInterval);
    function updateClock() {
      if (!state.activeWorkout) return;
      var sec = Math.floor((Date.now() - state.activeWorkout.startedAt) / 1000);
      var el = document.getElementById('active-clock');
      if (el) el.textContent = fmtTime(sec);
    }
    updateClock();
    sessionClockInterval = setInterval(updateClock, 1000);
  }

  // The countdown is measured against the clock, not counted in ticks:
  // Android slows page timers when the screen is off or another app is open.
  var restEndsAt = 0;
  var restTotal = 90;
  function paintRest() {
    var remaining = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
    document.getElementById('rest-countdown').textContent = fmtTime(remaining);
    document.getElementById('rest-progress').style.width = Math.max(0, (remaining / restTotal) * 100) + '%';
    if (remaining > 0) return;
    stopRestTimer();
    Native.vibrateRestEnd();
    Native.playTone('rest');
  }
  function stopRestTimer() {
    if (restTimerInterval) clearInterval(restTimerInterval);
    restTimerInterval = null;
    document.getElementById('rest-bar').style.display = 'none';
  }
  function triggerRestTimer(seconds) {
    stopRestTimer();
    restTotal = Math.max(15, seconds || 90);
    restEndsAt = Date.now() + restTotal * 1000;
    document.getElementById('rest-bar').style.display = 'flex';
    paintRest();
    restTimerInterval = setInterval(paintRest, 500);
  }

  document.getElementById('btn-rest-minus').onclick = function () {
    restEndsAt = Math.max(Date.now() + 1000, restEndsAt - 15000);
    Native.vibrateLight();
    paintRest();
  };
  document.getElementById('btn-rest-plus').onclick = function () {
    restEndsAt += 15000;
    restTotal = Math.max(restTotal, Math.ceil((restEndsAt - Date.now()) / 1000));
    Native.vibrateLight();
    paintRest();
  };
  document.getElementById('btn-rest-skip').onclick = function () {
    stopRestTimer();
    Native.vibrateLight();
  };

  function mountActiveTutorCanvas() {
    stopAllLoops();
    if (!state.activeWorkout) return;
    var item = state.activeWorkout.exercises[activeWorkoutExerciseIdx];
    var ex = Data.EXERCISE_MAP[item.exerciseId];
    var cv = document.getElementById('active-tutor-canvas');
    if (!cv || !ex) return;
    // Stopping a scene releases its WebGL context for good, so a remount needs a fresh canvas
    var freshCanvas = cv.cloneNode(false);
    cv.parentNode.replaceChild(freshCanvas, cv);
    cv = freshCanvas;

    var phaseEl = document.getElementById('active-phase-lbl');
    var segEcc = document.getElementById('tseg-ecc');
    var segPau = document.getElementById('tseg-pau');
    var segCon = document.getElementById('tseg-con');
    var segTop = document.getElementById('tseg-top');

    var lastPhase = '';
    var lp = Rig.createTutorLoop(cv, function () {
      return { exercise: ex, sex: state.profile.sex, physique: (root.IronPulse3D && root.IronPulse3D.getGlobalPhysique()) || state.profile.discipline, opts: { showVectors: true } };
    }, function (frame) {
      if (phaseEl) phaseEl.textContent = phaseLabel(frame.phase);
      if (state.tempoBeepOn && frame.phase !== lastPhase) {
        lastPhase = frame.phase;
        if (frame.phase === 'DRIVE / LOCKOUT') Native.playTone('peak');
        else if (frame.phase === 'ECCENTRIC' || frame.phase === 'PEAK TENSION') Native.playTone('tick');
      }
      if (segEcc) {
        segEcc.className = 'tempo-seg' + (frame.phase === 'ECCENTRIC' ? ' active-ecc' : '');
        segPau.className = 'tempo-seg' + (frame.phase === 'PEAK TENSION' ? ' active-pause' : '');
        segCon.className = 'tempo-seg' + (frame.phase === 'DRIVE / LOCKOUT' ? ' active-con' : '');
        segTop.className = 'tempo-seg' + (frame.phase === 'RESET / BRACE' ? ' active-top' : '');
      }
    });
    activeLoops.push(lp);
    document.querySelectorAll('[data-aw-cam]').forEach(function (b) {
      b.onclick = function () {
        document.querySelectorAll('[data-aw-cam]').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        if (lp.setPresetView) lp.setPresetView(b.getAttribute('data-aw-cam'));
        Native.vibrateLight();
      };
    });
    document.querySelectorAll('[data-aw-style]').forEach(function (b) {
      b.onclick = function () {
        document.querySelectorAll('[data-aw-style]').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        if (root.IronPulse3D) root.IronPulse3D.setGlobalStyle(b.getAttribute('data-aw-style'));
        Native.vibrateLight();
      };
    });
  }

  // "Standing Barbell Overhead Press" -> "Overhead Press", so tabs name the lift and not the equipment
  function shortLift(name) {
    return name.split(' / ').pop().replace(/\s*\(.*\)/, '').split(' ').slice(-2).join(' ');
  }

  function rirLabel(rir) { return esc(rir) + ' left'; }

  function scoreSet(ex, weight, reps) {
    return ex.bodyweight && weight === 0 ? reps : Prog.epley1RM(weight, reps);
  }

  // Un-ticking a set must also take back the record it set, so records are rebuilt from what was really done
  function rebuildRecord(ex) {
    var best = null;
    function consider(items, date) {
      (items || []).forEach(function (it) {
        if (it.exerciseId !== ex.id) return;
        (it.sets || []).forEach(function (st) {
          if (!st.done || st.warmup) return;
          var score = scoreSet(ex, st.weight, st.reps);
          if (score > 0 && (!best || score > best.score)) {
            best = { score: score, weight: st.weight, reps: st.reps, date: date };
          }
        });
      });
    }
    state.sessions.forEach(function (s) { consider(s.exercises, s.completedAt); });
    consider(state.activeWorkout && state.activeWorkout.exercises, Date.now());
    if (best) state.prs[ex.id] = { weight: best.weight, reps: best.reps, e1rm: Prog.epley1RM(best.weight, best.reps), date: best.date };
    else delete state.prs[ex.id];
  }

  function renderActiveWorkoutBody() {
    var aw = state.activeWorkout;
    if (!aw) return;
    var item = aw.exercises[activeWorkoutExerciseIdx];
    var ex = Data.EXERCISE_MAP[item.exerciseId];
    var body = document.getElementById('active-body');

    var pills = '<div class="day-strip">' + aw.exercises.map(function (it, idx) {
      var doneCount = it.sets.filter(function (s) { return s.done && !s.warmup; }).length;
      var workCount = it.sets.filter(function (s) { return !s.warmup; }).length;
      var allDone = doneCount >= workCount && workCount > 0;
      return '<button type="button" class="day-pill btn-tactile ' + (idx === activeWorkoutExerciseIdx ? 'active' : '') + '" data-aw-ex="' + idx + '">' +
        '<div class="day-pill-num">' + (allDone ? '✓ Done' : (doneCount + ' of ' + workCount)) + '</div>' +
        '<div class="day-pill-name">' + esc(shortLift(Data.EXERCISE_MAP[it.exerciseId].name)) + '</div>' +
      '</button>';
    }).join('') + '</div>';

    var setRows = item.sets.map(function (st, sIdx) {
      var label = st.warmup ? 'W' : String(item.sets.slice(0, sIdx + 1).filter(function (x) { return !x.warmup; }).length);
      return '<div class="set-row ' + (st.done ? 'done' : '') + (st.warmup ? ' warmup' : '') + '" data-set-idx="' + sIdx + '">' +
        '<div class="set-num">' + label + (st.isPR ? '<div class="pr-tag" style="font-size:11px;color:var(--signal-amber);">Best</div>' : '') + '</div>' +
        '<div class="stepper">' +
          '<button type="button" data-w-step="-1" aria-label="Less weight">−</button>' +
          '<input type="number" step="0.5" inputmode="decimal" aria-label="Weight" data-w-inp value="' + displayWeight(st.weight) + '" />' +
          '<button type="button" data-w-step="1" aria-label="More weight">+</button>' +
        '</div>' +
        '<div class="stepper">' +
          '<button type="button" data-r-step="-1" aria-label="Fewer reps">−</button>' +
          '<input type="number" inputmode="numeric" aria-label="Reps" data-r-inp value="' + st.reps + '" />' +
          '<button type="button" data-r-step="1" aria-label="More reps">+</button>' +
        '</div>' +
        '<button type="button" class="rir-btn btn-tactile" data-rir-cycle>' + rirLabel(st.rir) + '</button>' +
        '<button type="button" class="set-check btn-tactile" aria-label="Set done" aria-pressed="' + !!st.done + '" data-set-toggle>' + (st.done ? '✓' : '') + '</button>' +
      '</div>';
    }).join('');

    var awSt = (root.IronPulse3D && root.IronPulse3D.getGlobalStyle()) || 'porcelain';
    var awBg = (root.IronPulse3D && root.IronPulse3D.getGlobalBackdrop()) || 'dark';
    body.innerHTML =
      pills +
      '<div class="tutor-stage">' +
        '<div class="tutor-canvas-wrap ' + (awBg === 'light' ? 'studio-light' : '') + '" style="aspect-ratio:16/11.5;"><canvas id="active-tutor-canvas"></canvas>' +
          '<div class="stage-hud-top">' +
            '<span class="stage-hud-chip"><span class="phase-dot live-dot"></span><span id="active-phase-lbl">Lower</span></span>' +
            '<span class="stage-hud-chip">Tempo ' + esc(item.tempo) + '</span>' +
          '</div>' +
          '<div class="cam-bar-3d">' +
            '<div class="cam-pill-group">' +
              '<button type="button" class="cam-pill active" data-aw-cam="threeq">3/4</button>' +
              '<button type="button" class="cam-pill" data-aw-cam="side">Side</button>' +
              '<button type="button" class="cam-pill" data-aw-cam="front">Front</button>' +
            '</div>' +
            '<div class="cam-pill-group">' +
              '<button type="button" class="cam-pill ' + (awSt === 'porcelain' ? 'active' : '') + '" data-aw-style="porcelain">Porcelain</button>' +
              '<button type="button" class="cam-pill ' + (awSt === 'clay' ? 'active' : '') + '" data-aw-style="clay">Clay</button>' +
              '<button type="button" class="cam-pill ' + (awSt === 'athlete' ? 'active' : '') + '" data-aw-style="athlete">Skin</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="tempo-rail">' +
        '<div id="tseg-ecc" class="tempo-seg">Lower</div>' +
        '<div id="tseg-pau" class="tempo-seg">Pause</div>' +
        '<div id="tseg-con" class="tempo-seg">Lift</div>' +
        '<div id="tseg-top" class="tempo-seg">Reset</div>' +
      '</div>' +

      '<div class="plate" style="padding:16px;">' +
        '<div>' +
          '<div class="h-section" style="font-size:19px;">' + esc(ex.name) + '</div>' +
          '<div class="ex-muscle-line" style="margin-top:5px;">' +
            '<span class="m-dot"></span><span>' + esc((Data.MUSCLES[ex.primary[0]] || {}).name || ex.primary[0]) + '</span>' +
            '<span style="color:var(--ink-slate);">' + esc(item.targetBadge) + '</span>' +
          '</div>' +
          '<div style="font-size:12px;color:var(--ink-slate);margin-top:5px;">' + esc(item.targetReason) + '</div>' +
        '</div>' +

        '<div class="aw-action-bar">' +
          '<button type="button" id="btn-aw-beep" class="aw-action-btn btn-tactile ' + (state.tempoBeepOn ? 'on' : '') + '">' + (state.tempoBeepOn ? 'Beeps on' : 'Tempo beeps') + '</button>' +
          '<button type="button" id="btn-aw-form" class="aw-action-btn btn-tactile">How to</button>' +
          '<button type="button" id="btn-aw-swap" class="aw-action-btn btn-tactile">Swap lift</button>' +
        '</div>' +

        '<div class="set-table-head">' +
          '<div style="text-align:center;">Set</div><div>' + unitLabel() + '</div><div>Reps</div><div>Reps left</div><div style="text-align:center;">Done</div>' +
        '</div>' +
        setRows +

        '<div style="display:flex;gap:8px;margin-top:12px;">' +
          '<button type="button" id="btn-add-warmup" class="btn btn-ghost btn-sm btn-tactile" style="flex:1;">Add warm-up</button>' +
          '<button type="button" id="btn-add-set" class="btn btn-secondary btn-sm btn-tactile" style="flex:1;">Add set</button>' +
        '</div>' +
      '</div>';

    mountActiveTutorCanvas();

    // Wire switch exercise
    body.querySelectorAll('[data-aw-ex]').forEach(function (b) {
      b.onclick = function () {
        activeWorkoutExerciseIdx = Number(b.getAttribute('data-aw-ex'));
        Native.vibrateLight();
        renderActiveWorkoutBody();
      };
    });

    document.getElementById('btn-aw-beep').onclick = function () {
      state.tempoBeepOn = !state.tempoBeepOn;
      DB.saveState(state);
      Native.vibrateLight();
      if (state.tempoBeepOn) Native.playTone('tick');
      renderActiveWorkoutBody();
    };
    document.getElementById('btn-aw-form').onclick = function () {
      openExerciseTutorModal(ex.id);
    };

    document.getElementById('btn-aw-swap').onclick = function () {
      var swaps = (ex.swapIds || []).map(function (id) { return Data.EXERCISE_MAP[id]; }).filter(Boolean);
      var swapHtml = '<div class="option-grid single">' + swaps.map(function (s) {
        return '<button type="button" class="option-card btn-tactile" data-pick-swap="' + s.id + '">' +
          '<div class="option-card-title">' + esc(s.name) + '</div>' +
          '<div class="option-card-sub">' + esc(EQUIP_LABELS[s.equipment] || titleCase(s.equipment)) + ', ' + esc((Data.MUSCLES[s.primary[0]] || {}).name || s.primary[0]) + '</div>' +
        '</button>';
      }).join('') + '</div>';
      openSimpleModal('Instead of ' + ex.name, 'Swap lift', swapHtml);
      document.querySelectorAll('[data-pick-swap]').forEach(function (b) {
        b.onclick = function () {
          var newId = b.getAttribute('data-pick-swap');
          var nextEx = Data.EXERCISE_MAP[newId];
          var rec = Prog.recommendNextTarget(DB.getExerciseHistory(state, newId), item.repRange, nextEx.bodyweight, nextEx.category);
          var doneSets = item.sets.filter(function (x) { return x.done; });
          var openCount = Math.max(1, item.sets.filter(function (x) { return !x.done && !x.warmup; }).length);
          var freshSets = [];
          for (var n = 0; n < openCount; n++) {
            freshSets.push({ warmup: false, weight: rec.weight, reps: rec.reps, rir: '1-2', done: false, isPR: false });
          }
          var swapped = {
            exerciseId: newId, repRange: item.repRange, rest: nextEx.rest || item.rest, tempo: nextEx.tempo || item.tempo,
            targetBadge: rec.badge, targetReason: rec.reason, sets: freshSets
          };
          // Sets already done stay credited to the lift they were done on
          if (doneSets.length > 0) {
            item.sets = doneSets;
            aw.exercises.splice(activeWorkoutExerciseIdx + 1, 0, swapped);
            activeWorkoutExerciseIdx++;
          } else {
            aw.exercises[activeWorkoutExerciseIdx] = swapped;
          }
          DB.saveState(state);
          closeModal();
          Native.vibrateSetDone();
          renderActiveWorkoutBody();
        };
      });
    };

    document.getElementById('btn-add-warmup').onclick = function () {
      var firstWork = item.sets.find(function (s) { return !s.warmup; });
      var wups = Prog.generateWarmups(firstWork ? firstWork.weight : 20, ex.bodyweight);
      wups.reverse().forEach(function (w) {
        item.sets.unshift({ warmup: true, weight: w.weight, reps: w.reps, rir: '3+', done: false, isPR: false });
      });
      DB.saveState(state);
      Native.vibrateLight();
      renderActiveWorkoutBody();
    };

    document.getElementById('btn-add-set').onclick = function () {
      var last = item.sets[item.sets.length - 1] || { weight: ex.bodyweight ? 0 : 20, reps: item.repRange[0], rir: '1-2' };
      item.sets.push({ warmup: false, weight: last.weight, reps: last.reps, rir: last.rir, done: false, isPR: false });
      DB.saveState(state);
      Native.vibrateLight();
      renderActiveWorkoutBody();
    };

    // Wire individual set controls
    body.querySelectorAll('.set-row').forEach(function (row) {
      var sIdx = Number(row.getAttribute('data-set-idx'));
      var st = item.sets[sIdx];

      row.querySelectorAll('[data-w-step]').forEach(function (btn) {
        btn.onclick = function () {
          var delta = Number(btn.getAttribute('data-w-step'));
          st.weight = Math.max(0, toKg(displayWeight(st.weight) + delta * (state.profile.unit === 'lb' ? 5 : 2.5)));
          row.querySelector('[data-w-inp]').value = displayWeight(st.weight);
          DB.saveState(state);
          Native.vibrateLight();
        };
      });

      row.querySelector('[data-w-inp]').onchange = function (e) {
        st.weight = Math.max(0, toKg(e.target.value));
        DB.saveState(state);
      };

      row.querySelectorAll('[data-r-step]').forEach(function (btn) {
        btn.onclick = function () {
          var delta = Number(btn.getAttribute('data-r-step'));
          st.reps = Math.max(1, (Number(st.reps) || 1) + delta);
          row.querySelector('[data-r-inp]').value = st.reps;
          DB.saveState(state);
          Native.vibrateLight();
        };
      });

      row.querySelector('[data-r-inp]').onchange = function (e) {
        st.reps = Math.max(1, Number(e.target.value) || 1);
        DB.saveState(state);
      };

      row.querySelector('[data-rir-cycle]').onclick = function (e) {
        var order = ['3+', '1-2', '0'];
        st.rir = order[(order.indexOf(st.rir) + 1) % order.length];
        e.target.textContent = rirLabel(st.rir);
        DB.saveState(state);
        Native.vibrateLight();
      };

      row.querySelector('[data-set-toggle]').onclick = function (evt) {
        st.done = !st.done;
        if (st.done) {
          var rect = evt.target.getBoundingClientRect();
          // PR Detection on working sets
          var isNewPR = false;
          if (!st.warmup) {
            var score = scoreSet(ex, st.weight, st.reps);
            var prev = state.prs[ex.id];
            var prevScore = prev ? (ex.bodyweight && prev.weight === 0 ? prev.reps : prev.e1rm) : 0;
            if (score > prevScore && score > 0) {
              isNewPR = true;
              st.isPR = true;
              state.prs[ex.id] = { weight: st.weight, reps: st.reps, e1rm: Prog.epley1RM(st.weight, st.reps), date: Date.now() };
              aw.newPRs = aw.newPRs.filter(function (x) { return x.name !== ex.name; });
              aw.newPRs.push({ name: ex.name, weight: st.weight, reps: st.reps });
            }
          }
          if (isNewPR) {
            Native.vibratePR();
            Native.playTone('pr');
            FX.emitPRIgnition(shortLift(ex.name) + ', ' + (st.weight > 0 ? displayWeight(st.weight) + ' ' + unitLabel() + ' × ' + st.reps : st.reps + ' reps'));
          } else {
            Native.vibrateSetDone();
            Native.playTone('peak');
            FX.emitSetSparks(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
          }
          if (!st.warmup) triggerRestTimer(item.rest);
        } else if (st.isPR) {
          st.isPR = false;
          rebuildRecord(ex);
          aw.newPRs = aw.newPRs.filter(function (x) { return x.name !== ex.name; });
          var stillBest = item.sets.filter(function (x) { return x.done && x.isPR; }).pop();
          if (stillBest) aw.newPRs.push({ name: ex.name, weight: stillBest.weight, reps: stillBest.reps });
        }
        DB.saveState(state);
        renderActiveWorkoutBody();
      };
    });
  }

  function closeActiveOverlay(keepSaved) {
    stopAllLoops();
    if (sessionClockInterval) clearInterval(sessionClockInterval);
    stopRestTimer();
    document.getElementById('active-overlay').classList.remove('open');
    Native.setKeepScreenOn(false);
    if (!keepSaved) {
      state.activeWorkout = null;
      DB.saveState(state);
    }
    renderTab('today', true);
  }

  document.getElementById('btn-close-workout').onclick = function () {
    // Keeps workout safely persisted for instant resume
    closeActiveOverlay(true);
  };

  document.getElementById('btn-finish-workout').onclick = function () {
    var aw = state.activeWorkout;
    if (!aw) return;
    var durationSec = Math.max(60, Math.floor((Date.now() - aw.startedAt) / 1000));
    var completedSets = 0;
    var totalVolumeKg = 0;

    aw.exercises.forEach(function (it) {
      it.sets.forEach(function (st) {
        if (st.done && !st.warmup) {
          completedSets++;
          var load = st.weight > 0 ? st.weight : (state.profile.weightKg * 0.65);
          totalVolumeKg += load * st.reps;
        }
      });
    });

    if (completedSets === 0) {
      openSimpleModal('No sets ticked yet', 'Leave this session?',
        '<p style="font-size:15px;color:var(--ink-dim);margin-bottom:16px;">There is nothing to save. You can keep going, or close the session without logging it.</p>' +
        '<button type="button" id="btn-keep-going" class="btn btn-primary btn-full btn-tactile">Keep going</button>' +
        '<button type="button" id="btn-discard" class="btn btn-secondary btn-full btn-tactile" style="margin-top:8px;">Close without logging</button>');
      document.getElementById('btn-keep-going').onclick = closeModal;
      document.getElementById('btn-discard').onclick = function () {
        document.getElementById('active-overlay').classList.remove('open');
        closeModal();
        closeActiveOverlay(false);
      };
      return;
    }

    var record = {
      id: 'sess_' + Date.now(),
      title: aw.title,
      completedAt: Date.now(),
      durationSec: durationSec,
      completedSets: completedSets,
      totalVolumeKg: Math.round(totalVolumeKg),
      exercises: aw.exercises
    };

    state.sessions.push(record);
    // Advance next scheduled day automatically
    if (state.program && state.program.days.length > 0) {
      state.selectedDayIndex = ((state.selectedDayIndex || 0) + 1) % state.program.days.length;
    }
    var prs = aw.newPRs || [];
    state.activeWorkout = null;
    DB.saveState(state);

    closeActiveOverlay(false);
    showVictoryOverlay(record, prs);
  };

  function showVictoryOverlay(record, prs) {
    victoryOpen = true;
    document.getElementById('victory-title').textContent = record.title;
    document.getElementById('victory-stats').innerHTML =
      '<div class="stat-cell"><div class="stat-val">' + record.completedSets + '</div><div class="stat-lbl">Sets</div></div>' +
      '<div class="stat-cell"><div class="stat-val">' + fmtNumber(displayWeight(record.totalVolumeKg)) + '</div><div class="stat-lbl">' + unitLabel() + ' lifted</div></div>' +
      '<div class="stat-cell"><div class="stat-val">' + fmtTime(record.durationSec) + '</div><div class="stat-lbl">Time</div></div>';

    document.getElementById('victory-prs').innerHTML = prs.length > 0
      ? '<div class="plate" style="padding:14px;margin-bottom:0;background:var(--bg-knurl);"><div class="list-title">' + (prs.length === 1 ? 'New record' : prs.length + ' new records') + '</div>' +
        prs.slice(0, 3).map(function (p) {
          return '<div style="font-size:14px;color:var(--ink-dim);margin-top:4px;">' + esc(p.name) + ', ' + (p.weight > 0 ? displayWeight(p.weight) + ' ' + unitLabel() + ' × ' + p.reps : p.reps + ' reps') + '</div>';
        }).join('') + '</div>'
      : '<div style="font-size:13px;color:var(--ink-slate);">Your recovery map is up to date. Eat, sleep, repeat.</div>';

    document.getElementById('victory-overlay').classList.add('open');
    Native.vibratePR();
    Native.playTone('pr');
    FX.emitVictoryBlast();
  }

  document.getElementById('btn-victory-done').onclick = function () {
    victoryOpen = false;
    document.getElementById('victory-overlay').classList.remove('open');
    renderTab('today', true);
  };

  // ============================================================
  // 5. GLOBAL CONTROLS & HARDWARE BACK-BUTTON INTEGRATION
  // ============================================================
  document.getElementById('modal-close').onclick = closeModal;
  document.getElementById('modal-backdrop').onclick = function (e) {
    if (e.target.id === 'modal-backdrop') closeModal();
  };

  document.getElementById('btn-model-male').onclick = function () { setModelSex('male'); };
  document.getElementById('btn-model-female').onclick = function () { setModelSex('female'); };

  document.querySelectorAll('.dock-btn').forEach(function (btn) {
    btn.onclick = function () {
      Native.vibrateLight();
      renderTab(btn.getAttribute('data-tab'), false);
    };
  });

  root.IronPulseApp = {
    handleHardwareBack: function () {
      if (victoryOpen) {
        victoryOpen = false;
        document.getElementById('victory-overlay').classList.remove('open');
        return true;
      }
      if (modalOpen) {
        closeModal();
        return true;
      }
      if (onboardingOpen) {
        document.getElementById('ob-back').click();
        return true;
      }
      if (document.getElementById('active-overlay').classList.contains('open')) {
        closeActiveOverlay(true);
        return true;
      }
      if (welcomeOpen) return false;
      if (currentTab !== 'today') {
        renderTab('today', true);
        return true;
      }
      if (state.isSample) {
        exitSample();
        return true;
      }
      return false;
    },
    onAppPause: function () {
      DB.saveState(state);
    }
  };


  // ============================================================
  // 4B. IN-APP GITHUB RELEASES OTA UPDATER UI
  // ============================================================
  function fmtBytes(bytes) {
    var b = Number(bytes) || 0;
    if (b <= 0) return '';
    if (b >= 1048576) return (b / 1048576).toFixed(2) + ' MB';
    return Math.round(b / 1024) + ' KB';
  }

  function buildUpdatePlateHtml() {
    if (!root.IronPulseBridge) {
      return '<div class="plate-header" style="margin-bottom:12px;"><div><h2 class="h-section">Get it on Android</h2>' +
        '<div class="list-sub">You are looking at the browser preview. The app adds a home screen widget, vibration and works with no connection.</div></div></div>' +
        '<a class="btn btn-secondary btn-full btn-sm" style="text-decoration:none;" target="_blank" rel="noopener" href="https://github.com/' + esc(Updater.getDefaultRepo()) + '/releases/latest">Download the APK</a>';
    }
    var st = Updater.getStatus();
    var repo = state.updateRepo || Updater.getDefaultRepo();
    var badgeClass = st.state === 'update_available' ? 'badge-primary'
      : st.state === 'up_to_date' ? 'badge-olive'
      : st.state === 'offline' || st.state === 'no_release' ? 'badge-secondary'
      : '';
    var badgeText = st.checking ? 'Checking'
      : st.state === 'update_available' ? ('New: ' + st.latest.tag)
      : st.state === 'up_to_date' ? 'Up to date'
      : st.state === 'no_release' ? 'No release yet'
      : st.state === 'offline' ? 'Offline'
      : st.state === 'error' ? 'Check failed'
      : 'Ready';

    var infoLine = '';
    if (st.state === 'update_available' && st.latest) {
      infoLine = '<div style="font-size:12px;color:#FF8C96;margin-bottom:10px;">Release <strong>' + esc(st.latest.tag) + '</strong> is live on GitHub Releases' + (st.latest.apkSize ? ' (' + fmtBytes(st.latest.apkSize) + ')' : '') + '.</div>';
    } else if (st.error) {
      infoLine = '<div style="font-size:12px;color:var(--ink-slate);margin-bottom:10px;">' + esc(st.error) + '</div>';
    } else if (st.state === 'up_to_date' && st.latest) {
      infoLine = '<div style="font-size:12px;color:#86EFAC;margin-bottom:10px;">You have the newest version.</div>';
    }

    return '<div class="plate-header">' +
        '<div><h2 class="h-section">App updates</h2></div>' +
        '<span class="badge ' + badgeClass + '">' + esc(badgeText) + '</span>' +
      '</div>' +
      '<div class="stat-grid-3" style="grid-template-columns:1fr 1fr;margin-bottom:10px;">' +
        '<div class="stat-cell"><div class="stat-val" style="font-size:17px;">v' + esc(st.currentVersion) + '</div><div class="stat-lbl">Installed</div></div>' +
        '<div class="stat-cell"><div class="stat-val" style="font-size:17px;">' + esc(st.latest ? st.latest.tag : '--') + '</div><div class="stat-lbl">Latest</div></div>' +
      '</div>' +
      '<label class="field-label">GitHub repository</label>' +
      '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
        '<input id="inp-update-repo" class="iron-input mono" style="font-size:12px;padding:9px 10px;" value="' + esc(repo) + '" />' +
        '<button type="button" id="btn-save-repo" class="btn btn-secondary btn-sm btn-tactile">Save</button>' +
      '</div>' +
      infoLine +
      '<div style="display:flex;gap:8px;">' +
        '<button type="button" id="btn-check-updates" class="btn btn-secondary btn-sm btn-tactile" style="flex:1;" ' + (st.checking ? 'disabled' : '') + '>' + (st.checking ? 'Checking' : 'Check for updates') + '</button>' +
        (st.state === 'update_available'
          ? '<button type="button" id="btn-open-update-modal" class="btn btn-primary btn-sm btn-tactile" style="flex:1;">Install ' + esc(st.latest.tag) + '</button>'
          : '') +
      '</div>';
  }

  function wireUpdatePlateEvents() {
    var saveBtn = document.getElementById('btn-save-repo');
    if (saveBtn) {
      saveBtn.onclick = function () {
        var inp = document.getElementById('inp-update-repo');
        if (inp && inp.value.trim()) {
          state.updateRepo = inp.value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
          DB.saveState(state);
          Native.vibrateLight();
          Updater.checkForUpdates(state.updateRepo, false);
        }
      };
    }
    var chkBtn = document.getElementById('btn-check-updates');
    if (chkBtn) {
      chkBtn.onclick = function () {
        Native.vibrateLight();
        Updater.checkForUpdates(state.updateRepo || Updater.getDefaultRepo(), false);
      };
    }
    var openBtn = document.getElementById('btn-open-update-modal');
    if (openBtn) {
      openBtn.onclick = function () {
        Native.vibrateLight();
        openUpdateModal();
      };
    }
  }

  function renderUpdateModalContent() {
    var st = Updater.getStatus();
    if (!st.latest) return;
    var rel = st.latest;

    var progressBlock = '';
    if (st.downloading) {
      var dlText = st.totalBytes > 0
        ? (fmtBytes(st.downloadedBytes) + ' / ' + fmtBytes(st.totalBytes))
        : (st.downloadPct + '%');
      progressBlock =
        '<div style="margin:12px 0;">' +
          '<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">' +
            '<span class="mono" style="font-weight:700;">Downloading</span>' +
            '<span class="mono" style="color:var(--signal-crimson);">' + st.downloadPct + '% (' + esc(dlText) + ')</span>' +
          '</div>' +
          '<div style="height:8px;background:var(--bg-knurl);border:1px solid var(--line-steel);">' +
            '<div style="height:100%;width:' + st.downloadPct + '%;background:var(--signal-crimson);transition:width 140ms linear;"></div>' +
          '</div>' +
        '</div>';
    }

    var mismatchBlock = st.signingMismatch
      ? '<div class="plate plate-amber" style="padding:10px;margin-bottom:10px;font-size:12px;">' +
          '<div class="h-kicker" style="color:var(--signal-amber);margin-bottom:4px;">This update needs a fresh install</div>' +
          'This release was signed with a different keystore than your installed build. Tap <strong>Export backup</strong>, uninstall this old build, then install the new APK from GitHub Releases so all future updates install smoothly in-place.' +
          '<button type="button" id="btn-modal-backup-first" class="btn btn-secondary btn-sm btn-full btn-tactile" style="margin-top:8px;">Export backup</button>' +
        '</div>'
      : '';

    var permBlock = mismatchBlock + (st.permissionNeeded
      ? '<div class="plate plate-amber" style="padding:10px;margin-bottom:10px;font-size:12px;">Enable <strong>Allow from this source</strong> in Android Settings, then tap <strong>Open installer</strong> below.</div>'
      : '');

    var errBlock = st.error
      ? '<div class="plate plate-crimson" style="padding:10px;margin-bottom:10px;font-size:12px;color:#FF8C96;">' + esc(st.error) + '</div>'
      : '';

    var primaryAction = st.downloading
      ? '<button type="button" class="btn btn-secondary btn-full" disabled>Downloading ' + st.downloadPct + '%</button>'
      : st.downloadedReady
        ? '<button type="button" id="btn-modal-retry-install" class="btn btn-primary btn-full btn-tactile">Open installer</button>'
        : '<button type="button" id="btn-modal-start-dl" class="btn btn-primary btn-full btn-tactile">Download and install ' + esc(rel.tag) + '</button>';

    var html =
      '<div class="stat-grid-3" style="grid-template-columns:1fr 1fr;margin-bottom:12px;">' +
        '<div class="stat-cell"><div class="stat-val" style="font-size:18px;">v' + esc(st.currentVersion) + '</div><div class="stat-lbl">Installed</div></div>' +
        '<div class="stat-cell"><div class="stat-val" style="font-size:18px;color:var(--signal-crimson);">' + esc(rel.tag) + '</div><div class="stat-lbl">New version</div></div>' +
      '</div>' +
      '<div class="plate" style="padding:12px;margin-bottom:12px;">' +
        '<div class="h-kicker" style="margin-bottom:6px;">What is new</div>' +
        '<div style="font-size:13px;white-space:pre-wrap;color:var(--ink-dim);max-height:160px;overflow-y:auto;">' + esc(rel.notes) + '</div>' +
        (rel.apkName ? '<div class="mono" style="font-size:11px;color:var(--ink-slate);margin-top:8px;">File: ' + esc(rel.apkName) + (rel.apkSize ? ' • ' + fmtBytes(rel.apkSize) : '') + '</div>' : '') +
      '</div>' +
      permBlock +
      errBlock +
      progressBlock +
      primaryAction +
      '<button type="button" id="btn-modal-open-browser" class="btn btn-ghost btn-full btn-sm btn-tactile" style="margin-top:8px;">Open release page</button>' +
      '<div class="mono" style="font-size:10px;color:var(--ink-slate);margin-top:10px;">Note: Keep the same signing keystore secrets across releases so Android updates smoothly without uninstalling.</div>';

    document.getElementById('modal-body').innerHTML = html;

    var dlBtn = document.getElementById('btn-modal-start-dl');
    if (dlBtn) dlBtn.onclick = function () { Native.vibrateSetDone(); Updater.startDownload(); };

    var retryBtn = document.getElementById('btn-modal-retry-install');
    if (retryBtn) retryBtn.onclick = function () { Native.vibrateSetDone(); Updater.retryInstall(); };

    var bkBtn = document.getElementById('btn-modal-backup-first');
    if (bkBtn) bkBtn.onclick = function () { Native.vibrateSetDone(); Native.exportBackup(state); };

    var brBtn = document.getElementById('btn-modal-open-browser');
    if (brBtn) brBtn.onclick = function () { Native.vibrateLight(); Updater.openReleasePage(); };
  }

  function openUpdateModal() {
    updateModalOpen = true;
    openSimpleModal('App update', 'IronPulse update', '');
    renderUpdateModalContent();
  }

  if (Updater) {
    Updater.subscribe(function (st) {
      if (updateModalOpen && modalOpen) {
        renderUpdateModalContent();
      }
      if (currentTab === 'profile') {
        var plate = document.getElementById('profile-update-plate');
        if (plate) {
          plate.innerHTML = buildUpdatePlateHtml();
          wireUpdatePlateEvents();
        }
      } else if (currentTab === 'today' && st.state === 'update_available' && !document.getElementById('btn-dash-open-update')) {
        renderTab('today', true);
      }
    });
  }


  // ============================================================
  // 4C. CUSTOM SPLIT EDITOR & BODY MEASUREMENTS MODALS (v1.2.0)
  // ============================================================
  function openSplitEditorModal(dayIdx) {
    if (!state.program || !state.program.days[dayIdx]) return;
    var day = state.program.days[dayIdx];
    var addSearch = '';

    function paintEditor() {
      var rows = day.exercises.map(function (it, idx) {
        var ex = Data.EXERCISE_MAP[it.exerciseId];
        return '<div class="split-edit-row">' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="font-weight:800;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (idx + 1) + '. ' + esc(ex ? ex.name : it.exerciseId) + '</div>' +
            '<div class="mono" style="font-size:11px;color:var(--ink-slate);">' + it.sets + ' sets of ' + it.repRange[0] + '–' + it.repRange[1] + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:4px;">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-ed-sets="' + idx + ':-1">−</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-ed-sets="' + idx + ':1">+</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" style="color:#FF8C96;" data-ed-del="' + idx + '">✕</button>' +
          '</div>' +
        '</div>';
      }).join('');

      var pool = Data.EXERCISES.filter(function (ex) {
        if (!addSearch.trim()) return true;
        return ex.name.toLowerCase().indexOf(addSearch.toLowerCase()) !== -1 ||
          ex.equipment.toLowerCase().indexOf(addSearch.toLowerCase()) !== -1;
      }).slice(0, 12);

      var html =
        '<label class="field-label">Name of this day</label>' +
        '<div style="display:flex;gap:8px;margin-bottom:12px;">' +
          '<input id="ed-day-title" class="iron-input" value="' + esc(day.title) + '" />' +
          '<button type="button" id="ed-save-title" class="btn btn-secondary btn-sm btn-tactile">Rename</button>' +
        '</div>' +
        '<div class="h-kicker" style="margin-bottom:6px;">Exercises (' + day.exercises.length + ')</div>' +
        (rows || '<div style="font-size:12px;color:var(--ink-slate);margin-bottom:10px;">Nothing here yet. Add an exercise below.</div>') +
        '<div style="display:flex;gap:8px;margin:12px 0;">' +
          '<button type="button" id="ed-add-day" class="btn btn-secondary btn-sm btn-tactile" style="flex:1;">Add another day</button>' +
        '</div>' +
        '<div class="h-kicker" style="margin-bottom:6px;">Add an exercise</div>' +
        '<input id="ed-add-search" class="iron-input" style="margin-bottom:8px;" placeholder="Search exercises" value="' + esc(addSearch) + '" />' +
        pool.map(function (ex) {
          return '<div class="split-edit-row" style="padding:8px 10px;">' +
            '<div><div style="font-size:13px;font-weight:700;">' + esc(ex.name) + '</div>' +
            '<div class="mono" style="font-size:10px;color:var(--ink-slate);">' + esc(EQUIP_LABELS[ex.equipment] || titleCase(ex.equipment)) + ', ' + esc((Data.MUSCLES[ex.primary[0]] || {}).name || ex.primary[0]) + '</div></div>' +
            '<button type="button" class="btn btn-secondary btn-sm btn-tactile" data-ed-add="' + ex.id + '">Add</button>' +
          '</div>';
        }).join('');

      document.getElementById('modal-body').innerHTML = html;

      document.getElementById('ed-save-title').onclick = function () {
        var val = (document.getElementById('ed-day-title').value || '').trim();
        if (val) {
          day.title = val;
          DB.saveState(state);
          Native.vibrateLight();
          syncWidgetSnapshot();
          renderTab('today', true);
        }
      };

      document.getElementById('ed-add-day').onclick = function () {
        var newDayNum = state.program.days.length + 1;
        state.program.days.push({
          dayNumber: newDayNum,
          title: 'Custom Day ' + newDayNum,
          focus: 'Custom session',
          exercises: [
            { exerciseId: 'aw_belt_pronation', sets: 3, repRange: [6, 10], rest: 120, tempo: '2-2-X-1', rirTarget: '1-2 RIR' },
            { exerciseId: 'pullup', sets: 3, repRange: [6, 12], rest: 120, tempo: '3-1-1-0', rirTarget: '1-2 RIR' },
            { exerciseId: 'pushup_standard', sets: 3, repRange: [8, 15], rest: 90, tempo: '3-1-1-0', rirTarget: '1-2 RIR' }
          ]
        });
        state.selectedDayIndex = state.program.days.length - 1;
        DB.saveState(state);
        Native.vibrateSetDone();
        closeModal();
        renderTab('today', true);
      };

      document.getElementById('ed-add-search').oninput = function (e) {
        addSearch = e.target.value;
        paintEditor();
        var inp = document.getElementById('ed-add-search');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      };

      document.querySelectorAll('[data-ed-sets]').forEach(function (b) {
        b.onclick = function () {
          var parts = b.getAttribute('data-ed-sets').split(':');
          var idx = Number(parts[0]), delta = Number(parts[1]);
          day.exercises[idx].sets = Math.max(1, Math.min(8, day.exercises[idx].sets + delta));
          DB.saveState(state);
          Native.vibrateLight();
          paintEditor();
          renderTab('today', true);
        };
      });

      document.querySelectorAll('[data-ed-del]').forEach(function (b) {
        b.onclick = function () {
          var idx = Number(b.getAttribute('data-ed-del'));
          if (day.exercises.length <= 1) return;
          day.exercises.splice(idx, 1);
          DB.saveState(state);
          Native.vibrateLight();
          paintEditor();
          renderTab('today', true);
        };
      });

      document.querySelectorAll('[data-ed-add]').forEach(function (b) {
        b.onclick = function () {
          var exId = b.getAttribute('data-ed-add');
          var ex = Data.EXERCISE_MAP[exId];
          var disc = Data.DISCIPLINES[state.profile.discipline] || Data.DISCIPLINES.mass;
          day.exercises.push({
            exerciseId: ex.id,
            sets: 3,
            repRange: ex.category === 'compound' ? disc.repRange : disc.isoRepRange,
            rest: ex.rest || 120,
            tempo: ex.tempo || disc.tempo,
            rirTarget: disc.rirTarget
          });
          DB.saveState(state);
          Native.vibrateSetDone();
          paintEditor();
          renderTab('today', true);
        };
      });
    }

    openSimpleModal('Day ' + day.dayNumber, 'Edit this day', '');
    paintEditor();
  }

  function openMeasurementsModal() {
    var last = (state.measurements && state.measurements[state.measurements.length - 1]) || {};
    var html =
      '<div class="form-grid-2">' +
        '<div><label class="field-label">Bodyweight (' + unitLabel() + ')</label><input id="m-bw" class="iron-input mono" type="number" step="0.1" value="' + displayWeight(state.profile.weightKg) + '" /></div>' +
        '<div><label class="field-label">Chest (cm)</label><input id="m-chest" class="iron-input mono" type="number" step="0.1" placeholder="e.g. 96" value="' + esc(last.chestCm || '') + '" /></div>' +
        '<div><label class="field-label">Arms (cm)</label><input id="m-arms" class="iron-input mono" type="number" step="0.1" placeholder="e.g. 34" value="' + esc(last.armsCm || '') + '" /></div>' +
        '<div><label class="field-label">Forearms (cm)</label><input id="m-forearms" class="iron-input mono" type="number" step="0.1" placeholder="e.g. 29" value="' + esc(last.forearmsCm || '') + '" /></div>' +
        '<div><label class="field-label">Waist (cm)</label><input id="m-waist" class="iron-input mono" type="number" step="0.1" placeholder="e.g. 76" value="' + esc(last.waistCm || '') + '" /></div>' +
        '<div><label class="field-label">Thighs (cm)</label><input id="m-thighs" class="iron-input mono" type="number" step="0.1" placeholder="e.g. 54" value="' + esc(last.thighsCm || '') + '" /></div>' +
      '</div>' +
      '<button type="button" id="btn-save-measurements" class="btn btn-primary btn-full btn-tactile" style="margin-top:14px;">Save</button>';

    openSimpleModal('Leave anything you did not measure empty', 'Log measurements', html);
    document.getElementById('btn-save-measurements').onclick = function () {
      var bw = Number(document.getElementById('m-bw').value);
      var entry = {
        date: todayStr(),
        chestCm: Number(document.getElementById('m-chest').value) || 0,
        armsCm: Number(document.getElementById('m-arms').value) || 0,
        forearmsCm: Number(document.getElementById('m-forearms').value) || 0,
        waistCm: Number(document.getElementById('m-waist').value) || 0,
        thighsCm: Number(document.getElementById('m-thighs').value) || 0
      };
      if (bw > 25) {
        state.profile.weightKg = toKg(bw);
        state.bodyLogs.push({ date: todayStr(), weightKg: state.profile.weightKg });
      }
      if (!state.measurements) state.measurements = [];
      state.measurements.push(entry);
      DB.saveState(state);
      closeModal();
      Native.vibrateSetDone();
      FX.emitSetSparks();
      renderTab('progress', true);
    };
  }


  // ============================================================
  // 4D. SMART LIVE PROGRAM & 3D PHYSIQUE TUNER MODAL (v3.0.0)
  // ============================================================
  function openProgramTunerModal() {
    var draft = {
      discipline: state.profile.discipline || 'aesthetics',
      splitStyle: state.profile.splitStyle || 'auto',
      priorityMuscle: state.profile.priorityMuscle || 'none',
      daysPerWeek: Number(state.profile.daysPerWeek) || 4,
      sessionMinutes: Number(state.profile.sessionMinutes) || 60,
      equipment: state.profile.equipment || 'hybrid',
      recoveryMode: state.profile.recoveryMode || 'standard'
    };

    function paintTuner() {
      var discs = Object.keys(Data.DISCIPLINES).map(function (k) { return Data.DISCIPLINES[k]; });
      var splits = Object.keys(Builder.SPLIT_STYLES).map(function (k) { return Builder.SPLIT_STYLES[k]; });
      var pris = Object.keys(Builder.PRIORITY_FOCUSES).map(function (k) { return Builder.PRIORITY_FOCUSES[k]; });

      var html =
        '<div class="h-kicker" style="margin-bottom:8px;">Goal</div>' +
        '<div class="option-grid" style="margin-bottom:14px;">' +
          discs.map(function (d) {
            return '<button type="button" class="option-card btn-tactile ' + (draft.discipline === d.id ? 'selected' : '') + '" data-t-disc="' + d.id + '">' +
              '<div class="option-card-title">' + esc(d.name) + '</div>' +
              '<div class="option-card-sub">' + d.repRange[0] + '–' + d.repRange[1] + ' reps</div>' +
            '</button>';
          }).join('') +
        '</div>' +

        '<div class="h-kicker" style="margin-bottom:8px;">How to split the week</div>' +
        '<div class="option-grid" style="margin-bottom:14px;">' +
          splits.map(function (s) {
            return '<button type="button" class="option-card btn-tactile ' + (draft.splitStyle === s.id ? 'selected' : '') + '" data-t-split="' + s.id + '">' +
              '<div class="option-card-title">' + esc(s.short) + '</div>' +
              '<div class="option-card-sub">' + esc(s.desc) + '</div>' +
            '</button>';
          }).join('') +
        '</div>' +

        '<div class="h-kicker" style="margin-bottom:8px;">Muscle to focus on (one extra set)</div>' +
        '<div class="chip-scroller" style="margin-bottom:12px;">' +
          pris.map(function (pr) {
            return '<button type="button" class="filter-chip btn-tactile ' + (draft.priorityMuscle === pr.id ? 'active' : '') + '" data-t-pri="' + pr.id + '">' + esc(pr.name) + '</button>';
          }).join('') +
        '</div>' +

        '<div class="form-grid-2" style="margin-bottom:14px;">' +
          '<div>' +
            '<label class="field-label">Days per week</label>' +
            '<select id="t-days" class="iron-select">' +
              [2, 3, 4, 5, 6].map(function (n) { return '<option value="' + n + '"' + (draft.daysPerWeek === n ? ' selected' : '') + '>' + n + ' days</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div>' +
            '<label class="field-label">Session length</label>' +
            '<select id="t-mins" class="iron-select">' +
              [30, 45, 60, 75].map(function (m) { return '<option value="' + m + '"' + (draft.sessionMinutes === m ? ' selected' : '') + '>' + m + ' min</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div>' +
            '<label class="field-label">Equipment</label>' +
            '<select id="t-equip" class="iron-select">' +
              [
                ['hybrid', 'Gym and home'],
                ['gym', 'Full gym'],
                ['dumbbell', 'Dumbbells'],
                ['calisthenics', 'Pull-up bar'],
                ['armwrestling', 'Arm wrestling']
              ].map(function (e) { return '<option value="' + e[0] + '"' + (draft.equipment === e[0] ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div>' +
            '<label class="field-label">Sleep</label>' +
            '<select id="t-rec" class="iron-select">' +
              '<option value="standard"' + (draft.recoveryMode !== 'shift' ? ' selected' : '') + '>Regular</option>' +
              '<option value="shift"' + (draft.recoveryMode === 'shift' ? ' selected' : '') + '>Irregular</option>' +
            '</select>' +
          '</div>' +
        '</div>' +

        '<button type="button" id="btn-apply-tuner" class="btn btn-primary btn-full btn-tactile" style="min-height:52px;">Use this plan</button>';

      document.getElementById('modal-body').innerHTML = html;

      document.querySelectorAll('[data-t-disc]').forEach(function (b) {
        b.onclick = function () {
          draft.discipline = b.getAttribute('data-t-disc');
          if (root.IronPulse3D) root.IronPulse3D.setGlobalPhysique(draft.discipline);
          Native.vibrateLight();
          paintTuner();
        };
      });
      document.querySelectorAll('[data-t-split]').forEach(function (b) {
        b.onclick = function () { draft.splitStyle = b.getAttribute('data-t-split'); Native.vibrateLight(); paintTuner(); };
      });
      document.querySelectorAll('[data-t-pri]').forEach(function (b) {
        b.onclick = function () { draft.priorityMuscle = b.getAttribute('data-t-pri'); Native.vibrateLight(); paintTuner(); };
      });

      document.getElementById('btn-apply-tuner').onclick = function () {
        state.profile.discipline = draft.discipline;
        state.profile.splitStyle = draft.splitStyle;
        state.profile.priorityMuscle = draft.priorityMuscle;
        state.profile.daysPerWeek = Number(document.getElementById('t-days').value) || 4;
        state.profile.sessionMinutes = Number(document.getElementById('t-mins').value) || 60;
        state.profile.equipment = document.getElementById('t-equip').value;
        state.profile.recoveryMode = document.getElementById('t-rec').value;
        state.selectedDayIndex = 0;
        state.dailyMode = 'standard';
        state.program = Builder.generateProgram(state.profile);
        DB.saveState(state);
        if (root.IronPulse3D) root.IronPulse3D.setGlobalPhysique(state.profile.discipline);
        syncTopBar();
        syncWidgetSnapshot();
        closeModal();
        Native.vibratePR();
        FX.emitSetSparks();
        renderTab('today', true);
      };
    }

    openSimpleModal('Your logged sessions stay', 'Change plan', '');
    paintTuner();
  }

  // Boot
  syncTopBar();
  if (Updater && root.IronPulseBridge) { setTimeout(function () { Updater.checkForUpdates(state.updateRepo || Updater.getDefaultRepo(), true); }, 1500); }
  if (/^#sample$/.test(root.location.hash)) {
    enterSample(); // lets a portfolio or landing page link straight to a filled-in app
  } else if (!state.onboarded) {
    openWelcome();
  } else {
    renderTab('today', true);
  }
})(window);
