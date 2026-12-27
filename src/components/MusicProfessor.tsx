import React from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  Music,
  RotateCcw,
  Trash2,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  C_MAJOR_SCALE_SEQUENCE,
  CONSONANCE_STEPS,
  INTERVALS_STEPS,
  MAJOR_MINOR_STEPS,
  OCTAVE_STEPS,
  PROGRESSION_STEPS,
  THEORY_LESSONS,
  TONES_SEMITONES_STEPS,
  type EarIntervalDef,
  type MultiNoteStepDef,
  type PianoNote,
  type TheoryLessonId,
} from '../audio/musicTheory';
import { MusicStaff, type StaffNoteTone } from './MusicStaff';

export type MaestroMode = 'staff' | 'quiz' | 'lessons';

export interface QuizState {
  targetNote: PianoNote | null;
  status: 'waiting' | 'correct' | 'wrong';
  score: number;
  streak: number;
  feedbackText: string;
}

export interface LessonState {
  lessonId: TheoryLessonId;
  stepIndex: number;
  completed: boolean;
  feedbackText: string;
  feedbackTone: 'neutral' | 'success' | 'hint';
}

export interface EarChallengeState {
  notes: PianoNote[];
  interval: EarIntervalDef | null;
  status: 'waiting' | 'correct' | 'wrong';
  score: number;
  streak: number;
  feedbackText: string;
}

export interface StepChallengeState {
  notes: PianoNote[];
  semitones: 1 | 2 | null;
  status: 'waiting' | 'correct' | 'wrong';
  score: number;
  streak: number;
  feedbackText: string;
}

export type DirectionDifficulty = 'easy' | 'medium' | 'hard';

export interface DirectionErrorRecord {
  id: string;
  note1Id: string;
  note2Id: string;
  note1Name: string;
  note2Name: string;
  freq1: number;
  freq2: number;
  semitones: number;
  direction: 'higher' | 'lower';
  difficulty: DirectionDifficulty;
  timestamp: number;
}

export interface DirectionChallengeState {
  notes: PianoNote[];
  direction: 'higher' | 'lower' | null;
  difficulty: DirectionDifficulty;
  status: 'waiting' | 'correct' | 'wrong';
  score: number;
  attempts: number;
  streak: number;
  feedbackText: string;
  errorLog: DirectionErrorRecord[];
}

interface MusicProfessorProps {
  mode: MaestroMode;
  onModeChange: (mode: MaestroMode) => void;
  staffNotes: PianoNote[];
  staffTone: StaffNoteTone;
  quiz: QuizState;
  lesson: LessonState;
  earChallenge: EarChallengeState;
  stepChallenge: StepChallengeState;
  directionChallenge: DirectionChallengeState;
  activeNotes: Set<string>;
  midiCount: number;
  onSkipQuizNote: () => void;
  onSelectLesson: (lessonId: TheoryLessonId) => void;
  onResetLesson: () => void;
  onNextLesson: () => void;
  onReplayEarInterval: () => void;
  onAnswerEarChallenge: (choice: 'consonant' | 'dissonant') => void;
  onNextEarChallenge: () => void;
  onReplayStepInterval: () => void;
  onAnswerStepChallenge: (choice: 1 | 2) => void;
  onNextStepChallenge: () => void;
  onReplayDirectionInterval: () => void;
  onAnswerDirectionChallenge: (choice: 'higher' | 'lower') => void;
  onNextDirectionChallenge: () => void;
  onDirectionDifficultyChange: (difficulty: DirectionDifficulty) => void;
  onClearDirectionErrors: () => void;
}

const SCALE_LABELS = ['Do4', 'Re4', 'Mi4', 'Fa4', 'Sol4', 'La4', 'Si4', 'Do5'];
const CHORD_TARGETS = [
  { id: 'C4', altId: 'C5', label: 'Do' },
  { id: 'E4', altId: 'E5', label: 'Mi' },
  { id: 'G4', altId: 'G5', label: 'Sol' },
];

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

