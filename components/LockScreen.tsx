import React, { useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Lock, Upload } from 'lucide-react';
import { AppData } from '../types';
import { EncryptedBlob, WrongSecretError } from '../services/crypto';
import { storageService } from '../services/storage';
import { createDeviceVault, migratePinVault, secretIsNumeric, unlockVault, wipeAll } from '../services/vault';
import SecretInput from './SecretInput';

/**
 * Nappy ya no pide PIN. Esta pantalla solo aparece en dos casos:
 * - 'legacy-pin': alguien que usaba PIN en una versión anterior lo ingresa una última vez y sus datos
 *   pasan a abrirse solos (no se pierde nada).
 * - 'nokey': el navegador borró la llave del dispositivo; se puede restaurar un backup o empezar de cero.
 */
export type LockMode = 'legacy-pin' | 'nokey';

interface LockScreenProps {
  mode: LockMode;
  /** Datos listos (ya guardados con la llave del dispositivo). */
  onUnlocked: (data: AppData) => void;
  /** Se borró todo: arrancar como primer uso. */
  onWiped: () => void;
}

type Step = 'main' | 'forgot' | 'restore-file' | 'restore-pass' | 'wipe';

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-blue-50 flex items-center justify-center p-6">
    <div className="bg-white rounded-[40px] p-8 max-w-sm w-full shadow-2xl space-y-6">{children}</div>
  </div>
);

const Header: React.FC<{ icon: React.ReactNode; title: string; text?: React.ReactNode }> = ({ icon, title, text }) => (
  <div className="text-center space-y-3">
    <div className="inline-flex items-center justify-center w-20 h-20 bg-blue-600 text-white rounded-[28px] shadow-xl shadow-blue-200">
      {icon}
    </div>
    <h1 className="text-2xl font-black text-slate-800">{title}</h1>
    {text && <p className="text-sm text-slate-500 leading-relaxed">{text}</p>}
  </div>
);

const PrimaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ children, ...rest }) => (
  <button
    {...rest}
    className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black py-4 rounded-2xl shadow-lg shadow-blue-100 active:scale-95 transition-all"
  >
    {children}
  </button>
);

const LinkButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ children, ...rest }) => (
  <button
    type="button"
    {...rest}
    className="w-full text-[11px] font-black text-slate-400 uppercase tracking-[0.15em] py-2 hover:text-slate-600 transition-colors"
  >
    {children}
  </button>
);

const ErrorText: React.FC<{ text: string }> = ({ text }) =>
  text ? <p className="text-xs font-bold text-rose-500 text-center">{text}</p> : null;

