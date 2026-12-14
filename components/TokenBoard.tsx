import React, { useState } from 'react';
import { ChevronDown, Minus, Plus, Trash2, X } from 'lucide-react';
import { Reward, TokenEconomy } from '../types';
import { applyTokens, nextReward, redeemReward } from '../services/tokens';
import { pictosOf } from '../services/routine';

interface TokenBoardProps {
  tokens: TokenEconomy;
  childName: string;
  onChange: (tokens: TokenEconomy) => void;
  onClose: () => void;
}

const newId = () => `rw-${Math.random().toString(36).slice(2, 8)}`;

const Stepper: React.FC<{ label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }> = ({ label, value, onChange, min = 0, max = 20 }) => (
  <div className="flex items-center justify-between gap-3">
    <span className="text-xs font-bold text-slate-600">{label}</span>
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center" aria-label={`Menos: ${label}`}>
        <Minus size={14} />
      </button>
      <span className="w-6 text-center font-black text-slate-700">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center" aria-label={`Más: ${label}`}>
        <Plus size={14} />
      </button>
    </div>
  </div>
);

/** Tablero de fichas: saldo grande, premios para canjear y, abajo, los ajustes del adulto. */
const TokenBoard: React.FC<TokenBoardProps> = ({ tokens, childName, onChange, onClose }) => {
  const [confirming, setConfirming] = useState<Reward | null>(null);
  const [celebrating, setCelebrating] = useState<Reward | null>(null);
  const [showAdult, setShowAdult] = useState(false);
  const next = nextReward(tokens);

  const redeem = (reward: Reward) => {
    const result = redeemReward(tokens, reward.id);
    setConfirming(null);
    if (!result) return;
    onChange(result);
    setCelebrating(reward);
    setTimeout(() => setCelebrating(null), 3500);
  };

  const updateReward = (id: string, patch: Partial<Reward>) =>
    onChange({ ...tokens, rewards: tokens.rewards.map(r => (r.id === id ? { ...r, ...patch } : r)) });

  return (
    <div className="fixed inset-0 z-[200] bg-amber-50 overflow-y-auto animate-in fade-in duration-200">
      <div className="max-w-md mx-auto p-5 pt-8 pb-16 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black text-slate-800">Fichas de {childName}</h2>
          <button onClick={onClose} className="p-2 text-slate-400" aria-label="Cerrar">
            <X size={26} />
          </button>
        </div>

        <div className="bg-gradient-to-br from-amber-400 to-orange-500 rounded-[32px] p-6 text-white text-center shadow-lg shadow-amber-200">
          <p className="text-6xl font-black">⭐ {tokens.balance}</p>
          <p className="text-sm font-bold text-amber-50 mt-1">{tokens.balance === 1 ? 'ficha' : 'fichas'}</p>
          {next && (
            <div className="mt-4 space-y-1.5">
              <div className="h-3 bg-white/30 rounded-full overflow-hidden">
                <div className="h-full bg-white rounded-full transition-all" style={{ width: `${Math.min(100, (tokens.balance / next.reward.cost) * 100)}%` }} />
              </div>
              <p className="text-xs font-bold text-amber-50">
                Faltan {next.missing} para {next.reward.emoji} {next.reward.label}
              </p>
            </div>
          )}
          {!tokens.enabled && <p className="text-xs font-bold mt-3 bg-white/20 rounded-xl py-1.5">Las fichas automáticas están apagadas</p>}
        </div>

        {celebrating && (
          <div className="bg-white border-2 border-amber-300 rounded-3xl p-5 text-center space-y-2 animate-in zoom-in-95 duration-300">
            <p className="text-6xl animate-bounce">{celebrating.emoji}</p>
            <p className="text-lg font-black text-slate-800">¡Ganaste {celebrating.label}!</p>
          </div>
        )}

        <div className="space-y-3">
          <p className="text-xs font-black text-slate-400 uppercase tracking-widest">Premios</p>
          {tokens.rewards.length === 0 && <p className="text-sm text-slate-400">Todavía no hay premios. Agregalos abajo, en Ajustes.</p>}
          <div className="grid grid-cols-2 gap-3">
            {[...tokens.rewards].sort((a, b) => a.cost - b.cost).map(r => {
              const can = tokens.balance >= r.cost;
              return (
                <button
                  key={r.id}
                  onClick={() => can && setConfirming(r)}
                  className={`rounded-3xl p-4 text-center space-y-1 border-2 transition-all ${can ? 'bg-white border-amber-300 shadow-md active:scale-95' : 'bg-white/60 border-slate-100 opacity-60'}`}
                >
                  <p className="text-4xl">{r.emoji}</p>
                  <p className="text-sm font-black text-slate-700 leading-tight">{r.label}</p>
                  <p className={`text-xs font-black ${can ? 'text-amber-600' : 'text-slate-400'}`}>⭐ {r.cost}</p>
                </button>
              );
            })}
          </div>
        </div>

        {confirming && (
          <div className="bg-white border border-amber-200 rounded-3xl p-4 space-y-3 shadow-lg">
            <p className="text-sm font-bold text-slate-700">
              ¿Canjear {confirming.emoji} {confirming.label} por {confirming.cost} fichas?
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirming(null)} className="flex-1 bg-white text-slate-400 font-bold py-3 rounded-xl border border-slate-200 text-xs">
                CANCELAR
              </button>
              <button onClick={() => redeem(confirming)} className="flex-1 bg-amber-500 text-white font-black py-3 rounded-xl text-xs active:scale-95 transition-transform">
                ¡CANJEAR!
              </button>
            </div>
          </div>
        )}

        <div className="bg-white rounded-3xl p-4 border border-slate-100 space-y-3">
          <p className="text-xs font-black text-slate-400 uppercase tracking-widest">Dar o quitar fichas a mano</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => onChange(applyTokens(tokens, 1, 'Ficha extra'))}
              className="bg-emerald-50 text-emerald-700 font-black py-3 rounded-2xl border border-emerald-100 active:scale-95 transition-transform"
            >
              +1 ⭐
            </button>
            <button
              onClick={() => onChange(applyTokens(tokens, -1, 'Corrección'))}
              disabled={tokens.balance === 0}
              className="bg-slate-50 text-slate-500 font-black py-3 rounded-2xl border border-slate-100 disabled:opacity-40 active:scale-95 transition-transform"
            >
              −1 ⭐
            </button>
          </div>
          {tokens.history.length > 0 && (
            <ul className="space-y-1.5 pt-1">
              {tokens.history.slice(0, 8).map(h => (
                <li key={h.id} className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 truncate">
                    {new Date(h.timestamp).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })} · {h.reason}
                  </span>
                  <span className={`font-black shrink-0 ml-2 ${h.delta > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {h.delta > 0 ? `+${h.delta}` : h.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-3xl border border-slate-100">
          <button onClick={() => setShowAdult(s => !s)} className="w-full flex items-center justify-between p-4">
            <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Ajustes (para el adulto)</span>
            <ChevronDown size={18} className={`text-slate-400 transition-transform ${showAdult ? 'rotate-180' : ''}`} />
          </button>
          {showAdult && (
            <div className="p-4 pt-0 space-y-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-bold text-slate-600">Sumar fichas solas al registrar</span>
                <input type="checkbox" checked={tokens.enabled} onChange={e => onChange({ ...tokens, enabled: e.target.checked })} className="w-5 h-5 accent-amber-500" />
              </label>
              {tokens.enabled && (
                <div className="space-y-3">
                  <Stepper label="Por cada logro" value={tokens.perSuccess} onChange={n => onChange({ ...tokens, perSuccess: n })} />
                  <Stepper label="Extra si avisó solo" value={tokens.perAsked} onChange={n => onChange({ ...tokens, perAsked: n })} />
                  <Stepper label="Por intentarlo (no salió)" value={tokens.perAttempt} onChange={n => onChange({ ...tokens, perAttempt: n })} />
                  <Stepper label="Por completar la rutina" value={tokens.perRoutine} onChange={n => onChange({ ...tokens, perRoutine: n })} />
                  <p className="text-[11px] text-slate-400 leading-relaxed">Los accidentes no suman ni restan: es parte de aprender.</p>
                </div>
              )}
              <div className="border-t border-slate-100" />
              <p className="text-xs font-bold text-slate-600">Premios</p>
              <p className="text-[11px] text-slate-400 leading-relaxed">Mejor actividades para hacer juntos, como leer un cuento o ir a la plaza, que comida o pantallas.</p>
              <div className="space-y-2">
                {tokens.rewards.map(r => (
                  <div key={r.id} className="flex items-center gap-2">
                    <input
                      value={r.emoji}
                      onChange={e => updateReward(r.id, { emoji: pictosOf(e.target.value).slice(-1).join('') || '🎁' })}
                      className="w-11 text-center bg-slate-50 border border-slate-200 rounded-xl py-2 text-lg"
                      aria-label="Dibujo del premio"
                    />
                    <input
                      value={r.label}
                      onChange={e => updateReward(r.id, { label: e.target.value })}
                      className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-700"
                      aria-label="Nombre del premio"
                    />
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={r.cost}
                      onChange={e => updateReward(r.id, { cost: Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1)) })}
                      className="w-16 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-sm font-bold text-slate-700 text-center"
                      aria-label="Fichas que cuesta"
                    />
                    <button
                      type="button"
                      onClick={() => onChange({ ...tokens, rewards: tokens.rewards.filter(x => x.id !== r.id) })}
                      className="p-1 text-slate-300 active:text-rose-500"
                      aria-label="Quitar premio"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onChange({ ...tokens, rewards: [...tokens.rewards, { id: newId(), emoji: '🎁', label: 'Nuevo premio', cost: 5 }] })}
                className="flex items-center gap-1.5 text-sm font-bold text-amber-600"
              >
                <Plus size={16} /> Agregar premio
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TokenBoard;
