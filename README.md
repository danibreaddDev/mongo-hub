# Mongo Hub

Mi ecosistema personal en una sola aplicación de escritorio, organizada por módulos.
Hecha con Electron, React y TypeScript.

## Módulo de música

- **Colección:** todos los discos (vinilo, CD, digital y casete), con búsqueda y orden.
- **Vinilos** y **CDs:** la misma colección, filtrada por formato.
- **Eventos:** conciertos, festivales y sesiones a los que he ido, agrupados por año.
- **Resumen:** totales y lo último añadido.

## Puesta en marcha

Necesitas Node.js 24 o posterior y pnpm.

```sh
pnpm install
pnpm dev
```

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Abre la app con recarga automática |
| `pnpm test` | Ejecuta las pruebas |
| `pnpm typecheck` | Comprueba los tipos |
| `pnpm build` | Compila en `out/` |
| `pnpm dist` | Genera el instalador de Windows en `dist/` |

## Datos

La colección se guarda en este equipo, en `%APPDATA%\mongo-hub\mongo-hub.db` (SQLite), y no
forma parte del repositorio. Para hacer una copia de seguridad, cierra la app y copia ese archivo.

Para probar sin tocar los datos reales, define `MONGO_HUB_DATA_DIR` con otra carpeta antes de
arrancar.

El siguiente paso es conectar la app a Supabase. El plan está en [ROADMAP.md](ROADMAP.md).
