import { RoutineMode, RoutineStep } from '../types';

/** Máximo de pictos por paso (más no se distinguen en pantalla). */
export const MAX_PICTOS = 3;

/** Partes de un emoji que no se ven solas: tono de piel, variación, unión (ZWJ), tecla. Sueltas se ven como un cuadrado. */
const LONE_MODIFIER = /^[\u200d\ufe0f\ufe0e\u20e3\u{1f3fb}-\u{1f3ff}]+$/u;

/**
 * Separa un texto en pictos (caracteres visibles): un emoji compuesto como ⬇️ o 👍🏽 cuenta como uno.
 * Se ignoran espacios y los modificadores sueltos (por ejemplo un tono de piel solo, que se ve como un cuadrado).
 */
export const pictosOf = (text: string): string[] => {
  const t = (text ?? '').replace(/\s+/g, '');
  if (!t) return [];
  const Seg = (Intl as any).Segmenter;
  if (Seg) {
    return Array.from(new Seg('es', { granularity: 'grapheme' }).segment(t), (x: any) => x.segment as string)
      .filter(p => !LONE_MODIFIER.test(p));
  }
  // Sin Segmenter: une variaciones, tonos de piel y uniones (ZWJ) al carácter anterior.
  const out: string[] = [];
  for (const ch of t) {
    const join = /[\u200d\ufe0f\u20e3]|[\u{1f3fb}-\u{1f3ff}]/u.test(ch) || out[out.length - 1]?.endsWith('\u200d');
    if (join && out.length) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out.filter(p => !LONE_MODIFIER.test(p));
};

/** Suma uno o más pictos al paso (hasta MAX_PICTOS en total). */
export const addPicto = (emoji: string, picto: string): string => {
  const list = pictosOf(emoji);
  return [...list, ...pictosOf(picto)].slice(0, Math.max(MAX_PICTOS, list.length)).join('') || '⭐';
};

/** Quita el picto en la posición `index`; si no queda ninguno, vuelve la estrella. */
export const removePicto = (emoji: string, index: number): string => {
  const list = pictosOf(emoji).filter((_, i) => i !== index);
  return list.length ? list.join('') : '⭐';
};

export const DEFAULT_ROUTINE: RoutineStep[] = [
  { id: 'go', emoji: '🚶', label: 'Vamos al baño', enabled: true },
  { id: 'pants', emoji: '⬇️👖', label: 'Bajamos el pantalón', enabled: true },
  { id: 'sit', emoji: '🚽', label: 'Nos sentamos en el inodoro', enabled: true },
  { id: 'do', emoji: '🚽💩', label: 'Hacemos pis o caca', enabled: true },
  { id: 'wipe', emoji: '🧻', label: 'Nos limpiamos', enabled: true },
  { id: 'flush', emoji: '👉🚽', label: 'Tiramos la cadena', enabled: true },
  { id: 'wash', emoji: '🧼🙌', label: 'Nos lavamos las manos', enabled: true },
];

export const defaultRoutine = (): RoutineStep[] => DEFAULT_ROUTINE.map(s => ({ ...s }));

const isStep = (x: any): x is RoutineStep =>
  !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.label === 'string';

/** Completa la rutina guardada (perfiles de versiones anteriores no la tienen). */
export const withRoutineDefaults = (raw: unknown): RoutineStep[] => {
  if (!Array.isArray(raw) || raw.length === 0) return defaultRoutine();
  const steps = raw.filter(isStep).map(s => {
    let emoji = typeof s.emoji === 'string' && s.emoji ? s.emoji : '⭐';
    let label = s.label;
    // La versión 1.3.0 mostraba una silla para sentarse: tiene que ser el inodoro.
    if (s.id === 'sit' && emoji === '🪑') emoji = '🚽';
    if (s.id === 'sit' && label === 'Nos sentamos') label = 'Nos sentamos en el inodoro';
    if (s.id === 'go' && emoji === '🚽') emoji = '🚶';
    // Los pasos de fábrica de la 1.3.0 tenían un solo picto: se completan como en los nuevos.
    if (s.id === 'pants' && emoji === '👖') emoji = '⬇️👖';
    if (s.id === 'flush' && emoji === '🌊') emoji = '👉🚽';
    if (s.id === 'wash' && emoji === '🧼') emoji = '🧼🙌';
    // Hasta la 1.3.2 "Hacemos pis o caca" era una gota: se confundía con agua. Ahora es el inodoro.
    if (s.id === 'do' && emoji === '💧') emoji = '🚽💩';
    // Pictos rotos por la versión anterior (se cortaba un emoji compuesto a la mitad).
    emoji = pictosOf(emoji).slice(0, MAX_PICTOS).join('') || '⭐';
    return {
      id: s.id,
      emoji,
      label,
      enabled: s.enabled !== false,
      ...(typeof s.imageId === 'string' ? { imageId: s.imageId } : {}),
    };
  });
  return steps.length ? steps : defaultRoutine();
};

/** Pasos que se muestran al peque. */
export const activeSteps = (steps: RoutineStep[]): RoutineStep[] => steps.filter(s => s.enabled);

/** Las fotos viven en cada celular: al importar un perfil de otro, los pasos llegan sin foto. */
export const stripImages = (steps: RoutineStep[]): RoutineStep[] => steps.map(({ imageId, ...rest }) => rest);

export const withRoutineMode = (raw: unknown): RoutineMode => (raw === 'video' ? 'video' : 'pictos');

export const ROUTINE_MODES: { value: RoutineMode; label: string; emoji: string }[] = [
  { value: 'pictos', label: 'Rutina de pictos', emoji: '🖼️' },
  { value: 'video', label: 'Videomodelado', emoji: '🎬' },
];
