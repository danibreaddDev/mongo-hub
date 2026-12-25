# Mongo Hub

Mi ecosistema personal en una sola aplicación de escritorio, organizada por módulos.
Hecha con Electron, React y TypeScript.

## Módulo de música

- **Colección:** todos los discos (vinilo, CD, digital y casete), con búsqueda y orden.
- **Top de canciones:** en cada disco, canciones ordenadas y con valoración.
- **Portadas:** se buscan en [MusicBrainz](https://musicbrainz.org) o se pega una dirección.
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

Sin configurar nada, la colección se guarda en este equipo, en `%APPDATA%\mongo-hub\mongo-hub.db` (SQLite), y no
forma parte del repositorio. Para hacer una copia de seguridad, cierra la app y copia ese archivo.

Para probar sin tocar los datos reales, define `MONGO_HUB_DATA_DIR` con otra carpeta antes de
arrancar.

### Conectar con Supabase

Con Supabase, los datos quedan en tu cuenta y puedes usarlos en varios equipos. La app necesita
entonces conexión a internet.

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecuta por orden los archivos de [supabase/migrations](supabase/migrations).
   Si más adelante aparece uno nuevo, ejecuta solo ese.
3. En **Authentication > Users**, crea tu usuario con correo y contraseña.
4. En la configuración de **Authentication**, desactiva los registros nuevos: solo entrarás tú.
5. Copia `.env.example` como `.env` y rellena la URL del proyecto y la clave **publishable**.
   Nunca uses la clave secreta.
6. Arranca con `pnpm dev` e inicia sesión. Si ya tenías discos en este equipo, el resumen te
   ofrecerá copiarlos a tu cuenta.

Los valores de `.env` se incluyen al compilar: vuelve a ejecutar `pnpm dist` si los cambias.

El plan del proyecto está en [ROADMAP.md](ROADMAP.md).
