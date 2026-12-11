# RH Manager · Sistema Multiplataforma de Gestión de Recursos Humanos

Sistema empresarial completo para administrar personal, expedientes digitales, contratos, altas/bajas y reportes. Una **única API REST** y una **única base de datos SQL Server** sirven a una aplicación **web** (navegador) y a una aplicación **móvil nativa** (Android/iOS): lo que se registra en una plataforma aparece de inmediato en la otra.

**Desarrollado por Saul Guzman Castillo** · Periodo de desarrollo: del 12 de agosto al 6 de diciembre de 2026.

> Proyecto de portafolio. Todos los datos (empleados, CURP, RFC, NSS, teléfonos, correos y la empresa «Aurora Corporativo Mexicano») son **ficticios**. Las plantillas de contrato son **ejemplos de demostración**, no documentos legales.

![Dashboard](docs/capturas/02-dashboard.png)

---

## Objetivo

Demostrar el desarrollo de un sistema real de punta a punta: modelado relacional, API segura con autorización por roles y permisos, almacenamiento protegido de archivos, generación de PDF/Excel/CSV, una SPA profesional y una app móvil nativa, todo conectado al mismo backend.

## Tecnologías

| Capa | Tecnologías |
|---|---|
| **Backend** | C# / .NET 10 (LTS), ASP.NET Core Web API, Entity Framework Core 10 (migraciones), SQL Server, JWT, BCrypt, QuestPDF (PDF), ClosedXML (Excel), Swagger/OpenAPI, xUnit |
| **Web** | React 19, Vite, TypeScript, Tailwind CSS 4, Recharts, React Router, Axios |
| **Móvil** | React Native, Expo (SDK 58), Expo Router, TypeScript, Axios, SecureStore, DocumentPicker |
| **Base de datos** | SQL Server (Express / Developer / LocalDB / Docker) |

## Arquitectura general

```mermaid
flowchart LR
    subgraph Clientes
        W["Web<br/>React + Vite<br/>:5173"]
        M["Móvil Android / iOS<br/>React Native + Expo"]
    end
    subgraph Servidor["backend-api · 0.0.0.0:5100"]
        API["ASP.NET Core Web API<br/>JWT · Roles · Permisos<br/>Manejo centralizado de errores"]
        SVC["Servicios<br/>PDF · Excel/CSV · Almacenamiento<br/>Auditoría · Alertas"]
        FS[("Archivos protegidos<br/>storage/empleados/{id}/")]
    end
    DB[("SQL Server<br/>RHManager")]
    W -- "HTTPS/HTTP + Bearer JWT" --> API
    M -- "IP de la red local + Bearer JWT" --> API
    API --> SVC
    API -- "EF Core" --> DB
    SVC --> FS
```

Los documentos **nunca** se sirven como archivos estáticos: solo se descargan mediante endpoints que validan el JWT, el rol y la propiedad del expediente.

## Estructura de carpetas

```
.
├── backend-api/
│   ├── RHManager.Api/            # API: Controllers, Domain, Data (DbContext, Migrations, Seeder), Services, Dtos
│   ├── RHManager.Api.Tests/      # Pruebas automatizadas (xUnit + WebApplicationFactory)
│   └── RHManager.sln
├── frontend-web/                 # SPA React (src/pages, components, context, lib, layout)
├── mobile-app/                   # App Expo (src/app con Expo Router, components, context, lib)
├── scripts/verificacion_e2e.py   # Verificación de extremo a extremo contra la API real
├── docs/capturas/                # Capturas de pantalla
├── .gitignore
└── README.md
```

## Modelo de base de datos

```mermaid
erDiagram
    Roles ||--o{ Usuarios : tiene
    Roles ||--o{ RolesPermisos : otorga
    Permisos ||--o{ RolesPermisos : "se asigna"
    Empleados |o--o| Usuarios : "cuenta de acceso"
    Departamentos ||--o{ Puestos : contiene
    Departamentos ||--o{ Empleados : agrupa
    Puestos ||--o{ Empleados : ocupa
    Empleados |o--o{ Departamentos : "es responsable de"
    Empleados ||--|| Expedientes : "tiene un"
    Expedientes ||--o{ Documentos : contiene
    Empleados ||--o{ Contratos : firma
    PlantillasContrato ||--o{ Contratos : "genera"
    Contratos ||--o{ Documentos : "PDF generado"
    Empleados ||--o{ MovimientosLaborales : historial
    Usuarios ||--o{ Notificaciones : recibe
    Usuarios ||--o{ HistorialAuditoria : genera
```

