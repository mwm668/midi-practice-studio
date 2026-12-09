import { audio } from './audio.js';
import { DRUM_TOKENS } from './schema.js';

const PERFECT_MS = 60;
const GOOD_MS = 135;

/**
 * Lookahead Web Audio scheduler + real-time accuracy scoring engine.
 */
export class PracticeEngine {
  constructor() {
    this.piece = null;
    this.speedPercent = 100;
    this.mode = 'play_along'; // 'play_along' | 'demo'
    this.handFilter = 'both'; // 'both' | 'rh' | 'lh'
    this.metronomeEnabled = true;
    this.loopEnabled = false;
    this.loopStartMeasure = 1;
    this.loopEndMeasure = 1;
    this.latencyOffsetMs = 0;

    this.isPlaying = false;
    this.schedulerTimer = null;
    this.rafId = null;

    this.startAudioTime = 0;
    this.countInBeats = 0;
    this.nextBeatToSchedule = 0;
    this.scheduledEventIds = new Set();
    this.eventStates = new Map(); // id -> { status: 'pending'|'perfect'|'good'|'miss', matchedSet: Set }
    this.expectedTargets = [];    // { event, targetPerfMs, matchedNotes: Set, totalNotes: number }
    this.extraHits = 0;

    this.onProgress = null;       // (currentBeat, isCountIn, countInBeatLeft)
    this.onEventJudged = null;    // (eventId, status)
    this.onScoreUpdate = null;    // (stats)
    this.onComplete = null;       // (stats)
  }

  loadPiece(piece) {
    this.stop();
    this.piece = piece;
    this.loopStartMeasure = 1;
    this.loopEndMeasure = piece.measures.length;
    this.resetStats();
  }

  getActiveTimeline() {
    if (!this.piece) return [];
    const { beatsPerMeasure } = this.piece;
    const minBeat = this.loopEnabled ? (this.loopStartMeasure - 1) * beatsPerMeasure : 0;
    const maxBeat = this.loopEnabled ? this.loopEndMeasure * beatsPerMeasure : this.piece.totalBeats;

    return this.piece.timeline.filter((ev) => {
      if (ev.absBeat < minBeat || ev.absBeat >= maxBeat) return false;
      if (this.piece.instrument === 'keyboard') {
        if (this.handFilter === 'rh' && ev.lane === 'bass') return false;
        if (this.handFilter === 'lh' && ev.lane === 'treble') return false;
      }
      return true;
    });
  }

  getSecPerBeat() {
    const effectiveBpm = this.piece.bpm * (this.speedPercent / 100);
    return 60 / effectiveBpm;
  }

  setSpeedPercent(newPercent) {
    const clamped = Math.max(25, Math.min(150, Number(newPercent) || 100));
    if (this.isPlaying && this.piece) {
      const now = audio.currentTime;
      const oldSecPerBeat = this.getSecPerBeat();
      const pieceStartAudioTime = this.startAudioTime + this.countInBeats * oldSecPerBeat;
      const currentRelBeat = (now - pieceStartAudioTime) / oldSecPerBeat;

      this.speedPercent = clamped;
      const newSecPerBeat = this.getSecPerBeat();
      const newPieceStart = now - currentRelBeat * newSecPerBeat;
      this.startAudioTime = newPieceStart - this.countInBeats * newSecPerBeat;
    } else {
      this.speedPercent = clamped;
    }
  }

  resetStats() {
    this.eventStates.clear();
    this.expectedTargets = [];
    this.scheduledEventIds.clear();
    this.extraHits = 0;
    if (this.onScoreUpdate) this.onScoreUpdate(this.getStats());
  }

  start() {
    if (!this.piece) return;
    this.stop();
    this.resetStats();

    audio.ensureContext();
    const secPerBeat = this.getSecPerBeat();
    const { beatsPerMeasure } = this.piece;
    const startBeatOffset = this.loopEnabled ? (this.loopStartMeasure - 1) * beatsPerMeasure : 0;

    this.countInBeats = this.mode === 'play_along' ? beatsPerMeasure : 0;
    this.startAudioTime = audio.currentTime + 0.08;
    this.nextBeatToSchedule = -this.countInBeats;
    this.startBeatOffset = startBeatOffset;
    this.activeLoopIdx = 0;
    this.isPlaying = true;

    this.prepareLoopTargets(0);

    this.schedulerTimer = setInterval(() => this.scheduleTick(), 25);
    this.rafId = requestAnimationFrame(() => this.animationTick());
  }

