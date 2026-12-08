const IN_BLOOM_INTRO_BAR = (number) => ({
  number,
  events: [
    { beat: 1.0, duration: '8', notes: ['kick', 'crash'] },
    { beat: 1.5, duration: '16', notes: ['hihat_open'] },
    { beat: 1.75, duration: '16', notes: ['kick'] },
    { beat: 2.0, duration: '8', notes: ['snare', 'hihat_open'] },
    { beat: 2.5, duration: '8', notes: ['kick', 'crash'] },
    { beat: 3.0, duration: '16', notes: ['hihat_open'] },
    { beat: 3.25, duration: '16', notes: ['snare'] },
    { beat: 3.5, duration: '16', notes: ['snare'] },
    { beat: 3.75, duration: '16', notes: ['kick'] },
    { beat: 4.0, duration: '16', notes: ['tom_high'] },
    { beat: 4.25, duration: '16', notes: ['kick'] },
    { beat: 4.5, duration: '16', notes: ['tom_low'] },
    { beat: 4.75, duration: '16', notes: ['kick'] },
  ],
});

const IN_BLOOM_LOOSE_HAT_BAR = (number, { crashFirst = false, doubleKickStart = true } = {}) => ({
  number,
  events: [
    { beat: 1.0, duration: '16', notes: crashFirst ? ['kick', 'crash'] : ['kick', 'hihat_open'] },
    { beat: 1.25, duration: '16', notes: doubleKickStart ? ['kick', 'hihat_open'] : ['hihat_open'] },
    { beat: 1.5, duration: '16', notes: ['hihat_open'] },
    { beat: 1.75, duration: '16', notes: ['hihat_open'] },
    { beat: 2.0, duration: '16', notes: ['snare', 'hihat_open'] },
    { beat: 2.25, duration: '16', notes: ['hihat_open'] },
    { beat: 2.5, duration: '16', notes: ['hihat_open'] },
    { beat: 2.75, duration: '16', notes: ['hihat_open'] },
    { beat: 3.0, duration: '16', notes: ['kick', 'hihat_open'] },
    { beat: 3.25, duration: '16', notes: ['kick', 'hihat_open'] },
    { beat: 3.5, duration: '16', notes: ['hihat_open'] },
    { beat: 3.75, duration: '16', notes: ['hihat_open'] },
    { beat: 4.0, duration: '16', notes: ['snare', 'hihat_open'] },
    { beat: 4.25, duration: '16', notes: ['hihat_open'] },
    { beat: 4.5, duration: '16', notes: ['hihat_open'] },
    { beat: 4.75, duration: '16', notes: ['hihat_open'] },
  ],
});

const IN_BLOOM_VERSE_BAR = (number, fillType = 'none') => {
  const events = [
    { beat: 1.0, duration: '16', notes: ['kick', 'hihat_closed'] },
    { beat: 1.25, duration: '16', notes: ['kick', 'hihat_closed'] },
    { beat: 1.5, duration: '16', notes: ['hihat_closed'] },
    { beat: 1.75, duration: '16', notes: ['hihat_closed'] },
    { beat: 2.0, duration: '16', notes: ['snare', 'hihat_closed'] },
    { beat: 2.25, duration: '16', notes: ['hihat_closed'] },
    { beat: 2.5, duration: '16', notes: ['hihat_closed'] },
    { beat: 2.75, duration: '16', notes: ['hihat_closed'] },
    { beat: 3.0, duration: '16', notes: ['kick', 'hihat_closed'] },
    { beat: 3.25, duration: '16', notes: ['kick', 'hihat_closed'] },
    { beat: 3.5, duration: '16', notes: ['hihat_closed'] },
    { beat: 3.75, duration: '16', notes: ['hihat_closed'] },
    { beat: 4.0, duration: '16', notes: ['snare', 'hihat_closed'] },
    { beat: 4.25, duration: '16', notes: ['hihat_closed'] },
  ];
  if (fillType === 'od') {
    events.push(
      { beat: 4.5, duration: '16', notes: ['snare', 'hihat_closed'] },
      { beat: 4.75, duration: '32', notes: ['snare'] },
      { beat: 4.875, duration: '32', notes: ['snare'] }
    );
  } else {
    events.push(
      { beat: 4.5, duration: '16', notes: ['hihat_closed'] },
      { beat: 4.75, duration: '16', notes: ['hihat_closed'] }
    );
  }
  return { number, events };
};

