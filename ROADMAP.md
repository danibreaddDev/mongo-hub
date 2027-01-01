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

- [x] Elegir el segundo módulo: documentación
- [x] Documentación: DNI, vehículos, archivos (currículum, vida laboral y firma digital) y otros datos
- [x] Ejecutar en Supabase la migración `20261227100000_documents.sql`
- [x] Mantenimiento de los vehículos: kilómetros, cambio de aceite, ITV y seguro
- [x] Ejecutar en Supabase la migración `20261227200000_vehicle_maintenance.sql`
- [x] Página «Datos personales» con el DNI, la tarjeta sanitaria (SIP) y otros datos
- [x] Gestor de contraseñas cifrado
- [x] Ejecutar en Supabase la migración `20261227210000_health_card_and_vault.sql`
- [ ] Probar la documentación con los datos reales
- [x] Módulo monetario: ingresos y gastos, y suscripciones con aviso antes de cada cobro
- [x] Ejecutar en Supabase la migración `20261227220000_money.sql`
- [x] Suscripciones compartidas: lo que debe cada persona, cobro a cobro, con avisos
- [x] Ejecutar en Supabase la migración `20261227230000_subscription_members.sql`
- [x] Los cobros de suscripciones se apuntan como gasto y lo que pagan otras personas, como ingreso
- [x] Ejecutar en Supabase la migración `20261227240000_subscription_charges.sql`
- [x] Ingresos y gastos que se repiten, como la nómina
- [x] Ejecutar en Supabase la migración `20261227250000_repeated_transactions.sql`
- [x] Gastos que debe otra persona, y «Te deben» solo con lo pendiente
- [x] Ejecutar en Supabase la migración `20261227260000_expense_debts.sql`
- [x] Resumen del año: ingresos frente a gastos, mes a mes y por categoría
- [x] Ingresos fijos en el resumen, con un importe distinto en cada mes si hace falta
- [x] Ejecutar en Supabase la migración `20261227270000_repeat_amounts.sql`
- [x] En las suscripciones compartidas, la parte de los demás entra como ingreso el día del cobro
- [ ] Probar el módulo monetario con los datos reales
- [x] Módulo de salud: entrenos, peso, medidas, revisión semanal y comida desde la hoja del entrenador
- [x] Diario: hacer el entrenamiento del día paso a paso y guardarlo al terminar
- [x] Diario: copiar los kilos y repeticiones de una semana anterior, enteros o por ejercicio
- [x] Entrenos: copiar en cualquier día lo hecho otra semana
- [x] Crear el acceso de Google y guardar un entrenamiento del Diario en la hoja real
- [x] Simular en local semanas nuevas, de la app y del entrenador, con la forma de la hoja real
- [x] Guardar en la hoja real el peso, la revisión y la copia de otra semana desde Entrenos
- [x] Resumen: estimación del próximo entrenamiento, según lo hecho y la revisión del lunes
- [x] Diario: la estimación de cada ejercicio mientras se entrena
- [ ] Crear una semana en Google (solo está simulado) y guardar las medidas en la hoja real
- [x] Leer los movimientos de Cajamar con Enable Banking, solo lectura, y apuntarlos solos
- [x] Ejecutar en Supabase la migración `20270101100000_bank_movements.sql`
- [ ] Conectar la cuenta real de Cajamar y revisar cómo llegan los conceptos
- [x] Límites de gasto al mes por categoría, con el ahorro que dejan
- [x] Ejecutar en Supabase la migración `20270101110000_budgets.sql`
- [x] Revolut como segundo banco, con los traspasos entre cuentas propias emparejados
- [ ] Conectar la cuenta real de Revolut y revisar cómo llegan los conceptos
- [ ] App para Android que apunte como gasto los pagos de Google Wallet, leyendo sus notificaciones
- [x] Página de inicio con lo importante de cada módulo
- [ ] Probar los avisos de Salud y de los bancos en Inicio con las cuentas reales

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
7. Si tiene algo que avisar, añade sus reglas a `src/shared/notices.ts` y su `notices` al módulo: saldrá en
   Inicio.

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
| 2026-12-27 | Los archivos de documentación van en `public/documentacion/`, ignorada por git, y no se suben a Supabase | El repositorio es público y son datos muy sensibles |
| 2026-12-27 | Los datos de documentación se guardan en Supabase, como los de música; los archivos no | Tenerlos en cualquier equipo. Se probó a dejarlos solo en local y se descartó |
| 2026-12-27 | La app instalada lee esa misma carpeta del proyecto | Los documentos no deben ir dentro del instalador |
| 2026-12-27 | Al sustituir un documento, el anterior va a la papelera | Se puede recuperar si era un error |
| 2026-12-27 | La contraseña de la firma digital no se guarda en la app | Junto al certificado, permitiría firmar a cualquiera que acceda al equipo |
| 2026-12-27 | El próximo cambio de aceite se calcula con los kilómetros del último y el intervalo; no se guarda | Así no hay que actualizarlo a mano |
| 2026-12-27 | Las contraseñas se cifran en el equipo (AES-GCM) con una clave que solo abre la contraseña de la cuenta (PBKDF2) | Aunque alguien lea la base de datos, no ve nada. A cambio, si se olvida esa contraseña no se pueden recuperar |
| 2026-12-27 | El gestor de contraseñas solo funciona con Supabase, sin tablas en la base local | Se abre con la contraseña de la cuenta, y sin Supabase no la hay |
| 2026-12-27 | En «Datos personales», cada tarjeta va en una casilla sin fondo del ancho de sus dos imágenes (que se amplían al pulsarlas) y sus datos en desplegables cerrados | Tenerlo todo a la vista: en pantallas grandes caben varias por fila |
| 2026-12-27 | Las imágenes de «Otros datos» se guardan con el nombre del dato, y no puede haber dos con el mismo | Se pueden copiar a mano y se reconocen en la carpeta; al cambiar el nombre, se renombran |
| 2026-12-27 | El gestor se bloquea al salir de la página o tras 5 minutos sin usarlo | Que no quede abierto si me levanto del equipo |
| 2026-12-27 | El próximo cobro de una suscripción se calcula desde la fecha de un cobro; no se guarda | Así no hay que actualizarlo a mano |
| 2026-12-27 | Los avisos de cobro se juntan por cuenta y se quitan al marcar el dinero como listo | En Revolut se ingresa todo de una vez |
| 2026-12-27 | ~~Los cobros de suscripciones no se apuntan solos como gastos~~ (cambiada el mismo día) | La app no sabe si el cobro se ha hecho de verdad |
| 2026-12-27 | Las personas y sus pagos se guardan dentro de la suscripción; la deuda se calcula con los cobros | Se guarda todo de una vez y nadie tiene que sumar cada mes |
| 2026-12-27 | Si cambia la parte de alguien o el ciclo, los cobros anteriores conservan su importe | Una subida de precio no debe cambiar lo que ya se debía |
| 2026-12-27 | Las personas se unen por nombre entre suscripciones | Evita mantener una lista de contactos aparte |
| 2026-12-27 | Los cobros de suscripciones se apuntan solos como gasto, por el importe completo, y lo que pagan otras personas entra como ingreso | Así el balance coincide con el banco. Si un cobro falla, se borra su gasto |
| 2026-12-27 | Cada gasto automático se guarda con su importe y con el cobro del que sale | Una subida de precio no cambia los meses anteriores, y no se apunta dos veces |
| 2026-12-27 | Los cobros futuros salen en cada mes como gasto previsto, pero no se guardan | Se calculan con la suscripción: si cambia o se cancela, no hay nada que corregir |
| 2026-12-27 | En los movimientos que se repiten, solo el último guarda la repetición, y el siguiente lo copia | Un aumento vale desde ese mes sin cambiar los anteriores |
| 2026-12-27 | La deuda va en el propio gasto, y sus pagos son los ingresos que salen de él | Lo pendiente se calcula: al borrar un ingreso equivocado, vuelve la deuda |
| 2026-12-27 | El gráfico del resumen se hace con HTML y CSS, sin librería | Son unas barras: no compensa añadir una dependencia |
| 2026-12-27 | Los importes distintos de meses futuros se guardan en el último movimiento, y pasan al siguiente al apuntarse | Un mes distinto no cambia el importe habitual de los demás |
| 2026-12-27 | La parte de cada persona cuenta como ingreso el día del cobro, no el día que paga | El mes del cobro muestra el gasto real. Al pagar no se apunta otra vez, salvo cobros que no estaban como gasto |
| 2026-12-29 | Los datos de salud no se guardan en la app: se leen y escriben en la hoja de Google del entrenador | Él trabaja en ella, y con dos copias habría que sincronizarlas. Por eso no hay tablas ni migraciones |
| 2026-12-29 | La conexión con Google se guarda cifrada en el equipo, no en `.env` ni en Supabase | Lo de `.env` acaba dentro de la app compilada, y ese permiso da acceso a la cuenta |
| 2026-12-29 | Antes de escribir se vuelve a leer la hoja, y si la celda ha cambiado no se guarda | El entrenador puede estar editándola a la vez |
| 2026-12-29 | Pestañas, columnas y semanas se buscan por su nombre o número, no por su posición ni su fecha | Las filas cambian de una semana a otra, y en «Revisión semanal» hay fechas mal puestas |
| 2026-12-29 | Las revisiones de los lunes siguen pendientes hasta rellenarlas, desde la semana en que se conecta la hoja | Que no se olvide ninguna, sin reclamar huecos antiguos |
| 2026-12-29 | Al crear una semana de entreno se vacían los kilos y las repeticiones, pero no las notas | El entrenador conserva en ellas la variante del ejercicio |
| 2026-12-29 | El Diario usa la última pestaña con datos o, si ya tiene algo de un día posterior, la siguiente; se puede cambiar antes de empezar | Las pestañas de entreno no llevan fecha. Si lo último apuntado es justo el día de hoy, se da por hecho a mano en la hoja (cambiado el 2026-12-30) |
| 2026-12-29 | El Diario escribe en la hoja solo al finalizar, y mientras tanto guarda lo apuntado en el equipo | Que el entrenador no vea entrenos a medias y no se pierda nada si se cierra la app |
| 2026-12-29 | Al terminar antes, el Diario solo guarda los ejercicios a los que se ha llegado | Lo copiado de otra semana no debe constar como hecho |
| 2026-12-29 | Las pestañas de entreno se reconocen por empezar por un número, y sus series por la cabecera aunque haya una columna en medio | El entrenador añade pestañas a mano y alguna ya ha tenido otra forma |
| 2026-12-29 | Al guardar un número se quita el formato de fecha de esa casilla, y los kilos se leen por su valor y no por lo que se ve | Algunas casillas de la hoja enseñaban 12,5 kg como «11.1» |
| 2026-12-29 | La estimación de Salud usa una regla fija: repeticiones hasta el tope del rango y después kilos | Con las semanas reales, igualó o superó lo estimado en 6 de cada 10 series. Se enseña ese dato para no darla por segura |
| 2026-12-29 | La revisión semanal solo frena la estimación, con unos pesos elegidos a mano | Casi todas las revisiones son iguales: aún no hay datos para aprender cuánto influye cada respuesta |
| 2027-01-01 | El banco se lee con Enable Banking, solo con permiso de consulta | Es gratis para cuentas propias y tiene Cajamar y Revolut; la API de los bancos exige una licencia |
| 2027-01-01 | La clave y el permiso del banco se guardan cifrados en el equipo, no en `.env` ni en Supabase | Permiten leer la cuenta; los movimientos sí van a Supabase, como los demás |
| 2027-01-01 | Al dar permiso, la dirección de vuelta se copia a mano | Tiene que ser https, y así no hace falta un certificado propio ni que el código pase por otra web |
| 2027-01-01 | Lo del banco va junto a lo apuntado a mano y todo se apunta solo, también traspasos y bizums; si alguno es otra cosa, se cambia al pulsarlo | Que no haya que apuntar nada a mano, ni revisar |
| 2027-01-01 | Si el importe del banco y el de la app no coinciden, manda el del banco, solo en esa fecha | Es lo que se ha cobrado de verdad |
| 2027-01-01 | «Movimientos» es una lista sencilla con una fila por movimiento, también los que no suman | Se ve todo lo del banco en un sitio, con su entidad y el motivo si no cuenta |
| 2027-01-01 | El saldo del banco es el contable y se guarda cifrado en el equipo, no en Supabase | Es lo que hay en la cuenta; el disponible puede incluir crédito, y se vuelve a leer en cada equipo |
| 2027-01-01 | Monetario se reparte en Resumen, Movimientos, Previsión anual, Suscripciones y Te deben; el banco se gestiona en Resumen | Lo primero que se ve es el saldo y lo que falta este mes; el detalle queda en su pestaña |
| 2027-01-01 | El saldo estimado a fin de mes solo cuenta lo previsto de esa cuenta | Los gastos del día a día no se pueden saber, y lo que se paga con Revolut no sale de ahí |
| 2027-01-01 | Lo que nombra a Revolut en otro banco es un traspaso: se ve, con su total del mes, pero no suma | El dinero sigue siendo propio, y las suscripciones pagadas con Revolut ya se cuentan; si no lo es, se cambia al pulsarlo |
| 2027-01-01 | Los límites cuentan el gasto propio: lo previsto suma y lo que pagan los demás resta | Es lo que se puede recortar de verdad |
| 2027-01-01 | La categoría de los gastos del banco se deduce al leerlos y no se guarda | Al corregir uno cambian todos los del mismo nombre, también los antiguos |
| 2027-01-01 | Un traspaso entre Cajamar y Revolut se empareja por importe y fecha, si nombra a Revolut o a la misma persona | Con los dos bancos conectados llega dos veces; con menos pistas se escondería un gasto real |
| 2027-01-01 | Si un banco falla al leer, los demás se leen y se guardan igual | El fallo de uno no debe perder los movimientos del otro |
| 2027-01-01 | De Revolut solo se leen las cuentas en euros | La app no lleva otras monedas y su saldo dejaría el total sin calcular |
| 2027-01-01 | Cada cuenta tiene su tarjeta con el saldo y su estimación a fin de mes, sin sumarlos | Interesa saber cuánto hay en cada sitio; lo que se repite se espera donde llegó la última vez |
| 2027-01-01 | Movimientos se filtra por cuenta y los totales son los de lo que se ve | Sirve para compararlo con la app de cada banco |
| 2027-01-01 | Inicio no guarda nada: cada módulo calcula sus avisos y se quitan al resolverlos en su página | Así no hay avisos viejos ni una segunda lista que mantener |
| 2027-01-01 | Inicio lee cada módulo por separado | Si la hoja de Google o un banco fallan, se siguen viendo los demás avisos |
| 2027-01-01 | El DNI y la tarjeta sanitaria se avisan con 90 días; los eventos, con 7 | Renovar el DNI pide cita, y puede tardar |
