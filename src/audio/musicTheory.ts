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

// Diatonic step relative to Treble Clef bottom line (E4 = 0, F4 = 1, G4 = 2, ..., F5 = 8, ..., B5 = 11)
// C4 = -2 (1 ledger line below), D4 = -1 (below line 1), A5 = 10 (1 ledger line above)
const PITCH_CLASS_TO_DIATONIC_OFFSET: number[] = [
  0, // C
  0, // C#
  1, // D
  1, // D#
  2, // E
  3, // F
  3, // F#
  4, // G
  4, // G#
  5, // A
  5, // A#
  6, // B
];

export interface StaffPosition {
  diatonicStep: number; // E4 = 0, G4 = 2, B4 = 4, D5 = 6, F5 = 8
  hasSharp: boolean;
  ledgerLines: number[]; // diatonic steps where ledger lines must be drawn
  bilingualLabel: string; // e.g., "Do4 / C4"
  mnemonic: string; // Short Spanish mnemonic rule shown under live staff
  positionHint: string; // Spanish pedagogical hint for quiz mode
}

const NATURAL_POSITION_DESCRIPTIONS: Record<number, string> = {
  [-2]: 'en la primera línea adicional inferior',
  [-1]: 'justo debajo de la primera línea',
  0: 'en la primera línea',
  1: 'en el primer espacio',
  2: 'en la segunda línea',
  3: 'en el segundo espacio',
  4: 'en la tercera línea',
  5: 'en el tercer espacio',
  6: 'en la cuarta línea',
  7: 'en el cuarto espacio',
  8: 'en la quinta línea',
  9: 'justo encima de la quinta línea',
  10: 'en la primera línea adicional superior',
  11: 'encima de la línea adicional superior',
};

const NATURAL_MNEMONICS: Record<number, string> = {
  [-2]: 'Primera línea adicional inferior, el famoso Do central',
  [-1]: 'Debajo de la primera línea, justo antes de Mi',
  0: 'Primera línea del pentagrama (Mi · Sol · Si · Re · Fa)',
  1: 'Primer espacio del pentagrama (Fa · La · Do · Mi)',
  2: 'Segunda línea, donde nace la clave de Sol',
  3: 'Segundo espacio, la nota de afinación (440 Hz)',
  4: 'Tercera línea, exactamente el centro del pentagrama',
  5: 'Tercer espacio, un Do una octava más aguda',
  6: 'Cuarta línea del pentagrama',
  7: 'Cuarto espacio, la parte más alta de Fa · La · Do · Mi',
  8: 'Quinta línea, la línea superior del pentagrama',
  9: 'Encima de la quinta línea, el Sol agudo',
  10: 'Primera línea adicional superior',
  11: 'Sobre la primera línea adicional superior',
};

export function getStaffPosition(note: PianoNote): StaffPosition {
  const diatonicOffset = PITCH_CLASS_TO_DIATONIC_OFFSET[note.pitchClass];
  // C4 = MIDI 60 -> octave 4, diatonic index from C0 = octave * 7 + offset
  // E4 = 4 * 7 + 2 = 30, so subtract 30 so E4 = 0
  const diatonicStep = note.octave * 7 + diatonicOffset - 30;
  const ledgerLines: number[] = [];

  if (diatonicStep <= -2) {
    for (let s = -2; s >= diatonicStep; s -= 2) {
      ledgerLines.push(s);
    }
  }
  if (diatonicStep >= 10) {
    for (let s = 10; s <= diatonicStep; s += 2) {
      ledgerLines.push(s);
    }
  }

  const baseSpanish = note.shortName.replace('#', '');
  const description =
    NATURAL_POSITION_DESCRIPTIONS[diatonicStep] ?? 'en el pentagrama';
  const baseMnemonic =
    NATURAL_MNEMONICS[diatonicStep] ?? 'Nota dentro del rango del teclado';

  return {
    diatonicStep,
    hasSharp: note.isBlack,
    ledgerLines,
    bilingualLabel: `${note.spanishName} / ${note.id}`,
    mnemonic: note.isBlack
      ? `Misma posición que ${baseSpanish}${note.octave}, elevada medio tono (♯)`
      : baseMnemonic,
    positionHint: note.isBlack
      ? `Esa nota lleva sostenido y está ${description}. Busca la tecla ${note.keyLabel} (${note.spanishName}).`
      : `Esa nota está ${description}, es un ${baseSpanish}. Busca la tecla ${note.keyLabel} (${note.spanishName}).`,
  };
}

export const NATURAL_PIANO_NOTES: PianoNote[] = PIANO_NOTES.filter(
  (note) => !note.isBlack
);