const LockScreen: React.FC<LockScreenProps> = ({ mode, onUnlocked, onWiped }) => {
  const [step, setStep] = useState<Step>('main');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [backupBlob, setBackupBlob] = useState<EncryptedBlob | null>(null);
  const [backupPass, setBackupPass] = useState('');
  const [wipeText, setWipeText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const goTo = (s: Step) => {
    setPin('');
    setError('');
    setBackupPass('');
    setWipeText('');
    setStep(s);
  };

  // --- PIN de una versión anterior: se abre una última vez y se pasa a la llave del dispositivo ---
  const submitLegacyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!pin) return;
    setBusy(true);
    try {
      const data = await unlockVault(pin);
      await migratePinVault(data);
      onUnlocked(data);
    } catch (err) {
      setError(err instanceof WrongSecretError ? 'PIN incorrecto.' : 'No se pudieron abrir los datos.');
      setPin('');
      setBusy(false);
    }
  };

  // --- Restaurar desde backup ---
  const finishRestore = async (data: AppData) => {
    setBusy(true);
    try {
      await createDeviceVault(data);
      // Si quedaba una bóveda vieja con PIN (olvidado), ya no sirve.
      wipeLegacyIfAny();
      onUnlocked(data);
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar el backup en este celular. Probá de nuevo.');
      setBusy(false);
    }
  };

  const wipeLegacyIfAny = () => {
    try { localStorage.removeItem('nappy_vault_v1'); } catch { /* sin almacenamiento */ }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    setError('');
    const res = await storageService.importData(file);
    if (!res) return setError('El archivo no es un backup válido de Nappy.');
    if (res.kind === 'plain') {
      await finishRestore(res.data);
    } else {
      setBackupBlob(res.blob);
      goTo('restore-pass');
    }
  };

  const submitBackupPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupBlob) return;
    setError('');
    setBusy(true);
    try {
      const data = await storageService.openEncryptedBackup(backupBlob, backupPass);
      if (!data) throw new Error('formato');
      await finishRestore(data);
    } catch (err) {
      setError(err instanceof WrongSecretError ? 'Contraseña del backup incorrecta.' : 'El backup no se pudo leer.');
      setBusy(false);
    }
  };

  const confirmWipe = () => {
    wipeAll();
    onWiped();
  };

  const escapeOptions = (
    <div className="space-y-3">
      <PrimaryButton type="button" onClick={() => goTo('restore-file')}>
        Restaurar desde un backup
      </PrimaryButton>
      <button
        type="button"
        onClick={() => goTo('wipe')}
        className="w-full bg-rose-50 text-rose-600 font-black py-4 rounded-2xl border border-rose-100 active:scale-95 transition-all"
      >
        Borrar todo y empezar de cero
      </button>
    </div>
  );

  if (step === 'forgot') {
    return (
      <Card>
        <Header
          icon={<AlertTriangle size={40} />}
          title="Olvidé mi PIN"
          text="Tus datos anteriores están cifrados con ese PIN y no se puede recuperar. Tenés dos salidas."
        />
        {escapeOptions}
        <LinkButton onClick={() => goTo('main')}>
          <ArrowLeft size={12} className="inline mr-1" /> Volver
        </LinkButton>
      </Card>
    );
  }

  if (step === 'restore-file') {
    return (
      <Card>
        <Header
          icon={<Upload size={40} />}
          title="Restaurar backup"
          text="Elegí el archivo de backup (.nappy o .json). Si es un backup cifrado, te vamos a pedir su contraseña."
        />
        <input ref={fileRef} type="file" accept=".nappy,.json" onChange={handleFile} className="hidden" />
        <PrimaryButton type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? 'Restaurando…' : 'Elegir archivo'}
        </PrimaryButton>
        <ErrorText text={error} />
        <LinkButton onClick={() => goTo(mode === 'legacy-pin' ? 'forgot' : 'main')}>
          <ArrowLeft size={12} className="inline mr-1" /> Volver
        </LinkButton>
      </Card>
    );
  }

  if (step === 'restore-pass') {
    return (
      <Card>
        <Header icon={<Lock size={40} />} title="Contraseña del backup" text="Es la que pusiste cuando creaste ese backup." />
        <form onSubmit={submitBackupPass} className="space-y-4">
          <SecretInput label="Contraseña del backup" value={backupPass} onChange={setBackupPass} passphrase autoFocus />
          <ErrorText text={error} />
          <PrimaryButton type="submit" disabled={busy || !backupPass}>
            {busy ? 'Abriendo…' : 'Abrir backup'}
          </PrimaryButton>
        </form>
        <LinkButton onClick={() => goTo('restore-file')}>
          <ArrowLeft size={12} className="inline mr-1" /> Elegir otro archivo
        </LinkButton>
      </Card>
    );
  }

  if (step === 'wipe') {
    return (
      <Card>
        <Header
          icon={<AlertTriangle size={40} />}
          title="¿Borrar todo?"
          text={
            <>
              Se van a borrar <b>todos los perfiles y registros</b> de este celular y no se pueden recuperar si no tenés un backup.
              Para confirmar, escribí <b>BORRAR</b>.
            </>
          }
        />
        <input
          value={wipeText}
          onChange={e => setWipeText(e.target.value)}
          className="w-full bg-slate-50 border-2 border-slate-100 focus:border-rose-300 outline-none rounded-2xl px-4 py-3.5 text-center text-lg font-black tracking-widest text-slate-700"
          placeholder="BORRAR"
          autoCapitalize="characters"
        />
        <button
          type="button"
          disabled={wipeText.trim().toUpperCase() !== 'BORRAR'}
          onClick={confirmWipe}
          className="w-full bg-rose-600 disabled:opacity-40 text-white font-black py-4 rounded-2xl active:scale-95 transition-all"
        >
          Borrar todo
        </button>
        <LinkButton onClick={() => goTo(mode === 'nokey' ? 'main' : 'forgot')}>
          <ArrowLeft size={12} className="inline mr-1" /> Cancelar
        </LinkButton>
      </Card>
    );
  }

  if (mode === 'nokey') {
    return (
      <Card>
        <Header
          icon={<AlertTriangle size={40} />}
          title="No se pueden abrir los datos"
          text="El navegador borró la llave que protegía los datos de este celular (pasa al borrar los datos del sitio). Si tenés un backup, podés restaurarlo."
        />
        {escapeOptions}
      </Card>
    );
  }

  return (
    <Card>
      <Header
        icon={<Lock size={40} />}
        title="Nappy ya no pide PIN"
        text="Ingresá tu PIN una última vez. Tus datos quedan guardados en este celular y desde ahora Nappy abre directo."
      />
      <form onSubmit={submitLegacyPin} className="space-y-4">
        <SecretInput
          label={secretIsNumeric() ? 'PIN' : 'Contraseña'}
          value={pin}
          onChange={setPin}
          passphrase={!secretIsNumeric()}
          autoFocus
          autoComplete="current-password"
        />
        <ErrorText text={error} />
        <PrimaryButton type="submit" disabled={busy || !pin}>
          {busy ? 'Abriendo…' : 'Abrir y no pedir más'}
        </PrimaryButton>
      </form>
      <LinkButton onClick={() => goTo('forgot')}>Olvidé mi PIN</LinkButton>
    </Card>
  );
};

export default LockScreen;
