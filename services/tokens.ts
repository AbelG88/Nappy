import { BathroomLog, Reward, TokenEconomy, TokenMovement } from '../types';

/** Premios de fábrica: actividades compartidas, sin comida ni pantallas. */
export const DEFAULT_REWARDS: Reward[] = [
  { id: 'sticker', emoji: '🌟', label: 'Una calcomanía', cost: 3 },
  { id: 'story', emoji: '📖', label: 'Un cuento extra', cost: 5 },
  { id: 'paint', emoji: '🎨', label: 'Pintar juntos', cost: 8 },
  { id: 'park', emoji: '🛝', label: 'Ir a la plaza', cost: 10 },
  { id: 'game', emoji: '🧩', label: 'Jugar juntos a lo que elija', cost: 15 },
];

/** Cuántos movimientos se guardan (los más viejos se descartan). */
export const HISTORY_LIMIT = 100;

export const defaultTokens = (): TokenEconomy => ({
  enabled: true,
  balance: 0,
  perSuccess: 2,
  perAttempt: 1,
  perRoutine: 1,
  perAsked: 1,
  rewards: DEFAULT_REWARDS.map(r => ({ ...r })),
  history: [],
});

const num = (v: unknown, fallback: number, min = 0, max = 99): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.min(max, Math.max(min, n));
};

/** Completa la economía de fichas guardada (perfiles de versiones anteriores no la tienen). */
export const withTokenDefaults = (raw: any): TokenEconomy => {
  const base = defaultTokens();
  if (!raw || typeof raw !== 'object') return base;
  const rewards: Reward[] = Array.isArray(raw.rewards)
    ? raw.rewards
        .filter((r: any) => r && typeof r.id === 'string' && typeof r.label === 'string')
        .map((r: any) => ({ id: r.id, emoji: typeof r.emoji === 'string' && r.emoji ? r.emoji : '🎁', label: r.label, cost: num(r.cost, 5, 1, 999) }))
    : base.rewards;
  const history: TokenMovement[] = Array.isArray(raw.history)
    ? raw.history.filter((h: any) => h && typeof h.id === 'string' && typeof h.delta === 'number').slice(0, HISTORY_LIMIT)
    : [];
  return {
    enabled: raw.enabled !== false,
    balance: num(raw.balance, 0, 0, 99999),
    perSuccess: num(raw.perSuccess, base.perSuccess),
    perAttempt: num(raw.perAttempt, base.perAttempt),
    perRoutine: num(raw.perRoutine, base.perRoutine),
    perAsked: num(raw.perAsked, base.perAsked),
    rewards,
    history,
  };
};

/** Fichas que gana un registro: logro (+ extra si avisó solo), intento, y nada por accidente. */
export const tokensForLog = (t: TokenEconomy, log: Pick<BathroomLog, 'success' | 'accident' | 'initiative'>): { amount: number; reason: string } => {
  if (!t.enabled || log.accident) return { amount: 0, reason: '' };
  if (log.success) {
    const extra = log.initiative === 'asked' ? t.perAsked : 0;
    return { amount: t.perSuccess + extra, reason: extra ? '¡Lo logró y avisó solo!' : '¡Lo logró!' };
  }
  return { amount: t.perAttempt, reason: 'Lo intentó' };
};

const moveId = () => `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Suma (o resta) fichas y anota el movimiento. El saldo nunca baja de cero. */
export const applyTokens = (t: TokenEconomy, delta: number, reason: string, now = Date.now()): TokenEconomy => {
  if (delta === 0) return t;
  const balance = Math.max(0, t.balance + delta);
  const real = balance - t.balance;
  if (real === 0) return t;
  const move: TokenMovement = { id: moveId(), timestamp: now, delta: real, reason };
  return { ...t, balance, history: [move, ...t.history].slice(0, HISTORY_LIMIT) };
};

/** Canjea un premio si alcanzan las fichas; devuelve null si no alcanzan. */
export const redeemReward = (t: TokenEconomy, rewardId: string, now = Date.now()): TokenEconomy | null => {
  const reward = t.rewards.find(r => r.id === rewardId);
  if (!reward || t.balance < reward.cost) return null;
  return applyTokens(t, -reward.cost, `Canjeó: ${reward.label}`, now);
};

/** Cuántas fichas le faltan para el premio más barato que todavía no alcanza (para motivar). */
export const nextReward = (t: TokenEconomy): { reward: Reward; missing: number } | null => {
  const pending = t.rewards.filter(r => r.cost > t.balance).sort((a, b) => a.cost - b.cost)[0];
  return pending ? { reward: pending, missing: pending.cost - t.balance } : null;
};
