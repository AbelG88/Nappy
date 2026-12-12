import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Layout from './components/Layout';
import Tracker from './components/Tracker';
import History from './components/History';
import Statistics from './components/Statistics';
import Caregivers from './components/Caregivers';
import Settings from './components/Settings';
import ProfileWizard, { WizardResult } from './components/ProfileWizard';
import LockScreen, { LockMode } from './components/LockScreen';
import AlarmOverlay, { AlarmInfo } from './components/AlarmOverlay';
import RoutinePlayer from './components/RoutinePlayer';
import TokenBoard from './components/TokenBoard';
import BackupDialog from './components/BackupDialog';
import PasswordPrompt from './components/PasswordPrompt';
import LegalGate from './components/LegalGate';
import { LEGAL_VERSION, needsLegalAcceptance } from './services/legal';
import { storageService, mergeData, DeliveryResult } from './services/storage';
import DonationLinks from './components/DonationLinks';
import { donationReason, onDonated, onDonationShown, DonationReason } from './services/donation';
import { backupDue, backupReminderOf, daysSinceBackup, snoozeUntilTomorrow } from './services/backupReminder';
import { EncryptedBlob, WrongSecretError } from './services/crypto';
import {
  createDeviceVault,
  DeviceKeyMissingError,
  loadPlainData,
  removePlainData,
  unlockDeviceVault,
  vaultMode,
  requestPersistentStorage,
  saveVault,
} from './services/vault';
import { AppData, BackupReminder, BathroomLog, Caregiver, Profile, TokenEconomy } from './types';
import { SNOOZE_MINUTES, installAudioUnlock } from './services/alarm';
import { deleteMedia } from './services/media';
import { applyTokens, tokensForLog } from './services/tokens';
import { defaultRoutine } from './services/routine';
import { defaultTokens } from './services/tokens';
import { dueEvents, intervalDue, todayKey } from './services/reminders';
import { notificationPermission, notify } from './services/notifications';
import { CAREGIVER_PRESETS } from './constants';
import { Heart, X, ShieldAlert } from 'lucide-react';

const ROUTINE_REASON = 'Completó la rutina';

const generateId = () => Math.random().toString(36).substring(2, 15) + Date.now().toString(36);

