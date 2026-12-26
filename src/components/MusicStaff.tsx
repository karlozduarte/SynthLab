import React, { useMemo } from 'react';
import { getStaffPosition, type PianoNote } from '../audio/musicTheory';

export type StaffNoteTone = 'live' | 'target' | 'correct' | 'wrong';

interface MusicStaffProps {
  notes: PianoNote[];
  tone?: StaffNoteTone;
  hideLabels?: boolean;
  emptyPrompt?: string;
}

const LINE_SPACING = 14;
const HALF_STEP = LINE_SPACING / 2; // 7px per diatonic step
const BOTTOM_LINE_Y = 114; // E4 (step 0)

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
    glow: 'drop-shadow(0 0 8px rgba(34, 211, 238, 0.7))',
    labelClass: 'text-cyan-300',
  },
  target: {
    stroke: '#fbbf24',
    fill: 'rgba(251, 191, 36, 0.14)',
    glow: 'drop-shadow(0 0 8px rgba(251, 191, 36, 0.6))',
    labelClass: 'text-amber-300',
  },
  correct: {
    stroke: '#34d399',
    fill: 'rgba(52, 211, 153, 0.24)',
    glow: 'drop-shadow(0 0 10px rgba(52, 211, 153, 0.8))',
    labelClass: 'text-emerald-300',
  },
  wrong: {
    stroke: '#fb7185',
    fill: 'rgba(251, 113, 133, 0.24)',
    glow: 'drop-shadow(0 0 10px rgba(251, 113, 133, 0.8))',
    labelClass: 'text-rose-300',
  },
};

export const MusicStaff: React.FC<MusicStaffProps> = ({
  notes,
  tone = 'live',
  hideLabels = false,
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

    // If two consecutive notes are <= 1 diatonic step apart (e.g., C4 & D4 or C4 & C#4), nudge upper note right
    for (let i = 1; i < positioned.length; i++) {
      const prev = positioned[i - 1];
      const curr = positioned[i];
      if (Math.abs(curr.pos.diatonicStep - prev.pos.diatonicStep) <= 1 && prev.xOffset === 0) {
        curr.xOffset = 22;
      }
    }

    // Stagger sharps slightly so stacked accidentals stay legible
    let sharpRank = 0;
    for (const item of positioned) {
      if (item.pos.hasSharp) {
        item.sharpOffset = sharpRank % 2 === 0 ? 0 : -14;
        sharpRank += 1;
      }
    }

    return positioned;
  }, [notes]);

  const noteCenterX = 285;
  const staffLines = [0, 2, 4, 6, 8]; // E4, G4, B4, D5, F5

  return (
    <div className="relative rounded-xl bg-[#05080d] border border-slate-800/90 px-3 py-2 flex flex-col justify-between overflow-hidden min-h-[178px]">
      {/* Subtle top label */}
      <div className="flex items-center justify-between gap-3 text-[11px] font-mono text-slate-500 px-1">
        <span>Pentagrama en Vivo · Clave de Sol</span>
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

      {/* SVG Treble Staff */}
      <div className="flex-1 flex items-center justify-center w-full">
        <svg
          viewBox="0 0 560 166"
          className="w-full max-w-[560px] h-[146px]"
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
          {/* Faint horizontal subtle background glow */}
          <defs>
            <linearGradient id="staff-fade" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="rgba(148,163,184,0.22)" />
              <stop offset="8%" stopColor="rgba(148,163,184,0.48)" />
              <stop offset="92%" stopColor="rgba(148,163,184,0.48)" />
              <stop offset="100%" stopColor="rgba(148,163,184,0.22)" />
            </linearGradient>
          </defs>

          {/* Left barline & right barline */}
          <line
            x1="28"
            y1={getNoteY(8)}
            x2="28"
            y2={getNoteY(0)}
            stroke="rgba(148,163,184,0.45)"
            strokeWidth="2"
          />
          <line
            x1="532"
            y1={getNoteY(8)}
            x2="532"
            y2={getNoteY(0)}
            stroke="rgba(148,163,184,0.35)"
            strokeWidth="1.5"
          />

          {/* 5 Staff lines (E4, G4, B4, D5, F5) */}
          {staffLines.map((step) => {
            const y = getNoteY(step);
            const isGLine = step === 2;
            return (
              <line
                key={step}
                x1="28"
                y1={y}
                x2="532"
                y2={y}
                stroke={isGLine ? 'rgba(34, 211, 238, 0.34)' : 'url(#staff-fade)'}
                strokeWidth={isGLine ? 1.35 : 1.1}
              />
            );
          })}

          {/* Crisp Vector Treble Clef (Clave de Sol) centered on G4 line (y=100) */}
          <g
            transform="translate(46, 23) scale(1.06)"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {/* Central spine and top loop */}
            <path d="M 21 98 C 19 82, 22 44, 21 24 C 21 10, 29 5, 32 14 C 35 23, 27 36, 16 48 C 4 61, 2 76, 11 86 C 20 96, 38 92, 39 75 C 40 62, 29 54, 19 59 C 10 64, 10 77, 19 81" />
            {/* Lower stem tail curl */}
            <path d="M 21 98 C 21 108, 12 114, 7 108 C 4 104, 7 99, 11 101" />
            <circle cx="10.5" cy="103" r="2.2" fill="#cbd5e1" stroke="none" />
          </g>

          {/* Subtle G4 line reference dot inside clef spiral */}
          <text
            x="16"
            y={getNoteY(2) + 3}
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
            fill="rgba(34, 211, 238, 0.65)"
            textAnchor="middle"
          >
            Sol
          </text>

          {/* Empty state subtle guidance text */}
          {layoutNotes.length === 0 && (
            <text
              x={noteCenterX}
              y={getNoteY(4) + 4}
              fontSize="12"
              fontFamily="DM Sans, sans-serif"
              fill="rgba(148, 163, 184, 0.55)"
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
                      x1={cx - 19}
                      y1={ly}
                      x2={cx + 19}
                      y2={ly}
                      stroke="rgba(226, 232, 240, 0.72)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* Sharp symbol (#) for black keys */}
                {pos.hasSharp && (
                  <text
                    x={cx - 21 + sharpOffset}
                    y={y + 6}
                    fontSize="20"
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
                  rx="10.5"
                  ry="6.8"
                  transform={`rotate(-14 ${cx} ${y})`}
                  fill={toneStyle.fill}
                  stroke={toneStyle.stroke}
                  strokeWidth="3.2"
                />
                {/* Inner hollow hole tilted slightly opposite for authentic engraver look */}
                <ellipse
                  cx={cx}
                  cy={y}
                  rx="4.6"
                  ry="2.9"
                  transform={`rotate(24 ${cx} ${y})`}
                  fill="#05080d"
                />

                {/* Inline bilingual note tag next to single note or clean chord stack */}
                {!hideLabels && (
                  <text
                    x={noteCenterX + 54}
                    y={y + 4}
                    fontSize="12"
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
    </div>
  );
};
