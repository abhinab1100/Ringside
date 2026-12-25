/* Everything about the plan lives here: movements, sessions, checklists. */
const MUS = { chest: 'Chest', upperchest: 'Upper chest', delt: 'Delts', tri: 'Triceps', bi: 'Biceps', lat: 'Lats', upperback: 'Upper back', lowerback: 'Spinal erectors', trap: 'Traps', abs: 'Abs', oblique: 'Obliques', forearm: 'Grip', quad: 'Quads', ham: 'Hamstrings', glute: 'Glutes', calf: 'Calves', hipflex: 'Hip flexors', adductor: 'Adductors', tva: 'Transverse abdominis' };

/* kind: db = per dumbbell, bar = barbell total, add = added to bodyweight, kb = kettlebell, bw = bodyweight.  e1: track estimated 1RM */
const EX = {
  lowIncDb:   { n: 'Low-incline dumbbell press', sub: '20–30° bench, not 45°', fig: 'lowIncDb', sets: 4, lo: 6, hi: 8, rest: 150, kind: 'db', w: 24, step: 2, e1: 1, cue: '1-second pause in the deep bottom stretch.' },
  pullup:     { n: 'Weighted pull-ups', sub: '+16–20 kg kettlebell', fig: 'pullup', sets: 4, lo: 5, hi: 6, rest: 150, kind: 'add', w: 16, step: 2, e1: 1, cue: 'Full dead hang, chest to bar, 3-second slow lower.' },
  dips:       { n: 'Weighted chest dips', sub: '+16–20 kg kettlebell', fig: 'dips', sets: 3, lo: 6, hi: 8, rest: 120, kind: 'add', w: 16, step: 2, e1: 1, cue: 'Lean torso forward about 25°, flare elbows slightly.' },
  gorilla:    { n: 'Single-arm gorilla row', sub: '24 kg kettlebell', fig: 'gorilla', sets: 3, lo: 8, hi: 8, rest: 90, kind: 'kb', w: 24, step: 4, per: 'arm', cue: 'Flat back, drive elbow to hip.' },
  legRaise:   { n: 'Hanging leg raises', sub: 'Bodyweight', fig: 'legRaise', sets: 3, lo: 10, hi: 12, rest: 90, kind: 'bw', w: 0, step: 1, cue: 'Curl pelvis up, zero swinging.' },
  suitcase:   { n: 'Heavy suitcase carry', sub: '24 kg kettlebell', fig: 'suitcase', sets: 2, lo: 30, hi: 30, rest: 60, kind: 'kb', w: 24, step: 4, unit: 'm', per: 'side', rstep: 5, cue: 'Walk tall, brace obliques and grip.' },
  lowIncBar:  { n: 'Low-incline barbell press', sub: '20–30° bench', fig: 'lowIncBar', sets: 4, lo: 6, hi: 8, rest: 150, kind: 'bar', w: 50, step: 2.5, e1: 1, cue: 'Progress steadily past 50 kg, control to upper chest.' },
  splitSquat: { n: 'Bulgarian split squats', sub: '20–24 kg at chest, or 16 kg × 2', fig: 'splitSquat', sets: 4, lo: 7, hi: 8, rest: 120, kind: 'kb', w: 20, step: 4, per: 'leg', cue: 'Drive through the front heel.' },
  deficitPush:{ n: 'Feet-elevated deficit push-ups', sub: 'Hands on kettlebell handles or blocks', fig: 'deficitPush', sets: 3, lo: 8, hi: 12, rest: 90, kind: 'bw', w: 0, step: 2.5, cue: 'Sink chest deep below hands.' },
  chinup:     { n: 'Explosive chin-ups', sub: 'Bodyweight or +8–12 kg', fig: 'chinup', sets: 3, lo: 6, hi: 8, rest: 120, kind: 'add', w: 0, step: 2, e1: 1, cue: 'Explosive pull to chest, 3-second slow lower.' },
  slRdl:      { n: 'Single-leg kettlebell RDL', sub: '20–24 kg', fig: 'slRdl', sets: 3, lo: 8, hi: 8, rest: 90, kind: 'kb', w: 20, step: 4, per: 'leg', cue: 'Hinge hips, flat back.' },
  swing:      { n: 'Two-handed kettlebell swings', sub: '24 kg', fig: 'swing', sets: 4, lo: 15, hi: 15, rest: 60, kind: 'kb', w: 24, step: 4, cue: 'Violent hip-hinge snap for punching power and fat burn.' }
};
const KIND = { db: 'kg per dumbbell', bar: 'kg on the bar, total', add: 'kg added', kb: 'kg', bw: 'kg added' };

