export type ScaleId =
  | 'chromatic'
  | 'c-major'
  | 'a-minor'
  | 'pentatonic-minor'
  | 'dorian'
  | 'blues';

export interface ScaleDefinition {
  id: ScaleId;
  name: string;
  rootPitchClass: number; // 0 = C, 2 = D, 9 = A
  intervals: number[]; // Pitch classes 0-11 relative to C
  notesLabel: string;
}

export interface PianoNote {
  id: string; // e.g., "C4"
  midi: number; // 60..83
  pitchClass: number; // 0..11
  octave: number; // 4 or 5
  spanishName: string; // e.g., "Do4", "Do#4"
  shortName: string; // e.g., "Do", "Do#"
  frequency: number;
  isBlack: boolean;
  keyLabel: string; // Shown on piano key, e.g., "Z", "S"
  keyCode: string; // KeyboardEvent.code, e.g., "KeyZ", "Digit2"
  whiteKeyIndex: number; // For white keys: 0..13; for black keys: preceding white key index
}

export const SCALES: ScaleDefinition[] = [
  {
    id: 'chromatic',
    name: 'Cromática',
    rootPitchClass: 0,
    intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    notesLabel: 'Todas las notas',
  },
  {
    id: 'c-major',
    name: 'Do Mayor',
    rootPitchClass: 0,
    intervals: [0, 2, 4, 5, 7, 9, 11],
    notesLabel: 'Do · Re · Mi · Fa · Sol · La · Si',
  },
  {
    id: 'a-minor',
    name: 'La Menor',
    rootPitchClass: 9,
    intervals: [9, 11, 0, 2, 4, 5, 7],
    notesLabel: 'La · Si · Do · Re · Mi · Fa · Sol',
  },
  {
    id: 'pentatonic-minor',
    name: 'Pentatónica Menor',
    rootPitchClass: 9,
    intervals: [9, 0, 2, 4, 7],
    notesLabel: 'La · Do · Re · Mi · Sol',
  },
  {
    id: 'dorian',
    name: 'Dórica',
    rootPitchClass: 2,
    intervals: [2, 4, 5, 7, 9, 11, 0],
    notesLabel: 'Re · Mi · Fa · Sol · La · Si · Do',
  },
  {
    id: 'blues',
    name: 'Blues',
    rootPitchClass: 9,
    intervals: [9, 0, 2, 3, 4, 7],
    notesLabel: 'La · Do · Re · Re# · Mi · Sol',
  },
];

const SPANISH_NAMES = [
  'Do',
  'Do#',
  'Re',
  'Re#',
  'Mi',
  'Fa',
  'Fa#',
  'Sol',
  'Sol#',
  'La',
  'La#',
  'Si',
];

const ENGLISH_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

const IS_BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];

// Ergonomic 2-octave DAW layout:
// Lower octave (Do4–Si4): Z S X D C V G B H N J M
// Upper octave (Do5–Si5): Q 2 W 3 E R 5 T 6 Y 7 U
const KEY_BINDINGS: { label: string; code: string }[] = [
  // Octave 4 (MIDI 60–71)
  { label: 'Z', code: 'KeyZ' },
  { label: 'S', code: 'KeyS' },
  { label: 'X', code: 'KeyX' },
  { label: 'D', code: 'KeyD' },
  { label: 'C', code: 'KeyC' },
  { label: 'V', code: 'KeyV' },
  { label: 'G', code: 'KeyG' },
  { label: 'B', code: 'KeyB' },
  { label: 'H', code: 'KeyH' },
  { label: 'N', code: 'KeyN' },
  { label: 'J', code: 'KeyJ' },
  { label: 'M', code: 'KeyM' },
  // Octave 5 (MIDI 72–83)
  { label: 'Q', code: 'KeyQ' },
  { label: '2', code: 'Digit2' },
  { label: 'W', code: 'KeyW' },
  { label: '3', code: 'Digit3' },
  { label: 'E', code: 'KeyE' },
  { label: 'R', code: 'KeyR' },
  { label: '5', code: 'Digit5' },
  { label: 'T', code: 'KeyT' },
  { label: '6', code: 'Digit6' },
  { label: 'Y', code: 'KeyY' },
  { label: '7', code: 'Digit7' },
  { label: 'U', code: 'KeyU' },
];

