import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { audioEngine } from './audio/audioEngine';
import { attachMidiListener } from './audio/midiController';
import {
  C_MAJOR_SCALE_SEQUENCE,
  DRUM_TRACKS,
  KEY_CODE_TO_NOTE,
  NATURAL_PIANO_NOTES,
  PIANO_NOTES,
  STEP_COUNT,
  THEORY_LESSONS,
  createEmptyPattern,
  createInitialPattern,
  getStaffPosition,
  type DrumPattern,
  type DrumTrackId,
  type PianoNote,
  type ScaleId,
  type TheoryLessonId,
  type WaveformType,
} from './audio/musicTheory';
import { DrumSequencer } from './components/DrumSequencer';
import {
  MusicProfessor,
  type LessonState,
  type QuizState,
} from './components/MusicProfessor';
import type { StaffNoteTone } from './components/MusicStaff';
import { PianoKeyboard } from './components/PianoKeyboard';
import { SynthesisPanel } from './components/SynthesisPanel';

const NOTE_BY_ID = new Map<string, PianoNote>(
  PIANO_NOTES.map((note) => [note.id, note])
);
const NOTE_BY_MIDI = new Map<number, PianoNote>(
  PIANO_NOTES.map((note) => [note.midi, note])
);

const INITIAL_QUIZ: QuizState = {
  active: false,
  targetNote: null,
  status: 'waiting',
  score: 0,
  streak: 0,
  feedbackText: '',
};

const INITIAL_LESSON: LessonState = {
  lessonId: 'none',
  stepIndex: 0,
  completed: false,
  feedbackText: '',
  feedbackTone: 'neutral',
  matchedPair: [],
};

