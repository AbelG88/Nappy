import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, Volume2, X } from 'lucide-react';
import { RoutineMode, RoutineStep } from '../types';
import { activeSteps, pictosOf } from '../services/routine';
import { useMediaUrl } from './useMediaUrl';

interface RoutinePlayerProps {
  mode: RoutineMode;
  steps: RoutineStep[];
  /** Video de modelado (modo 'video'). */
  modelVideoId?: string;
  childName: string;
  /** Fichas que gana al terminar (0 = no se muestran). */
  rewardTokens: number;
  /** completed = llegó al final. */
  onClose: (completed: boolean) => void;
}

/** Lee el paso en voz alta (si el celular tiene voz en español). No es música: es la voz del sistema. */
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

/** Uno o más pictos uno al lado del otro; el tamaño se achica según cuántos sean. */
const PictoRow: React.FC<{ emoji: string }> = ({ emoji }) => {
  const list = pictosOf(emoji);
  const size = list.length >= 3 ? 'text-[4.5rem]' : list.length === 2 ? 'text-[6.5rem]' : 'text-[9rem]';
  return (
    <div className="flex items-center justify-center gap-3 px-4 select-none" aria-hidden>
      {list.map((p, i) => (
        <span key={`${p}-${i}`} className={`${size} leading-none animate-bounce`} style={{ animationDelay: `${i * 150}ms` }}>{p}</span>
      ))}
    </div>
  );
};

/** El picto del paso: la foto propia si hay, si no los dibujos. */
const Picto: React.FC<{ step: RoutineStep; replayKey: number }> = ({ step, replayKey }) => {
  const { url } = useMediaUrl(step.imageId);
  useEffect(() => { speak(step.label); }, [step.id, step.label, replayKey]);
  return (
    <div key={replayKey} className="w-full aspect-square max-h-[45vh] bg-white rounded-[40px] shadow-2xl flex items-center justify-center overflow-hidden">
      {step.imageId && url ? (
        <img src={url} alt={step.label} className="w-full h-full object-contain animate-in zoom-in-95 duration-300" />
      ) : (
        <PictoRow emoji={step.emoji} />
      )}
    </div>
  );
};

const Celebration: React.FC<{ childName: string; rewardTokens: number; onDone: () => void; onBack: () => void }> = ({ childName, rewardTokens, onDone, onBack }) => {
  useEffect(() => { speak(`¡Muy bien, ${childName}!`); }, [childName]);
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6">
      <span className="text-[8rem] leading-none animate-bounce" aria-hidden>🎉</span>
      <h2 className="text-4xl font-black text-white drop-shadow">¡Muy bien, {childName}!</h2>
      {rewardTokens > 0 && (
        <p className="text-2xl font-black text-amber-200">
          +{rewardTokens} {'⭐'.repeat(Math.min(rewardTokens, 5))}
        </p>
      )}
      <button
        onClick={onDone}
        className="w-full max-w-sm bg-white text-indigo-600 font-black text-xl py-5 rounded-3xl shadow-xl active:scale-95 transition-transform"
      >
        ¡Terminamos!
      </button>
      <button onClick={onBack} className="text-white/80 font-bold text-sm flex items-center gap-1.5">
        <ArrowLeft size={16} /> Volver al último paso
      </button>
    </div>
  );
};

/** Videomodelado: un solo video con la rutina completa, a pantalla completa. */
const ModelVideo: React.FC<{ url: string; onFinished: () => void }> = ({ url, onFinished }) => {
  const [replay, setReplay] = useState(0);
  const [ended, setEnded] = useState(false);
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-6 max-w-md w-full mx-auto">
      <video
        key={replay}
        src={url}
        autoPlay
        playsInline
        controls
        onEnded={() => setEnded(true)}
        className="w-full max-h-[62vh] rounded-[32px] bg-black shadow-2xl object-contain"
      />
      <div className="w-full grid grid-cols-[auto_1fr] gap-3">
        <button
          onClick={() => { setEnded(false); setReplay(r => r + 1); }}
          className="bg-white/30 text-white p-5 rounded-3xl active:scale-95 transition-transform"
          aria-label="Ver de nuevo"
        >
          <RotateCcw size={26} />
        </button>
        <button
          onClick={onFinished}
          className={`font-black text-xl py-5 rounded-3xl shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 ${ended ? 'bg-white text-indigo-600 animate-pulse' : 'bg-white/90 text-indigo-600'}`}
        >
          <Check size={24} /> ¡Lo hice!
        </button>
      </div>
    </div>
  );
};

