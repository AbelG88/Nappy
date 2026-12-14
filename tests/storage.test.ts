import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, mergeData } from '../services/storage';
import { DEFAULT_ROUTINE, withRoutineDefaults, activeSteps } from '../services/routine';
import { withReminderDefaults } from '../services/reminders';
import { applyTokens } from '../services/tokens';

const oldProfile = {
  id: 'p1', name: 'Mateo', sex: 'boy', ageMonths: 30, goal: 'both', nightDiaper: true, tellsNeed: 'sometimes',
  createdAt: 1, lastReminderSentAt: 0,
  reminders: { enabled: true, format: 'events', intervalMinutes: 120, events: [{ id: 'wake', label: 'Al levantarse', time: '07:30', enabled: true }], firedOn: {} },
};
const v2 = (profiles: any[], logs: any[] = []) => ({ version: 2, profiles, activeProfileId: profiles[0]?.id ?? null, logs, caregivers: [], settings: {} });

test('un respaldo de la versión anterior se abre con rutina, fichas y alarma por defecto', () => {
  const data = parseBackup(v2([oldProfile]))!;
  const p = data.profiles[0];
  assert.equal(p.routine.length, DEFAULT_ROUTINE.length);
  assert.equal(p.tokens.balance, 0);
  assert.equal(p.reminders.sound, 'estrellita');
  assert.equal(p.reminders.enabled, true);
  assert.equal(p.routineMode, 'pictos');
});

test('el formato v1 también recibe rutina y fichas', () => {
  const data = parseBackup({ logs: [{ id: 'l1', timestamp: 5, type: 'Pee', success: true, notes: '', caregiverId: 'c' }], caregivers: [], settings: { childName: 'Sofi' } })!;
  assert.equal(data.profiles[0].name, 'Sofi');
  assert.ok(data.profiles[0].routine.length > 0);
  assert.ok(data.profiles[0].tokens);
});

test('se conservan rutina, fichas y música guardadas', () => {
  const saved = parseBackup(v2([oldProfile]))!;
  const p = saved.profiles[0];
  p.tokens = applyTokens(p.tokens, 7, 'x');
  p.routine = [{ id: 'a', emoji: '🚽', label: 'Baño', enabled: true, imageId: 'm-1' }];
  p.routineMode = 'video';
  p.modelVideoId = 'm-5';
  p.reminders = { ...p.reminders, sound: 'custom', customSoundId: 'm-2', customSoundName: 'tema.mp3' };
  const again = parseBackup(JSON.parse(JSON.stringify(saved)))!.profiles[0];
  assert.equal(again.tokens.balance, 7);
  assert.equal(again.routine[0].imageId, 'm-1');
  assert.equal(again.routineMode, 'video');
  assert.equal(again.modelVideoId, 'm-5');
  assert.equal(again.reminders.sound, 'custom');
  assert.equal(again.reminders.customSoundId, 'm-2');
});

test('un sonido desconocido vuelve a Estrellita', () => {
  assert.equal(withReminderDefaults({ ...(oldProfile.reminders as any), sound: 'rock' }).sound, 'estrellita');
});

test('al importar un perfil nuevo llega sin fotos ni video, sin canción propia y con avisos apagados', () => {
  const current = parseBackup(v2([]))!;
  const imported = parseBackup(v2([oldProfile]))!;
  imported.profiles[0].routine[0].imageId = 'm-9';
  imported.profiles[0].routineMode = 'video';
  imported.profiles[0].modelVideoId = 'm-8';
  imported.profiles[0].reminders = { ...imported.profiles[0].reminders, sound: 'custom', customSoundId: 'm-3', customSoundName: 'x' };
  imported.profiles[0].tokens = applyTokens(imported.profiles[0].tokens, 4, 'x');
  const { data, addedProfiles } = mergeData(current, imported);
  const p = data.profiles[0];
  assert.equal(addedProfiles, 1);
  assert.equal(p.routine[0].imageId, undefined);
  assert.equal(p.routineMode, 'pictos');
  assert.equal(p.modelVideoId, undefined);
  assert.equal(p.reminders.sound, 'estrellita');
  assert.equal(p.reminders.customSoundId, undefined);
  assert.equal(p.reminders.enabled, false);
  assert.equal(p.tokens.balance, 4);
});

