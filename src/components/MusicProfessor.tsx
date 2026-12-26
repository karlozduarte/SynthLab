import React from 'react';
import { BookOpen, CheckCircle2, RotateCcw, ArrowRight, XCircle, HelpCircle } from 'lucide-react';
import {
  C_MAJOR_SCALE_SEQUENCE,
  THEORY_LESSONS,
  type PianoNote,
  type TheoryLessonId,
} from '../audio/musicTheory';
import { MusicStaff, type StaffNoteTone } from './MusicStaff';

export interface QuizState {
  active: boolean;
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
  matchedPair: string[]; // For Lesson 1 / 2 display
}

interface MusicProfessorProps {
  staffNotes: PianoNote[];
  staffTone: StaffNoteTone;
  quiz: QuizState;
  lesson: LessonState;
  activeNotes: Set<string>;
  midiCount: number;
  onToggleQuiz: () => void;
  onSkipQuizNote: () => void;
  onSelectLesson: (lessonId: TheoryLessonId) => void;
  onResetLesson: () => void;
  onNextLesson: () => void;
}

const SCALE_LABELS = ['Do4', 'Re4', 'Mi4', 'Fa4', 'Sol4', 'La4', 'Si4', 'Do5'];
const CHORD_TARGETS = [
  { id: 'C4', altId: 'C5', label: 'Do' },
  { id: 'E4', altId: 'E5', label: 'Mi' },
  { id: 'G4', altId: 'G5', label: 'Sol' },
];

