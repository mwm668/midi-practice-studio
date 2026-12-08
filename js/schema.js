// Schema validation, normalization, and MIDI/pitch utilities.

export const DRUM_TOKENS = {
  kick: { label: 'Kick', short: 'BD', midi: 36, vexKey: 'f/4', notehead: 'n' },
  snare: { label: 'Snare', short: 'SD', midi: 38, vexKey: 'c/5', notehead: 'n' },
  snare_rim: { label: 'Snare Rim', short: 'RS', midi: 40, vexKey: 'c/5', notehead: 'x' },
  hihat_closed: { label: 'Closed HH', short: 'HH', midi: 42, vexKey: 'g/5', notehead: 'x' },
  hihat_pedal: { label: 'Pedal HH', short: 'PH', midi: 44, vexKey: 'd/4', notehead: 'x' },
  hihat_open: { label: 'Open HH', short: 'OH', midi: 46, vexKey: 'g/5', notehead: 'x' },
  tom_low: { label: 'Low Tom', short: 'FT', midi: 43, vexKey: 'a/4', notehead: 'n' },
  tom_mid: { label: 'Mid Tom', short: 'MT', midi: 45, vexKey: 'd/5', notehead: 'n' },
  tom_high: { label: 'High Tom', short: 'HT', midi: 48, vexKey: 'e/5', notehead: 'n' },
  crash: { label: 'Crash', short: 'CR', midi: 49, vexKey: 'a/5', notehead: 'x' },
  ride: { label: 'Ride', short: 'RD', midi: 51, vexKey: 'f/5', notehead: 'x' },
};

export const DEFAULT_DRUM_MIDI_TO_TOKEN = Object.fromEntries(
  Object.entries(DRUM_TOKENS).map(([token, info]) => [info.midi, token])
);
// Extra common Roland TD-1DMK / GM aliases
DEFAULT_DRUM_MIDI_TO_TOKEN[35] = 'kick';
DEFAULT_DRUM_MIDI_TO_TOKEN[41] = 'tom_low';
DEFAULT_DRUM_MIDI_TO_TOKEN[47] = 'tom_mid';
DEFAULT_DRUM_MIDI_TO_TOKEN[52] = 'crash';
DEFAULT_DRUM_MIDI_TO_TOKEN[53] = 'ride';
DEFAULT_DRUM_MIDI_TO_TOKEN[55] = 'crash';
DEFAULT_DRUM_MIDI_TO_TOKEN[57] = 'crash';
DEFAULT_DRUM_MIDI_TO_TOKEN[59] = 'ride';
DEFAULT_DRUM_MIDI_TO_TOKEN[22] = 'hihat_closed'; // Roland bow/edge variants
DEFAULT_DRUM_MIDI_TO_TOKEN[26] = 'hihat_open';

const NOTE_OFFSETS = {
  C: 0, 'C#': 1, Db: 1,
  D: 2, 'D#': 3, Eb: 3,
  E: 4, Fb: 4, 'E#': 5,
  F: 5, 'F#': 6, Gb: 6,
  G: 7, 'G#': 8, Ab: 8,
  A: 9, 'A#': 10, Bb: 10,
  B: 11, Cb: 11, 'B#': 0,
};

