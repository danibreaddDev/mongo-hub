# Mongo Hub

Lee `ROADMAP.md` antes de empezar: indica la fase actual, el siguiente paso y las decisiones
tomadas. Al terminar una tarea, marca su casilla y apunta las decisiones nuevas.

- Gestor de paquetes: pnpm. Antes de dar algo por hecho: `pnpm typecheck` y `pnpm test`.
- La interfaz y los textos están en español.
- `src/shared` contiene esquemas y contratos; `src/main`, los datos; `src/renderer`, las pantallas.
- Las pantallas acceden a los datos solo a través del repositorio de su módulo.
- No edites migraciones existentes, ni en `src/main/database.ts` ni en `supabase/migrations/`:
  añade otra. Las dos deben tener los mismos campos.
- Prueba la app con `MONGO_HUB_DATA_DIR` apuntando a otra carpeta, nunca con los datos reales.
- El repositorio es público: no subas datos personales, claves ni bases de datos.
