import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { audioEngine } from './audio/audioEngine';
import { attachMidiListener } from './audio/midiController';
import {
  C_MAJOR_SCALE_SEQUENCE,
  CONSONANCE_STEPS,
  DRUM_TRACKS,
  EAR_INTERVALS,
  INTERVALS_STEPS,
  KEY_CODE_TO_NOTE,
  LESSON_ORDER,
  MAJOR_MINOR_STEPS,
  OCTAVE_STEPS,
  PIANO_NOTES,
  PROGRESSION_STEPS,
  QUIZ_NATURAL_NOTES,
  STEP_COUNT,
  TONES_SEMITONES_STEPS,
  createEmptyPattern,
  createInitialPattern,
  getStaffPosition,
  type DrumPattern,
  type DrumTrackId,
  type MultiNoteStepDef,
  type PianoNote,
  type ScaleId,
  type TheoryLessonId,
  type WaveformType,
} from './audio/musicTheory';
import { DrumSequencer } from './components/DrumSequencer';
import {
  MusicProfessor,
  type DirectionChallengeState,
  type DirectionDifficulty,
  type DirectionErrorRecord,
  type EarChallengeState,
  type LessonState,
  type MaestroMode,
  type QuizState,
  type StepChallengeState,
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
  targetNote: null,
  status: 'waiting',
  score: 0,
  streak: 0,
  feedbackText: '',
};

const INITIAL_LESSON: LessonState = {
  lessonId: 'c-major-scale',
  stepIndex: 0,
  completed: false,
  feedbackText: '',
  feedbackTone: 'neutral',
};

const INITIAL_EAR_CHALLENGE: EarChallengeState = {
  notes: [],
  interval: null,
  status: 'waiting',
  score: 0,
  streak: 0,
  feedbackText: '',
};

const INITIAL_STEP_CHALLENGE: StepChallengeState = {
  notes: [],
  semitones: null,
  status: 'waiting',
  score: 0,
  streak: 0,
  feedbackText: '',
};

function generateStepRound(): { notes: PianoNote[]; semitones: 1 | 2 } {
  const semitones: 1 | 2 = Math.random() < 0.5 ? 1 : 2;
  const maxRootMidi = 83 - semitones; // Stay within C4 (60) to B5 (83)
  const rootMidi = 60 + Math.floor(Math.random() * (maxRootMidi - 60 + 1));
  const note1 = NOTE_BY_MIDI.get(rootMidi) ?? PIANO_NOTES[0];
  const note2 = NOTE_BY_MIDI.get(rootMidi + semitones) ?? PIANO_NOTES[semitones];
  return { notes: [note1, note2], semitones };
}

const DIRECTION_ERRORS_STORAGE_KEY = 'synthlab_direction_errors_v1';

function loadDirectionErrors(): DirectionErrorRecord[] {
  try {
    const raw = window.localStorage.getItem(DIRECTION_ERRORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DirectionErrorRecord[]) : [];
  } catch {
    return [];
  }
}

const INITIAL_DIRECTION_CHALLENGE: DirectionChallengeState = {
  notes: [],
  direction: null,
  difficulty: 'easy',
  status: 'waiting',
  score: 0,
  attempts: 0,
  streak: 0,
  feedbackText: '',
  errorLog: [],
};

function generateDirectionRound(difficulty: DirectionDifficulty): {
  notes: PianoNote[];
  direction: 'higher' | 'lower';
} {
  let minDist = 7;
  let maxDist = 18;
  if (difficulty === 'medium') {
    minDist = 2;
    maxDist = 5;
  } else if (difficulty === 'hard') {
    minDist = 1;
    maxDist = 1;
  }

  const distance = minDist + Math.floor(Math.random() * (maxDist - minDist + 1));
  const direction: 'higher' | 'lower' = Math.random() < 0.5 ? 'higher' : 'lower';

  let midi1: number;
  let midi2: number;
  if (direction === 'higher') {
    const maxStart = 83 - distance;
    midi1 = 60 + Math.floor(Math.random() * (maxStart - 60 + 1));
    midi2 = midi1 + distance;
  } else {
    const minStart = 60 + distance;
    midi1 = minStart + Math.floor(Math.random() * (83 - minStart + 1));
    midi2 = midi1 - distance;
  }

  const note1 = NOTE_BY_MIDI.get(midi1) ?? PIANO_NOTES[0];
  const note2 = NOTE_BY_MIDI.get(midi2) ?? PIANO_NOTES[12];
  return {
    notes: [note1, note2],
    direction,
  };
}