const MainApp: React.FC<{ initialData: AppData }> = ({ initialData }) => {
  const [data, setData] = useState<AppData>(initialData);
  const [alarms, setAlarms] = useState<AlarmInfo[]>([]);
  const [routineFor, setRoutineFor] = useState<{ profileId: string; reward: number } | null>(null);
  const [showTokens, setShowTokens] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [pendingEncrypted, setPendingEncrypted] = useState<EncryptedBlob | null>(null);
  const [activeTab, setActiveTab] = useState('track');
  const [showDonation, setShowDonation] = useState(false);
  const [donationQueued, setDonationQueued] = useState<DonationReason | null>(null);
  const [addingProfile, setAddingProfile] = useState(false);

  const dataRef = useRef(data);
  useEffect(() => { dataRef.current = data; }, [data]);

  // Guardado cifrado con una pequeña espera, así varios cambios seguidos se guardan juntos.
  useEffect(() => {
    const t = setTimeout(() => { saveVault(data); }, 300);
    return () => clearTimeout(t);
  }, [data]);

  // Pide al navegador que no borre los datos de Nappy si falta espacio.
  useEffect(() => { requestPersistentStorage(); }, []);

  // Al pasar a segundo plano se guarda en el momento.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') saveVault(dataRef.current);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Con el primer toque se prepara el audio, así la alarma puede sonar con música.
  useEffect(() => installAudioUnlock(), []);

  // Alarmas: se encolan (una por peque) y se muestran a pantalla completa con música.
  const snoozeTimers = useRef<number[]>([]);
  useEffect(() => () => snoozeTimers.current.forEach(id => clearTimeout(id)), []);
  const raiseAlarm = useCallback((profile: Profile, label: string) => {
    const info: AlarmInfo = {
      profileId: profile.id,
      childName: profile.name || 'tu peque',
      label,
      sound: profile.reminders.sound,
      customSoundId: profile.reminders.customSoundId,
    };
    setAlarms(prev => [...prev.filter(a => a.profileId !== profile.id), info]);
  }, []);
  const currentAlarm = alarms[0] ?? null;
  const closeAlarm = () => setAlarms(prev => prev.slice(1));
  const snoozeAlarm = () => {
    const a = currentAlarm;
    closeAlarm();
    if (!a) return;
    const id = window.setTimeout(() => {
      const profile = dataRef.current.profiles.find(p => p.id === a.profileId);
      if (!profile || !profile.reminders.enabled) return;
      notify('¡Hora del baño! 🚽', `Ya pasaron ${SNOOZE_MINUTES} minutos: es momento de llevar a ${a.childName} al baño.`, `${a.profileId}-snooze`, { alarm: true });
      raiseAlarm(profile, a.label);
    }, SNOOZE_MINUTES * 60000);
    snoozeTimers.current.push(id);
  };

  // Rutina con videos. Las fichas por completarla se dan como mucho una vez cada 15 minutos.
  const ROUTINE_COOLDOWN_MS = 15 * 60000;
  const routineRewardFor = (profile: Profile): number => {
    const t = profile.tokens;
    if (!t.enabled || t.perRoutine <= 0) return 0;
    const last = t.history.find(h => h.reason === ROUTINE_REASON);
    return last && Date.now() - last.timestamp < ROUTINE_COOLDOWN_MS ? 0 : t.perRoutine;
  };
  /** preview = el adulto la mira desde Ajustes: no da fichas. */
  const openRoutine = (profileId: string, preview = false) => {
    const profile = dataRef.current.profiles.find(p => p.id === profileId);
    if (!profile) return;
    if (dataRef.current.activeProfileId !== profileId) setData(prev => ({ ...prev, activeProfileId: profileId }));
    setRoutineFor({ profileId, reward: preview ? 0 : routineRewardFor(profile) });
  };
  const closeRoutine = (completed: boolean) => {
    const r = routineFor;
    setRoutineFor(null);
    if (!r || !completed || r.reward <= 0) return;
    setData(prev => ({
      ...prev,
      profiles: prev.profiles.map(p => (p.id === r.profileId ? { ...p, tokens: applyTokens(p.tokens, r.reward, ROUTINE_REASON) } : p)),
    }));
  };

  // Recordatorio periódico de backup: se revisa cada minuto y al volver a la app.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 60000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);

  // Quien ya aceptó el aviso antes de que existiera el recordatorio: la cuenta arranca desde hoy.
  useEffect(() => {
    const st = data.settings;
    if (st.backupNoticeAck && !st.lastBackupAt && !st.backupNoticeAckAt) {
      setData(prev => ({ ...prev, settings: { ...prev.settings, backupNoticeAckAt: Date.now() } }));
    }
  }, [data.settings.backupNoticeAck, data.settings.lastBackupAt, data.settings.backupNoticeAckAt]);

  const backupIsDue = backupDue(data.settings, now);
  const lastBackupNotify = useRef(0);
  useEffect(() => {
    // Si la app está en segundo plano y hay permiso, también se avisa con una notificación (como mucho cada 12 h).
    if (!backupIsDue || document.visibilityState !== 'hidden') return;
    if (notificationPermission() !== 'granted') return;
    if (Date.now() - lastBackupNotify.current < 12 * 3600000) return;
    lastBackupNotify.current = Date.now();
    notify('Hora de tu backup 🔒', 'Hace un tiempo que no guardás una copia de seguridad de Nappy.', 'backup');
  }, [backupIsDue, now]);

  // Cada vez que se abre la app cuenta un ingreso; si ya toca, se encola el pedido de apoyo.
  const countedOpen = useRef(false);
  useEffect(() => {
    if (countedOpen.current) return;
    countedOpen.current = true;
    const st = dataRef.current.settings;
    const next = { ...st, donationOpens: (st.donationOpens ?? 0) + 1 };
    setData(prev => ({ ...prev, settings: { ...prev.settings, donationOpens: next.donationOpens } }));
    const reason = donationReason(next, dataRef.current.logs.length, Date.now());
    if (reason) setDonationQueued(reason);
  }, []);

  const activeProfile: Profile | undefined =
    data.profiles.find(p => p.id === data.activeProfileId) ?? data.profiles[0];

  const profileLogs = useMemo(
    () => (activeProfile ? data.logs.filter(l => l.profileId === activeProfile.id) : []),
    [data.logs, activeProfile]
  );

  // Recordatorios por peque: a la hora pactada de cada momento del día, o cada cierto tiempo.
  useEffect(() => {
    const checkReminders = () => {
      if (notificationPermission() !== 'granted') return;
      const { logs, profiles } = dataRef.current;
      const now = Date.now();

      profiles.forEach(profile => {
        const r = profile.reminders;
        if (!r?.enabled) return;
        const name = profile.name || 'tu peque';

        if (r.format === 'events') {
          const due = dueEvents(r, now);
          if (due.length === 0) return;
          const today = todayKey(now);
          due.forEach(ev =>
            notify('¡Hora del baño! 🚽', `${ev.label}: es momento de llevar a ${name} al baño.`, `${profile.id}-${ev.id}`, { alarm: true })
          );
          raiseAlarm(profile, due[due.length - 1].label);
          handleUpdateProfile(profile.id, {
            reminders: { ...r, firedOn: { ...r.firedOn, ...Object.fromEntries(due.map(e => [e.id, today])) } },
          });
        } else if (intervalDue(profile, logs, now)) {
          notify('¡Hora del baño! 🚽', `Es momento de llevar a ${name} al baño.`, `${profile.id}-interval`, { alarm: true });
          raiseAlarm(profile, 'Pasó el tiempo que elegiste');
          handleUpdateProfile(profile.id, { lastReminderSentAt: now });
        }
      });
    };

    // Al volver a abrir la app también se revisa, por si el celular durmió el temporizador.
    const onVisible = () => { if (document.visibilityState === 'visible') checkReminders(); };
    checkReminders();
    const intervalId = setInterval(checkReminders, 30000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const handleUpdateProfile = (id: string, patch: Partial<Profile>) => {
    setData(prev => ({
      ...prev,
      profiles: prev.profiles.map(p => (p.id === id ? { ...p, ...patch } : p))
    }));
  };

  const handleWizardComplete = (result: WizardResult) => {
    const newProfile: Profile = {
      id: generateId(),
      name: result.name,
      sex: result.sex,
      birthDate: result.birthDate,
      ageMonths: result.ageMonths,
      goal: result.goal,
      nightDiaper: result.nightDiaper,
      tellsNeed: result.tellsNeed,
      createdAt: Date.now(),
      lastReminderSentAt: 0,
      reminders: result.reminders,
      routine: defaultRoutine(),
      routineMode: 'pictos',
      tokens: defaultTokens(),
    };

    setData(prev => {
      const caregivers = [...prev.caregivers];
      result.caregiverRoles.forEach(role => {
        const exists = caregivers.some(c => c.name === role || c.role === role);
        if (!exists) {
          const preset = CAREGIVER_PRESETS.find(p => p.role === role);
          caregivers.push({
            id: generateId(),
            name: role,
            role: preset?.role === 'Otro' ? 'Otra persona' : 'Familia',
          });
        }
      });
      if (caregivers.length === 0) {
        caregivers.push({ id: generateId(), name: 'Cuidador', role: 'Principal' });
      }
      return {
        ...prev,
        profiles: [...prev.profiles, newProfile],
        activeProfileId: newProfile.id,
        caregivers,
      };
    });
    setAddingProfile(false);
    setActiveTab('track');
  };

  const handleSelectProfile = (id: string) => {
    setData(prev => ({ ...prev, activeProfileId: id }));
  };

  const handleDeleteProfile = () => {
    if (!activeProfile) return;
    const id = activeProfile.id;
    // Borra también sus fotos, su video y su canción propia guardados en el celular.
    activeProfile.routine.forEach(s => s.imageId && deleteMedia(s.imageId));
    if (activeProfile.modelVideoId) deleteMedia(activeProfile.modelVideoId);
    if (activeProfile.reminders.customSoundId) deleteMedia(activeProfile.reminders.customSoundId);
    setData(prev => {
      const profiles = prev.profiles.filter(p => p.id !== id);
      return {
        ...prev,
        profiles,
        activeProfileId: profiles[0]?.id ?? null,
        logs: prev.logs.filter(l => l.profileId !== id),
      };
    });
    setActiveTab('track');
  };

  const handleAddLog = (logData: Omit<BathroomLog, 'id'>): number => {
    const newLog: BathroomLog = { ...logData, id: generateId() };
    const totalAfter = dataRef.current.logs.length + 1;
    const owner = dataRef.current.profiles.find(p => p.id === logData.profileId);
    const earned = owner ? tokensForLog(owner.tokens, logData) : { amount: 0, reason: '' };
    setData(prev => ({
      ...prev,
      logs: [newLog, ...prev.logs],
      profiles: prev.profiles.map(p =>
        p.id === logData.profileId
          ? { ...p, lastReminderSentAt: Date.now(), tokens: applyTokens(p.tokens, earned.amount, earned.reason) }
          : p
      ),
      settings: { ...prev.settings, lastCaregiverId: logData.caregiverId },
    }));
    // ¿Toca pedir apoyo? Se encola y se muestra cuando no haya otra ventana abierta.
    const reason = donationReason(dataRef.current.settings, totalAfter, Date.now());
    if (reason) setDonationQueued(reason);
    return earned.amount;
  };

  const handleTokensChange = (tokens: TokenEconomy) => {
    if (activeProfile) handleUpdateProfile(activeProfile.id, { tokens });
  };

  const handleDeleteLog = useCallback((id: string) => {
    setData(prev => ({
      ...prev,
      logs: prev.logs.filter(l => l.id !== id)
    }));
  }, []);

  // Borra solo los registros del peque activo.
  const handleDeleteAllLogs = useCallback(() => {
    setData(prev => ({
      ...prev,
      logs: prev.logs.filter(l => l.profileId !== prev.activeProfileId)
    }));
  }, []);

  const handleAddCaregiver = (name: string, role: string) => {
    const newC: Caregiver = { id: generateId(), name, role };
    setData(prev => ({ ...prev, caregivers: [...prev.caregivers, newC] }));
  };

  const handleUpdateCaregiver = (id: string, name: string, role: string) => {
    setData(prev => ({
      ...prev,
      caregivers: prev.caregivers.map(c => c.id === id ? { ...c, name, role } : c)
    }));
  };

  const handleDeleteCaregiver = (id: string) => {
    setData(prev => ({ ...prev, caregivers: prev.caregivers.filter(c => c.id !== id) }));
  };

  const handleExport = () => { storageService.exportData(data); };

  const handleBackup = async (password: string): Promise<DeliveryResult> => {
    const delivered = await storageService.exportEncryptedBackup(dataRef.current, password);
    if (delivered) {
      setData(prev => ({
        ...prev,
        settings: { ...prev.settings, lastBackupAt: Date.now(), backupSnoozedUntil: undefined },
      }));
    }
    return delivered;
  };

  const handleBackupReminderChange = (patch: Partial<BackupReminder>) => {
    setData(prev => ({
      ...prev,
      settings: { ...prev.settings, backupReminder: { ...backupReminderOf(prev.settings), ...patch }, backupSnoozedUntil: undefined },
    }));
  };

  const handleBackupEmailChange = (email: string) => {
    setData(prev => ({ ...prev, settings: { ...prev.settings, backupEmail: email.trim() || undefined } }));
  };

  const mergeImported = (imported: AppData) => {
    const { data: merged, addedLogs, addedProfiles } = mergeData(dataRef.current, imported);
    setData(merged);
    const parts = [`${addedLogs} ${addedLogs === 1 ? 'registro nuevo' : 'registros nuevos'}`];
    if (addedProfiles > 0) parts.push(`${addedProfiles} ${addedProfiles === 1 ? 'perfil nuevo' : 'perfiles nuevos'}`);
    alert(`¡Listo! Se sumaron ${parts.join(' y ')}.`);
  };

  const handleImport = async (file: File) => {
    try {
      const res = await storageService.importData(file);
      if (!res) {
        alert('El archivo no es un respaldo válido de Nappy.');
      } else if (res.kind === 'encrypted') {
        setPendingEncrypted(res.blob);
      } else {
        mergeImported(res.data);
      }
    } catch (e) {
      alert('Error al importar el archivo.');
    }
  };

  const openEncryptedImport = async (password: string): Promise<string | null> => {
    if (!pendingEncrypted) return null;
    try {
      const imported = await storageService.openEncryptedBackup(pendingEncrypted, password);
      if (!imported) return 'El backup no tiene un formato válido.';
      setPendingEncrypted(null);
      mergeImported(imported);
      return null;
    } catch (e) {
      return e instanceof WrongSecretError ? 'Contraseña incorrecta.' : 'No se pudo abrir el backup.';
    }
  };

  const legalPending = needsLegalAcceptance(data.settings.termsAcceptedVersion);
  const overlays = (
    <>
      {legalPending && (
        <LegalGate
          onAccept={() => setData(prev => ({ ...prev, settings: { ...prev.settings, termsAcceptedVersion: LEGAL_VERSION, termsAcceptedAt: Date.now() } }))}
        />
      )}
      {pendingEncrypted && (
        <PasswordPrompt
          title="Backup cifrado"
          description="Ingresá la contraseña de ese backup para sumar sus datos a los tuyos."
          onSubmit={openEncryptedImport}
          onCancel={() => setPendingEncrypted(null)}
        />
      )}
    </>
  );

  // El pedido de apoyo espera a que no haya otra ventana encima (bloqueo, aviso de backup, wizard...).
  const otherOverlay =
    !!currentAlarm || !!routineFor || showTokens || legalPending || !!pendingEncrypted || showBackup || addingProfile || !activeProfile || !data.settings.backupNoticeAck || backupIsDue;
  useEffect(() => {
    if (!donationQueued || otherOverlay || showDonation) return;
    const t = setTimeout(() => {
      setDonationQueued(null);
      setShowDonation(true);
      setData(prev => ({ ...prev, settings: onDonationShown(prev.settings, prev.logs.length, Date.now()) }));
    }, 2500);
    return () => clearTimeout(t);
  }, [donationQueued, otherOverlay, showDonation]);

  // Sin perfiles: wizard de bienvenida (primer uso o tras borrar el último).
  if (!activeProfile) {
    return (
      <>
        <ProfileWizard
          isFirst
          existingCaregivers={data.caregivers}
          onComplete={handleWizardComplete}
          onImport={handleImport}
        />
        {overlays}
      </>
    );
  }

  return (
    <>
      <Layout
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        title={activeTab === 'track' ? 'Registro' : activeTab === 'history' ? 'Historial' : activeTab === 'stats' ? 'Progreso' : activeTab === 'caregivers' ? 'Equipo' : 'Ajustes'}
        profiles={data.profiles}
        activeProfileId={activeProfile.id}
        onSelectProfile={handleSelectProfile}
        onAddProfile={() => setAddingProfile(true)}
      >
        {activeTab === 'track' && (
          <Tracker
            key={activeProfile.id}
            profile={activeProfile}
            caregivers={data.caregivers}
            logs={profileLogs}
            lastCaregiverId={data.settings.lastCaregiverId}
            onAddLog={handleAddLog}
            onOpenRoutine={() => openRoutine(activeProfile.id)}
            onOpenTokens={() => setShowTokens(true)}
          />
        )}
        {activeTab === 'history' && (
          <History
            logs={profileLogs}
            caregivers={data.caregivers}
            onDeleteLog={handleDeleteLog}
            onDeleteAll={handleDeleteAllLogs}
          />
        )}
        {activeTab === 'stats' && <Statistics logs={profileLogs} />}
        {activeTab === 'caregivers' && (
          <Caregivers caregivers={data.caregivers} onAdd={handleAddCaregiver} onUpdate={handleUpdateCaregiver} onDelete={handleDeleteCaregiver} />
        )}
        {activeTab === 'settings' && (
          <Settings
            key={activeProfile.id}
            profile={activeProfile}
            logs={profileLogs}
            caregivers={data.caregivers}
            onUpdateProfile={(patch) => handleUpdateProfile(activeProfile.id, patch)}
            onDeleteProfile={data.profiles.length > 1 ? handleDeleteProfile : undefined}
            onExport={handleExport}
            onImport={handleImport}
            lastBackupAt={data.settings.lastBackupAt}
            backupReminder={backupReminderOf(data.settings)}
            onBackupReminderChange={handleBackupReminderChange}
            backupEmail={data.settings.backupEmail}
            onBackupEmailChange={handleBackupEmailChange}
            onBackup={() => setShowBackup(true)}
            onPreviewRoutine={() => openRoutine(activeProfile.id, true)}
          />
        )}
      </Layout>

      {addingProfile && (
        <ProfileWizard
          isFirst={false}
          existingCaregivers={data.caregivers}
          onComplete={handleWizardComplete}
          onCancel={() => setAddingProfile(false)}
        />
      )}

      {!data.settings.backupNoticeAck && (
        <BackupDialog
          notice
          onExport={handleBackup}
          email={data.settings.backupEmail}
          onClose={() => {}}
          onAcknowledge={() => setData(prev => ({ ...prev, settings: { ...prev.settings, backupNoticeAck: true, backupNoticeAckAt: Date.now() } }))}
          onBackupNow={() => {
            setData(prev => ({ ...prev, settings: { ...prev.settings, backupNoticeAck: true, backupNoticeAckAt: Date.now() } }));
            setShowBackup(true);
          }}
        />
      )}

      {showBackup && data.settings.backupNoticeAck && (
        <BackupDialog onExport={handleBackup} email={data.settings.backupEmail} onClose={() => setShowBackup(false)} />
      )}

      {backupIsDue && data.settings.backupNoticeAck && !showBackup && !currentAlarm && !routineFor && !showTokens && !pendingEncrypted && (
        <div className="fixed left-4 right-4 bottom-24 max-w-md mx-auto z-[90] bg-white border border-amber-200 shadow-xl rounded-3xl p-4 space-y-3 animate-in slide-in-from-bottom-4 duration-300">
          <div className="flex gap-3 items-start">
            <div className="shrink-0 w-10 h-10 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center">
              <ShieldAlert size={22} />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              <b className="text-slate-800">Toca hacer un backup.</b>{' '}
              {(() => {
                const d = daysSinceBackup(data.settings, now);
                if (d === null) return 'Guardá una copia cifrada de tus datos.';
                return data.settings.lastBackupAt
                  ? `Pasaron ${d} ${d === 1 ? 'día' : 'días'} desde el último.`
                  : `Todavía no hiciste ninguno (pasaron ${d} ${d === 1 ? 'día' : 'días'}).`;
              })()}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setData(prev => ({ ...prev, settings: { ...prev.settings, backupSnoozedUntil: snoozeUntilTomorrow(Date.now()) } }))}
              className="flex-1 bg-white text-slate-400 font-bold py-2.5 rounded-xl border border-slate-200 text-xs"
            >
              MAÑANA
            </button>
            <button
              onClick={() => setShowBackup(true)}
              className="flex-1 bg-blue-600 text-white font-black py-2.5 rounded-xl text-xs shadow-md active:scale-95 transition-transform"
            >
              HACER BACKUP
            </button>
          </div>
        </div>
      )}

      {overlays}

      {showTokens && (
        <TokenBoard
          tokens={activeProfile.tokens}
          childName={activeProfile.name}
          onChange={handleTokensChange}
          onClose={() => setShowTokens(false)}
        />
      )}

      {routineFor && (() => {
        const p = data.profiles.find(x => x.id === routineFor.profileId);
        return p ? (
          <RoutinePlayer mode={p.routineMode} steps={p.routine} modelVideoId={p.modelVideoId} childName={p.name} rewardTokens={routineFor.reward} onClose={closeRoutine} />
        ) : null;
      })()}

      {currentAlarm && (
        <AlarmOverlay
          alarm={currentAlarm}
          onStartRoutine={() => { const a = currentAlarm; closeAlarm(); openRoutine(a.profileId); }}
          onSnooze={snoozeAlarm}
          onDismiss={closeAlarm}
        />
      )}

      {showDonation && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="bg-white rounded-[40px] p-7 max-w-sm w-full shadow-2xl relative text-center space-y-5 animate-in zoom-in-95 duration-300 max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setShowDonation(false)}
              className="absolute top-5 right-5 p-2 text-slate-300 hover:text-slate-500 transition-colors"
              aria-label="Cerrar"
            >
              <X size={24} />
            </button>
            <div className="inline-flex items-center justify-center w-20 h-20 bg-rose-500 text-white rounded-[28px] shadow-xl shadow-rose-200">
              <Heart size={40} fill="currentColor" />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-black text-slate-800">¿Te sirve Nappy?</h3>
              <p className="text-sm text-slate-500 leading-relaxed px-2">
                Ya llevás <b>{data.logs.length}</b> {data.logs.length === 1 ? 'registro' : 'registros'}. Nappy es gratis y sin publicidad; si te ayuda, un aporte me permite seguir mejorándola. Es totalmente opcional.
              </p>
            </div>
            <DonationLinks size="lg" />
            <div className="space-y-1 pt-1">
              <button
                onClick={() => {
                  setData(prev => ({ ...prev, settings: onDonated(prev.settings, Date.now()) }));
                  setShowDonation(false);
                }}
                className="w-full text-[11px] font-black text-emerald-600 uppercase tracking-[0.15em] py-2"
              >
                Ya doné, ¡gracias! 💚
              </button>
              <button
                onClick={() => setShowDonation(false)}
                className="w-full text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] py-1.5 hover:text-slate-500 transition-colors"
              >
                Quizás más tarde
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

type Gate =
  | { kind: LockMode }
  | { kind: 'opening' }
  | { kind: 'creating' }
  | { kind: 'error' }
  | { kind: 'ready'; data: AppData };

const App: React.FC = () => {
  const [gate, setGate] = useState<Gate>(() => {
    const mode = vaultMode();
    // Quien venía usando PIN lo ingresa una sola vez y sus datos pasan a abrirse solos.
    if (mode === 'pin') return { kind: 'legacy-pin' };
    if (mode === 'device') return { kind: 'opening' };
    return { kind: 'creating' };
  });

  // Nappy abre sin PIN: la bóveda se abre sola con la llave del dispositivo.
  useEffect(() => {
    if (gate.kind !== 'opening') return;
    let cancelled = false;
    unlockDeviceVault()
      .then(data => { if (!cancelled) setGate({ kind: 'ready', data }); })
      .catch(err => {
        if (cancelled) return;
        console.error(err);
        setGate({ kind: err instanceof DeviceKeyMissingError ? 'nokey' : 'error' });
      });
    return () => { cancelled = true; };
  }, [gate.kind]);

  // Primer uso (o datos sin cifrar de versiones viejas): se guardan con la llave del dispositivo, sin preguntar nada.
  useEffect(() => {
    if (gate.kind !== 'creating') return;
    let cancelled = false;
    const data = loadPlainData();
    createDeviceVault(data)
      .then(() => {
        // Recién con la bóveda verificada se borran las copias viejas en texto plano.
        removePlainData();
        if (!cancelled) setGate({ kind: 'ready', data });
      })
      .catch(err => {
        console.error(err);
        if (!cancelled) setGate({ kind: 'error' });
      });
    return () => { cancelled = true; };
  }, [gate.kind]);

  if (gate.kind === 'opening' || gate.kind === 'creating') {
    return <div className="min-h-screen flex items-center justify-center text-slate-400 text-sm font-bold">Abriendo…</div>;
  }

  if (gate.kind === 'error') {
    return (
      <div className="min-h-screen bg-blue-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-[40px] p-8 max-w-sm w-full shadow-2xl space-y-5 text-center">
          <h1 className="text-xl font-black text-slate-800">No se pudieron abrir los datos</h1>
          <p className="text-sm text-slate-500 leading-relaxed">
            El navegador no dejó guardar ni leer los datos de Nappy. Si estás en modo incógnito, probá en una ventana normal.
          </p>
          <button
            onClick={() => setGate({ kind: vaultMode() === 'device' ? 'opening' : 'creating' })}
            className="w-full bg-blue-600 text-white font-black py-4 rounded-2xl active:scale-95 transition-all"
          >
            Probar de nuevo
          </button>
        </div>
      </div>
    );
  }

  if (gate.kind !== 'ready') {
    return (
      <LockScreen
        mode={gate.kind}
        onUnlocked={data => setGate({ kind: 'ready', data })}
        onWiped={() => setGate({ kind: 'creating' })}
      />
    );
  }
  return <MainApp initialData={gate.data} />;
};

export default App;
