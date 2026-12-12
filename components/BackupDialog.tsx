import React, { useState } from 'react';
import { AlertTriangle, Check, Download, Mail, X } from 'lucide-react';
import { validateSecret } from '../services/crypto';
import { DeliveryResult } from '../services/storage';
import { backupMailto, isValidEmail } from '../services/backupReminder';
import SecretInput from './SecretInput';

interface BackupDialogProps {
  /** true = aviso tras crear el perfil ("guardá tu backup"): solo informa, no pide contraseña hasta que elijan hacerlo. */
  notice?: boolean;
  /** Genera y entrega el backup cifrado con la contraseña elegida. */
  onExport: (password: string) => Promise<DeliveryResult>;
  /** Correo propio guardado en Ajustes (para el botón "Abrir correo"). */
  email?: string;
  /** Cierra el diálogo (en modo aviso, solo se muestra la X si ya aceptó). */
  onClose: () => void;
  /** Modo aviso: "Más tarde". */
  onAcknowledge?: () => void;
  /** Modo aviso: "Hacer el backup ahora" (abre el diálogo normal, que recién ahí pide la contraseña del backup). */
  onBackupNow?: () => void;
}

const BackupDialog: React.FC<BackupDialogProps> = ({ notice = false, onExport, onClose, onAcknowledge, onBackupNow, email }) => {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<DeliveryResult>(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const problem = validateSecret(pw);
    if (problem) return setError(problem);
    if (pw !== pw2) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    try {
      setDone(await onExport(pw));
    } catch (err) {
      console.error(err);
      setError('No se pudo crear el backup. Probá de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="bg-white rounded-[40px] p-7 max-w-sm w-full shadow-2xl relative space-y-5 max-h-[90vh] overflow-y-auto">
        {!notice && (
          <button onClick={onClose} className="absolute top-5 right-5 p-2 text-slate-300 hover:text-slate-500" aria-label="Cerrar">
            <X size={22} />
          </button>
        )}

        <div className="text-center space-y-3">
          <div className={`inline-flex items-center justify-center w-16 h-16 rounded-[24px] text-white shadow-lg ${notice ? 'bg-amber-500 shadow-amber-100' : 'bg-blue-600 shadow-blue-100'}`}>
            {notice ? <AlertTriangle size={32} /> : <Download size={32} />}
          </div>
          <h3 className="text-xl font-black text-slate-800">{notice ? 'Guardá tu backup' : 'Backup cifrado'}</h3>
          <p className="text-sm text-slate-500 leading-relaxed">
            {notice ? (
              <>
                Tus datos viven solo en este celular. Si cambiás de celular, se borra la app o se borran los datos del navegador,{' '}
                <b>sin un backup se pierden</b>. Te recomiendo hacer uno y guardarlo en un lugar seguro (Drive, tu mail, otra persona de confianza). Para entrar a Nappy no hace falta ninguna clave: la contraseña es solo para el archivo del backup.
              </>
            ) : (
              'Se genera un archivo .nappy cifrado con una contraseña. Guardalo donde quieras: sin esa contraseña nadie puede abrirlo.'
            )}
          </p>
        </div>

        {notice ? null : !done ? (
          <form onSubmit={submit} className="space-y-4">
            <SecretInput label="Contraseña del backup" value={pw} onChange={setPw} passphrase autoComplete="new-password" />
            <SecretInput label="Repetí la contraseña" value={pw2} onChange={setPw2} passphrase autoComplete="new-password" />
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Es solo para este archivo, no para entrar a Nappy. Anotala: sin ella el backup no se puede abrir.
            </p>
            {error && <p className="text-xs font-bold text-rose-500 text-center">{error}</p>}
            <button
              type="submit"
              disabled={busy || !pw || !pw2}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black py-4 rounded-2xl shadow-lg shadow-blue-100 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Download size={18} />
              {busy ? 'Creando…' : 'Descargar backup cifrado'}
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4 flex gap-3 text-emerald-700">
              <Check className="shrink-0" />
              <p className="text-xs leading-relaxed">
                <b>Listo.</b>{' '}
                {done === 'downloaded'
                  ? 'El archivo se descargó en este dispositivo. Guardalo en un lugar seguro (Drive, tu mail) y no pierdas la contraseña.'
                  : 'Guardá el archivo en un lugar seguro y no pierdas la contraseña.'}
              </p>
            </div>
            {email && isValidEmail(email) && (
              <a
                href={backupMailto(email)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-600 font-bold py-3 rounded-2xl text-sm flex items-center justify-center gap-2"
              >
                <Mail size={16} /> Abrir correo a {email}
              </a>
            )}
          </div>
        )}

        {notice ? (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={onBackupNow}
              className="w-full bg-blue-600 text-white font-black py-4 rounded-2xl shadow-lg shadow-blue-100 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Download size={18} /> Hacer el backup ahora
            </button>
            <button
              type="button"
              onClick={onAcknowledge}
              className="w-full text-[11px] font-black text-slate-400 uppercase tracking-[0.15em] py-2"
            >
              Más tarde
            </button>
          </div>
        ) : (
          done && (
            <button type="button" onClick={onClose} className="w-full bg-slate-800 text-white font-black py-3.5 rounded-2xl active:scale-95 transition-all">
              Cerrar
            </button>
          )
        )}
      </div>
    </div>
  );
};

export default BackupDialog;
