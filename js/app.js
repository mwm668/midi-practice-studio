import { DRUM_TOKENS, normalizePiece } from './schema.js';
import { STARTER_PIECES } from './starter-pieces.js';
import {
  ensureStarterPieces,
  getAllPieces,
  savePiece,
  deletePiece,
  getSetting,
  setSetting,
  saveScore,
  getAllScores,
  clearScores,
  getBestScore,
} from './storage.js';
import { MidiManager, PC_DRUM_KEYS, PC_PIANO_KEYS } from './midi.js';
import { PracticeEngine, previewInputSound } from './engine.js';
import { NotationRenderer } from './notation.js';
import { audio } from './audio.js';

const GEMINI_PROMPT_SNIPPET = `Please transcribe the attached sheet music / drum tab image into JSON using this schema:
{
  "version": 1,
  "title": "Piece Title",
  "instrument": "drums | keyboard",
  "bpm": 100,
  "timeSignature": "4/4",
  "staves": ["treble", "bass"],
  "measures": [
    {
      "number": 1,
      "events": [{ "beat": 1.0, "duration": "8", "notes": ["kick", "hihat_closed"] }],
      "treble": [{ "beat": 1.0, "duration": "q", "notes": ["C4", "E4"] }],
      "bass": [{ "beat": 1.0, "duration": "h", "notes": ["C3"] }]
    }
  ]
}
Drum tokens: kick, snare, snare_rim, hihat_closed, hihat_open, hihat_pedal, tom_high, tom_mid, tom_low, crash, ride.
Keyboard: scientific pitch like C4, F#4, Bb3. Durations: w, h, q, 8, 16 (append "." for dotted, or "rest": true). Output ONLY valid JSON.`;

const els = {
  landingScreen: document.getElementById('landing-screen'),
  songScreen: document.getElementById('song-screen'),
  songScreenTitle: document.getElementById('song-screen-title'),
  songGrid: document.getElementById('song-grid'),
  btnSongBack: document.getElementById('btn-song-back'),
  btnSongImport: document.getElementById('btn-song-import'),
  btnSongHistory: document.getElementById('btn-song-history'),
  partScreen: document.getElementById('part-screen'),
  partScreenTitle: document.getElementById('part-screen-title'),
  partGrid: document.getElementById('part-grid'),
  btnPartBack: document.getElementById('btn-part-back'),
  btnPartHistory: document.getElementById('btn-part-history'),
  appShell: document.getElementById('app-shell'),
  btnPickDrums: document.getElementById('btn-pick-drums'),
  btnPickKeyboard: document.getElementById('btn-pick-keyboard'),
  btnLandingHistory: document.getElementById('btn-landing-history'),
  btnLandingMidiDiag: document.getElementById('btn-landing-midi-diag'),
  modalMidiDiag: document.getElementById('modal-midi-diag'),
  midiDiagStatus: document.getElementById('midi-diag-status'),
  midiDiagLog: document.getElementById('midi-diag-log'),
  btnMidiRefresh: document.getElementById('btn-midi-refresh'),
  btnMidiClearLog: document.getElementById('btn-midi-clear-log'),
  calOffsetLabel: document.getElementById('cal-offset-label'),
  btnCalToggle: document.getElementById('btn-cal-toggle'),
  btnCalApply: document.getElementById('btn-cal-apply'),
  btnCalReset: document.getElementById('btn-cal-reset'),
  calDots: document.getElementById('cal-dots'),
  calStats: document.getElementById('cal-stats'),
  btnHome: document.getElementById('btn-home'),
  btnHistory: document.getElementById('btn-history'),
  modalHistory: document.getElementById('modal-history'),
  historyList: document.getElementById('history-list'),
  btnClearHistory: document.getElementById('btn-clear-history'),
  pieceTitle: document.getElementById('piece-title'),
  soundBadge: document.getElementById('sound-badge'),
  midiBadge: document.getElementById('midi-badge'),
  scoreBadge: document.getElementById('score-badge'),
  bestBadge: document.getElementById('best-badge'),
  notationScroll: document.getElementById('notation-scroll'),
  notationCanvas: document.getElementById('notation-canvas'),
  playhead: document.getElementById('playhead'),
  countInOverlay: document.getElementById('count-in-overlay'),
  btnPlay: document.getElementById('btn-play'),
  btnStop: document.getElementById('btn-stop'),
  speedRange: document.getElementById('speed-range'),
  speedLabel: document.getElementById('speed-label'),
  btnMode: document.getElementById('btn-mode'),
  btnMetro: document.getElementById('btn-metro'),
  btnLoop: document.getElementById('btn-loop'),
  loopStart: document.getElementById('loop-start'),
  loopEnd: document.getElementById('loop-end'),
  handGroup: document.getElementById('hand-group'),
  btnDrumLabels: document.getElementById('btn-drum-labels'),
  btnLibrary: document.getElementById('btn-library'),
  btnRemap: document.getElementById('btn-remap'),
  // Library modal
  modalLibrary: document.getElementById('modal-library'),
  libraryList: document.getElementById('library-list'),
  jsonInput: document.getElementById('json-input'),
  jsonError: document.getElementById('json-error'),
  btnImportPaste: document.getElementById('btn-import-paste'),
  fileInput: document.getElementById('file-input'),
  btnCopyPrompt: document.getElementById('btn-copy-prompt'),
  // Remap modal
  modalRemap: document.getElementById('modal-remap'),
  remapGrid: document.getElementById('remap-grid'),
  btnResetRemap: document.getElementById('btn-reset-remap'),
  // Summary modal
  modalSummary: document.getElementById('modal-summary'),
  summaryBody: document.getElementById('summary-body'),
  btnRetry: document.getElementById('btn-retry'),
};

