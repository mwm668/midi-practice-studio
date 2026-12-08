import { DRUM_TOKENS, pitchToVexKey } from './schema.js';

/**
 * Renders a normalized piece as a horizontally scrolling VexFlow SVG staff.
 * Tracks x-positions for every beat/event so the playhead and live hit coloring stay exact.
 */
export class NotationRenderer {
  constructor(containerEl) {
    this.containerEl = containerEl;
    this.eventElements = new Map(); // eventId -> SVGElement
    this.measureBounds = [];        // [{ number, x, width, noteStartX, noteEndX, startBeat, beats, anchors }]
    this.totalWidth = 800;
    this.height = 240;
  }

  render(piece, handFilter = 'both', showDrumLabels = true) {
    this.containerEl.innerHTML = '';
    this.eventElements.clear();
    this.measureBounds = [];
    this.showDrumLabels = showDrumLabels;

    if (!window.Vex || !window.Vex.Flow) {
      this.containerEl.innerHTML =
        '<div class="vex-error">VexFlow library failed to load. Connect to internet once to cache it offline.</div>';
      return;
    }

    const VF = window.Vex.Flow;
    const isDrums = piece.instrument === 'drums';
    const showTreble = !isDrums && piece.staves.includes('treble') && handFilter !== 'lh';
    const showBass = !isDrums && piece.staves.includes('bass') && handFilter !== 'rh';
    const isGrand = showTreble && showBass;

    const firstExtra = 60;
    const leftPad = 16;
    const rightPad = 24;

    // Compute per-measure widths dynamically so dense 16th-note bars never overflow
    const measureWidths = piece.measures.map((m, idx) => {
      const count = isDrums
        ? (m.events?.length || 4)
        : Math.max(m.treble?.length || 0, m.bass?.length || 0, 4);
      const baseW = isDrums
        ? Math.max(280, count * 28 + 44)
        : Math.max(250, count * 30 + 36);
      return baseW + (idx === 0 ? firstExtra : 0);
    });

    this.totalWidth = leftPad + measureWidths.reduce((a, b) => a + b, 0) + rightPad;
    this.height = isGrand ? 250 : isDrums ? 235 : 165;

    const renderer = new VF.Renderer(this.containerEl, VF.Renderer.Backends.SVG);
    renderer.resize(this.totalWidth, this.height);
    const context = renderer.getContext();
    context.setFont('Arial', 10);

    let x = leftPad;
    const trebleY = isGrand ? 25 : 30;
    const bassY = isGrand ? 130 : 30;
    const drumY = 48;

    piece.measures.forEach((measure, idx) => {
      const w = measureWidths[idx];
      const bound = {
        number: measure.number,
        x,
        width: w,
        noteStartX: x + (idx === 0 ? 75 : 16),
        noteEndX: x + w - 12,
        startBeat: idx * piece.beatsPerMeasure,
        beats: piece.beatsPerMeasure,
        anchors: [],
      };
      this.measureBounds.push(bound);

      if (isDrums) {
        const stave = new VF.Stave(x, drumY, w, { spacing_between_lines_px: 16 });
        if (idx === 0) {
          stave.addClef('percussion').addTimeSignature(piece.timeSignature);
        }
        stave.setContext(context).draw();
        bound.noteStartX = stave.getNoteStartX();
        bound.noteEndX = stave.getNoteEndX();
        this.drawMeasureNumber(context, measure.number, x + 6, drumY - 12);
        this.renderLane(VF, context, stave, measure.events, piece, true, 'percussion', bound);
      } else {
        let trebleStave = null;
        let bassStave = null;

        if (showTreble) {
          trebleStave = new VF.Stave(x, trebleY, w);
          if (idx === 0) {
            trebleStave.addClef('treble').addTimeSignature(piece.timeSignature);
          }
          trebleStave.setContext(context).draw();
          bound.noteStartX = trebleStave.getNoteStartX();
          bound.noteEndX = trebleStave.getNoteEndX();
        }
        if (showBass) {
          bassStave = new VF.Stave(x, bassY, w);
          if (idx === 0) {
            bassStave.addClef('bass').addTimeSignature(piece.timeSignature);
          }
          bassStave.setContext(context).draw();
          if (!showTreble) {
            bound.noteStartX = bassStave.getNoteStartX();
            bound.noteEndX = bassStave.getNoteEndX();
          }
        }
        if (isGrand && idx === 0) {
          new VF.StaveConnector(trebleStave, bassStave)
            .setType(VF.StaveConnector.type.BRACE)
            .setContext(context)
            .draw();
          new VF.StaveConnector(trebleStave, bassStave)
            .setType(VF.StaveConnector.type.SINGLE_LEFT)
            .setContext(context)
            .draw();
        }
        this.drawMeasureNumber(context, measure.number, x + 6, (showTreble ? trebleY : bassY) - 6);

        if (showTreble) {
          this.renderLane(VF, context, trebleStave, measure.treble, piece, false, 'treble', bound);
        }
        if (showBass) {
          this.renderLane(VF, context, bassStave, measure.bass, piece, false, 'bass', bound);
        }
      }

      x += w;
    });
  }

