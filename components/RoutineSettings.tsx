import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Image as ImageIcon, Play, Plus, RotateCcw, Trash2, Video, X } from 'lucide-react';
import { Profile, RoutineStep } from '../types';
import { MAX_PICTOS, ROUTINE_MODES, addPicto, defaultRoutine, pictosOf, removePicto } from '../services/routine';
import { MAX_MEDIA_BYTES, deleteMedia, saveMedia } from '../services/media';
import { useMediaUrl } from './useMediaUrl';
import Chip from './Chip';

type RoutineFields = Pick<Profile, 'routine' | 'routineMode' | 'modelVideoId' | 'modelVideoName'>;

interface RoutineSettingsProps {
  value: RoutineFields;
  onChange: (patch: Partial<RoutineFields>) => void;
  onPreview: () => void;
}

/** Fotos: hasta 15 MB (de sobra para una foto de celular). */
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

const newId = () => `st-${Math.random().toString(36).slice(2, 8)}`;

/** Pictos sugeridos para la rutina del baño. */
const PICTO_OPTIONS = ['🚶', '🚽', '👖', '🩲', '⬇️', '⬆️', '👉', '👇', '💧', '💩', '🧻', '🌊', '🧼', '🙌', '🚰', '🧴', '👕', '🪥', '👏', '⭐', '🎉', '🏆', '✅', '❤️'];

const StepImage: React.FC<{ id: string; label: string }> = ({ id, label }) => {
  const { url, missing } = useMediaUrl(id);
  if (missing) return <span className="text-[10px] font-bold text-rose-500">Foto no encontrada</span>;
  if (!url) return <span className="text-[10px] text-slate-400">Cargando…</span>;
  return <img src={url} alt={label} className="w-14 h-14 rounded-xl object-cover bg-slate-100" />;
};

const ModelVideoPreview: React.FC<{ id: string }> = ({ id }) => {
  const { url, missing } = useMediaUrl(id);
  if (missing) return <p className="text-xs font-bold text-rose-500">No se encontró el video en este celular. Volvé a cargarlo.</p>;
  if (!url) return <p className="text-xs text-slate-400">Cargando…</p>;
  return <video src={url} controls playsInline className="w-full max-h-64 rounded-2xl bg-black object-contain" />;
};

