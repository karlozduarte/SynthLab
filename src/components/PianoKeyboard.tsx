import React, { useMemo, useRef } from 'react';
import {
  PIANO_NOTES,
  SCALES,
  WHITE_KEY_COUNT,
  type PianoNote,
  type ScaleId,
} from '../audio/musicTheory';

interface PianoKeyboardProps {
  selectedScale: ScaleId;
  onScaleChange: (scale: ScaleId) => void;
  activeNotes: Set<string>;
  guidedNotes?: Set<string>;
  feedbackNotes?: Record<string, 'correct' | 'wrong'>;
  onNoteStart: (note: PianoNote) => void;
  onNoteStop: (note: PianoNote) => void;
}

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  selectedScale,
  onScaleChange,
  activeNotes,
  guidedNotes,
  feedbackNotes,
  onNoteStart,
  onNoteStop,
}) => {
  const isPointerDownRef = useRef(false);
  const currentPointerNoteRef = useRef<PianoNote | null>(null);

  const scaleDefinition = useMemo(
    () => SCALES.find((scale) => scale.id === selectedScale) ?? SCALES[0],
    [selectedScale]
  );

  const scaleSet = useMemo(
    () => new Set(scaleDefinition.intervals),
    [scaleDefinition]
  );

  const whiteKeys = useMemo(
    () => PIANO_NOTES.filter((note) => !note.isBlack),
    []
  );
  const blackKeys = useMemo(
    () => PIANO_NOTES.filter((note) => note.isBlack),
    []
  );

  const lastActiveNote = useMemo(() => {
    const ids = Array.from(activeNotes);
    if (ids.length === 0) return null;
    const lastId = ids[ids.length - 1];
    return PIANO_NOTES.find((note) => note.id === lastId) ?? null;
  }, [activeNotes]);

  const handlePointerDown = (note: PianoNote, event: React.PointerEvent) => {
    event.preventDefault();
    isPointerDownRef.current = true;
    currentPointerNoteRef.current = note;
    onNoteStart(note);

    const releaseGlobal = () => {
      if (currentPointerNoteRef.current) {
        onNoteStop(currentPointerNoteRef.current);
        currentPointerNoteRef.current = null;
      }
      isPointerDownRef.current = false;
      window.removeEventListener('pointerup', releaseGlobal);
      window.removeEventListener('pointercancel', releaseGlobal);
    };

    window.addEventListener('pointerup', releaseGlobal);
    window.addEventListener('pointercancel', releaseGlobal);
  };

  const handlePointerEnter = (note: PianoNote) => {
    if (!isPointerDownRef.current) return;
    if (currentPointerNoteRef.current?.id === note.id) return;
    if (currentPointerNoteRef.current) {
      onNoteStop(currentPointerNoteRef.current);
    }
    currentPointerNoteRef.current = note;
    onNoteStart(note);
  };

  const handlePointerLeave = (note: PianoNote) => {
    if (!isPointerDownRef.current) return;
    if (currentPointerNoteRef.current?.id === note.id) {
      onNoteStop(note);
      currentPointerNoteRef.current = null;
    }
  };

  const whiteWidthPercent = 100 / WHITE_KEY_COUNT;
  const blackWidthPercent = whiteWidthPercent * 0.62;

  return (
    <section
      id="teclado"
      aria-label="Teclado de Piano de 2 Octavas"
      className="rounded-2xl bg-[#0d111a] border border-slate-800/90 p-4 sm:p-5"
    >
      {/* Section Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-slate-100">
            Teclado de Piano
          </h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400">
            2 octavas (Do4 – Si5)
          </span>
          {lastActiveNote ? (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-xs font-mono tabular-nums text-cyan-300">
                {lastActiveNote.spanishName} ({lastActiveNote.frequency.toFixed(1)} Hz)
              </span>
            </>
          ) : (
            <>
              <span className="hidden md:inline text-slate-600" aria-hidden="true">·</span>
              <span className="hidden md:inline text-xs text-slate-500">
                Usa ratón o teclas Z–M y Q–U
              </span>
            </>
          )}
        </div>

        {/* Scale Selector */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="hidden lg:inline text-xs font-mono text-cyan-300/80 whitespace-nowrap">
            {scaleDefinition.notesLabel}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="scale-select"
              className="text-xs font-medium text-slate-400 whitespace-nowrap"
            >
              Escala
            </label>
            <select
              id="scale-select"
              value={selectedScale}
              onChange={(event) => onScaleChange(event.target.value as ScaleId)}
              className="h-9 rounded-lg bg-[#131a27] border border-slate-700/80 px-3 pr-8 text-xs font-medium text-slate-100 hover:border-cyan-500/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 transition-colors cursor-pointer"
            >
              {SCALES.map((scale) => (
                <option key={scale.id} value={scale.id} className="bg-[#0d111a] text-slate-100">
                  {scale.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Responsive Piano Bed */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <div
          className="relative select-none touch-none min-w-[680px] h-[168px] sm:h-[184px] rounded-xl bg-[#070a10] p-1.5 border border-slate-800/80"
          role="group"
          aria-label="Teclas de piano Do4 a Si5"
        >
          {/* White keys */}
          <div className="relative flex w-full h-full gap-[3px]">
            {whiteKeys.map((note) => {
              const isPressed = activeNotes.has(note.id);
              const inScale = scaleSet.has(note.pitchClass);
              const isGuided = guidedNotes?.has(note.id) ?? false;
              const feedback = feedbackNotes?.[note.id];
              const isRoot =
                selectedScale !== 'chromatic' &&
                note.pitchClass === scaleDefinition.rootPitchClass;

              let keyClasses =
                'relative flex-1 h-full rounded-b-lg rounded-t-[4px] flex flex-col justify-end items-center pb-2.5 gap-1 cursor-pointer transition-all duration-75 ease-out border focus-visible:outline-2 focus-visible:outline-cyan-400 focus-visible:z-30 ';

              if (feedback === 'correct') {
                keyClasses +=
                  'bg-gradient-to-b from-emerald-200 via-emerald-300 to-emerald-500 border-emerald-100 text-slate-950 translate-y-[2px] shadow-[0_0_24px_rgba(52,211,153,0.85)]';
              } else if (feedback === 'wrong') {
                keyClasses +=
                  'bg-gradient-to-b from-rose-200 via-rose-300 to-rose-500 border-rose-100 text-slate-950 translate-y-[2px] shadow-[0_0_24px_rgba(251,113,133,0.85)]';
              } else if (isPressed) {
                keyClasses +=
                  'bg-gradient-to-b from-cyan-300 via-cyan-400 to-cyan-500 border-cyan-100 text-slate-950 translate-y-[2px] shadow-[0_0_22px_rgba(34,211,238,0.75)]';
              } else if (isGuided) {
                keyClasses +=
                  'bg-gradient-to-b from-amber-50 via-amber-200 to-amber-400 border-amber-200 text-slate-950 hover:brightness-105 shadow-[0_0_22px_rgba(251,191,36,0.55),inset_0_-8px_14px_rgba(245,158,11,0.38)]';
              } else if (inScale) {
                keyClasses +=
                  selectedScale === 'chromatic'
                    ? 'bg-gradient-to-b from-slate-100 via-cyan-50 to-cyan-200/90 border-cyan-400/50 text-slate-900 hover:from-white hover:to-cyan-200 shadow-[inset_0_-6px_12px_rgba(6,182,212,0.22)]'
                    : isRoot
                      ? 'bg-gradient-to-b from-cyan-50 via-cyan-200 to-cyan-400 border-cyan-300 text-slate-950 hover:brightness-105 shadow-[0_0_16px_rgba(34,211,238,0.38),inset_0_-8px_14px_rgba(6,182,212,0.35)]'
                      : 'bg-gradient-to-b from-cyan-50 via-cyan-100 to-cyan-300/95 border-cyan-400/80 text-slate-950 hover:brightness-105 shadow-[0_0_10px_rgba(34,211,238,0.24),inset_0_-6px_12px_rgba(6,182,212,0.26)]';
              } else {
                keyClasses +=
                  'bg-gradient-to-b from-slate-300/90 via-slate-300/80 to-slate-400/85 border-slate-500/40 text-slate-700 hover:from-slate-200 hover:to-slate-300 opacity-85';
              }

              return (
                <button
                  key={note.id}
                  type="button"
                  aria-label={`${note.spanishName}, tecla ${note.keyLabel}${isGuided ? ', tecla objetivo' : inScale ? ', en escala' : ''}`}
                  aria-pressed={isPressed}
                  onPointerDown={(event) => handlePointerDown(note, event)}
                  onPointerEnter={() => handlePointerEnter(note)}
                  onPointerLeave={() => handlePointerLeave(note)}
                  className={keyClasses}
                >
                  {/* Keyboard letter badge */}
                  <span
                    className={`font-mono text-[11px] font-semibold leading-none px-1.5 py-0.5 rounded-[4px] ${
                      isPressed || feedback || isGuided
                        ? 'bg-slate-950/20 text-slate-950'
                        : inScale
                          ? 'bg-cyan-950/15 text-cyan-950'
                          : 'bg-slate-900/12 text-slate-700'
                    }`}
                  >
                    {note.keyLabel}
                  </span>

                  {/* Spanish note name */}
                  <span
                    className={`font-mono tabular-nums text-[10px] leading-none tracking-tight ${
                      isPressed || feedback || isGuided
                        ? 'text-slate-950 font-semibold'
                        : inScale
                          ? isRoot
                            ? 'text-cyan-950 font-bold'
                            : 'text-cyan-950/85 font-medium'
                          : 'text-slate-700/85'
                    }`}
                  >
                    {note.spanishName}
                  </span>

                  {/* Guide or Scale bottom LED bar */}
                  {isGuided && !isPressed && !feedback ? (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-1 right-1 h-[4px] rounded-b-md bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.95)]"
                    />
                  ) : inScale && !isPressed && !feedback ? (
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-0 left-1 right-1 h-[3px] rounded-b-md ${
                        isRoot
                          ? 'bg-cyan-500 shadow-[0_0_8px_rgba(34,211,238,0.9)]'
                          : 'bg-cyan-400/90'
                      }`}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Black keys overlay */}
          <div className="pointer-events-none absolute inset-1.5">
            {blackKeys.map((note) => {
              const isPressed = activeNotes.has(note.id);
              const inScale = scaleSet.has(note.pitchClass);
              const isGuided = guidedNotes?.has(note.id) ?? false;
              const feedback = feedbackNotes?.[note.id];
              const isRoot =
                selectedScale !== 'chromatic' &&
                note.pitchClass === scaleDefinition.rootPitchClass;

              const leftPercent =
                (note.whiteKeyIndex + 1) * whiteWidthPercent - blackWidthPercent / 2;

              let blackClasses =
                'pointer-events-auto absolute top-0 h-[59%] rounded-b-md rounded-t-[3px] flex flex-col justify-end items-center pb-2 gap-1 cursor-pointer transition-all duration-75 ease-out border z-20 focus-visible:outline-2 focus-visible:outline-cyan-300 ';

              if (feedback === 'correct') {
                blackClasses +=
                  'bg-gradient-to-b from-emerald-200 via-emerald-300 to-emerald-500 border-emerald-100 text-slate-950 translate-y-[2px] shadow-[0_0_22px_rgba(52,211,153,0.9)]';
              } else if (feedback === 'wrong') {
                blackClasses +=
                  'bg-gradient-to-b from-rose-200 via-rose-300 to-rose-500 border-rose-100 text-slate-950 translate-y-[2px] shadow-[0_0_22px_rgba(251,113,133,0.9)]';
              } else if (isPressed) {
                blackClasses +=
                  'bg-gradient-to-b from-cyan-300 via-cyan-400 to-cyan-500 border-cyan-100 text-slate-950 translate-y-[2px] shadow-[0_0_20px_rgba(34,211,238,0.85)]';
              } else if (isGuided) {
                blackClasses +=
                  'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 border-amber-100 text-slate-950 hover:brightness-110 shadow-[0_0_18px_rgba(251,191,36,0.65),0_4px_10px_rgba(0,0,0,0.6)]';
              } else if (inScale) {
                blackClasses +=
                  selectedScale === 'chromatic'
                    ? 'bg-gradient-to-b from-[#111c2b] via-[#0d2233] to-[#0b3142] border-cyan-400/50 text-cyan-100 hover:border-cyan-300 shadow-[0_4px_10px_rgba(0,0,0,0.65),inset_0_-3px_6px_rgba(34,211,238,0.22)]'
                    : isRoot
                      ? 'bg-gradient-to-b from-cyan-700 via-cyan-600 to-cyan-500 border-cyan-200 text-white hover:brightness-110 shadow-[0_0_16px_rgba(34,211,238,0.5),0_4px_10px_rgba(0,0,0,0.6)]'
                      : 'bg-gradient-to-b from-[#0b2f3f] via-[#0e4a5e] to-[#0891b2] border-cyan-300/90 text-cyan-50 hover:brightness-110 shadow-[0_0_12px_rgba(34,211,238,0.36),0_4px_10px_rgba(0,0,0,0.65)]';
              } else {
                blackClasses +=
                  'bg-gradient-to-b from-[#161c28] via-[#0f141e] to-[#090d14] border-slate-700/70 text-slate-400 hover:from-[#1f2738] shadow-[0_4px_10px_rgba(0,0,0,0.75)]';
              }

              return (
                <button
                  key={note.id}
                  type="button"
                  aria-label={`${note.spanishName}, tecla ${note.keyLabel}${isGuided ? ', tecla objetivo' : inScale ? ', en escala' : ''}`}
                  aria-pressed={isPressed}
                  style={{
                    left: `${leftPercent}%`,
                    width: `${blackWidthPercent}%`,
                  }}
                  onPointerDown={(event) => handlePointerDown(note, event)}
                  onPointerEnter={() => handlePointerEnter(note)}
                  onPointerLeave={() => handlePointerLeave(note)}
                  className={blackClasses}
                >
                  <span
                    className={`font-mono text-[10px] font-semibold leading-none ${
                      isPressed || feedback || isGuided
                        ? 'text-slate-950'
                        : inScale
                          ? 'text-cyan-50'
                          : 'text-slate-300'
                    }`}
                  >
                    {note.keyLabel}
                  </span>
                  <span
                    className={`font-mono text-[8.5px] leading-none tracking-tight ${
                      isPressed || feedback || isGuided
                        ? 'text-slate-950/90 font-semibold'
                        : inScale
                          ? 'text-cyan-100/90'
                          : 'text-slate-500'
                    }`}
                  >
                    {note.shortName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
