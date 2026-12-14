import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyTokens, defaultTokens, nextReward, redeemReward, tokensForLog, withTokenDefaults, HISTORY_LIMIT } from '../services/tokens';

test('un logro da fichas, con extra si avisó solo', () => {
  const t = defaultTokens();
  assert.equal(tokensForLog(t, { success: true }).amount, 2);
  assert.equal(tokensForLog(t, { success: true, initiative: 'asked' }).amount, 3);
  assert.equal(tokensForLog(t, { success: false }).amount, 1);
});

test('un accidente no suma ni resta', () => {
  assert.equal(tokensForLog(defaultTokens(), { success: false, accident: true }).amount, 0);
});

test('con las fichas apagadas no se suma nada', () => {
  assert.equal(tokensForLog({ ...defaultTokens(), enabled: false }, { success: true }).amount, 0);
});

test('el saldo nunca baja de cero y queda anotado', () => {
  let t = applyTokens(defaultTokens(), 3, 'x', 1000);
  assert.equal(t.balance, 3);
  assert.equal(t.history[0].delta, 3);
  t = applyTokens(t, -10, 'corrección', 2000);
  assert.equal(t.balance, 0);
  assert.equal(t.history[0].delta, -3);
  assert.equal(applyTokens(t, -1, 'nada'), t);
});

test('canjear descuenta solo si alcanza', () => {
  const t = applyTokens(defaultTokens(), 4, 'x');
  assert.equal(redeemReward(t, 'story'), null); // cuesta 5
  const after = redeemReward(t, 'sticker'); // cuesta 3
  assert.ok(after);
  assert.equal(after!.balance, 1);
  assert.match(after!.history[0].reason, /Canjeó/);
});

test('próximo premio y cuánto falta', () => {
  const t = applyTokens(defaultTokens(), 4, 'x');
  const n = nextReward(t);
  assert.equal(n?.reward.id, 'story');
  assert.equal(n?.missing, 1);
});

test('el historial no crece sin límite', () => {
  let t = defaultTokens();
  for (let i = 0; i < HISTORY_LIMIT + 20; i++) t = applyTokens(t, 1, 'x', i);
  assert.equal(t.history.length, HISTORY_LIMIT);
  assert.equal(t.balance, HISTORY_LIMIT + 20);
});

test('perfiles viejos o datos raros reciben valores por defecto', () => {
  assert.deepEqual(withTokenDefaults(undefined), defaultTokens());
  const t = withTokenDefaults({ balance: -5, perSuccess: 'mucho', rewards: [{ id: 'a', label: 'A', cost: 0 }, { nope: true }] });
  assert.equal(t.balance, 0);
  assert.equal(t.perSuccess, 2);
  assert.equal(t.rewards.length, 1);
  assert.equal(t.rewards[0].cost, 1);
});

test('los premios de fábrica son actividades, sin comida ni pantallas', () => {
  const labels = defaultTokens().rewards.map(r => r.label.toLowerCase()).join(' ');
  assert.doesNotMatch(labels, /chocolate|helado|golosina|caramelo|tele|tablet|celu/);
  assert.match(labels, /cuento/);
  assert.match(labels, /plaza/);
});

test('los premios que ya cargó el adulto no se tocan', () => {
  const t = withTokenDefaults({ rewards: [{ id: 'x', emoji: '🍫', label: 'Chocolate', cost: 5 }] });
  assert.equal(t.rewards.length, 1);
  assert.equal(t.rewards[0].label, 'Chocolate');
});