  drawDrumKey(context, stave) {
    // Map each percussion line/space (0 = top line f/5, 4 = bottom line g/4)
    const legend = [
      { line: -1.0, text: 'CR' },
      { line: -0.5, text: 'HH' },
      { line: 0.0, text: 'RD' },
      { line: 0.5, text: 'HT' },
      { line: 1.0, text: 'MT' },
      { line: 1.5, text: 'SD' },
      { line: 2.5, text: 'FT' },
      { line: 3.5, text: 'BD' },
      { line: 4.5, text: 'PH' },
    ];
    context.save();
    context.setFont('sans-serif', 10, 'bold');
    context.setFillStyle('#475569');
    const labelX = Math.max(4, stave.getX() - 40);
    for (const item of legend) {
      const y = stave.getYForLine(item.line) + 3.5;
      context.fillText(item.text, labelX, y);
      // Subtle guide tick to the stave
      context.fillStyle = '#cbd5e1';
      context.fillRect(labelX + 20, y - 3.5, 14, 1);
      context.fillStyle = '#475569';
    }
    context.restore();
  }

  drawMeasureNumber(context, num, x, y) {
    context.save();
    context.setFont('sans-serif', 11, 'bold');
    context.setFillStyle('#64748b');
    context.fillText(`M${num}`, x, y);
    context.restore();
  }

