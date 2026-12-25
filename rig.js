/* Ringside movement rig.
   A jointed figure with fixed limb lengths. Each movement is a list of poses
   (hip position, torso angle, hand and foot targets); elbows and knees are solved
   by two-bone inverse kinematics, so limbs never stretch between poses.
   Angles are in degrees. Torso 0 = upright, + = leaning toward the right (forward).
   A target is [x,y] on the stage, ['p',angle,length] from its own joint (0 = straight
   down, + = forward) or ['r',dx,dy] offset from its own joint. */
const Rig = (() => {
  const UA = 32, FA = 30, TH = 44, SH = 44, NECK = 54, SHO = 46, D = Math.PI / 180;
  const C = { near: '#B8C4D4', far: '#56657C', torso: '#A6B4C7', torsoFar: '#8493A8', shorts: '#22304A', shortsFar: '#182237',
    shoe: '#E8EEF6', shoeFar: '#76859B', hair: '#2B3850', hit: '#0EA5E9', hit2: '#5CC3EE', iron: '#334155', ironLt: '#64748B', pad: '#1E293B', red: '#EF4444', floor: '#243044' };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const n1 = v => Math.round(v * 10) / 10, pt = p => n1(p[0]) + ' ' + n1(p[1]);

  // ---------- shapes: every shape is one <path>, so frames patch attributes instead of rebuilding nodes
  const P = (d, fill, o = {}) => ({ d, fill: fill || 'none', stroke: o.s || 'none', 'stroke-width': o.w || 0, opacity: o.o == null ? 1 : o.o });
  const ell = (c, rx, ry, rot = 0) => {
    const u = [Math.cos(rot * D) * rx, Math.sin(rot * D) * rx], a = add(c, u, -1), b = add(c, u);
    return `M${pt(a)}A${n1(rx)} ${n1(ry)} ${n1(rot)} 1 1 ${pt(b)}A${n1(rx)} ${n1(ry)} ${n1(rot)} 1 1 ${pt(a)}Z`;
  };
  const circ = (c, r) => ell(c, r, r);
  const line = (...p) => 'M' + p.map(pt).join('L');
  function limb(a, b, wa, wm, wb) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, n = [-dy / l, dx / l], m = mix(a, b, .42), q = 2 * wm - (wa + wb) / 2;
    return `M${pt(add(a, n, wa))}Q${pt(add(m, n, q))} ${pt(add(b, n, wb))}A${wb} ${wb} 0 0 0 ${pt(add(b, n, -wb))}Q${pt(add(m, n, -q))} ${pt(add(a, n, -wa))}A${wa} ${wa} 0 0 0 ${pt(add(a, n, wa))}Z`;
  }
  function ik(a, b, l1, l2, s) {
    let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || .01;
    const mx = l1 + l2 - .4, k = Math.min(d, mx);
    const end = d > mx ? [a[0] + dx / d * mx, a[1] + dy / d * mx] : b;
    const x = (l1 * l1 - l2 * l2 + k * k) / (2 * k), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)) * s, ux = dx / d, uy = dy / d;
    return { j: [a[0] + ux * x + uy * h, a[1] + uy * x - ux * h], e: end };
  }
  const abs = (t, root) => t[0] === 'p' ? [root[0] + Math.sin(t[1] * D) * t[2], root[1] + Math.cos(t[1] * D) * t[2]] : t[0] === 'r' ? [root[0] + t[1], root[1] + t[2]] : t;

  // ---------- props
  const kb = (h, ang = 0, r = 11) => {
    const v = [Math.sin(ang * D), Math.cos(ang * D)], n = [v[1], -v[0]], c = add(h, v, r + 7), b = add(h, v, 7);
    return [P(`M${pt(add(b, n, 7))}L${pt(add(h, n, 6))}Q${pt(add(h, v, -4))} ${pt(add(h, n, -6))}L${pt(add(b, n, -7))}`, 'none', { s: C.ironLt, w: 3.6 }), P(circ(c, r), C.iron, { s: C.ironLt, w: 1.4 }), P(circ(c, r * .42), C.hit, { o: .9 })];
  };
  const db = h => [P(circ(h, 10), C.iron, { s: C.ironLt, w: 1.6 }), P(circ(h, 5.5), 'none', { s: C.ironLt, w: 1 }), P(circ(h, 2.4), C.shoe)];
  const plate = h => [P(circ(h, 20), C.iron, { s: C.ironLt, w: 1.8 }), P(circ(h, 14), 'none', { s: C.ironLt, w: 1 }), P(circ(h, 5), C.ironLt), P(circ(h, 2.4), C.shoe)];
  const glove = h => [P(circ(h, 7.5), C.red)];
  const bar = c => [P(line([c[0] + 9, c[1]], [c[0] + 9, 300]), 'none', { s: C.pad, w: 5 }), P(circ(c, 3.6), C.shoe)];
  const slab = (a, b, w = 10, col = C.pad) => P(line(a, b), 'none', { s: col, w });
  const inclineBench = () => [slab([140, 199], [150, 165], 5, C.iron), slab([190, 199], [186, 168], 5, C.iron), slab([170, 165], [98, 131], 9), slab([168, 166], [204, 166], 9)];
  const box = (x, y, w, h) => P(`M${x} ${y}h${w}v${h}h${-w}Z`, C.pad, { s: C.iron, w: 1.5 });

  // ---------- movements.  k: [{d: seconds, l: phase name, p: pose reached}]
  const stand = { h: [160, 106], t: 0, hd: 0, a1: ['p', 4, 60], f1: [160, 193] };
  const A = {};
  const add_ = (id, o) => A[id] = o;

  add_('lowIncDb', { hl: ['upperchest', 'delt', 'tri'], base: { h: [176, 152], t: -65, hd: 8, f1: [236, 193], a1: [137, 73] },
    k: [{ d: 3, l: 'Lower', p: { a1: [152, 128] } }, { d: 1, l: 'Pause in stretch', p: { a1: [152, 129] } }, { d: 1, l: 'Press', p: { a1: [137, 73] } }, { d: .5, l: 'Top', p: { a1: [137, 73] } }],
    pr: o => ({ bk: [...inclineBench(), ...db(o.w2)], fr: db(o.w1) }) });
  add_('lowIncBar', { hl: ['upperchest', 'delt', 'tri'], base: { h: [176, 152], t: -65, hd: 8, f1: [236, 193], a1: [137, 73], a2: [139, 72] },
    k: [{ d: 3, l: 'Lower', p: { a1: [147, 120], a2: [149, 119] } }, { d: .6, l: 'Touch upper chest', p: { a1: [147, 120], a2: [149, 119] } }, { d: 1, l: 'Press', p: { a1: [137, 73], a2: [139, 72] } }, { d: .5, l: 'Top', p: { a1: [137, 73], a2: [139, 72] } }],
    pr: o => ({ bk: inclineBench(), fr: plate(o.w1) }) });
  add_('pullup', { m: 'front', vb: [30, 8, 260, 222], fl: 224, back: 1, ab: -1, lb: .25, hl: ['lat', 'bi'], air: 1, base: { h: [160, 137], t: 0, hd: 0, a1: [200, 32], f1: [167, 206] },
    k: [{ d: 1, l: 'Pull chest to bar', p: { h: [160, 88], f1: [167, 158] } }, { d: .6, l: 'Squeeze', p: { h: [160, 87], f1: [167, 157] } }, { d: 3, l: 'Lower', p: { h: [160, 137], f1: [167, 206] } }, { d: 1, l: 'Dead hang', p: { h: [160, 138], f1: [167, 207] } }],
    pr: o => ({ bk: [slab([70, 32], [250, 32], 5, C.ironLt), slab([70, 30], [70, 224], 5), slab([250, 30], [250, 224], 5)], fr: [P(line(add(o.H, [-9, -2]), add(o.H, [0, 24]), add(o.H, [9, -2])), 'none', { s: C.ironLt, w: 1.6 }), ...kb(add(o.H, [0, 26]), 0, 11)] }) });
  add_('chinup', { vb: [30, 8, 260, 222], fl: 224, hl: ['lat', 'bi'], air: 1, base: { h: [158, 138], t: 4, hd: 0, a1: [166, 32], f1: ['p', -14, 80] },
    k: [{ d: .6, l: 'Explode up', p: { h: [163, 90], t: -14, hd: 6, a1: [166, 32], f1: ['p', -6, 78] }, e: 'out' }, { d: .5, l: 'Chest to bar', p: { h: [163, 89], t: -14 } }, { d: 3, l: 'Lower', p: { h: [158, 138], t: 4, f1: ['p', -14, 80] } }, { d: .7, l: 'Dead hang', p: { h: [158, 139], t: 4 } }],
    pr: () => ({ bk: bar([166, 32]) }) });
  const dip = bw => ({ vb: [30, 14, 260, 222], fl: 230, hl: ['chest', 'tri', 'delt'], air: 1, base: { h: [156, 114], t: 14, hd: 6, a1: [166, 130], f1: ['p', -24, 72] },
    k: [{ d: bw ? 1 : 3, l: 'Lower', p: { h: [160, 146], t: 27 } }, { d: bw ? .3 : 1, l: 'Deep stretch', p: { h: [160, 147], t: 27 } }, { d: 1, l: 'Drive up', p: { h: [156, 114], t: 14 } }, { d: .4, l: 'Top', p: { h: [156, 114], t: 14 } }],
    pr: o => ({ bk: [slab([98, 134], [98, 230], 5), slab([228, 134], [228, 230], 5)], md: [slab([86, 133], [240, 133], 5, C.ironLt)], fr: bw ? [] : [P(line(add(o.H, [6, 2]), add(o.H, [14, 30])), 'none', { s: C.ironLt, w: 1.6 }), ...kb(add(o.H, [14, 30]), 0, 11)] }) });
  add_('dips', dip(0)); add_('dipsBw', dip(1));
  add_('gorilla', { hl: ['lat', 'upperback', 'bi'], base: { h: [122, 122], t: 74, hd: -18, a1: [170, 168], a2: [188, 166], f1: [126, 193], f2: [140, 191] },
    k: [{ d: 1, l: 'Drive elbow to hip', p: { a1: [144, 122], t: 71 } }, { d: .7, l: 'Squeeze', p: { a1: [143, 121], t: 71 } }, { d: 2, l: 'Lower', p: { a1: [170, 168], t: 74 } }, { d: .3, l: 'Reset', p: { a1: [170, 168], t: 74 } }],
    pr: o => ({ bk: kb(o.w2, 0, 11), fr: kb(o.w1, 0, 11) }) });
  add_('legRaise', { vb: [30, 8, 260, 222], fl: 224, hl: ['abs', 'hipflex'], air: 1, base: { h: [152, 138], t: 2, hd: 0, a1: [160, 32], f1: ['p', 2, 87] },
    k: [{ d: 1.5, l: 'Curl pelvis up', p: { h: [164, 133], t: -13, f1: ['p', 98, 85] } }, { d: .6, l: 'Hold', p: { h: [164, 133], t: -13, f1: ['p', 99, 85] } }, { d: 2.5, l: 'Lower, no swing', p: { h: [152, 138], t: 2, f1: ['p', 2, 87] } }, { d: .4, l: 'Still', p: { f1: ['p', 2, 87] } }],
    pr: () => ({ bk: bar([160, 32]) }) });
  add_('suitcase', { m: 'front', hl: ['oblique', 'forearm', 'trap'], lb: .2, base: { h: [160, 106], t: 0, a1: ['p', 12, 60], a2: ['p', -10, 58], f1: [168, 193], f2: [152, 193] },
    k: [{ d: .7, l: 'Walk tall', p: { h: [161, 104], f1: [168, 178], f2: [152, 193] } }, { d: .3, l: 'Brace', p: { h: [160, 106], f1: [168, 193] } }, { d: .7, l: 'Walk tall', p: { h: [159, 104], f2: [152, 178], f1: [168, 193] } }, { d: .3, l: 'Brace', p: { h: [160, 106], f2: [152, 193] } }],
    pr: o => ({ fr: [...kb(o.w1, 0, 12), P(line([160, 20], [160, 12]), 'none', { s: C.hit, w: 2, o: .6 })] }) });
  add_('splitSquat', { hl: ['quad', 'glute'], base: { h: [146, 114], t: 6, hd: 0, a1: ['r', 17, 14], f1: [178, 193], f2: [92, 148], ft2: 125 },
    k: [{ d: 3, l: 'Lower', p: { h: [140, 151], t: 13 } }, { d: 1, l: 'Pause low', p: { h: [140, 152], t: 13 } }, { d: 1, l: 'Drive front heel', p: { h: [146, 114], t: 6 } }, { d: .4, l: 'Top', p: { h: [146, 114], t: 6 } }],
    pr: o => ({ bk: [slab([48, 163], [106, 163], 10), slab([56, 168], [56, 199], 4, C.iron), slab([98, 168], [98, 199], 4, C.iron)], md: kb(add(o.w1, [2, -3]), 0, 10) }) });
  add_('deficitPush', { hl: ['chest', 'delt', 'tri'], ft: 100, base: { h: [158, 126], t: 81, hd: -8, a1: [194, 178], a2: [197, 178], f1: [72, 138], ft1: 80, ft2: 80 },
    k: [{ d: 3, l: 'Sink below hands', p: { h: [157, 156], t: 101, hd: -20 } }, { d: 1, l: 'Pause in stretch', p: { h: [157, 157], t: 102, hd: -20 } }, { d: 1, l: 'Press', p: { h: [158, 126], t: 81, hd: -8 } }, { d: .4, l: 'Top', p: { h: [158, 126], t: 81 } }],
    pr: () => ({ bk: [slab([44, 161], [92, 161], 10), slab([52, 166], [52, 199], 4, C.iron), slab([84, 166], [84, 199], 4, C.iron), box(182, 182, 26, 18)] }) });
  add_('slRdl', { hl: ['ham', 'glute', 'lowerback'], base: { h: [150, 107], t: 2, hd: 0, a1: ['p', 4, 59], a2: ['p', 0, 58], f1: [152, 193], f2: ['p', -5, 84], air2: 1 },
    k: [{ d: 3, l: 'Hinge, flat back', p: { h: [139, 113], t: 80, hd: -14, a1: ['p', 0, 59], a2: ['p', 6, 55], f2: ['p', -84, 86] } }, { d: .8, l: 'Hamstring stretch', p: { h: [139, 113], t: 81 } }, { d: 1.2, l: 'Drive hips through', p: { h: [150, 107], t: 2, hd: 0, a1: ['p', 4, 59], a2: ['p', 0, 58], f2: ['p', -5, 84] } }, { d: .4, l: 'Tall', p: { h: [150, 107], t: 2 } }],
    pr: o => ({ fr: kb(o.w1, 0, 11) }) });
  add_('swing', { hl: ['glute', 'ham', 'abs'], base: { h: [122, 121], t: 62, hd: -20, a1: ['p', -42, 58], f1: [146, 193] },
    k: [{ d: .55, l: 'Snap hips', p: { h: [150, 106], t: -3, hd: 0, a1: ['p', 88, 60] }, e: 'out' }, { d: .3, l: 'Float', p: { h: [150, 106], t: -3, a1: ['p', 91, 60] } }, { d: .65, l: 'Hike back', p: { h: [122, 121], t: 62, hd: -20, a1: ['p', -42, 58] }, e: 'in' }, { d: .15, l: 'Load', p: { h: [121, 122], t: 63 } }],
    pr: o => ({ fr: kb(o.w1, Math.atan2(o.w1[0] - o.S[0], o.w1[1] - o.S[1]) / D, 11) }) });

  // warm-up
  add_('halo', { m: 'front', ab: 1, vb: [30, -14, 260, 222], hl: ['delt', 'upperback', 'trap'], base: { h: [160, 106], a1: [166, 78], a2: [154, 78], f1: [174, 193], x: 0 },
    k: [{ d: .8, l: 'Chest to left ear', p: { a1: [138, 36], a2: [128, 38], x: .3 } }, { d: .7, l: 'Behind the head', p: { a1: [166, 20], a2: [154, 20], x: 1 } }, { d: .7, l: 'To right ear', p: { a1: [192, 38], a2: [182, 36], x: .3 } }, { d: .8, l: 'Back to chest', p: { a1: [166, 78], a2: [154, 78], x: 0 } }],
    pr: o => { const k = kb(add(mix(o.w1, o.w2, .5), [0, 4]), 180 + 180 * o.x, 11); return o.x > .55 ? { bk: k } : { fr: k }; } });
  add_('wallSlide', { m: 'front', ab: -1, vb: [30, -26, 260, 222], back: 1, hl: ['upperback', 'delt'], base: { h: [160, 106], a1: [203, 34], f1: [171, 193] },
    k: [{ d: 2, l: 'Slide up', p: { a1: [194, 2] } }, { d: .7, l: 'Reach, ribs down', p: { a1: [194, 1] } }, { d: 2, l: 'Pull elbows down', p: { a1: [203, 34] } }, { d: .6, l: 'Squeeze blades', p: { a1: [204, 36] } }],
    pr: () => ({ bk: [P('M72 -20H248V200H72Z', '#0F1829'), slab([116, 0], [116, 90], 1.2, C.iron), slab([204, 0], [204, 90], 1.2, C.iron)] }) });
  add_('pryOut', { hl: ['adductor', 'glute', 'quad'], base: { h: [156, 108], t: 4, hd: 0, a1: ['r', 20, 26], f1: [160, 193] },
    k: [{ d: 1.6, l: 'Sink deep', p: { h: [130, 170], t: 26, a1: ['r', 27, 24] } }, { d: .7, l: 'Pry left', p: { h: [127, 171], t: 19, a1: ['r', 27, 24] } }, { d: .6, l: 'Pry right', p: { h: [133, 171], t: 30, a1: ['r', 27, 24] } }, { d: .7, l: 'Hold open', p: { h: [130, 171], t: 22, a1: ['r', 27, 24] } }, { d: 1.2, l: 'Stand', p: { h: [156, 108], t: 4, a1: ['r', 20, 26] } }],
    pr: o => ({ md: kb(add(o.w1, [1, -3]), 0, 9) }) });
  add_('greatest', { hl: ['hipflex', 'upperback', 'ham'], base: { h: [142, 158], t: 60, hd: -14, a1: ['p', -4, 58], a2: [198, 192], f1: [196, 193], f2: [60, 184], ft2: 70 },
    k: [{ d: 1, l: 'Lunge long', p: { h: [142, 160], t: 60 } }, { d: 1.2, l: 'Elbow to instep', p: { h: [142, 166], t: 70, a1: ['p', 14, 40] } }, { d: 1.6, l: 'Rotate and reach', p: { h: [142, 160], t: 56, hd: -40, a1: ['p', 178, 61] } }, { d: 1, l: 'Hold open', p: { h: [142, 160], t: 56, a1: ['p', 180, 61] } }, { d: 1.2, l: 'Return', p: { t: 60, hd: -14, a1: ['p', -4, 58] } }] });
  add_('rope', { m: 'front', ab: 1, lb: .2, vb: [30, -4, 260, 212], hl: ['calf', 'delt'], base: { h: [160, 107], a1: [198, 104], f1: [167, 192], x: 0 },
    k: [{ d: .22, l: 'Light bounce', p: { h: [160, 98], f1: [167, 183], x: 1 }, e: 'out' }, { d: .22, l: 'Light bounce', p: { h: [160, 107], f1: [167, 192], x: 2 }, e: 'in' }],
    pr: o => { const y = 104 - Math.cos(o.x * Math.PI) * 118, r = P(`M${pt(o.w1)}C${o.w1[0] + 40} ${n1(y)} ${o.w2[0] - 40} ${n1(y)} ${pt(o.w2)}`, 'none', { s: C.hit, w: 2 }); return y < 104 ? { bk: [r] } : { fr: [r] }; } });

  // cool-down and core
  add_('pecStretch', { m: 'front', ab: -1, hl: ['chest', 'delt'], base: { h: [156, 106], t: 0, a1: [207, 38], a2: ['p', -10, 58], f1: [165, 193], f2: [147, 193] },
    k: [{ d: 3, l: 'Forearm on frame, turn away', p: { h: [151, 107], t: -4, hd: -12 } }, { d: 3, l: 'Breathe into it', p: { h: [148, 108], t: -5, hd: -14 } }, { d: 2, l: 'Ease off', p: { h: [156, 106], t: 0, hd: 0 } }],
    pr: () => ({ bk: [P('M211 6h16v194h-16Z', C.pad, { s: C.iron, w: 1.5 })] }) });
  add_('latHang', { m: 'front', back: 1, vb: [30, 8, 260, 222], fl: 224, ab: -1, lb: .15, air: 1, hl: ['lat', 'forearm'], base: { h: [160, 139], a1: [182, 32], f1: [166, 212] },
    k: [{ d: 3, l: 'Exhale, sink into lats', p: { h: [160, 141], f1: [166, 215] } }, { d: 2.5, l: 'Shift to left lat', p: { h: [153, 140], t: 3, f1: [156, 213], f2: [144, 213] } }, { d: 2.5, l: 'Shift to right lat', p: { h: [167, 140], t: -3, f1: [176, 213], f2: [164, 213] } }, { d: 1.5, l: 'Center', p: { h: [160, 139], t: 0, f1: [166, 212], f2: [154, 212] } }],
    pr: () => ({ bk: [slab([70, 32], [250, 32], 5, C.ironLt), slab([70, 30], [70, 224], 5), slab([250, 30], [250, 224], 5)] }) });
  add_('couch', { hl: ['hipflex', 'quad'], base: { h: [146, 152], t: 14, hd: 0, a1: ['r', 22, 42], a2: ['r', 26, 40], f1: [112, 142], ft1: -80, f2: [204, 193] },
    k: [{ d: 3, l: 'Squeeze glute, tuck pelvis', p: { h: [152, 153], t: 0 } }, { d: 3.5, l: 'Hold tall', p: { h: [153, 153], t: -3 } }, { d: 2, l: 'Ease off', p: { h: [146, 152], t: 14 } }],
    pr: () => ({ bk: [P('M84 60h14v140h-14Z', C.pad, { s: C.iron, w: 1.5 }), slab([104, 197], [152, 197], 6, C.iron)] }) });
  add_('figure4', { hl: ['glute'], lb: 1, base: { h: [124, 146], t: 2, hd: 0, a1: [172, 138], a2: [160, 134], f1: [172, 137], ft1: 20, f2: [170, 193] , lb1: -.45 },
    k: [{ d: 3, l: 'Hinge with a long spine', p: { h: [124, 146], t: 32, hd: -6 } }, { d: 3.5, l: 'Hold and breathe', p: { t: 35 } }, { d: 2, l: 'Sit tall', p: { t: 2, hd: 0 } }],
    pr: () => ({ bk: [slab([84, 163], [150, 163], 12), slab([94, 168], [94, 199], 5, C.iron), slab([140, 168], [140, 199], 5, C.iron)] }) });
  add_('vacuum', { hl: ['tva'], vb: [70, 4, 180, 154], base: { h: [156, 106], t: 0, a1: ['p', -22, 52], f1: [156, 193], b: 3 },
    k: [{ d: 3, l: 'Exhale all air', p: { b: 0, t: 4 } }, { d: 1.5, l: 'Pull navel to spine', p: { b: -13, t: 5 } }, { d: 3.5, l: 'Hold the vacuum', p: { b: -14, t: 5 } }, { d: 2, l: 'Release, breathe', p: { b: 4, t: 0 } }],
    pr: o => ({ fr: [P(`M${206 + o.b * .6} 88H${184 + o.b * .8}m7 -6l-7 6l7 6`, 'none', { s: C.hit, w: 3, o: o.b < 2 ? .95 : .15 })] }) });

  add_('erg', { hl: ['upperback', 'quad', 'ham'], base: { h: [174, 158], t: 26, hd: -8, a1: [226, 140], f1: [214, 174], ft1: -40, ft2: -40 },
    k: [{ d: .8, l: 'Drive with the legs', p: { h: [130, 158], t: -16, hd: 6, a1: [138, 136] } }, { d: .2, l: 'Finish tall', p: {} }, { d: 1.3, l: 'Slide back slowly', p: { h: [174, 158], t: 26, hd: -8, a1: [226, 140] } }],
    pr: o => ({ bk: [slab([90, 178], [262, 178], 6, C.iron), slab([100, 180], [100, 199], 5), slab([256, 176], [256, 199], 5), P(circ([256, 152], 22), C.pad, { s: C.iron, w: 2 }), P(circ([256, 152], 8), 'none', { s: C.ironLt, w: 1.5 }), P(line(o.w1, [250, 144]), 'none', { s: C.ironLt, w: 1.4 }), slab([o.H[0] - 12, 171], [o.H[0] + 12, 171], 6, C.ironLt)], fr: [P(circ(o.w1, 3.4), C.shoe)] }) });
  // boxing
  add_('shadow', { hl: ['delt', 'abs', 'calf'], gl: 1, ab: -.8, base: { h: [152, 112], t: 6, hd: 4, a1: ['r', 22, -10], a2: ['r', 27, -14], f1: [132, 193], f2: [184, 193] },
    k: [{ d: .4, l: 'Guard up', p: { h: [150, 113] } }, { d: .2, l: 'Jab', p: { h: [156, 112], t: 10, a2: ['r', 61, -6] }, e: 'out' }, { d: .25, l: 'Snap back', p: { h: [152, 112], t: 6, a2: ['r', 27, -14] } }, { d: .25, l: 'Cross', p: { h: [162, 113], t: 14, a1: ['r', 61, -4] }, e: 'out' }, { d: .35, l: 'Snap back', p: { h: [152, 112], t: 6, a1: ['r', 22, -10] } }, { d: .45, l: 'Slip', p: { h: [148, 120], t: 20 } }] });
  add_('twist', { m: 'front', ab: 1, lb: 1, hl: ['oblique', 'abs'], vb: [40, 30, 240, 180], base: { h: [160, 168], t: 0, a1: [166, 138], a2: [154, 138], f1: [180, 190], f2: [140, 190] },
    k: [{ d: .7, l: 'Rotate left', p: { t: -7, a1: [122, 150], a2: [112, 146] } }, { d: .15, l: 'Tap', p: {} }, { d: .7, l: 'Rotate right', p: { t: 7, a1: [208, 146], a2: [198, 150] } }, { d: .15, l: 'Tap', p: {} }],
    pr: o => ({ fr: [P(circ(mix(o.w1, o.w2, .5), 11), C.iron, { s: C.ironLt, w: 1.6 }), P(circ(mix(o.w1, o.w2, .5), 4), C.hit)] }) });
  add_('ropes', { hl: ['delt', 'forearm', 'abs'], base: { h: [92, 128], t: 26, hd: -8, a1: ['r', 40, 6], a2: ['r', 40, 34], f1: [104, 193], x: 0 },
    k: [{ d: .25, l: 'Slam left', p: { a1: ['r', 40, 36], a2: ['r', 42, 2], x: 1 } }, { d: .25, l: 'Slam right', p: { a1: ['r', 40, 2], a2: ['r', 40, 36], x: 2 } }],
    pr: o => { const w = (h, ph) => { let d = 'M' + pt(h); for (let i = 1; i <= 16; i++) { const q = i / 16, x = h[0] + (290 - h[0]) * q, base = h[1] + (192 - h[1]) * Math.min(1, q * 1.5); d += 'L' + n1(x) + ' ' + n1(base - Math.abs(Math.sin(q * 9 - o.x * Math.PI + ph)) * 20 * (1 - q)); } return P(d, 'none', { s: ph ? '#0B79AC' : C.hit, w: 4 }); }; return { bk: [w(o.w2, 1.5)], fr: [w(o.w1, 0)] }; } });
  add_('pushRow', { hl: ['chest', 'lat', 'tri'], base: { h: [146, 150], t: 76, hd: -8, a1: [190, 188], a2: [198, 187], f1: [62, 180], ft1: 80, ft2: 80 },
    k: [{ d: .9, l: 'Lower', p: { h: [146, 166], t: 90 } }, { d: .7, l: 'Push', p: { h: [146, 150], t: 76 } }, { d: .7, l: 'Row to hip', p: { a1: [164, 146] } }, { d: .7, l: 'Lower the bell', p: { a1: [190, 188] } }],
    pr: o => ({ bk: db(o.w2), fr: db(o.w1) }) });
  add_('latJump', { m: 'front', ab: 1, lb: .6, hl: ['calf', 'quad', 'glute'], base: { h: [110, 122], a1: ['p', 30, 40], f1: [118, 193], f2: [102, 193] },
    k: [{ d: .35, l: 'Jump', p: { h: [160, 88], a1: ['p', 50, 48], f1: [170, 158], f2: [152, 158] }, e: 'lin' }, { d: .3, l: 'Land soft', p: { h: [210, 122], a1: ['p', 30, 40], f1: [218, 193], f2: [202, 193] }, e: 'lin' }, { d: .2, l: 'Load', p: { h: [210, 126] } }, { d: .35, l: 'Jump', p: { h: [160, 88], a1: ['p', 50, 48], f1: [170, 158], f2: [152, 158] }, e: 'lin' }, { d: .3, l: 'Land soft', p: { h: [110, 122], a1: ['p', 30, 40], f1: [118, 193], f2: [102, 193] }, e: 'lin' }, { d: .2, l: 'Load', p: { h: [110, 126] } }],
    pr: () => ({ bk: [slab([160, 182], [160, 200], 4, C.hit)] }) });
  add_('boxJump', { hl: ['quad', 'glute', 'calf'], vb: [20, -14, 280, 222], base: { h: [84, 134], t: 34, hd: -8, a1: ['p', -50, 56], f1: [100, 193] },
    k: [{ d: .45, l: 'Explode', p: { h: [140, 78], t: 8, a1: ['p', 120, 56], f1: [158, 134] }, e: 'out' }, { d: .3, l: 'Land soft', p: { h: [186, 98], t: 30, a1: ['p', 60, 54], f1: [204, 149] }, e: 'in' }, { d: .5, l: 'Stand tall', p: { h: [202, 63], t: 0, a1: ['p', 4, 58], f1: [204, 149] } }, { d: .9, l: 'Step down', p: { h: [92, 107], t: 4, a1: ['p', 0, 58], f1: [100, 193] } }, { d: .5, l: 'Load', p: { h: [84, 134], t: 34, a1: ['p', -50, 56] } }],
    pr: () => ({ bk: [box(176, 156, 74, 44)] }) });
  add_('barRow', { hl: ['lat', 'upperback', 'bi'], vb: [20, 20, 280, 196], base: { h: [150, 170], t: -76, hd: 6, a1: [112, 100], f1: [236, 188], ft1: -70, ft2: -70 },
    k: [{ d: .7, l: 'Chest to bar', p: { h: [152, 138], t: -62 } }, { d: .4, l: 'Squeeze', p: {} }, { d: 1.3, l: 'Lower', p: { h: [150, 170], t: -76 } }, { d: .2, l: 'Reach', p: {} }],
    pr: () => ({ bk: bar([112, 100]) }) });
  add_('walk', { hl: ['calf', 'glute'], ab: -1, base: { h: [160, 107], t: 3, a1: ['p', -28, 56], a2: ['p', 30, 56], f1: [188, 190], ft1: -18, f2: [130, 188], ft2: 30 },
    k: [{ d: .35, l: 'Easy pace', p: { h: [160, 105], a1: ['p', 0, 58], a2: ['p', 0, 58], f1: [160, 193], ft1: 0, f2: [146, 178], ft2: 35 }, e: 'lin' }, { d: .35, l: 'Easy pace', p: { h: [160, 107], a1: ['p', 30, 56], a2: ['p', -28, 56], f1: [130, 188], ft1: 30, f2: [188, 190], ft2: -18 }, e: 'lin' }, { d: .35, l: 'Easy pace', p: { h: [160, 105], a1: ['p', 0, 58], a2: ['p', 0, 58], f1: [146, 178], ft1: 35, f2: [160, 193], ft2: 0 }, e: 'lin' }, { d: .35, l: 'Easy pace', p: { h: [160, 107], a1: ['p', -28, 56], a2: ['p', 30, 56], f1: [188, 190], ft1: -18, f2: [130, 188], ft2: 30 }, e: 'lin' }] });

  // ---------- pose interpolation
  const ease = { io: x => x * x * (3 - 2 * x), in: x => x * x, out: x => 1 - (1 - x) * (1 - x), lin: x => x };
  for (const id in A) { // resolve every keyframe to a full pose
    const a = A[id]; let p = { hd: 0, b: 2, x: 0, ft1: 0, ft2: 0, t: 0, ...a.base };
    a.poses = [p]; for (const k of a.k) a.poses.push(p = { ...p, ...k.p });
    a.dur = a.k.reduce((s, k) => s + k.d, 0);
  }
  const rootS = (a, q, i) => { const u = [Math.sin(q.t * D), -Math.cos(q.t * D)], s = add(q.h, u, SHO); return a.m === 'front' ? add(s, [-u[1], u[0]], i ? -17 : 17) : s; };
  const rootH = (a, q, i) => a.m === 'front' ? [q.h[0] + (i ? -8 : 8), q.h[1]] : q.h;
  function lerpT(a, p, q, key, t, root, i) {
    const A0 = p[key], B0 = q[key], ty = v => typeof v[0] === 'string' ? v[0] : '';
    if (ty(A0) === ty(B0)) return ty(A0) ? [ty(A0), A0[1] + (B0[1] - A0[1]) * t, A0[2] + (B0[2] - A0[2]) * t] : mix(A0, B0, t);
    return mix(abs(A0, root(a, p, i)), abs(B0, root(a, q, i)), t);
  }
  function poseAt(a, time) {
    let t = ((time % a.dur) + a.dur) % a.dur, i = 0;
    while (i < a.k.length - 1 && t >= a.k[i].d) t -= a.k[i++].d;
    const k = a.k[i], u = Math.min(1, t / k.d), e = ease[k.e || 'io'](u), p = a.poses[i], q = a.poses[i + 1], r = {};
    for (const n of ['t', 'hd', 'b', 'x', 'ft1', 'ft2']) r[n] = p[n] + (q[n] - p[n]) * e;
    r.h = mix(p.h, q.h, e);
    for (const [n, root, j] of [['a1', rootS, 0], ['a2', rootS, 1], ['f1', rootH, 0], ['f2', rootH, 1]])
      r[n] = p[n] && q[n] ? lerpT(a, p, q, n, e, root, j) : (q[n] || p[n]);
    return { r, i, left: k.d - t, u, label: k.l };
  }

  // ---------- draw one frame -> list of shapes
  function shapes(a, r, glow) {
    const front = a.m === 'front', u = [Math.sin(r.t * D), -Math.cos(r.t * D)], f = [-u[1], u[0]], at = (up, fw) => add(add(r.h, u, up), f, fw);
    const S = [rootS(a, r, 0), rootS(a, r, 1)], H = [rootH(a, r, 0), rootH(a, r, 1)];
    const T = (k1, k2, roots, dx) => {
      const t1 = abs(r[k1], roots[0]); let t2;
      if (r[k2]) t2 = abs(r[k2], roots[1]);
      else t2 = front ? (typeof r[k1][0] === 'string' ? abs([r[k1][0], -r[k1][1], r[k1][2]], roots[1]) : [2 * r.h[0] - t1[0], t1[1]]) : add(t1, dx);
      return [t1, t2];
    };
    const hands = T('a1', 'a2', S, [4, -2]), feet = T('f1', 'f2', H, [8, -2]);
    const ab = a.ab == null ? (front ? 1 : -1) : a.ab, lb = a.lb == null ? 1 : a.lb;
    const arm = [ik(S[0], hands[0], UA, FA, ab), ik(S[1], hands[1], UA, FA, front ? -ab : ab)];
    const leg = [ik(H[0], feet[0], TH, SH, a.base.lb1 || lb), ik(H[1], feet[1], TH, SH, front ? -lb : lb)];
    const hl = a.hl, on = m => hl.includes(m), op = m => (hl[0] === m ? .62 + .38 * glow : .3 + .3 * glow);
    const mus = (m, c, rx, ry, rot) => P(ell(c, rx, ry, rot), hl[0] === m ? C.hit : C.hit2, { o: op(m) });
    const angOf = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]) / D;
    // side of the bone: + points to the inside of the bend
    const inner = (p, j, e) => { const l = Math.hypot(j[0] - p[0], j[1] - p[1]) || 1, n = [-(j[1] - p[1]) / l, (j[0] - p[0]) / l]; return (e[0] - j[0]) * n[0] + (e[1] - j[1]) * n[1] >= 0 ? n : [-n[0], -n[1]]; };
    const armS = i => {
      const col = i && !front ? C.far : C.near, s = S[i], j = arm[i].j, e = arm[i].e, o = [P(limb(s, j, 7.6, 7.4, 5), col), P(limb(j, e, 5.2, 5.6, 3.4), col), P(circ(add(e, mix(j, e, 0), 0), 4.6), col)];
      if (i && !front) { if (a.gl) o.push(...glove(e)); return o; }
      const n = inner(s, j, e), g = angOf(s, j);
      if (on('bi')) o.push(mus('bi', add(mix(s, j, .52), n, 2.6), 11, 3.6, g));
      if (on('tri')) o.push(mus('tri', add(mix(s, j, .5), n, -2.8), 12, 3.6, g));
      if (on('forearm')) o.push(mus('forearm', mix(j, e, .36), 11, 4, angOf(j, e)));
      if (on('delt')) o.push(mus('delt', mix(s, j, .08), 7.6, 7, g));
      if (a.gl) o.push(...glove(e));
      return o;
    };
    const legS = i => {
      const far = i && !front, col = far ? C.far : C.near, s = H[i], j = leg[i].j, e = leg[i].e, ft = r[i ? 'ft2' : 'ft1'];
      let td;
      const dl = Math.hypot(e[0] - j[0], e[1] - j[1]) || 1, sd = [(e[0] - j[0]) / dl, (e[1] - j[1]) / dl];
      if (front) td = [i ? -.35 : .35, 1]; else if (a.air || (i && a.base.air2)) td = [sd[1] * .8 + sd[0] * .6, -sd[0] * .8 + sd[1] * .6]; else td = [Math.cos(ft * D), Math.sin(ft * D)];
      const toe = add(e, td, front ? 6 : 14), heel = add(e, td, front ? 0 : -3);
      const o = [P(limb(j, e, 6.6, 7.2, 4), col), P(limb(add(heel, [0, front ? 1 : 2]), add(toe, [0, front ? 0 : 3]), 4.6, 4.6, 3.4), far ? C.shoeFar : C.shoe), P(limb(s, j, 10, 10, 6.6), col), P(limb(s, mix(s, j, .62), 11, 11.4, 9.4), far ? C.shortsFar : C.shorts)];
      if (far) return o;
      const n = front ? [i ? -1 : 1, 0] : inner(s, j, e), g = angOf(s, j), straight = Math.hypot(e[0] - s[0], e[1] - s[1]) > 86.5 && !front;
      const back = straight ? [-(j[1] - s[1]) / TH, (j[0] - s[0]) / TH] : n;
      if (on('quad')) o.push(mus('quad', add(mix(s, j, .56), back, front ? 0 : -3.6), 16, front ? 6 : 4.6, g));
      if (on('ham')) o.push(mus('ham', add(mix(s, j, .56), back, 4), 15, 4.4, g));
      if (on('adductor')) o.push(mus('adductor', add(mix(s, j, .45), back, 1), 14, 5, g));
      if (on('calf')) o.push(mus('calf', add(mix(j, e, .34), front ? [0, 0] : back, 2.6), 11, 4, angOf(j, e)));
      if (on('hipflex')) o.push(mus('hipflex', add(mix(s, j, .16), back, -5), 11, 4.4, g));
      return o;
    };
    const ta = r.t - 90, head = () => {
      const nk = at(NECK, front ? 0 : 1), ha = (r.t + r.hd) * D, hu = [Math.sin(ha), -Math.cos(ha)], hf = [-hu[1], hu[0]], c = add(add(nk, hu, 12), hf, front ? 0 : 2.5);
      const o = [P(limb(at(SHO, 0), add(nk, hu, 5), 6, 5.4, 5), C.torsoFar), P(ell(c, 12, front ? 9.6 : 10.4, (r.t + r.hd) - 90), C.near)];
      const p = (x, y) => pt(add(add(c, hu, y), hf, x));
      if (front && a.back) o.push(P(`M${p(-9.6, -5)}C${p(-10.5, 16)} ${p(10.5, 16)} ${p(9.6, -5)}Q${p(0, -9)} ${p(-9.6, -5)}Z`, C.hair));
      else if (front) o.push(P(`M${p(-9.8, 1)}C${p(-10.5, 16)} ${p(10.5, 16)} ${p(9.8, 1)}Q${p(6, 7)} ${p(0, 6.4)}Q${p(-6, 7)} ${p(-9.8, 1)}Z`, C.hair));
      else o.push(P(`M${p(8, 6.5)}C${p(3, 16)} ${p(-11, 14)} ${p(-10.6, 1)}Q${p(-10, -5)} ${p(-7, -7)}Q${p(-4, 1)} ${p(-1, 4)}Q${p(4, 6)} ${p(8, 6.5)}Z`, C.hair));
      return o;
    };
    const torso = () => {
      const q = (x, y) => pt(at(y, x)), o = [];
      if (front) {
        o.push(P(`M${q(-7, 52)}Q${q(-20, 51)} ${q(-22, 44)}Q${q(-21, 30)} ${q(-13, 16)}Q${q(-12, 8)} ${q(-15, -3)}L${q(15, -3)}Q${q(12, 8)} ${q(13, 16)}Q${q(21, 30)} ${q(22, 44)}Q${q(20, 51)} ${q(7, 52)}Z`, C.torso));
        o.push(P(`M${q(-13, 8)}L${q(13, 8)}L${q(17, -6)}L${q(-17, -6)}Z`, C.shorts));
        for (const s of [-1, 1]) {
          if (on('chest')) o.push(mus('chest', at(38, 9 * s), 9, 6.4, r.t + 12 * s));
          if (on('lat')) o.push(mus('lat', at(29, 12 * s), 14, 6, ta + 14 * s));
          if (on('upperback')) o.push(mus('upperback', at(41, 7.5 * s), 8, 6.5, ta - 24 * s));
          if (on('trap')) o.push(mus('trap', at(49, 8 * s), 7, 3.2, r.t + 18 * s));
          if (on('oblique')) o.push(mus('oblique', at(17, 9.5 * s), 9, 3.8, ta + 8 * s));
        }
        if (on('abs')) o.push(mus('abs', at(20, 0), 13, 5.4, ta));
        if (a.back) o.push(P(`M${q(0, 48)}L${q(0, 10)}`, 'none', { s: C.torsoFar, w: 1.4 }));
      } else {
        const b = r.b;
        o.push(P(`M${q(-5, 54)}Q${q(-13, 48)} ${q(-12, 36)}Q${q(-10, 24)} ${q(-7, 14)}Q${q(-8, 6)} ${q(-11, -3)}L${q(9, -5)}Q${q(8 + b * .5, 6)} ${q(6 + b, 15)}Q${q(8 + b * .4, 25)} ${q(12, 34)}Q${q(14, 44)} ${q(5, 53)}Z`, C.torso));
        o.push(P(`M${q(-8.5, 9)}L${q(8 + b * .4, 7)}L${q(10, -6)}L${q(-12, -6)}Z`, C.shorts));
        if (on('upperchest')) o.push(mus('upperchest', at(42, 7), 8.5, 5, ta + 18));
        if (on('chest')) o.push(mus('chest', at(38, 7), 10, 5, ta + 6));
        if (on('lat')) o.push(mus('lat', at(30, -5.5), 14, 5, ta - 6));
        if (on('upperback')) o.push(mus('upperback', at(44, -7), 9, 4, ta + 8));
        if (on('lowerback')) o.push(mus('lowerback', at(18, -5), 12, 3, ta));
        if (on('abs')) o.push(mus('abs', at(20, 4 + b * .6), 13, 3.4, ta + 4));
        if (on('tva')) o.push(mus('tva', at(16, 2 + b * .72), 12, 4.2, ta + 3));
      }
      return o;
    };
    const glute = () => on('glute') && !front ? [mus('glute', at(-2, -7), 8.5, 6.5, ta + 20)] : on('glute') ? [mus('glute', at(-3, 9), 6, 6, 0), mus('glute', at(-3, -9), 6, 6, 0)] : [];
    const xray = () => { const o = [];
      if (on('upperchest')) o.push(P(ell(at(42, 7), 8.5, 5, ta + 18), C.hit, { o: .3 + .4 * glow }));
      if (on('chest')) o.push(P(ell(at(38, 7), 10, 5, ta + 6), C.hit, { o: .25 + .35 * glow }));
      if (on('lat') && !a.air) o.push(P(ell(at(30, -5), 14, 5, ta - 6), C.hit, { o: .25 + .35 * glow }));
      return o; };
    const X = a.pr ? a.pr({ w1: arm[0].e, w2: arm[1].e, S: S[0], H: r.h, x: r.x, b: r.b }) : {};
    const fl = a.fl || 200;
    const sh = [P(line([0, fl], [340, fl]), 'none', { s: C.floor, w: 2 }), P(ell([r.h[0], fl + 1], 46, 2.6), '#04070D', { o: .7 })];
    return front ? [...sh, ...(X.bk || []), ...(a.k === A.halo.k || a.back || 1 ? head() : []), ...legS(1), ...legS(0), ...torso(), ...glute(), ...(X.md || []), ...armS(1), ...armS(0), ...(X.fr || [])]
      : [...sh, ...(X.bk || []), ...armS(1), ...legS(1), ...head(), ...torso(), ...legS(0), ...glute(), ...(X.md || []), ...armS(0), ...xray(), ...(X.fr || [])];
  }

  // ---------- mounting. One shared rAF loop; only figures on screen are drawn.
  const NS = 'http://www.w3.org/2000/svg', live = new Set();
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = 'IntersectionObserver' in self ? new IntersectionObserver(es => es.forEach(e => { if (e.target._fig) e.target._fig.vis = e.isIntersecting; })) : null;
  let raf = 0, last = 0;
  function draw(m) {
    const p = poseAt(m.a, m.t), glow = .5 + .5 * Math.sin(m.t * 3.2), list = shapes(m.a, p.r, glow), g = m.g;
    while (g.childNodes.length < list.length) { g.appendChild(document.createElementNS(NS, 'path')).setAttribute('stroke-linecap', 'round'); m.c.push({}); }
    for (let i = 0; i < g.childNodes.length; i++) { const el = g.childNodes[i], s = list[i] || { d: '' }, c = m.c[i]; for (const k in s) if (c[k] !== s[k]) el.setAttribute(k, c[k] = s[k]); }
    if (m.onPhase) m.onPhase(p);
  }
  function loop(now) {
    raf = 0; const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    for (const m of live) { if (!m.el.isConnected) { live.delete(m); io && io.unobserve(m.el); continue; } if (m.vis && m.sync) { m.t = m.sync(m.t, dt); draw(m); } else if (m.play && m.vis) { m.t += dt; draw(m); } }
    if (live.size) raf = requestAnimationFrame(loop);
  }
  function mount(el, id, o = {}) {
    const a = A[id]; if (!a) return null;
    const svg = document.createElementNS(NS, 'svg'), g = document.createElementNS(NS, 'g');
    svg.setAttribute('viewBox', (a.vb || [30, 0, 260, 212]).join(' ')); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', o.label || 'Movement demo');
    svg.appendChild(g); el.replaceChildren(svg);
    const m = { el, a, g, c: [], t: o.at || 0, play: !o.still && !still(), vis: true, onPhase: o.onPhase, sync: o.sync }; el._fig = m; draw(m);
    if (!o.still) { live.add(m); io && io.observe(el); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
    return m;
  }
  return { A, mount, draw, poseAt, toggle: m => (m.play = !m.play) };
})();
