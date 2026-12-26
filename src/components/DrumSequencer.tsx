import React, { useRef } from 'react';
import { Play, Square, Trash2 } from 'lucide-react';
import {
  DRUM_TRACKS,
  type DrumPattern,
  type DrumTrackId,
} from '../audio/musicTheory';

interface DrumSequencerProps {
  pattern: DrumPattern;
  isPlaying: boolean;
  currentStep: number;
  bpm: number;
  onPlay: () => void;
  onStop: () => void;
  onBpmChange: (bpm: number) => void;
  onToggleStep: (track: DrumTrackId, stepIndex: number) => void;
  onSetStep: (track: DrumTrackId, stepIndex: number, value: boolean) => void;
  onClearAll: () => void;
  onAuditionTrack: (track: DrumTrackId) => void;
}

export const DrumSequencer: React.FC<DrumSequencerProps> = ({
  pattern,
  isPlaying,
  currentStep,
  bpm,
  onPlay,
  onStop,
  onBpmChange,
  onToggleStep,
  onSetStep,
  onClearAll,
  onAuditionTrack,
}) => {
  const paintStateRef = useRef<{ active: boolean; track: DrumTrackId; value: boolean } | null>(
    null
  );

  const bpmPercent = ((bpm - 60) / (180 - 60)) * 100;

  const handlePadPointerDown = (
    track: DrumTrackId,
    stepIndex: number,
    event: React.PointerEvent
  ) => {
    event.preventDefault();
    const nextValue = !pattern[track][stepIndex];
    paintStateRef.current = { active: true, track, value: nextValue };
    onToggleStep(track, stepIndex);

    const stopPaint = () => {
      paintStateRef.current = null;
      window.removeEventListener('pointerup', stopPaint);
      window.removeEventListener('pointercancel', stopPaint);
    };
    window.addEventListener('pointerup', stopPaint);
    window.addEventListener('pointercancel', stopPaint);
  };

  const handlePadPointerEnter = (track: DrumTrackId, stepIndex: number) => {
    const paint = paintStateRef.current;
    if (!paint || !paint.active || paint.track !== track) return;
    onSetStep(track, stepIndex, paint.value);
  };

  return (
    <section
      id="ritmos"
      aria-label="Caja de Ritmos de 16 pasos"
      className="rounded-2xl bg-[#0d111a] border border-slate-800/90 p-4 sm:p-5"
    >
      {/* Header & Transport Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between mb-4">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-slate-100">
            Caja de Ritmos
          </h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs text-slate-400">
            Secuenciador de 16 pasos
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          {/* Play & Stop */}
          <div className="flex items-center gap-2 shrink-0" role="group" aria-label="Controles de reproducción">
            <button
              type="button"
              onClick={onPlay}
              aria-pressed={isPlaying}
              className={`inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                isPlaying
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.45)] hover:bg-cyan-300'
                  : 'bg-[#141c2b] border border-cyan-500/60 text-cyan-200 hover:bg-cyan-500/15 hover:border-cyan-400'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Play</span>
            </button>

            <button
              type="button"
              onClick={onStop}
              disabled={!isPlaying}
              className={`inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                isPlaying
                  ? 'bg-rose-500/15 border-rose-400/70 text-rose-100 hover:bg-rose-500/25 hover:border-rose-300 cursor-pointer shadow-[0_0_16px_rgba(251,113,133,0.22)]'
                  : 'bg-[#121824] border-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Detener</span>
            </button>
          </div>

          {/* BPM Slider */}
          <div className="flex items-center gap-3 min-w-[210px] sm:min-w-[240px]">
            <label
              htmlFor="bpm-slider"
              className="text-xs font-medium text-slate-400 whitespace-nowrap"
            >
              BPM
            </label>
            <input
              id="bpm-slider"
              type="range"
              min="60"
              max="180"
              step="1"
              value={bpm}
              onChange={(event) => onBpmChange(parseInt(event.target.value, 10))}
              style={{ '--slider-progress': `${bpmPercent}%` } as React.CSSProperties}
              className="studio-slider flex-1"
            />
            <span className="font-mono tabular-nums text-sm font-semibold text-cyan-300 w-10 text-right shrink-0">
              {bpm}
            </span>
          </div>

          {/* Clear All */}
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#121824] border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-rose-200 hover:border-rose-500/60 hover:bg-rose-500/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Borrar todo</span>
          </button>
        </div>
      </div>

      {/* 16-Step Matrix */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <div className="min-w-[740px] flex flex-col gap-2">
          {/* Step Ruler */}
          <div className="grid grid-cols-[128px_1fr] items-center gap-3">
            <div className="text-[11px] font-mono text-slate-500 pl-2">
              Instrumento
            </div>
            <div className="grid grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((group) => (
                <div key={group} className="grid grid-cols-4 gap-1.5">
                  {[0, 1, 2, 3].map((offset) => {
                    const idx = group * 4 + offset;
                    const isDownbeat = offset === 0;
                    const isCurrent = isPlaying && currentStep === idx;
                    return (
                      <div key={idx} className="flex flex-col items-center gap-1">
                        <span
                          className={`font-mono tabular-nums text-[11px] leading-none transition-colors ${
                            isCurrent
                              ? 'text-cyan-300 font-semibold'
                              : isDownbeat
                                ? 'text-slate-300 font-medium'
                                : 'text-slate-600'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`h-[2px] w-full rounded-full transition-opacity ${
                            isCurrent
                              ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)] opacity-100'
                              : isDownbeat
                                ? 'bg-slate-700 opacity-70'
                                : 'bg-slate-800 opacity-30'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* 4 Instrument Rows */}
          {DRUM_TRACKS.map((track) => (
            <div
              key={track.id}
              className="grid grid-cols-[128px_1fr] items-center gap-3"
            >
              {/* Auditionable Track Button */}
              <button
                type="button"
                onClick={() => onAuditionTrack(track.id)}
                title={`Escuchar ${track.name} (${track.subtitle})`}
                className="flex flex-col items-start justify-center rounded-lg bg-[#121824] border border-slate-800/90 px-3 py-2 hover:border-slate-600 active:scale-[0.98] transition-all cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                <span className={`text-xs font-semibold leading-tight ${track.labelTextClass}`}>
                  {track.name}
                </span>
                <span className="text-[11px] text-slate-400 leading-tight">
                  {track.subtitle}
                </span>
              </button>

              {/* 16 Step Pads in 4 Equal Beats */}
              <div className="grid grid-cols-4 gap-3 select-none touch-none">
                {[0, 1, 2, 3].map((group) => {
                  const isAltBeat = group % 2 === 1;
                  return (
                    <div key={group} className="grid grid-cols-4 gap-1.5">
                      {[0, 1, 2, 3].map((offset) => {
                        const stepIndex = group * 4 + offset;
                        const isActive = pattern[track.id][stepIndex];
                        const isCurrent = isPlaying && currentStep === stepIndex;

                        return (
                          <button
                            key={stepIndex}
                            type="button"
                            aria-label={`${track.name} paso ${stepIndex + 1} ${isActive ? 'activo' : 'inactivo'}`}
                            aria-pressed={isActive}
                            onPointerDown={(event) =>
                              handlePadPointerDown(track.id, stepIndex, event)
                            }
                            onPointerEnter={() =>
                              handlePadPointerEnter(track.id, stepIndex)
                            }
                            style={
                              isActive
                                ? {
                                    boxShadow: isCurrent
                                      ? `${track.activeGlowStyle}, 0 0 0 1px rgba(255,255,255,0.65)`
                                      : track.activeGlowStyle,
                                  }
                                : undefined
                            }
                            className={`relative h-10 sm:h-11 rounded-md border transition-all duration-75 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                              isActive
                                ? `${track.activeBgClass} ${track.activeBorderClass} ${
                                    isCurrent ? 'scale-[1.05] brightness-110' : 'hover:brightness-110'
                                  }`
                                : isCurrent
                                  ? 'bg-cyan-500/18 border-cyan-400/70'
                                  : isAltBeat
                                    ? 'bg-[#101622] border-slate-800/80 hover:border-slate-600 hover:bg-[#161f30]'
                                    : 'bg-[#141c2b] border-slate-800/90 hover:border-slate-600 hover:bg-[#1b2638]'
                            }`}
                          >
                            {isActive && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-x-1.5 top-1 h-[2px] rounded-full bg-white/45"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
