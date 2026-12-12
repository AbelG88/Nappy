import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Clock, Play, VolumeX } from 'lucide-react';
import { AlarmSound } from '../types';
import { AlarmHandle, SNOOZE_MINUTES, playAlarm } from '../services/alarm';
import { getMedia } from '../services/media';

export interface AlarmInfo {
  profileId: string;
  childName: string;
  label: string;
  sound: AlarmSound;
  customSoundId?: string;
}

interface AlarmOverlayProps {
  alarm: AlarmInfo;
  /** Apaga la alarma y abre la rutina con videos. */
  onStartRoutine: () => void;
  onSnooze: () => void;
  onDismiss: () => void;
}

/** Alarma a pantalla completa con música en bucle, hasta que alguien la apague. */
const AlarmOverlay: React.FC<AlarmOverlayProps> = ({ alarm, onStartRoutine, onSnooze, onDismiss }) => {
  const handle = useRef<AlarmHandle | null>(null);
  const [blocked, setBlocked] = useState(false);

  const seq = useRef(0);

  const start = async () => {
    const mine = ++seq.current;
    handle.current?.stop();
    let custom: Blob | null = null;
    if (alarm.sound === 'custom' && alarm.customSoundId) custom = (await getMedia(alarm.customSoundId))?.blob ?? null;
    if (mine !== seq.current) return; // hubo otro arranque o se cerró mientras cargaba
    handle.current = playAlarm(alarm.sound, custom);
  };

  useEffect(() => {
    let cancelled = false;
    start();
    // Si el navegador no dejó sonar (nadie tocó la pantalla todavía), se ofrece un botón para hacerlo sonar.
    const Ctor: typeof AudioContext | undefined = (window as any).AudioContext ?? (window as any).webkitAudioContext;
    if (alarm.sound !== 'none' && Ctor && (navigator as any).userActivation && !(navigator as any).userActivation.hasBeenActive) {
      setBlocked(true);
    }
    // Si sonó con la app en segundo plano, al volver a Nappy la música arranca de nuevo.
    const onVisible = () => { if (document.visibilityState === 'visible' && !cancelled) start(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      seq.current++;
      document.removeEventListener('visibilitychange', onVisible);
      handle.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alarm.profileId, alarm.label]);

  const stopThen = (fn: () => void) => () => {
    seq.current++;
    handle.current?.stop();
    fn();
  };

  return (
    <div className="fixed inset-0 z-[250] bg-gradient-to-b from-amber-300 via-orange-300 to-rose-300 flex items-center justify-center p-6 animate-in fade-in duration-300">
      <div className="max-w-sm w-full text-center space-y-6">
        <div className="inline-flex items-center justify-center w-32 h-32 bg-white rounded-[40px] shadow-2xl animate-bounce">
          <span className="text-7xl" aria-hidden>🚽</span>
        </div>
        <div className="space-y-2">
          <h2 className="text-3xl font-black text-white drop-shadow">¡Hora del baño!</h2>
          <p className="text-lg font-bold text-white/90">{alarm.label}</p>
          <p className="text-sm font-bold text-white/80">Es momento de llevar a {alarm.childName} al baño.</p>
        </div>

        {blocked && (
          <button
            onClick={() => { setBlocked(false); start(); }}
            className="w-full bg-white/30 text-white font-black py-3 rounded-2xl flex items-center justify-center gap-2"
          >
            <BellRing size={18} /> Hacer sonar la música
          </button>
        )}

        <div className="space-y-3">
          <button
            onClick={stopThen(onStartRoutine)}
            className="w-full bg-white text-orange-600 font-black text-lg py-5 rounded-3xl shadow-xl active:scale-95 transition-transform flex items-center justify-center gap-2"
          >
            <Play size={22} fill="currentColor" /> ¡Vamos! Ver la rutina
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={stopThen(onSnooze)}
              className="bg-white/30 text-white font-black py-4 rounded-2xl active:scale-95 transition-transform flex items-center justify-center gap-2 text-sm"
            >
              <Clock size={18} /> En {SNOOZE_MINUTES} min
            </button>
            <button
              onClick={stopThen(onDismiss)}
              className="bg-white/30 text-white font-black py-4 rounded-2xl active:scale-95 transition-transform flex items-center justify-center gap-2 text-sm"
            >
              <VolumeX size={18} /> Apagar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AlarmOverlay;