  prepareLoopTargets(loopIdx) {
    this.expectedTargets = [];
    this.eventStates.clear();
    const secPerBeat = this.getSecPerBeat();
    const { beatsPerMeasure } = this.piece;
    const endBeat = this.loopEnabled
      ? this.loopEndMeasure * beatsPerMeasure
      : this.piece.totalBeats;
    const totalRelBeats = endBeat - this.startBeatOffset;
    const active = this.getActiveTimeline();
    const nowPerf = performance.now();
    const audioNow = audio.currentTime;
    const pieceStartAudioTime = this.startAudioTime + this.countInBeats * secPerBeat;
    const loopStartAudioTime = pieceStartAudioTime + loopIdx * totalRelBeats * secPerBeat;

    for (const ev of active) {
      const relBeats = ev.absBeat - this.startBeatOffset;
      const evAudioTime = loopStartAudioTime + relBeats * secPerBeat;
      const targetPerfMs = nowPerf + (evAudioTime - audioNow) * 1000 + this.latencyOffsetMs;
      this.expectedTargets.push({
        event: ev,
        targetPerfMs,
        matched: new Set(),
        judged: false,
      });
      this.eventStates.set(ev.id, 'pending');
    }
  }

  stop() {
    this.isPlaying = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  scheduleTick() {
    if (!this.isPlaying || !this.piece) return;
    const ctxTime = audio.currentTime;
    const lookahead = 0.12;
    const secPerBeat = this.getSecPerBeat();
    const { beatsPerMeasure } = this.piece;
    const endBeat = this.loopEnabled
      ? this.loopEndMeasure * beatsPerMeasure
      : this.piece.totalBeats;
    const totalRelBeats = endBeat - this.startBeatOffset;
    const pieceStartAudioTime = this.startAudioTime + this.countInBeats * secPerBeat;

    // Schedule metronome beats (continuously when looping)
    while (
      (this.loopEnabled || this.nextBeatToSchedule < totalRelBeats) &&
      pieceStartAudioTime + this.nextBeatToSchedule * secPerBeat < ctxTime + lookahead
    ) {
      const beatTime = pieceStartAudioTime + this.nextBeatToSchedule * secPerBeat;
      if (this.metronomeEnabled || this.nextBeatToSchedule < 0) {
        const beatInLoop = this.nextBeatToSchedule < 0
          ? this.nextBeatToSchedule
          : (this.nextBeatToSchedule % totalRelBeats);
        const mod = ((beatInLoop % beatsPerMeasure) + beatsPerMeasure) % beatsPerMeasure;
        audio.playMetronome(beatTime, mod === 0);
      }
      this.nextBeatToSchedule += 1;
    }

    // Schedule piece playback audio in demo mode
    if (this.mode === 'demo') {
      const active = this.getActiveTimeline();
      const lookaheadBeat = (ctxTime + lookahead - pieceStartAudioTime) / secPerBeat;
      const maxLoop = this.loopEnabled
        ? Math.max(0, Math.floor(Math.max(0, lookaheadBeat) / totalRelBeats))
        : 0;
      const minLoop = Math.max(0, maxLoop - 1);

      for (let loopIdx = minLoop; loopIdx <= maxLoop; loopIdx++) {
        const loopStartAudioTime = pieceStartAudioTime + loopIdx * totalRelBeats * secPerBeat;
        for (const ev of active) {
          const schedKey = `${loopIdx}:${ev.id}`;
          if (this.scheduledEventIds.has(schedKey)) continue;
          const relBeats = ev.absBeat - this.startBeatOffset;
          const evTime = loopStartAudioTime + relBeats * secPerBeat;
          if (evTime < ctxTime + lookahead) {
            this.scheduledEventIds.add(schedKey);
            if (this.piece.instrument === 'drums') {
              for (const tok of ev.midiNotes) {
                audio.playDrum(tok, evTime);
              }
            } else {
              const durSec = ev.durationBeats * secPerBeat * 0.9;
              for (const n of ev.midiNotes) {
                audio.playPianoNote(n.midi, evTime, durSec, 0.75);
              }
            }
          }
        }
      }
    }
  }

  animationTick() {
    if (!this.isPlaying || !this.piece) return;
    const secPerBeat = this.getSecPerBeat();
    const { beatsPerMeasure } = this.piece;
    const endBeat = this.loopEnabled
      ? this.loopEndMeasure * beatsPerMeasure
      : this.piece.totalBeats;
    const totalRelBeats = endBeat - this.startBeatOffset;
    const pieceStartAudioTime = this.startAudioTime + this.countInBeats * secPerBeat;
    const rawRelBeat = (audio.playbackTime - pieceStartAudioTime) / secPerBeat;

    let relBeat = rawRelBeat;
    if (this.loopEnabled && rawRelBeat >= 0) {
      const loopIdx = Math.floor(rawRelBeat / totalRelBeats);
      relBeat = rawRelBeat - loopIdx * totalRelBeats;
      if (loopIdx > this.activeLoopIdx) {
        this.activeLoopIdx = loopIdx;
        if (this.mode === 'play_along') {
          this.prepareLoopTargets(loopIdx);
          if (this.onScoreUpdate) this.onScoreUpdate(this.getStats());
        }
      }
    }

    // Check missed notes
    if (this.mode === 'play_along') {
      const nowPerf = performance.now();
      let changed = false;
      for (const t of this.expectedTargets) {
        if (!t.judged && nowPerf - t.targetPerfMs > GOOD_MS) {
          t.judged = true;
          this.eventStates.set(t.event.id, 'miss');
          if (this.onEventJudged) this.onEventJudged(t.event.id, 'miss');
          changed = true;
        }
      }
      if (changed && this.onScoreUpdate) {
        this.onScoreUpdate(this.getStats());
      }
    }

    const currentAbsBeat = this.startBeatOffset + relBeat;
    if (this.onProgress) {
      const isCountIn = relBeat < 0;
      const countInLeft = isCountIn ? Math.ceil(-relBeat) : 0;
      this.onProgress(currentAbsBeat, isCountIn, countInLeft);
    }

    if (!this.loopEnabled && currentAbsBeat >= endBeat + 0.15) {
      const finalStats = this.getStats();
      this.stop();
      if (this.onComplete) this.onComplete(finalStats);
      return;
    }

    this.rafId = requestAnimationFrame(() => this.animationTick());
  }

  handleIncomingNote(note) {
    // Always let user hear what they play if using PC sim or silent kit
    if (!this.piece) return;

    if (!this.isPlaying || this.mode !== 'play_along') return;

    const now = note.timestamp;
    const isDrums = this.piece.instrument === 'drums';
    const key = isDrums ? note.drumToken : note.midi;
    if (!key) return;

    // Find closest unjudged (or partially matched) target containing this note
    let bestTarget = null;
    let bestAbsDiff = Infinity;

    for (const t of this.expectedTargets) {
      if (t.judged) continue;
      const diff = Math.abs(now - t.targetPerfMs);
      if (diff > GOOD_MS) continue;

      const hasNote = isDrums
        ? t.event.midiNotes.includes(key)
        : t.event.midiNotes.some((n) => n.midi === key);

      if (hasNote && !t.matched.has(key) && diff < bestAbsDiff) {
        bestAbsDiff = diff;
        bestTarget = t;
      }
    }

    if (!bestTarget) {
      this.extraHits += 1;
      if (this.onScoreUpdate) this.onScoreUpdate(this.getStats());
      return;
    }

    bestTarget.matched.add(key);
    const totalNeeded = isDrums
      ? bestTarget.event.midiNotes.length
      : bestTarget.event.midiNotes.length;

    if (bestTarget.matched.size >= totalNeeded) {
      bestTarget.judged = true;
      const status = bestAbsDiff <= PERFECT_MS ? 'perfect' : 'good';
      this.eventStates.set(bestTarget.event.id, status);
      if (this.onEventJudged) this.onEventJudged(bestTarget.event.id, status);
      if (this.onScoreUpdate) this.onScoreUpdate(this.getStats());
    }
  }

  getStats() {
    let perfect = 0;
    let good = 0;
    let miss = 0;
    for (const status of this.eventStates.values()) {
      if (status === 'perfect') perfect++;
      else if (status === 'good') good++;
      else if (status === 'miss') miss++;
    }
    const judgedTotal = perfect + good + miss;
    const weighted = perfect * 1.0 + good * 0.7;
    const denominator = judgedTotal + this.extraHits * 0.5;
    const accuracy = denominator > 0 ? Math.round((weighted / denominator) * 100) : 100;
    return {
      perfect,
      good,
      miss,
      extraHits: this.extraHits,
      totalEvents: this.eventStates.size,
      accuracy: Math.max(0, Math.min(100, accuracy)),
    };
  }
}

export function previewInputSound(piece, note) {
  const now = audio.currentTime;
  if (piece?.instrument === 'drums') {
    const tok = note.drumToken || Object.keys(DRUM_TOKENS).find((k) => DRUM_TOKENS[k].midi === note.midi);
    if (tok) audio.playDrum(tok, now);
  } else if (note.midi) {
    audio.playPianoNote(note.midi, now, 0.35, note.velocity || 0.8);
  }
}
