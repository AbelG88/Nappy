import { RoutineStep } from '../types';

/** Pasos de fábrica de la rutina del baño. Cada uno puede tener su video; si no, se muestra un dibujo animado. */
export const DEFAULT_ROUTINE: RoutineStep[] = [
  { id: 'go', emoji: '🚽', label: 'Vamos al baño', enabled: true },
  { id: 'pants', emoji: '👖', label: 'Bajamos el pantalón', enabled: true },
  { id: 'sit', emoji: '🪑', label: 'Nos sentamos', enabled: true },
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
  const steps = raw.filter(isStep).map(s => ({
    id: s.id,
    emoji: typeof s.emoji === 'string' && s.emoji ? s.emoji : '⭐',
    label: s.label,
    enabled: s.enabled !== false,
    ...(typeof s.videoId === 'string' ? { videoId: s.videoId } : {}),
  }));
  return steps.length ? steps : defaultRoutine();
};

/** Pasos que se muestran al peque. */
export const activeSteps = (steps: RoutineStep[]): RoutineStep[] => steps.filter(s => s.enabled);

/** Los videos viven en cada celular: al importar un perfil de otro, los pasos llegan sin video. */
export const stripVideos = (steps: RoutineStep[]): RoutineStep[] => steps.map(({ videoId, ...rest }) => rest);
