# Roadmap

Plan de trabajo de Mongo Hub. Se lee antes de empezar cualquier tarea y se actualiza al terminarla.

**Cómo usarlo**

- Las fases van en orden. Dentro de cada una, se empieza por la primera casilla sin marcar.
- Al terminar algo, se marca con `[x]`. Si cambia el plan, se apunta en «Decisiones».
- Las ideas nuevas van a «Ideas sin ordenar» hasta que se les asigne una fase.

## Fase 1. Base y módulo de música

- [x] Proyecto con Electron, React, TypeScript y pnpm
- [x] Menú y rutas generados a partir de la lista de módulos
- [x] Guardado local en SQLite con migraciones
- [x] Colección de discos, con vistas de vinilos y CDs
- [x] Eventos de música a los que he ido
- [ ] Usarlo una semana con discos reales y apuntar qué falta o sobra
- [ ] Icono propio de la aplicación

## Fase 2. Supabase

Objetivo: los mismos datos en cualquier equipo, sin perder lo guardado en local.

- [ ] Crear el proyecto en Supabase
- [ ] Decidir si la app debe funcionar sin conexión (condiciona el resto de la fase)
- [ ] Crear las tablas `music_albums` y `music_events`, partiendo de `src/main/database.ts` y
      añadiendo `user_id`
- [ ] Activar Row Level Security: cada usuario solo lee y escribe sus filas
- [ ] Inicio de sesión
- [ ] Implementar `MusicRepository` con Supabase y conectarlo en
      `src/renderer/src/modules/music/repository.ts`
- [ ] Permitir el dominio de Supabase en la CSP de `src/renderer/index.html`
- [ ] Importar a Supabase los datos de SQLite, comprobando que coincide el número de elementos
- [ ] Subir portadas propias con Supabase Storage

El repositorio es público: la URL y la clave pública van en `.env`, y la clave `service_role`
no se usa nunca en la app.

## Fase 3. Mejorar el módulo de música

- [ ] Rellenar los datos de un disco automáticamente (MusicBrainz o Discogs)
- [ ] Importar una colección desde CSV
- [ ] Lista de deseos
- [ ] Fotos y entradas de los eventos
- [ ] Estadísticas: gasto, géneros, artistas más vistos en directo

## Fase 4. Más módulos

Por decidir. Antes de empezar uno, conviene responder: qué quiero guardar, qué quiero consultar
y con qué frecuencia lo voy a usar.

- [ ] Elegir el segundo módulo
- [ ] Página de inicio con lo importante de cada módulo

## Ideas sin ordenar

- Copia de seguridad y restauración desde la app
- Actualizaciones automáticas
- Búsqueda global entre módulos

## Guía: añadir un módulo

1. Define sus esquemas y su contrato de datos en `src/shared/<modulo>.ts`.
2. Añade sus tablas como una migración nueva al final de `src/main/database.ts`.
3. Regístralo en el proceso principal (como `src/main/music.ts`) y expónlo en
   `src/preload/index.ts`.
4. Crea sus pantallas en `src/renderer/src/modules/<modulo>/`.
5. Añádelo a la lista de `src/renderer/src/modules/index.ts`.
6. Escribe pruebas de sus datos en `tests/`.

## Decisiones

| Fecha | Decisión | Motivo |
| --- | --- | --- |
| 2026-12-25 | Una sola app con módulos, no varios paquetes | Más simple mientras haya una sola aplicación |
| 2026-12-25 | SQLite local ahora, Supabase después | Se puede usar desde el primer día sin cuenta ni conexión |
| 2026-12-25 | Las pantallas solo conocen `MusicRepository` | Cambiar a Supabase sin rehacer la interfaz |
| 2026-12-25 | Vinilos y CDs comparten tabla | Son discos con distinto formato |
