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
  p.routine = [{ id: 'a', emoji: '🚽', label: 'Baño', enabled: true, videoId: 'm-1' }];
  p.reminders = { ...p.reminders, sound: 'custom', customSoundId: 'm-2', customSoundName: 'tema.mp3' };
  const again = parseBackup(JSON.parse(JSON.stringify(saved)))!.profiles[0];
  assert.equal(again.tokens.balance, 7);
  assert.equal(again.routine[0].videoId, 'm-1');
  assert.equal(again.reminders.sound, 'custom');
  assert.equal(again.reminders.customSoundId, 'm-2');
});

test('un sonido desconocido vuelve a Estrellita', () => {
  assert.equal(withReminderDefaults({ ...(oldProfile.reminders as any), sound: 'rock' }).sound, 'estrellita');
});

test('al importar un perfil nuevo llega sin videos, sin canción propia y con avisos apagados', () => {
  const current = parseBackup(v2([]))!;
  const imported = parseBackup(v2([oldProfile]))!;
  imported.profiles[0].routine[0].videoId = 'm-9';
  imported.profiles[0].reminders = { ...imported.profiles[0].reminders, sound: 'custom', customSoundId: 'm-3', customSoundName: 'x' };
  imported.profiles[0].tokens = applyTokens(imported.profiles[0].tokens, 4, 'x');
  const { data, addedProfiles } = mergeData(current, imported);
  const p = data.profiles[0];
  assert.equal(addedProfiles, 1);
  assert.equal(p.routine[0].videoId, undefined);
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