  renderLane(VF, context, stave, events, piece, isDrums, clef = 'treble', bound = null) {
    if (!events || events.length === 0) return;

    const staveNotes = events.map((ev) => {
      const isDotted = ev.duration.endsWith('.');
      const baseDur = isDotted ? ev.duration.slice(0, -1) : ev.duration;
      const durStr = ev.rest ? `${baseDur}r` : baseDur;

      let keys;
      if (ev.rest) {
        keys = [clef === 'bass' ? 'd/3' : 'b/4'];
      } else if (isDrums) {
        keys = ev.notes.map((tok) => {
          const info = DRUM_TOKENS[tok] || DRUM_TOKENS.snare;
          return info.notehead === 'x' ? `${info.vexKey}/x2` : info.vexKey;
        });
        if (keys.length === 0) keys = ['c/5'];
      } else {
        keys = ev.notes.map((p) => pitchToVexKey(p));
        if (keys.length === 0) keys = ['c/4'];
      }

      const note = new VF.StaveNote({
        clef: isDrums ? 'percussion' : clef,
        keys,
        duration: durStr,
        auto_stem: !isDrums,
        stem_direction: isDrums ? 1 : undefined,
      });

      if (isDotted) {
        VF.Dot.buildAndAttach([note], { all: true });
      }

      if (!ev.rest && !isDrums) {
        ev.notes.forEach((p, idx) => {
          const m = String(p).match(/^[A-Ga-g]([#b])/);
          if (m) {
            note.addModifier(new VF.Accidental(m[1]), idx);
          }
        });
      }

      note._eventId = ev.id;
      note._absBeat = ev.absBeat;
      note._drumNotes = !ev.rest && isDrums ? ev.notes : null;
      return note;
    });

    const voice = new VF.Voice({
      num_beats: piece.beatsPerMeasure,
      beat_value: piece.beatUnit,
    });
    voice.setMode(VF.Voice.Mode.SOFT);
    voice.addTickables(staveNotes);

    const availWidth = Math.max(120, stave.getWidth() - (stave.getNoteStartX() - stave.getX()) - 18);
    new VF.Formatter().joinVoices([voice]).format([voice], availWidth);

    const beams = VF.Beam.generateBeams(staveNotes, {
      groups: [new VF.Fraction(2, 8)],
    });

    voice.draw(context, stave);
    beams.forEach((b) => b.setContext(context).draw());

    // Store SVG element references, exact note X anchors, and optional stacked drum labels
    const baseLabelY = stave.getYForLine(4) + 24;
    staveNotes.forEach((sn) => {
      const el = sn.getAttribute('el');
      if (el && sn._eventId) {
        el.dataset.eventId = sn._eventId;
        this.eventElements.set(sn._eventId, el);
      }
      if (bound && sn._absBeat !== undefined) {
        const noteX = sn.getAbsoluteX() + 5;
        if (!bound.anchors.some((a) => Math.abs(a.absBeat - sn._absBeat) < 0.001)) {
          bound.anchors.push({ absBeat: sn._absBeat, x: noteX });
        }
      }
      if (isDrums && this.showDrumLabels && sn._drumNotes?.length) {
        const cx = sn.getAbsoluteX() + 5;
        context.save();
        context.setFont('sans-serif', 9, 'bold');
        context.setFillStyle('#334155');
        sn._drumNotes.forEach((tok, idx) => {
          const code = DRUM_TOKENS[tok]?.short || tok.slice(0, 2).toUpperCase();
          const tw = code.length * 5.5;
          context.fillText(code, cx - tw / 2, baseLabelY + idx * 11);
        });
        context.restore();
      }
    });
    if (bound) {
      bound.anchors.sort((a, b) => a.absBeat - b.absBeat);
    }
  }

  setEventStatus(eventId, status) {
    const el = this.eventElements.get(eventId);
    if (!el) return;
    el.classList.remove('note-perfect', 'note-good', 'note-miss');
    if (status === 'perfect') el.classList.add('note-perfect');
    else if (status === 'good') el.classList.add('note-good');
    else if (status === 'miss') el.classList.add('note-miss');
  }

  clearStatuses() {
    for (const el of this.eventElements.values()) {
      el.classList.remove('note-perfect', 'note-good', 'note-miss');
    }
  }

  /**
   * Maps an absolute beat position to an exact X pixel coordinate by interpolating
   * between the actual VexFlow-rendered note X coordinates in each measure.
   */
  beatToX(absBeat) {
    if (!this.measureBounds.length) return 0;
    for (let mIdx = 0; mIdx < this.measureBounds.length; mIdx++) {
      const m = this.measureBounds[mIdx];
      const nextM = this.measureBounds[mIdx + 1];
      const mEndBeat = m.startBeat + m.beats;
      if (absBeat >= m.startBeat && absBeat <= mEndBeat) {
        const endX = nextM?.anchors?.[0]?.x ?? (m.x + m.width);
        if (!m.anchors.length) {
          const frac = (absBeat - m.startBeat) / m.beats;
          return m.noteStartX + frac * (endX - m.noteStartX);
        }
        const pts = [
          ...m.anchors,
          { absBeat: mEndBeat, x: endX },
        ];
        if (absBeat <= pts[0].absBeat) {
          return pts[0].x;
        }
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          if (absBeat >= a.absBeat && absBeat <= b.absBeat) {
            const span = b.absBeat - a.absBeat || 1;
            const t = (absBeat - a.absBeat) / span;
            return a.x + t * (b.x - a.x);
          }
        }
        return pts[pts.length - 1].x;
      }
    }
    const last = this.measureBounds[this.measureBounds.length - 1];
    if (absBeat < 0) {
      return this.measureBounds[0].anchors[0]?.x ?? this.measureBounds[0].noteStartX;
    }
    return last.x + last.width;
  }
}
