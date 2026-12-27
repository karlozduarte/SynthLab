import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { WAVEFORM_OPTIONS, type WaveformType } from '../audio/musicTheory';

interface SynthesisPanelProps {
  waveform: WaveformType;
  onWaveformChange: (waveform: WaveformType) => void;
  attack: number;
  onAttackChange: (attack: number) => void;
  release: number;
  onReleaseChange: (release: number) => void;
  oscilloscopeDisabled?: boolean;
}

const WaveformGlyph: React.FC<{ type: WaveformType; active: boolean }> = ({ type, active }) => {
  const stroke = active ? '#22d3ee' : '#94a3b8';

  return (
    <svg
      width="26"
      height="16"
      viewBox="0 0 26 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {type === 'sine' && (
        <path
          d="M1 8C3.5 2 6.5 2 9 8C11.5 14 14.5 14 17 8C19.5 2 22.5 2 25 8"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {type === 'square' && (
        <path
          d="M1 12V4H7V12H13V4H19V12H25"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      )}
      {type === 'sawtooth' && (
        <path
          d="M1 12L9 4V12L17 4V12L25 4"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {type === 'triangle' && (
        <path
          d="M1 8L5 3L11 13L17 3L23 13L25 8"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

function formatTime(seconds: number): string {
  if (seconds < 1) {
    return `${Math.round(seconds * 1000)} ms`;
  }
  return `${seconds.toFixed(2)} s`;
}

export const SynthesisPanel: React.FC<SynthesisPanelProps> = ({
  waveform,
  onWaveformChange,
  attack,
  onAttackChange,
  release,
  onReleaseChange,
  oscilloscopeDisabled = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const disabledRef = useRef<boolean>(oscilloscopeDisabled);

  useEffect(() => {
    disabledRef.current = oscilloscopeDisabled;
  }, [oscilloscopeDisabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = wrapper.clientWidth;
    let height = wrapper.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let resizeRafId = 0;

    const resize = () => {
      const nextWidth = wrapper.clientWidth;
      const nextHeight = wrapper.clientHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.floor(nextWidth * nextDpr));
      const pixelHeight = Math.max(1, Math.floor(nextHeight * nextDpr));

      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;

      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const scheduleResize = () => {
      if (resizeRafId) return;
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0;
        resize();
      });
    };

    resize();
    const observer = new ResizeObserver(scheduleResize);
    observer.observe(wrapper);

    let rafId = 0;
    let dataArray: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(2048 * 4));
    let lastEnergy = 0;

    const drawGrid = () => {
      ctx.clearRect(0, 0, width, height);

      // Subtle CRT phosphor background tint
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        10,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.65
      );
      bgGrad.addColorStop(0, 'rgba(6, 182, 212, 0.06)');
      bgGrad.addColorStop(1, 'rgba(5, 8, 13, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Minor graticule grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      const verticalDivs = 8;
      const horizontalDivs = 4;

      ctx.beginPath();
      for (let i = 1; i < verticalDivs; i++) {
        const x = Math.round((width / verticalDivs) * i) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let i = 1; i < horizontalDivs; i++) {
        const y = Math.round((height / horizontalDivs) * i) + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Center zero-axis
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.18)';
      ctx.beginPath();
      const midY = Math.round(height / 2) + 0.5;
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();
    };

    const render = () => {
      drawGrid();

      if (disabledRef.current) {
        const midY = height / 2;
        ctx.save();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(width, midY);
        ctx.stroke();
        ctx.restore();
        rafId = window.requestAnimationFrame(render);
        return;
      }

      const analyser = audioEngine.getAnalyser();
      let rms = 0;

      if (analyser) {
        if (dataArray.length !== analyser.fftSize) {
          dataArray = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
        }
        analyser.getFloatTimeDomainData(dataArray);

        // Compute RMS energy
        let sumSq = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sumSq += dataArray[i] * dataArray[i];
        }
        rms = Math.sqrt(sumSq / dataArray.length);
      }

      lastEnergy = lastEnergy * 0.8 + rms * 0.2;
      const isSignalActive = analyser && lastEnergy > 0.0025;
      const midY = height / 2;
      const ampScale = height * 0.43;

      if (isSignalActive && analyser) {
        // Zero-crossing trigger for crisp steady waveform lock
        let startIndex = 0;
        const maxSearch = Math.floor(dataArray.length * 0.5);
        for (let i = 1; i < maxSearch; i++) {
          if (dataArray[i - 1] < 0 && dataArray[i] >= 0) {
            startIndex = i;
            break;
          }
        }

        const samplesToDraw = Math.min(dataArray.length - startIndex, 680);

        // Soft outer neon phosphor glow
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
        ctx.lineWidth = 6;
        ctx.shadowColor = 'rgba(34, 211, 238, 0.75)';
        ctx.shadowBlur = 12;

        ctx.beginPath();
        for (let i = 0; i < samplesToDraw; i++) {
          const x = (i / (samplesToDraw - 1)) * width;
          const clamped = Math.max(-1, Math.min(1, dataArray[startIndex + i] * 1.45));
          const y = midY - clamped * ampScale;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Crisp core trace
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.1;
        ctx.stroke();
        ctx.restore();
      } else {
        // Flat baseline with delicate center cyan glow
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
        ctx.lineWidth = 1.75;
        ctx.shadowColor = 'rgba(34, 211, 238, 0.55)';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(width, midY);
        ctx.stroke();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeRafId) {
        window.cancelAnimationFrame(resizeRafId);
      }
      observer.disconnect();
    };
  }, []);

  const attackPercent = ((attack - 0.005) / (1.5 - 0.005)) * 100;
  const releasePercent = ((release - 0.04) / (2.5 - 0.04)) * 100;

  // Dynamic miniature envelope SVG coordinates
  const envAttackX = 6 + (attack / 1.5) * 34;
  const envSustainEndX = envAttackX + 26;
  const envReleaseX = Math.min(114, envSustainEndX + (release / 2.5) * 44);
  const envPath = `M 6 34 L ${envAttackX.toFixed(1)} 8 L ${envSustainEndX.toFixed(1)} 8 L ${envReleaseX.toFixed(1)} 34`;

  return (
    <section
      id="sintesis"
      aria-label="Panel de Síntesis"
      className="rounded-2xl bg-[#0d111a] border border-slate-800/90 p-4 sm:p-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 mb-4">
        <h2 className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-slate-100">
          Panel de Síntesis
        </h2>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <span className="text-xs text-slate-400">El timbre y osciloscopio en tiempo real</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Controls Column */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-4">
          {/* Waveform Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-400">Tipo de onda</span>
              <span className="text-xs font-mono text-cyan-300">
                {WAVEFORM_OPTIONS.find((w) => w.id === waveform)?.label}
              </span>
            </div>
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              role="radiogroup"
              aria-label="Tipo de onda del sintetizador"
            >
              {WAVEFORM_OPTIONS.map((option) => {
                const isActive = waveform === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => onWaveformChange(option.id)}
                    className={`flex flex-col items-start gap-1.5 rounded-xl px-3 py-2.5 border text-left transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                      isActive
                        ? 'bg-cyan-500/12 border-cyan-400/80 text-cyan-50 shadow-[0_0_16px_rgba(34,211,238,0.18)]'
                        : 'bg-[#121824] border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-[#161e2d]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span className="text-xs font-semibold whitespace-nowrap">
                        {option.label}
                      </span>
                      <WaveformGlyph type={option.id} active={isActive} />
                    </div>
                    <span
                      className={`text-[11px] leading-none whitespace-nowrap ${
                        isActive ? 'text-cyan-200/85' : 'text-slate-500'
                      }`}
                    >
                      {option.character}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Attack & Release Sliders + Mini Envelope Curve */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-4 items-end pt-1">
            <div>
              <div className="flex items-baseline justify-between mb-1.5">
                <label
                  htmlFor="attack-slider"
                  className="text-xs font-medium text-slate-300"
                >
                  Attack (Ataque)
                </label>
                <span className="font-mono tabular-nums text-xs text-cyan-300">
                  {formatTime(attack)}
                </span>
              </div>
              <input
                id="attack-slider"
                type="range"
                min="0.005"
                max="1.5"
                step="0.005"
                value={attack}
                onChange={(event) => onAttackChange(parseFloat(event.target.value))}
                style={{ '--slider-progress': `${attackPercent}%` } as React.CSSProperties}
                className="studio-slider w-full"
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-1.5">
                <label
                  htmlFor="release-slider"
                  className="text-xs font-medium text-slate-300"
                >
                  Release (Caída)
                </label>
                <span className="font-mono tabular-nums text-xs text-cyan-300">
                  {formatTime(release)}
                </span>
              </div>
              <input
                id="release-slider"
                type="range"
                min="0.04"
                max="2.5"
                step="0.01"
                value={release}
                onChange={(event) => onReleaseChange(parseFloat(event.target.value))}
                style={{ '--slider-progress': `${releasePercent}%` } as React.CSSProperties}
                className="studio-slider w-full"
              />
            </div>

            {/* Live Envelope Curve Preview */}
            <div className="hidden sm:flex items-center justify-center rounded-lg bg-[#080c14] border border-slate-800/80 px-2 py-1.5 h-[44px] w-[124px] shrink-0">
              <svg width="116" height="36" viewBox="0 0 120 40" fill="none" aria-hidden="true">
                <path
                  d={`${envPath} L 114 34 Z`}
                  fill="rgba(34, 211, 238, 0.12)"
                />
                <path
                  d={envPath}
                  stroke="#22d3ee"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Real-time Oscilloscope */}
        <div className="lg:col-span-6 flex flex-col">
          <div
            ref={wrapperRef}
            className="relative flex-1 min-h-[146px] rounded-xl bg-[#05080d] border border-slate-800/90 overflow-hidden"
          >
            <canvas
              ref={canvasRef}
              aria-label={
                oscilloscopeDisabled
                  ? 'Osciloscopio apagado durante la Lección 11'
                  : 'Osciloscopio en tiempo real'
              }
              className="absolute inset-0 block w-full h-full"
            />
            <div className="pointer-events-none absolute top-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-mono text-slate-500">
              <span>Osciloscopio</span>
              <span className={oscilloscopeDisabled ? 'text-slate-500' : 'text-cyan-400/80 capitalize'}>
                {oscilloscopeDisabled ? 'Apagado' : waveform}
              </span>
            </div>
            {oscilloscopeDisabled && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#05080d]/65">
                <span className="text-xs font-mono text-slate-400 px-3 text-center">
                  Osciloscopio desactivado durante el reto de oído
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