const WARM = [
  { id: 'halo', n: 'Kettlebell halos', dose: '8 each way, 8–12 kg', fig: 'halo', cue: 'Ribs down, glutes tight. Circle close around the head.' },
  { id: 'wall', n: 'Scapular wall slides or band pull-aparts', dose: '10 reps', fig: 'wallSlide', cue: 'Forearms stay on the wall as you slide up.' },
  { id: 'pry', n: 'Deep squat pry-outs', dose: '8 reps, 2-second pause', fig: 'pryOut', cue: 'Elbows push the knees open, chest tall, heels down.' },
  { id: 'wgs', n: 'World’s greatest stretch', dose: '3 per side', fig: 'greatest', cue: 'Long back leg, elbow to instep, then rotate and reach.' }
];
const PULSE = [{ id: 'rope', n: 'Jump rope' }, { id: 'erg', n: 'Row' }, { id: 'walk', n: 'Incline walk' }];
const COOL = [
  { n: 'Doorway or rack pec stretch', side: 'Left', fig: 'pecStretch', flip: 1, cue: 'Forearm on the frame, turn the chest away.' },
  { n: 'Doorway or rack pec stretch', side: 'Right', fig: 'pecStretch', cue: 'Forearm on the frame, turn the chest away.' },
  { n: 'Overhead lat bar hang', side: '', fig: 'latHang', cue: 'Relax the shoulders up, long exhales.' },
  { n: 'Kneeling hip flexor couch stretch', side: 'Left', fig: 'couch', cue: 'Tuck the pelvis, squeeze the glute, stay tall.' },
  { n: 'Kneeling hip flexor couch stretch', side: 'Right', fig: 'couch', flip: 1, cue: 'Tuck the pelvis, squeeze the glute, stay tall.' },
  { n: 'Seated glute figure-4', side: 'Left', fig: 'figure4', cue: 'Ankle over knee, hinge with a long spine.' },
  { n: 'Seated glute figure-4', side: 'Right', fig: 'figure4', flip: 1, cue: 'Ankle over knee, hinge with a long spine.' }
];

const STN = {
  twist: { n: 'Russian twists', fig: 'twist', cue: 'Rotate the ribs, not just the arms.' },
  ropes: { n: 'Battle ropes', fig: 'ropes', cue: 'Soft knees, fast hands, keep breathing.' },
  pushRow: { n: 'Weighted push-up rows', fig: 'pushRow', cue: 'Hips square as you row.' },
  latJump: { n: 'Lateral jumps', fig: 'latJump', cue: 'Quiet landings, knees over toes.' },
  boxJump: { n: 'Box jumps', fig: 'boxJump', cue: 'Land soft, stand tall, step down.' },
  swing8: { n: 'Kettlebell swings, 8 kg', fig: 'swing', cue: 'Snap the hips, arms are ropes.' },
  dipsBw: { n: 'Dips', fig: 'dipsBw', cue: 'Shoulders down, full range.' },
  barRow: { n: 'Bar rows', fig: 'barRow', cue: 'Body straight, chest to bar.' },
  rope: { n: 'Jump rope', fig: 'rope', cue: 'Low bounce, relaxed shoulders.' },
  shadow: { n: 'Shadowboxing burst', fig: 'shadow', cue: 'Hands return to guard every time.' }
};
const STN_DEFAULT = ['twist', 'ropes', 'pushRow', 'latJump', 'boxJump', 'swing8', 'dipsBw', 'barRow', 'rope', 'shadow'];

const SES = {
  box1: { n: 'Boxing #1', t: 'Conditioning and bag', type: 'box', fig: 'swing' },
  box2: { n: 'Boxing #2', t: 'Technique', type: 'box', fig: 'shadow',
    list: [['Footwork', ['Step-drag in all four directions, stance never crosses', 'Pivot off the lead foot after a jab', 'Exit on an angle, not straight back']],
      ['Guard', ['Chin down, lead shoulder up', 'Hands return to the cheekbone after every punch', 'Elbows cover the ribs']],
      ['Defense', ['Slip inside and outside the jab', 'Catch and parry, then answer', 'Roll under the hook with the legs, not the back']],
      ['Combinations', ['Jab, cross', 'Jab, cross, lead hook', 'Jab, cross, slip, cross']],
      ['Technical shadowboxing', ['Round at half speed for shape', 'Round of defense first, then counter', 'Round of free movement, breathing on every punch']]] },
  gymA: { n: 'Gym Day A', t: 'Upper chest #1, heavy pull and core', type: 'gym', fig: 'lowIncDb', ex: ['lowIncDb', 'pullup', 'dips', 'gorilla', 'legRaise', 'suitcase'] },
  rest1: { n: 'Full rest', t: 'Vacuums and a 15-minute walk', type: 'rest', fig: 'walk' },
  box3: { n: 'Boxing #3', t: 'Weighted punches and drills', type: 'box', fig: 'shadow',
    list: [['Session blocks', ['Weighted shadowboxing, 2-minute rounds', 'Heavy bag rounds', 'Partner or pad drills']]] },
  gymB: { n: 'Gym Day B', t: 'Upper chest #2, legs and rotational power', type: 'gym', fig: 'lowIncBar', ex: ['lowIncBar', 'splitSquat', 'deficitPush', 'chinup', 'slRdl', 'swing'] },
  rest2: { n: 'Full rest', t: 'Full recovery check-in', type: 'rest', fig: 'vacuum' }
};
const WEEK = ['box1', 'box2', 'gymA', 'rest1', 'box3', 'gymB', 'rest2'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STAGES = ['Pulse raiser', 'Mobility', 'Ramp-up', 'Lifting', 'Cool-down', 'Contrast'];

const HABITS = [
  ['protein', 'Full whole-food protein portions', 'Every main meal'],
  ['trim', 'Carbs and oils trimmed 20%', 'Smaller scoop, measured oil'],
  ['timing', 'Carbs 2–3 hours before boxing', 'Skip the tick on days without boxing'],
  ['walk', '10-minute post-meal walk', 'Helps digestion and bloating'],
  ['legumes', 'Legumes rinsed, bloating checked', 'Note anything that set it off'],
  ['d3k2', 'Vitamin D3 + K2', 'Vienna winter: bone and tendon support. Dose per your label']
];
