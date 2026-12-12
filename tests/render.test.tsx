import React from 'react';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToString as rawRender } from 'react-dom/server';
import TokenBoard from '../components/TokenBoard';
import RoutinePlayer from '../components/RoutinePlayer';
import RoutineSettings from '../components/RoutineSettings';
import ReminderSettings from '../components/ReminderSettings';
import LockScreen from '../components/LockScreen';
import { applyTokens, defaultTokens } from '../services/tokens';
import { defaultRoutine } from '../services/routine';
import { defaultReminders } from '../services/reminders';

// Pruebas de humo: cada pantalla nueva se dibuja sin errores.
const renderToString = (el: React.ReactElement) => rawRender(el).replace(/<!-- -->/g, '');
const noop = () => {};

test('tablero de fichas', () => {
  const html = renderToString(<TokenBoard tokens={applyTokens(defaultTokens(), 4, 'x')} childName="Mateo" onChange={noop} onClose={noop} />);
  assert.match(html, /Fichas de Mateo/);
  assert.match(html, /Faltan 1 para/);
});

test('rutina de pictos para el peque', () => {
  const html = renderToString(<RoutinePlayer mode="pictos" steps={defaultRoutine()} childName="Mateo" rewardTokens={1} onClose={noop} />);
  assert.match(html, /Vamos al baño/);
  assert.match(html, /Siguiente/);
});

test('ajustes de la rutina y de los recordatorios', () => {
  assert.match(renderToString(<RoutineSettings value={{ routine: defaultRoutine(), routineMode: 'pictos' }} onChange={noop} onPreview={noop} />), /Usar una foto/);
  assert.match(renderToString(<RoutineSettings value={{ routine: defaultRoutine(), routineMode: 'video' }} onChange={noop} onPreview={noop} />), /Grabar o elegir el video/);
  assert.match(renderToString(<ReminderSettings value={{ ...defaultReminders(), enabled: true }} onChange={noop} childName="Mateo" />), /Música de la alarma/);
});

test('pantalla para quien tenía PIN', () => {
  const store: Record<string, string> = {};
  (globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
  assert.match(renderToString(<LockScreen mode="legacy-pin" onUnlocked={noop} onWiped={noop} />), /Nappy ya no pide PIN/);
  assert.match(renderToString(<LockScreen mode="nokey" onUnlocked={noop} onWiped={noop} />), /Restaurar desde un backup/);
});

test('videomodelado sin video cargado muestra los pictos', () => {
  const html = renderToString(<RoutinePlayer mode="video" steps={defaultRoutine()} childName="Mateo" rewardTokens={0} onClose={noop} />);
  assert.match(html, /Vamos al baño/);
});

test('el aviso de backup no pide contraseña', async () => {
  const { default: BackupDialog } = await import('../components/BackupDialog');
  const html = renderToString(<BackupDialog notice onExport={async () => false} onClose={noop} onAcknowledge={noop} onBackupNow={noop} />);
  assert.match(html, /Hacer el backup ahora/);
  assert.doesNotMatch(html, /Contraseña del backup/);
});

test('la rutina tiene botones para ir atrás y adelante', () => {
  const html = renderToString(<RoutinePlayer mode="pictos" steps={defaultRoutine()} childName="Mateo" rewardTokens={0} onClose={noop} />);
  assert.match(html, /Paso anterior/);
  assert.match(html, /Paso siguiente/);
  assert.match(html, /Ir al paso 3/);
});