const IN_BLOOM_ROLL_BAR = (number) => ({
  number,
  events: [
    { beat: 1.0, duration: '16', notes: ['kick', 'crash'] },
    { beat: 1.25, duration: '16', notes: ['kick', 'hihat_open'] },
    { beat: 1.5, duration: '16', notes: ['hihat_open'] },
    { beat: 1.75, duration: '16', notes: ['hihat_open'] },
    { beat: 2.0, duration: '16', notes: ['snare', 'hihat_open'] },
    { beat: 2.25, duration: '16', notes: ['hihat_open'] },
    { beat: 2.5, duration: '16', notes: ['hihat_open'] },
    { beat: 2.75, duration: '16', notes: ['hihat_open'] },
    { beat: 3.0, duration: '32', notes: ['kick', 'snare'] },
    ...Array.from({ length: 15 }, (_, i) => ({
      beat: 3.125 + i * 0.125,
      duration: '32',
      notes: ['snare'],
    })),
  ],
});

const IN_BLOOM_CHORUS_BAR = (number) => ({
  number,
  events: [
    { beat: 1.0, duration: '8', notes: ['kick', 'crash'] },
    { beat: 1.5, duration: '16', notes: ['hihat_open'] },
    { beat: 1.75, duration: '16', notes: ['kick'] },
    { beat: 2.0, duration: '16', notes: ['snare', 'hihat_open'] },
    { beat: 2.25, duration: '16', notes: ['kick'] },
    { beat: 2.5, duration: '16', notes: ['hihat_open'] },
    { beat: 2.75, duration: '16', notes: ['kick'] },
    { beat: 3.0, duration: '16', notes: ['kick', 'hihat_open'] },
    { beat: 3.25, duration: '16', notes: ['hihat_open'] },
    { beat: 3.5, duration: '16', notes: ['hihat_open'] },
    { beat: 3.75, duration: '16', notes: ['kick'] },
    { beat: 4.0, duration: '16', notes: ['snare', 'hihat_open'] },
    { beat: 4.25, duration: '16', notes: ['kick'] },
    { beat: 4.5, duration: '16', notes: ['hihat_open'] },
    { beat: 4.75, duration: '16', notes: ['kick'] },
  ],
});

const IN_BLOOM_CHORUS_FILL = (number, secondFill = false) => ({
  number,
  events: [
    { beat: 1.0, duration: '16', notes: ['kick', 'crash'] },
    { beat: 1.25, duration: '16', notes: ['hihat_open'] },
    { beat: 1.5, duration: '16', notes: ['kick', 'hihat_open'] },
    { beat: 1.75, duration: '16', notes: ['kick'] },
    { beat: 2.0, duration: '8', notes: ['snare', 'hihat_open'] },
    { beat: 2.5, duration: '16', notes: ['snare', 'hihat_open'] },
    { beat: 2.75, duration: '16', notes: ['kick', 'crash'] },
    { beat: 3.0, duration: '16', notes: ['hihat_open'] },
    { beat: 3.25, duration: '16', notes: ['kick'] },
    { beat: 3.5, duration: '16', notes: ['snare', 'hihat_open'] },
    { beat: 3.75, duration: '16', notes: ['snare'] },
    ...(secondFill
      ? [
          { beat: 4.0, duration: '16', notes: ['snare'] },
          { beat: 4.25, duration: '16', notes: ['snare'] },
          { beat: 4.5, duration: '16', notes: ['snare'] },
          { beat: 4.75, duration: '16', notes: ['snare'] },
        ]
      : [
          { beat: 4.0, duration: '16', notes: ['tom_high'] },
          { beat: 4.25, duration: '16', notes: ['tom_high'] },
          { beat: 4.5, duration: '16', notes: ['tom_low'] },
          { beat: 4.75, duration: '16', notes: ['tom_low'] },
        ]),
  ],
});

