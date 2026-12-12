import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2, Video, X } from 'lucide-react';
import { RoutineStep } from '../types';
import { defaultRoutine } from '../services/routine';
import { MAX_MEDIA_BYTES, deleteMedia, saveMedia } from '../services/media';
import { useMediaUrl } from './useMediaUrl';

interface RoutineSettingsProps {
  steps: RoutineStep[];
  onChange: (steps: RoutineStep[]) => void;
  onPreview: () => void;
}

const newId = () => `st-${Math.random().toString(36).slice(2, 8)}`;

const VideoThumb: React.FC<{ id: string }> = ({ id }) => {
  const { url, missing } = useMediaUrl(id);
  if (missing) return <span className="text-[10px] font-bold text-rose-500">Video no encontrado</span>;
  if (!url) return <span className="text-[10px] text-slate-400">Cargando…</span>;
  return <video src={url} muted playsInline className="w-16 h-16 rounded-xl object-cover bg-black" />;
};

const RoutineSettings: React.FC<RoutineSettingsProps> = ({ steps, onChange, onPreview }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const update = (id: string, patch: Partial<RoutineStep>) =>
    onChange(steps.map(s => (s.id === id ? { ...s, ...patch } : s)));

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const remove = (step: RoutineStep) => {
    if (step.videoId) deleteMedia(step.videoId);
    onChange(steps.filter(s => s.id !== step.id));
  };

  const pickVideo = (id: string) => {
    setError('');
    setTarget(id);
    fileRef.current?.click();
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileRef.current) fileRef.current.value = '';
    const id = target;
    setTarget(null);
    if (!file || !id) return;
    if (!file.type.startsWith('video/')) return setError('Ese archivo no es un video.');
    if (file.size > MAX_MEDIA_BYTES) return setError('El video es muy pesado (máximo 60 MB). Probá con uno más corto.');
    setBusyId(id);
    try {
      const videoId = await saveMedia(file, file.name);
      const prev = steps.find(s => s.id === id)?.videoId;
      if (prev) deleteMedia(prev);
      update(id, { videoId });
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar el video. Puede que el celular no tenga espacio.');
    } finally {
      setBusyId(null);
    }
  };

  const removeVideo = (step: RoutineStep) => {
    if (step.videoId) deleteMedia(step.videoId);
    update(step.id, { videoId: undefined });
  };

  const restore = () => {
    steps.forEach(s => s.videoId && deleteMedia(s.videoId));
    onChange(defaultRoutine());
  };

  return (
    <div className="space-y-4 text-left">
      <p className="text-xs text-slate-500 leading-relaxed">
        Cada paso del baño se muestra a pantalla completa con un video corto. Lo ideal es grabarlo vos, en tu baño (con el peque o con un muñeco): así reconoce el lugar. Sin video, se ve un dibujo animado y el celular lee el paso en voz alta.
      </p>
      <input ref={fileRef} type="file" accept="video/*" onChange={handleFile} className="hidden" />
      <div className="space-y-2">
        {steps.map((s, i) => (
          <div key={s.id} className={`p-3 rounded-2xl border space-y-2 ${s.enabled ? 'bg-white border-slate-100' : 'bg-slate-50 border-slate-100 opacity-60'}`}>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={s.enabled}
                onChange={e => update(s.id, { enabled: e.target.checked })}
                className="w-5 h-5 accent-blue-600 shrink-0"
                aria-label={`Mostrar el paso ${s.label}`}
              />
              <input
                value={s.emoji}
                onChange={e => update(s.id, { emoji: [...e.target.value].slice(-2).join('') || '⭐' })}
                className="w-11 text-center bg-slate-50 border border-slate-200 rounded-xl py-2 text-lg"
                aria-label="Dibujo del paso"
              />
              <input
                value={s.label}
                onChange={e => update(s.id, { label: e.target.value })}
                className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label="Nombre del paso"
              />
              <div className="flex flex-col">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="p-0.5 text-slate-400 disabled:opacity-20" aria-label="Subir">
                  <ArrowUp size={16} />
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === steps.length - 1} className="p-0.5 text-slate-400 disabled:opacity-20" aria-label="Bajar">
                  <ArrowDown size={16} />
                </button>
              </div>
              <button type="button" onClick={() => remove(s)} className="p-1 text-slate-300 active:text-rose-500" aria-label="Quitar paso">
                <Trash2 size={16} />
              </button>
            </div>
            <div className="flex items-center gap-3 pl-7">
              {s.videoId ? (
                <>
                  <VideoThumb id={s.videoId} />
                  <button type="button" onClick={() => pickVideo(s.id)} className="text-xs font-bold text-blue-600">Cambiar</button>
                  <button type="button" onClick={() => removeVideo(s)} className="text-xs font-bold text-rose-500 flex items-center gap-1">
                    <X size={12} /> Quitar video
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => pickVideo(s.id)}
                  disabled={busyId === s.id}
                  className="text-xs font-bold text-blue-600 flex items-center gap-1.5 disabled:text-slate-300"
                >
                  <Video size={14} /> {busyId === s.id ? 'Guardando…' : 'Grabar o elegir video'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="text-xs font-bold text-rose-500">{error}</p>}
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <button
          type="button"
          onClick={() => onChange([...steps, { id: newId(), emoji: '⭐', label: 'Nuevo paso', enabled: true }])}
          className="flex items-center gap-1.5 text-sm font-bold text-blue-600"
        >
          <Plus size={16} /> Agregar paso
        </button>
        <button type="button" onClick={onPreview} className="flex items-center gap-1.5 text-sm font-bold text-indigo-600">
          <Video size={16} /> Ver la rutina
        </button>
        <button type="button" onClick={restore} className="flex items-center gap-1.5 text-sm font-bold text-slate-400">
          <RotateCcw size={14} /> Pasos de fábrica
        </button>
      </div>
      <p className="text-[11px] text-slate-400 leading-relaxed">
        Los videos quedan guardados solo en este celular: no viajan en el backup ni en el historial compartido.
      </p>
    </div>
  );
};

export default RoutineSettings;
