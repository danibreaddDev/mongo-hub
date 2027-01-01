# Mongo Hub

Mi ecosistema personal en una sola aplicación de escritorio, organizada por módulos.
Hecha con Electron, React y TypeScript.

## Inicio

Lo primero que se ve al abrir la app: lo que hay que atender en todos los módulos, separado en lo de hoy o con
retraso, lo que se acerca y lo pendiente sin fecha. Cada aviso lleva a la página donde se resuelve.

- **Documentación:** cambio de aceite, ITV y seguro de los vehículos; DNI y tarjeta sanitaria que caducan.
- **Monetario:** límites de gasto casi agotados o superados, próximos cobros, lo que te deben, cuentas que
  se quedan sin dinero y permisos del banco que caducan.
- **Salud:** el entrenamiento de hoy, mientras no esté hecho, y las revisiones de los lunes sin rellenar.
- **Música:** los eventos de los próximos 7 días.

## Módulo de música

- **Colección:** todos los discos (vinilo, CD, digital y casete), con búsqueda y orden.
- **Top de canciones:** en cada disco, canciones ordenadas y con valoración.
- **Portadas:** se buscan en [MusicBrainz](https://musicbrainz.org) o se pega una dirección.
- **Vinilos** y **CDs:** la misma colección, filtrada por formato.
- **Eventos:** conciertos, festivales y sesiones, separados en próximos y completados según
  su fecha. Los festivales pueden durar
  varios días. Los completados se agrupan por año.
  Cada uno tiene su página con fotos y vídeos.
- **Resumen:** totales y lo último añadido.

### Fotos y vídeos de los eventos

- **En la nube:** se suben desde la página del evento y necesitan Supabase. Antes se comprimen: las
  fotos (también HEIC) a WebP (2048 px como máximo) y los vídeos a MP4 (720p, unos 6 minutos como máximo). Los
  originales no se tocan.
- **En este PC:** se muestran los de `D:/fotos/eventos/nombre_del_evento`, incluidas sus subcarpetas.
  Da igual usar mayúsculas, tildes, espacios o guiones. Para separar ediciones de un mismo evento,
  añade el año: `mad_cool_2026`. Para usar otra carpeta, define `MONGO_HUB_EVENTS_DIR`.

- **Desde el móvil:** al conectarlo por USB (desbloqueado y en modo «Transferir archivos»), la página
  del evento muestra un botón para ver sus fotos y vídeos, elegirlos y copiarlos a la carpeta del
  evento. Muestra los de las fechas del evento, y se pueden reproducir sin copiarlos. Nunca se borra nada del móvil ni se sobrescribe un archivo. Solo en Windows.

Para probarlo sin móvil, define `MONGO_HUB_PHONE_DIR` con una carpeta que tenga dentro
`Almacenamiento/DCIM/Camera`.

## Módulo de documentación

- **Datos personales:** DNI y tarjeta sanitaria (SIP), con la imagen de sus dos caras
  para descargarlas, sus datos y cualquier otro dato que haga falta a menudo, como el carnet de
  conducir. Esos otros datos también pueden llevar imagen por delante y por detrás.
- **Vehículos:** matrícula, bastidor, seguro y kilómetros. Muestra lo que falta para el próximo cambio
  de aceite (por kilómetros), la ITV y el seguro, y avisa cuando quedan 1000 km o 30 días.
- **Archivos:** currículum, vida laboral y firma digital, para descargarlos.
- **Contraseñas:** gestor cifrado que se abre con la contraseña de la cuenta. Necesita Supabase.

Cada dato tiene un botón para copiarlo.

Los archivos se guardan en `public/documentacion/`, dentro del proyecto. Git la ignora y no se suben
a Supabase ni van en el instalador, así que haz tu propia copia de seguridad. También se pueden
copiar a mano, con estos nombres: `dni_frontal`, `dni_reverso`, `sip_frontal`, `sip_reverso` (JPG, PNG, WebP o HEIC),
`curriculum_vitae` (PDF o Word), `vida_laboral` (PDF) y `firma_digital` (P12 o PFX). Las imágenes de
otros datos llevan su nombre: `otro_carnet_de_conducir_frontal` y `otro_carnet_de_conducir_reverso`.

Los datos escritos (número de DNI, matrículas…) se guardan como los de música: en Supabase si está
configurado y, si no, en este equipo.

### Contraseñas

Se cifran en el equipo antes de enviarlas, así que en Supabase no se pueden leer. La clave depende de
la contraseña de tu cuenta: usa una larga que no uses en otro sitio.

- **Si la cambias**, el gestor te pedirá también la anterior la próxima vez que lo abras.
- **Si la olvidas y la restableces**, lo guardado en el gestor no se puede recuperar.
- El gestor se bloquea al salir de la página o tras 5 minutos sin usarlo, y las contraseñas copiadas se
  borran del portapapeles a los 30 segundos. No se borran del historial de Windows (`Win + V`).

## Módulo monetario

- **Resumen:** saldo de cada cuenta y su estimación a fin de mes, ingresos y gastos del mes, lo
  próximo, lo último y la previsión del año.
- **Movimientos:** una fila por movimiento de cada mes, con su entidad y una etiqueta (ingreso, gasto o
  traspaso), totales y balance, de todas las cuentas o de una. Los que se repiten,
  como la nómina, se apuntan solos cada semana, mes, trimestre, semestre o año, y cada fecha puede
  tener su propio importe.
  Con el banco conectado, entran solos los de la cuenta.
- **Límites:** cuánto quieres gastar al mes en cada categoría, cuánto llevas y cuánto ahorrarías si los
  cumples. Cuenta lo previsto y descuenta lo que te pagan los demás. Los gastos del banco se clasifican
  solos por palabras como «restaurante» o «cine» y por la categoría que pongas a otro con el mismo nombre.
- **Previsión anual:** ingresos frente a gastos de cada año, mes a mes y por categoría, con lo previsto.
- **Suscripciones:** importe, cada cuánto se cobran, próximo cobro y coste medio al mes y al año.
- **Te deben:** en cada suscripción se puede añadir a quienes la pagan contigo, con su parte y desde
  cuándo. Se ve cada cobro (semanal, mensual, trimestral, semestral o anual) como pagado, a medias o
  pendiente, y lo que debe cada persona entre todas. Un gasto cualquiera también puede quedar como
  deuda de alguien, entero o en parte. Solo se ve lo pendiente; lo ya pagado se puede desplegar.

Los pagos se marcan en un cobro concreto o, si no se indica, cubren lo más antiguo. Llega una
notificación cuando aumenta lo que te deben y, mientras siga pendiente, cada semana.

El día de cada cobro se apunta solo un gasto por el importe completo y, si se comparte, un ingreso con
la parte de cada persona, aunque aún no la haya pagado: así el balance del mes es lo que te cuesta a
ti. Si la app lleva días cerrada, se ponen al día al abrirla. No se rellenan los cobros anteriores a
dar de alta la suscripción. Los que faltan por llegar salen en cada mes como «Previsto», y cuentan en
sus totales, hasta que se cancela la suscripción.

Antes de cada cobro (3 días, o los que elijas) aparece un aviso en Suscripciones y una notificación
de Windows al día. Los cobros de Revolut se juntan en un solo aviso con el total que hace falta; al
pulsar «Ya he ingresado» no se avisa más hasta el siguiente cobro. La app tiene que estar abierta
para que lleguen las notificaciones.

### Conectar el banco

La app lee los movimientos a través de [Enable Banking](https://enablebanking.com), un servicio
supervisado en Finlandia y gratuito para uso personal con cuentas propias. Solo pide permiso de
consulta: no tiene código para hacer pagos. La contraseña se escribe en la web del banco, nunca en la app.
Están Cajamar y Revolut; para añadir otro, basta con una línea en `src/shared/bank.ts`.

Se hace una vez en cada equipo:

1. Entra en [enablebanking.com/sign-in](https://enablebanking.com/sign-in) con tu correo.
2. En **API applications**, crea una de tipo **Production** y deja que el navegador genere la clave. En
   la dirección de vuelta (*redirect URL*) pon `https://localhost/mongo-hub`. Se descargará un `.pem`.
3. En esa aplicación, pulsa **Activate by linking accounts** y enlaza tu cuenta.
4. En **Resumen**, pulsa «Conectar», escribe el ID de la aplicación y elige el `.pem`.
5. Da permiso en el banco. El navegador acabará en una página que no carga: copia su dirección y pégala
   en la app.

Para el segundo banco sirven la misma aplicación y la misma clave: enlaza también esa cuenta en Enable
Banking y repite los pasos 4 y 5, sin volver a escribir el ID.

La clave y el permiso se guardan cifrados en el equipo. No los subas al repositorio y borra el `.pem`
descargado. El permiso caduca (como mucho a los 180 días) y la app avisa para renovarlo.

Se lee al abrir la app y cada 6 o 7 horas, porque los bancos limitan las consultas. Cada movimiento:

- se une al cobro de una suscripción, a la nómina o a lo apuntado a mano si coincide, sin contarlo otra vez;
- salda la deuda si es el pago de una persona que aparece en el concepto;
- si es un traspaso entre Cajamar y Revolut, no suma. Con los dos conectados se ve en cada banco y se
  empareja por importe y fecha;
- si no, se apunta como ingreso o gasto.

Nada se queda por revisar. Si uno es otro traspaso entre cuentas propias o el pago de una deuda, se cambia
al pulsarlo, y los siguientes traspasos con el mismo concepto dejan de sumar solos.

También se lee el saldo de las cuentas, que se guarda solo en el equipo.

Los pagos pendientes entran cuando el banco los contabiliza, y solo los que son en euros: las cuentas de
Revolut en otras monedas no se leen.

## Módulo de salud

Trabaja sobre la hoja de cálculo de Google compartida con el entrenador, que sigue siendo el original:
la app la lee cada vez y escribe solo en las celdas que rellena el usuario.

- **Diario:** el entrenamiento de hoy, ejercicio a ejercicio. No deja pasar al siguiente sin rellenar todas
  las series, aunque se puede terminar antes, y se guarda en la hoja al finalizar. Lo que esté a medias se
  conserva al cerrar la app. Antes de empezar se pueden copiar los kilos y repeticiones de ese mismo día de
  cualquier semana anterior y, en cada ejercicio, repetir los de la última con un botón. Cada ejercicio
  enseña también la estimación del Resumen. Si el entrenamiento de hoy ya se ha escrito a mano en la hoja,
  lo muestra como hecho.
- **Entrenos:** kilos, repeticiones y notas de cada serie, con el objetivo y lo hecho la semana anterior.
  También se puede copiar aquí el entrenamiento de otra semana en cualquier día que esté sin rellenar.
  Al llegar a la última pestaña se puede crear la siguiente, igual pero sin kilos ni repeticiones.
- **Resumen:** qué kilos y repeticiones esperar la próxima vez en cada ejercicio, con su evolución. Sale de
  tus últimas semanas y del rango que pide el entrenador; si la revisión del lunes dice que llegas cansado,
  no cuenta con subir. Enseña cuántas veces habría acertado: es un objetivo, no una predicción segura.
- **Peso**, **Medidas** y **Revisión semanal:** se rellenan cada lunes. Lo que falte sigue como pendiente,
  también de semanas anteriores, hasta que se rellena, con una notificación de Windows al día. Se avisa
  desde la semana en que se conecta la hoja.
- **Comida:** comida base con su horario, alternativas y suplementos. Solo lectura.

Antes de escribir se comprueba que cada celda sigue como estaba; si la hoja ha cambiado, no se guarda
nada y se avisa. Las pestañas y columnas se buscan por su nombre: si se renombran, dejan de encontrarse.

### Conectar la hoja de Google

Se hace una vez en cada equipo:

1. Entra en [console.cloud.google.com](https://console.cloud.google.com) y crea un proyecto.
2. En **APIs y servicios > Biblioteca**, activa **Google Sheets API**.
3. En **Google Auth Platform**, configura la aplicación con público **Externo** y, en **Público**,
   añade tu correo como usuario de prueba. En modo de prueba el permiso caduca cada 7 días: la app
   pedirá volver a conectar, sin escribir otra vez los datos. Para evitarlo hay que publicarla, y Google
   pide una página principal y una política de privacidad públicas.
4. En **Clientes**, crea uno de tipo **App de escritorio** y copia su ID y su secreto.
5. En la app, abre **Salud**, pega el enlace de la hoja, el ID y el secreto, y da permiso en el navegador.
   La app recuerda el último enlace; para que salga puesto desde el principio, añádelo a `.env` como
   `VITE_HEALTH_SHEET_URL`.
   Google avisará de que no ha verificado la aplicación: es la tuya, así que puedes continuar.

El permiso de Google vale para todas tus hojas de cálculo, aunque la app solo usa la que indiques. Se
guarda cifrado en este equipo, fuera del proyecto y de Supabase. Con **Desconectar** se borra y se retira.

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