Integridad: claves primarias y foráneas (todas `RESTRICT`, salvo permisos y notificaciones, para conservar el historial), índices únicos (`NumeroEmpleado`, `CURP`, `RFC`, correo de usuario, folio de contrato, un expediente por empleado), restricciones `CHECK` (salarios ≥ 0, vencimiento ≥ inicio, rango salarial) y migraciones de EF Core en `backend-api/RHManager.Api/Data/Migrations`.

## Credenciales de demostración

Solo existen en el **entorno Development** (`Seed:Demo = true`). En producción no se crean usuarios de prueba.

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@rhmanager.demo` | `Admin#2026` |
| Recursos Humanos | `rh@rhmanager.demo` | `RH#2026` |
| Empleado | `empleado@rhmanager.demo` | `Empleado#2026` |

Las contraseñas se guardan con **BCrypt** (factor 11). Tras 5 intentos fallidos la cuenta se bloquea 5 minutos.

### Permisos por rol

| Capacidad | Administrador | Recursos Humanos | Empleado |
|---|:-:|:-:|:-:|
| Dashboard y estadísticas | ✔ | ✔ | — |
| Consultar / registrar / editar / desactivar empleados | ✔ | ✔ | Solo su propio perfil |
| Expedientes: consultar y descargar | Todos | Todos | Solo el propio, únicamente documentos marcados como visibles |
| Expedientes: cargar y validar documentos | ✔ | ✔ | — |
| Contratos: registrar, generar PDF, plantillas | ✔ | ✔ | Solo consultar/descargar los propios |
| Altas y bajas | ✔ | ✔ | — |
| Departamentos y puestos (administrar) | ✔ | Solo consulta | — |
| Reportes (xlsx/csv/pdf) | ✔ | ✔ | — |
| Usuarios, roles y permisos | ✔ | — | — |
| Auditoría | ✔ | — | — |

Los permisos son editables por el administrador desde *Usuarios y permisos → Roles y permisos* (aplican en el siguiente inicio de sesión). La autorización real se ejecuta **siempre en el backend**; el ocultamiento de opciones en web/móvil es solo experiencia de usuario.

## Instalación y configuración

### Requisitos
- .NET SDK 10
- Node.js 22+ y npm
- SQL Server (Express, Developer, LocalDB o Docker)
- Para el móvil: la app **Expo Go** en el teléfono (o un emulador Android/iOS)

### Base de datos y variables de entorno

El backend lee la configuración de `appsettings*.json` y de **variables de entorno** (que tienen prioridad). El archivo `appsettings.Development.json` incluye valores solo para desarrollo (conexión con autenticación de Windows a `.\SQLEXPRESS` y una clave JWT de desarrollo, **sin ningún secreto real**).

| Variable | Descripción |
|---|---|
| `ConnectionStrings__RHManager` | Cadena de conexión a SQL Server |
| `Jwt__Clave` | Clave de firma JWT (≥ 32 caracteres, **obligatoria**; la aplicación no inicia sin ella) |
| `Jwt__ExpiraMinutos` | Vigencia del token (480 por defecto) |
| `Almacenamiento__Ruta` | Carpeta de archivos (por defecto `storage/`) |
| `Cors__Origenes__0` … | Orígenes web permitidos en producción |
| `Seed__Demo` | `true` carga datos ficticios (solo desarrollo) |
| `Seed__AdminEmail` / `Seed__AdminPassword` | Crea el primer administrador cuando `Seed__Demo=false` |

Si su instancia de SQL Server es distinta de `.\SQLEXPRESS`, cambie la cadena sin tocar el código, por ejemplo en PowerShell:

```powershell
$env:ConnectionStrings__RHManager = "Server=localhost;Database=RHManager;User Id=sa;Password=<su-contraseña>;TrustServerCertificate=True"
```

Para SQL Server en Docker: `docker run -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD=<contraseña> -p 1433:1433 -d mcr.microsoft.com/mssql/server:2022-latest`.

