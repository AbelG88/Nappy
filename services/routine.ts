import { RoutineMode, RoutineStep } from '../types';

/** Pasos de fábrica de la rutina de pictos. Cada uno puede llevar una foto propia en lugar del dibujo. */
export const DEFAULT_ROUTINE: RoutineStep[] = [
  { id: 'go', emoji: '🚶', label: 'Vamos al baño', enabled: true },
  { id: 'pants', emoji: '👖', label: 'Bajamos el pantalón', enabled: true },
  { id: 'sit', emoji: '🚽', label: 'Nos sentamos en el inodoro', enabled: true },
  { id: 'do', emoji: '💧', label: 'Hacemos pis o caca', enabled: true },
  { id: 'wipe', emoji: '🧻', label: 'Nos limpiamos', enabled: true },
  { id: 'flush', emoji: '🌊', label: 'Tiramos la cadena', enabled: true },
  { id: 'wash', emoji: '🧼', label: 'Nos lavamos las manos', enabled: true },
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