const RoutineSettings: React.FC<RoutineSettingsProps> = ({ value, onChange, onPreview }) => {
  const { routine: steps, routineMode: mode } = value;
  const imageRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [customPicto, setCustomPicto] = useState('');

  const setSteps = (next: RoutineStep[]) => onChange({ routine: next });
  const update = (id: string, patch: Partial<RoutineStep>) => setSteps(steps.map(s => (s.id === id ? { ...s, ...patch } : s)));

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[i], next[j]] = [next[j], next[i]];
    setSteps(next);
  };

  const remove = (step: RoutineStep) => {
    if (step.imageId) deleteMedia(step.imageId);
    setSteps(steps.filter(s => s.id !== step.id));
  };

  const pickImage = (id: string) => {
    setError('');
    setTarget(id);
    imageRef.current?.click();
  };

  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (imageRef.current) imageRef.current.value = '';
    const id = target;
    setTarget(null);
    if (!file || !id) return;
    if (!file.type.startsWith('image/')) return setError('Ese archivo no es una foto o imagen.');
    if (file.size > MAX_IMAGE_BYTES) return setError('La foto es muy pesada (máximo 15 MB).');
    setBusy(id);
    try {
      const imageId = await saveMedia(file, file.name);
      const prev = steps.find(s => s.id === id)?.imageId;
      if (prev) deleteMedia(prev);
      update(id, { imageId });
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar la foto. Puede que el celular no tenga espacio.');
    } finally {
      setBusy(null);
    }
  };

  const removeImage = (step: RoutineStep) => {
    if (step.imageId) deleteMedia(step.imageId);
    update(step.id, { imageId: undefined });
  };

  const restore = () => {
    steps.forEach(s => s.imageId && deleteMedia(s.imageId));
    setSteps(defaultRoutine());
  };

  const handleVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (videoRef.current) videoRef.current.value = '';
    if (!file) return;
    setError('');
    if (!file.type.startsWith('video/')) return setError('Ese archivo no es un video.');
    if (file.size > MAX_MEDIA_BYTES) return setError('El video es muy pesado (máximo 60 MB). Probá con uno más corto.');
    setBusy('video');
    try {
      const id = await saveMedia(file, file.name);
      if (value.modelVideoId) deleteMedia(value.modelVideoId);
      onChange({ modelVideoId: id, modelVideoName: file.name });
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar el video. Puede que el celular no tenga espacio.');
    } finally {
      setBusy(null);
    }
  };

  const removeVideo = () => {
    if (value.modelVideoId) deleteMedia(value.modelVideoId);
    onChange({ modelVideoId: undefined, modelVideoName: undefined });
  };

  return (
    <div className="space-y-5 text-left">
      <div className="space-y-3">
        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">¿Cómo se muestra la rutina?</p>
        <div className="flex flex-wrap gap-2">
          {ROUTINE_MODES.map(m => (
            <Chip key={m.value} selected={mode === m.value} onClick={() => onChange({ routineMode: m.value })}>
              {m.emoji} {m.label}
            </Chip>
          ))}
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          {mode === 'pictos'
            ? 'Un picto por pantalla, paso a paso. El celular lee cada paso en voz alta. Podés cambiar el dibujo por una foto de tu baño.'
            : 'Un video corto con la rutina completa, hecha por alguien que el peque conoce (o por un muñeco). Lo grabás vos y se ve a pantalla completa.'}
        </p>
      </div>

      <input ref={imageRef} type="file" accept="image/*" onChange={handleImage} className="hidden" />
      <input ref={videoRef} type="file" accept="video/*" onChange={handleVideo} className="hidden" />

      {mode === 'video' ? (
        <div className="space-y-3">
          {value.modelVideoId ? (
            <>
              <ModelVideoPreview id={value.modelVideoId} />
              <div className="flex flex-wrap gap-x-5 gap-y-2 items-center">
                {value.modelVideoName && <span className="text-[11px] text-slate-400 truncate max-w-full">🎬 {value.modelVideoName}</span>}
                <button type="button" onClick={() => videoRef.current?.click()} className="text-xs font-bold text-blue-600">Cambiar video</button>
                <button type="button" onClick={removeVideo} className="text-xs font-bold text-rose-500 flex items-center gap-1">
                  <X size={12} /> Quitar video
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => videoRef.current?.click()}
              disabled={busy === 'video'}
              className="w-full flex items-center justify-center gap-2 p-4 rounded-2xl bg-blue-50 border-2 border-dashed border-blue-200 text-blue-600 font-bold text-sm disabled:opacity-50"
            >
              <Video size={18} /> {busy === 'video' ? 'Guardando…' : 'Grabar o elegir el video'}
            </button>
          )}
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Mientras no haya video cargado, se muestra la rutina de pictos. El video queda guardado solo en este celular: no viaja en el backup ni en el historial compartido.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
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
                  <button
                    type="button"
                    onClick={() => { setPickerFor(p => (p === s.id ? null : s.id)); setCustomPicto(''); }}
                    className={`min-w-11 h-11 px-1.5 shrink-0 text-center rounded-xl text-lg border whitespace-nowrap ${pickerFor === s.id ? 'bg-blue-50 border-blue-400' : 'bg-slate-50 border-slate-200'}`}
                    aria-label="Elegir los pictos del paso"
                  >
                    {s.emoji}
                  </button>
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
                {pickerFor === s.id && (() => {
                  const list = pictosOf(s.emoji);
                  const full = list.length >= MAX_PICTOS;
                  return (
                    <div className="ml-7 p-2 bg-slate-50 border border-slate-100 rounded-2xl space-y-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">En este paso</span>
                        {list.map((p, idx) => (
                          <button
                            key={`${p}-${idx}`}
                            type="button"
                            onClick={() => update(s.id, { emoji: removePicto(s.emoji, idx) })}
                            className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl pl-2 pr-1.5 py-1 text-lg"
                            aria-label={`Quitar el picto ${p}`}
                          >
                            {p} <X size={12} className="text-slate-400" />
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {full ? `Ya tiene ${MAX_PICTOS} pictos (el máximo). Tocá uno de arriba para quitarlo.` : 'Tocá para sumar un picto (hasta 3 por paso).'}
                      </p>
                      <div className="grid grid-cols-6 gap-1">
                        {PICTO_OPTIONS.map(e => (
                          <button
                            key={e}
                            type="button"
                            disabled={full}
                            onClick={() => update(s.id, { emoji: addPicto(s.emoji, e) })}
                            className="h-10 rounded-xl text-xl bg-white active:bg-blue-50 disabled:opacity-30"
                            aria-label={`Sumar el picto ${e}`}
                          >
                            {e}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          value={customPicto}
                          disabled={full}
                          onChange={e => setCustomPicto(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' && pictosOf(customPicto).length) {
                              e.preventDefault();
                              update(s.id, { emoji: addPicto(s.emoji, customPicto) });
                              setCustomPicto('');
                            }
                          }}
                          placeholder="Otro: escribí un emoji"
                          className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm disabled:opacity-40"
                          aria-label="Otro picto"
                        />
                        <button
                          type="button"
                          disabled={full || pictosOf(customPicto).length === 0}
                          onClick={() => { update(s.id, { emoji: addPicto(s.emoji, customPicto) }); setCustomPicto(''); }}
                          className="px-3 rounded-xl bg-blue-600 text-white text-xs font-black disabled:opacity-30"
                        >
                          Sumar
                        </button>
                      </div>
                      <button type="button" onClick={() => setPickerFor(null)} className="text-xs font-bold text-blue-600">Listo</button>
                    </div>
                  );
                })()}
                <div className="flex items-center gap-3 pl-7">
                  {s.imageId ? (
                    <>
                      <StepImage id={s.imageId} label={s.label} />
                      <button type="button" onClick={() => pickImage(s.id)} className="text-xs font-bold text-blue-600">Cambiar</button>
                      <button type="button" onClick={() => removeImage(s)} className="text-xs font-bold text-rose-500 flex items-center gap-1">
                        <X size={12} /> Usar el dibujo
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => pickImage(s.id)}
                      disabled={busy === s.id}
                      className="text-xs font-bold text-blue-600 flex items-center gap-1.5 disabled:text-slate-300"
                    >
                      <ImageIcon size={14} /> {busy === s.id ? 'Guardando…' : 'Usar una foto'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => setSteps([...steps, { id: newId(), emoji: '⭐', label: 'Nuevo paso', enabled: true }])}
              className="flex items-center gap-1.5 text-sm font-bold text-blue-600"
            >
              <Plus size={16} /> Agregar paso
            </button>
            <button type="button" onClick={restore} className="flex items-center gap-1.5 text-sm font-bold text-slate-400">
              <RotateCcw size={14} /> Pasos de fábrica
            </button>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Las fotos quedan guardadas solo en este celular: no viajan en el backup ni en el historial compartido.
          </p>
        </div>
      )}

      {error && <p className="text-xs font-bold text-rose-500">{error}</p>}

      <button type="button" onClick={onPreview} className="flex items-center gap-1.5 text-sm font-bold text-indigo-600">
        <Play size={16} /> Ver la rutina como la ve el peque
      </button>
    </div>
  );
};

export default RoutineSettings;