const midi = new MidiManager();
const engine = new PracticeEngine();
const renderer = new NotationRenderer(els.notationCanvas);

let pieces = [];
let currentPiece = null;
let selectedInstrument = null; // 'drums' | 'keyboard'
let customDrumMap = {};
let showDrumLabels = true;
let calState = {
  running: false,
  timer: null,
  startAudioTime: 0,
  startPerfMs: 0,
  nextBeat: 0,
  clickPerfTimes: [],
  diffs: [],
};

async function init() {
  bindUI();

  audio.onStatusChange = (text, isSampled) => {
    els.soundBadge.textContent = text;
    els.soundBadge.classList.toggle('connected', Boolean(isSampled));
  };

  // Load pieces into memory (stay on landing screen until user picks an instrument)
  try {
    customDrumMap = (await getSetting('drumMap', {})) || {};
    midi.setDrumMap(customDrumMap);
    const savedOffset = Number(await getSetting('midiOffsetMs', 0)) || 0;
    engine.latencyOffsetMs = savedOffset;
    els.calOffsetLabel.textContent = `Offset: ${savedOffset >= 0 ? '+' : ''}${savedOffset} ms`;
    const rawPieces = await ensureStarterPieces();
    pieces = rawPieces.length ? rawPieces : STARTER_PIECES;
  } catch (err) {
    console.error('Storage init failed, using starter pieces:', err);
    pieces = STARTER_PIECES;
  }

  // Initialize MIDI without blocking UI rendering
  midi.onStatusChange = (text, connected) => {
    els.midiBadge.textContent = connected ? `MIDI: ${text}` : text;
    els.midiBadge.classList.toggle('connected', connected);
    if (els.modalMidiDiag.open) renderMidiDiagnostics();
  };

  midi.onRawPacket = (pkt) => {
    if (!els.modalMidiDiag.open) return;
    const typeName =
      pkt.command === 0x90 && pkt.data2 > 0
        ? 'NoteOn'
        : pkt.command === 0x80 || (pkt.command === 0x90 && pkt.data2 === 0)
        ? 'NoteOff'
        : pkt.command === 0xb0
        ? 'CC'
        : `0x${pkt.command.toString(16).toUpperCase()}`;
    const line = document.createElement('div');
    const drumInfo = pkt.drumToken ? ` | drum=${pkt.drumToken}` : '';
    line.textContent = `[${pkt.deviceName}] ${pkt.hex} | ch${pkt.channel} ${typeName} | note=${pkt.data1} (${pkt.pitch}) vel=${pkt.data2}${drumInfo}`;
    els.midiDiagLog.prepend(line);
    while (els.midiDiagLog.children.length > 30) {
      els.midiDiagLog.lastElementChild.remove();
    }
  };

  midi.onNote = (note) => {
    previewInputSound(currentPiece, note);
    if (calState.running) {
      recordCalibrationHit(note.timestamp);
      return;
    }
    engine.handleIncomingNote(note);
  };

  midi.init().catch((err) => {
    console.warn('MIDI init error:', err);
    els.midiBadge.textContent = 'MIDI unavailable (PC Sim ready)';
  });

  registerServiceWorker();
}

