using Microsoft.Extensions.DependencyInjection;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using RHManager.Api.Controllers;
using RHManager.Api.Domain;
using RHManager.Api.Services;

namespace RHManager.Api.Tests;

public class PruebasDeApi(RhFactory fabrica) : IClassFixture<RhFactory>
{
    private static object EmpleadoNuevo(string curp = "LOMR900515HDFPNB05", string rfc = "LOMR900515AB1", int deptoId = 3, int puestoId = 0) => new
    {
        nombres = "Rubén Alberto", apellidoPaterno = "López", apellidoMaterno = "Mendoza", curp, rfc, nss = "12345678901",
        fechaNacimiento = "1990-05-15", telefono = "55 1234 5678", correo = "ruben.lopez@aurora-demo.mx",
        domicilio = "Calle Hidalgo 45, Col. Centro, Ciudad de México", fechaIngreso = DateTime.Today.ToString("yyyy-MM-dd"),
        departamentoId = deptoId, puestoId, tipoContrato = "Indeterminado", salario = 18500,
        contactoEmergenciaNombre = "Elena Mendoza", contactoEmergenciaTelefono = "55 8765 4321", contactoEmergenciaParentesco = "Madre",
    };

    private async Task<int> PuestoDeAsync(HttpClient c, int deptoId)
    {
        var puestos = await (await c.GetAsync($"/api/puestos?departamentoId={deptoId}&soloActivos=true")).JsonAsync();
        return puestos[0].GetProperty("id").GetInt32();
    }

    // ---------- Autenticación ----------
    [Theory]
    [InlineData(RhFactory.Admin, "Administrador")]
    [InlineData(RhFactory.Rh, "Recursos Humanos")]
    [InlineData(RhFactory.Empleado, "Empleado")]
    public async Task Login_con_cada_rol_devuelve_token_y_rol_correcto(string email, string rol)
    {
        var c = fabrica.CreateClient();
        var pass = email == RhFactory.Admin ? "Admin#2026" : email == RhFactory.Rh ? "RH#2026" : "Empleado#2026";
        var r = await c.PostAsJsonAsync("/api/auth/login", new { email, password = pass });
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var j = await r.JsonAsync();
        Assert.False(string.IsNullOrEmpty(j.GetProperty("token").GetString()));
        Assert.Equal(rol, j.GetProperty("usuario").GetProperty("rol").GetString());
    }

    [Fact]
    public async Task Login_con_contrasena_incorrecta_devuelve_401_en_espanol()
    {
        var r = await fabrica.CreateClient().PostAsJsonAsync("/api/auth/login", new { email = RhFactory.Admin, password = "incorrecta" });
        Assert.Equal(HttpStatusCode.Unauthorized, r.StatusCode);
        Assert.Contains("incorrectos", (await r.JsonAsync()).GetProperty("detail").GetString());
    }