const MIDI_TO_NAME = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function pitchToMidi(pitch) {
  if (typeof pitch === 'number') return pitch;
  const match = String(pitch).trim().match(/^([A-Ga-g][#b]?)(-?\d)$/);
  if (!match) return null;
  const note = match[1].charAt(0).toUpperCase() + match[1].slice(1);
  const octave = parseInt(match[2], 10);
  const offset = NOTE_OFFSETS[note];
  if (offset === undefined) return null;
  return (octave + 1) * 12 + offset;
}

export function midiToPitch(midi) {
  const octave = Math.floor(midi / 12) - 1;
  const name = MIDI_TO_NAME[midi % 12];
  return `${name}${octave}`;
}

export function pitchToVexKey(pitch) {
  const match = String(pitch).trim().match(/^([A-Ga-g][#b]?)(-?\d)$/);
  if (!match) return 'c/4';
  const note = match[1].toLowerCase();
  const octave = match[2];
  return `${note}/${octave}`;
}

export function durationToBeats(dur, beatUnit = 4) {
  const dotted = String(dur).endsWith('.');
  const base = dotted ? String(dur).slice(0, -1) : String(dur);
  const map = { w: 4, h: 2, q: 1, '8': 0.5, '16': 0.25, '32': 0.125 };
  let quarterBeats = map[base] ?? 1;
  if (dotted) quarterBeats *= 1.5;
  return quarterBeats * (beatUnit / 4);
}

export function parseTimeSignature(ts = '4/4') {
  const [numStr, denStr] = String(ts).split('/');
  const beatsPerMeasure = parseInt(numStr, 10) || 4;
  const beatUnit = parseInt(denStr, 10) || 4;
  return { beatsPerMeasure, beatUnit };
}

/**
 * Validates and normalizes a piece JSON into a uniform structure with
 * precomputed beat offsets and unique event IDs.
 */
export function normalizePiece(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Piece must be a JSON object.');
  }
  const instrument = raw.instrument === 'keyboard' ? 'keyboard' : 'drums';
  const bpm = Number(raw.bpm) > 0 ? Number(raw.bpm) : 90;
  const timeSignature = raw.timeSignature || '4/4';
  const { beatsPerMeasure, beatUnit } = parseTimeSignature(timeSignature);
  const staves = instrument === 'keyboard'
    ? (Array.isArray(raw.staves) && raw.staves.length ? raw.staves : ['treble'])
    : ['percussion'];

  if (!Array.isArray(raw.measures) || raw.measures.length === 0) {
    throw new Error('Piece must include a non-empty "measures" array.');
  }

  const timeline = [];
  const normalizedMeasures = raw.measures.map((m, idx) => {
    const number = m.number ?? idx + 1;
    const measureStartBeat = idx * beatsPerMeasure;

    const processLane = (events = [], lane) =>
      events.map((ev, eIdx) => {
        const beatInMeasure = Number(ev.beat) || 1;
        const absBeat = measureStartBeat + (beatInMeasure - 1);
        const duration = String(ev.duration || 'q');
        const durationBeats = durationToBeats(duration, beatUnit);
        const isRest = Boolean(ev.rest) || !Array.isArray(ev.notes) || ev.notes.length === 0;
        const id = `m${number}-${lane}-${eIdx}`;

        let midiNotes = [];
        if (!isRest) {
          if (instrument === 'drums') {
            midiNotes = ev.notes
              .map((tok) => (DRUM_TOKENS[tok] ? tok : null))
              .filter(Boolean);
          } else {
            midiNotes = ev.notes
              .map((p) => ({ pitch: p, midi: pitchToMidi(p) }))
              .filter((x) => x.midi !== null);
          }
        }

        const normalizedEv = {
          id,
          measureNumber: number,
          lane,
          beat: beatInMeasure,
          absBeat,
          duration,
          durationBeats,
          rest: isRest,
          notes: ev.notes || [],
          midiNotes,
        };

        if (!isRest) {
          timeline.push(normalizedEv);
        }
        return normalizedEv;
      });

    if (instrument === 'drums') {
      return {
        number,
        events: processLane(m.events || [], 'drums'),
      };
    } else {
      const treble = staves.includes('treble') ? processLane(m.treble || m.events || [], 'treble') : [];
      const bass = staves.includes('bass') ? processLane(m.bass || [], 'bass') : [];
      return { number, treble, bass };
    }
  });

  timeline.sort((a, b) => a.absBeat - b.absBeat);

  return {
    id: raw.id || `piece-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    version: raw.version || 1,
    title: String(raw.title || 'Untitled Piece'),
    instrument,
    bpm,
    timeSignature,
    beatsPerMeasure,
    beatUnit,
    staves,
    measures: normalizedMeasures,
    timeline,
    totalBeats: normalizedMeasures.length * beatsPerMeasure,
    raw,
  };
}
