import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { audioEngine } from './audio/audioEngine';
import {
  DRUM_TRACKS,
  KEY_CODE_TO_NOTE,
  STEP_COUNT,
  createEmptyPattern,
  createInitialPattern,
  type DrumPattern,
  type DrumTrackId,
  type PianoNote,
  type ScaleId,
  type WaveformType,
} from './audio/musicTheory';
import { DrumSequencer } from './components/DrumSequencer';
import { PianoKeyboard } from './components/PianoKeyboard';
import { SynthesisPanel } from './components/SynthesisPanel';

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SECONDS = 0.1;

export default function App() {
  // Piano & scale guide state
  const [selectedScale, setSelectedScale] = useState<ScaleId>('c-major');
  const [activeNotes, setActiveNotes] = useState<Set<string>>(() => new Set());

  // Synthesis parameters
  const [waveform, setWaveform] = useState<WaveformType>('sawtooth');
  const [attack, setAttack] = useState<number>(0.025);
  const [release, setRelease] = useState<number>(0.38);

  // Drum machine state
  const [pattern, setPattern] = useState<DrumPattern>(() => createInitialPattern());
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(-1);
  const [bpm, setBpm] = useState<number>(120);

  // Master mute
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Mutable refs for real-time audio scheduling & keyboard callbacks
  const waveformRef = useRef<WaveformType>(waveform);
  const attackRef = useRef<number>(attack);
  const releaseRef = useRef<number>(release);
  const patternRef = useRef<DrumPattern>(pattern);
  const bpmRef = useRef<number>(bpm);

  const nextNoteTimeRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);
  const schedulerTimerRef = useRef<number | null>(null);
  const uiTimersRef = useRef<number[]>([]);
  const pressedKeyCodesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    waveformRef.current = waveform;
  }, [waveform]);

  useEffect(() => {
    attackRef.current = attack;
  }, [attack]);

  useEffect(() => {
    releaseRef.current = release;
  }, [release]);

  useEffect(() => {
    patternRef.current = pattern;
  }, [pattern]);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  // Synth note handlers
  const handleNoteStart = useCallback((note: PianoNote) => {
    audioEngine.noteOn(note.id, note.frequency, {
      waveform: waveformRef.current,
      attack: attackRef.current,
      release: releaseRef.current,
    });
    setActiveNotes((prev) => {
      if (prev.has(note.id)) return prev;
      const next = new Set(prev);
      next.add(note.id);
      return next;
    });
  }, []);

  const handleNoteStop = useCallback((note: PianoNote) => {
    audioEngine.noteOff(note.id, releaseRef.current);
    setActiveNotes((prev) => {
      if (!prev.has(note.id)) return prev;
      const next = new Set(prev);
      next.delete(note.id);
      return next;
    });
  }, []);

  // Mute toggle
  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioEngine.setMuted(next);
      return next;
    });
  }, []);

  // Sequencer step handlers
  const handleToggleStep = useCallback((track: DrumTrackId, stepIndex: number) => {
    setPattern((prev) => {
      const row = [...prev[track]];
      const nextValue = !row[stepIndex];
      row[stepIndex] = nextValue;
      if (nextValue) {
        audioEngine.triggerDrum(track);
      }
      return { ...prev, [track]: row };
    });
  }, []);

  const handleSetStep = useCallback((track: DrumTrackId, stepIndex: number, value: boolean) => {
    setPattern((prev) => {
      if (prev[track][stepIndex] === value) return prev;
      const row = [...prev[track]];
      row[stepIndex] = value;
      return { ...prev, [track]: row };
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setPattern(createEmptyPattern());
  }, []);

  const handleAuditionTrack = useCallback((track: DrumTrackId) => {
    audioEngine.triggerDrum(track);
  }, []);

  const handleTogglePlay = useCallback(() => {
    audioEngine.ensureContext();
    setIsPlaying((prev) => !prev);
  }, []);

  const handlePlay = useCallback(() => {
    audioEngine.ensureContext();
    setIsPlaying(true);
  }, []);

  const handleStop = useCallback(() => {
    setIsPlaying(false);
  }, []);

  // Precision lookahead Web Audio drum scheduler
  useEffect(() => {
    if (!isPlaying) {
      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
        schedulerTimerRef.current = null;
      }
      for (const timerId of uiTimersRef.current) {
        window.clearTimeout(timerId);
      }
      uiTimersRef.current = [];
      setCurrentStep(-1);
      return;
    }

    currentStepRef.current = 0;
    nextNoteTimeRef.current = audioEngine.getCurrentTime() + 0.04;

    const scheduleStep = (stepIndex: number, time: number) => {
      const activePattern = patternRef.current;
      for (const track of DRUM_TRACKS) {
        if (activePattern[track.id][stepIndex]) {
          audioEngine.triggerDrum(track.id, time);
        }
      }

      // Sync visual playhead tightly with Web Audio clock
      const delayMs = Math.max(0, (time - audioEngine.getCurrentTime()) * 1000);
      const uiTimer = window.setTimeout(() => {
        setCurrentStep(stepIndex);
        uiTimersRef.current = uiTimersRef.current.filter((id) => id !== uiTimer);
      }, delayMs);
      uiTimersRef.current.push(uiTimer);
    };

    const schedulerTick = () => {
      const now = audioEngine.getCurrentTime();
      while (nextNoteTimeRef.current < now + SCHEDULE_AHEAD_SECONDS) {
        scheduleStep(currentStepRef.current, nextNoteTimeRef.current);
        const secondsPerBeat = 60.0 / bpmRef.current;
        const secondsPerStep = secondsPerBeat * 0.25; // 16th note
        nextNoteTimeRef.current += secondsPerStep;
        currentStepRef.current = (currentStepRef.current + 1) % STEP_COUNT;
      }
    };

    schedulerTick();
    schedulerTimerRef.current = window.setInterval(schedulerTick, LOOKAHEAD_MS);

    return () => {
      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
        schedulerTimerRef.current = null;
      }
      for (const timerId of uiTimersRef.current) {
        window.clearTimeout(timerId);
      }
      uiTimersRef.current = [];
    };
  }, [isPlaying]);

  // Computer keyboard playback (Z-M, Q-U, plus Space for Play/Stop)
  useEffect(() => {
    const isEditableElement = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'SELECT' ||
        tag === 'TEXTAREA' ||
        target.isContentEditable
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.code === 'Space' && !isEditableElement(event.target)) {
        event.preventDefault();
        if (!event.repeat) {
          handleTogglePlay();
        }
        return;
      }

      if (isEditableElement(event.target)) return;

      const note = KEY_CODE_TO_NOTE.get(event.code);
      if (!note || event.repeat || pressedKeyCodesRef.current.has(event.code)) {
        return;
      }

      pressedKeyCodesRef.current.add(event.code);
      handleNoteStart(note);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const note = KEY_CODE_TO_NOTE.get(event.code);
      if (!note) return;

      if (pressedKeyCodesRef.current.has(event.code)) {
        pressedKeyCodesRef.current.delete(event.code);
        handleNoteStop(note);
      }
    };

    const onWindowBlur = () => {
      pressedKeyCodesRef.current.clear();
      audioEngine.releaseAllNotes(releaseRef.current);
      setActiveNotes(new Set());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [handleNoteStart, handleNoteStop, handleTogglePlay]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar — 3 clean zones */}
      <header className="sticky top-0 z-30 h-14 bg-[#07090e]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-[1360px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#teclado"
            className="font-[var(--font-display)] text-xl font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            Synth<span className="text-cyan-400">Lab</span>
          </a>

          <nav
            aria-label="Secciones de SynthLab"
            className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-400"
          >
            <a
              href="#teclado"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Teclado
            </a>
            <a
              href="#sintesis"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Síntesis
            </a>
            <a
              href="#ritmos"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Ritmos
            </a>
          </nav>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={isMuted}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              isMuted
                ? 'bg-rose-500/10 border-rose-500/50 text-rose-200 hover:bg-rose-500/20'
                : 'bg-[#121824] border-slate-700/80 text-slate-200 hover:border-cyan-500/60 hover:text-cyan-200'
            }`}
          >
            {isMuted ? (
              <>
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Silenciado</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                <span>Audio activo</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Studio Rack — Exactamente las 3 secciones solicitadas */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-4">
        <PianoKeyboard
          selectedScale={selectedScale}
          onScaleChange={setSelectedScale}
          activeNotes={activeNotes}
          onNoteStart={handleNoteStart}
          onNoteStop={handleNoteStop}
        />

        <SynthesisPanel
          waveform={waveform}
          onWaveformChange={setWaveform}
          attack={attack}
          onAttackChange={setAttack}
          release={release}
          onReleaseChange={setRelease}
        />

        <DrumSequencer
          pattern={pattern}
          isPlaying={isPlaying}
          currentStep={currentStep}
          bpm={bpm}
          onPlay={handlePlay}
          onStop={handleStop}
          onBpmChange={setBpm}
          onToggleStep={handleToggleStep}
          onSetStep={handleSetStep}
          onClearAll={handleClearAll}
          onAuditionTrack={handleAuditionTrack}
        />
      </main>
    </div>
  );
}