// Quiz range strictly between Do4 (MIDI 60) and Sol5 (MIDI 79), natural notes
export const QUIZ_NATURAL_NOTES: PianoNote[] = NATURAL_PIANO_NOTES.filter(
  (note) => note.midi >= 60 && note.midi <= 79
);

export type TheoryLessonId =
  | 'c-major-scale'
  | 'tones-semitones'
  | 'basic-intervals'
  | 'first-chord';

export interface TheoryLessonMeta {
  id: TheoryLessonId;
  shortTitle: string;
  title: string;
  description: string;
}

export const THEORY_LESSONS: TheoryLessonMeta[] = [
  {
    id: 'c-major-scale',
    shortTitle: 'Lección 1: Do Central y Escala',
    title: 'Lección 1: Do Central y escala de Do Mayor',
    description: 'Ubica el Do4 y recorre nota por nota hasta Do5.',
  },
  {
    id: 'tones-semitones',
    shortTitle: 'Lección 2: Tonos y Semitonos',
    title: 'Lección 2: Tonos y Semitonos',
    description: 'Diferencia teclas contiguas (semitono) y con una negra en medio (tono).',
  },
  {
    id: 'basic-intervals',
    shortTitle: 'Lección 3: Intervalos',
    title: 'Lección 3: Intervalos',
    description: 'Toca una Tercera Mayor y una Quinta Justa escuchando su carácter.',
  },
  {
    id: 'first-chord',
    shortTitle: 'Lección 4: Tu primer acorde',
    title: 'Lección 4: Tu primer acorde (Do Mayor)',
    description: 'Presiona Do, Mi y Sol al mismo tiempo.',
  },
];

export const C_MAJOR_SCALE_SEQUENCE = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];

export interface GuidedStepDef {
  noteId: string;
  label: string;
  prompt: string;
  detail: string;
  successNote: string;
}

export const TONES_SEMITONES_STEPS: GuidedStepDef[] = [
  {
    noteId: 'E4',
    label: 'Mi4',
    prompt: 'Semitono · Paso 1: Toca Mi4 (tecla dorada).',
    detail: 'Observa que junto a Mi4 no hay tecla negra a la derecha.',
    successNote: 'Ahora toca Fa4, la tecla pegada a su derecha.',
  },
  {
    noteId: 'F4',
    label: 'Fa4',
    prompt: 'Semitono · Paso 2: Toca Fa4 (tecla contigua).',
    detail: 'Dos teclas sin ninguna intermedia siempre forman un semitono (1 paso).',
    successNote: '¡Bien! Ahora probemos un tono completo desde Do4.',
  },
  {
    noteId: 'C4',
    label: 'Do4',
    prompt: 'Tono completo · Paso 3: Toca Do4 (tecla dorada).',
    detail: 'Fíjate en la tecla negra Do#4 que separa Do4 de Re4.',
    successNote: 'Ahora salta a Re4 dejando esa negra en medio.',
  },
  {
    noteId: 'D4',
    label: 'Re4',
    prompt: 'Tono completo · Paso 4: Toca Re4 (2 semitonos arriba).',
    detail: 'Al haber una tecla negra en medio (Do#4), la distancia es un tono completo.',
    successNote: '¡Completaste la diferencia entre semitono y tono!',
  },
];

export const INTERVALS_STEPS: GuidedStepDef[] = [
  {
    noteId: 'C4',
    label: 'Do4',
    prompt: 'Tercera Mayor · Paso 1: Toca la nota base Do4.',
    detail: 'Primero escucha el punto de partida antes de saltar.',
    successNote: 'Ahora salta 4 semitonos hacia Mi4.',
  },
  {
    noteId: 'E4',
    label: 'Mi4',
    prompt: 'Tercera Mayor · Paso 2: Toca Mi4 (4 semitonos).',
    detail: 'La Tercera Mayor suena alegre, brillante y luminosa (base de acordes mayores).',
    successNote: '¡Exacto! Ahora escucha la Quinta Justa desde Do4.',
  },
  {
    noteId: 'C4',
    label: 'Do4',
    prompt: 'Quinta Justa · Paso 3: Toca de nuevo Do4.',
    detail: 'Volvemos al centro tonal para medir el intervalo más estable.',
    successNote: 'Ahora salta 7 semitonos hasta Sol4.',
  },
  {
    noteId: 'G4',
    label: 'Sol4',
    prompt: 'Quinta Justa · Paso 4: Toca Sol4 (7 semitonos).',
    detail: 'La Quinta Justa suena abierta, firme, poderosa y épica.',
    successNote: '¡Dominaste la Tercera Mayor y la Quinta Justa!',
  },
];


