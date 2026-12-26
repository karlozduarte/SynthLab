import React, { useMemo } from 'react';
import { getStaffPosition, type PianoNote } from '../audio/musicTheory';

export type StaffNoteTone = 'live' | 'target' | 'correct' | 'wrong';

interface MusicStaffProps {
  notes: PianoNote[];
  tone?: StaffNoteTone;
  hideLabels?: boolean;
  showMnemonic?: boolean;
  emptyPrompt?: string;
}

const LINE_SPACING = 16;
const HALF_STEP = LINE_SPACING / 2; // 8px per diatonic step
const BOTTOM_LINE_Y = 128; // E4 (step 0)

function getNoteY(diatonicStep: number): number {
  return BOTTOM_LINE_Y - diatonicStep * HALF_STEP;
}

const TONE_STYLES: Record<
  StaffNoteTone,
  { stroke: string; fill: string; glow: string; labelClass: string }
> = {
  live: {
    stroke: '#22d3ee',
    fill: 'rgba(34, 211, 238, 0.16)',
    glow: 'drop-shadow(0 0 9px rgba(34, 211, 238, 0.72))',
    labelClass: 'text-cyan-300',
  },
  target: {
    stroke: '#fbbf24',
    fill: 'rgba(251, 191, 36, 0.16)',
    glow: 'drop-shadow(0 0 9px rgba(251, 191, 36, 0.65))',
    labelClass: 'text-amber-300',
  },
  correct: {
    stroke: '#34d399',
    fill: 'rgba(52, 211, 153, 0.25)',
    glow: 'drop-shadow(0 0 11px rgba(52, 211, 153, 0.85))',
    labelClass: 'text-emerald-300',
  },
  wrong: {
    stroke: '#fb7185',
    fill: 'rgba(251, 113, 133, 0.25)',
    glow: 'drop-shadow(0 0 11px rgba(251, 113, 133, 0.85))',
    labelClass: 'text-rose-300',
  },
};