function getMultiNoteSteps(lessonId: TheoryLessonId): MultiNoteStepDef[] | null {
  switch (lessonId) {
    case 'consonance-dissonance':
      return CONSONANCE_STEPS;
    case 'major-vs-minor':
      return MAJOR_MINOR_STEPS;
    case 'the-octave':
      return OCTAVE_STEPS;
    case 'first-progression':
      return PROGRESSION_STEPS;
    default:
      return null;
  }
}

function generateEarRound(excludeIntervalId?: string): {
  notes: PianoNote[];
  interval: (typeof EAR_INTERVALS)[number];
} {
  const candidates = excludeIntervalId
    ? EAR_INTERVALS.filter((item) => item.id !== excludeIntervalId)
    : EAR_INTERVALS;
  const interval = candidates[Math.floor(Math.random() * candidates.length)];
  const maxRootMidi = 83 - interval.semitones;
  const rootMidi = 60 + Math.floor(Math.random() * Math.max(1, maxRootMidi - 60 + 1));
  const note1 = NOTE_BY_MIDI.get(rootMidi) ?? PIANO_NOTES[0];
  const note2 = NOTE_BY_MIDI.get(rootMidi + interval.semitones) ?? PIANO_NOTES[12];
  return { notes: [note1, note2], interval };
}

