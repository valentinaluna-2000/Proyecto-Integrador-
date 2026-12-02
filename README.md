# Rentify 🏘️

**Rentify es el Trabajo Práctico Final del Seminario Integrador de la carrera Ingeniería en Sistemas de Información, correspondiente a la Facultad Regional Villa María de la Universidad Tecnológica Nacional (UTN).**

El proyecto fue desarrollado en el marco de la formación universitaria para integrar conocimientos de análisis, diseño, programación, bases de datos, seguridad e implementación de sistemas.

## Integrantes

| Nombre y apellido | Usuario de GitHub | Perfil o repositorio personal |
|---|---|---|
| `Carballo Abril` | `Abril-Carballo` | [Perfil o repositorio](https://github.com/Abril-Carballo) |
| `Luna Ruffini María Valentina` | `valentinaluna-2000` | [Perfil o repositorio](https://github.com/valentinaluna-2000) |
| `Manera Mateo Valentín` | `Teo-Manera` | [Perfil o repositorio](https://github.com/Teo-Manera) |
| `Guarino Miqueas` | `Miqueeas` | [Perfil o repositorio](https://github.com/Miqueeas) |

---

## Acerca del proyecto

Rentify es una aplicación web para administrar alojamientos temporarios, como casas, departamentos, cabañas y quintas. Reúne en una misma plataforma la búsqueda de estadías para clientes y la gestión operativa para propietarios y administradores.

El sistema busca facilitar la publicación y administración de alojamientos y organizar su disponibilidad, reservas, pagos y seguimiento. Su objetivo principal es ofrecer una experiencia clara para quienes buscan hospedaje y herramientas de control para quienes gestionan las propiedades.

## Funcionalidades principales ⚙️

### Para clientes

- Consultar alojamientos publicados y filtrar por ubicación, fechas, cantidad de huéspedes, precio y características.
- Ver el detalle de una propiedad, sus imágenes, disponibilidad, precio y ubicación.
- Consultar información meteorológica para las fechas de estadía cuando el servicio está disponible.
- Crear una cuenta, iniciar sesión, verificar el correo electrónico y recuperar el acceso.
- Consultar y actualizar los datos del perfil.
- Iniciar una reserva, revisar el importe y la seña, y conservar la selección durante el flujo de registro e inicio de sesión.
- Consultar las propias reservas, iniciar el pago de la seña y solicitar cancelaciones según las reglas del sistema.

### Para propietarios y administradores

- Consultar un panel con información de la operación.
- Crear y editar propiedades, administrar sus imágenes y actualizar sus características, precios y estado.
- Consultar reservas y pagos asociados a las propiedades administradas.
- Gestionar períodos de disponibilidad bloqueados.
- Consultar reportes de reservas, ingresos, ocupación, cancelaciones y desempeño.

### Propiedades y disponibilidad

- Publicar información y fotografías de los alojamientos.
- Configurar capacidad, características, precio, modalidad de cobro, porcentaje de seña y horarios de ingreso y egreso.
- Consultar disponibilidad por fechas.
- Registrar períodos bloqueados para mantenimiento u otras necesidades.
- Validar que las reservas no se superpongan con otras reservas o bloqueos.

### Reservas y pagos

- Cotizar estadías según las fechas, la propiedad y la modalidad de cobro configurada.
- Registrar reservas y consultar su estado.
- Iniciar pagos de seña mediante Mercado Pago Checkout Pro en el flujo de prueba implementado.
- Recibir notificaciones de pago mediante un webhook y actualizar el estado de la operación.
- Consultar el historial de pagos desde las pantallas correspondientes.

### Seguridad y autenticación

- Usar Supabase Auth para el registro, inicio de sesión, confirmación de correo y recuperación de contraseña.
- Aplicar autenticación y roles para separar las operaciones de clientes y administradores.
- Validar las operaciones y los permisos en el backend; las rutas protegidas del frontend complementan esa protección.
- Guardar las claves privadas y credenciales del servidor en variables de entorno, fuera del código fuente.

### Reportes y notificaciones

- Consultar reportes de reservas, ingresos, ocupación, cancelaciones y desempeño.
- Procesar de forma asíncrona los correos de verificación y recuperación.
- Publicar eventos en Kafka para que un proceso worker los envíe mediante SMTP.

### Integraciones externas 🖥️

- **Supabase:** autenticación, almacenamiento de imágenes y servicio PostgreSQL utilizado por la aplicación.
- **Mercado Pago:** Checkout Pro y recepción de notificaciones de pago; el flujo documentado está orientado a pruebas.
- **Google Maps JavaScript API:** visualización de la ubicación de las propiedades cuando se configura una clave válida.
- **Open-Meteo:** consulta de datos meteorológicos. No requiere una clave de API.
- **Apache Kafka y SMTP de Gmail:** procesamiento y envío asíncrono de correos.

La disponibilidad de estas integraciones depende de la configuración de cada servicio externo. Si Maps o el pronóstico no están disponibles, las funciones principales de consulta de propiedades y reservas siguen siendo independientes de esos datos.

---

## Tecnologías y arquitectura 🏗️

| Tecnología | Uso en Rentify |
|---|---|
| Angular 21 | Aplicación web de clientes y administración. |
| TypeScript | Lenguaje utilizado en frontend y backend. |
| NestJS 11 | API REST, validación, autenticación, reglas de negocio e integración de servicios. |
| PostgreSQL | Persistencia de datos relacionales mediante TypeORM. |
| Supabase | Servicio de PostgreSQL, autenticación y almacenamiento de imágenes. |
| Apache Kafka | Transporte de eventos para el procesamiento asíncrono de notificaciones. |
| Mercado Pago Checkout Pro | Inicio y seguimiento de pagos de prueba. |
| Google Maps JavaScript API | Mapa de ubicación de los alojamientos. |
| Open-Meteo | Datos meteorológicos para las fechas consultadas. |
| Docker Compose | Inicio coordinado de los servicios del proyecto. |
| Nginx | Servidor del frontend compilado y proxy de solicitudes a la API. |

### Organización del sistema

- `frontend/` contiene la aplicación Angular.
- `backend/` contiene la API NestJS, sus migraciones, integraciones y procesos worker.
- `docs/` reúne documentación técnica y guías del proyecto.
- `docker-compose.yml` configura los servicios para el entorno local.

El navegador accede al frontend servido por Nginx. Las solicitudes de la aplicación dirigidas a la API se reenvían al backend NestJS. El backend consulta PostgreSQL y utiliza Supabase Auth y Storage, además de los servicios externos configurados. Para los correos, el backend publica eventos en Kafka y un worker separado los procesa mediante SMTP.

---

## Requisitos previos

Para ejecutar el entorno completo mediante Docker Compose se necesita:

- Docker Desktop con Docker Compose disponible.
- Un proyecto de Supabase con PostgreSQL, Auth y Storage configurados.
- Credenciales SMTP de una cuenta habilitada para enviar correos.
- Credenciales de prueba de Mercado Pago si se desea probar el flujo de pagos.
- Una clave restringida de Google Maps si se desea visualizar los mapas.

Para desarrollo individual también se necesita Node.js y npm compatibles con las dependencias del proyecto.

## Instalación y ejecución con Docker Compose

Los comandos se ejecutan desde la carpeta `RENTIFY`, donde se encuentran `docker-compose.yml` y `.env.example`.

1. Completar la configuración local en `.env`. Si el archivo aún no existe, se puede copiar la plantilla:

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   ```

2. Editar `.env` y completar los valores requeridos. No compartir este archivo ni subirlo al repositorio.

3. Iniciar los servicios:

   ```powershell
   docker compose up -d --build
   ```

4. Consultar el estado:

   ```powershell
   docker compose ps
   ```

5. Consultar los registros si hace falta diagnosticar un servicio:

   ```powershell
   docker compose logs -f
   ```

   Para dejar de seguir los registros, presionar `Ctrl+C`. Esto no detiene los contenedores.

6. Detener el entorno:

   ```powershell
   docker compose down
   ```

Compose coordina Kafka, la creación de sus topics, la inicialización de la base de datos, el proceso de seed opcional, la API, el worker de notificaciones y el frontend. El seed de datos demo está desactivado por defecto y solo debe habilitarse en un entorno de desarrollo.

### Direcciones locales

| Servicio | Dirección |
|---|---|
| Aplicación web | [http://localhost:4200](http://localhost:4200) |
| API | [http://localhost:3000](http://localhost:3000) |
| Documentación Swagger | [http://localhost:3000/docs](http://localhost:3000/docs) |
| Estado de salud de la API | [http://localhost:3000/health](http://localhost:3000/health) |

## Variables de entorno

La plantilla `.env.example` documenta las variables disponibles. Los valores privados deben configurarse localmente en `.env`; no se deben incluir credenciales reales en el README ni en el frontend.

| Variable | Propósito |
|---|---|
| `DATABASE_URL` | Cadena de conexión a PostgreSQL. |
| `DATABASE_SSL` | Configuración TLS para la conexión a la base de datos. |
| `SUPABASE_URL` | URL del proyecto Supabase. |
| `SUPABASE_ANON_KEY` | Clave pública de Supabase usada por el frontend para autenticación. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave privada utilizada únicamente por servicios del backend. |
| `SUPABASE_STORAGE_BUCKET` | Nombre del bucket de imágenes; por defecto, `property-images`. |
| `FRONTEND_URL` | Origen del frontend y destino de redirecciones de autenticación. |
| `BACKEND_URL` | URL pública de la API utilizada en integraciones que necesitan acceder a ella desde fuera del equipo local. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Configuración del servidor de correo. |
| `SMTP_USER`, `SMTP_APP_PASSWORD`, `SMTP_FROM` | Cuenta y remitente SMTP. Usar una contraseña de aplicación, no la contraseña habitual de la cuenta. |
| `KAFKA_BROKERS` | Brokers de Kafka. Compose configura la dirección interna para los contenedores. |
| `MERCADOPAGO_ACCESS_TOKEN` | Token de acceso de la integración de Mercado Pago. Usar credenciales de prueba para las pruebas locales. |
| `MERCADOPAGO_PUBLIC_KEY` | Clave pública de la aplicación de Mercado Pago. |
| `MERCADOPAGO_WEBHOOK_SECRET` | Secreto para verificar la firma de las notificaciones de pago. |
| `GOOGLE_MAPS_JAVASCRIPT_API_KEY` | Clave de Google Maps JavaScript API, restringida según el entorno. |
| `OPEN_METEO_BASE_URL` | URL base del servicio Open-Meteo. |
| `NODE_ENV` | Entorno de ejecución, normalmente `development` para uso local. |
| `RUN_SEED` | Habilita los datos de demostración en el entorno de desarrollo cuando se configura como `true`. |
| `DEMO_ADMIN_*`, `DEMO_CLIENT_*` | Datos elegidos localmente para las cuentas de demostración cuando se habilita el seed. |
| `TEST_DATABASE_URL` | Conexión a una base aislada y descartable para pruebas de integración. |

Las claves privadas, contraseñas SMTP y tokens de Mercado Pago no deben colocarse en archivos servidos por Angular ni en `frontend/public/`.

### Configuración de servicios externos

- **Supabase:** crear un proyecto, completar la URL, las claves y la conexión PostgreSQL. Configurar Auth para email y contraseña y permitir las URLs locales de verificación y recuperación que utiliza la aplicación.
- **Correo:** completar las variables SMTP con una cuenta autorizada. Si se utiliza Gmail, configurar una contraseña de aplicación.
- **Mercado Pago:** utilizar credenciales de prueba. Para probar el webhook desde un entorno local, se necesita una URL HTTPS accesible desde Mercado Pago y configurarla junto con el secreto de firma.
- **Google Maps:** habilitar Google Maps JavaScript API y restringir la clave a los dominios autorizados.
- **Open-Meteo:** utiliza la URL configurada en `OPEN_METEO_BASE_URL`; la plantilla incluye la URL pública del servicio.

---

## Desarrollo y comandos 👩‍💻

### Frontend

Desde la carpeta `RENTIFY`:

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix frontend test
npm --prefix frontend run lint
```

Para iniciar el servidor de desarrollo de Angular CLI:

```powershell
npm --prefix frontend run start:cli
```

### Backend

Desde la carpeta `RENTIFY`:

```powershell
npm --prefix backend ci
npm --prefix backend run build
npm --prefix backend test
npm --prefix backend run lint
```

Para ejecutar las pruebas de integración:

```powershell
npm --prefix backend run test:integration
```

La suite de integración requiere `TEST_DATABASE_URL` apuntando a una base de datos de prueba separada y descartable. No usar una base con información real o datos que se quieran conservar.

Los procesos de desarrollo del backend y del worker se pueden iniciar por separado:

```powershell
npm --prefix backend run start:dev
npm --prefix backend run worker:dev
```

Si se combinan procesos locales con servicios Docker, verificar que no estén intentando usar simultáneamente los mismos puertos.

---

## Documentación técnica 📄

La documentación disponible en [`docs/`](docs/) incluye:

- [Visión general del sistema](docs/SYSTEM-OVERVIEW.md)
- [Guía del repositorio](docs/REPOSITORY-GUIDE.md)
- [Guía del backend](docs/BACKEND-GUIDE.md)
- [Guía del frontend](docs/FRONTEND-GUIDE.md)
- [Guía de base de datos](docs/DATABASE-GUIDE.md)
- [Flujo de autenticación](docs/AUTH-FLOW.md)
- [Flujo de reservas](docs/RESERVATION-FLOW.md)
- [Flujo de pagos](docs/PAYMENT-FLOW.md)
- [Kafka y notificaciones por correo](docs/KAFKA-EMAIL-FLOW.md)
- [Docker Compose](docs/DOCKER-GUIDE.md)
- [Servicios externos](docs/EXTERNAL-SERVICES.md)
- [Recorrido por código clave](docs/KEY-CODE-WALKTHROUGH.md)
- [Guía para la defensa oral](docs/DEFENSE-GUIDE.md)
- [Construcción del proyecto desde cero](docs/BUILD-FROM-SCRATCH.md)
- [Glosario](docs/GLOSSARY.md)
- [Plan de estudio](docs/LEARNING-ROADMAP.md)
- [Sistema de diseño](docs/design.md)
- [Vista del sistema de diseño](docs/design.html)

---

## Consideraciones ❌

- Las claves de Supabase, SMTP, Mercado Pago y demás servicios deben mantenerse privadas.
- Las pruebas de integración deben usar una base aislada.
- Las operaciones de Mercado Pago deben probarse con credenciales de prueba.
- Los servicios externos pueden no estar disponibles o requerir configuración adicional; su indisponibilidad puede afectar las funciones que dependen de ellos.
- Este repositorio corresponde a un proyecto académico y su configuración local debe revisarse antes de cualquier despliegue público.
