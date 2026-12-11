using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using RHManager.Api.Common;
using RHManager.Api.Domain;
using RHManager.Api.Services;

namespace RHManager.Api.Data;

/// <summary>
/// Carga catálogos obligatorios (roles, permisos, plantillas) en cualquier entorno y datos de demostración
/// completamente ficticios solo cuando Seed:Demo = true (appsettings.Development.json).
/// </summary>
public static class DbSeeder
{
    public const string PasswordAdmin = "Admin#2026";
    public const string PasswordRh = "RH#2026";
    public const string PasswordEmpleado = "Empleado#2026";

    public static async Task SembrarAsync(IServiceProvider sp)
    {
        var db = sp.GetRequiredService<AppDbContext>();
        var config = sp.GetRequiredService<IConfiguration>();
        await SembrarCatalogosAsync(db);
        await SembrarPlantillasAsync(db);
        if (config.GetValue<bool>("Seed:Demo") && !await db.Empleados.AnyAsync())
            await SembrarDemoAsync(db, sp.GetRequiredService<AlmacenamientoService>(), sp.GetRequiredService<ContratoPdfService>());
        else if (!await db.Usuarios.AnyAsync())
            await SembrarAdministradorInicialAsync(db, config);
    }

    // ---------- Roles y permisos (siempre) ----------
    private static async Task SembrarCatalogosAsync(AppDbContext db)
    {
        foreach (var (clave, desc) in Permisos.Todos)
            if (!await db.Permisos.AnyAsync(p => p.Clave == clave))
                db.Permisos.Add(new Permiso { Clave = clave, Descripcion = desc });
        foreach (var (nombre, desc) in new[]
        {
            (Roles.Administrador, "Acceso completo al sistema"),
            (Roles.RecursosHumanos, "Gestión de empleados, expedientes, contratos y reportes"),
            (Roles.Empleado, "Consulta de su propio perfil, documentos y contratos"),
        })
            if (!await db.Roles.AnyAsync(r => r.Nombre == nombre)) db.Roles.Add(new Rol { Nombre = nombre, Descripcion = desc });
        await db.SaveChangesAsync();

        var permisos = await db.Permisos.ToDictionaryAsync(p => p.Clave);
        var roles = await db.Roles.Include(r => r.Permisos).ToDictionaryAsync(r => r.Nombre);

        // El administrador siempre conserva todos los permisos (incluidos los nuevos).
        var admin = roles[Roles.Administrador];
        foreach (var p in permisos.Values.Where(p => admin.Permisos.All(x => x.PermisoId != p.Id)))
            admin.Permisos.Add(new RolPermiso { PermisoId = p.Id });

        // Los permisos de RH solo se inicializan la primera vez; después los controla el administrador.
        var rh = roles[Roles.RecursosHumanos];
        if (rh.Permisos.Count == 0)
            foreach (var clave in Permisos.ParaRh) rh.Permisos.Add(new RolPermiso { PermisoId = permisos[clave].Id });
        await db.SaveChangesAsync();
    }