function pickRandomQuizNote(excludeId?: string): PianoNote {
  const candidates = excludeId
    ? QUIZ_NATURAL_NOTES.filter((note) => note.id !== excludeId)
    : QUIZ_NATURAL_NOTES;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function mapMidiToPianoNote(midi: number): PianoNote {
  const direct = NOTE_BY_MIDI.get(midi);
  if (direct) return direct;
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

  // Audio reset feedback
  const [audioResetNotice, setAudioResetNotice] = useState<boolean>(false);

  // Modo Maestro de Música state
  const [maestroMode, setMaestroMode] = useState<MaestroMode>('staff');
  const [lastDisplayedNotes, setLastDisplayedNotes] = useState<PianoNote[]>([]);
  const [quiz, setQuiz] = useState<QuizState>(INITIAL_QUIZ);
  const [lesson, setLesson] = useState<LessonState>(INITIAL_LESSON);
  const [earChallenge, setEarChallenge] = useState<EarChallengeState>(INITIAL_EAR_CHALLENGE);
  const [stepChallenge, setStepChallenge] = useState<StepChallengeState>(INITIAL_STEP_CHALLENGE);
  const [directionChallenge, setDirectionChallenge] = useState<DirectionChallengeState>(() => ({
    ...INITIAL_DIRECTION_CHALLENGE,
    errorLog: loadDirectionErrors(),
  }));
  const [feedbackNotes, setFeedbackNotes] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [midiCount, setMidiCount] = useState<number>(0);

  // Mutable refs for real-time audio scheduling & callbacks
  const waveformRef = useRef<WaveformType>(waveform);
  const attackRef = useRef<number>(attack);
  const releaseRef = useRef<number>(release);
  const patternRef = useRef<DrumPattern>(pattern);
  const bpmRef = useRef<number>(bpm);
  const activeNotesRef = useRef<Set<string>>(activeNotes);
  const maestroModeRef = useRef<MaestroMode>(maestroMode);
  const quizRef = useRef<QuizState>(quiz);
  const lessonRef = useRef<LessonState>(lesson);
  const earChallengeRef = useRef<EarChallengeState>(earChallenge);
  const stepChallengeRef = useRef<StepChallengeState>(stepChallenge);
  const directionChallengeRef = useRef<DirectionChallengeState>(directionChallenge);

  const quizTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const audioResetTimerRef = useRef<number | null>(null);

  const nextNoteTimeRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);
  const schedulerTimerRef = useRef<number | null>(null);
  const uiTimersRef = useRef<number[]>([]);
  const pressedKeyCodesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeNotesRef.current = activeNotes;
  }, [activeNotes]);

  useEffect(() => {
    maestroModeRef.current = maestroMode;
  }, [maestroMode]);

  useEffect(() => {
    quizRef.current = quiz;
  }, [quiz]);

  useEffect(() => {
    lessonRef.current = lesson;
  }, [lesson]);

  useEffect(() => {
    earChallengeRef.current = earChallenge;
  }, [earChallenge]);

  useEffect(() => {
    stepChallengeRef.current = stepChallenge;
  }, [stepChallenge]);

  useEffect(() => {
    directionChallengeRef.current = directionChallenge;
  }, [directionChallenge]);

  useEffect(() => {
    try {
      if (directionChallenge.errorLog.length === 0) {
        window.localStorage.removeItem(DIRECTION_ERRORS_STORAGE_KEY);
      } else {
        window.localStorage.setItem(
          DIRECTION_ERRORS_STORAGE_KEY,
          JSON.stringify(directionChallenge.errorLog)
        );
      }
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }, [directionChallenge.errorLog]);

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

  const flashKeyFeedback = useCallback(
    (noteMap: Record<string, 'correct' | 'wrong'>, durationMs = 700) => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      setFeedbackNotes(noteMap);
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedbackNotes({});
        feedbackTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const evaluateMaestroOnNoteOn = useCallback(
    (note: PianoNote, nextActiveIds: Set<string>) => {
      const mode = maestroModeRef.current;

      // Mode 2: Entrenador de Lectura (Quiz Do4 – Sol5)
      if (mode === 'quiz') {
        const currentQuiz = quizRef.current;
        if (!currentQuiz.targetNote || currentQuiz.status === 'correct') return;

        const target = currentQuiz.targetNote;
        if (note.id === target.id) {
          const info = getStaffPosition(target);
          flashKeyFeedback({ [note.id]: 'correct' }, 950);
          audioEngine.playSuccessChord();

          setQuiz((prev) => ({
            ...prev,
            status: 'correct',
            score: prev.score + 1,
            streak: prev.streak + 1,
            feedbackText: `¡Correcto! Era ${info.bilingualLabel}.`,
          }));

          if (quizTimerRef.current !== null) {
            window.clearTimeout(quizTimerRef.current);
          }
          quizTimerRef.current = window.setTimeout(() => {
            setQuiz((prev) => {
              if (maestroModeRef.current !== 'quiz') return prev;
              return {
                ...prev,
                targetNote: pickRandomQuizNote(target.id),
                status: 'waiting',
                feedbackText: '',
              };
            });
            quizTimerRef.current = null;
          }, 1150);
        } else {
          const hint = getStaffPosition(target).positionHint;
          flashKeyFeedback({ [note.id]: 'wrong' }, 1100);
          setQuiz((prev) => ({
            ...prev,
            status: 'wrong',
            streak: 0,
            feedbackText: hint,
          }));
        }
        return;
      }

      // Mode 3: Lecciones Guiadas Paso a Paso
      if (mode === 'lessons') {
        const currentLesson = lessonRef.current;
        if (currentLesson.completed) return;

        if (currentLesson.lessonId === 'c-major-scale') {
          const expectedId = C_MAJOR_SCALE_SEQUENCE[currentLesson.stepIndex];
          if (note.id === expectedId) {
            flashKeyFeedback({ [note.id]: 'correct' }, 550);
            const nextIdx = currentLesson.stepIndex + 1;
            if (nextIdx >= C_MAJOR_SCALE_SEQUENCE.length) {
              audioEngine.playSuccessChord();
              setLesson((prev) => ({
                ...prev,
                stepIndex: nextIdx,
                completed: true,
                feedbackTone: 'success',
                feedbackText: '¡Excelente! Completaste la escala de Do Mayor de Do4 a Do5.',
              }));
            } else {
              const nextNote = NOTE_BY_ID.get(C_MAJOR_SCALE_SEQUENCE[nextIdx]);
              setLesson((prev) => ({
                ...prev,
                stepIndex: nextIdx,
                feedbackTone: 'success',
                feedbackText: `¡Bien! Ahora presiona ${nextNote?.spanishName ?? ''}.`,
              }));
            }
          } else {
            flashKeyFeedback({ [note.id]: 'wrong' }, 500);
            const expectedNote = NOTE_BY_ID.get(expectedId);
            setLesson((prev) => ({
              ...prev,
              feedbackTone: 'hint',
              feedbackText: `Busca la tecla dorada: ${expectedNote?.spanishName ?? expectedId} (tecla ${expectedNote?.keyLabel ?? ''}).`,
            }));
          }
          return;
        }

        if (
          currentLesson.lessonId === 'tones-semitones' ||
          currentLesson.lessonId === 'basic-intervals'
        ) {
          const steps =
            currentLesson.lessonId === 'tones-semitones'
              ? TONES_SEMITONES_STEPS
              : INTERVALS_STEPS;
          const step = steps[currentLesson.stepIndex];
          if (!step) return;

          if (note.id === step.noteId) {
            flashKeyFeedback({ [note.id]: 'correct' }, 650);
            const nextIdx = currentLesson.stepIndex + 1;
            if (nextIdx >= steps.length) {
              audioEngine.playSuccessChord();
              setLesson((prev) => ({
                ...prev,
                stepIndex: nextIdx,
                completed: true,
                feedbackTone: 'success',
                feedbackText: step.successNote,
              }));
            } else {
              setLesson((prev) => ({
                ...prev,
                stepIndex: nextIdx,
                feedbackTone: 'success',
                feedbackText: step.successNote,
              }));
            }
          } else {
            flashKeyFeedback({ [note.id]: 'wrong' }, 500);
            const expectedNote = NOTE_BY_ID.get(step.noteId);
            setLesson((prev) => ({
              ...prev,
              feedbackTone: 'hint',
              feedbackText: `Toca la tecla dorada: ${step.label} (tecla ${expectedNote?.keyLabel ?? ''}).`,
            }));
          }
          return;
        }

        if (currentLesson.lessonId === 'first-chord') {
          const hasDo = nextActiveIds.has('C4') || nextActiveIds.has('C5');
          const hasMi = nextActiveIds.has('E4') || nextActiveIds.has('E5');
          const hasSol = nextActiveIds.has('G4') || nextActiveIds.has('G5');

          if (hasDo && hasMi && hasSol) {
            audioEngine.playSuccessChord();
            flashKeyFeedback(
              {
                C4: 'correct',
                E4: 'correct',
                G4: 'correct',
                C5: 'correct',
                E5: 'correct',
                G5: 'correct',
              },
              1400
            );
            setLesson((prev) => ({
              ...prev,
              completed: true,
              feedbackTone: 'success',
              feedbackText: '¡Celebración! Formaste tu primer acorde de Do Mayor (Do · Mi · Sol) al mismo tiempo.',
            }));
          }
          return;
        }

        // Lessons 5, 6, 7, 8: simultaneous intervals & chords
        const multiSteps = getMultiNoteSteps(currentLesson.lessonId);
        if (multiSteps) {
          const step = multiSteps[currentLesson.stepIndex];
          if (!step) return;

          const allHeld = step.noteIds.every((id) => nextActiveIds.has(id));
          if (allHeld) {
            const flashMap: Record<string, 'correct' | 'wrong'> = {};
            for (const id of step.noteIds) {
              flashMap[id] = 'correct';
            }
            flashKeyFeedback(flashMap, 1000);

            const nextIdx = currentLesson.stepIndex + 1;
            if (nextIdx >= multiSteps.length) {
              audioEngine.playSuccessChord();
              setLesson((prev) => ({
                ...prev,
                stepIndex: nextIdx,
                completed: true,
                feedbackTone: 'success',
                feedbackText: step.successNote,
              }));
            } else {
              setLesson((prev) => ({
                ...prev,
                stepIndex: nextIdx,
                feedbackTone: 'success',
                feedbackText: step.successNote,
              }));
            }
          }
        }
      }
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

      evaluateMaestroOnNoteOn(note, nextSet);
    },
    [evaluateMaestroOnNoteOn]
  );

  const handleNoteStop = useCallback((note: PianoNote) => {
    audioEngine.noteOff(note.id, releaseRef.current);
    const nextSet = new Set(activeNotesRef.current);
    if (!nextSet.has(note.id)) return;
    nextSet.delete(note.id);
    activeNotesRef.current = nextSet;
    setActiveNotes(nextSet);
  }, []);

  // Top "Reiniciar Audio" button handler
  const handleResetAudio = useCallback(() => {
    void audioEngine.resetAudio();
    setAudioResetNotice(true);
    if (audioResetTimerRef.current !== null) {
      window.clearTimeout(audioResetTimerRef.current);
    }
    audioResetTimerRef.current = window.setTimeout(() => {
      setAudioResetNotice(false);
      audioResetTimerRef.current = null;
    }, 1800);
  }, []);

  // Maestro tabs & lesson controls
  const startNewEarRound = useCallback((excludeIntervalId?: string) => {
    const round = generateEarRound(excludeIntervalId);
    setEarChallenge((prev) => ({
      ...prev,
      notes: round.notes,
      interval: round.interval,
      status: 'waiting',
      feedbackText: '',
    }));
    audioEngine.playInterval(round.notes[0].frequency, round.notes[1].frequency);
  }, []);

  const startNewStepRound = useCallback(() => {
    const round = generateStepRound();
    setStepChallenge((prev) => ({
      ...prev,
      notes: round.notes,
      semitones: round.semitones,
      status: 'waiting',
      feedbackText: '',
    }));
    audioEngine.playSequentialInterval(round.notes[0].frequency, round.notes[1].frequency);
  }, []);

  const startNewDirectionRound = useCallback((overrideDifficulty?: DirectionDifficulty) => {
    const difficulty = overrideDifficulty ?? directionChallengeRef.current.difficulty;
    const round = generateDirectionRound(difficulty);
    setDirectionChallenge((prev) => ({
      ...prev,
      difficulty,
      notes: round.notes,
      direction: round.direction,
      status: 'waiting',
      feedbackText: '',
    }));
    audioEngine.playSequentialInterval(round.notes[0].frequency, round.notes[1].frequency);
  }, []);

  const handleMaestroModeChange = useCallback(
    (nextMode: MaestroMode) => {
      if (quizTimerRef.current !== null) {
        window.clearTimeout(quizTimerRef.current);
        quizTimerRef.current = null;
      }
      setFeedbackNotes({});
      setMaestroMode(nextMode);

      if (nextMode === 'quiz') {
        setQuiz((prev) => ({
          ...prev,
          targetNote: prev.targetNote ?? pickRandomQuizNote(),
          status: 'waiting',
          feedbackText: '',
        }));
      } else if (nextMode === 'lessons' && lessonRef.current.lessonId === 'ear-challenge') {
        startNewEarRound();
      } else if (nextMode === 'lessons' && lessonRef.current.lessonId === 'ear-step-challenge') {
        startNewStepRound();
      } else if (
        nextMode === 'lessons' &&
        lessonRef.current.lessonId === 'ear-direction-challenge'
      ) {
        startNewDirectionRound();
      }
    },
    [startNewEarRound, startNewStepRound, startNewDirectionRound]
  );

  const handleSkipQuizNote = useCallback(() => {
    if (quizTimerRef.current !== null) {
      window.clearTimeout(quizTimerRef.current);
      quizTimerRef.current = null;
    }
    setFeedbackNotes({});
    setQuiz((prev) => ({
      ...prev,
      targetNote: pickRandomQuizNote(prev.targetNote?.id),
      status: 'waiting',
      feedbackText: '',
    }));
  }, []);

  const handleSelectLesson = useCallback(
    (lessonId: TheoryLessonId) => {
      setFeedbackNotes({});
      setLesson({
        lessonId,
        stepIndex: 0,
        completed: false,
        feedbackText: '',
        feedbackTone: 'neutral',
      });
      if (lessonId === 'ear-challenge') {
        startNewEarRound();
      } else if (lessonId === 'ear-step-challenge') {
        startNewStepRound();
      } else if (lessonId === 'ear-direction-challenge') {
        startNewDirectionRound();
      }
    },
    [startNewEarRound, startNewStepRound, startNewDirectionRound]
  );

  const handleResetLesson = useCallback(() => {
    setFeedbackNotes({});
    setLesson((prev) => ({
      ...prev,
      stepIndex: 0,
      completed: false,
      feedbackText: '',
      feedbackTone: 'neutral',
    }));
  }, []);

  const handleNextLesson = useCallback(() => {
    const currentIdx = LESSON_ORDER.indexOf(lessonRef.current.lessonId);
    const nextId =
      currentIdx >= 0 && currentIdx < LESSON_ORDER.length - 1
        ? LESSON_ORDER[currentIdx + 1]
        : LESSON_ORDER[0];
    handleSelectLesson(nextId);
  }, [handleSelectLesson]);

  const handleReplayEarInterval = useCallback(() => {
    const current = earChallengeRef.current;
    if (current.notes.length === 2) {
      audioEngine.playInterval(current.notes[0].frequency, current.notes[1].frequency);
    } else {
      startNewEarRound();
    }
  }, [startNewEarRound]);

  const handleAnswerEarChallenge = useCallback(
    (choice: 'consonant' | 'dissonant') => {
      const current = earChallengeRef.current;
      if (!current.interval || current.notes.length !== 2 || current.status !== 'waiting') {
        return;
      }

      const [n1, n2] = current.notes;
      const isCorrect = current.interval.kind === choice;
      const pairText = `${n1.spanishName} + ${n2.spanishName}`;

      if (isCorrect) {
        audioEngine.playSuccessChord();
        flashKeyFeedback({ [n1.id]: 'correct', [n2.id]: 'correct' }, 1100);
        setEarChallenge((prev) => ({
          ...prev,
          status: 'correct',
          score: prev.score + 1,
          streak: prev.streak + 1,
          feedbackText: `¡Correcto! Era ${current.interval!.name} (${pairText}): ${current.interval!.description}`,
        }));
      } else {
        flashKeyFeedback({ [n1.id]: 'wrong', [n2.id]: 'wrong' }, 1100);
        setEarChallenge((prev) => ({
          ...prev,
          status: 'wrong',
          streak: 0,
          feedbackText: `Era ${current.interval!.name} (${pairText}), ${
            current.interval!.kind === 'consonant' ? 'consonante' : 'disonante'
          }. ${current.interval!.description}`,
        }));
      }
    },
    [flashKeyFeedback]
  );

  const handleNextEarChallenge = useCallback(() => {
    setFeedbackNotes({});
    startNewEarRound(earChallengeRef.current.interval?.id);
  }, [startNewEarRound]);

  const handleReplayStepInterval = useCallback(() => {
    const current = stepChallengeRef.current;
    if (current.notes.length === 2) {
      audioEngine.playSequentialInterval(current.notes[0].frequency, current.notes[1].frequency);
    } else {
      startNewStepRound();
    }
  }, [startNewStepRound]);

  const handleAnswerStepChallenge = useCallback(
    (choice: 1 | 2) => {
      const current = stepChallengeRef.current;
      if (!current.semitones || current.notes.length !== 2 || current.status !== 'waiting') {
        return;
      }

      const [n1, n2] = current.notes;
      const isCorrect = current.semitones === choice;
      const pairText = `${n1.spanishName} → ${n2.spanishName}`;
      const intervalName =
        current.semitones === 1
          ? 'un semitono (teclas contiguas)'
          : 'un tono completo (2 semitonos, 1 tecla en medio)';

      if (isCorrect) {
        audioEngine.playSuccessChord();
        flashKeyFeedback({ [n1.id]: 'correct', [n2.id]: 'correct' }, 1100);
        setStepChallenge((prev) => ({
          ...prev,
          status: 'correct',
          score: prev.score + 1,
          streak: prev.streak + 1,
          feedbackText: `¡Correcto! De ${pairText} subió ${intervalName}.`,
        }));
      } else {
        flashKeyFeedback({ [n1.id]: 'wrong', [n2.id]: 'wrong' }, 1100);
        setStepChallenge((prev) => ({
          ...prev,
          status: 'wrong',
          streak: 0,
          feedbackText: `De ${pairText} en realidad subió ${intervalName}.`,
        }));
      }
    },
    [flashKeyFeedback]
  );

  const handleNextStepChallenge = useCallback(() => {
    setFeedbackNotes({});
    startNewStepRound();
  }, [startNewStepRound]);

  const handleReplayDirectionInterval = useCallback(() => {
    const current = directionChallengeRef.current;
    if (current.notes.length === 2) {
      audioEngine.playSequentialInterval(current.notes[0].frequency, current.notes[1].frequency);
    } else {
      startNewDirectionRound();
    }
  }, [startNewDirectionRound]);

  const handleAnswerDirectionChallenge = useCallback(
    (choice: 'higher' | 'lower') => {
      const current = directionChallengeRef.current;
      if (!current.direction || current.notes.length !== 2 || current.status !== 'waiting') {
        return;
      }

      const [n1, n2] = current.notes;
      const isCorrect = current.direction === choice;
      const pairText = `${n1.spanishName} → ${n2.spanishName}`;
      const directionLabel = current.direction === 'higher' ? 'más alta (↑)' : 'más baja (↓)';
      const semitoneDiff = Math.abs(n2.midi - n1.midi);

      if (isCorrect) {
        audioEngine.playSuccessChord();
        flashKeyFeedback({ [n1.id]: 'correct', [n2.id]: 'correct' }, 1100);
        setDirectionChallenge((prev) => ({
          ...prev,
          status: 'correct',
          score: prev.score + 1,
          attempts: prev.attempts + 1,
          streak: prev.streak + 1,
          feedbackText: `¡Correcto! En ${pairText}, la segunda nota es ${directionLabel} (${semitoneDiff} semitono${semitoneDiff === 1 ? '' : 's'}).`,
        }));
      } else {
        flashKeyFeedback({ [n1.id]: 'wrong', [n2.id]: 'wrong' }, 1100);
        const errorRecord: DirectionErrorRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          note1Id: n1.id,
          note2Id: n2.id,
          note1Name: n1.spanishName,
          note2Name: n2.spanishName,
          freq1: n1.frequency,
          freq2: n2.frequency,
          semitones: semitoneDiff,
          direction: current.direction,
          difficulty: current.difficulty,
          timestamp: Date.now(),
        };
        setDirectionChallenge((prev) => ({
          ...prev,
          status: 'wrong',
          attempts: prev.attempts + 1,
          streak: 0,
          feedbackText: `En ${pairText}, la segunda nota era ${directionLabel} (${semitoneDiff} semitono${semitoneDiff === 1 ? '' : 's'}). Frecuencias: ${n1.spanishName} = ${n1.frequency.toFixed(1)} Hz · ${n2.spanishName} = ${n2.frequency.toFixed(1)} Hz.`,
          errorLog: [errorRecord, ...prev.errorLog],
        }));
      }
    },
    [flashKeyFeedback]
  );

  const handleNextDirectionChallenge = useCallback(() => {
    setFeedbackNotes({});
    startNewDirectionRound();
  }, [startNewDirectionRound]);

  const handleDirectionDifficultyChange = useCallback(
    (difficulty: DirectionDifficulty) => {
      setFeedbackNotes({});
      startNewDirectionRound(difficulty);
    },
    [startNewDirectionRound]
  );

  const handleClearDirectionErrors = useCallback(() => {
    setDirectionChallenge((prev) => ({
      ...prev,
      errorLog: [],
    }));
  }, []);

  // Web MIDI listener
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

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (quizTimerRef.current !== null) window.clearTimeout(quizTimerRef.current);
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      if (audioResetTimerRef.current !== null) window.clearTimeout(audioResetTimerRef.current);
    };
  }, []);

  // Sequencer handlers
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
        const secondsPerStep = secondsPerBeat * 0.25;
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

  // Computer keyboard playback (Z–M, Q–U, plus Space for Play/Stop)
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
      activeNotesRef.current = new Set();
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

  // Compute gold guidance keys for Quiz hints & Lessons 1–8
  const guidedNotes = new Set<string>();
  if (maestroMode === 'quiz' && quiz.status === 'wrong' && quiz.targetNote) {
    guidedNotes.add(quiz.targetNote.id);
  } else if (maestroMode === 'lessons' && !lesson.completed) {
    if (lesson.lessonId === 'c-major-scale') {
      const targetId = C_MAJOR_SCALE_SEQUENCE[lesson.stepIndex];
      if (targetId) guidedNotes.add(targetId);
    } else if (lesson.lessonId === 'tones-semitones') {
      const step = TONES_SEMITONES_STEPS[lesson.stepIndex];
      if (step) guidedNotes.add(step.noteId);
    } else if (lesson.lessonId === 'basic-intervals') {
      const step = INTERVALS_STEPS[lesson.stepIndex];
      if (step) guidedNotes.add(step.noteId);
    } else if (lesson.lessonId === 'first-chord') {
      guidedNotes.add('C4');
      guidedNotes.add('E4');
      guidedNotes.add('G4');
    } else {
      const multiSteps = getMultiNoteSteps(lesson.lessonId);
      const step = multiSteps?.[lesson.stepIndex];
      if (step) {
        for (const id of step.noteIds) {
          guidedNotes.add(id);
        }
      }
    }
  }

  let staffNotes: PianoNote[] = lastDisplayedNotes;
  let staffTone: StaffNoteTone = 'live';
  if (maestroMode === 'quiz' && quiz.targetNote) {
    staffNotes = [quiz.targetNote];
    staffTone =
      quiz.status === 'correct'
        ? 'correct'
        : quiz.status === 'wrong'
          ? 'wrong'
          : 'target';
  } else if (maestroMode === 'lessons' && lesson.lessonId === 'ear-challenge') {
    if (earChallenge.status === 'waiting') {
      staffNotes = [];
      staffTone = 'live';
    } else {
      staffNotes = earChallenge.notes;
      staffTone = earChallenge.status === 'correct' ? 'correct' : 'wrong';
    }
  } else if (maestroMode === 'lessons' && lesson.lessonId === 'ear-step-challenge') {
    if (stepChallenge.status === 'waiting') {
      staffNotes = [];
      staffTone = 'live';
    } else {
      staffNotes = stepChallenge.notes;
      staffTone = stepChallenge.status === 'correct' ? 'correct' : 'wrong';
    }
  } else if (maestroMode === 'lessons' && lesson.lessonId === 'ear-direction-challenge') {
    if (directionChallenge.status === 'waiting') {
      staffNotes = [];
      staffTone = 'live';
    } else {
      staffNotes = directionChallenge.notes;
      staffTone = directionChallenge.status === 'correct' ? 'correct' : 'wrong';
    }
  } else if (maestroMode === 'lessons' && lesson.completed && lastDisplayedNotes.length > 0) {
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
              href="#maestro"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Maestro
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
            onClick={handleResetAudio}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              audioResetNotice
                ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-200 shadow-[0_0_14px_rgba(52,211,153,0.28)]'
                : 'bg-[#121824] border-slate-700/80 text-slate-100 hover:border-cyan-400/70 hover:text-cyan-200'
            }`}
          >
            <Volume2
              className={`w-3.5 h-3.5 ${audioResetNotice ? 'text-emerald-300' : 'text-cyan-400'}`}
              aria-hidden="true"
            />
            <span>{audioResetNotice ? 'Audio activo' : 'Reiniciar Audio'}</span>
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
          mode={maestroMode}
          onModeChange={handleMaestroModeChange}
          staffNotes={staffNotes}
          staffTone={staffTone}
          quiz={quiz}
          lesson={lesson}
          earChallenge={earChallenge}
          stepChallenge={stepChallenge}
          directionChallenge={directionChallenge}
          activeNotes={activeNotes}
          midiCount={midiCount}
          onSkipQuizNote={handleSkipQuizNote}
          onSelectLesson={handleSelectLesson}
          onResetLesson={handleResetLesson}
          onNextLesson={handleNextLesson}
          onReplayEarInterval={handleReplayEarInterval}
          onAnswerEarChallenge={handleAnswerEarChallenge}
          onNextEarChallenge={handleNextEarChallenge}
          onReplayStepInterval={handleReplayStepInterval}
          onAnswerStepChallenge={handleAnswerStepChallenge}
          onNextStepChallenge={handleNextStepChallenge}
          onReplayDirectionInterval={handleReplayDirectionInterval}
          onAnswerDirectionChallenge={handleAnswerDirectionChallenge}
          onNextDirectionChallenge={handleNextDirectionChallenge}
          onDirectionDifficultyChange={handleDirectionDifficultyChange}
          onClearDirectionErrors={handleClearDirectionErrors}
        />

        <SynthesisPanel
          waveform={waveform}
          onWaveformChange={setWaveform}
          attack={attack}
          onAttackChange={setAttack}
          release={release}
          onReleaseChange={setRelease}
          oscilloscopeDisabled={
            maestroMode === 'lessons' &&
            lesson.lessonId === 'ear-direction-challenge' &&
            directionChallenge.status === 'waiting'
          }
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