La base de datos **se crea y migra sola** al iniciar el backend y se cargan los datos de demostración la primera vez. Para reiniciarla desde cero: `dotnet dotnet-ef database drop --project RHManager.Api` (desde `backend-api/`) y volver a iniciar.

## Cómo iniciar el backend

```powershell
cd backend-api
dotnet restore
dotnet run --project RHManager.Api
```

- API y Swagger: **http://localhost:5100/swagger** (escucha en `0.0.0.0:5100`, accesible desde otros equipos de la red).
- Comprobación de salud: `http://localhost:5100/api/salud`.
- Si el teléfono no logra conectarse, permita el puerto 5100 en el firewall de Windows (red privada):
  `New-NetFirewallRule -DisplayName "RH Manager API" -Direction Inbound -Protocol TCP -LocalPort 5100 -Action Allow -Profile Private`

Pruebas automatizadas: `dotnet test` (33 pruebas).

## Cómo iniciar el frontend web

```powershell
cd frontend-web
npm install
npm run dev        # http://localhost:5173
```

La URL del backend es `http://<host>:5100` por defecto; para cambiarla copie `.env.example` a `.env` y ajuste `VITE_API_URL`. Compilación de producción: `npm run build`.

## Cómo iniciar la aplicación móvil

```powershell
cd mobile-app
npm install
npx expo start
```

1. Escanee el QR con **Expo Go** (el teléfono y la computadora deben estar en la **misma red Wi‑Fi**).
2. En la primera pantalla escriba la dirección del backend, por ejemplo `http://192.168.1.100:5100` (use la IPv4 que muestra `ipconfig`; si omite el puerto se usa 5100), pulse **Probar conexión** y **Guardar y continuar**. Puede cambiarla después desde *Mi perfil → Cambiar servidor*, sin tocar el código.
3. Inicie sesión con cualquiera de las credenciales de demostración.

Pestañas: **Inicio** · **Empleados** · **Expedientes** · **Mi perfil**. Los administradores y RH ven el resumen de la empresa, buscan empleados, suben documentos y generan PDF de contratos; el empleado solo ve su ficha, sus documentos autorizados y sus contratos.

Nota sobre PDF en móvil: en **iOS** se visualizan dentro de la app (WebView); en **Android** se abren con el visor de PDF del sistema y también se pueden compartir/guardar.

## Capturas de pantalla

| Inicio de sesión | Empleados |
|---|---|
| ![Login](docs/capturas/01-login.png) | ![Empleados](docs/capturas/03-empleados.png) |
| **Registro de empleado** | **Expedientes digitales** |
| ![Registro](docs/capturas/04-registro-empleado.png) | ![Expedientes](docs/capturas/05-expedientes.png) |
| **Contratos** | **Altas y bajas** |
| ![Contratos](docs/capturas/06-contratos.png) | ![Altas y bajas](docs/capturas/07-altas-bajas.png) |
| **Departamentos y puestos** | **Reportes** |
| ![Departamentos](docs/capturas/08-departamentos.png) | ![Reportes](docs/capturas/09-reportes.png) |
| **Usuarios y permisos** | **Vista de un Empleado (acceso limitado)** |
| ![Usuarios](docs/capturas/10-usuarios.png) | ![Empleado](docs/capturas/12-empleado-perfil.png) |

**Aplicación móvil** (capturas tomadas ejecutando la app con `react-native-web` en un viewport de teléfono, conectada a la API real):

| Servidor | Inicio (RH) | Empleados | Ficha | Expediente (Empleado) |
|---|---|---|---|---|
| ![](docs/capturas/m1-servidor.png) | ![](docs/capturas/m3-inicio.png) | ![](docs/capturas/m4-empleados.png) | ![](docs/capturas/m5-ficha.png) | ![](docs/capturas/m9-empleado-expediente.png) |

## Funcionalidades implementadas

**Seguridad y calidad:** JWT con expiración · BCrypt · autorización por permisos/roles en el backend · validación de todos los datos de entrada (DataAnnotations + reglas de negocio) · manejo centralizado de errores (`ProblemDetails` en español) · bloqueo por intentos fallidos · auditoría de acciones importantes (login, altas, bajas, cargas, descargas, reportes, cambios de permisos) · cabeceras de seguridad · CORS restringido · secretos por variables de entorno · reportes sin CURP/RFC/NSS.