function tabBar(number, tracks) {
  const steps = Array.from({ length: 16 }, (_, i) => {
    const notes = [];
    if (tracks.C1?.[i] === 'x') notes.push('crash');
    if (tracks.C2?.[i] === 'x') notes.push('ride');
    if (tracks.H?.[i] === 'x') notes.push('hihat_closed');
    else if (tracks.H?.[i] === 'o') notes.push('hihat_open');
    if (tracks.t?.[i] === 'o') notes.push('tom_high');
    if ('ofb'.includes(tracks.S?.[i] || '')) notes.push('snare');
    if (tracks.F?.[i] === 'o') notes.push('tom_low');
    if (tracks.B?.[i] === 'o') notes.push('kick');
    return notes;
  });

  const events = [];
  for (let i = 0; i < 16; i++) {
    if (steps[i].length === 0 && i > 0) continue;
    let span = 1;
    while (i + span < 16 && steps[i + span].length === 0 && span < 4) {
      span++;
    }
    const durMap = { 1: '16', 2: '8', 3: '8.', 4: 'q' };
    events.push({
      beat: 1.0 + i * 0.25,
      duration: durMap[span] || '16',
      ...(steps[i].length === 0 ? { rest: true, notes: [] } : { notes: steps[i] }),
    });
  }
  return { number, events };
}