test('al importar un perfil que ya existe se mantienen las fichas locales', () => {
  const current = parseBackup(v2([oldProfile]))!;
  current.profiles[0].tokens = applyTokens(current.profiles[0].tokens, 2, 'x');
  const imported = parseBackup(v2([oldProfile]))!;
  imported.profiles[0].tokens = applyTokens(imported.profiles[0].tokens, 9, 'x');
  const { data } = mergeData(current, imported);
  assert.equal(data.profiles[0].tokens.balance, 2);
});

test('rutina: pasos apagados no se muestran y datos raros vuelven a los de fábrica', () => {
  const steps = withRoutineDefaults([{ id: 'a', label: 'A', enabled: false }, { id: 'b', label: 'B' }, { foo: 1 }]);
  assert.equal(steps.length, 2);
  assert.deepEqual(activeSteps(steps).map(s => s.id), ['b']);
  assert.equal(withRoutineDefaults('x').length, DEFAULT_ROUTINE.length);
});

test('el paso de sentarse es el inodoro, también en rutinas guardadas con la silla', () => {
  const sit = DEFAULT_ROUTINE.find(s => s.id === 'sit')!;
  assert.equal(sit.emoji, '🚽');
  const old = withRoutineDefaults([
    { id: 'go', emoji: '🚽', label: 'Vamos al baño', enabled: true },
    { id: 'sit', emoji: '🪑', label: 'Nos sentamos', enabled: true },
    { id: 'mine', emoji: '🪑', label: 'Mi paso', enabled: true },
  ]);
  assert.equal(old[0].emoji, '🚶');
  assert.equal(old[1].emoji, '🚽');
  assert.equal(old[1].label, 'Nos sentamos en el inodoro');
  assert.equal(old[2].emoji, '🪑'); // un paso propio no se toca
});

test('varios pictos por paso: se separan bien los emojis compuestos', async () => {
  const { pictosOf, addPicto, removePicto, MAX_PICTOS } = await import('../services/routine');
  assert.deepEqual(pictosOf('⬇️👖'), ['⬇️', '👖']);
  assert.deepEqual(pictosOf('👉🏽🚽'), ['👉🏽', '🚽']);
  assert.equal(addPicto('⬇️', '👖'), '⬇️👖');
  assert.equal(addPicto('🧼🙌🚰', '⭐'), '🧼🙌🚰'); // máximo 3
  assert.equal(MAX_PICTOS, 3);
  assert.equal(removePicto('⬇️👖', 0), '👖');
  assert.equal(removePicto('👖', 0), '⭐');
});

test('pasos de fábrica con dos pictos y arreglo de pictos rotos', () => {
  assert.equal(DEFAULT_ROUTINE.find(s => s.id === 'pants')!.emoji, '⬇️👖');
  assert.equal(DEFAULT_ROUTINE.find(s => s.id === 'flush')!.emoji, '👉🚽');
  const fixed = withRoutineDefaults([
    { id: 'pants', emoji: '👖', label: 'x', enabled: true },
    { id: 'flush', emoji: '🌊', label: 'x', enabled: true },
    { id: 'mine', emoji: '️👖', label: 'roto', enabled: true },
  ]);
  assert.equal(fixed[0].emoji, '⬇️👖');
  assert.equal(fixed[1].emoji, '👉🚽');
  assert.equal(fixed[2].emoji, '👖');
});

test('un tono de piel suelto no queda como picto (se veía como un cuadrado)', async () => {
  const { pictosOf, addPicto } = await import('../services/routine');
  assert.deepEqual(pictosOf('🏽🚻'), ['🚻']);
  assert.equal(addPicto('🚻', '🏽'), '🚻');
  assert.equal(addPicto('🚶', '🚻🧻👖'), '🚶🚻🧻'); // se suman varios de una, hasta 3
  assert.equal(withRoutineDefaults([{ id: 'go', emoji: '🏼🚻', label: 'Vamos al baño', enabled: true }])[0].emoji, '🚻');
});

test('"Hacemos pis o caca" ya no es una gota (se confundía con agua)', () => {
  assert.equal(DEFAULT_ROUTINE.find(s => s.id === 'do')!.emoji, '🚽💩');
  const fixed = withRoutineDefaults([
    { id: 'do', emoji: '💧', label: 'Hacemos pis o caca', enabled: true },
    { id: 'mine', emoji: '💧', label: 'Tomamos agua', enabled: true },
  ]);
  assert.equal(fixed[0].emoji, '🚽💩');
  assert.equal(fixed[1].emoji, '💧'); // un paso propio no se toca
});
