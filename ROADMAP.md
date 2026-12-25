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
- [x] Top de canciones de cada disco, con valoración
- [ ] Usarlo una semana con discos reales y apuntar qué falta o sobra
- [ ] Icono propio de la aplicación

## Fase 2. Supabase

Objetivo: los mismos datos en cualquier equipo, sin perder lo guardado en local.

- [x] Decidir si la app debe funcionar sin conexión
- [x] Escribir las tablas y la seguridad por usuario (RLS) en `supabase/migrations/`
- [x] Inicio de sesión con correo y contraseña
- [x] `MusicRepository` con Supabase
- [x] Copiar a Supabase los datos de este equipo, comprobando que llegan todos
- [x] Crear el proyecto en Supabase y configurarlo (pasos en `README.md`)
- [ ] Probar la app con el proyecto real
- [ ] Subir portadas propias con Supabase Storage

El repositorio es público: la URL y la clave pública van en `.env`, y la clave `service_role`
no se usa nunca en la app.

## Fase 3. Mejorar el módulo de música

- [x] Buscar la portada en MusicBrainz
- [ ] Rellenar el año y las canciones de un disco desde MusicBrainz
- [ ] Importar una colección desde CSV
- [ ] Lista de deseos
- [ ] Fotos y entradas de los eventos
- [ ] Estadísticas: gasto en eventos, géneros, canciones mejor valoradas, artistas más vistos en directo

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
2. Añade sus tablas como una migración nueva al final de `src/main/database.ts` y, con los mismos
   campos más `user_id`, permisos y RLS, en un archivo nuevo de `supabase/migrations/`.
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
| 2026-12-25 | Con Supabase, la app necesita conexión | Sincronizar cambios sin conexión complica mucho la app |
| 2026-12-25 | Sin `.env`, la app sigue usando SQLite | Se puede desarrollar y probar sin cuenta |
| 2026-12-25 | El usuario se crea en el panel de Supabase, sin registro en la app | Es una app personal: menos código y menos superficie expuesta |
| 2026-12-25 | Los discos no guardan estado, precio ni sello | No me interesa registrarlos |
| 2026-12-25 | Las canciones se guardan dentro del disco, en orden | El puesto en la lista es el top, y se guarda todo de una vez |
