import React, { useEffect, useState } from 'react';
import { ArrowRight, RotateCcw, X } from 'lucide-react';
import { RoutineStep } from '../types';
import { activeSteps } from '../services/routine';
import { useMediaUrl } from './useMediaUrl';

interface RoutinePlayerProps {
  steps: RoutineStep[];
  childName: string;
  /** Fichas que gana al terminar (0 = no se muestran). */
  rewardTokens: number;
  /** completed = llegó al final. */
  onClose: (completed: boolean) => void;
}

/** Lee el paso en voz alta cuando no hay video (si el celular tiene voz en español). */
const speak = (text: string) => {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-AR';
    u.rate = 0.9;
    window.speechSynthesis.speak(u);
  } catch { /* sin voz */ }
};

const StepMarker: React.FC<{ step: RoutineStep; replayKey: number }> = ({ step, replayKey }) => {
  const { url, missing } = useMediaUrl(step.videoId);

  useEffect(() => {
    if (!step.videoId || missing) speak(step.label);
  }, [step.id, step.videoId, missing, replayKey]);

  if (step.videoId && url) {
    return (
      <video
        key={`${url}-${replayKey}`}
        src={url}
        autoPlay
        playsInline
        className="w-full max-h-[50vh] rounded-[32px] bg-black shadow-2xl object-contain"
      />
    );
  }
  return (
    <div key={replayKey} className="w-full aspect-square max-h-[45vh] bg-white rounded-[40px] shadow-2xl flex items-center justify-center">
      <span className="text-[9rem] leading-none animate-bounce select-none" aria-hidden>{step.emoji}</span>
    </div>
  );
};

/** Rutina del baño para el peque: un paso por pantalla, cada uno con su video (o dibujo animado). */
const RoutinePlayer: React.FC<RoutinePlayerProps> = ({ steps, childName, rewardTokens, onClose }) => {
  const list = activeSteps(steps);
  const [index, setIndex] = useState(0);
  const [replay, setReplay] = useState(0);
  const done = index >= list.length;

  useEffect(() => {
    if (done) speak(`¡Muy bien, ${childName}!`);
    return () => { try { window.speechSynthesis?.cancel(); } catch { /* sin voz */ } };
  }, [done, childName]);

  const step = list[index];

  return (
    <div className="fixed inset-0 z-[240] bg-gradient-to-b from-sky-300 to-indigo-400 flex flex-col p-5 pt-8 animate-in fade-in duration-300">
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5">
          {list.map((s, i) => (
            <div key={s.id} className={`h-2.5 rounded-full transition-all ${i < index ? 'w-6 bg-white' : i === index ? 'w-10 bg-white' : 'w-6 bg-white/40'}`} />
          ))}
        </div>
        <button onClick={() => onClose(done)} className="p-2 text-white/80" aria-label="Cerrar rutina">
          <X size={28} />
        </button>
      </div>

      {list.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-white space-y-4">
          <p className="text-xl font-black">La rutina no tiene pasos.</p>
          <p className="text-sm font-bold text-white/80">Activalos en Ajustes → Rutina con videos.</p>
        </div>
      ) : done ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6">
          <span className="text-[8rem] leading-none animate-bounce" aria-hidden>🎉</span>
          <h2 className="text-4xl font-black text-white drop-shadow">¡Muy bien, {childName}!</h2>
          {rewardTokens > 0 && (
            <p className="text-2xl font-black text-amber-200">
              +{rewardTokens} {'⭐'.repeat(Math.min(rewardTokens, 5))}
            </p>
          )}
          <button
            onClick={() => onClose(true)}
            className="w-full max-w-sm bg-white text-indigo-600 font-black text-xl py-5 rounded-3xl shadow-xl active:scale-95 transition-transform"
          >
            ¡Terminamos!
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-6 max-w-md w-full mx-auto">
          <StepMarker step={step} replayKey={replay} />
          <h2 className="text-3xl font-black text-white text-center drop-shadow leading-tight">{step.label}</h2>
          <div className="w-full grid grid-cols-[auto_1fr] gap-3">
            <button
              onClick={() => setReplay(r => r + 1)}
              className="bg-white/30 text-white p-5 rounded-3xl active:scale-95 transition-transform"
              aria-label="Ver de nuevo"
            >
              <RotateCcw size={26} />
            </button>
            <button
              onClick={() => { setIndex(i => i + 1); setReplay(0); }}
              className="bg-white text-indigo-600 font-black text-xl py-5 rounded-3xl shadow-xl active:scale-95 transition-transform flex items-center justify-center gap-2"
            >
              ¡Listo! <ArrowRight size={24} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default RoutinePlayer;