/** Rutina del baño para el peque: pictos paso a paso o videomodelado, según lo elegido en Ajustes. */
const RoutinePlayer: React.FC<RoutinePlayerProps> = ({ mode, steps, modelVideoId, childName, rewardTokens, onClose }) => {
  const list = activeSteps(steps);
  const video = useMediaUrl(mode === 'video' ? modelVideoId : undefined);
  // Sin video cargado (o si se borró), se muestran los pictos.
  const useVideo = mode === 'video' && !!modelVideoId && !video.missing;
  const [index, setIndex] = useState(0);
  const [replay, setReplay] = useState(0);
  const [finished, setFinished] = useState(false);
  const done = finished || (!useVideo && list.length > 0 && index >= list.length);

  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* sin voz */ } }, []);

  return (
    <div className="fixed inset-0 z-[240] bg-gradient-to-b from-sky-300 to-indigo-400 flex flex-col p-5 pt-8 animate-in fade-in duration-300">
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5">
          {!useVideo && list.map((s, i) => (
            <button
              key={s.id}
              onClick={() => { setFinished(false); setIndex(i); setReplay(0); }}
              className="py-2"
              aria-label={`Ir al paso ${i + 1}: ${s.label}`}
            >
              <div className={`h-2.5 rounded-full transition-all ${i < index ? 'w-6 bg-white' : i === index ? 'w-10 bg-white' : 'w-6 bg-white/40'}`} />
            </button>
          ))}
        </div>
        <button onClick={() => onClose(done)} className="p-2 text-white/80" aria-label="Cerrar rutina">
          <X size={28} />
        </button>
      </div>

      {done ? (
        <Celebration
          childName={childName}
          rewardTokens={rewardTokens}
          onDone={() => onClose(true)}
          onBack={() => { setFinished(false); setIndex(Math.max(0, list.length - 1)); setReplay(0); }}
        />
      ) : useVideo ? (
        video.url ? (
          <ModelVideo url={video.url} onFinished={() => setFinished(true)} />
        ) : (
          <div className="flex-1 flex items-center justify-center text-white font-bold">Cargando el video…</div>
        )
      ) : list.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-white space-y-4">
          <p className="text-xl font-black">La rutina no tiene pasos.</p>
          <p className="text-sm font-bold text-white/80">Activalos en Ajustes → Rutina del baño.</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-6 max-w-md w-full mx-auto">
          <Picto step={list[index]} replayKey={replay} />
          <h2 className="text-3xl font-black text-white text-center drop-shadow leading-tight">{list[index].label}</h2>
          <div className="w-full grid grid-cols-[auto_auto_1fr] gap-3">
            <button
              onClick={() => { setIndex(i => Math.max(0, i - 1)); setReplay(0); }}
              disabled={index === 0}
              className="bg-white/30 text-white p-5 rounded-3xl active:scale-95 transition-transform disabled:opacity-30"
              aria-label="Paso anterior"
            >
              <ArrowLeft size={26} />
            </button>
            <button
              onClick={() => setReplay(r => r + 1)}
              className="bg-white/30 text-white p-5 rounded-3xl active:scale-95 transition-transform"
              aria-label="Escuchar de nuevo"
            >
              <Volume2 size={26} />
            </button>
            <button
              onClick={() => { setIndex(i => i + 1); setReplay(0); }}
              className="bg-white text-indigo-600 font-black text-xl py-5 rounded-3xl shadow-xl active:scale-95 transition-transform flex items-center justify-center gap-2"
              aria-label={index === list.length - 1 ? 'Terminar' : 'Paso siguiente'}
            >
              {index === list.length - 1 ? '¡Listo!' : 'Siguiente'} <ArrowRight size={24} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default RoutinePlayer;