export const MusicProfessor: React.FC<MusicProfessorProps> = ({
  staffNotes,
  staffTone,
  quiz,
  lesson,
  activeNotes,
  midiCount,
  onToggleQuiz,
  onSkipQuizNote,
  onSelectLesson,
  onResetLesson,
  onNextLesson,
}) => {
  const currentLessonMeta =
    THEORY_LESSONS.find((item) => item.id === lesson.lessonId) ?? THEORY_LESSONS[0];

  const isQuizMode = quiz.active;
  const isLessonMode = !isQuizMode && lesson.lessonId !== 'none';

  const getLessonInstruction = (): { stepLabel: string; prompt: string } => {
    switch (lesson.lessonId) {
      case 'tones-semitones':
        if (lesson.completed) {
          return {
            stepLabel: 'Lección completada',
            prompt: '¡Excelente! Ya distingues un semitono (1 tecla) de un tono completo (2 teclas).',
          };
        }
        return lesson.stepIndex === 0
          ? {
              stepLabel: 'Paso 1 de 2 · Semitono',
              prompt:
                'Toca dos notas contiguas sin tecla intermedia (ej. Do4 y Do#4, o Mi4 y Fa4).',
            }
          : {
              stepLabel: 'Paso 2 de 2 · Tono completo',
              prompt:
                'Ahora toca dos notas separadas por un tono (2 semitonos, dejando 1 tecla en medio; ej. Do4 y Re4).',
            };

      case 'basic-intervals':
        if (lesson.completed) {
          return {
            stepLabel: 'Lección completada',
            prompt: '¡Muy bien! Has construido una Tercera Mayor y una Quinta Justa desde Do4.',
          };
        }
        return lesson.stepIndex === 0
          ? {
              stepLabel: 'Paso 1 de 2 · Tercera Mayor',
              prompt: 'Desde Do4, toca una Tercera Mayor: Do4 y Mi4 (juntas o seguidas).',
            }
          : {
              stepLabel: 'Paso 2 de 2 · Quinta Justa',
              prompt: 'Desde Do4, toca una Quinta Justa: Do4 y Sol4 (juntas o seguidas).',
            };

      case 'c-major-scale':
        if (lesson.completed) {
          return {
            stepLabel: 'Escala completada',
            prompt: '¡Lo lograste! Recorriste completa la escala de Do Mayor de Do4 a Do5.',
          };
        }
        return {
          stepLabel: `Nota ${lesson.stepIndex + 1} de ${C_MAJOR_SCALE_SEQUENCE.length}`,
          prompt: `Toca la tecla iluminada en dorado: ${SCALE_LABELS[lesson.stepIndex]}.`,
        };

      case 'first-chord':
        if (lesson.completed) {
          return {
            stepLabel: '¡Acorde logrado!',
            prompt: '¡Felicidades! Tocaste tu primer acorde de Do Mayor (Do · Mi · Sol) al mismo tiempo.',
          };
        }
        return {
          stepLabel: 'Acorde de Do Mayor',
          prompt: 'Presiona Do, Mi y Sol al mismo tiempo en el piano (o en tu teclado MIDI).',
        };

      default:
        return { stepLabel: '', prompt: '' };
    }
  };

  const lessonInfo = getLessonInstruction();

  return (
    <section
      id="profesor"
      aria-label="Modo Profesor de Música"
      className="rounded-2xl bg-[#0d111a] border border-slate-800/90 p-4 sm:p-5"
    >
      {/* Header Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between mb-4">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-slate-100">
            Modo Profesor de Música
          </h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400">
            Pentagrama en vivo, lectura y retos interactivos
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

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Practicar Lectura Quiz Toggle Button */}
          <button
            type="button"
            onClick={onToggleQuiz}
            aria-pressed={isQuizMode}
            className={`inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              isQuizMode
                ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.35)] hover:bg-amber-300'
                : 'bg-[#131a27] border-slate-700/80 text-slate-100 hover:border-cyan-500/60 hover:text-cyan-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isQuizMode ? 'Salir de Lectura' : 'Practicar Lectura'}</span>
          </button>

          {/* Retos de Teoría Selector */}
          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="theory-lesson-select"
              className="text-xs font-medium text-slate-400 whitespace-nowrap"
            >
              Retos de Teoría
            </label>
            <select
              id="theory-lesson-select"
              value={isQuizMode ? 'none' : lesson.lessonId}
              onChange={(event) =>
                onSelectLesson(event.target.value as TheoryLessonId)
              }
              className="h-9 rounded-lg bg-[#131a27] border border-slate-700/80 px-3 pr-8 text-xs font-medium text-slate-100 hover:border-cyan-500/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 transition-colors cursor-pointer"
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
        </div>
      </div>

      {/* Main 2-Column Professor Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Live Treble Clef Staff */}
        <div className="lg:col-span-7 flex flex-col">
          <MusicStaff
            notes={staffNotes}
            tone={staffTone}
            hideLabels={isQuizMode && quiz.status !== 'correct'}
            emptyPrompt={
              isQuizMode
                ? 'Observa la nota en el pentagrama y tócala en el piano'
                : 'Toca una tecla del piano o teclado MIDI'
            }
          />
        </div>

        {/* Right: Coach Panel */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3 rounded-xl bg-[#101622] border border-slate-800/90 p-4">
          {/* Free Exploration State */}
          {!isQuizMode && !isLessonMode && (
            <>
              <div className="flex flex-col gap-2">
                <h3 className="font-[var(--font-display)] text-sm font-semibold text-slate-100">
                  Asistente en vivo
                </h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  Cada tecla que presiones en el piano (o en un teclado MIDI conectado) aparecerá
                  al instante como redonda en la clave de Sol con su nombre en español y cifrado americano.
                </p>
                <div className="mt-1 pt-3 border-t border-slate-800/80 grid grid-cols-1 gap-1.5 text-xs text-slate-300">
                  <div>
                    <span className="text-cyan-300 font-medium">Practicar Lectura:</span>{' '}
                    <span className="text-slate-400">identifica notas al azar con pistas guiadas.</span>
                  </div>
                  <div>
                    <span className="text-cyan-300 font-medium">Retos de Teoría:</span>{' '}
                    <span className="text-slate-400">4 lecciones interactivas de intervalos, escala y acordes.</span>
                  </div>
                </div>
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                Rango activo: Do4 (C4) – Si5 (B5)
              </div>
            </>
          )}

          {/* Quiz Mode: Practicar Lectura */}
          {isQuizMode && (
            <>
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-300">
                    Entrenador de Lectura
                  </span>
                  <span className="font-mono tabular-nums text-xs text-slate-300">
                    Aciertos: <strong className="text-emerald-300">{quiz.score}</strong>
                    <span className="text-slate-600 mx-1.5">·</span>
                    Racha: <strong className="text-cyan-300">{quiz.streak}</strong>
                  </span>
                </div>

                {quiz.status === 'waiting' && (
                  <div className="flex items-start gap-2.5 pt-1 text-xs leading-relaxed text-slate-300">
                    <HelpCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Encuentra en el piano la nota mostrada en el pentagrama.
                    </span>
                  </div>
                )}

                {quiz.status === 'correct' && (
                  <div className="flex items-start gap-2.5 rounded-lg bg-emerald-500/12 border border-emerald-400/40 px-3 py-2.5 text-xs text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{quiz.feedbackText}</span>
                  </div>
                )}

                {quiz.status === 'wrong' && (
                  <div className="flex items-start gap-2.5 rounded-lg bg-rose-500/12 border border-rose-400/40 px-3 py-2.5 text-xs leading-relaxed text-rose-200">
                    <XCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{quiz.feedbackText}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <span className="text-[11px] font-mono text-slate-500">
                  Teclas naturales (Do–Si)
                </span>
                <button
                  type="button"
                  onClick={onSkipQuizNote}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#141c2b] border border-slate-700/80 text-xs font-medium text-slate-200 hover:border-amber-400/60 hover:text-amber-200 transition-colors cursor-pointer"
                >
                  <span>Otra nota</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </>
          )}

          {/* Theory Lesson Mode */}
          {isLessonMode && (
            <>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-cyan-300 truncate">
                    {currentLessonMeta.title}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {lessonInfo.stepLabel}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-300">
                  {lessonInfo.prompt}
                </p>

                {/* Lesson 3 Scale progress strip */}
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

                {/* Lesson 4 Chord checklist */}
                {lesson.lessonId === 'first-chord' && (
                  <div className="flex items-center gap-4 pt-1 font-mono text-xs">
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

                {/* Lesson feedback banner */}
                {lesson.feedbackText && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs border ${
                      lesson.feedbackTone === 'success'
                        ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-200'
                        : 'bg-cyan-500/10 border-cyan-500/35 text-cyan-200'
                    }`}
                  >
                    {lesson.feedbackText}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={onResetLesson}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#141c2b] border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-slate-100 hover:border-slate-500 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reiniciar</span>
                </button>

                {lesson.completed && lesson.lessonId !== 'first-chord' && (
                  <button
                    type="button"
                    onClick={onNextLesson}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-400 text-slate-950 text-xs font-semibold hover:bg-emerald-300 transition-colors cursor-pointer"
                  >
                    <span>Siguiente lección</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