**A. Dashboard:** empleados activos/inactivos, contrataciones y bajas del mes, distribución por departamento y tipo de contrato, altas/bajas de 6 meses, próximos vencimientos y documentación pendiente, todo calculado desde la base de datos.

**B. Empleados:** CRUD completo, desactivar/reactivar, búsqueda por nombre/número/CURP, filtros por departamento/puesto/estado, validación de formatos (CURP, RFC, NSS, teléfono, correo, edad) y bloqueo de duplicados.

**C. Departamentos y puestos:** alta, edición y desactivación, rangos salariales, responsables de área (empleado activo) y protección contra desactivar áreas/puestos ocupados.

**D. Expedientes digitales:** carga de PDF/PNG/JPG (máx. 10 MB, validación de extensión **y firma real del archivo**), almacenamiento organizado por empleado con nombres aleatorios, estado de validación con observaciones, usuario y fecha de carga, visibilidad por documento y descarga solo mediante endpoints autorizados.

**E. Contratos:** registro con vigencia y tipo, estados Vigente / Por vencer / Vencido / Cancelado, plantillas editables con marcadores (`{{Empleado.NombreCompleto}}`…), generación de PDF guardado en el expediente, descarga y alertas automáticas de vencimiento (tarea en segundo plano + notificaciones).

**F. Altas y bajas:** historial laboral inmutable; el alta se registra al crear al empleado y los reingresos/bajas desde el módulo; la baja desactiva también la cuenta de acceso. No se pueden eliminar empleados con movimientos, contratos o documentos.

**G. Reportes:** empleados, movimientos y contratos con filtros por periodo, departamento, estado laboral y tipo de contrato; exportación a **Excel, CSV y PDF**.

## Verificación realizada

Resultados reales ejecutados durante el desarrollo (fecha de la última corrida: 11/dic/2026):

| # | Prueba | Resultado |
|---|---|---|
| 1 | `dotnet build` | Correcto, 0 advertencias |
| 2 | `dotnet test` | 33/33 correctas (EF InMemory, API completa en memoria) |
| 3 | `npm run build` (frontend-web) | Correcto |
| 4 | Móvil: `tsc --noEmit`, `expo-doctor` (20/20), `expo export` para **Android e iOS** | Correcto |
| 5–12 | `scripts/verificacion_e2e.py` contra la API real con **SQL Server Express**: login de 3 roles, alta de empleado, consulta desde el cliente móvil, carga y descarga de documento (archivo verificado en disco), contrato PDF generado y descargado, 403 a empleados en módulos administrativos y en expedientes/documentos/contratos ajenos, reportes json/csv/xlsx/pdf, CORS, baja y bloqueo de eliminación con historial | 42/42 correctas |
| — | **Teléfono físico:** app móvil probada en un **POCO X6 Pro (Android)** conectado a la API por la red local (diciembre de 2026) | Probada por el autor: inicio de sesión y uso de la app sin problemas |
| — | Navegador real (Playwright): registro de un empleado desde el formulario web y menú restringido del rol Empleado; app móvil (render web) buscando al empleado creado desde la web | Correcto, sin errores de consola ni respuestas HTTP 4xx/5xx inesperadas |

### Limitaciones conocidas (transparencia)
- La app móvil se probó manualmente en **un solo dispositivo físico: un POCO X6 Pro (Android)**. No se ha probado en iOS (ni en iPhone ni en simulador) ni en un emulador de Android; para iOS solo se comprobó que el empaquetado nativo se genera correctamente. Estas pruebas en el teléfono no se documentaron caso por caso.
- Las pruebas xUnit usan EF InMemory; el comportamiento sobre SQL Server real se comprobó con el script de verificación de extremo a extremo (no forma parte de `dotnet test`).
- Para uso en producción: servir la API por HTTPS (el modo Development usa HTTP para facilitar la conexión desde la red local), definir `Cors__Origenes`, `Jwt__Clave` y la cadena de conexión por variables de entorno, y revisar las plantillas de contrato con un profesional del derecho laboral.

## Licencia

Proyecto de portafolio con fines demostrativos. QuestPDF se utiliza bajo su licencia Community.