function showScreen(screenName) {
  els.landingScreen.style.display = screenName === 'landing' ? 'flex' : 'none';
  els.songScreen.style.display = screenName === 'songs' ? 'flex' : 'none';
  els.partScreen.style.display = screenName === 'parts' ? 'flex' : 'none';
  els.appShell.style.display = screenName === 'practice' ? 'flex' : 'none';
}

function getSongGroups(instrument) {
  const list = pieces.filter((p) => p.instrument === instrument);
  const groups = new Map();
  for (const p of list) {
    const cleanTitle = p.title.replace(/\s*\((TD-1DMK|CT-S300)\)\s*/gi, '').trim();
    const dashIdx = cleanTitle.indexOf(' - ');
    const songName = p.song || (dashIdx > 0 ? cleanTitle.slice(0, dashIdx).trim() : cleanTitle);
    const partName = p.part || (dashIdx > 0 ? cleanTitle.slice(dashIdx + 3).trim() : 'Full Piece');
    if (!groups.has(songName)) {
      groups.set(songName, []);
    }
    groups.get(songName).push({ piece: p, partName });
  }
  return Array.from(groups.entries()).map(([songName, items]) => ({
    songName,
    items: items.sort((a, b) => a.partName.localeCompare(b.partName, undefined, { numeric: true })),
  }));
}

async function selectInstrument(instrument) {
  selectedInstrument = instrument;
  els.btnRemap.style.display = instrument === 'drums' ? 'inline-block' : 'none';
  els.songScreenTitle.textContent = `${instrument === 'drums' ? 'Drums' : 'Piano'} — Songs`;
  await renderSongGrid();
  showScreen('songs');
}

async function renderSongGrid() {
  pieces = await getAllPieces();
  const groups = getSongGroups(selectedInstrument);
  els.songGrid.innerHTML = '';

  for (const group of groups) {
    const first = group.items[0].piece;
    const card = document.createElement('button');
    card.className = 'song-card';
    const meta = group.items.length > 1
      ? `${group.items.length} parts • ${first.bpm} BPM • ${first.timeSignature}`
      : `${first.measures.length} bars • ${first.bpm} BPM • ${first.timeSignature}`;
    card.innerHTML = `
      <div>
        <strong>${group.songName}</strong>
      </div>
      <span>${meta}</span>
      <span class="card-badge">${group.items.length > 1 ? 'Select Part →' : 'Practice →'}</span>
    `;
    card.addEventListener('click', async () => {
      if (group.items.length === 1) {
        await loadPiece(first);
        showScreen('practice');
      } else {
        await renderPartGrid(group.songName, group.items);
        showScreen('parts');
      }
    });
    els.songGrid.appendChild(card);
  }
}

