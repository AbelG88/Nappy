# Nappy 🚽

App mobile-first para acompañar el proceso de dejar los pañales. Todo se guarda cifrado en el dispositivo, sin nube, sin cuentas y **sin PIN ni contraseña para entrar**.

App publicada: https://abelg88.github.io/Nappy/

## Qué hace

- **Varios perfiles** (uno por peque), con un wizard inicial: nombre, sexo (para el ícono), edad, objetivo (pis, caca o ambos), hábitos, recordatorios y cuidadores.
- **Registro rápido con chips**: tipo, resultado (logro, intento o accidente), cuidador, iniciativa y momento. La nota es opcional.
- **Historial y estadísticas** por peque.
- **Cuidadores** (papá, mamá, abuela, abuelo u otra persona) para elegirlos rápido al cargar un intento.
- **Recordatorios por peque**, con permiso de notificaciones. Se elige un solo formato:
  - *Por horarios*: levantarse, desayuno, almuerzo, siesta, merienda y cena, con hora editable y horarios propios. Suena a la hora pactada.
  - *Cada tanto tiempo*: cada 30 min, 1, 1,5, 2 o 3 h.
  - En Ajustes hay un botón de aviso de prueba.
  - **Alarma con música**: con Nappy abierta, el aviso ocupa la pantalla y suena con una melodía (Estrellita, Campanitas, Marchita, una canción propia o sin música) hasta que alguien la apaga, la pospone 5 minutos o empieza la rutina. Deja de sonar sola a los 2 minutos.
- **Rutina del baño**, a elegir en Ajustes:
  - *Rutina de pictos*: un picto por pantalla (ir, bajar el pantalón, sentarse en el inodoro, hacer, limpiarse, tirar la cadena, lavarse las manos) y el celular lee cada paso en voz alta. Los pasos se editan, ordenan y apagan, y cada uno puede usar una foto propia en lugar del dibujo.
  - *Videomodelado*: un solo video con la rutina completa, que graba o elige el adulto. Sin video cargado, se muestran los pictos.
- **Economía de fichas**: el peque gana fichas por cada logro (y un extra si avisó solo), por intentarlo y por completar la rutina; los accidentes no suman ni restan. Las canjea por premios que define el adulto. Las cantidades y los premios se ajustan en el tablero de fichas.
- **Compartir el historial entre cuidadores**: Ajustes → Datos → Exportar genera un respaldo (`.json`). Quien lo recibe lo importa y sus registros se **suman** a los suyos, sin borrar nada ni duplicar (importar dos veces es seguro). Los perfiles y cuidadores se reconocen por nombre. Los perfiles importados llegan con los recordatorios apagados.
- **Informe en PDF para profesionales**: período a elegir, resumen, horarios, detalle por día y por cuidador, y detalle de registros.
- **Instalable (PWA)**: manifest, íconos y service worker.

## Limitaciones

- Los recordatorios suenan con la app abierta o en segundo plano. Si se cierra del todo no llegan, porque no hay servidor de notificaciones push.
- La música de la alarma suena solo con Nappy abierta. En segundo plano llega la notificación con el sonido y la vibración del sistema, y la música arranca al volver a la app. El navegador no deja sonar audio hasta que se toca la pantalla una vez.
- Las fotos, el video de modelado y la canción propia se guardan solo en ese celular (IndexedDB `nappy_media`, sin cifrar) y no viajan en el backup ni en el historial compartido.
- Los datos viven en cada dispositivo: para unificarlos hay que exportar e importar.
- Si se borran los datos del navegador, se pierden: por eso la app recuerda hacer backups cifrados (`.nappy`, con su propia contraseña).
- En algunos celulares Chrome muestra "Ya se instaló esta app" y no deja instalarla. En ese caso se puede usar el acceso directo (menú → Agregar a la pantalla principal), que funciona igual.

## Datos y compatibilidad

- Los datos se guardan cifrados (AES-256-GCM) en `nappy_vault_dev_v1`, con una llave no extraíble guardada en IndexedDB (`nappy_dk`). La app abre sin PIN.
- Quien usaba PIN en versiones anteriores (`nappy_vault_v1`) lo ingresa una última vez: los datos se pasan a la llave del dispositivo, se verifica que se lean y recién después se borra la versión con PIN.
- Los datos sin cifrar de versiones anteriores (`potty_tracker_v2` / `v1`) se migran solos al abrir y recién después se borran.
- Los respaldos de versiones anteriores se pueden importar.
- Este sitio comparte origen (`abelg88.github.io`) con otras apps: **no borrar los datos del sitio** desde Chrome, porque se perderían los de todas.

## Correr en local

Requiere Node.js.

```
npm install
npm run dev
```

Pruebas de la lógica (fichas, rutina, recordatorios, respaldos):

```
npm test
```

## Publicación

Cada push a `main` despliega a GitHub Pages con el workflow `.github/workflows/deploy.yml`.
En el repo: **Settings → Pages → Source: GitHub Actions**.

## Stack

React 19, Vite 6, TypeScript, Tailwind (compilado), lucide-react, recharts, jsPDF + jspdf-autotable. Melodías con Web Audio.


## Legal

- Licencia del código: [PolyForm Noncommercial 1.0.0](LICENSE) (uso no comercial) © 2026 Abel García.
- Licencias de las librerías de terceros: `public/third-party-licenses.txt` (se regenera con `npm run licenses`).
- Textos legales (español e inglés) en [`legal/`](legal): términos y condiciones, política de privacidad y aviso médico. La app pide aceptarlos al empezar; si se cambia `LEGAL_VERSION` en `services/legal.ts`, se vuelven a pedir.
- Son borradores redactados sin asesoramiento de un abogado: conviene que los revise un profesional antes de publicar a gran escala.

## Próximos pasos

- Multilenguaje de toda la app (hoy solo los textos legales están en español e inglés).
- Código de apoyo (reconocimiento simbólico; no bloquea funciones).