    private static async Task SembrarAdministradorInicialAsync(AppDbContext db, IConfiguration config)
    {
        var email = config["Seed:AdminEmail"];
        var pass = config["Seed:AdminPassword"];
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(pass)) return;
        var rol = await db.Roles.FirstAsync(r => r.Nombre == Roles.Administrador);
        db.Usuarios.Add(new Usuario { Email = email.Trim().ToLowerInvariant(), NombreCompleto = "Administrador", RolId = rol.Id, PasswordHash = BCrypt.Net.BCrypt.HashPassword(pass, 11) });
        await db.SaveChangesAsync();
    }

    // ---------- Plantillas de contrato de demostración ----------
    private static async Task SembrarPlantillasAsync(AppDbContext db)
    {
        if (await db.PlantillasContrato.AnyAsync()) return;
        const string comun = """
            CONTRATO DE EJEMPLO — {{Contrato.Tipo}}

            Contrato número {{Contrato.Folio}} celebrado en la fecha {{Fecha.Hoy}} entre {{Empresa.Nombre}}, en lo sucesivo "LA EMPRESA", y {{Empleado.NombreCompleto}}, con CURP {{Empleado.Curp}}, RFC {{Empleado.Rfc}}, NSS {{Empleado.Nss}} y domicilio en {{Empleado.Domicilio}}, en lo sucesivo "EL TRABAJADOR".

            PRIMERA. EL TRABAJADOR (número de empleado {{Empleado.NumeroEmpleado}}) prestará sus servicios como {{Empleado.Puesto}} en el departamento de {{Empleado.Departamento}}.

            SEGUNDA. La relación inicia el {{Contrato.FechaInicio}}. Vigencia o fecha de terminación: {{Contrato.FechaVencimiento}}.

            TERCERA. LA EMPRESA pagará a EL TRABAJADOR un salario de {{Contrato.Salario}}, con las deducciones que marque la ley de este ejemplo.

            {{Clausula.Especial}}

            QUINTA. Este documento es únicamente una plantilla de demostración del sistema RH Manager. Su contenido es ficticio y no sustituye la asesoría de un abogado laboralista ni constituye un contrato legal oficial.
            """;

        var especiales = new Dictionary<TipoContrato, (string Nombre, string Clausula)>
        {
            [TipoContrato.Indeterminado] = ("Contrato individual por tiempo indeterminado (ejemplo)", "CUARTA. La relación es por tiempo indeterminado y podrá terminar por las causas previstas en la legislación aplicable."),
            [TipoContrato.TiempoDeterminado] = ("Contrato individual por tiempo determinado (ejemplo)", "CUARTA. La relación es por tiempo determinado y concluirá en la fecha de vencimiento, salvo que se acuerde su renovación por escrito."),
            [TipoContrato.ObraDeterminada] = ("Contrato por obra determinada (ejemplo)", "CUARTA. La relación subsiste durante la ejecución de la obra o proyecto descrito en el anexo técnico, y concluye con la entrega de este."),
            [TipoContrato.PeriodoDePrueba] = ("Contrato con periodo de prueba (ejemplo)", "CUARTA. Durante el periodo de prueba LA EMPRESA evaluará las aptitudes de EL TRABAJADOR para el puesto contratado."),
            [TipoContrato.Capacitacion] = ("Contrato de capacitación inicial (ejemplo)", "CUARTA. EL TRABAJADOR recibirá capacitación inicial para adquirir los conocimientos necesarios para desempeñar el puesto."),
            [TipoContrato.Honorarios] = ("Contrato de prestación de servicios profesionales (ejemplo)", "CUARTA. La prestación de servicios es independiente y no genera relación de subordinación; EL PRESTADOR entregará comprobante fiscal por sus honorarios."),
        };
        foreach (var (tipo, (nombre, clausula)) in especiales)
            db.PlantillasContrato.Add(new PlantillaContrato
            {
                Nombre = nombre, TipoContrato = tipo, EsDemostracion = true,
                Contenido = comun.Replace("{{Clausula.Especial}}", clausula),
            });
        await db.SaveChangesAsync();
    }

    // ---------- Datos de demostración ----------
    private record PuestoPlan(string Nombre, decimal Min, decimal Max);

    private static readonly (string Depto, string Desc, PuestoPlan[] Puestos, int Empleados)[] Plan =
    [
        ("Administración", "Dirección general y administración corporativa", [new("Director General", 80000, 120000), new("Coordinador Administrativo", 22000, 32000), new("Asistente Administrativo", 12000, 18000), new("Recepcionista", 9500, 13000)], 5),
        ("Recursos Humanos", "Reclutamiento, nómina y desarrollo del personal", [new("Gerente de Recursos Humanos", 45000, 65000), new("Analista de Nómina", 16000, 24000), new("Reclutador", 15000, 22000), new("Auxiliar de Recursos Humanos", 11000, 15000)], 5),
        ("Sistemas", "Desarrollo, infraestructura y soporte tecnológico", [new("Líder de Proyecto TI", 50000, 75000), new("Desarrollador de Software", 28000, 55000), new("Administrador de Base de Datos", 35000, 60000), new("Soporte Técnico", 14000, 20000)], 10),
        ("Operaciones", "Producción, mantenimiento y control de calidad", [new("Gerente de Operaciones", 50000, 70000), new("Supervisor de Producción", 20000, 30000), new("Técnico de Mantenimiento", 12000, 18000), new("Operador de Planta", 9000, 14000)], 12),
        ("Finanzas", "Contabilidad, tesorería y control presupuestal", [new("Contador General", 38000, 55000), new("Analista Financiero", 22000, 34000), new("Tesorero", 40000, 60000), new("Auxiliar Contable", 11000, 16000)], 6),
        ("Ventas", "Desarrollo comercial y atención a clientes", [new("Gerente Comercial", 45000, 65000), new("Ejecutivo de Cuenta", 18000, 28000), new("Ejecutivo de Ventas", 15000, 30000)], 6),
        ("Logística", "Almacén, distribución y abastecimiento", [new("Coordinador de Logística", 24000, 34000), new("Almacenista", 9500, 13000), new("Chofer Repartidor", 10000, 14500)], 6),
    ];

    private static readonly string[] NombresH = ["José", "Juan", "Luis", "Carlos", "Miguel Ángel", "Jorge", "Francisco", "Alejandro", "Ricardo", "Fernando", "Daniel", "Eduardo", "Héctor", "Raúl", "Sergio", "Arturo", "Iván", "Óscar", "Gerardo", "Diego"];
    private static readonly string[] NombresM = ["María", "Guadalupe", "Ana", "Laura", "Patricia", "Verónica", "Alejandra", "Gabriela", "Claudia", "Fernanda", "Daniela", "Karla", "Sofía", "Lucía", "Paola", "Rocío", "Mónica", "Andrea", "Carmen", "Itzel"];
    private static readonly string[] Apellidos = ["García", "Hernández", "Martínez", "López", "González", "Pérez", "Rodríguez", "Sánchez", "Ramírez", "Cruz", "Flores", "Gómez", "Morales", "Vázquez", "Jiménez", "Reyes", "Torres", "Díaz", "Gutiérrez", "Ruiz", "Mendoza", "Aguilar", "Ortiz", "Castillo", "Romero", "Álvarez", "Medina", "Chávez", "Rangel", "Salinas", "Ibarra", "Montes"];
    private static readonly string[] Calles = ["Av. Juárez", "Calle Hidalgo", "Calle Morelos", "Av. Reforma", "Calle Allende", "Calle 5 de Mayo", "Av. Insurgentes", "Calle Zaragoza", "Calle Independencia", "Av. Universidad", "Calle Madero", "Calle Revolución"];
    private static readonly string[] Colonias = ["Centro", "Del Valle", "Roma Norte", "Narvarte", "Providencia", "Lomas Verdes", "Santa María", "San Pedro", "Jardines del Bosque", "Vista Hermosa", "Las Águilas", "Industrial"];
    private static readonly (string Ciudad, string Estado, string Clave, string Cp)[] Ciudades =
    [
        ("Ciudad de México", "CDMX", "DF", "03100"), ("Guadalajara", "Jalisco", "JC", "44100"), ("Monterrey", "Nuevo León", "NL", "64000"),
        ("Puebla", "Puebla", "PL", "72000"), ("Querétaro", "Querétaro", "QT", "76000"), ("Toluca", "Estado de México", "MC", "50000"),
    ];

    private static string SinAcentos(string s) =>
        new(s.Normalize(NormalizationForm.FormD).Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray());

    private static async Task SembrarDemoAsync(AppDbContext db, AlmacenamientoService almacen, ContratoPdfService pdfService)
    {
        QuestPDF.Settings.License = LicenseType.Community;
        var rnd = new Random(2026);
        var hoy = DateOnly.FromDateTime(DateTime.Today);
        var roles = await db.Roles.ToDictionaryAsync(r => r.Nombre);

        // Departamentos y puestos
        var deptos = new List<Departamento>();
        foreach (var (nombre, desc, puestos, _) in Plan)
        {
            var d = new Departamento { Nombre = nombre, Descripcion = desc };
            foreach (var p in puestos) d.Puestos.Add(new Puesto { Nombre = p.Nombre, SalarioMinimo = p.Min, SalarioMaximo = p.Max, Descripcion = $"Puesto de {nombre}" });
            deptos.Add(d);
        }
        db.Departamentos.AddRange(deptos);
        await db.SaveChangesAsync();

        // Empleados
        var usadosCurp = new HashSet<string>(); var usadosRfc = new HashSet<string>();
        var empleados = new List<Empleado>();
        var contador = 0;
        for (var di = 0; di < Plan.Length; di++)
        {
            for (var k = 0; k < Plan[di].Empleados; k++)
            {
                contador++;
                var puestoIdx = k == 0 ? 0 : 1 + rnd.Next(Plan[di].Puestos.Length - 1);
                var depto = deptos[di];
                var puesto = depto.Puestos.OrderBy(p => p.Id).ElementAt(puestoIdx);
                var hombre = rnd.Next(2) == 0;
                var nombres = (hombre ? NombresH : NombresM)[rnd.Next(20)];
                var ap = Apellidos[rnd.Next(Apellidos.Length)]; var am = Apellidos[rnd.Next(Apellidos.Length)];

                // Empleados de referencia para las cuentas de demostración.
                if (di == 0 && k == 0) { nombres = "Roberto"; ap = "Salazar"; am = "Montes"; hombre = true; }
                if (di == 1 && k == 0) { nombres = "Mariana"; ap = "Lozano"; am = "Ibarra"; hombre = false; }
                if (di == 2 && k == 2) { nombres = "Carlos"; ap = "Hernández"; am = "Ruiz"; hombre = true; puesto = depto.Puestos.First(p => p.Nombre == "Desarrollador de Software"); }

                var reciente = contador % 5 == 0 && contador > 3;
                var diasIngreso = reciente ? rnd.Next(1, 170) : rnd.Next(210, 2300);
                if (contador <= 3) diasIngreso = 1400 + contador * 100;
                var ingreso = hoy.AddDays(-diasIngreso);
                var nac = ingreso.AddYears(-rnd.Next(21, 52)).AddDays(-rnd.Next(0, 360));
                var ciudad = Ciudades[rnd.Next(Ciudades.Length)];
                var salario = Math.Round((puesto.SalarioMinimo + (decimal)rnd.NextDouble() * (puesto.SalarioMaximo - puesto.SalarioMinimo)) / 50m) * 50m;

                string curp, rfc;
                do { curp = GenerarCurp(rnd, ap, am, nombres, nac, hombre, ciudad.Clave); } while (!usadosCurp.Add(curp));
                do { rfc = curp[..10] + RandomAlnum(rnd, 3); } while (!usadosRfc.Add(rfc));

                var correoBase = SinAcentos($"{nombres.Split(' ')[0]}.{ap}").ToLowerInvariant().Replace(" ", "");
                empleados.Add(new Empleado
                {
                    NumeroEmpleado = $"EMP-{contador:D4}", Nombres = nombres, ApellidoPaterno = ap, ApellidoMaterno = am,
                    Curp = curp, Rfc = rfc, Nss = string.Concat(Enumerable.Range(0, 11).Select(_ => rnd.Next(10))),
                    FechaNacimiento = nac, Telefono = $"55 {rnd.Next(1000, 9999)} {rnd.Next(1000, 9999)}",
                    Correo = $"{correoBase}{contador}@aurora-demo.mx",
                    Domicilio = $"{Calles[rnd.Next(Calles.Length)]} {rnd.Next(10, 999)}, Col. {Colonias[rnd.Next(Colonias.Length)]}, {ciudad.Ciudad}, {ciudad.Estado}, C.P. {ciudad.Cp}",
                    FechaIngreso = ingreso, Departamento = depto, Puesto = puesto, TipoContrato = TipoContrato.Indeterminado, Salario = salario,
                    Estado = EstadoLaboral.Activo,
                    ContactoEmergenciaNombre = $"{(hombre ? NombresM : NombresH)[rnd.Next(20)]} {ap}",
                    ContactoEmergenciaTelefono = $"55 {rnd.Next(1000, 9999)} {rnd.Next(1000, 9999)}",
                    ContactoEmergenciaParentesco = new[] { "Madre", "Padre", "Cónyuge", "Hermano(a)", "Hijo(a)" }[rnd.Next(5)],
                    Expediente = new Expediente { FechaApertura = ingreso.ToDateTime(TimeOnly.MinValue) },
                });
            }
        }

        var empAdmin = empleados[0];
        var empRh = empleados.First(e => e.NombreCompleto.StartsWith("Mariana Lozano"));
        var empDemo = empleados.First(e => e.NombreCompleto.StartsWith("Carlos Hernández Ruiz"));
        var referencia = new HashSet<Empleado> { empAdmin, empRh, empDemo };

        // Bajas: 7 empleados no recientes y que no sean de referencia (2 en el mes actual).
        var candidatos = empleados.Where(e => !referencia.Contains(e)).Where(e => hoy.DayNumber - e.FechaIngreso.DayNumber > 220).OrderBy(_ => rnd.Next()).Take(7).ToList();
        for (var i = 0; i < candidatos.Count; i++)
        {
            var e = candidatos[i];
            var diasBaja = i < 2 ? rnd.Next(1, Math.Max(2, hoy.Day)) : rnd.Next(hoy.Day + 1, 170);
            e.Estado = EstadoLaboral.Inactivo;
            e.FechaBaja = hoy.AddDays(-diasBaja);
        }

        db.Empleados.AddRange(empleados);
        await db.SaveChangesAsync();

        // Responsables de área: el empleado activo mejor pagado del departamento.
        foreach (var d in deptos)
            d.ResponsableId = empleados.Where(e => e.DepartamentoId == d.Id && e.Estado == EstadoLaboral.Activo).OrderByDescending(e => e.Salario).First().Id;
        await db.SaveChangesAsync();

        // Usuarios de demostración
        var usuarios = new[]
        {
            new Usuario { Email = "admin@rhmanager.demo", NombreCompleto = empAdmin.NombreCompleto, RolId = roles[Roles.Administrador].Id, EmpleadoId = empAdmin.Id, PasswordHash = BCrypt.Net.BCrypt.HashPassword(PasswordAdmin, 11) },
            new Usuario { Email = "rh@rhmanager.demo", NombreCompleto = empRh.NombreCompleto, RolId = roles[Roles.RecursosHumanos].Id, EmpleadoId = empRh.Id, PasswordHash = BCrypt.Net.BCrypt.HashPassword(PasswordRh, 11) },
            new Usuario { Email = "empleado@rhmanager.demo", NombreCompleto = empDemo.NombreCompleto, RolId = roles[Roles.Empleado].Id, EmpleadoId = empDemo.Id, PasswordHash = BCrypt.Net.BCrypt.HashPassword(PasswordEmpleado, 11) },
        };
        db.Usuarios.AddRange(usuarios);
        await db.SaveChangesAsync();
        var uRh = usuarios[1];

        // Contratos: tipos y fechas con casos próximos a vencer y vencidos.
        var plantillas = await db.PlantillasContrato.ToListAsync();
        var activosNoRef = empleados.Where(e => !referencia.Contains(e) && e.Estado == EstadoLaboral.Activo && hoy.DayNumber - e.FechaIngreso.DayNumber > 220).OrderBy(_ => rnd.Next()).ToList();
        var especiales = new Dictionary<int, (TipoContrato Tipo, DateOnly Venc)>();
        for (var i = 0; i < activosNoRef.Count && i < 14; i++)
        {
            var (t, v) = i switch
            {
                < 5 => (TipoContrato.TiempoDeterminado, hoy.AddDays(4 + i * 6)),
                < 7 => (TipoContrato.TiempoDeterminado, hoy.AddDays(-(5 + (i - 5) * 12))),
                < 11 => (TipoContrato.TiempoDeterminado, hoy.AddDays(rnd.Next(60, 300))),
                < 12 => (TipoContrato.ObraDeterminada, hoy.AddDays(rnd.Next(40, 200))),
                _ => (TipoContrato.Honorarios, hoy.AddDays(rnd.Next(90, 330))),
            };
            especiales[activosNoRef[i].Id] = (t, v);
        }

        var contratos = new List<Contrato>(); var folio = 0;
        foreach (var e in empleados)
        {
            TipoContrato tipo = TipoContrato.Indeterminado; DateOnly inicio = e.FechaIngreso; DateOnly? venc = null;
            if (especiales.TryGetValue(e.Id, out var esp))
            {
                tipo = esp.Tipo; venc = esp.Venc;
                inicio = new[] { e.FechaIngreso, esp.Venc.AddMonths(tipo == TipoContrato.TiempoDeterminado ? -12 : -6) }.Max();
            }
            else if (hoy.DayNumber - e.FechaIngreso.DayNumber < 175 && e.Estado == EstadoLaboral.Activo)
            {
                tipo = rnd.Next(2) == 0 ? TipoContrato.PeriodoDePrueba : TipoContrato.TiempoDeterminado;
                venc = e.FechaIngreso.AddDays(tipo == TipoContrato.PeriodoDePrueba ? 90 : 240);
                if (venc < hoy) { tipo = TipoContrato.Indeterminado; venc = null; } // el periodo ya concluyó: pasó a indeterminado
            }
            e.TipoContrato = tipo;
            folio++;
            contratos.Add(new Contrato
            {
                Folio = $"CT-{hoy.Year}-{folio:D4}", EmpleadoId = e.Id, Tipo = tipo, FechaInicio = inicio, FechaVencimiento = venc,
                Salario = e.Salario, Cancelado = e.Estado == EstadoLaboral.Inactivo, CreadoPorId = uRh.Id,
                PlantillaId = plantillas.First(p => p.TipoContrato == tipo).Id, CreadoEn = inicio.ToDateTime(TimeOnly.MinValue),
            });
        }
        db.Contratos.AddRange(contratos);
        await db.SaveChangesAsync();

        // Movimientos: alta al ingreso y baja cuando corresponde.
        foreach (var e in empleados)
        {
            db.MovimientosLaborales.Add(new MovimientoLaboral
            {
                EmpleadoId = e.Id, Tipo = TipoMovimiento.Alta, Fecha = e.FechaIngreso, DepartamentoId = e.DepartamentoId, PuestoId = e.PuestoId,
                TipoContrato = e.TipoContrato, Salario = e.Salario, Observaciones = "Alta inicial", RegistradoPorId = uRh.Id,
                CreadoEn = e.FechaIngreso.ToDateTime(TimeOnly.MinValue),
            });
            if (e.Estado == EstadoLaboral.Inactivo)
                db.MovimientosLaborales.Add(new MovimientoLaboral
                {
                    EmpleadoId = e.Id, Tipo = TipoMovimiento.Baja, Fecha = e.FechaBaja!.Value, DepartamentoId = e.DepartamentoId, PuestoId = e.PuestoId,
                    TipoContrato = e.TipoContrato, Salario = e.Salario,
                    Motivo = new[] { "Renuncia voluntaria", "Término de contrato", "Mejor oferta laboral", "Cambio de residencia", "Reestructura de área" }[rnd.Next(5)],
                    RegistradoPorId = uRh.Id, CreadoEn = e.FechaBaja.Value.ToDateTime(TimeOnly.MinValue),
                });
        }
        await db.SaveChangesAsync();

        // Documentos (PDF sencillos de demostración) y PDF de cada contrato.
        var pdfDemo = Enum.GetValues<TipoDocumento>().ToDictionary(t => t, t => PdfDemostracion(Etiquetas.De(t)));
        var expedientes = await db.Expedientes.ToDictionaryAsync(x => x.EmpleadoId);
        var contratoPorEmpleado = contratos.ToDictionary(c => c.EmpleadoId);
        var plantillaPorId = plantillas.ToDictionary(p => p.Id);
        foreach (var e in empleados)
        {
            var exp = expedientes[e.Id];
            var completo = e.Estado == EstadoLaboral.Inactivo || rnd.Next(100) < 68;
            var tipos = Etiquetas.DocumentosRequeridos.ToList();
            if (!completo) { var quitar = rnd.Next(1, 4); for (var q = 0; q < quitar; q++) tipos.RemoveAt(rnd.Next(tipos.Count)); }
            if (e.Id == empDemo.Id) tipos = [.. Etiquetas.DocumentosRequeridos]; // el empleado demo tiene su expediente completo
            if (rnd.Next(3) == 0) tipos.Add(TipoDocumento.ComprobanteEstudios);

            foreach (var t in tipos)
            {
                var (ruta, ct, tam) = await almacen.GuardarGeneradoAsync(e.Id, pdfDemo[t]);
                var r = rnd.Next(100);
                db.Documentos.Add(new Documento
                {
                    ExpedienteId = exp.Id, Tipo = t, NombreArchivo = $"{SinAcentos(Etiquetas.De(t)).Replace(' ', '_')}_{e.NumeroEmpleado}.pdf",
                    RutaAlmacenada = ruta, ContentType = ct, TamanoBytes = tam, CargadoPorId = uRh.Id,
                    FechaCarga = Fecha(e.FechaIngreso.AddDays(rnd.Next(1, 20))),
                    Estado = r < 72 ? EstadoValidacion.Validado : r < 95 ? EstadoValidacion.Pendiente : EstadoValidacion.Rechazado,
                    Observaciones = r >= 95 ? "Imagen ilegible, solicitar nuevamente" : null,
                    VisibleParaEmpleado = true,
                });
            }

            if (e.Id == empDemo.Id)
            {
                var (ruta, ct, tam) = await almacen.GuardarGeneradoAsync(e.Id, PdfDemostracion("Evaluación interna (solo Recursos Humanos)"));
                db.Documentos.Add(new Documento
                {
                    ExpedienteId = exp.Id, Tipo = TipoDocumento.Adicional, NombreArchivo = "Evaluacion_interna_RH.pdf", RutaAlmacenada = ruta, ContentType = ct,
                    TamanoBytes = tam, CargadoPorId = uRh.Id, Estado = EstadoValidacion.Validado, VisibleParaEmpleado = false,
                    Observaciones = "Documento interno: no visible para el empleado",
                });
            }

            var c = contratoPorEmpleado[e.Id];
            c.Empleado = e; c.Plantilla = plantillaPorId[c.PlantillaId!.Value];
            var bytes = pdfService.Generar(c.Plantilla, c, e);
            var (rc, cct, ctam) = await almacen.GuardarGeneradoAsync(e.Id, bytes);
            db.Documentos.Add(new Documento
            {
                ExpedienteId = exp.Id, Tipo = TipoDocumento.ContratoLaboral, NombreArchivo = $"Contrato_{c.Folio}.pdf", RutaAlmacenada = rc,
                ContentType = cct, TamanoBytes = ctam, CargadoPorId = uRh.Id, Estado = EstadoValidacion.Validado, VisibleParaEmpleado = true,
                ContratoId = c.Id, Observaciones = "Generado automáticamente desde plantilla de demostración",
            });
        }
        await db.SaveChangesAsync();

        // Notificaciones iniciales
        foreach (var u in usuarios.Take(2))
        {
            db.Notificaciones.Add(new Notificacion { UsuarioId = u.Id, Titulo = "Bienvenido a RH Manager", Mensaje = "El sistema está cargado con datos de demostración ficticios.", Tipo = "info" });
            db.Notificaciones.Add(new Notificacion { UsuarioId = u.Id, Titulo = "Documentación pendiente", Mensaje = "Hay empleados con expedientes incompletos. Revise el panel principal.", Tipo = "advertencia", Enlace = "/expedientes" });
        }
        var u3 = usuarios[2];
        db.Notificaciones.Add(new Notificacion { UsuarioId = u3.Id, Titulo = "Bienvenido a RH Manager", Mensaje = "Aquí podrá consultar su perfil, documentos y contratos.", Tipo = "info" });
        db.Notificaciones.Add(new Notificacion { UsuarioId = u3.Id, Titulo = "Contrato disponible", Mensaje = "Su contrato ya está disponible para descarga en la sección Expedientes.", Tipo = "exito" });
        db.HistorialAuditoria.Add(new HistorialAuditoria { UsuarioEmail = "sistema", Accion = "CARGA_DEMOSTRACION", Entidad = "Sistema", Detalle = "Datos ficticios de demostración cargados." });
        await db.SaveChangesAsync();
    }

    private static DateTime Fecha(DateOnly f)
    {
        var dt = f.ToDateTime(TimeOnly.MinValue);
        return dt < DateTime.Now ? dt : DateTime.Now.AddDays(-1);
    }

    private static string RandomAlnum(Random r, int n) => new(Enumerable.Range(0, n).Select(_ => "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"[r.Next(34)]).ToArray());

    private static string GenerarCurp(Random r, string pat, string mat, string nom, DateOnly nac, bool hombre, string estado)
    {
        pat = SinAcentos(pat).ToUpperInvariant(); mat = SinAcentos(mat).ToUpperInvariant(); nom = SinAcentos(nom).ToUpperInvariant();
        const string vocales = "AEIOU"; const string consonantes = "BCDFGHJKLMNPQRSTVWXYZ";
        var vocal = pat.Skip(1).FirstOrDefault(vocales.Contains);
        var primeras = $"{pat[0]}{(vocal == default ? 'X' : vocal)}{mat[0]}{nom[0]}";
        var cons = new string(Enumerable.Range(0, 3).Select(_ => consonantes[r.Next(consonantes.Length)]).ToArray());
        var homoclave = r.Next(2) == 0 ? (char)('0' + r.Next(10)) : (char)('A' + r.Next(26));
        return $"{primeras}{nac:yyMMdd}{(hombre ? 'H' : 'M')}{estado}{cons}{homoclave}{r.Next(10)}";
    }

    /// <summary>PDF mínimo con la leyenda de documento de demostración.</summary>
    private static byte[] PdfDemostracion(string tipo) =>
        Document.Create(d => d.Page(p =>
        {
            p.Size(PageSizes.A4); p.Margin(50);
            p.Content().Column(c =>
            {
                c.Spacing(14);
                c.Item().Text("DOCUMENTO DE DEMOSTRACIÓN").Bold().FontSize(20).FontColor("#047857");
                c.Item().Text(tipo).FontSize(16);
                c.Item().Text("Este archivo es ficticio y fue generado por RH Manager con fines de demostración. No contiene datos personales reales.").FontColor("#475569");
            });
        })).GeneratePdf();
}