async function renderPartGrid(songName, items) {
  els.partScreenTitle.textContent = songName;
  els.partGrid.innerHTML = '';

  // Build a virtual "Complete Song" piece by stitching all sorted parts in order
  const first = items[0].piece;
  let barNum = 1;
  const allMeasures = items.flatMap(({ piece }) =>
    piece.measures.map((m) => ({ ...m, number: barNum++ }))
  );
  const completePiece = {
    id: `complete-${songName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    version: 1,
    title: `${songName} - Complete Song`,
    instrument: first.instrument,
    bpm: first.bpm,
    timeSignature: first.timeSignature,
    ...(first.staves ? { staves: first.staves } : {}),
    measures: allMeasures,
  };

  const completeBest = await getBestScore(completePiece.id);
  const completeCard = document.createElement('button');
  completeCard.className = 'song-card';
  completeCard.innerHTML = `
    <strong>Complete Song (All Parts)</strong>
    <span>${allMeasures.length} bars • ${completePiece.bpm} BPM • ${completePiece.timeSignature}</span>
    <span class="card-badge">${completeBest ? `Best: ${completeBest.accuracy}%` : 'Full Run →'}</span>
  `;
  completeCard.addEventListener('click', async () => {
    await loadPiece(completePiece);
    showScreen('practice');
  });
  els.partGrid.appendChild(completeCard);

  for (const { piece, partName } of items) {
    const best = await getBestScore(piece.id);
    const card = document.createElement('button');
    card.className = 'song-card';
    card.innerHTML = `
      <strong>${partName}</strong>
      <span>${piece.measures.length} bars • ${piece.bpm} BPM • ${piece.timeSignature}</span>
      <span class="card-badge">${best ? `Best: ${best.accuracy}%` : 'Not played yet'}</span>
    `;
    card.addEventListener('click', async () => {
      await loadPiece(piece);
      showScreen('practice');
    });
    els.partGrid.appendChild(card);
  }
}

async function loadPiece(raw) {
  currentPiece = normalizePiece(raw);
  await setSetting(`lastPieceId_${currentPiece.instrument}`, currentPiece.id);

  engine.loadPiece(currentPiece);
  els.pieceTitle.textContent = `${currentPiece.title} (${currentPiece.bpm} BPM)`;
  els.handGroup.style.display =
    currentPiece.instrument === 'keyboard' && currentPiece.staves.length > 1 ? 'inline-flex' : 'none';
  els.btnDrumLabels.style.display = currentPiece.instrument === 'drums' ? 'inline-block' : 'none';

  // Populate loop measure selectors
  els.loopStart.innerHTML = '';
  els.loopEnd.innerHTML = '';
  for (let i = 1; i <= currentPiece.measures.length; i++) {
    els.loopStart.add(new Option(`M${i}`, i));
    els.loopEnd.add(new Option(`M${i}`, i));
  }
  els.loopStart.value = 1;
  els.loopEnd.value = currentPiece.measures.length;
  engine.loopStartMeasure = 1;
  engine.loopEndMeasure = currentPiece.measures.length;

  renderer.render(currentPiece, engine.handFilter, showDrumLabels);
  updatePlayhead(0);
  updateSpeedLabel();

  const best = await getBestScore(currentPiece.id);
  els.bestBadge.textContent = best ? `Best: ${best.accuracy}%` : 'Best: --';
}

function updateSpeedLabel() {
  if (!currentPiece) return;
  const effBpm = Math.round(currentPiece.bpm * (engine.speedPercent / 100));
  els.speedLabel.textContent = `${engine.speedPercent}% (${effBpm} BPM)`;
}

function updatePlayhead(absBeat) {
  const x = renderer.beatToX(absBeat);
  els.playhead.style.transform = `translateX(${x}px)`;

  const scrollLeft = els.notationScroll.scrollLeft;
  const viewW = els.notationScroll.clientWidth;
  const targetScroll = Math.max(0, x - viewW * 0.28);
  if (x > scrollLeft + viewW * 0.7 || x < scrollLeft + 20) {
    els.notationScroll.scrollTo({ left: targetScroll, behavior: 'smooth' });
  }
}

function bindUI() {
  engine.onProgress = (absBeat, isCountIn, countInLeft) => {
    if (isCountIn) {
      els.countInOverlay.textContent = countInLeft;
      els.countInOverlay.classList.add('visible');
      updatePlayhead(engine.loopEnabled ? (engine.loopStartMeasure - 1) * currentPiece.beatsPerMeasure : 0);
    } else {
      els.countInOverlay.classList.remove('visible');
      updatePlayhead(absBeat);
    }
  };

  engine.onEventJudged = (eventId, status) => {
    renderer.setEventStatus(eventId, status);
  };

  engine.onScoreUpdate = (stats) => {
    els.scoreBadge.textContent = `${stats.accuracy}%`;
  };

  engine.onComplete = async (stats) => {
    els.btnPlay.textContent = 'Play';
    els.countInOverlay.classList.remove('visible');
    if (engine.mode === 'play_along') {
      await saveScore({
        pieceId: currentPiece.id,
        pieceTitle: currentPiece.title,
        instrument: currentPiece.instrument,
        speedPercent: engine.speedPercent,
        ...stats,
      });
      const best = await getBestScore(currentPiece.id);
      els.bestBadge.textContent = best ? `Best: ${best.accuracy}%` : 'Best: --';
      showSummaryModal(stats);
    }
  };

  els.btnPlay.addEventListener('click', () => {
    if (engine.isPlaying) {
      engine.stop();
      els.btnPlay.textContent = 'Play';
      els.countInOverlay.classList.remove('visible');
    } else {
      renderer.clearStatuses();
      els.notationScroll.scrollTo({ left: 0 });
      engine.start();
      els.btnPlay.textContent = 'Pause';
    }
  });

  els.btnStop.addEventListener('click', () => {
    engine.stop();
    els.btnPlay.textContent = 'Play';
    els.countInOverlay.classList.remove('visible');
    renderer.clearStatuses();
    updatePlayhead(0);
    els.notationScroll.scrollTo({ left: 0, behavior: 'smooth' });
  });

  els.speedRange.addEventListener('input', (e) => {
    engine.setSpeedPercent(e.target.value);
    updateSpeedLabel();
  });

  els.btnMode.addEventListener('click', () => {
    engine.mode = engine.mode === 'play_along' ? 'demo' : 'play_along';
    els.btnMode.textContent = engine.mode === 'play_along' ? 'Mode: Play Along' : 'Mode: App Demo';
    els.btnMode.classList.toggle('active', engine.mode === 'demo');
  });

  els.btnMetro.addEventListener('click', () => {
    engine.metronomeEnabled = !engine.metronomeEnabled;
    els.btnMetro.textContent = engine.metronomeEnabled ? 'Click: On' : 'Click: Off';
    els.btnMetro.classList.toggle('active', engine.metronomeEnabled);
  });

  els.btnLoop.addEventListener('click', () => {
    engine.loopEnabled = !engine.loopEnabled;
    els.btnLoop.classList.toggle('active', engine.loopEnabled);
  });

  els.loopStart.addEventListener('change', () => {
    engine.loopStartMeasure = Number(els.loopStart.value);
    if (engine.loopEndMeasure < engine.loopStartMeasure) {
      engine.loopEndMeasure = engine.loopStartMeasure;
      els.loopEnd.value = engine.loopEndMeasure;
    }
  });

  els.loopEnd.addEventListener('change', () => {
    engine.loopEndMeasure = Math.max(engine.loopStartMeasure, Number(els.loopEnd.value));
    els.loopEnd.value = engine.loopEndMeasure;
  });

  els.handGroup.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.handGroup.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      engine.handFilter = btn.dataset.hand;
      renderer.render(currentPiece, engine.handFilter, showDrumLabels);
    });
  });

  els.btnDrumLabels.addEventListener('click', () => {
    showDrumLabels = !showDrumLabels;
    els.btnDrumLabels.textContent = showDrumLabels ? 'Labels: On' : 'Labels: Off';
    els.btnDrumLabels.classList.toggle('active', showDrumLabels);
    if (currentPiece) renderer.render(currentPiece, engine.handFilter, showDrumLabels);
  });

  // Landing, Song/Part Browsers & History
  els.btnPickDrums.addEventListener('click', () => selectInstrument('drums'));
  els.btnPickKeyboard.addEventListener('click', () => selectInstrument('keyboard'));
  els.btnSongBack.addEventListener('click', () => showScreen('landing'));
  els.btnPartBack.addEventListener('click', () => showScreen('songs'));
  els.btnHome.addEventListener('click', () => {
    engine.stop();
    els.btnPlay.textContent = 'Play';
    showScreen('landing');
  });

  const openHistory = async () => {
    await renderHistoryList();
    els.modalHistory.showModal();
  };
  els.btnLandingHistory.addEventListener('click', openHistory);
  els.btnLandingMidiDiag.addEventListener('click', () => {
    renderMidiDiagnostics();
    els.modalMidiDiag.showModal();
  });
  els.btnMidiRefresh.addEventListener('click', async () => {
    await midi.init();
    renderMidiDiagnostics();
  });
  els.btnMidiClearLog.addEventListener('click', () => {
    els.midiDiagLog.innerHTML = '';
  });
  els.btnCalToggle.addEventListener('click', () => {
    if (calState.running) stopCalibrator();
    else startCalibrator();
  });
  els.btnCalApply.addEventListener('click', async () => {
    if (!calState.diffs.length) return;
    const avg = Math.round(calState.diffs.reduce((a, b) => a + b, 0) / calState.diffs.length);
    engine.latencyOffsetMs = avg;
    await setSetting('midiOffsetMs', avg);
    els.calOffsetLabel.textContent = `Offset: ${avg >= 0 ? '+' : ''}${avg} ms`;
    els.calStats.textContent += ` — Applied (${avg} ms)!`;
  });
  els.btnCalReset.addEventListener('click', async () => {
    engine.latencyOffsetMs = 0;
    await setSetting('midiOffsetMs', 0);
    els.calOffsetLabel.textContent = 'Offset: 0 ms';
  });
  els.modalMidiDiag.addEventListener('close', () => stopCalibrator());
  els.btnSongHistory.addEventListener('click', openHistory);
  els.btnPartHistory.addEventListener('click', openHistory);
  els.btnHistory.addEventListener('click', openHistory);
  els.btnSongImport.addEventListener('click', async () => {
    await refreshLibraryList();
    els.modalLibrary.showModal();
  });
  els.btnClearHistory.addEventListener('click', async () => {
    await clearScores();
    await renderHistoryList();
  });

  // Modals
  els.btnLibrary.addEventListener('click', async () => {
    await refreshLibraryList();
    els.modalLibrary.showModal();
  });

  els.btnRemap.addEventListener('click', () => {
    renderRemapGrid();
    els.modalRemap.showModal();
  });

  els.btnResetRemap.addEventListener('click', async () => {
    customDrumMap = {};
    await setSetting('drumMap', customDrumMap);
    midi.setDrumMap(customDrumMap);
    renderRemapGrid();
  });

  els.btnImportPaste.addEventListener('click', () => importJsonText(els.jsonInput.value));

  els.fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importJsonText(text);
    e.target.value = '';
  });

  els.btnCopyPrompt.addEventListener('click', async () => {
    await navigator.clipboard.writeText(GEMINI_PROMPT_SNIPPET);
    els.btnCopyPrompt.textContent = 'Copied!';
    setTimeout(() => (els.btnCopyPrompt.textContent = 'Copy Gemini Prompt'), 1500);
  });

  els.btnRetry.addEventListener('click', () => {
    els.modalSummary.close();
    renderer.clearStatuses();
    engine.start();
    els.btnPlay.textContent = 'Pause';
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => btn.closest('dialog').close());
  });

  // PC Keyboard Simulator for testing without MIDI hardware
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
    if (e.repeat) return;
    const key = e.key.toLowerCase();

    if (currentPiece?.instrument === 'drums' && PC_DRUM_KEYS[key]) {
      if (key === ' ') e.preventDefault();
      const tok = PC_DRUM_KEYS[key];
      const midiNum = DRUM_TOKENS[tok].midi;
      midi.emitNote(midiNum, 0.9, 10);
    } else if (currentPiece?.instrument === 'keyboard' && PC_PIANO_KEYS[key]) {
      midi.emitNote(PC_PIANO_KEYS[key], 0.85, 1);
    }
  });
}

async function importJsonText(rawText) {
  els.jsonError.textContent = '';
  try {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    normalizePiece(parsed); // validate before saving
    const saved = await savePiece(parsed);
    pieces = await getAllPieces();
    await loadPiece(saved);
    els.jsonInput.value = '';
    els.modalLibrary.close();
    showScreen('practice');
  } catch (err) {
    els.jsonError.textContent = `Invalid JSON: ${err.message}`;
  }
}

async function refreshLibraryList() {
  pieces = await getAllPieces();
  const filtered = selectedInstrument
    ? pieces.filter((p) => p.instrument === selectedInstrument)
    : pieces;
  els.libraryList.innerHTML = '';
  for (const p of filtered) {
    const row = document.createElement('div');
    row.className = `lib-row ${currentPiece?.id === p.id ? 'active' : ''}`;
    row.innerHTML = `
      <div class="lib-info">
        <strong>${p.title}</strong>
        <span>${p.instrument.toUpperCase()} • ${p.bpm} BPM • ${p.timeSignature} • ${p.measures.length} bars</span>
      </div>
      <div class="lib-actions">
        <button class="btn-sm primary" data-load="${p.id}">Load</button>
        <button class="btn-sm danger" data-del="${p.id}">Del</button>
      </div>
    `;
    row.querySelector('[data-load]').addEventListener('click', async () => {
      await loadPiece(p);
      els.modalLibrary.close();
      showScreen('practice');
    });
    row.querySelector('[data-del]').addEventListener('click', async () => {
      await deletePiece(p.id);
      await refreshLibraryList();
    });
    els.libraryList.appendChild(row);
  }
}

function renderRemapGrid() {
  els.remapGrid.innerHTML = '';
  for (const [token, info] of Object.entries(DRUM_TOKENS)) {
    const customEntry = Object.entries(customDrumMap).find(([, tok]) => tok === token);
    const activeMidi = customEntry ? customEntry[0] : info.midi;
    const card = document.createElement('div');
    card.className = 'remap-card';
    card.innerHTML = `
      <div><strong>${info.label}</strong> <small>(MIDI ${activeMidi})</small></div>
      <button class="btn-sm">Tap & Hit Pad</button>
    `;
    const btn = card.querySelector('button');
    btn.addEventListener('click', () => {
      btn.textContent = 'Listening...';
      btn.classList.add('listening');
      midi.startPadLearn(async (learnedMidi) => {
        customDrumMap[learnedMidi] = token;
        await setSetting('drumMap', customDrumMap);
        midi.setDrumMap(customDrumMap);
        renderRemapGrid();
      });
    });
    els.remapGrid.appendChild(card);
  }
}

function startCalibrator() {
  audio.ensureContext();
  const beatSec = 60 / 90; // 90 BPM steady click
  const nowAudio = audio.currentTime;
  const nowPerf = performance.now();
  calState = {
    running: true,
    timer: null,
    startAudioTime: nowAudio + 0.1,
    startPerfMs: nowPerf + 100,
    nextBeat: 0,
    clickPerfTimes: [],
    diffs: [],
  };
  els.calDots.innerHTML = '';
  els.calStats.textContent = 'Listening... play on the beat!';
  els.btnCalApply.disabled = true;
  els.btnCalToggle.textContent = 'Stop Click Test';

  calState.timer = setInterval(() => {
    if (!calState.running) return;
    const ctxTime = audio.currentTime;
    while (calState.startAudioTime + calState.nextBeat * beatSec < ctxTime + 0.15) {
      const tAudio = calState.startAudioTime + calState.nextBeat * beatSec;
      audio.playMetronome(tAudio, calState.nextBeat % 4 === 0);
      const tPerf = calState.startPerfMs + calState.nextBeat * beatSec * 1000;
      calState.clickPerfTimes.push(tPerf);
      if (calState.clickPerfTimes.length > 32) calState.clickPerfTimes.shift();
      calState.nextBeat += 1;
    }
  }, 25);
}

function stopCalibrator() {
  if (!calState.running) return;
  calState.running = false;
  if (calState.timer) {
    clearInterval(calState.timer);
    calState.timer = null;
  }
  els.btnCalToggle.textContent = 'Start Click Test (90 BPM)';
}

function recordCalibrationHit(hitPerfMs) {
  if (!calState.clickPerfTimes.length) return;
  let nearest = calState.clickPerfTimes[0];
  let bestAbs = Math.abs(hitPerfMs - nearest);
  for (const ct of calState.clickPerfTimes) {
    const abs = Math.abs(hitPerfMs - ct);
    if (abs < bestAbs) {
      bestAbs = abs;
      nearest = ct;
    }
  }
  const diff = Math.round(hitPerfMs - nearest);
  if (Math.abs(diff) > 300) return;

  calState.diffs.push(diff);
  if (calState.diffs.length > 24) calState.diffs.shift();

  const pct = Math.max(2, Math.min(98, 50 + (diff / 200) * 50));
  const dot = document.createElement('div');
  const absDiff = Math.abs(diff);
  dot.className = `cal-dot ${absDiff <= 45 ? '' : absDiff <= 100 ? 'mid' : 'far'}`;
  dot.style.left = `${pct}%`;
  els.calDots.appendChild(dot);
  while (els.calDots.children.length > 24) {
    els.calDots.firstElementChild.remove();
  }

  const avg = Math.round(calState.diffs.reduce((a, b) => a + b, 0) / calState.diffs.length);
  els.calStats.textContent = `Hits: ${calState.diffs.length} | Last: ${diff >= 0 ? '+' : ''}${diff} ms | Avg: ${avg >= 0 ? '+' : ''}${avg} ms`;
  els.btnCalApply.disabled = calState.diffs.length < 3;
}

function renderMidiDiagnostics() {
  const diag = midi.getDiagnostics();
  const deviceLines = diag.inputs.length
    ? diag.inputs
        .map(
          (d) =>
            `<div>• <strong>${d.name}</strong> (${d.manufacturer || 'Generic'}) — state: <code>${d.state}</code>, port: <code>${d.connection}</code></div>`
        )
        .join('')
    : '<div>• <em>No MIDI input devices detected yet.</em></div>';

  els.midiDiagStatus.innerHTML = `
    <div>Web MIDI API: <strong>${diag.webMidiSupported ? 'Supported' : 'NOT Supported'}</strong> | Secure Context: <strong>${diag.secureContext ? 'Yes' : 'No (requires HTTPS or localhost)'}</strong></div>
    <div style="margin-top:4px;"><strong>Connected Inputs (${diag.inputs.length}):</strong></div>
    ${deviceLines}
  `;
}

function showSummaryModal(stats) {
  els.summaryBody.innerHTML = `
    <div class="summary-score">${stats.accuracy}%</div>
    <div class="summary-grid">
      <div class="stat perfect"><span>Perfect</span><strong>${stats.perfect}</strong></div>
      <div class="stat good"><span>Good</span><strong>${stats.good}</strong></div>
      <div class="stat miss"><span>Miss</span><strong>${stats.miss}</strong></div>
      <div class="stat extra"><span>Extra Hits</span><strong>${stats.extraHits}</strong></div>
    </div>
  `;
  els.modalSummary.showModal();
}

async function renderHistoryList() {
  const scores = await getAllScores();
  els.historyList.innerHTML = '';
  if (scores.length === 0) {
    els.historyList.innerHTML =
      '<div class="hint">No play-along runs recorded yet. Complete a piece in Play Along mode to log your score!</div>';
    return;
  }
  for (const s of scores) {
    const tier = s.accuracy >= 85 ? 'high' : s.accuracy >= 60 ? 'mid' : 'low';
    const dateStr = new Date(s.timestamp).toLocaleString();
    const row = document.createElement('div');
    row.className = 'history-row';
    row.innerHTML = `
      <div class="history-meta">
        <strong>${s.pieceTitle || s.pieceId}</strong>
        <span>${(s.instrument || '').toUpperCase()} • ${s.speedPercent || 100}% speed • ${dateStr}</span>
        <span>Perfect: ${s.perfect ?? 0} | Good: ${s.good ?? 0} | Miss: ${s.miss ?? 0} | Extra: ${s.extraHits ?? 0}</span>
      </div>
      <div class="history-score ${tier}">${s.accuracy}/100%</div>
    `;
    els.historyList.appendChild(row);
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
