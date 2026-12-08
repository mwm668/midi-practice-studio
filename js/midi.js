import { DEFAULT_DRUM_MIDI_TO_TOKEN, midiToPitch } from './schema.js';

// Web MIDI input manager + optional computer keyboard simulator for desktop testing.
export class MidiManager {
  constructor() {
    this.access = null;
    this.inputs = [];
    this.drumMap = { ...DEFAULT_DRUM_MIDI_TO_TOKEN };
    this.onNote = null;        // ({ midi, velocity, channel, drumToken, pitch, timestamp })
    this.onRawPacket = null;   // ({ bytes, hex, status, channel, data1, data2, deviceName })
    this.onStatusChange = null;
    this.learnCallback = null; // One-shot callback for pad remapping
  }

  setDrumMap(customMap) {
    this.drumMap = { ...DEFAULT_DRUM_MIDI_TO_TOKEN, ...(customMap || {}) };
  }

  async init() {
    if (window.AndroidMidi) {
      window.__onNativeMidiPacket = (deviceName, bytes) => {
        this.handleMidiMessage({ data: bytes }, deviceName);
      };
      window.__onNativeMidiStateChange = () => this.bindNativeInputs();
      window.AndroidMidi.rescan();
      this.bindNativeInputs();
      return true;
    }

    if (!navigator.requestMIDIAccess) {
      this.notifyStatus('Web MIDI unavailable (use Chrome / PC Sim)');
      return false;
    }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.bindInputs();
      this.access.onstatechange = () => this.bindInputs();
      return true;
    } catch (err) {
      this.notifyStatus('MIDI permission denied');
      return false;
    }
  }

  bindNativeInputs() {
    if (!window.AndroidMidi) return;
    try {
      const list = JSON.parse(window.AndroidMidi.getDevicesJson() || '[]');
      this.nativeInputs = list;
      if (list.length === 0) {
        this.notifyStatus('No USB MIDI device (Native ready)');
      } else {
        this.notifyStatus(list.map((d) => d.name).join(', '), true);
      }
    } catch {
      this.notifyStatus('Native MIDI error');
    }
  }

  async bindInputs() {
    if (!this.access) return;
    const allInputs = Array.from(this.access.inputs.values());
    this.inputs = allInputs.filter((i) => i.state === 'connected');
    for (const input of this.inputs) {
      if (typeof input.open === 'function' && input.connection !== 'open') {
        try {
          await input.open();
        } catch {
          // Ignore if already opening
        }
      }
      input.onmidimessage = (e) => this.handleMidiMessage(e, input.name);
    }
    if (this.inputs.length === 0) {
      this.notifyStatus('No MIDI device (Sim ready)');
    } else {
      const names = this.inputs.map((i) => i.name).join(', ');
      this.notifyStatus(names);
    }
  }

  getDiagnostics() {
    if (window.AndroidMidi) {
      const list = this.nativeInputs || [];
      return {
        webMidiSupported: true,
        secureContext: Boolean(window.isSecureContext),
        inputs: list.map((d, idx) => ({
          id: `native-${idx}`,
          name: d.name,
          manufacturer: 'Android USB MIDI',
          state: d.state,
          connection: d.connection,
        })),
      };
    }
    return {
      webMidiSupported: Boolean(navigator.requestMIDIAccess),
      secureContext: Boolean(window.isSecureContext),
      inputs: this.access
        ? Array.from(this.access.inputs.values()).map((i) => ({
            id: i.id,
            name: i.name || 'Unnamed MIDI Device',
            manufacturer: i.manufacturer || '',
            state: i.state,
            connection: i.connection,
          }))
        : [],
    };
  }

  notifyStatus(text, forceConnected = null) {
    const isConn = forceConnected !== null ? forceConnected : this.inputs.length > 0;
    if (this.onStatusChange) this.onStatusChange(text, isConn);
  }

  handleMidiMessage(event, deviceName = 'MIDI') {
    const bytes = Array.from(event.data || []);
    const [status = 0, data1 = 0, data2 = 0] = bytes;
    const command = status & 0xf0;
    const channel = (status & 0x0f) + 1;

    if (this.onRawPacket && status !== 0xfe && status !== 0xf8) {
      const hex = bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
      this.onRawPacket({
        bytes,
        hex,
        status,
        command,
        channel,
        data1,
        data2,
        deviceName,
        drumToken: this.drumMap[data1] || null,
        pitch: midiToPitch(data1),
      });
    }

    // Note On with velocity > 0
    if (command === 0x90 && data2 > 0) {
      if (this.learnCallback) {
        const cb = this.learnCallback;
        this.learnCallback = null;
        cb(data1);
        return;
      }
      this.emitNote(data1, data2 / 127, channel);
    }
  }

  emitNote(midi, velocity = 0.85, channel = 1) {
    if (!this.onNote) return;
    this.onNote({
      midi,
      velocity,
      channel,
      drumToken: this.drumMap[midi] || null,
      pitch: midiToPitch(midi),
      timestamp: performance.now(),
    });
  }

  startPadLearn(callback) {
    this.learnCallback = callback;
  }

  cancelPadLearn() {
    this.learnCallback = null;
  }
}

// Desktop keyboard simulator mappings so user can test on PC without instruments plugged in.
export const PC_DRUM_KEYS = {
  ' ': 'kick',
  j: 'snare',
  k: 'hihat_closed',
  l: 'hihat_open',
  u: 'tom_high',
  i: 'tom_mid',
  o: 'tom_low',
  p: 'crash',
};

export const PC_PIANO_KEYS = {
  a: 60, // C4
  w: 61, // C#4
  s: 62, // D4
  e: 63, // D#4
  d: 64, // E4
  f: 65, // F4
  t: 66, // F#4
  g: 67, // G4
  y: 68, // G#4
  h: 69, // A4
  u: 70, // A#4
  j: 71, // B4
  k: 72, // C5
};
