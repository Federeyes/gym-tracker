# Mi Gym

App de Android para seguir tu rutina de gimnasio. Gratis, sin publicidad, sin cuentas y sin internet: todo queda guardado en tu teléfono.

## Qué hace

- **Rutina por día**: cargás los ejercicios de cada día de la semana, con series, repeticiones, peso y descanso.
- **Catálogo de más de 100 ejercicios** en español, con animación de cómo se hace, músculos que trabaja (principales y secundarios), pasos y un consejo de técnica. También podés crear ejercicios propios.
- **Alternativas**: cada ejercicio muestra otros parecidos, ordenados del más al menos similar. Si la máquina está ocupada o rota, la cambiás solo por hoy con un toque, o la reemplazás en la rutina.
- **Entrenamiento guiado**: sigue el orden de tu rutina, marca la serie que toca, te muestra lo que hiciste la vez anterior y te avisa cuándo conviene subir el peso.
- **Cronómetro de descanso**: arranca solo al marcar cada serie, con el tiempo recomendado según el tipo de ejercicio y las repeticiones. Suena, vibra y manda una notificación aunque la app esté en segundo plano. También tiene botones rápidos (45 s, 1 min, 1:30, 2 min, 3 min) y ±15 s.
- **Historial** de todos los entrenamientos.
- **Progreso**: gráficos por ejercicio (peso máximo, 1RM estimado y volumen), récords, constancia semanal y peso corporal.
- **Perfil y consejos**: sexo, año de nacimiento, altura, peso y experiencia. Con eso la app analiza tu rutina (series por músculo por semana, frecuencia) y te da consejos basados en estudios científicos, con la fuente.
- **Copia de seguridad**: exportás un archivo con todos tus datos (para guardarlo en Drive o mandártelo por WhatsApp) y lo podés restaurar.

## Instalar en el teléfono

1. Desde el celular, entrá a **https://github.com/Federeyes/gym-tracker/releases/latest** y tocá **MiGym.apk** para descargarlo.
2. Abrí el archivo descargado. La primera vez Android te va a pedir permiso para "instalar apps desconocidas" desde el navegador (Chrome): tocá **Configuración**, activá **Permitir de esta fuente** y volvé atrás.
3. Tocá **Instalar**. Si aparece un aviso de Play Protect, elegí **Instalar de todas formas** (pasa con cualquier app que no viene de Play Store).
4. Al abrir la app y empezar un entrenamiento, aceptá el permiso de **notificaciones** para que el cronómetro te avise.

## Actualizar

Cada vez que se cambia la app, GitHub compila una versión nueva sola (tarda unos 5 minutos). Para actualizar, repetí los pasos 1 a 3: se instala encima y **tus datos se conservan**.

No desinstales la app para actualizarla: desinstalar borra los datos del teléfono. Antes de cambiar de teléfono, guardá una copia de seguridad desde **Más → Ajustes y copia**.

## Para quien mantiene el código

- App web con [Preact](https://preactjs.com/) + [Vite](https://vite.dev/), empaquetada para Android con [Capacitor](https://capacitorjs.com/).
- `npm run dev` para probar en el navegador, `npm test` para las pruebas.
- Los datos se guardan con `@capacitor/preferences` (almacenamiento interno de la app), que se conserva al instalar una versión nueva encima.
- El catálogo de ejercicios (`src/catalog.json`) se genera con `node scripts/build-catalog.mjs <exercises.json>` a partir de `scripts/catalog-source.mjs` y de [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (dominio público), de donde salen las imágenes.
- `.github/workflows/build-apk.yml` compila el APK en GitHub Actions (gratis en repositorios públicos) y lo publica en Releases en cada cambio a `main`.
- Firma: el APK se firma con una llave guardada en los secrets del repositorio `ANDROID_KEYSTORE_BASE64` (el archivo `.keystore` en base64) y `ANDROID_KEYSTORE_PASSWORD`. Tiene que ser siempre la misma llave: si cambia, Android no acepta la actualización. La llave nunca se sube al repositorio.

## Créditos

Imágenes de ejercicios: [free-exercise-db](https://github.com/yuhonas/free-exercise-db), liberado al dominio público (Unlicense).