    [Fact]
    public async Task Endpoints_protegidos_sin_token_devuelven_401()
    {
        var c = fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/empleados")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/dashboard")).StatusCode);
    }

    [Fact]
    public async Task Contrasenas_se_guardan_con_hash_bcrypt()
    {
        using var scope = fabrica.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<Data.AppDbContext>();
        var hash = db.Usuarios.First(u => u.Email == RhFactory.Admin).PasswordHash;
        Assert.StartsWith("$2", hash);
        Assert.DoesNotContain("Admin#2026", hash);
    }

    // ---------- Permisos por rol ----------
    [Fact]
    public async Task Empleado_no_puede_acceder_a_modulos_administrativos()
    {
        var c = await fabrica.ClienteAsync(RhFactory.Empleado);
        foreach (var ruta in new[] { "/api/empleados", "/api/dashboard", "/api/usuarios", "/api/reportes/empleados", "/api/movimientos", "/api/departamentos", "/api/auditoria", "/api/expedientes/pendientes" })
            Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync(ruta)).StatusCode);
    }

    [Fact]
    public async Task Rh_no_puede_administrar_usuarios_ni_ver_auditoria_pero_si_el_administrador()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        Assert.Equal(HttpStatusCode.Forbidden, (await rh.GetAsync("/api/usuarios")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await rh.GetAsync("/api/auditoria")).StatusCode);
        var admin = await fabrica.ClienteAsync(RhFactory.Admin);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/usuarios")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/auditoria")).StatusCode);
    }

    [Fact]
    public async Task Empleado_solo_consulta_su_propio_perfil()
    {
        var c = await fabrica.ClienteAsync(RhFactory.Empleado);
        var miId = (await (await c.GetAsync("/api/empleados/mi-perfil")).JsonAsync()).GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"/api/empleados/{miId}")).StatusCode);
        var ajeno = miId == 1 ? 2 : 1;
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync($"/api/empleados/{ajeno}")).StatusCode);
    }

    [Fact]
    public async Task Empleado_no_puede_consultar_expedientes_ni_documentos_ajenos()
    {
        var emp = await fabrica.ClienteAsync(RhFactory.Empleado);
        var miId = (await (await emp.GetAsync("/api/empleados/mi-perfil")).JsonAsync()).GetProperty("id").GetInt32();
        var ajeno = miId == 1 ? 2 : 1;

        Assert.Equal(HttpStatusCode.Forbidden, (await emp.GetAsync($"/api/empleados/{ajeno}/expediente")).StatusCode);

        var admin = await fabrica.ClienteAsync(RhFactory.Admin);
        var expAjeno = await (await admin.GetAsync($"/api/empleados/{ajeno}/expediente")).JsonAsync();
        var docAjenoId = expAjeno.GetProperty("documentos")[0].GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.Forbidden, (await emp.GetAsync($"/api/documentos/{docAjenoId}/descargar")).StatusCode);

        // Contratos ajenos
        var contratosAjeno = await (await admin.GetAsync($"/api/contratos?empleadoId={ajeno}")).JsonAsync();
        var contratoAjenoId = contratosAjeno[0].GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.Forbidden, (await emp.GetAsync($"/api/contratos/{contratoAjenoId}/descargar")).StatusCode);
        // El listado de contratos solo contiene los propios.
        var propios = await (await emp.GetAsync("/api/contratos")).JsonAsync();
        Assert.All(propios.EnumerateArray(), x => Assert.Equal(miId, x.GetProperty("empleadoId").GetInt32()));
    }

    [Fact]
    public async Task Empleado_ve_su_expediente_pero_no_los_documentos_internos()
    {
        var emp = await fabrica.ClienteAsync(RhFactory.Empleado);
        var miId = (await (await emp.GetAsync("/api/empleados/mi-perfil")).JsonAsync()).GetProperty("id").GetInt32();
        var vistaEmpleado = await (await emp.GetAsync($"/api/empleados/{miId}/expediente")).JsonAsync();
        var admin = await fabrica.ClienteAsync(RhFactory.Admin);
        var vistaAdmin = await (await admin.GetAsync($"/api/empleados/{miId}/expediente")).JsonAsync();

        Assert.True(vistaEmpleado.GetProperty("documentos").GetArrayLength() > 0);
        Assert.True(vistaAdmin.GetProperty("documentos").GetArrayLength() > vistaEmpleado.GetProperty("documentos").GetArrayLength(),
            "El administrador debe ver el documento interno que el empleado no puede ver.");
        Assert.All(vistaEmpleado.GetProperty("documentos").EnumerateArray(), d => Assert.True(d.GetProperty("visibleParaEmpleado").GetBoolean()));

        var propio = vistaEmpleado.GetProperty("documentos")[0].GetProperty("id").GetInt32();
        var descarga = await emp.GetAsync($"/api/documentos/{propio}/descargar");
        Assert.Equal(HttpStatusCode.OK, descarga.StatusCode);
        Assert.StartsWith("%PDF", Encoding.ASCII.GetString((await descarga.Content.ReadAsByteArrayAsync())[..4]));

        var interno = vistaAdmin.GetProperty("documentos").EnumerateArray().First(d => !d.GetProperty("visibleParaEmpleado").GetBoolean()).GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.Forbidden, (await emp.GetAsync($"/api/documentos/{interno}/descargar")).StatusCode);
    }

    [Fact]
    public async Task Empleado_no_puede_subir_documentos()
    {
        var emp = await fabrica.ClienteAsync(RhFactory.Empleado);
        var miId = (await (await emp.GetAsync("/api/empleados/mi-perfil")).JsonAsync()).GetProperty("id").GetInt32();
        var r = await emp.PostAsync($"/api/empleados/{miId}/documentos", FormularioDocumento(PdfFalso(), "x.pdf", "Curp"));
        Assert.Equal(HttpStatusCode.Forbidden, r.StatusCode);
    }

    // ---------- Empleados ----------
    [Fact]
    public async Task Rh_registra_empleado_y_aparece_en_busquedas_dashboard_y_movimientos()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        var antes = (await (await rh.GetAsync("/api/dashboard")).JsonAsync()).GetProperty("empleadosActivos").GetInt32();
        var puesto = await PuestoDeAsync(rh, 3);

        var r = await rh.PostAsJsonAsync("/api/empleados", EmpleadoNuevo("ZZZZ900101HDFXXX01", "ZZZZ900101AB1", 3, puesto));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var creado = await r.JsonAsync();
        var id = creado.GetProperty("id").GetInt32();
        Assert.StartsWith("EMP-", creado.GetProperty("numeroEmpleado").GetString());
        Assert.Equal(JsonValueKind.Number, creado.GetProperty("expedienteId").ValueKind);

        // Búsqueda por nombre, por número y por CURP
        foreach (var termino in new[] { "Rubén Alberto", creado.GetProperty("numeroEmpleado").GetString()!, "ZZZZ900101" })
        {
            var lista = await (await rh.GetAsync($"/api/empleados?busqueda={Uri.EscapeDataString(termino)}")).JsonAsync();
            Assert.Contains(lista.GetProperty("elementos").EnumerateArray(), e => e.GetProperty("id").GetInt32() == id);
        }

        var despues = (await (await rh.GetAsync("/api/dashboard")).JsonAsync()).GetProperty("empleadosActivos").GetInt32();
        Assert.Equal(antes + 1, despues);

        var historial = await (await rh.GetAsync($"/api/movimientos/empleado/{id}")).JsonAsync();
        Assert.Equal("Alta", historial[0].GetProperty("tipo").GetString());
    }

    [Fact]
    public async Task Registro_de_empleado_valida_formatos_y_duplicados()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        var puesto = await PuestoDeAsync(rh, 3);

        var invalido = await rh.PostAsJsonAsync("/api/empleados", EmpleadoNuevo("CURP-INVALIDA", "RFC", 3, puesto));
        Assert.Equal(HttpStatusCode.BadRequest, invalido.StatusCode);
        Assert.Contains("CURP", await invalido.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.Created, (await rh.PostAsJsonAsync("/api/empleados", EmpleadoNuevo("DUPL900202HDFXXX02", "DUPL900202AB2", 3, puesto))).StatusCode);
        var dupCurp = await rh.PostAsJsonAsync("/api/empleados", EmpleadoNuevo("DUPL900202HDFXXX02", "OTRO900202AB3", 3, puesto));
        Assert.Equal(HttpStatusCode.Conflict, dupCurp.StatusCode);
        var dupRfc = await rh.PostAsJsonAsync("/api/empleados", EmpleadoNuevo("OTRO900203HDFXXX03", "DUPL900202AB2", 3, puesto));
        Assert.Equal(HttpStatusCode.Conflict, dupRfc.StatusCode);
    }

    [Fact]
    public async Task Baja_y_reactivacion_conservan_historial_y_no_se_puede_eliminar_con_movimientos()
    {
        var admin = await fabrica.ClienteAsync(RhFactory.Admin);
        var puesto = await PuestoDeAsync(admin, 3);
        var id = (await (await admin.PostAsJsonAsync("/api/empleados", EmpleadoNuevo("BAJA900303HDFXXX03", "BAJA900303AB3", 3, puesto))).JsonAsync()).GetProperty("id").GetInt32();

        var baja = await admin.PostAsJsonAsync($"/api/empleados/{id}/desactivar", new { motivo = "Renuncia voluntaria", observaciones = "Prueba automatizada" });
        Assert.Equal(HttpStatusCode.NoContent, baja.StatusCode);
        Assert.Equal("Inactivo", (await (await admin.GetAsync($"/api/empleados/{id}")).JsonAsync()).GetProperty("estado").GetString());
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsJsonAsync($"/api/empleados/{id}/desactivar", new { motivo = "otra vez" })).StatusCode);

        Assert.Equal(HttpStatusCode.Conflict, (await admin.DeleteAsync($"/api/empleados/{id}")).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsJsonAsync($"/api/empleados/{id}/reactivar", new { })).StatusCode);
        var historial = await (await admin.GetAsync($"/api/movimientos/empleado/{id}")).JsonAsync();
        Assert.Equal(3, historial.GetArrayLength()); // alta inicial + baja + reingreso
    }

    // ---------- Documentos ----------
    private static byte[] PdfFalso() => Encoding.ASCII.GetBytes("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

    private static MultipartFormDataContent FormularioDocumento(byte[] contenido, string nombre, string tipo)
    {
        var f = new MultipartFormDataContent { { new ByteArrayContent(contenido), "archivo", nombre }, { new StringContent(tipo), "tipo" } };
        return f;
    }

    [Fact]
    public async Task Rh_sube_documento_se_almacena_en_disco_y_se_descarga_identico()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        var contenido = PdfFalso();
        var r = await rh.PostAsync("/api/empleados/2/documentos", FormularioDocumento(contenido, "acta.pdf", "ActaNacimiento"));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var doc = await r.JsonAsync();
        Assert.Equal("Pendiente", doc.GetProperty("estado").GetString());
        Assert.Equal("acta.pdf", doc.GetProperty("nombreArchivo").GetString());

        // El archivo existe físicamente dentro de la carpeta organizada por empleado.
        var carpeta = Path.Combine(fabrica.RutaAlmacen, "empleados", "2");
        Assert.Contains(Directory.GetFiles(carpeta, "*.pdf"), f => File.ReadAllBytes(f).SequenceEqual(contenido));

        var descarga = await rh.GetAsync($"/api/documentos/{doc.GetProperty("id").GetInt32()}/descargar");
        Assert.Equal(HttpStatusCode.OK, descarga.StatusCode);
        Assert.Equal(contenido, await descarga.Content.ReadAsByteArrayAsync());
    }

    [Theory]
    [InlineData("virus.exe", "Curp")]
    [InlineData("falso.pdf", "Curp")]
    public async Task Carga_rechaza_formatos_no_permitidos_y_contenido_falso(string nombre, string tipo)
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        var bytes = nombre.EndsWith(".exe") ? new byte[] { 0x4D, 0x5A, 0x90, 0x00, 0x03 } : Encoding.ASCII.GetBytes("esto no es un pdf real");
        var r = await rh.PostAsync("/api/empleados/2/documentos", FormularioDocumento(bytes, nombre, tipo));
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
    }

    [Fact]
    public async Task Carga_rechaza_archivos_mayores_al_limite()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        var grande = new byte[11 * 1024 * 1024];
        Array.Copy(PdfFalso(), grande, 10);
        var r = await rh.PostAsync("/api/empleados/2/documentos", FormularioDocumento(grande, "grande.pdf", "Curp"));
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
    }

    [Fact]
    public async Task Rh_valida_y_rechaza_documentos()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        var id = (await (await rh.PostAsync("/api/empleados/3/documentos", FormularioDocumento(PdfFalso(), "id.pdf", "IdentificacionOficial"))).JsonAsync()).GetProperty("id").GetInt32();
        var sinMotivo = await rh.PutAsJsonAsync($"/api/documentos/{id}/validacion", new { estado = "Rechazado" });
        Assert.Equal(HttpStatusCode.BadRequest, sinMotivo.StatusCode);
        var ok = await rh.PutAsJsonAsync($"/api/documentos/{id}/validacion", new { estado = "Validado", observaciones = "Correcto" });
        Assert.Equal("Validado", (await ok.JsonAsync()).GetProperty("estado").GetString());
    }

    // ---------- Contratos ----------
    [Fact]
    public async Task Rh_registra_contrato_genera_pdf_y_lo_descarga()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        var puesto = await PuestoDeAsync(rh, 5);
        var empId = (await (await rh.PostAsJsonAsync("/api/empleados", EmpleadoNuevo("CONT900404HDFXXX04", "CONT900404AB4", 5, puesto))).JsonAsync()).GetProperty("id").GetInt32();

        var r = await rh.PostAsJsonAsync("/api/contratos", new
        {
            empleadoId = empId, tipo = "TiempoDeterminado", fechaInicio = DateTime.Today.ToString("yyyy-MM-dd"),
            fechaVencimiento = DateTime.Today.AddDays(20).ToString("yyyy-MM-dd"), salario = 20000,
        });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var contrato = await r.JsonAsync();
        var id = contrato.GetProperty("id").GetInt32();
        Assert.Equal("Por vencer", contrato.GetProperty("estado").GetString());
        Assert.False(contrato.GetProperty("tienePdf").GetBoolean());

        Assert.Equal(HttpStatusCode.NotFound, (await rh.GetAsync($"/api/contratos/{id}/descargar")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await rh.PostAsync($"/api/contratos/{id}/generar-pdf", null)).StatusCode);

        var descarga = await rh.GetAsync($"/api/contratos/{id}/descargar");
        Assert.Equal(HttpStatusCode.OK, descarga.StatusCode);
        Assert.Equal("application/pdf", descarga.Content.Headers.ContentType!.MediaType);
        var bytes = await descarga.Content.ReadAsByteArrayAsync();
        Assert.StartsWith("%PDF", Encoding.ASCII.GetString(bytes[..4]));
        Assert.True(bytes.Length > 1500);

        var porVencer = await (await rh.GetAsync("/api/contratos/por-vencer")).JsonAsync();
        Assert.Contains(porVencer.EnumerateArray(), c => c.GetProperty("id").GetInt32() == id);
    }

    [Fact]
    public async Task Contrato_valida_que_los_temporales_tengan_vencimiento_y_fechas_coherentes()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        var sinVenc = await rh.PostAsJsonAsync("/api/contratos", new { empleadoId = 2, tipo = "TiempoDeterminado", fechaInicio = "2026-01-01", salario = 1000 });
        Assert.Equal(HttpStatusCode.BadRequest, sinVenc.StatusCode);
        var fechasMal = await rh.PostAsJsonAsync("/api/contratos", new { empleadoId = 2, tipo = "Indeterminado", fechaInicio = "2026-05-01", fechaVencimiento = "2026-01-01", salario = 1000 });
        Assert.Equal(HttpStatusCode.BadRequest, fechasMal.StatusCode);
    }

    // ---------- Reportes ----------
    [Fact]
    public async Task Reportes_se_generan_en_json_csv_xlsx_y_pdf_con_filtros()
    {
        var rh = await fabrica.ClienteAsync(RhFactory.Rh);
        foreach (var tipo in new[] { "empleados", "movimientos", "contratos" })
        {
            var json = await (await rh.GetAsync($"/api/reportes/{tipo}")).JsonAsync();
            Assert.True(json.GetProperty("total").GetInt32() > 0, $"El reporte {tipo} no devolvió filas");
        }

        var filtrado = await (await rh.GetAsync("/api/reportes/empleados?departamentoId=3&estado=Activo&tipoContrato=Indeterminado")).JsonAsync();
        Assert.All(filtrado.GetProperty("filas").EnumerateArray(), f =>
        {
            Assert.Equal("Sistemas", f[2].GetString());
            Assert.Equal("Activo", f[7].GetString());
        });

        var csv = await rh.GetAsync("/api/reportes/empleados?formato=csv");
        Assert.Contains("csv", csv.Content.Headers.ContentType!.MediaType);
        Assert.Contains("No. empleado", Encoding.UTF8.GetString(await csv.Content.ReadAsByteArrayAsync()));

        var xlsx = await rh.GetAsync("/api/reportes/movimientos?formato=xlsx");
        Assert.Equal("PK", Encoding.ASCII.GetString((await xlsx.Content.ReadAsByteArrayAsync())[..2])); // zip/OpenXML

        var pdf = await rh.GetAsync("/api/reportes/contratos?formato=pdf");
        Assert.StartsWith("%PDF", Encoding.ASCII.GetString((await pdf.Content.ReadAsByteArrayAsync())[..4]));

        Assert.Equal(HttpStatusCode.BadRequest, (await rh.GetAsync("/api/reportes/empleados?formato=docx")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await rh.GetAsync("/api/reportes/inexistente")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await rh.GetAsync("/api/reportes/empleados?desde=2026-05-01&hasta=2026-01-01")).StatusCode);
    }

    // ---------- Catálogos y usuarios ----------
    [Fact]
    public async Task Departamento_con_empleados_activos_no_se_puede_desactivar()
    {
        var admin = await fabrica.ClienteAsync(RhFactory.Admin);
        var r = await admin.PutAsJsonAsync("/api/departamentos/3", new { nombre = "Sistemas", activo = false });
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        var duplicado = await admin.PostAsJsonAsync("/api/departamentos", new { nombre = "Sistemas" });
        Assert.Equal(HttpStatusCode.Conflict, duplicado.StatusCode);
    }

    [Fact]
    public async Task Administrador_crea_usuario_que_puede_iniciar_sesion_y_no_se_puede_dejar_sin_administradores()
    {
        var admin = await fabrica.ClienteAsync(RhFactory.Admin);
        var roles = await (await admin.GetAsync("/api/roles")).JsonAsync();
        var rolRh = roles.EnumerateArray().First(x => x.GetProperty("nombre").GetString() == "Recursos Humanos").GetProperty("id").GetInt32();
        var r = await admin.PostAsJsonAsync("/api/usuarios", new { email = "nuevo.rh@rhmanager.demo", nombreCompleto = "Usuario Nuevo", rolId = rolRh, password = "Segura#2026" });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var login = await fabrica.CreateClient().PostAsJsonAsync("/api/auth/login", new { email = "nuevo.rh@rhmanager.demo", password = "Segura#2026" });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);

        var adminUsuarioId = (await (await admin.GetAsync("/api/auth/me")).JsonAsync()).GetProperty("id").GetInt32();
        var rolAdmin = roles.EnumerateArray().First(x => x.GetProperty("nombre").GetString() == "Administrador").GetProperty("id").GetInt32();
        var degradar = await admin.PutAsJsonAsync($"/api/usuarios/{adminUsuarioId}", new { email = RhFactory.Admin, nombreCompleto = "Admin", rolId = rolRh, empleadoId = 1 });
        Assert.Equal(HttpStatusCode.BadRequest, degradar.StatusCode);
        Assert.NotEqual(0, rolAdmin);
    }

    [Fact]
    public async Task Cuenta_se_bloquea_tras_cinco_intentos_fallidos()
    {
        var admin = await fabrica.ClienteAsync(RhFactory.Admin);
        var roles = await (await admin.GetAsync("/api/roles")).JsonAsync();
        var rolRh = roles.EnumerateArray().First(x => x.GetProperty("nombre").GetString() == "Recursos Humanos").GetProperty("id").GetInt32();
        await admin.PostAsJsonAsync("/api/usuarios", new { email = "bloqueo@rhmanager.demo", nombreCompleto = "Prueba Bloqueo", rolId = rolRh, password = "Segura#2026" });

        var c = fabrica.CreateClient();
        for (var i = 0; i < 5; i++) await c.PostAsJsonAsync("/api/auth/login", new { email = "bloqueo@rhmanager.demo", password = "mala" });
        var r = await c.PostAsJsonAsync("/api/auth/login", new { email = "bloqueo@rhmanager.demo", password = "Segura#2026" });
        Assert.Equal((HttpStatusCode)429, r.StatusCode);
    }

    // ---------- Pruebas unitarias ----------
    [Fact]
    public void Validador_de_archivos_acepta_pdf_png_y_jpg_con_firma_correcta()
    {
        Assert.Equal("application/pdf", AlmacenamientoService.ValidarYObtenerTipo("a.pdf", PdfFalso(), 1024));
        Assert.Equal("image/png", AlmacenamientoService.ValidarYObtenerTipo("a.PNG", [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00], 1024));
        Assert.Equal("image/jpeg", AlmacenamientoService.ValidarYObtenerTipo("a.jpg", [0xFF, 0xD8, 0xFF, 0xE0, 0x00], 1024));
    }

    [Theory]
    [InlineData("a.txt")]
    [InlineData("a.exe")]
    [InlineData("a.png")]   // extensión PNG con contenido PDF: la firma no coincide
    [InlineData("sin_extension")]
    public void Validador_de_archivos_rechaza_extensiones_no_permitidas_o_firma_incorrecta(string nombre) =>
        Assert.Throws<Common.ReglaNegocioException>(() => AlmacenamientoService.ValidarYObtenerTipo(nombre, PdfFalso(), 1024 * 1024));

    [Fact]
    public void Validador_de_archivos_rechaza_vacios_y_excedidos()
    {
        Assert.Throws<Common.ReglaNegocioException>(() => AlmacenamientoService.ValidarYObtenerTipo("a.pdf", [], 1024));
        Assert.Throws<Common.ReglaNegocioException>(() => AlmacenamientoService.ValidarYObtenerTipo("a.pdf", new byte[2048], 1024));
    }

    [Fact]
    public void Calculo_de_estado_de_contrato()
    {
        var hoy = new DateOnly(2026, 6, 15);
        Contrato C(DateOnly? venc, bool cancelado = false) => new() { FechaInicio = hoy.AddYears(-1), FechaVencimiento = venc, Cancelado = cancelado };
        Assert.Equal("Vigente", ContratosController.CalcularEstado(C(null), hoy).Estado);
        Assert.Equal("Vigente", ContratosController.CalcularEstado(C(hoy.AddDays(90)), hoy).Estado);
        Assert.Equal("Por vencer", ContratosController.CalcularEstado(C(hoy.AddDays(10)), hoy).Estado);
        Assert.Equal("Por vencer", ContratosController.CalcularEstado(C(hoy), hoy).Estado);
        Assert.Equal("Vencido", ContratosController.CalcularEstado(C(hoy.AddDays(-1)), hoy).Estado);
        Assert.Equal("Cancelado", ContratosController.CalcularEstado(C(hoy.AddDays(10), true), hoy).Estado);
    }
}
