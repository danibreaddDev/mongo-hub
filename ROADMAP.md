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
- [x] Fotos y vídeos de los eventos: subida comprimida y carpeta de este equipo
- [x] Copiar fotos y vídeos del móvil a la carpeta del evento
- [x] Probar la copia con un móvil real
- [x] Ver y subir fotos HEIC
- [x] Ver los vídeos del móvil antes de copiarlos
- [x] Probar los vídeos con el móvil real
- [x] Eventos de varios días
- [x] Separar los eventos en próximos y completados
- [ ] Entradas de los eventos
- [ ] Estadísticas: gasto en eventos, géneros, canciones mejor valoradas, artistas más vistos en directo

## Fase 4. Más módulos

- [x] Ocultar en el menú las pestañas de cada módulo

El resto, por decidir. Antes de empezar uno, conviene responder: qué quiero guardar, qué quiero consultar
y con qué frecuencia lo voy a usar.

- [ ] Elegir el segundo módulo
- [x] Módulo monetario: ingresos y gastos, y suscripciones con aviso antes de cada cobro
- [x] Ejecutar en Supabase la migración `20261227220000_money.sql`
- [x] Suscripciones compartidas: lo que debe cada persona, cobro a cobro, con avisos
- [x] Ejecutar en Supabase la migración `20261227230000_subscription_members.sql`
- [ ] Probar el módulo monetario con los datos reales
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
| 2026-12-25 | Las fotos y vídeos se comprimen en el equipo antes de subirlos | El plan gratuito de Supabase da 1 GB en total y 50 MB por archivo |
| 2026-12-25 | Las subidas no tienen tabla: la lista sale del almacén `event-media` | Así no puede haber filas sin archivo ni al revés |
| 2026-12-25 | Sin Supabase no hay subidas, solo la carpeta del equipo | Copiar archivos dentro del mismo equipo no ahorra espacio |
| 2026-12-25 | En `D:/fotos/eventos` la app solo añade archivos: nunca borra ni sobrescribe | Son los originales |
| 2026-12-25 | Que un evento esté completado se calcula con su fecha, no se guarda | No hay que marcarlo a mano; el del mismo día cuenta como próximo |
| 2026-12-25 | El móvil se lee con un script de PowerShell que usa las funciones del Explorador | Windows no le da letra de unidad, y así no hace falta compilar módulos nativos |
| 2026-12-26 | Los vídeos del móvil se leen por trozos, sin copiarlos antes | Pesan cientos de MB, y así empiezan enseguida |
| 2026-12-26 | El selector del móvil enseña solo las fechas del evento y la madrugada siguiente | Hay miles de fotos, y muchos conciertos acaban pasada la medianoche |
| 2026-12-26 | Los trozos se piden al móvil con la orden `GetPartialObject64` de Android | Con la lectura normal de Windows, saltar a un punto obliga a leer todo lo anterior |
| 2026-12-26 | Las fotos HEIC se convierten a JPEG con `libheif-js` (LGPL-3.0) en un hilo aparte | Ni Chromium ni Windows las leen de serie; en la cuadrícula se usa la miniatura que llevan dentro |
| 2026-12-27 | El próximo cobro de una suscripción se calcula desde la fecha de un cobro; no se guarda | Así no hay que actualizarlo a mano |
| 2026-12-27 | Los avisos de cobro se juntan por cuenta y se quitan al marcar el dinero como listo | En Revolut se ingresa todo de una vez |
| 2026-12-27 | Los cobros de suscripciones no se apuntan solos como gastos | La app no sabe si el cobro se ha hecho de verdad |
| 2026-12-27 | Las personas y sus pagos se guardan dentro de la suscripción; la deuda se calcula con los cobros | Se guarda todo de una vez y nadie tiene que sumar cada mes |
| 2026-12-27 | Si cambia la parte de alguien o el ciclo, los cobros anteriores conservan su importe | Una subida de precio no debe cambiar lo que ya se debía |
| 2026-12-27 | Las personas se unen por nombre entre suscripciones | Evita mantener una lista de contactos aparte |