export const MusicStaff: React.FC<MusicStaffProps> = ({
  notes,
  tone = 'live',
  hideLabels = false,
  showMnemonic = false,
  emptyPrompt = 'Toca una tecla del piano o teclado MIDI',
}) => {
  const toneStyle = TONE_STYLES[tone];

  // Sort notes low-to-high and compute horizontal offsets so adjacent seconds never collide
  const layoutNotes = useMemo(() => {
    const sorted = [...notes].sort((a, b) => a.midi - b.midi);
    const positioned = sorted.map((note) => {
      const pos = getStaffPosition(note);
      return { note, pos, y: getNoteY(pos.diatonicStep), xOffset: 0, sharpOffset: 0 };
    });

    for (let i = 1; i < positioned.length; i++) {
      const prev = positioned[i - 1];
      const curr = positioned[i];
      if (Math.abs(curr.pos.diatonicStep - prev.pos.diatonicStep) <= 1 && prev.xOffset === 0) {
        curr.xOffset = 25;
      }
    }

    let sharpRank = 0;
    for (const item of positioned) {
      if (item.pos.hasSharp) {
        item.sharpOffset = sharpRank % 2 === 0 ? 0 : -15;
        sharpRank += 1;
      }
    }

    return positioned;
  }, [notes]);

  const noteCenterX = 320;
  const staffLines = [0, 2, 4, 6, 8]; // E4, G4, B4, D5, F5
  const primaryNote = layoutNotes.length > 0 ? layoutNotes[layoutNotes.length - 1] : null;

  return (
    <div className="relative rounded-xl bg-[#05080d] border border-slate-800/90 px-4 py-3 flex flex-col justify-between overflow-hidden min-h-[214px]">
      {/* Top Staff Meta */}
      <div className="flex items-center justify-between gap-3 text-[11px] font-mono text-slate-500">
        <span>Clave de Sol</span>
        {!hideLabels && layoutNotes.length > 0 && (
          <span className={`font-semibold truncate ${toneStyle.labelClass}`}>
            {layoutNotes.map((item) => item.pos.bilingualLabel).join('  ·  ')}
          </span>
        )}
        {hideLabels && layoutNotes.length > 0 && (
          <span className={toneStyle.labelClass}>
            {tone === 'correct'
              ? layoutNotes.map((item) => item.pos.bilingualLabel).join(' · ')
              : '¿Qué nota es?'}
          </span>
        )}
      </div>

      {/* Large Clean SVG Treble Staff */}
      <div className="flex-1 flex items-center justify-center w-full my-1">
        <svg
          viewBox="0 0 640 184"
          className="w-full max-w-[680px] h-[168px] sm:h-[184px]"
          role="img"
          aria-label={
            hideLabels
              ? 'Pentagrama en clave de sol con nota de reto'
              : layoutNotes.length > 0
                ? `Pentagrama en clave de sol mostrando ${layoutNotes
                    .map((n) => n.pos.bilingualLabel)
                    .join(', ')}`
                : 'Pentagrama en clave de sol vacío'
          }
        >
          {/* Left & Right Barlines */}
          <line
            x1="34"
            y1={getNoteY(8)}
            x2="34"
            y2={getNoteY(0)}
            stroke="rgba(226,232,240,0.9)"
            strokeWidth="2.4"
          />
          <line
            x1="606"
            y1={getNoteY(8)}
            x2="606"
            y2={getNoteY(0)}
            stroke="rgba(203,213,225,0.8)"
            strokeWidth="2"
          />

          {/* 5 Staff lines (E4, G4, B4, D5, F5) */}
          {staffLines.map((step) => {
            const y = getNoteY(step);
            const isGLine = step === 2;
            return (
              <line
                key={step}
                x1="34"
                y1={y}
                x2="606"
                y2={y}
                stroke={isGLine ? '#22d3ee' : 'rgba(203, 213, 225, 0.85)'}
                strokeWidth={isGLine ? 1.9 : 1.65}
                shapeRendering="crispEdges"
              />
            );
          })}

          {/* Crisp Vector Treble Clef (Clave de Sol) centered on G4 line (y=112) */}
          <g
            transform="translate(54, 24) scale(1.2)"
            fill="none"
            stroke="#f1f5f9"
            strokeWidth="2.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M 21 98 C 19 82, 22 44, 21 24 C 21 10, 29 5, 32 14 C 35 23, 27 36, 16 48 C 4 61, 2 76, 11 86 C 20 96, 38 92, 39 75 C 40 62, 29 54, 19 59 C 10 64, 10 77, 19 81" />
            <path d="M 21 98 C 21 108, 12 114, 7 108 C 4 104, 7 99, 11 101" />
            <circle cx="10.5" cy="103" r="2.2" fill="#f1f5f9" stroke="none" />
          </g>

          {/* Subtle G4 line reference label */}
          <text
            x="17"
            y={getNoteY(2) + 3.5}
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
            fill="#22d3ee"
            textAnchor="middle"
          >
            Sol
          </text>

          {/* Empty state subtle guidance */}
          {layoutNotes.length === 0 && (
            <text
              x={noteCenterX}
              y={getNoteY(4) + 4}
              fontSize="13.5"
              fontFamily="DM Sans, sans-serif"
              fill="rgba(226, 232, 240, 0.78)"
              textAnchor="middle"
            >
              {emptyPrompt}
            </text>
          )}

          {/* Drawn Whole Notes (Redondas) */}
          {layoutNotes.map(({ note, pos, y, xOffset, sharpOffset }) => {
            const cx = noteCenterX + xOffset;
            return (
              <g
                key={note.id}
                style={{ filter: toneStyle.glow }}
                className="transition-all duration-100"
              >
                {/* Ledger lines if outside the 5 staff lines */}
                {pos.ledgerLines.map((ledgerStep) => {
                  const ly = getNoteY(ledgerStep);
                  return (
                    <line
                      key={ledgerStep}
                      x1={cx - 24}
                      y1={ly}
                      x2={cx + 24}
                      y2={ly}
                      stroke="rgba(241, 245, 249, 0.95)"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* Sharp symbol (#) */}
                {pos.hasSharp && (
                  <text
                    x={cx - 24 + sharpOffset}
                    y={y + 7}
                    fontSize="23"
                    fontFamily="Georgia, serif"
                    fontWeight="bold"
                    fill={toneStyle.stroke}
                    textAnchor="middle"
                  >
                    ♯
                  </text>
                )}

                {/* Whole Note (Redonda) */}
                <ellipse
                  cx={cx}
                  cy={y}
                  rx="12"
                  ry="7.8"
                  transform={`rotate(-14 ${cx} ${y})`}
                  fill={toneStyle.fill}
                  stroke={toneStyle.stroke}
                  strokeWidth="3.5"
                />
                <ellipse
                  cx={cx}
                  cy={y}
                  rx="5.2"
                  ry="3.2"
                  transform={`rotate(24 ${cx} ${y})`}
                  fill="#05080d"
                />

                {/* Inline label when live */}
                {!hideLabels && (
                  <text
                    x={noteCenterX + 64}
                    y={y + 4.5}
                    fontSize="13.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                    fill={toneStyle.stroke}
                    textAnchor="start"
                  >
                    {pos.bilingualLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Bottom Mnemonic Rule Strip */}
      {showMnemonic && (
        <div className="border-t border-slate-800/80 pt-2.5 mt-1 min-h-[28px] flex flex-wrap items-baseline justify-center gap-x-2 text-center">
          {primaryNote && !hideLabels ? (
            layoutNotes.length === 1 ? (
              <p className="text-xs leading-snug text-slate-300">
                <span className={`font-mono font-semibold ${toneStyle.labelClass}`}>
                  {primaryNote.pos.bilingualLabel}
                </span>
                <span className="text-slate-600 mx-1.5" aria-hidden="true">-</span>
                <span>{primaryNote.pos.mnemonic}</span>
              </p>
            ) : (
              <p className="text-xs leading-snug text-slate-300">
                <span className={`font-mono font-semibold ${toneStyle.labelClass}`}>
                  {layoutNotes.map((item) => item.pos.bilingualLabel).join(' · ')}
                </span>
                <span className="text-slate-600 mx-1.5" aria-hidden="true">-</span>
                <span>Acorde / intervalo simultáneo ({layoutNotes.length} notas)</span>
              </p>
            )
          ) : (
            <span className="text-xs text-slate-500">
              Presiona cualquier tecla para ver su nombre, cifrado americano y regla mnemotécnica
            </span>
          )}
        </div>
      )}
    </div>
  );
};
