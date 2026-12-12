import { AlarmSound } from '../types';

/**
 * Alarmas con música. Las melodías se generan con Web Audio (sin archivos ni derechos de autor);
 * la canción propia se reproduce con un <audio>.
 *
 * Los navegadores no dejan sonar audio hasta que la persona toca la pantalla al menos una vez,
 * así que `installAudioUnlock` prepara el audio con el primer toque.
 */

export const SOUND_OPTIONS: { value: AlarmSound; label: string; emoji: string }[] = [
  { value: 'estrellita', label: 'Estrellita', emoji: '⭐' },
  { value: 'campanitas', label: 'Campanitas', emoji: '🔔' },
  { value: 'marcha', label: 'Marchita', emoji: '🥁' },
  { value: 'custom', label: 'Mi canción', emoji: '🎵' },
  { value: 'none', label: 'Sin música', emoji: '🔕' },
];

/** La alarma deja de sonar sola a los 2 minutos (la ventana queda abierta). */
export const ALARM_MAX_MS = 2 * 60 * 1000;
/** Minutos de "Posponer". */
export const SNOOZE_MINUTES = 5;

type Note = [midi: number, beats: number];
interface Melody {
  bpm: number;
  wave: OscillatorType;
  /** Campana: ataque rápido y cola larga. */
  bell?: boolean;
  notes: Note[];
}

// "Estrellita, ¿dónde estás?": melodía tradicional, de dominio público.
const C = 72, D = 74, E = 76, F = 77, G = 79, A = 81, R = 0;
const MELODIES: Record<Exclude<AlarmSound, 'none' | 'custom'>, Melody> = {
  estrellita: {
    bpm: 132,
    wave: 'triangle',
    notes: [
      [C, 1], [C, 1], [G, 1], [G, 1], [A, 1], [A, 1], [G, 2],
      [F, 1], [F, 1], [E, 1], [E, 1], [D, 1], [D, 1], [C, 2],
      [G, 1], [G, 1], [F, 1], [F, 1], [E, 1], [E, 1], [D, 2],
      [G, 1], [G, 1], [F, 1], [F, 1], [E, 1], [E, 1], [D, 2],
      [C, 1], [C, 1], [G, 1], [G, 1], [A, 1], [A, 1], [G, 2],
      [F, 1], [F, 1], [E, 1], [E, 1], [D, 1], [D, 1], [C, 2],
    ],
  },
  // Melodías propias de Nappy.
  campanitas: {
    bpm: 160,
    wave: 'sine',
    bell: true,
    notes: [
      [C + 12, 1], [G, 1], [E, 1], [G, 1], [C + 12, 2], [R, 1],
      [D + 12, 1], [A, 1], [F, 1], [A, 1], [D + 12, 2], [R, 1],
      [E + 12, 1], [C + 12, 1], [G, 1], [C + 12, 1], [E + 12, 2], [D + 12, 1], [C + 12, 3], [R, 2],
    ],
  },
  marcha: {
    bpm: 150,
    wave: 'square',
    notes: [
      [C, 1], [C, 0.5], [C, 0.5], [E, 1], [G, 1], [E, 1], [C, 1], [G - 12, 2],
      [D, 1], [D, 0.5], [D, 0.5], [F, 1], [A, 1], [G, 1], [E, 1], [C, 2],
      [G, 1], [A, 1], [G, 1], [E, 1], [F, 1], [D, 1], [C, 2], [R, 2],
    ],
  },
};

let ctx: AudioContext | null = null;

const getCtx = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const Ctor: typeof AudioContext | undefined = window.AudioContext ?? (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    try { ctx = new Ctor(); } catch { return null; }
  }
  return ctx;
};

/** Desbloquea el audio. Llamar desde un toque de la persona. */
export const unlockAudio = (): void => {
  const c = getCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
};

/** Con cada toque en la pantalla se mantiene el audio listo para que la alarma pueda sonar. */
export const installAudioUnlock = (): (() => void) => {
  const handler = () => unlockAudio();
  document.addEventListener('pointerdown', handler, true);
  document.addEventListener('keydown', handler, true);
  return () => {
    document.removeEventListener('pointerdown', handler, true);
    document.removeEventListener('keydown', handler, true);
  };
};

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Programa la melodía una vez y devuelve cuánto dura (en segundos). */
const scheduleMelody = (c: AudioContext, m: Melody, out: AudioNode, start: number): number => {
  const beat = 60 / m.bpm;
  let t = start;
  for (const [midi, beats] of m.notes) {
    const dur = beats * beat;
    if (midi > 0) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = m.wave;
      osc.frequency.value = freq(midi);
      const peak = m.wave === 'square' ? 0.12 : 0.35;
      const tail = m.bell ? Math.max(dur, 0.9) : dur * 0.9;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + tail + 0.05);
    }
    t += dur;
  }
  return t - start;
};

const vibrate = (pattern: number[] | number) => {
  try { navigator.vibrate?.(pattern); } catch { /* sin vibración */ }
};

export interface AlarmHandle {
  stop: () => void;
}

/**
 * Hace sonar la alarma en bucle hasta `stop()` o hasta ALARM_MAX_MS.
 * `custom` es la canción propia (si eligió "Mi canción"); si no se puede reproducir, suena Estrellita.
 */
export const playAlarm = (sound: AlarmSound, custom?: Blob | null, opts: { loop?: boolean } = {}): AlarmHandle => {
  const loop = opts.loop !== false;
  let stopped = false;
  const timers: number[] = [];
  let audioEl: HTMLAudioElement | null = null;
  let url: string | null = null;
  let master: GainNode | null = null;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    timers.forEach(id => clearTimeout(id));
    if (audioEl) { audioEl.pause(); audioEl.src = ''; }
    if (url) URL.revokeObjectURL(url);
    if (master && ctx) {
      try {
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.1);
        const m = master;
        setTimeout(() => m.disconnect(), 200);
      } catch { /* ya desconectado */ }
    }
    try { navigator.vibrate?.(0); } catch { /* sin vibración */ }
  };

  if (sound === 'none') {
    vibrate([400, 200, 400]);
    return { stop };
  }

  const playMelody = (name: keyof typeof MELODIES) => {
    const c = getCtx();
    if (!c) return;
    c.resume().catch(() => {});
    master = c.createGain();
    master.gain.value = 1;
    master.connect(c.destination);
    const once = () => {
      if (stopped || !master) return;
      const dur = scheduleMelody(c, MELODIES[name], master, c.currentTime + 0.05);
      vibrate([300, 150, 300]);
      if (loop) timers.push(window.setTimeout(once, (dur + 1.2) * 1000));
    };
    once();
  };

  if (sound === 'custom' && custom) {
    url = URL.createObjectURL(custom);
    audioEl = new Audio(url);
    audioEl.loop = loop;
    audioEl.play().catch(err => {
      console.warn('No se pudo reproducir la canción propia', err);
      if (!stopped) playMelody('estrellita');
    });
    vibrate([300, 150, 300]);
  } else {
    playMelody(sound === 'custom' ? 'estrellita' : sound);
  }

  if (loop) timers.push(window.setTimeout(stop, ALARM_MAX_MS));
  return { stop };
};