export const STARTER_PIECES = [
  {
    id: 'bobd-verse',
    version: 1,
    title: 'Boulevard of Broken Dreams (Green Day) - 1. Verse',
    instrument: 'drums',
    bpm: 84,
    timeSignature: '4/4',
    measures: [
      tabBar(1, {
        C1: 'x---------------',
        H:  '--x-x-x-x-x-x-x-',
        S:  '----o-------o---',
        B:  'o-------o-o-----',
      }),
      tabBar(2, {
        H:  'x-x-x-x-x-x-x-x-',
        S:  '----o-------o---',
        B:  'o-------o-o-----',
      }),
      tabBar(3, {
        H:  'x-x-x-x-x-x-x-x-',
        S:  '----o-------o---',
        B:  'o-------o-o-----',
      }),
      tabBar(4, {
        C1: '--------x-x-----',
        H:  'x-x-o-----------',
        S:  '----o-------oooo',
        B:  'o-------o-o-----',
      }),
    ],
  },
  {
    id: 'bobd-chorus',
    version: 1,
    title: 'Boulevard of Broken Dreams (Green Day) - 2. Chorus',
    instrument: 'drums',
    bpm: 84,
    timeSignature: '4/4',
    measures: [
      tabBar(1, {
        C1: 'x---------------',
        C2: '--x-x-x-x-x-x-x-',
        S:  '----o-------o---',
        B:  'o-o-----o-o-----',
      }),
      tabBar(2, {
        C1: '--------------x-',
        C2: 'x-x-x-x-x-x-x---',
        S:  '----o-------o---',
        B:  'o-o-----o-o---o-',
      }),
      tabBar(3, {
        C1: 'x---------------',
        C2: '--x-x-x-x-x-x-x-',
        S:  '----o-------o---',
        B:  'o-o-----o-o-----',
      }),
      tabBar(4, {
        C2: 'x-x-x-x-x-x-x-x-',
        S:  '----o--o----o---',
        B:  'o-o-----o-o---o-',
      }),
      tabBar(5, {
        C1: 'x---------------',
        C2: '--x-x-x-x-x-x-x-',
        S:  '----o-------o---',
        B:  'o-o-----o-o---o-',
      }),
      tabBar(6, {
        C1: 'x-x-x-x-x-------',
        t:  '--------------o-',
        S:  '-----------boo--',
        F:  '---------------o',
        B:  'o-o-o-o-o-------',
      }),
    ],
  },
  {
    id: 'bobd-bridge',
    version: 1,
    title: 'Boulevard of Broken Dreams (Green Day) - 3. Bridge',
    instrument: 'drums',
    bpm: 84,
    timeSignature: '4/4',
    measures: [
      tabBar(1, {
        C1: 'x---------------',
        C2: '--x-x-x-x-x-x-x-',
        S:  '----o-------o---',
        B:  'o-o-----o-o-----',
      }),
      tabBar(2, {
        C1: '--------------x-',
        C2: 'x-x-x-x-x-x-x---',
        S:  '----o-------o---',
        B:  'o-o-----o-o---o-',
      }),
      tabBar(3, {
        C1: 'x---------------',
        C2: '--x-x-x-x-x-x-x-',
        S:  '----o-------o--o',
        B:  'o-o-----o-o-----',
      }),
      tabBar(4, {
        C2: 'x-x-x-x-x-x-----',
        S:  '----o-------f---',
        B:  'o-o-----o-o---o-',
      }),
      tabBar(5, {
        F:  'o-o-----o-o-----',
        B:  'o-o-----o-o-----',
      }),
      tabBar(6, {
        C1: 'x---------------',
        C2: '--x-x-x-x-x-----',
        S:  '----o--o----f---',
        B:  'o-o-----o-o---o-',
      }),
    ],
  },
  {
    id: 'bobd-outro',
    version: 1,
    title: 'Boulevard of Broken Dreams (Green Day) - 4. Outro',
    instrument: 'drums',
    bpm: 84,
    timeSignature: '4/4',
    measures: [
      tabBar(1, {
        C1: 'x---------------',
        C2: '--x-x-x-x-x-x-x-',
        S:  '----o-------o---',
        B:  'o-o---o-o-o---o-',
      }),
      tabBar(2, {
        C1: 'x-------x-------',
        C2: '--x-x-x---x-x-x-',
        S:  '----o-------o---',
        B:  'o-o---o-o-o---o-',
      }),
      tabBar(3, {
        C1: 'x-------x-x-----',
        C2: '--x-x-x---x-x-x-',
        S:  '----o-------o---',
        B:  'o-o---o-o-o---o-',
      }),
      tabBar(4, {
        S:  'o-o-o-o---------',
        F:  'o-o-o-o---------',
        B:  'o-o-o-o---------',
      }),
    ],
  },
  {
    id: 'in-bloom-intro',
    version: 2,
    title: 'In Bloom (Nirvana) - 1. Intro',
    instrument: 'drums',
    bpm: 78,
    timeSignature: '4/4',
    measures: [
      IN_BLOOM_INTRO_BAR(1),
      IN_BLOOM_INTRO_BAR(2),
      IN_BLOOM_INTRO_BAR(3),
      IN_BLOOM_INTRO_BAR(4),
      IN_BLOOM_LOOSE_HAT_BAR(5, { crashFirst: true, doubleKickStart: false }),
      IN_BLOOM_LOOSE_HAT_BAR(6, { crashFirst: false, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(7, { crashFirst: false, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(8, { crashFirst: false, doubleKickStart: true }),
    ],
  },
  {
    id: 'in-bloom-verse',
    version: 2,
    title: 'In Bloom (Nirvana) - 2. Verse',
    instrument: 'drums',
    bpm: 78,
    timeSignature: '4/4',
    measures: [
      IN_BLOOM_VERSE_BAR(1, 'none'),
      IN_BLOOM_VERSE_BAR(2, 'none'),
      IN_BLOOM_VERSE_BAR(3, 'none'),
      IN_BLOOM_VERSE_BAR(4, 'od'),
      IN_BLOOM_LOOSE_HAT_BAR(5, { crashFirst: true, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(6, { crashFirst: false, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(7, { crashFirst: true, doubleKickStart: true }),
      IN_BLOOM_ROLL_BAR(8),
    ],
  },
  {
    id: 'in-bloom-chorus',
    version: 2,
    title: 'In Bloom (Nirvana) - 3. Chorus',
    instrument: 'drums',
    bpm: 78,
    timeSignature: '4/4',
    measures: [
      IN_BLOOM_CHORUS_BAR(1),
      IN_BLOOM_CHORUS_BAR(2),
      IN_BLOOM_CHORUS_BAR(3),
      IN_BLOOM_CHORUS_BAR(4),
      IN_BLOOM_CHORUS_FILL(5, false),
      IN_BLOOM_CHORUS_FILL(6, true),
    ],
  },
  {
    id: 'in-bloom-solo',
    version: 2,
    title: 'In Bloom (Nirvana) - 4. Guitar Solo',
    instrument: 'drums',
    bpm: 78,
    timeSignature: '4/4',
    measures: [
      IN_BLOOM_LOOSE_HAT_BAR(1, { crashFirst: true, doubleKickStart: false }),
      IN_BLOOM_LOOSE_HAT_BAR(2, { crashFirst: false, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(3, { crashFirst: false, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(4, { crashFirst: false, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(5, { crashFirst: true, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(6, { crashFirst: false, doubleKickStart: true }),
      IN_BLOOM_LOOSE_HAT_BAR(7, { crashFirst: true, doubleKickStart: true }),
      IN_BLOOM_ROLL_BAR(8),
    ],
  },
  {
    id: 'starter-rock-1',
    version: 1,
    title: 'Basic 8th-Note Rock Groove (TD-1DMK)',
    instrument: 'drums',
    bpm: 90,
    timeSignature: '4/4',
    measures: [1, 2, 3, 4].map((number) => ({
      number,
      events: [
        { beat: 1.0, duration: '8', notes: number === 1 ? ['kick', 'crash'] : ['kick', 'hihat_closed'] },
        { beat: 1.5, duration: '8', notes: ['hihat_closed'] },
        { beat: 2.0, duration: '8', notes: ['snare', 'hihat_closed'] },
        { beat: 2.5, duration: '8', notes: ['hihat_closed'] },
        { beat: 3.0, duration: '8', notes: ['kick', 'hihat_closed'] },
        { beat: 3.5, duration: '8', notes: ['hihat_closed'] },
        { beat: 4.0, duration: '8', notes: ['snare', 'hihat_closed'] },
        { beat: 4.5, duration: '8', notes: number === 4 ? ['hihat_open'] : ['hihat_closed'] },
      ],
    })),
  },
  {
    id: 'starter-drum-fill',
    version: 1,
    title: 'Groove + Tom Fill (TD-1DMK)',
    instrument: 'drums',
    bpm: 85,
    timeSignature: '4/4',
    measures: [
      {
        number: 1,
        events: [
          { beat: 1.0, duration: '8', notes: ['kick', 'hihat_closed'] },
          { beat: 1.5, duration: '8', notes: ['hihat_closed'] },
          { beat: 2.0, duration: '8', notes: ['snare', 'hihat_closed'] },
          { beat: 2.5, duration: '8', notes: ['hihat_closed'] },
          { beat: 3.0, duration: '8', notes: ['kick', 'hihat_closed'] },
          { beat: 3.5, duration: '8', notes: ['kick', 'hihat_closed'] },
          { beat: 4.0, duration: '8', notes: ['snare', 'hihat_closed'] },
          { beat: 4.5, duration: '8', notes: ['hihat_closed'] },
        ],
      },
      {
        number: 2,
        events: [
          { beat: 1.0, duration: '8', notes: ['kick', 'hihat_closed'] },
          { beat: 1.5, duration: '8', notes: ['hihat_closed'] },
          { beat: 2.0, duration: '8', notes: ['snare', 'hihat_closed'] },
          { beat: 2.5, duration: '8', notes: ['hihat_closed'] },
          { beat: 3.0, duration: '16', notes: ['snare'] },
          { beat: 3.25, duration: '16', notes: ['snare'] },
          { beat: 3.5, duration: '16', notes: ['tom_high'] },
          { beat: 3.75, duration: '16', notes: ['tom_high'] },
          { beat: 4.0, duration: '16', notes: ['tom_mid'] },
          { beat: 4.25, duration: '16', notes: ['tom_mid'] },
          { beat: 4.5, duration: '8', notes: ['tom_low'] },
        ],
      },
    ],
  },
  {
    id: 'starter-c-major',
    version: 1,
    title: 'C Major Scale & Chords (CT-S300)',
    instrument: 'keyboard',
    bpm: 80,
    timeSignature: '4/4',
    staves: ['treble', 'bass'],
    measures: [
      {
        number: 1,
        treble: [
          { beat: 1.0, duration: 'q', notes: ['C4'] },
          { beat: 2.0, duration: 'q', notes: ['D4'] },
          { beat: 3.0, duration: 'q', notes: ['E4'] },
          { beat: 4.0, duration: 'q', notes: ['F4'] },
        ],
        bass: [
          { beat: 1.0, duration: 'w', notes: ['C3'] },
        ],
      },
      {
        number: 2,
        treble: [
          { beat: 1.0, duration: 'q', notes: ['G4'] },
          { beat: 2.0, duration: 'q', notes: ['A4'] },
          { beat: 3.0, duration: 'q', notes: ['B4'] },
          { beat: 4.0, duration: 'q', notes: ['C5'] },
        ],
        bass: [
          { beat: 1.0, duration: 'h', notes: ['G3'] },
          { beat: 3.0, duration: 'h', notes: ['C3'] },
        ],
      },
      {
        number: 3,
        treble: [
          { beat: 1.0, duration: 'h', notes: ['C4', 'E4', 'G4'] },
          { beat: 3.0, duration: 'h', notes: ['F4', 'A4', 'C5'] },
        ],
        bass: [
          { beat: 1.0, duration: 'h', notes: ['C3'] },
          { beat: 3.0, duration: 'h', notes: ['F3'] },
        ],
      },
      {
        number: 4,
        treble: [
          { beat: 1.0, duration: 'h', notes: ['G4', 'B4', 'D5'] },
          { beat: 3.0, duration: 'h', notes: ['C4', 'E4', 'G4'] },
        ],
        bass: [
          { beat: 1.0, duration: 'h', notes: ['G3'] },
          { beat: 3.0, duration: 'h', notes: ['C3'] },
        ],
      },
    ],
  },
  {
    id: 'starter-ode-to-joy',
    version: 1,
    title: 'Ode to Joy - Simple (CT-S300)',
    instrument: 'keyboard',
    bpm: 96,
    timeSignature: '4/4',
    staves: ['treble', 'bass'],
    measures: [
      {
        number: 1,
        treble: [
          { beat: 1.0, duration: 'q', notes: ['E4'] },
          { beat: 2.0, duration: 'q', notes: ['E4'] },
          { beat: 3.0, duration: 'q', notes: ['F4'] },
          { beat: 4.0, duration: 'q', notes: ['G4'] },
        ],
        bass: [{ beat: 1.0, duration: 'w', notes: ['C3', 'G3'] }],
      },
      {
        number: 2,
        treble: [
          { beat: 1.0, duration: 'q', notes: ['G4'] },
          { beat: 2.0, duration: 'q', notes: ['F4'] },
          { beat: 3.0, duration: 'q', notes: ['E4'] },
          { beat: 4.0, duration: 'q', notes: ['D4'] },
        ],
        bass: [{ beat: 1.0, duration: 'w', notes: ['G3'] }],
      },
      {
        number: 3,
        treble: [
          { beat: 1.0, duration: 'q', notes: ['C4'] },
          { beat: 2.0, duration: 'q', notes: ['C4'] },
          { beat: 3.0, duration: 'q', notes: ['D4'] },
          { beat: 4.0, duration: 'q', notes: ['E4'] },
        ],
        bass: [{ beat: 1.0, duration: 'w', notes: ['C3', 'E3'] }],
      },
      {
        number: 4,
        treble: [
          { beat: 1.0, duration: 'q.', notes: ['E4'] },
          { beat: 2.5, duration: '8', notes: ['D4'] },
          { beat: 3.0, duration: 'h', notes: ['D4'] },
        ],
        bass: [{ beat: 1.0, duration: 'w', notes: ['G2', 'D3'] }],
      },
    ],
  },
];