export const MusicProfessor: React.FC<MusicProfessorProps> = ({
  mode,
  onModeChange,
  staffNotes,
  staffTone,
  quiz,
  lesson,
  earChallenge,
  stepChallenge,
  directionChallenge,
  activeNotes,
  midiCount,
  onSkipQuizNote,
  onSelectLesson,
  onResetLesson,
  onNextLesson,
  onReplayEarInterval,
  onAnswerEarChallenge,
  onNextEarChallenge,
  onReplayStepInterval,
  onAnswerStepChallenge,
  onNextStepChallenge,
  onReplayDirectionInterval,
  onAnswerDirectionChallenge,
  onNextDirectionChallenge,
  onDirectionDifficultyChange,
  onClearDirectionErrors,
}) => {
  const [showErrorAnalysis, setShowErrorAnalysis] = React.useState(false);

  const errorAnalysis = React.useMemo(() => {
    const log = directionChallenge.errorLog;
    const bands = [
      { id: 'low', label: 'Graves', rangeLabel: '260–350 Hz (Do4–Fa4)', min: 0, max: 350, count: 0 },
      { id: 'low-mid', label: 'Medios-bajos', rangeLabel: '350–495 Hz (Fa#4–Si4)', min: 350, max: 495, count: 0 },
      { id: 'high-mid', label: 'Medios-altos', rangeLabel: '495–700 Hz (Do5–Fa5)', min: 495, max: 700, count: 0 },
      { id: 'high', label: 'Agudos', rangeLabel: '700–990 Hz (Fa#5–Si5)', min: 700, max: Infinity, count: 0 },
    ];

    const distanceMap = new Map<number, number>();
    const pairMap = new Map<string, { label: string; hzText: string; count: number }>();
    let higherErrors = 0;
    let lowerErrors = 0;

    for (const err of log) {
      const avgFreq = (err.freq1 + err.freq2) / 2;
      const band = bands.find((b) => avgFreq >= b.min && avgFreq < b.max) ?? bands[bands.length - 1];
      band.count += 1;

      distanceMap.set(err.semitones, (distanceMap.get(err.semitones) ?? 0) + 1);

      const pairKey = `${err.note1Id}->${err.note2Id}`;
      const existing = pairMap.get(pairKey);
      if (existing) {
        existing.count += 1;
      } else {
        pairMap.set(pairKey, {
          label: `${err.note1Name} → ${err.note2Name}`,
          hzText: `${err.freq1.toFixed(1)} / ${err.freq2.toFixed(1)} Hz`,
          count: 1,
        });
      }

      if (err.direction === 'higher') higherErrors += 1;
      else lowerErrors += 1;
    }

    const sortedBands = [...bands].sort((a, b) => b.count - a.count);
    const worstBand = log.length > 0 && sortedBands[0].count > 0 ? sortedBands[0] : null;
    const maxBandCount = Math.max(1, ...bands.map((b) => b.count));

    const topDistances = Array.from(distanceMap.entries())
      .map(([semitones, count]) => ({ semitones, count }))
      .sort((a, b) => b.count - a.count || a.semitones - b.semitones)
      .slice(0, 3);

    const topPairs = Array.from(pairMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    return {
      total: log.length,
      bands,
      worstBand,
      maxBandCount,
      topDistances,
      topPairs,
      higherErrors,
      lowerErrors,
    };
  }, [directionChallenge.errorLog]);

  const currentLessonMeta =
    THEORY_LESSONS.find((item) => item.id === lesson.lessonId) ?? THEORY_LESSONS[0];

  const multiNoteSteps = getMultiNoteSteps(lesson.lessonId);
  const currentMultiStep =
    multiNoteSteps && !lesson.completed
      ? multiNoteSteps[lesson.stepIndex] ?? multiNoteSteps[0]
      : null;

  const getLessonContent = (): {
    stepLabel: string;
    prompt: string;
    detail?: string;
  } => {
    switch (lesson.lessonId) {
      case 'c-major-scale':
        if (lesson.completed) {
          return {
            stepLabel: 'Completada',
            prompt: '¡Excelente! Ubicaste el Do Central y completaste toda la escala de Do Mayor.',
          };
        }
        return {
          stepLabel: `Nota ${lesson.stepIndex + 1} de ${C_MAJOR_SCALE_SEQUENCE.length}`,
          prompt: `Toca la tecla dorada: ${SCALE_LABELS[lesson.stepIndex]}.`,
          detail:
            lesson.stepIndex === 0
              ? 'El Do Central (Do4 / C4) está justo a la izquierda del grupo de dos teclas negras.'
              : 'Avanzamos solo con teclas blancas: Tono · Tono · Semitono · Tono · Tono · Tono · Semitono.',
        };

      case 'tones-semitones': {
        if (lesson.completed) {
          return {
            stepLabel: 'Completada',
            prompt:
              '¡Excelente! Ya ves la diferencia entre dos teclas contiguas (semitono) y dos separadas por una negra (tono).',
          };
        }
        const step = TONES_SEMITONES_STEPS[lesson.stepIndex] ?? TONES_SEMITONES_STEPS[0];
        return {
          stepLabel: `Paso ${lesson.stepIndex + 1} de ${TONES_SEMITONES_STEPS.length}`,
          prompt: step.prompt,
          detail: step.detail,
        };
      }

      case 'basic-intervals': {
        if (lesson.completed) {
          return {
            stepLabel: 'Completada',
            prompt: '¡Muy bien! Tocaste y escuchaste una Tercera Mayor y una Quinta Justa desde Do4.',
          };
        }
        const step = INTERVALS_STEPS[lesson.stepIndex] ?? INTERVALS_STEPS[0];
        return {
          stepLabel: `Paso ${lesson.stepIndex + 1} de ${INTERVALS_STEPS.length}`,
          prompt: step.prompt,
          detail: step.detail,
        };
      }

      case 'first-chord':
        if (lesson.completed) {
          return {
            stepLabel: '¡Logrado!',
            prompt: '¡Felicidades! Tocaste tu primer acorde de Do Mayor (Do · Mi · Sol) al mismo tiempo.',
            detail: 'Suena estable, brillante y completo porque combina la fundamental, Tercera Mayor y Quinta Justa.',
          };
        }
        return {
          stepLabel: 'Acorde de Do Mayor',
          prompt: 'Presiona las 3 teclas doradas (Do4, Mi4 y Sol4) al mismo tiempo.',
          detail: 'Puedes pulsarlas con el ratón, con las teclas Z · C · B de la PC o en tu teclado MIDI.',
        };

      case 'consonance-dissonance':
      case 'major-vs-minor':
      case 'the-octave':
      case 'first-progression': {
        if (!multiNoteSteps) return { stepLabel: '', prompt: '' };
        if (lesson.completed) {
          return {
            stepLabel: 'Completada',
            prompt: multiNoteSteps[multiNoteSteps.length - 1].successNote,
          };
        }
        const activeStep = multiNoteSteps[lesson.stepIndex] ?? multiNoteSteps[0];
        return {
          stepLabel:
            multiNoteSteps.length === 1
              ? 'Práctica simultánea'
              : `Paso ${lesson.stepIndex + 1} de ${multiNoteSteps.length}`,
          prompt: activeStep.prompt,
          detail: activeStep.detail,
        };
      }

      case 'ear-challenge':
        return {
          stepLabel: 'Mini-juego auditivo',
          prompt: 'Escucha las dos notas y decide si suenan consonantes o disonantes.',
        };

      case 'ear-step-challenge':
        return {
          stepLabel: 'Mini-juego auditivo',
          prompt: 'Escucha dos notas seguidas y elige si subió un semitono o un tono.',
        };

      case 'ear-direction-challenge':
        return {
          stepLabel: 'Mini-juego auditivo',
          prompt: 'Escucha dos notas seguidas e identifica si la segunda es más alta o más baja.',
        };
    }
  };

  const lessonInfo = getLessonContent();
  const isEarLesson = mode === 'lessons' && lesson.lessonId === 'ear-challenge';
  const isStepEarLesson = mode === 'lessons' && lesson.lessonId === 'ear-step-challenge';
  const isDirectionEarLesson = mode === 'lessons' && lesson.lessonId === 'ear-direction-challenge';
  const isAnyEarLesson = isEarLesson || isStepEarLesson || isDirectionEarLesson;
  const isLastLesson = lesson.lessonId === 'ear-direction-challenge';

  return (
    <section
      id="maestro"
      aria-label="Modo Maestro de Música"
      className="rounded-2xl bg-[#0d111a] border border-slate-800/90 p-4 sm:p-5"
    >
      {/* Header + 3 Tabs */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between mb-4">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-slate-100">
            Modo Maestro de Música
          </h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400">
            Aprendizaje interactivo en tiempo real
          </span>
          {midiCount > 0 && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-xs font-mono text-emerald-300">
                MIDI conectado ({midiCount})
              </span>
            </>
          )}
        </div>

        {/* 3 Practice Mode Tabs */}
        <div
          role="tablist"
          aria-label="Modos de práctica del Maestro de Música"
          className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-xl bg-[#070a10] border border-slate-800/90 self-start lg:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'staff'}
            onClick={() => onModeChange('staff')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              mode === 'staff'
                ? 'bg-cyan-500/18 text-cyan-200 border border-cyan-400/50 shadow-[0_0_12px_rgba(34,211,238,0.16)]'
                : 'text-slate-400 border border-transparent hover:text-slate-100'
            }`}
          >
            <Music className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pentagrama en Vivo</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'quiz'}
            onClick={() => onModeChange('quiz')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              mode === 'quiz'
                ? 'bg-amber-500/18 text-amber-200 border border-amber-400/50 shadow-[0_0_12px_rgba(251,191,36,0.16)]'
                : 'text-slate-400 border border-transparent hover:text-slate-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Entrenador de Lectura</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'lessons'}
            onClick={() => onModeChange('lessons')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              mode === 'lessons'
                ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/50 shadow-[0_0_12px_rgba(52,211,153,0.16)]'
                : 'text-slate-400 border border-transparent hover:text-slate-100'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lecciones Guiadas</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Pentagrama en Vivo */}
      {mode === 'staff' && (
        <div role="tabpanel" aria-label="Pentagrama en Vivo">
          <MusicStaff
            notes={staffNotes}
            tone={staffTone}
            showMnemonic
            emptyPrompt="Toca una tecla en el piano virtual, teclado de la PC o MIDI"
          />
        </div>
      )}

      {/* Tab 2: Entrenador de Lectura (Quiz) */}
      {mode === 'quiz' && (
        <div
          role="tabpanel"
          aria-label="Entrenador de Lectura"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        >
          <div className="lg:col-span-7 flex flex-col">
            <MusicStaff
              notes={staffNotes}
              tone={staffTone}
              hideLabels={quiz.status !== 'correct'}
              emptyPrompt="Observa la nota entre Do4 y Sol5 y encuéntrala en el piano"
            />
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-3 rounded-xl bg-[#101622] border border-slate-800/90 p-4">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-300">
                  Encuentra la nota (Do4 – Sol5)
                </span>
                <span className="font-mono tabular-nums text-xs text-slate-300">
                  Aciertos: <strong className="text-emerald-300">{quiz.score}</strong>
                  <span className="text-slate-600 mx-1.5">·</span>
                  Racha: <strong className="text-cyan-300">{quiz.streak}</strong>
                </span>
              </div>

              {quiz.status === 'waiting' && (
                <div className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
                  <HelpCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Mira en qué línea o espacio aparece la redonda y presiónala en el piano. Si
                    aciertas, sonará un acorde de éxito y sumarás a tu racha.
                  </span>
                </div>
              )}

              {quiz.status === 'correct' && (
                <div className="flex items-start gap-2.5 rounded-lg bg-emerald-500/12 border border-emerald-400/45 px-3 py-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{quiz.feedbackText}</span>
                </div>
              )}

              {quiz.status === 'wrong' && (
                <div className="flex items-start gap-2.5 rounded-lg bg-rose-500/12 border border-rose-400/45 px-3 py-2.5 text-xs leading-relaxed text-rose-200">
                  <XCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{quiz.feedbackText}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
              <span className="text-[11px] font-mono text-slate-500">
                {quiz.status === 'wrong'
                  ? 'Tecla objetivo iluminada en dorado'
                  : 'Teclas naturales Do4 a Sol5'}
              </span>
              <button
                type="button"
                onClick={onSkipQuizNote}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#141c2b] border border-slate-700/80 text-xs font-medium text-slate-200 hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Siguiente nota</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Lecciones Guiadas Paso a Paso (1 a 9) */}
      {mode === 'lessons' && (
        <div
          role="tabpanel"
          aria-label="Lecciones Guiadas Paso a Paso"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        >
          <div className="lg:col-span-7 flex flex-col">
            <MusicStaff
              notes={staffNotes}
              tone={staffTone}
              hideLabels={
                (isEarLesson && earChallenge.status === 'waiting') ||
                (isStepEarLesson && stepChallenge.status === 'waiting') ||
                (isDirectionEarLesson && directionChallenge.status === 'waiting')
              }
              showMnemonic={!isAnyEarLesson}
              emptyPrompt={
                isEarLesson
                  ? 'Escucha las dos notas y elige si suenan consonantes o disonantes'
                  : isStepEarLesson
                    ? 'Escucha las dos notas seguidas y elige semitono o tono'
                    : isDirectionEarLesson
                      ? 'Escucha las dos notas e identifica si la segunda es más alta o más baja'
                      : 'Sigue las teclas iluminadas en dorado en el piano'
              }
            />
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-3 rounded-xl bg-[#101622] border border-slate-800/90 p-4">
            <div className="flex flex-col gap-2.5">
              {/* Lesson Selector Dropdown */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="lesson-select"
                    className="text-xs font-medium text-slate-400"
                  >
                    Ejercicio interactivo
                  </label>
                  <span className="font-mono tabular-nums text-[11px] text-amber-300">
                    {isEarLesson
                      ? `Aciertos: ${earChallenge.score} · Racha: ${earChallenge.streak}`
                      : isStepEarLesson
                        ? `Aciertos: ${stepChallenge.score} · Racha: ${stepChallenge.streak}`
                        : isDirectionEarLesson
                          ? `Aciertos: ${directionChallenge.score} · Racha: ${directionChallenge.streak} · Precisión: ${
                              directionChallenge.attempts > 0
                                ? `${Math.round(
                                    (directionChallenge.score / directionChallenge.attempts) * 100
                                  )}%`
                                : '—'
                            }`
                          : lessonInfo.stepLabel}
                  </span>
                </div>
                <select
                  id="lesson-select"
                  value={lesson.lessonId}
                  onChange={(event) =>
                    onSelectLesson(event.target.value as TheoryLessonId)
                  }
                  className="h-9 w-full rounded-lg bg-[#141c2b] border border-slate-700/80 px-3 pr-8 text-xs font-medium text-slate-100 hover:border-amber-400/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 transition-colors cursor-pointer"
                >
                  {THEORY_LESSONS.map((item) => (
                    <option
                      key={item.id}
                      value={item.id}
                      className="bg-[#0d111a] text-slate-100"
                    >
                      {item.shortTitle}
                    </option>
                  ))}
                </select>
              </div>

              {/* Standard Guided Lessons (1–8) */}
              {!isAnyEarLesson && (
                <>
                  <div className="pt-0.5">
                    <p className="text-xs font-semibold text-slate-100 leading-snug">
                      {lessonInfo.prompt}
                    </p>
                    {lessonInfo.detail && (
                      <p className="text-xs text-slate-400 leading-relaxed mt-1">
                        {lessonInfo.detail}
                      </p>
                    )}
                  </div>

                  {/* Lesson 1 Scale Strip */}
                  {lesson.lessonId === 'c-major-scale' && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 font-mono text-xs">
                      {SCALE_LABELS.map((label, idx) => {
                        const done = lesson.completed || idx < lesson.stepIndex;
                        const current = !lesson.completed && idx === lesson.stepIndex;
                        return (
                          <React.Fragment key={label}>
                            <span
                              className={
                                done
                                  ? 'text-emerald-300 font-semibold'
                                  : current
                                    ? 'text-amber-300 font-semibold underline underline-offset-4'
                                    : 'text-slate-500'
                              }
                            >
                              {label}
                            </span>
                            {idx < SCALE_LABELS.length - 1 && (
                              <span className="text-slate-700" aria-hidden="true">→</span>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}

                  {/* Lesson 2 & 3 Step Strip */}
                  {(lesson.lessonId === 'tones-semitones' ||
                    lesson.lessonId === 'basic-intervals') && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 font-mono text-xs">
                      {(lesson.lessonId === 'tones-semitones'
                        ? TONES_SEMITONES_STEPS
                        : INTERVALS_STEPS
                      ).map((step, idx, arr) => {
                        const done = lesson.completed || idx < lesson.stepIndex;
                        const current = !lesson.completed && idx === lesson.stepIndex;
                        return (
                          <React.Fragment key={`${step.noteId}-${idx}`}>
                            <span
                              className={
                                done
                                  ? 'text-emerald-300 font-semibold'
                                  : current
                                    ? 'text-amber-300 font-semibold underline underline-offset-4'
                                    : 'text-slate-500'
                              }
                            >
                              {step.label}
                            </span>
                            {idx < arr.length - 1 && (
                              <span className="text-slate-700" aria-hidden="true">→</span>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}

                  {/* Lesson 4 Chord Checklist */}
                  {lesson.lessonId === 'first-chord' && (
                    <div className="flex items-center gap-5 pt-1 font-mono text-xs">
                      {CHORD_TARGETS.map((tone) => {
                        const held =
                          lesson.completed ||
                          activeNotes.has(tone.id) ||
                          activeNotes.has(tone.altId);
                        return (
                          <span
                            key={tone.id}
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              held ? 'text-emerald-300' : 'text-amber-200/90'
                            }`}
                          >
                            <CheckCircle2
                              className={`w-3.5 h-3.5 ${held ? 'opacity-100' : 'opacity-30'}`}
                              aria-hidden="true"
                            />
                            {tone.label}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Lessons 5–8: Multi-step sequence strip + live held note checklist */}
                  {multiNoteSteps && (
                    <div className="flex flex-col gap-2 pt-0.5">
                      {multiNoteSteps.length > 1 && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs">
                          {multiNoteSteps.map((step, idx) => {
                            const done = lesson.completed || idx < lesson.stepIndex;
                            const current = !lesson.completed && idx === lesson.stepIndex;
                            return (
                              <React.Fragment key={step.shortName}>
                                <span
                                  className={
                                    done
                                      ? 'text-emerald-300 font-semibold'
                                      : current
                                        ? 'text-amber-300 font-semibold underline underline-offset-4'
                                        : 'text-slate-500'
                                  }
                                >
                                  {step.shortName}
                                </span>
                                {idx < multiNoteSteps.length - 1 && (
                                  <span className="text-slate-700" aria-hidden="true">→</span>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                      )}

                      {currentMultiStep && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs">
                          {currentMultiStep.noteLabels.map((item) => {
                            const held = activeNotes.has(item.id);
                            return (
                              <span
                                key={item.id}
                                className={`inline-flex items-center gap-1.5 font-semibold ${
                                  held ? 'text-emerald-300' : 'text-amber-200/90'
                                }`}
                              >
                                <CheckCircle2
                                  className={`w-3.5 h-3.5 ${held ? 'opacity-100' : 'opacity-30'}`}
                                  aria-hidden="true"
                                />
                                {item.label}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Step Feedback */}
                  {lesson.feedbackText && (
                    <div
                      className={`rounded-lg px-3 py-2 text-xs border ${
                        lesson.feedbackTone === 'success'
                          ? 'bg-emerald-500/12 border-emerald-400/45 text-emerald-200'
                          : 'bg-cyan-500/10 border-cyan-500/35 text-cyan-200'
                      }`}
                    >
                      {lesson.feedbackText}
                    </div>
                  )}
                </>
              )}

              {/* Lesson 9: Reto de Oído (Consonante o Disonante) */}
              {isEarLesson && (
                <div className="flex flex-col gap-2.5 pt-0.5">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Escucha dos notas al mismo tiempo e identifica si producen reposo o tensión.
                  </p>

                  {/* 2 Big Decision Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={earChallenge.status !== 'waiting'}
                      onClick={() => onAnswerEarChallenge('consonant')}
                      className={`h-11 px-3 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        earChallenge.status === 'waiting'
                          ? 'bg-emerald-500/12 border-emerald-400/55 text-emerald-100 hover:bg-emerald-500/25 hover:border-emerald-300 cursor-pointer'
                          : 'bg-[#121824] border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Consonante / Estable
                    </button>

                    <button
                      type="button"
                      disabled={earChallenge.status !== 'waiting'}
                      onClick={() => onAnswerEarChallenge('dissonant')}
                      className={`h-11 px-3 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        earChallenge.status === 'waiting'
                          ? 'bg-rose-500/12 border-rose-400/55 text-rose-100 hover:bg-rose-500/25 hover:border-rose-300 cursor-pointer'
                          : 'bg-[#121824] border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Disonante / Tenso
                    </button>
                  </div>

                  {/* Answer Feedback */}
                  {earChallenge.status === 'correct' && (
                    <div className="flex items-start gap-2 rounded-lg bg-emerald-500/12 border border-emerald-400/45 px-3 py-2 text-xs text-emerald-200 leading-snug">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{earChallenge.feedbackText}</span>
                    </div>
                  )}

                  {earChallenge.status === 'wrong' && (
                    <div className="flex items-start gap-2 rounded-lg bg-rose-500/12 border border-rose-400/45 px-3 py-2 text-xs text-rose-200 leading-snug">
                      <XCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{earChallenge.feedbackText}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Lesson 10: Reto de Oído (Semitono vs. Tono en secuencia) */}
              {isStepEarLesson && (
                <div className="flex flex-col gap-2.5 pt-0.5">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Escucha dos notas en secuencia (primera al azar) y elige cuánto subió la segunda.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={stepChallenge.status !== 'waiting'}
                      onClick={() => onAnswerStepChallenge(1)}
                      className={`h-11 px-3 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        stepChallenge.status === 'waiting'
                          ? 'bg-cyan-500/12 border-cyan-400/55 text-cyan-100 hover:bg-cyan-500/25 hover:border-cyan-300 cursor-pointer'
                          : 'bg-[#121824] border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Semitono (+1 tecla)
                    </button>

                    <button
                      type="button"
                      disabled={stepChallenge.status !== 'waiting'}
                      onClick={() => onAnswerStepChallenge(2)}
                      className={`h-11 px-3 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        stepChallenge.status === 'waiting'
                          ? 'bg-amber-500/12 border-amber-400/55 text-amber-100 hover:bg-amber-500/25 hover:border-amber-300 cursor-pointer'
                          : 'bg-[#121824] border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Tono (+2 teclas)
                    </button>
                  </div>

                  {stepChallenge.status === 'correct' && (
                    <div className="flex items-start gap-2 rounded-lg bg-emerald-500/12 border border-emerald-400/45 px-3 py-2 text-xs text-emerald-200 leading-snug">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{stepChallenge.feedbackText}</span>
                    </div>
                  )}

                  {stepChallenge.status === 'wrong' && (
                    <div className="flex items-start gap-2 rounded-lg bg-rose-500/12 border border-rose-400/45 px-3 py-2 text-xs text-rose-200 leading-snug">
                      <XCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{stepChallenge.feedbackText}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Lesson 11: Reto de Oído (¿Más alta o más baja?) */}
              {isDirectionEarLesson && (
                <div className="flex flex-col gap-2.5 pt-0.5">
                  {/* Difficulty Selector */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-400">
                      Dificultad
                    </span>
                    <div
                      role="group"
                      aria-label="Nivel de dificultad de la Lección 11"
                      className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#070a10] border border-slate-800/90"
                    >
                      {(
                        [
                          { id: 'easy', label: 'Fácil' },
                          { id: 'medium', label: 'Medio' },
                          { id: 'hard', label: 'Difícil' },
                        ] as const
                      ).map((level) => {
                        const active = directionChallenge.difficulty === level.id;
                        return (
                          <button
                            key={level.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onDirectionDifficultyChange(level.id)}
                            className={`h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                              active
                                ? level.id === 'hard'
                                  ? 'bg-rose-500/20 text-rose-200 border border-rose-400/50'
                                  : level.id === 'medium'
                                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                                    : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                                : 'text-slate-400 border border-transparent hover:text-slate-200'
                            }`}
                          >
                            {level.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-xs text-slate-400 leading-snug">
                    {directionChallenge.difficulty === 'easy'
                      ? 'Notas muy separadas (7 a 18 semitonos).'
                      : directionChallenge.difficulty === 'medium'
                        ? 'Tonos cercanos (2 a 5 semitonos).'
                        : 'Notas casi iguales (1 semitono de distancia).'}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={directionChallenge.status !== 'waiting'}
                      onClick={() => onAnswerDirectionChallenge('higher')}
                      className={`h-11 px-3 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        directionChallenge.status === 'waiting'
                          ? 'bg-emerald-500/12 border-emerald-400/55 text-emerald-100 hover:bg-emerald-500/25 hover:border-emerald-300 cursor-pointer'
                          : 'bg-[#121824] border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Más alta (↑)
                    </button>

                    <button
                      type="button"
                      disabled={directionChallenge.status !== 'waiting'}
                      onClick={() => onAnswerDirectionChallenge('lower')}
                      className={`h-11 px-3 rounded-lg border text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        directionChallenge.status === 'waiting'
                          ? 'bg-cyan-500/12 border-cyan-400/55 text-cyan-100 hover:bg-cyan-500/25 hover:border-cyan-300 cursor-pointer'
                          : 'bg-[#121824] border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Más baja (↓)
                    </button>
                  </div>

                  {directionChallenge.status === 'correct' && (
                    <div className="flex items-start gap-2 rounded-lg bg-emerald-500/12 border border-emerald-400/45 px-3 py-2 text-xs text-emerald-200 leading-snug">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{directionChallenge.feedbackText}</span>
                    </div>
                  )}

                  {directionChallenge.status === 'wrong' && (
                    <div className="flex items-start gap-2 rounded-lg bg-rose-500/12 border border-rose-400/45 px-3 py-2 text-xs text-rose-200 leading-snug">
                      <XCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{directionChallenge.feedbackText}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
              {isAnyEarLesson ? (
                <>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={
                        isDirectionEarLesson
                          ? onReplayDirectionInterval
                          : isStepEarLesson
                            ? onReplayStepInterval
                            : onReplayEarInterval
                      }
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#141c2b] border border-cyan-500/50 text-xs font-medium text-cyan-200 hover:bg-cyan-500/15 hover:border-cyan-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Escuchar</span>
                    </button>

                    {isDirectionEarLesson && (
                      <button
                        type="button"
                        aria-expanded={showErrorAnalysis}
                        onClick={() => setShowErrorAnalysis((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          showErrorAnalysis
                            ? 'bg-rose-500/20 border-rose-400/60 text-rose-100'
                            : 'bg-[#141c2b] border-slate-700/80 text-slate-200 hover:border-rose-400/60 hover:text-rose-200'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          Análisis{errorAnalysis.total > 0 ? ` (${errorAnalysis.total})` : ''}
                        </span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={
                      isDirectionEarLesson
                        ? onNextDirectionChallenge
                        : isStepEarLesson
                          ? onNextStepChallenge
                          : onNextEarChallenge
                    }
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Siguiente reto</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onResetLesson}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#141c2b] border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-slate-100 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reiniciar</span>
                  </button>

                  {lesson.completed && !isLastLesson && (
                    <button
                      type="button"
                      onClick={onNextLesson}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-400 text-slate-950 text-xs font-semibold hover:bg-emerald-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Siguiente lección</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {!lesson.completed && (
                    <span className="text-[11px] font-mono text-slate-500 truncate">
                      {currentLessonMeta.title.split(':')[0]}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Expandable Error Analysis Panel for Lesson 11 */}
          {isDirectionEarLesson && showErrorAnalysis && (
            <div className="lg:col-span-12 rounded-xl bg-[#0a0f18] border border-slate-800/90 p-4 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <h3 className="font-[var(--font-display)] text-sm font-semibold text-slate-100">
                    Análisis de errores · Lección 11
                  </h3>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-xs text-slate-400">
                    {errorAnalysis.total} {errorAnalysis.total === 1 ? 'error registrado' : 'errores registrados'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {errorAnalysis.total > 0 && (
                    <button
                      type="button"
                      onClick={onClearDirectionErrors}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#141c2b] border border-slate-700/80 text-xs font-medium text-slate-300 hover:border-rose-400/60 hover:text-rose-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Limpiar registro</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowErrorAnalysis(false)}
                    aria-label="Cerrar análisis de errores"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#141c2b] border border-slate-700/80 text-slate-300 hover:text-slate-100 hover:border-slate-500 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {errorAnalysis.total === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  Aún no hay errores registrados en la Lección 11. Cuando falles una respuesta se
                  guardará aquí para identificar qué rango de frecuencias te resulta más difícil.
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Frequency Bands Breakdown */}
                  <div className="lg:col-span-6 flex flex-col gap-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-200">
                        Errores por rango de frecuencias
                      </span>
                      {errorAnalysis.worstBand && (
                        <span className="text-[11px] font-mono text-rose-300">
                          Más problemático: {errorAnalysis.worstBand.label}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      {errorAnalysis.bands.map((band) => {
                        const pct = Math.round((band.count / errorAnalysis.total) * 100);
                        const barWidth = (band.count / errorAnalysis.maxBandCount) * 100;
                        const isWorst =
                          errorAnalysis.worstBand?.id === band.id && band.count > 0;
                        return (
                          <div key={band.id} className="flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className={isWorst ? 'text-rose-200 font-semibold' : 'text-slate-300'}>
                                {band.label}{' '}
                                <span className="text-[11px] font-mono text-slate-500">
                                  ({band.rangeLabel})
                                </span>
                              </span>
                              <span className="font-mono tabular-nums text-[11px] text-slate-300 shrink-0">
                                {band.count} · {pct}%
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-800/80 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  isWorst ? 'bg-rose-400' : 'bg-cyan-500/70'
                                }`}
                                style={{ width: `${barWidth}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Repeated Patterns: Semitones, Direction, and Specific Pairs */}
                  <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-semibold text-slate-200">
                        Distancias más falladas
                      </span>
                      <div className="flex flex-col gap-1.5 text-xs">
                        {errorAnalysis.topDistances.map((item) => (
                          <div
                            key={item.semitones}
                            className="flex items-center justify-between gap-2 py-1 border-b border-slate-800/60"
                          >
                            <span className="text-slate-300">
                              {item.semitones} semitono{item.semitones === 1 ? '' : 's'}
                            </span>
                            <span className="font-mono tabular-nums text-amber-300">
                              {item.count} {item.count === 1 ? 'vez' : 'veces'}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2">
                        <span className="text-xs font-semibold text-slate-200 block mb-1.5">
                          Dirección más fallada
                        </span>
                        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                          <span className="text-emerald-300">
                            ↑ Alta: {errorAnalysis.higherErrors}
                          </span>
                          <span className="text-cyan-300">
                            ↓ Baja: {errorAnalysis.lowerErrors}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-semibold text-slate-200">
                        Pares más repetidos
                      </span>
                      <div className="flex flex-col gap-1.5 text-xs">
                        {errorAnalysis.topPairs.map((pair) => (
                          <div
                            key={pair.label}
                            className="flex items-start justify-between gap-2 py-1 border-b border-slate-800/60"
                          >
                            <div className="flex flex-col">
                              <span className="text-slate-200 font-medium">{pair.label}</span>
                              <span className="font-mono tabular-nums text-[10.5px] text-slate-500">
                                {pair.hzText}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums text-rose-300 shrink-0">
                              ×{pair.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