function pickRandomNaturalNote(excludeId?: string): PianoNote {
  const candidates = excludeId
    ? NATURAL_PIANO_NOTES.filter((note) => note.id !== excludeId)
    : NATURAL_PIANO_NOTES;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function mapMidiToPianoNote(midi: number): PianoNote {
  const direct = NOTE_BY_MIDI.get(midi);
  if (direct) return direct;
  // Fold MIDI notes outside C4–B5 cleanly into C4–B5 range
  const pitchClass = ((midi % 12) + 12) % 12;
  const clampedOctave = midi < 60 ? 4 : 5;
  const mappedMidi = (clampedOctave + 1) * 12 + pitchClass;
  return NOTE_BY_MIDI.get(mappedMidi) ?? PIANO_NOTES[0];
}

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

  // Music Professor state
  const [lastDisplayedNotes, setLastDisplayedNotes] = useState<PianoNote[]>([]);
  const [quiz, setQuiz] = useState<QuizState>(INITIAL_QUIZ);
  const [lesson, setLesson] = useState<LessonState>(INITIAL_LESSON);
  const [feedbackNotes, setFeedbackNotes] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [midiCount, setMidiCount] = useState<number>(0);

  // Mutable refs for real-time audio scheduling & keyboard callbacks
  const waveformRef = useRef<WaveformType>(waveform);
  const attackRef = useRef<number>(attack);
  const releaseRef = useRef<number>(release);
  const patternRef = useRef<DrumPattern>(pattern);
  const bpmRef = useRef<number>(bpm);
  const activeNotesRef = useRef<Set<string>>(activeNotes);
  const quizRef = useRef<QuizState>(quiz);
  const lessonRef = useRef<LessonState>(lesson);
  const lastPressedNoteRef = useRef<{ note: PianoNote; time: number } | null>(null);
  const quizTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const nextNoteTimeRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);
  const schedulerTimerRef = useRef<number | null>(null);
  const uiTimersRef = useRef<number[]>([]);
  const pressedKeyCodesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeNotesRef.current = activeNotes;
  }, [activeNotes]);

  useEffect(() => {
    quizRef.current = quiz;
  }, [quiz]);

  useEffect(() => {
    lessonRef.current = lesson;
  }, [lesson]);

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

  const flashKeyFeedback = useCallback((noteId: string, state: 'correct' | 'wrong', durationMs = 700) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedbackNotes({ [noteId]: state });
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackNotes({});
      feedbackTimerRef.current = null;
    }, durationMs);
  }, []);

  const evaluateProfessorOnNoteOn = useCallback(
    (note: PianoNote, nextActiveIds: Set<string>) => {
      const currentQuiz = quizRef.current;

      // 1. Quiz Mode ("Practicar Lectura")
      if (currentQuiz.active && currentQuiz.targetNote && currentQuiz.status !== 'correct') {
        const target = currentQuiz.targetNote;
        if (note.id === target.id) {
          const targetInfo = getStaffPosition(target);
          flashKeyFeedback(note.id, 'correct', 850);
          setQuiz((prev) => ({
            ...prev,
            status: 'correct',
            score: prev.score + 1,
            streak: prev.streak + 1,
            feedbackText: `¡Correcto! Era ${targetInfo.bilingualLabel}.`,
          }));

          if (quizTimerRef.current !== null) {
            window.clearTimeout(quizTimerRef.current);
          }
          quizTimerRef.current = window.setTimeout(() => {
            setQuiz((prev) => {
              if (!prev.active) return prev;
              return {
                ...prev,
                targetNote: pickRandomNaturalNote(target.id),
                status: 'waiting',
                feedbackText: '',
              };
            });
            quizTimerRef.current = null;
          }, 950);
        } else {
          const hint = getStaffPosition(target).positionHint;
          flashKeyFeedback(note.id, 'wrong', 1200);
          setQuiz((prev) => ({
            ...prev,
            status: 'wrong',
            streak: 0,
            feedbackText: hint,
          }));
        }
        return;
      }

      // 2. Theory Lessons ("Retos de Teoría")
      const currentLesson = lessonRef.current;
      if (currentLesson.lessonId === 'none' || currentLesson.completed) {
        lastPressedNoteRef.current = { note, time: Date.now() };
        return;
      }

      const now = Date.now();
      const prevPress = lastPressedNoteRef.current;
      const isRecentPair = prevPress && now - prevPress.time <= 3000 && prevPress.note.id !== note.id;

      if (currentLesson.lessonId === 'tones-semitones') {
        if (isRecentPair && prevPress) {
          const distance = Math.abs(note.midi - prevPress.note.midi);
          if (currentLesson.stepIndex === 0) {
            if (distance === 1) {
              flashKeyFeedback(note.id, 'correct', 800);
              setLesson((prev) => ({
                ...prev,
                stepIndex: 1,
                feedbackTone: 'success',
                feedbackText: `¡Bien hecho! ${prevPress.note.spanishName} y ${note.spanishName} forman un semitono.`,
                matchedPair: [prevPress.note.id, note.id],
              }));
            } else {
              setLesson((prev) => ({
                ...prev,
                feedbackTone: 'hint',
                feedbackText: `Entre ${prevPress.note.spanishName} y ${note.spanishName} hay ${distance} semitonos. Busca dos teclas contiguas (1 semitono).`,
              }));
            }
          } else if (currentLesson.stepIndex === 1) {
            if (distance === 2) {
              flashKeyFeedback(note.id, 'correct', 900);
              setLesson((prev) => ({
                ...prev,
                completed: true,
                feedbackTone: 'success',
                feedbackText: `¡Correcto! ${prevPress.note.spanishName} y ${note.spanishName} forman un tono completo.`,
                matchedPair: [prevPress.note.id, note.id],
              }));
            } else {
              setLesson((prev) => ({
                ...prev,
                feedbackTone: 'hint',
                feedbackText: `Entre ${prevPress.note.spanishName} y ${note.spanishName} hay ${distance} semitono(s). Deja 1 tecla intermedia (2 semitonos).`,
              }));
            }
          }
        }
      } else if (currentLesson.lessonId === 'basic-intervals') {
        const pairIds = new Set<string>(nextActiveIds);
        if (isRecentPair && prevPress) {
          pairIds.add(prevPress.note.id);
        }

        if (currentLesson.stepIndex === 0) {
          if (pairIds.has('C4') && pairIds.has('E4')) {
            flashKeyFeedback('E4', 'correct', 850);
            setLesson((prev) => ({
              ...prev,
              stepIndex: 1,
              feedbackTone: 'success',
              feedbackText: '¡Excelente! Do4 y Mi4 forman una Tercera Mayor (4 semitonos).',
              matchedPair: ['C4', 'E4'],
            }));
          }
        } else if (currentLesson.stepIndex === 1) {
          if (pairIds.has('C4') && pairIds.has('G4')) {
            flashKeyFeedback('G4', 'correct', 950);
            setLesson((prev) => ({
              ...prev,
              completed: true,
              feedbackTone: 'success',
              feedbackText: '¡Perfecto! Do4 y Sol4 forman una Quinta Justa (7 semitonos).',
              matchedPair: ['C4', 'G4'],
            }));
          }
        }
      } else if (currentLesson.lessonId === 'c-major-scale') {
        const expectedId = C_MAJOR_SCALE_SEQUENCE[currentLesson.stepIndex];
        if (note.id === expectedId) {
          flashKeyFeedback(note.id, 'correct', 550);
          const nextIdx = currentLesson.stepIndex + 1;
          if (nextIdx >= C_MAJOR_SCALE_SEQUENCE.length) {
            setLesson((prev) => ({
              ...prev,
              stepIndex: nextIdx,
              completed: true,
              feedbackTone: 'success',
              feedbackText: '¡Increíble! Completaste toda la escala de Do Mayor.',
            }));
          } else {
            setLesson((prev) => ({
              ...prev,
              stepIndex: nextIdx,
              feedbackTone: 'success',
              feedbackText: `¡Bien! Sigue con ${NOTE_BY_ID.get(C_MAJOR_SCALE_SEQUENCE[nextIdx])?.spanishName ?? ''}.`,
            }));
          }
        } else {
          flashKeyFeedback(note.id, 'wrong', 550);
          const expectedNote = NOTE_BY_ID.get(expectedId);
          setLesson((prev) => ({
            ...prev,
            feedbackTone: 'hint',
            feedbackText: `Ahora toca ${expectedNote?.spanishName ?? expectedId} (tecla iluminada en dorado).`,
          }));
        }
      } else if (currentLesson.lessonId === 'first-chord') {
        const hasDo = nextActiveIds.has('C4') || nextActiveIds.has('C5');
        const hasMi = nextActiveIds.has('E4') || nextActiveIds.has('E5');
        const hasSol = nextActiveIds.has('G4') || nextActiveIds.has('G5');

        if (hasDo && hasMi && hasSol) {
          if (feedbackTimerRef.current !== null) {
            window.clearTimeout(feedbackTimerRef.current);
          }
          setFeedbackNotes({ C4: 'correct', E4: 'correct', G4: 'correct', C5: 'correct', E5: 'correct', G5: 'correct' });
          feedbackTimerRef.current = window.setTimeout(() => setFeedbackNotes({}), 1200);
          setLesson((prev) => ({
            ...prev,
            completed: true,
            feedbackTone: 'success',
            feedbackText: '¡Logrado! Formaste el acorde de Do Mayor (Do · Mi · Sol) al mismo tiempo.',
          }));
        }
      }

      lastPressedNoteRef.current = { note, time: now };
    },
    [flashKeyFeedback]
  );

  // Synth note handlers
  const handleNoteStart = useCallback(
    (note: PianoNote, customFrequency?: number) => {
      audioEngine.noteOn(note.id, customFrequency ?? note.frequency, {
        waveform: waveformRef.current,
        attack: attackRef.current,
        release: releaseRef.current,
      });

      const nextSet = new Set(activeNotesRef.current);
      nextSet.add(note.id);
      activeNotesRef.current = nextSet;
      setActiveNotes(nextSet);

      const chordNotes = Array.from(nextSet)
        .map((id) => NOTE_BY_ID.get(id))
        .filter((n): n is PianoNote => Boolean(n));
      setLastDisplayedNotes(chordNotes);

      evaluateProfessorOnNoteOn(note, nextSet);
    },
    [evaluateProfessorOnNoteOn]
  );

  const handleNoteStop = useCallback((note: PianoNote) => {
    audioEngine.noteOff(note.id, releaseRef.current);
    const nextSet = new Set(activeNotesRef.current);
    if (!nextSet.has(note.id)) return;
    nextSet.delete(note.id);
    activeNotesRef.current = nextSet;
    setActiveNotes(nextSet);
  }, []);

  // Music Professor control handlers
  const handleToggleQuiz = useCallback(() => {
    if (quizTimerRef.current !== null) {
      window.clearTimeout(quizTimerRef.current);
      quizTimerRef.current = null;
    }
    setFeedbackNotes({});
    setQuiz((prev) => {
      if (prev.active) {
        return INITIAL_QUIZ;
      }
      setLesson(INITIAL_LESSON);
      return {
        active: true,
        targetNote: pickRandomNaturalNote(),
        status: 'waiting',
        score: 0,
        streak: 0,
        feedbackText: '',
      };
    });
  }, []);

  const handleSkipQuizNote = useCallback(() => {
    if (quizTimerRef.current !== null) {
      window.clearTimeout(quizTimerRef.current);
      quizTimerRef.current = null;
    }
    setFeedbackNotes({});
    setQuiz((prev) => ({
      ...prev,
      targetNote: pickRandomNaturalNote(prev.targetNote?.id),
      status: 'waiting',
      feedbackText: '',
    }));
  }, []);

  const handleSelectLesson = useCallback((lessonId: TheoryLessonId) => {
    if (quizTimerRef.current !== null) {
      window.clearTimeout(quizTimerRef.current);
      quizTimerRef.current = null;
    }
    setFeedbackNotes({});
    setQuiz(INITIAL_QUIZ);
    lastPressedNoteRef.current = null;
    setLesson({
      lessonId,
      stepIndex: 0,
      completed: false,
      feedbackText: '',
      feedbackTone: 'neutral',
      matchedPair: [],
    });
  }, []);

  const handleResetLesson = useCallback(() => {
    setFeedbackNotes({});
    lastPressedNoteRef.current = null;
    setLesson((prev) => ({
      ...prev,
      stepIndex: 0,
      completed: false,
      feedbackText: '',
      feedbackTone: 'neutral',
      matchedPair: [],
    }));
  }, []);

  const handleNextLesson = useCallback(() => {
    const order: TheoryLessonId[] = [
      'tones-semitones',
      'basic-intervals',
      'c-major-scale',
      'first-chord',
    ];
    const currentIdx = order.indexOf(lessonRef.current.lessonId);
    const nextId =
      currentIdx >= 0 && currentIdx < order.length - 1
        ? order[currentIdx + 1]
        : 'tones-semitones';
    handleSelectLesson(nextId);
  }, [handleSelectLesson]);

  // Keep MIDI listener cleanly attached if browser supports Web MIDI API
  useEffect(() => {
    return attachMidiListener({
      onNoteOn: (midi) => {
        const mapped = mapMidiToPianoNote(midi);
        const exactFreq = 440 * Math.pow(2, (midi - 69) / 12);
        handleNoteStart(mapped, exactFreq);
      },
      onNoteOff: (midi) => {
        const mapped = mapMidiToPianoNote(midi);
        handleNoteStop(mapped);
      },
      onConnectionChange: (count) => {
        setMidiCount(count);
      },
    });
  }, [handleNoteStart, handleNoteStop]);

  // Cleanup professor timers on unmount
  useEffect(() => {
    return () => {
      if (quizTimerRef.current !== null) window.clearTimeout(quizTimerRef.current);
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    };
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

  // Compute piano guidance notes and live staff props
  const guidedNotes = new Set<string>();
  if (!quiz.active && !lesson.completed) {
    if (lesson.lessonId === 'basic-intervals') {
      if (lesson.stepIndex === 0) {
        guidedNotes.add('C4');
        guidedNotes.add('E4');
      } else if (lesson.stepIndex === 1) {
        guidedNotes.add('C4');
        guidedNotes.add('G4');
      }
    } else if (lesson.lessonId === 'c-major-scale') {
      const targetId = C_MAJOR_SCALE_SEQUENCE[lesson.stepIndex];
      if (targetId) guidedNotes.add(targetId);
    } else if (lesson.lessonId === 'first-chord') {
      guidedNotes.add('C4');
      guidedNotes.add('E4');
      guidedNotes.add('G4');
    }
  }

  let staffNotes: PianoNote[] = lastDisplayedNotes;
  let staffTone: StaffNoteTone = 'live';
  if (quiz.active && quiz.targetNote) {
    staffNotes = [quiz.targetNote];
    staffTone =
      quiz.status === 'correct'
        ? 'correct'
        : quiz.status === 'wrong'
          ? 'wrong'
          : 'target';
  } else if (lesson.lessonId !== 'none' && lesson.completed && lastDisplayedNotes.length > 0) {
    staffTone = 'correct';
  }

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
              href="#profesor"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Profesor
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

      {/* Main Studio Rack */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-4">
        <PianoKeyboard
          selectedScale={selectedScale}
          onScaleChange={setSelectedScale}
          activeNotes={activeNotes}
          guidedNotes={guidedNotes}
          feedbackNotes={feedbackNotes}
          onNoteStart={handleNoteStart}
          onNoteStop={handleNoteStop}
        />

        <MusicProfessor
          staffNotes={staffNotes}
          staffTone={staffTone}
          quiz={quiz}
          lesson={lesson}
          activeNotes={activeNotes}
          midiCount={midiCount}
          onToggleQuiz={handleToggleQuiz}
          onSkipQuizNote={handleSkipQuizNote}
          onSelectLesson={handleSelectLesson}
          onResetLesson={handleResetLesson}
          onNextLesson={handleNextLesson}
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
