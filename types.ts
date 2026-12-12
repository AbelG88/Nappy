export enum LogType {
  PEE = 'Pee',
  POOP = 'Poop',
  BOTH = 'Both'
}

export type Sex = 'girl' | 'boy' | 'unknown';
export type Goal = 'pee' | 'poop' | 'both';
export type TellsNeed = 'yes' | 'sometimes' | 'no';
export type Initiative = 'asked' | 'taken';

export type ReminderFormat = 'events' | 'interval';

/** Música de la alarma: una melodía de la app, una canción propia (guardada en el celular) o solo la notificación. */
export type AlarmSound = 'none' | 'estrellita' | 'campanitas' | 'marcha' | 'custom';

export interface ReminderEvent {
  id: string;
  /** Ej: "Después del almuerzo". */
  label: string;
  /** Hora del aviso, "HH:MM" (24 h). */
  time: string;
  enabled: boolean;
  /** Horario agregado a mano (se puede borrar). */
  custom?: boolean;
}

export interface Reminders {
  enabled: boolean;
  /** Por horarios (después de cada evento del día) o cada cierto tiempo. */
  format: ReminderFormat;
  intervalMinutes: number;
  events: ReminderEvent[];
  /** Último día en que ya se avisó cada horario ("YYYY-MM-DD"), para no repetir. */
  firedOn: Record<string, string>;
  /** Alarma con música cuando Nappy está abierta (por defecto, Estrellita). */
  sound: AlarmSound;
  /** Id de la canción propia en el almacenamiento de medios del celular. */
  customSoundId?: string;
  /** Nombre del archivo de la canción propia, para mostrarlo. */
  customSoundName?: string;
}

/** Un paso de la rutina de pictos: un dibujo (emoji) o una foto propia, y su nombre. */
export interface RoutineStep {
  id: string;
  /** Uno o más pictos (emojis) seguidos, por ejemplo "⬇️👖". Ver `pictosOf`. */
  emoji: string;
  label: string;
  /** Foto o imagen propia cargada por el adulto, guardada solo en este celular (no viaja en los backups). */
  imageId?: string;
  enabled: boolean;
}

/** Cómo se muestra la rutina: pictos paso a paso o un video de modelado con la rutina completa. */
export type RoutineMode = 'pictos' | 'video';

export interface Reward {
  id: string;
  emoji: string;
  label: string;
  /** Fichas que cuesta. */
  cost: number;
}

export interface TokenMovement {
  id: string;
  timestamp: number;
  /** Positivo = ganó; negativo = canjeó o se corrigió. */
  delta: number;
  reason: string;
}

/** Economía de fichas: el peque gana fichas por sus logros y las canjea por premios que define el adulto. */
export interface TokenEconomy {
  enabled: boolean;
  balance: number;
  /** Fichas por cada logro (hizo en el baño). */
  perSuccess: number;
  /** Fichas por intentarlo aunque no salga (0 = nada). */
  perAttempt: number;
  /** Fichas por completar la rutina con videos. */
  perRoutine: number;
  /** Fichas extra cuando avisa solo y lo logra. */
  perAsked: number;
  rewards: Reward[];
  /** Últimos movimientos (los más nuevos primero). */
  history: TokenMovement[];
}

export interface Profile {
  id: string;
  name: string;
  sex: Sex;
  /** Fecha de nacimiento "YYYY-MM-DD"; con ella la edad se calcula sola. */
  birthDate?: string;
  /** Edad en meses al crear el perfil. Solo se usa si no hay fecha de nacimiento (perfiles anteriores). */
  ageMonths: number;
  /** Qué se está entrenando: pis, caca o ambos. */
  goal: Goal;
  /** true si todavía usa pañal para dormir. */
  nightDiaper: boolean;
  /** Si avisa cuando tiene ganas. */
  tellsNeed: TellsNeed;
  createdAt: number;
  lastReminderSentAt: number;
  reminders: Reminders;
  /** Pasos de la rutina de pictos. */
  routine: RoutineStep[];
  routineMode: RoutineMode;
  /** Video de modelado (la rutina completa), guardado solo en este celular. */
  modelVideoId?: string;
  modelVideoName?: string;
  tokens: TokenEconomy;
}

export interface BathroomLog {
  id: string;
  profileId: string;
  timestamp: number;
  type: LogType;
  success: boolean;
  /** Se hizo encima (cuenta como no logrado). */
  accident?: boolean;
  /** Avisó solo o lo llevamos nosotros. */
  initiative?: Initiative;
  notes: string;
  caregiverId: string;
}

export interface Caregiver {
  id: string;
  name: string;
  role: string;
}

export type BackupFrequency = 'weekly' | 'biweekly' | 'monthly';

export interface BackupReminder {
  enabled: boolean;
  frequency: BackupFrequency;
}

export interface AppSettings {
  /** Última vez que se mostró el pedido de apoyo (arranca en la fecha de instalación). */
  lastDonationPrompt: number;
  /** Ingresos a la app desde el último pedido de apoyo. */
  donationOpens?: number;
  /** Cantidad de registros que había en el último pedido de apoyo. */
  donationLogsAtPrompt?: number;
  /** "Ya doné": no pedir hasta esta fecha (ms). */
  donationQuietUntil?: number;
  /** Último cuidador elegido al registrar, para preseleccionarlo. */
  lastCaregiverId?: string;
  /** Versión de los textos legales aceptada y cuándo (ms). */
  termsAcceptedVersion?: string;
  termsAcceptedAt?: number;
  /** La persona ya vio el aviso de "guardá tu backup" y lo aceptó. */
  backupNoticeAck?: boolean;
  /** Último backup cifrado generado (ms). */
  lastBackupAt?: number;
  /** Cuándo aceptó el aviso inicial; sirve de punto de partida si todavía no hizo ningún backup. */
  backupNoticeAckAt?: number;
  /** Recordatorio periódico de backup (por defecto: activado, cada semana). */
  backupReminder?: BackupReminder;
  /** "Recordármelo mañana": no avisar antes de este momento (ms). */
  backupSnoozedUntil?: number;
  /** Correo propio al que mandarse el backup (opcional). */
  backupEmail?: string;
}

export interface AppData {
  version: 2;
  profiles: Profile[];
  activeProfileId: string | null;
  logs: BathroomLog[];
  caregivers: Caregiver[];
  settings: AppSettings;
}
