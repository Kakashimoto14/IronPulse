(function (root) {
  'use strict';

  var MUSCLES = {
    upper_chest: ['Upper chest', 'Chest'], mid_chest: ['Chest', 'Chest'],
    front_delts: ['Front shoulders', 'Shoulders'], side_delts: ['Side shoulders', 'Shoulders'], rear_delts: ['Rear shoulders', 'Shoulders'],
    traps: ['Traps', 'Back'], lats: ['Lats', 'Back'], rhomboids: ['Upper back', 'Back'], lower_back: ['Lower back', 'Back'],
    biceps: ['Biceps', 'Arms'], triceps: ['Triceps', 'Arms'],
    brachioradialis: ['Outer forearm', 'Forearms'], wrist_flexors: ['Inner forearm', 'Forearms'], pronators: ['Pronators', 'Forearms'],
    abs: ['Abs', 'Core'], obliques: ['Obliques', 'Core'],
    glutes: ['Glutes', 'Legs'], quads: ['Quads', 'Legs'], hamstrings: ['Hamstrings', 'Legs'], calves: ['Calves', 'Legs']
  };
  Object.keys(MUSCLES).forEach(function (k) { MUSCLES[k] = { id: k, name: MUSCLES[k][0], group: MUSCLES[k][1] }; });

  // Granular anatomical targets mapped cleanly onto the 20 3D mesh regions (zero mesh breakage)
  var SUB_MUSCLES = {
    upper_chest: ['Upper chest (clavicular)', 'Chest', 'upper_chest'],
    mid_chest: ['Mid chest (sternal)', 'Chest', 'mid_chest'],
    lower_chest: ['Lower chest (costal)', 'Chest', 'mid_chest'],
    anterior_deltoid: ['Anterior deltoid', 'Shoulders', 'front_delts'],
    lateral_deltoid: ['Lateral deltoid', 'Shoulders', 'side_delts'],
    posterior_deltoid: ['Posterior deltoid', 'Shoulders', 'rear_delts'],
    rotator_cuff: ['Rotator cuff', 'Shoulders', 'rear_delts'],
    lats: ['Latissimus dorsi', 'Back', 'lats'],
    upper_back: ['Upper back', 'Back', 'rhomboids'],
    rhomboids: ['Rhomboids', 'Back', 'rhomboids'],
    trapezius: ['Trapezius', 'Back', 'traps'],
    spinal_erectors: ['Spinal erectors', 'Back', 'lower_back'],
    biceps_long_head: ['Biceps long head', 'Arms', 'biceps'],
    biceps_short_head: ['Biceps short head', 'Arms', 'biceps'],
    brachialis: ['Brachialis', 'Arms', 'biceps'],
    brachioradialis: ['Brachioradialis', 'Forearms', 'brachioradialis'],
    triceps_long_head: ['Triceps long head', 'Arms', 'triceps'],
    triceps_lateral_head: ['Triceps lateral head', 'Arms', 'triceps'],
    triceps_medial_head: ['Triceps medial head', 'Arms', 'triceps'],
    wrist_flexors: ['Wrist flexors', 'Forearms', 'wrist_flexors'],
    wrist_extensors: ['Wrist extensors', 'Forearms', 'brachioradialis'],
    pronators: ['Pronators', 'Forearms', 'pronators'],
    supinators: ['Supinators', 'Forearms', 'pronators'],
    finger_flexors: ['Finger flexors', 'Forearms', 'wrist_flexors'],
    grip: ['Grip musculature', 'Forearms', 'wrist_flexors'],
    quadriceps: ['Quadriceps', 'Legs', 'quads'],
    hamstrings: ['Hamstrings', 'Legs', 'hamstrings'],
    gluteus_maximus: ['Gluteus maximus', 'Legs', 'glutes'],
    gluteus_medius: ['Gluteus medius', 'Legs', 'glutes'],
    adductors: ['Adductors', 'Legs', 'quads'],
    gastrocnemius: ['Gastrocnemius', 'Legs', 'calves'],
    soleus: ['Soleus', 'Legs', 'calves'],
    tibialis_anterior: ['Tibialis anterior', 'Legs', 'calves'],
    rectus_abdominis: ['Rectus abdominis', 'Core', 'abs'],
    obliques: ['Obliques', 'Core', 'obliques'],
    transverse_abs: ['Transverse abdominis', 'Core', 'abs'],
    spinal_stabilizers: ['Spinal stabilizers', 'Core', 'lower_back']
  };
  Object.keys(SUB_MUSCLES).forEach(function (k) {
    SUB_MUSCLES[k] = { id: k, name: SUB_MUSCLES[k][0], group: SUB_MUSCLES[k][1], mesh: SUB_MUSCLES[k][2] };
  });


  // Things a person may or may not have. Every exercise lists what it needs.
  var GEAR = {
    barbell: 'Barbell and rack', dumbbell: 'Dumbbells', bench: 'Bench', cable: 'Cable machine', machine: 'Gym machines',
    bar: 'Pull-up bar', dips: 'Dip bars', kettlebell: 'Kettlebell', ball: 'Medicine ball', box: 'Box or step', wheel: 'Ab wheel', table: 'Arm wrestling table or strap'
  };
  var GEAR_PRESETS = {
    gym: { name: 'Full gym', items: ['barbell', 'dumbbell', 'bench', 'cable', 'machine', 'bar', 'dips', 'kettlebell', 'ball', 'box', 'wheel'] },
    dumbbell: { name: 'Dumbbells at home', items: ['dumbbell', 'bench'] },
    calisthenics: { name: 'Bars and bodyweight', items: ['bar', 'dips', 'box'] },
    none: { name: 'No equipment', items: [] }
  };

  /* load: how the weight is counted.
     bar  = total on the bar     pair = one dumbbell     single = one weight held in both hands or one side
     stack = machine or cable    body = bodyweight, plus anything added     time = seconds held */
  var LOADS = {
    bar: { step: 2.5, min: 20, note: 'Total weight, bar included' }, pair: { step: 1, min: 1, note: 'Weight of one dumbbell' },
    single: { step: 1, min: 1, note: 'Weight you hold' }, stack: { step: 2.5, min: 2.5, note: 'Weight on the stack' },
    body: { step: 1.25, min: 0, note: 'Added weight, 0 if none' }, time: { step: 5, min: 0, note: 'Seconds held' }
  };

  var LIST = [];
  function X(id, name, move, pattern, load, gear, level, primary, secondary, joints, cues, bad, fix, breath) {
    var main = ['hpush', 'incline', 'vpush', 'vpull', 'hpull', 'squat', 'hinge', 'lunge', 'dip', 'power'].indexOf(pattern) !== -1;
    LIST.push({
      id: id, name: name, move: move, kinematics: move, pattern: pattern, load: load, gear: gear, level: level,
      primary: primary, secondary: secondary, joints: joints, cues: cues, bad: bad, fix: fix, breath: breath,
      category: main ? 'compound' : 'isolation', bodyweight: load === 'body' || load === 'time'
    });
  }

  /* ---------- chest ---------- */
  X('barbell_bench', 'Barbell Bench Press', 'bench_press', 'hpush', 'bar', ['barbell', 'bench'], 2, ['mid_chest', 'upper_chest'], ['front_delts', 'triceps'], ['shoulders'],
    ['Pull your shoulder blades back and down, and keep them there.', 'Lower the bar to the bottom of your chest, elbows about halfway between your ribs and straight out.', 'Push your feet into the floor and press the bar up and slightly back.'],
    'Elbows flared straight out', 'Tuck them to around 45 degrees. It is easier on the shoulders and stronger.', 'Breathe in at the top, hold on the way down, breathe out as you press.');
  X('db_bench', 'Dumbbell Bench Press', 'db_bench', 'hpush', 'pair', ['dumbbell', 'bench'], 1, ['mid_chest', 'upper_chest'], ['front_delts', 'triceps'], ['shoulders'],
    ['Start with the dumbbells over your shoulders, blades pulled back.', 'Lower until your elbows are just below the bench.', 'Press up and slightly in, without banging the weights together.'],
    'Cutting the bottom short', 'Use a weight you can lower until you feel a stretch across the chest.', 'Breathe in on the way down, out on the way up.');
  X('barbell_incline', 'Incline Barbell Press', 'incline_barbell', 'incline', 'bar', ['barbell', 'bench'], 2, ['upper_chest', 'mid_chest'], ['front_delts', 'triceps'], ['shoulders'],
    ['Set the bench to about 30 degrees.', 'Lower the bar to your upper chest, just under the collarbones.', 'Press straight up until your arms are long.'],
    'Bench set too steep', 'Above 45 degrees it turns into a shoulder press. Drop it to 30.', 'Breathe in on the way down, out past the hardest point.');
  X('db_incline_press', 'Incline Dumbbell Press', 'incline_press', 'incline', 'pair', ['dumbbell', 'bench'], 1, ['upper_chest', 'mid_chest'], ['front_delts', 'triceps'], ['shoulders'],
    ['Bench at 30 degrees, feet flat, blades back.', 'Lower the dumbbells to the sides of your upper chest.', 'Press up and bring them close at the top.'],
    'Arching until only your shoulders touch', 'Keep your hips and upper back on the pad so the chest does the work.', 'Breathe in on the way down, out on the way up.');
  X('chest_press_machine', 'Machine Chest Press', 'chest_press', 'hpush', 'stack', ['machine'], 1, ['mid_chest'], ['front_delts', 'triceps'], [],
    ['Set the seat so the handles line up with the middle of your chest.', 'Keep your back on the pad and your shoulders down.', 'Press to nearly straight arms, then return slowly.'],
    'Shoulders rolling forward at the end', 'Stop just before that happens and keep your chest tall.', 'Breathe out as you press, in as you return.');
  X('pushup_standard', 'Push-Up', 'pushup', 'hpush', 'body', [], 1, ['mid_chest', 'upper_chest'], ['triceps', 'front_delts', 'abs'], [],
    ['Hands a little wider than your shoulders, body in one straight line.', 'Lower until your chest is a fist away from the floor.', 'Push the floor away and squeeze your glutes the whole time.'],
    'Hips sagging', 'Squeeze your glutes and pull your ribs down, or raise your hands on a bench.', 'Breathe in on the way down, out on the way up.');
  X('pushup_incline', 'Incline Push-Up', 'pushup_incline', 'hpush', 'body', [], 1, ['mid_chest'], ['triceps', 'front_delts', 'abs'], [],
    ['Put your hands on a bench, table or step.', 'Lower your chest to the edge in one straight line.', 'Press back up. The lower the surface, the harder it gets.'],
    'Head dropping first', 'Look slightly ahead so your chest arrives first.', 'Breathe in on the way down, out on the way up.');
  X('pushup_decline', 'Decline Push-Up', 'pushup_decline', 'incline', 'body', ['box'], 2, ['upper_chest', 'front_delts'], ['triceps', 'mid_chest', 'abs'], ['shoulders'],
    ['Feet on a step, hands on the floor, body straight.', 'Lower until your head and chest are just above the floor.', 'Press up without letting your hips drop.'],
    'Lower back arching', 'Tuck your tailbone and brace your stomach.', 'Breathe in on the way down, out on the way up.');
  X('pushup_diamond', 'Diamond Push-Up', 'pushup_diamond', 'triceps', 'body', [], 2, ['triceps', 'mid_chest'], ['front_delts', 'abs'], ['elbows'],
    ['Hands together under your chest, thumbs and index fingers touching.', 'Lower with your elbows close to your sides.', 'Press up until your arms are straight.'],
    'Elbows flaring wide', 'Keep them brushing your ribs. Go to your knees if you need to.', 'Breathe in on the way down, out on the way up.');
  X('weighted_dip', 'Dip', 'dip', 'dip', 'body', ['dips'], 2, ['mid_chest', 'triceps'], ['front_delts'], ['shoulders'],
    ['Start with straight arms and your shoulders pressed down.', 'Lean forward slightly and lower until your upper arms are level with the floor.', 'Press up without swinging your legs.'],
    'Dropping too deep', 'Stop when your upper arms reach level. Going lower strains the front of the shoulder.', 'Breathe in on the way down, out on the way up.');
  X('cable_fly', 'Cable Fly', 'cable_fly', 'chest_iso', 'stack', ['cable'], 1, ['mid_chest', 'upper_chest'], ['front_delts'], ['shoulders'],
    ['Stand split, chest tall, with a small bend in your elbows.', 'Sweep your arms together as if hugging a barrel.', 'Pause with your hands in front of your chest, then open slowly.'],
    'Turning it into a press', 'Keep the same elbow bend from start to finish.', 'Breathe out as your hands meet, in as they open.');
  X('db_fly', 'Dumbbell Fly', 'db_fly', 'chest_iso', 'pair', ['dumbbell', 'bench'], 1, ['mid_chest'], ['front_delts', 'upper_chest'], ['shoulders'],
    ['Lie back with the dumbbells above your chest, palms facing.', 'Open your arms wide with a soft elbow until you feel a stretch.', 'Bring them back up along the same arc.'],
    'Going too heavy', 'This is a stretch exercise. Use about half your press weight.', 'Breathe in as you open, out as you close.');

  /* ---------- shoulders ---------- */
  X('barbell_ohp', 'Overhead Press', 'ohp', 'vpush', 'bar', ['barbell'], 2, ['front_delts', 'side_delts'], ['triceps', 'upper_chest', 'abs'], ['shoulders', 'lower_back'],
    ['Hold the bar at your collarbones, wrists over elbows.', 'Squeeze your glutes and press the bar straight up, moving your head back to let it pass.', 'Finish with the bar over the middle of your feet.'],
    'Leaning back to finish', 'Squeeze your glutes, pull your ribs down, and drop the weight if it still happens.', 'Big breath before each rep, out at the top.');
  X('db_shoulder_press', 'Seated Dumbbell Press', 'seated_press', 'vpush', 'pair', ['dumbbell', 'bench'], 1, ['front_delts', 'side_delts'], ['triceps'], ['shoulders'],
    ['Sit tall against the pad with the dumbbells at ear height.', 'Press up and slightly in.', 'Lower until your hands are level with your ears.'],
    'Lower back peeling off the pad', 'Plant your feet and keep your ribs down.', 'Breathe out as you press, in as you lower.');
  X('pike_pushup', 'Pike Push-Up', 'pike_pushup', 'vpush', 'body', [], 2, ['front_delts', 'side_delts'], ['triceps', 'upper_chest'], ['shoulders'],
    ['Walk your feet in until your hips are high.', 'Lower the top of your head towards the floor, slightly in front of your hands.', 'Press back up to straight arms.'],
    'Hips dropping into a push-up', 'Keep your hips high so your shoulders carry the load.', 'Breathe in on the way down, out on the way up.');
  X('lateral_raise', 'Lateral Raise', 'lateral_raise', 'side_delt', 'pair', ['dumbbell'], 1, ['side_delts'], ['front_delts', 'traps'], [],
    ['Stand tall with a slight forward lean and soft elbows.', 'Raise your arms out to the sides, slightly in front of you.', 'Stop at shoulder height and lower slowly.'],
    'Swinging the weights up', 'Halve the weight and pause for a second at the top.', 'Breathe out on the way up, in on the way down.');
  X('rear_delt_fly', 'Rear Delt Fly', 'rear_fly', 'rear_delt', 'pair', ['dumbbell'], 1, ['rear_delts', 'rhomboids'], ['traps'], [],
    ['Hinge until your chest is close to parallel with the floor.', 'Open your arms wide, leading with your elbows.', 'Pause, then lower without swinging.'],
    'Pulling with the upper back only', 'Think about reaching wide, not squeezing your blades together.', 'Breathe out as you open, in as you lower.');
  X('face_pull', 'Face Pull', 'face_pull', 'rear_delt', 'stack', ['cable'], 1, ['rear_delts', 'rhomboids'], ['traps', 'side_delts'], [],
    ['Set the rope at about eye height.', 'Pull towards your forehead and turn your hands back as you arrive.', 'Pause with your elbows high, then return slowly.'],
    'Leaning back to move the weight', 'Lighten the stack until your body stays still.', 'Breathe out as you pull, in as you return.');
  X('db_shrug', 'Dumbbell Shrug', 'shrug', 'trap', 'pair', ['dumbbell'], 1, ['traps'], ['brachioradialis'], [],
    ['Stand tall with straight arms.', 'Lift your shoulders straight up towards your ears.', 'Hold for a second and lower all the way.'],
    'Rolling the shoulders', 'Move straight up and straight down.', 'Breathe out on the way up, in on the way down.');

  /* ---------- back ---------- */
  X('pullup', 'Pull-Up', 'pullup', 'vpull', 'body', ['bar'], 3, ['lats', 'rhomboids'], ['biceps', 'rear_delts', 'brachioradialis'], ['shoulders'],
    ['Hang with straight arms, palms facing away.', 'Pull your elbows down towards your ribs until your chin clears the bar.', 'Lower under control to a full hang.'],
    'Half reps', 'Do fewer, full ones, or use a band or an assisted machine.', 'Breathe out on the way up, in on the way down.');
  X('chinup', 'Chin-Up', 'chinup', 'vpull', 'body', ['bar'], 2, ['lats', 'biceps'], ['rhomboids', 'brachioradialis'], ['elbows'],
    ['Palms facing you, hands shoulder width.', 'Pull your chest towards the bar and keep your legs quiet.', 'Lower to straight arms every rep.'],
    'Kicking to get over the bar', 'Slow the lowering to three seconds and stop when form goes.', 'Breathe out on the way up, in on the way down.');
  X('lat_pulldown', 'Lat Pulldown', 'pulldown', 'vpull', 'stack', ['cable'], 1, ['lats'], ['biceps', 'rhomboids', 'rear_delts'], [],
    ['Lock your thighs under the pad and reach tall.', 'Pull the bar to your upper chest, elbows down and slightly forward.', 'Let it rise slowly until your arms are straight.'],
    'Leaning far back', 'Keep a small lean and pull with your elbows, not your body.', 'Breathe out as you pull, in as it rises.');
  X('straight_arm_pulldown', 'Straight-Arm Pulldown', 'straight_arm_pulldown', 'lat_iso', 'stack', ['cable'], 1, ['lats'], ['triceps', 'abs'], [],
    ['Hinge slightly, arms long, hands on the bar.', 'Sweep the bar down to your thighs without bending your elbows further.', 'Let it rise until you feel your lats stretch.'],
    'Pushing with the triceps', 'Fix your elbow angle and move only at the shoulder.', 'Breathe out as you pull, in as it rises.');
  X('barbell_row', 'Barbell Row', 'row', 'hpull', 'bar', ['barbell'], 2, ['rhomboids', 'lats'], ['rear_delts', 'biceps', 'lower_back', 'traps'], ['lower_back'],
    ['Hinge until your chest is just above your hips, back flat.', 'Pull the bar to your lower ribs.', 'Lower it until your arms are straight, without standing up.'],
    'Standing up as you pull', 'Take weight off until your torso stays still.', 'Hold your breath as you pull, breathe out as you lower.');
  X('db_row', 'One-Arm Dumbbell Row', 'db_row', 'hpull', 'single', ['dumbbell', 'bench'], 1, ['lats', 'rhomboids'], ['biceps', 'rear_delts'], [],
    ['Hand and knee on the bench, back flat.', 'Pull the dumbbell towards your hip.', 'Lower until your shoulder blade stretches, then repeat.'],
    'Twisting to lift more', 'Keep both shoulders facing the floor.', 'Breathe out as you pull, in as you lower.');
  X('cable_row', 'Seated Cable Row', 'cable_row', 'hpull', 'stack', ['cable'], 1, ['rhomboids', 'lats'], ['biceps', 'rear_delts', 'traps'], [],
    ['Sit tall with soft knees.', 'Pull the handle to your stomach and squeeze your shoulder blades.', 'Reach forward slowly without rounding your lower back.'],
    'Rocking back and forth', 'Keep your torso within a few degrees of upright.', 'Breathe out as you pull, in as you reach.');
  X('chest_supported_row', 'Chest-Supported Row', 'chest_supported_row', 'hpull', 'pair', ['dumbbell', 'bench'], 1, ['rhomboids', 'lats'], ['rear_delts', 'biceps', 'traps'], [],
    ['Lie chest down on an incline bench.', 'Pull your elbows back past your ribs.', 'Lower until your arms hang straight.'],
    'Chest lifting off the pad', 'Stay glued to the pad so your back does the work.', 'Breathe out as you pull, in as you lower.');
  X('inverted_row', 'Inverted Row', 'inverted_row', 'hpull', 'body', ['bar'], 1, ['rhomboids', 'lats'], ['biceps', 'rear_delts', 'abs'], [],
    ['Hang under a bar at hip height with your body straight.', 'Pull your chest to the bar.', 'Lower until your arms are straight. Walk your feet in to make it easier.'],
    'Hips sagging', 'Squeeze your glutes and move as one plank.', 'Breathe out as you pull, in as you lower.');
  X('back_extension', 'Back Extension', 'back_extension', 'hinge_iso', 'body', ['machine'], 1, ['lower_back', 'glutes'], ['hamstrings'], ['lower_back'],
    ['Set the pad just below your hip bones.', 'Lower with a flat back until you feel your hamstrings.', 'Squeeze your glutes to rise until your body is straight.'],
    'Leaning back at the top', 'Stop when your body makes a straight line.', 'Breathe in on the way down, out on the way up.');

  /* ---------- legs ---------- */
  X('barbell_squat', 'Back Squat', 'squat', 'squat', 'bar', ['barbell'], 2, ['quads', 'glutes'], ['hamstrings', 'lower_back', 'abs'], ['knees', 'lower_back'],
    ['Set the bar on your upper back and brace your stomach.', 'Sit down between your hips, knees following your toes.', 'Drive up through the whole foot, chest and hips rising together.'],
    'Heels lifting', 'Push your hips back a little more, or put small plates under your heels.', 'Big breath at the top, hold it down and up, breathe out at the top.');
  X('front_squat', 'Front Squat', 'front_squat', 'squat', 'bar', ['barbell'], 3, ['quads'], ['glutes', 'abs', 'rhomboids'], ['knees'],
    ['Rest the bar on the front of your shoulders with your elbows high.', 'Sit straight down and stay upright.', 'Drive your elbows up as you stand.'],
    'Elbows dropping', 'Lift your elbows first, then your hips.', 'Big breath at the top, out as you finish.');
  X('goblet_squat', 'Goblet Squat', 'goblet_squat', 'squat', 'single', ['dumbbell'], 1, ['quads', 'glutes'], ['abs', 'hamstrings'], ['knees'],
    ['Hold one dumbbell against your chest.', 'Sit down until your elbows pass inside your knees.', 'Stand up tall and squeeze your glutes.'],
    'Falling forward', 'Keep the weight touching your chest and your heels down.', 'Breathe in on the way down, out on the way up.');
  X('bodyweight_squat', 'Bodyweight Squat', 'bodyweight_squat', 'squat', 'body', [], 1, ['quads', 'glutes'], ['hamstrings', 'abs'], [],
    ['Feet shoulder width, toes slightly out.', 'Sit back and down, arms reaching forward for balance.', 'Stand up by pushing the floor away.'],
    'Knees caving in', 'Push them out in line with your toes.', 'Breathe in on the way down, out on the way up.');
  X('bodyweight_pistol', 'Pistol Squat', 'pistol', 'squat', 'body', [], 3, ['quads', 'glutes'], ['hamstrings', 'abs', 'calves'], ['knees'],
    ['Stand on one leg with the other reaching forward.', 'Sit down slowly, heel flat, arms out for balance.', 'Press up without letting the free foot touch.'],
    'Dropping into the bottom', 'Hold a door frame or squat to a chair until you own the lowering.', 'Breathe in on the way down, out on the way up.');
  X('leg_press', 'Leg Press', 'leg_press', 'squat', 'stack', ['machine'], 1, ['quads', 'glutes'], ['hamstrings'], ['knees'],
    ['Feet shoulder width in the middle of the platform.', 'Lower until your knees reach about 90 degrees.', 'Press through your whole foot and stop just before your knees lock.'],
    'Hips curling off the seat', 'Stop the descent before your lower back leaves the pad.', 'Breathe in on the way down, out as you press.');
  X('bulgarian_split_squat', 'Bulgarian Split Squat', 'split_squat', 'lunge', 'pair', ['dumbbell', 'bench'], 2, ['quads', 'glutes'], ['hamstrings', 'abs'], ['knees'],
    ['Rest your back foot on a bench, front foot a long step ahead.', 'Drop your back knee straight down.', 'Drive up through the front heel.'],
    'Pushing off the back foot', 'Treat the back leg as a stand. The front leg does the lifting.', 'Breathe in on the way down, out on the way up.');
  X('reverse_lunge', 'Reverse Lunge', 'lunge', 'lunge', 'pair', ['dumbbell'], 1, ['quads', 'glutes'], ['hamstrings', 'calves'], ['knees'],
    ['Step back and land on the ball of your foot.', 'Lower until your back knee is just above the floor.', 'Push through the front foot to stand.'],
    'Stepping back in a straight line and wobbling', 'Keep your feet hip width apart, like on two train tracks.', 'Breathe in as you step, out as you stand.');
  X('step_up', 'Step-Up', 'step_up', 'lunge', 'pair', ['dumbbell', 'box'], 1, ['quads', 'glutes'], ['hamstrings', 'calves'], ['knees'],
    ['Put your whole foot on the step.', 'Lean slightly forward and stand up on that leg.', 'Lower slowly instead of dropping.'],
    'Bouncing off the bottom foot', 'Lift the toes of the bottom foot before you push.', 'Breathe out as you step up, in as you lower.');
  X('leg_extension', 'Leg Extension', 'leg_extension', 'quad_iso', 'stack', ['machine'], 1, ['quads'], [], ['knees'],
    ['Line your knees up with the machine pivot.', 'Straighten your legs and squeeze for a second.', 'Lower over two or three seconds.'],
    'Kicking the weight up', 'Use a weight you can hold still at the top.', 'Breathe out on the way up, in on the way down.');
  X('romanian_deadlift', 'Romanian Deadlift', 'rdl', 'hinge', 'bar', ['barbell'], 2, ['hamstrings', 'glutes'], ['lower_back', 'traps'], ['lower_back'],
    ['Start standing, bar against your thighs, knees soft.', 'Push your hips back and slide the bar down your legs.', 'Stop when your hamstrings are tight, then drive your hips forward.'],
    'Rounding to reach the floor', 'Depth is where your hamstrings stop you, not where the floor is.', 'Breathe in on the way down, out as you stand.');
  X('db_rdl', 'Dumbbell Romanian Deadlift', 'db_rdl', 'hinge', 'pair', ['dumbbell'], 1, ['hamstrings', 'glutes'], ['lower_back', 'traps'], ['lower_back'],
    ['Hold the dumbbells in front of your thighs.', 'Push your hips back with a flat back.', 'Squeeze your glutes to stand tall.'],
    'Squatting it', 'Your shins should stay almost vertical. Move your hips, not your knees.', 'Breathe in on the way down, out as you stand.');
  X('conventional_deadlift', 'Deadlift', 'deadlift', 'hinge', 'bar', ['barbell'], 3, ['glutes', 'hamstrings', 'lower_back'], ['quads', 'traps', 'lats', 'brachioradialis'], ['lower_back'],
    ['Bar over the middle of your feet, shins close, back flat.', 'Pull the slack out of the bar, then push the floor away.', 'Finish standing tall with your glutes squeezed.'],
    'Hips shooting up first', 'Tighten your lats and think of a leg press, not a pull.', 'Big breath before you pull, out at the top.');
  X('sumo_deadlift', 'Sumo Deadlift', 'sumo_deadlift', 'hinge', 'bar', ['barbell'], 3, ['glutes', 'quads'], ['hamstrings', 'lower_back', 'traps'], ['lower_back'],
    ['Stand wide with your toes out and hands inside your knees.', 'Open your knees and lift your chest.', 'Push the floor apart and stand tall.'],
    'Knees falling in', 'Bring your stance in a little and keep pushing your knees out.', 'Big breath before you pull, out at the top.');
  X('leg_curl', 'Lying Leg Curl', 'leg_curl', 'ham_iso', 'stack', ['machine'], 1, ['hamstrings'], ['calves'], [],
    ['Line your knees up with the pivot, pad above your heels.', 'Curl your heels towards your hips.', 'Lower over two or three seconds.'],
    'Hips lifting off the pad', 'Press your hips down and lighten the stack.', 'Breathe out as you curl, in as you lower.');
  X('hip_thrust', 'Barbell Hip Thrust', 'hip_thrust', 'glute', 'bar', ['barbell', 'bench'], 2, ['glutes'], ['hamstrings', 'quads'], [],
    ['Upper back on the bench, padded bar across your hips.', 'Drive through your heels until your body is level.', 'Hold for a second, chin tucked.'],
    'Arching at the top', 'Tuck your chin and ribs. Stop when your hips are level.', 'Breathe out on the way up, in on the way down.');
  X('glute_bridge', 'Glute Bridge', 'glute_bridge', 'glute', 'body', [], 1, ['glutes'], ['hamstrings', 'abs'], [],
    ['Lie down with your knees bent and feet flat.', 'Push through your heels and lift your hips.', 'Squeeze for two seconds at the top.'],
    'Pushing from the lower back', 'Tuck your tailbone before you lift.', 'Breathe out on the way up, in on the way down.');
  X('standing_calf_raise', 'Standing Calf Raise', 'standing_calf', 'calf', 'pair', ['dumbbell'], 1, ['calves'], [], [],
    ['Balls of your feet on a step, heels hanging.', 'Drop your heels until you feel a stretch.', 'Rise as high as you can and hold for a second.'],
    'Bouncing', 'Pause at the bottom and at the top.', 'Breathe out on the way up, in on the way down.');
  X('calf_raise_body', 'Bodyweight Calf Raise', 'standing_calf', 'calf', 'body', [], 1, ['calves'], [], [],
    ['Stand on a step with your heels hanging, hand on a wall.', 'Lower into a stretch.', 'Rise high and hold. Use one leg when two get easy.'],
    'Rushing the reps', 'Two seconds down, one second hold at the top.', 'Breathe out on the way up, in on the way down.');
  X('seated_calf_raise', 'Seated Calf Raise', 'seated_calf', 'calf', 'pair', ['dumbbell', 'bench'], 1, ['calves'], [], [],
    ['Sit with the balls of your feet on a plate and weights on your knees.', 'Lower your heels fully.', 'Press up onto your toes and pause.'],
    'Short, quick reps', 'Count one second at each end.', 'Breathe out on the way up, in on the way down.');

  /* ---------- arms ---------- */
  X('barbell_curl', 'Barbell Curl', 'barbell_curl', 'biceps', 'bar', ['barbell'], 1, ['biceps'], ['brachioradialis', 'wrist_flexors'], ['elbows'],
    ['Stand tall with your elbows at your sides.', 'Curl the bar up without moving your upper arms.', 'Lower all the way over two or three seconds.'],
    'Swinging from the hips', 'Stand with your back against a wall for a set to feel the difference.', 'Breathe out as you curl, in as you lower.');
  X('incline_db_curl', 'Incline Dumbbell Curl', 'incline_curl', 'biceps', 'pair', ['dumbbell', 'bench'], 1, ['biceps'], ['brachioradialis'], ['elbows'],
    ['Lie back on an incline bench and let your arms hang.', 'Curl with your elbows staying behind your body.', 'Lower to a full stretch.'],
    'Elbows drifting forward', 'Keep them pointing at the floor for the whole rep.', 'Breathe out as you curl, in as you lower.');
  X('hammer_curl', 'Hammer Curl', 'hammer_curl', 'biceps', 'pair', ['dumbbell'], 1, ['brachioradialis', 'biceps'], ['wrist_flexors'], ['elbows'],
    ['Palms facing each other, elbows at your sides.', 'Curl until your forearms are nearly vertical.', 'Lower slowly.'],
    'Shoulders helping', 'Pull your shoulders down before every rep.', 'Breathe out as you curl, in as you lower.');
  X('triceps_pushdown', 'Triceps Pushdown', 'pushdown', 'triceps', 'stack', ['cable'], 1, ['triceps'], [], ['elbows'],
    ['Elbows at your sides, slight forward lean.', 'Push down until your arms are straight.', 'Let the bar rise until your forearms pass level.'],
    'Elbows moving forward and back', 'Pin them to your ribs and lighten the stack.', 'Breathe out as you push, in as it rises.');
  X('overhead_extension', 'Overhead Triceps Extension', 'overhead_extension', 'triceps', 'single', ['dumbbell'], 1, ['triceps'], ['abs'], ['elbows', 'shoulders'],
    ['Hold one dumbbell overhead with both hands.', 'Bend your elbows and lower it behind your head.', 'Straighten your arms without arching your back.'],
    'Elbows flaring wide', 'Point them forward and squeeze your glutes.', 'Breathe in as you lower, out as you extend.');
  X('skullcrusher', 'Lying Triceps Extension', 'skullcrusher', 'triceps', 'bar', ['barbell', 'bench'], 2, ['triceps'], [], ['elbows'],
    ['Lie back with the bar over your forehead, arms tilted slightly back.', 'Bend only at the elbows and lower the bar behind your head.', 'Extend back to the start.'],
    'Turning it into a press', 'Keep your upper arms still and use less weight.', 'Breathe in as you lower, out as you extend.');

  /* ---------- arm wrestling ---------- */
  X('aw_belt_pronation', 'Strap Pronation', 'aw_pronation', 'aw', 'single', ['table'], 1, ['pronators', 'brachioradialis'], ['wrist_flexors'], ['elbows'],
    ['Wrap the strap over your knuckles with your elbow on the pad.', 'Turn your palm down against the pull.', 'Come back slowly without losing the wrist.'],
    'Lifting the elbow', 'Keep it planted and turn only the forearm.', 'Breathe out as you turn, in as you return.');
  X('aw_rolling_cup', 'Cable Wrist Cup', 'aw_cupping', 'aw', 'stack', ['cable', 'table'], 1, ['wrist_flexors'], ['pronators', 'biceps'], ['elbows'],
    ['Elbow on the pad, handle low in your fingers.', 'Curl your fingers, then your wrist towards you.', 'Open slowly, all the way to your fingertips.'],
    'Pulling with the arm', 'Fix your elbow angle and move only the wrist.', 'Breathe out as you cup, in as you open.');
  X('aw_rising_lift', 'Rising Wrist Lift', 'aw_rising', 'aw', 'single', ['table'], 1, ['brachioradialis', 'wrist_flexors'], ['biceps'], ['elbows'],
    ['Hold the strap handle with your thumb on top and elbow bent.', 'Tilt your knuckles up towards you.', 'Hold for a second and lower slowly.'],
    'Curling the elbow', 'Keep it at 90 degrees. Only the wrist moves.', 'Breathe out as you lift, in as you lower.');
  X('aw_back_pressure', 'Back Pressure Drag', 'aw_back_pressure', 'aw', 'stack', ['cable', 'table'], 2, ['brachioradialis', 'lats', 'biceps'], ['rhomboids'], ['elbows'],
    ['Set your hand as you would on the table.', 'Pull straight back with your whole body, elbow angle locked.', 'Return slowly without opening your arm.'],
    'Arm opening under load', 'Lower the weight until your elbow angle never changes.', 'Breathe out as you drag, in as you return.');
  X('aw_side_pressure', 'Side Pressure', 'aw_side_pressure', 'aw', 'stack', ['cable', 'table'], 2, ['mid_chest', 'front_delts', 'wrist_flexors'], ['obliques', 'pronators'], ['elbows', 'shoulders'],
    ['Stand side on to the cable with your hand in front of your shoulder.', 'Turn your body and arm together towards the pin.', 'Keep your hand in line with your shoulder.'],
    'Shoulder left behind the hand', 'Rotate your chest with the arm. This protects your upper arm.', 'Breathe out as you turn, in as you return.');
  X('aw_fat_grip_hold', 'Towel Hang', 'towel_hang', 'grip', 'time', ['bar'], 2, ['wrist_flexors', 'brachioradialis'], ['lats', 'biceps'], [],
    ['Loop two towels over a bar and grip them hard.', 'Hang with your shoulders pulled down and arms slightly bent.', 'Hold until just before your grip fails.'],
    'Hanging on loose shoulders', 'Pull your shoulder blades down before you lift your feet.', 'Slow, steady breaths.');

  /* ---------- power and conditioning ---------- */
  X('kb_swing', 'Kettlebell Swing', 'kb_swing', 'power', 'single', ['kettlebell'], 2, ['glutes', 'hamstrings'], ['lower_back', 'abs', 'front_delts'], ['lower_back'],
    ['Hike the bell back between your legs with a flat back.', 'Snap your hips forward and let the bell float to chest height.', 'Let it fall, then hinge at the last moment.'],
    'Lifting with your arms', 'Your arms are ropes. The hips throw the bell.', 'Sharp breath out as your hips snap.');
  X('box_jump', 'Box Jump', 'box_jump', 'power', 'body', ['box'], 2, ['quads', 'glutes', 'calves'], ['hamstrings', 'abs'], ['knees'],
    ['Dip quickly and swing your arms back.', 'Jump up and land softly with your whole foot on the box.', 'Stand tall, then step down.'],
    'Landing in a deep squat', 'Use a lower box. The jump should be high, not the box.', 'Breathe out as you jump.');
  X('rotational_punch', 'Cable Punch', 'rotational_punch', 'power', 'stack', ['cable'], 2, ['obliques', 'mid_chest', 'front_delts'], ['triceps', 'glutes', 'quads'], ['shoulders'],
    ['Stand in your fighting stance with the cable behind you.', 'Turn the back foot and hip, then let the fist follow.', 'Return slowly to your guard.'],
    'Punching with the arm only', 'Start every rep from the back foot.', 'Sharp breath out with every punch.');
  X('medball_slam', 'Medicine Ball Slam', 'medball_slam', 'power', 'single', ['ball'], 1, ['abs', 'lats', 'obliques'], ['triceps', 'glutes', 'quads'], [],
    ['Reach tall with the ball overhead.', 'Pull it down hard in front of your feet.', 'Hinge and bend your knees to pick it up.'],
    'Rounding to pick it up', 'Sit your hips back and keep your chest up.', 'Sharp breath out as you slam.');
  X('guard_shadow_burn', 'Weighted Shadow Boxing', 'boxing', 'conditioning', 'time', [], 1, ['front_delts', 'side_delts', 'obliques'], ['triceps', 'abs', 'traps'], [],
    ['Hands at your cheekbones, chin down. Light weights are optional.', 'Throw straight, relaxed punches from the hips.', 'Bring each hand straight back to your face.'],
    'Dropping the other hand', 'Keep it touching your cheek while you punch.', 'Short breath out with every punch.');
  X('mountain_climber', 'Mountain Climber', 'mountain_climber', 'conditioning', 'time', [], 1, ['abs', 'quads'], ['front_delts', 'obliques', 'glutes'], [],
    ['Start at the top of a push-up.', 'Drive one knee towards your chest, then switch.', 'Keep your hips level and your hands under your shoulders.'],
    'Hips bouncing up', 'Slow down until your back stays flat.', 'Breathe steadily, out with every second step.');

  /* ---------- core ---------- */
  X('hanging_leg_raise', 'Hanging Leg Raise', 'leg_raise', 'core', 'body', ['bar'], 2, ['abs'], ['obliques', 'wrist_flexors', 'quads'], [],
    ['Hang still with your shoulders pulled down.', 'Raise your legs and curl your hips up at the top.', 'Lower slowly without swinging. Bend your knees to make it easier.'],
    'Swinging', 'Pause for a second at the bottom of every rep.', 'Breathe out on the way up, in on the way down.');
  X('ab_plank_hollow', 'Plank', 'plank', 'core', 'time', [], 1, ['abs', 'obliques'], ['glutes', 'quads', 'front_delts'], [],
    ['Elbows under your shoulders, body in one line.', 'Tuck your tailbone and squeeze your glutes.', 'Pull your elbows towards your toes without moving.'],
    'Lower back sagging', 'Stop the set there. A tight 20 seconds beats a loose minute.', 'Short breaths behind a tight stomach.');
  X('side_plank', 'Side Plank', 'side_plank', 'core', 'time', [], 1, ['obliques'], ['abs', 'glutes', 'side_delts'], ['shoulders'],
    ['Elbow under your shoulder, feet stacked.', 'Lift your hips until your body is straight.', 'Hold, then switch sides.'],
    'Hips dropping back', 'Push them slightly forward and squeeze your glutes.', 'Slow, steady breaths.');
  X('crunch', 'Crunch', 'crunch', 'core', 'body', [], 1, ['abs'], ['obliques'], [],
    ['Lie down with your knees bent and fingertips at your ears.', 'Curl your ribs towards your hips.', 'Lower slowly until your shoulder blades touch.'],
    'Pulling on your neck', 'Keep space under your chin and lift with your ribs.', 'Breathe out as you curl, in as you lower.');
  X('cable_crunch', 'Cable Crunch', 'cable_crunch', 'core', 'stack', ['cable'], 1, ['abs'], ['obliques'], [],
    ['Kneel facing the stack with the rope beside your head.', 'Curl your ribs to your hips, rounding your back.', 'Rise slowly to a stretch.'],
    'Sitting back on your heels', 'Keep your hips still and bend only your spine.', 'Breathe out as you curl, in as you rise.');
  X('dead_bug', 'Dead Bug', 'dead_bug', 'core', 'body', [], 1, ['abs'], ['obliques', 'quads'], [],
    ['Lie down with your arms up and knees over your hips.', 'Lower the opposite arm and leg, back pressed to the floor.', 'Return and switch sides.'],
    'Lower back lifting', 'Move your leg only as far as your back stays flat.', 'Breathe out as you reach, in as you return.');
  X('russian_twist', 'Russian Twist', 'russian_twist', 'core', 'single', [], 1, ['obliques'], ['abs'], ['lower_back'],
    ['Sit back with your chest tall and knees bent.', 'Turn your whole chest to one side, then the other.', 'Hold a weight close to make it harder.'],
    'Moving only your arms', 'Your shoulders should turn with your hands.', 'Breathe out on every turn.');
  X('ab_wheel', 'Ab Wheel Rollout', 'ab_wheel', 'core', 'body', ['wheel'], 3, ['abs'], ['lats', 'obliques', 'front_delts'], ['lower_back'],
    ['Kneel with the wheel under your shoulders.', 'Roll out as far as you can keep your back flat.', 'Pull back with your stomach, not your hips.'],
    'Lower back arching', 'Shorten the roll and tuck your tailbone first.', 'Breathe in as you roll out, out as you return.');


  /* ---------- expanded arm-wrestling & forearm specialization ---------- */
  X('aw_supination_strap', 'Supination Belt Pull', 'aw_pronation', 'aw', 'single', ['dumbbell'], 1, ['pronators', 'biceps'], ['wrist_flexors'], ['elbows'],
    ['Wrap a belt or strap around the pinky side of your palm with elbow tucked at 90 degrees.', 'Rotate your forearm outward (palm up) while keeping your elbow anchored to your hip.', 'Lower smoothly under control without letting the wrist collapse.'],
    'Jerking with the shoulder', 'Lock your upper arm against your ribs and move only through forearm rotation.', 'Breathe out as you supinate, in as you return.');
  X('aw_wrist_extension', 'Dumbbell Wrist Extension', 'aw_rising', 'grip', 'single', ['dumbbell'], 1, ['brachioradialis'], ['wrist_flexors'], ['elbows'],
    ['Rest your forearm palm-down across your thigh or a bench with the wrist hanging off.', 'Extend the back of your hand upward smoothly for a full contraction.', 'Lower slowly for 2 to 3 seconds to build elbow-tendon resilience.'],
    'Using momentum from the elbow', 'Keep the forearm pinned flat and use a light, strict load.', 'Breathe out as you lift, in as you lower.');
  X('aw_finger_containment', 'Finger Containment Roll', 'aw_cupping', 'aw', 'single', ['dumbbell'], 1, ['wrist_flexors'], ['brachioradialis'], ['elbows'],
    ['Hold a dumbbell with forearm supported palm-up and let it roll down to your fingertips.', 'Curl your fingers tightly closed first, then cup your wrist inward.', 'Control the unroll slowly; avoid heavy ballistic drops on finger tendons.'],
    'Dropping the weight onto the fingertips', 'Use a smooth 2-second lowering phase and moderate reps (10 to 15).', 'Breathe out as you curl and cup, in as you unroll.');
  X('aw_ulnar_deviation', 'Ulnar Deviation Lever', 'aw_rising', 'aw', 'single', ['dumbbell'], 2, ['wrist_flexors', 'brachioradialis'], ['pronators'], ['elbows'],
    ['Hold a light dumbbell or lever bar by one end behind your hip with arm straight.', 'Tilt your wrist downward and back (pinky side leading) to train low-hand chop strength.', 'Start conservatively; connective tissue adapts slower than muscle.'],
    'Loading too heavy too soon', 'Build tendon tolerance with 12 to 15 clean reps before adding weight.', 'Breathe out on the lever lift, in as you lower.');

  var MESH_TO_SUB = {
    upper_chest: ['upper_chest'], mid_chest: ['mid_chest', 'lower_chest'],
    front_delts: ['anterior_deltoid'], side_delts: ['lateral_deltoid'], rear_delts: ['posterior_deltoid', 'rotator_cuff'],
    traps: ['trapezius'], lats: ['lats'], rhomboids: ['rhomboids', 'upper_back'], lower_back: ['spinal_erectors'],
    biceps: ['biceps_long_head', 'biceps_short_head', 'brachialis'], triceps: ['triceps_long_head', 'triceps_lateral_head', 'triceps_medial_head'],
    brachioradialis: ['brachioradialis', 'wrist_extensors'], wrist_flexors: ['wrist_flexors', 'finger_flexors', 'grip'], pronators: ['pronators', 'supinators'],
    abs: ['rectus_abdominis', 'transverse_abs'], obliques: ['obliques'],
    glutes: ['gluteus_maximus', 'gluteus_medius'], quads: ['quadriceps', 'adductors'], hamstrings: ['hamstrings'], calves: ['gastrocnemius', 'soleus']
  };
  var PATTERN_STAB = {
    hpush: ['abs', 'rear_delts'], incline: ['abs', 'rear_delts'], dip: ['abs', 'traps'],
    vpush: ['abs', 'glutes', 'lower_back'], vpull: ['abs', 'wrist_flexors'], hpull: ['lower_back', 'abs'],
    squat: ['abs', 'lower_back', 'obliques'], hinge: ['abs', 'lats', 'wrist_flexors'], lunge: ['abs', 'obliques', 'calves'],
    aw: ['biceps', 'abs'], grip: ['biceps'], power: ['abs', 'lower_back'], conditioning: ['abs'], core: ['lower_back']
  };
  var DIFF_LABEL = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced' };

  var MAP = {};
  LIST.forEach(function (ex) {
    ex.difficulty = DIFF_LABEL[ex.level] || 'Intermediate';
    var usedM = {};
    ex.primary.concat(ex.secondary).forEach(function (m) { usedM[m] = 1; });
    ex.stabilizers = (PATTERN_STAB[ex.pattern] || ['abs']).filter(function (m) { return !usedM[m] && MUSCLES[m]; });
    var subs = [];
    ex.primary.forEach(function (m) { (MESH_TO_SUB[m] || []).forEach(function (s) { if (subs.indexOf(s) === -1) subs.push(s); }); });
    if (ex.id === 'aw_supination_strap') subs = ['supinators', 'biceps_short_head'];
    else if (ex.id === 'aw_wrist_extension') subs = ['wrist_extensors', 'brachioradialis'];
    else if (ex.id === 'aw_finger_containment') subs = ['finger_flexors', 'wrist_flexors', 'grip'];
    else if (ex.id === 'seated_calf_raise') subs = ['soleus'];
    else if (ex.id === 'standing_calf_raise') subs = ['gastrocnemius', 'soleus'];
    else if (ex.id === 'hammer_curl') subs = ['brachioradialis', 'brachialis'];
    else if (ex.id === 'incline_db_curl') subs = ['biceps_long_head', 'biceps_short_head'];
    else if (ex.id === 'overhead_extension') subs = ['triceps_long_head', 'triceps_medial_head'];
    ex.subMuscles = subs;
    ex.rom = ex.load === 'time' ? 'Hold rigid anatomical alignment for the full target duration.' : 'Move through a full, pain-free range of motion with a controlled 2-3s eccentric.';
    ex.safety = ex.pattern === 'aw'
      ? 'Connective-tissue warning: elbow and wrist tendons adapt slower than muscle. Avoid maximal 1RM testing and progress conservatively; gym lifts supplement but do not replace coached table practice.'
      : ex.joints.length
        ? 'Joint considerations: ' + ex.joints.join(', ').replace(/_/g, ' ') + '. Stop immediately if you feel sharp joint pain.'
        : 'Maintain neutral spine alignment and controlled tempo throughout every rep.';
    MAP[ex.id] = ex;
  });


  function has(ex, items) { return ex.gear.every(function (g) { return items.indexOf(g) !== -1; }); }
  // Other exercises that train the same thing, best match first
  function alternatives(id, items, avoidJoints) {
    var ex = MAP[id]; if (!ex) return [];
    var near = { hpush: ['incline', 'dip'], incline: ['hpush'], dip: ['hpush', 'triceps'], vpull: ['hpull', 'lat_iso'], hpull: ['vpull', 'rear_delt'], squat: ['lunge', 'quad_iso'], lunge: ['squat'], hinge: ['glute', 'hinge_iso', 'ham_iso'], glute: ['hinge'], ham_iso: ['hinge'], quad_iso: ['squat'], vpush: ['side_delt'], power: ['conditioning', 'hinge'] };
    return LIST.filter(function (o) { return o.id !== id && (!items || has(o, items)); }).map(function (o) {
      var s = 0;
      if (o.pattern === ex.pattern) s += 6; else if ((near[ex.pattern] || []).indexOf(o.pattern) !== -1) s += 3;
      o.primary.forEach(function (m) { if (ex.primary.indexOf(m) !== -1) s += 3; else if (ex.secondary.indexOf(m) !== -1) s += 1; });
      if (avoidJoints && o.joints.some(function (j) { return avoidJoints.indexOf(j) !== -1; })) s -= 4;
      s -= Math.abs(o.level - ex.level) * 0.5;
      return { ex: o, s: s };
    }).filter(function (r) { return r.s >= 3; }).sort(function (a, b) { return b.s - a.s; }).map(function (r) { return r.ex; });
  }

  var api = { MUSCLES: MUSCLES, SUB_MUSCLES: SUB_MUSCLES, GEAR: GEAR, GEAR_PRESETS: GEAR_PRESETS, LOADS: LOADS, EXERCISES: LIST, EXERCISE_MAP: MAP, has: has, alternatives: alternatives };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.IronPulseData = api;
})(typeof window !== 'undefined' ? window : globalThis);
