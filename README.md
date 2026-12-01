# Tablero Studio — Analizador de Ajedrez, Entrenador Amenadiel y Leyendas

Plataforma profesional de análisis táctico, entrenamiento de aperturas y duelos contra leyendas del ajedrez impulsada por **Stockfish 19 WASM** (100% en tu dispositivo, sin servidores de pago ni claves API), con soporte para **Vercel**, **Netlify**, **PWA Offline** y compilación automática de **APK para Android** desde **GitHub**.

## Características Principales

- **Analizador PGN con Stockfish 19 WASM**:
  - Caché de posiciones y tabla de transposición (32 MB) para análisis rápidos y fluidos.
  - Detección precisa de sacrificios **Brillantes (`!!`)**, **Geniales (`!`)**, **Mejor (`★`)**, **Libro (`L`)**, **Imprecisiones (`?!`)**, **Errores (`?`)** y **Graves (`??`)**.
  - Líneas de refutación interactivas en errores y modo **"Reintentar Errores"**.
  - Precisión % calibrada, Elo estimado, fases de juego y exportación a **PDF profesional**.
- **Bots, Leyendas y Entrenador Amenadiel**:
  - **Amenadiel (2250 Elo)**: Entrenador paso a paso con biblioteca ECO de más de 70 aperturas y defensas, alertas de desviación teórica, plan de ataque en tiempo real y pistas tácticas en dos niveles.
  - **Leyendas en su Elo máximo**: **Bobby Fischer (2785 Elo)**, **José Raúl Capablanca (2725 Elo)**, **Mikhail Tal (2705 Elo)**, **Paul Morphy (2690 Elo)** y **Stockfish 19 (3200+ Elo)** con retratos, estilos de juego diferenciados y comentarios en vivo.
  - Ventana de partida dedicada con **arrastrar y soltar táctil** optimizado para Android y escritorio.
- **Conexión Directa con Chess.com y Lichess**: Busca cualquier jugador público para explorar su historial y analizar sus partidas.

---

## Descargar como App Android (.apk) directo desde GitHub (Sin depuración USB)

Este repositorio incluye **Capacitor** (`capacitor.config.ts`) y un flujo automático de **GitHub Actions** (`.github/workflows/build-apk.yml`) que compila el **`.apk`** en la nube cada vez que subes cambios:

1. Crea un repositorio en tu cuenta de **GitHub** y sube todos los archivos de este proyecto.
2. En GitHub, entra a la pestaña **Actions** y verifica que el flujo **"Compilar APK Android (Tablero Studio)"** termine en verde (tarda ~3 minutos).
3. Al finalizar, puedes descargar `TableroStudio-Android.apk` desde:
   - La sección **Releases** de tu repositorio (tag `apk-latest`), **o**
   - Dentro del resumen de la ejecución en **Actions → Artifacts (`TableroStudio-Android-APK`)**.
4. Abre el archivo `.apk` directamente desde tu celular Android e instálalo (sin necesidad de conectar cables ni activar depuración USB).

### Alternativa instantánea (PWA Offline)
Al desplegar la web en **Vercel** o **Netlify**, puedes pulsar **"Instalar App"** en Chrome desde tu Android o **"Añadir a pantalla de inicio"** en iOS para usarla como aplicación nativa e incluso **sin conexión a internet** (Stockfish 19 queda guardado en caché).

---

## Despliegue Web en Vercel o Netlify

1. Sube este proyecto a **GitHub**.
2. Importa el repositorio en **Vercel** o **Netlify**.
3. `vercel.json` y `netlify.toml` ya están listos (`npm run build` → `dist`).
