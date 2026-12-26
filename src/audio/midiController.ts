export interface MidiCallbacks {
  onNoteOn: (midi: number) => void;
  onNoteOff: (midi: number) => void;
  onConnectionChange?: (connectedCount: number) => void;
}

/**
 * Lightweight native Web MIDI API helper.
 * Gracefully no-ops if the browser does not support Web MIDI or access is denied.
 */
export function attachMidiListener(callbacks: MidiCallbacks): () => void {
  if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) {
    return () => {};
  }

  let disposed = false;
  let midiAccess: MIDIAccess | null = null;
  const attachedInputs: MIDIInput[] = [];

  const handleMessage = (event: MIDIMessageEvent) => {
    const data = event.data;
    if (!data || data.length < 2) return;
    const status = data[0] & 0xf0;
    const noteNumber = data[1];
    const velocity = data.length > 2 ? data[2] : 0;

    if (status === 0x90 && velocity > 0) {
      callbacks.onNoteOn(noteNumber);
    } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
      callbacks.onNoteOff(noteNumber);
    }
  };

  const syncInputs = () => {
    if (!midiAccess || disposed) return;

    while (attachedInputs.length > 0) {
      const oldInput = attachedInputs.pop();
      if (oldInput) {
        oldInput.removeEventListener('midimessage', handleMessage);
      }
    }

    let count = 0;
    midiAccess.inputs.forEach((input) => {
      if (input.state === 'connected') {
        input.addEventListener('midimessage', handleMessage);
        attachedInputs.push(input);
        count += 1;
      }
    });

    callbacks.onConnectionChange?.(count);
  };

  const requestAccess = (
    navigator as Navigator & {
      requestMIDIAccess?: () => Promise<MIDIAccess>;
    }
  ).requestMIDIAccess;

  if (!requestAccess) {
    return () => {};
  }

  requestAccess
    .call(navigator)
    .then((access) => {
      if (disposed) return;
      midiAccess = access;
      syncInputs();
      midiAccess.addEventListener('statechange', syncInputs);
    })
    .catch(() => {
      // Silently ignore if MIDI permission is blocked or unavailable in iframe
    });

  return () => {
    disposed = true;
    while (attachedInputs.length > 0) {
      const input = attachedInputs.pop();
      if (input) {
        input.removeEventListener('midimessage', handleMessage);
      }
    }
    if (midiAccess) {
      midiAccess.removeEventListener('statechange', syncInputs);
    }
  };
}