export const PIANO_NOTES: PianoNote[] = (() => {
  const notes: PianoNote[] = [];
  let whiteCount = 0;

  for (let i = 0; i < 24; i++) {
    const midi = 60 + i; // C4 (60) to B5 (83)
    const pitchClass = midi % 12;
    const octave = Math.floor(midi / 12) - 1;
    const isBlack = IS_BLACK[pitchClass];
    const binding = KEY_BINDINGS[i];

    const whiteKeyIndex = isBlack ? whiteCount - 1 : whiteCount;
    if (!isBlack) {
      whiteCount += 1;
    }

    notes.push({
      id: `${ENGLISH_NAMES[pitchClass]}${octave}`,
      midi,
      pitchClass,
      octave,
      spanishName: `${SPANISH_NAMES[pitchClass]}${octave}`,
      shortName: SPANISH_NAMES[pitchClass],
      frequency: 440 * Math.pow(2, (midi - 69) / 12),
      isBlack,
      keyLabel: binding.label,
      keyCode: binding.code,
      whiteKeyIndex,
    });
  }

  return notes;
})();

export const KEY_CODE_TO_NOTE = new Map<string, PianoNote>(
  PIANO_NOTES.map((note) => [note.keyCode, note])
);

export const WHITE_KEY_COUNT = 14;

export type DrumTrackId = 'kick' | 'snare' | 'hihat' | 'clap';

export interface DrumTrackMeta {
  id: DrumTrackId;
  name: string;
  subtitle: string;
  accentHex: string;
  activeBgClass: string;
  activeBorderClass: string;
  activeGlowStyle: string;
  labelTextClass: string;
}

export const DRUM_TRACKS: DrumTrackMeta[] = [
  {
    id: 'kick',
    name: 'Kick',
    subtitle: 'Bombo',
    accentHex: '#22d3ee',
    activeBgClass: 'bg-cyan-400',
    activeBorderClass: 'border-cyan-200',
    activeGlowStyle: '0 0 14px rgba(34, 211, 238, 0.55)',
    labelTextClass: 'text-cyan-300',
  },
  {
    id: 'snare',
    name: 'Snare',
    subtitle: 'Tarola',
    accentHex: '#fb7185',
    activeBgClass: 'bg-rose-400',
    activeBorderClass: 'border-rose-200',
    activeGlowStyle: '0 0 14px rgba(251, 113, 133, 0.52)',
    labelTextClass: 'text-rose-300',
  },
  {
    id: 'hihat',
    name: 'Hi-Hat',
    subtitle: 'Platillo',
    accentHex: '#fbbf24',
    activeBgClass: 'bg-amber-400',
    activeBorderClass: 'border-amber-200',
    activeGlowStyle: '0 0 14px rgba(251, 191, 36, 0.50)',
    labelTextClass: 'text-amber-300',
  },
  {
    id: 'clap',
    name: 'Clap',
    subtitle: 'Palma',
    accentHex: '#34d399',
    activeBgClass: 'bg-emerald-400',
    activeBorderClass: 'border-emerald-200',
    activeGlowStyle: '0 0 14px rgba(52, 211, 153, 0.50)',
    labelTextClass: 'text-emerald-300',
  },
];

export type DrumPattern = Record<DrumTrackId, boolean[]>;

export const STEP_COUNT = 16;

export function createEmptyPattern(): DrumPattern {
  return {
    kick: Array(STEP_COUNT).fill(false),
    snare: Array(STEP_COUNT).fill(false),
    hihat: Array(STEP_COUNT).fill(false),
    clap: Array(STEP_COUNT).fill(false),
  };
}

export function createInitialPattern(): DrumPattern {
  return {
    kick: [
      true, false, false, false,
      true, false, false, false,
      true, false, false, false,
      true, false, true, false,
    ],
    snare: [
      false, false, false, false,
      true, false, false, false,
      false, false, false, false,
      true, false, false, false,
    ],
    hihat: [
      true, false, true, false,
      true, false, true, true,
      true, false, true, false,
      true, false, true, false,
    ],
    clap: [
      false, false, false, false,
      false, false, false, false,
      false, false, false, false,
      true, false, false, true,
    ],
  };
}

export type WaveformType = 'sine' | 'square' | 'sawtooth' | 'triangle';

export interface WaveformOption {
  id: WaveformType;
  label: string;
  character: string;
}

export const WAVEFORM_OPTIONS: WaveformOption[] = [
  { id: 'sine', label: 'Sine', character: 'Suave' },
  { id: 'square', label: 'Square', character: 'Retro 8-bits' },
  { id: 'sawtooth', label: 'Sawtooth', character: 'Agresiva' },
  { id: 'triangle', label: 'Triangle', character: 'Dulce' },
];
