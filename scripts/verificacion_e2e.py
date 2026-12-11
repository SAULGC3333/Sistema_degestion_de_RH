"""Verificación de extremo a extremo contra el backend real (SQL Server).
Uso: python scripts/verificacion_e2e.py [http://localhost:5100]
Requiere el backend en ejecución con los datos de demostración (entorno Development)."""
import io, json, sys, time, urllib.request, urllib.error, uuid

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5100"
resultados = []

def llamar(metodo, ruta, token=None, cuerpo=None, multipart=None, origen=None):
    h = {}
    data = None
    if token: h["Authorization"] = f"Bearer {token}"
    if origen:
        h["Origin"] = origen
        if metodo == "OPTIONS": h["Access-Control-Request-Method"] = "POST"; h["Access-Control-Request-Headers"] = "content-type,authorization"
    if cuerpo is not None:
        data = json.dumps(cuerpo).encode(); h["Content-Type"] = "application/json"
    if multipart:
        b = "----" + uuid.uuid4().hex
        partes = []
        for k, v in multipart["campos"].items():
            partes.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
        partes.append(f'--{b}\r\nContent-Disposition: form-data; name="archivo"; filename="{multipart["nombre"]}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode() + multipart["bytes"] + b"\r\n")
        partes.append(f"--{b}--\r\n".encode())
        data = b"".join(partes); h["Content-Type"] = f"multipart/form-data; boundary={b}"
    req = urllib.request.Request(BASE + ruta, data=data, headers=h, method=metodo)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read(); ct = r.headers.get("Content-Type", "")
            return r.status, (json.loads(raw) if "json" in ct and raw else raw), r.headers
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw), e.headers
        except Exception: return e.code, raw, e.headers

def verificar(nombre, condicion, detalle=""):
    resultados.append((nombre, bool(condicion)))
    print(("  OK   " if condicion else "  FALLO") + f" {nombre}" + (f"  [{detalle}]" if detalle and not condicion else ""))

def login(email, pw):
    s, d, _ = llamar("POST", "/api/auth/login", cuerpo={"email": email, "password": pw})
    return (d["token"], d["usuario"]) if s == 200 else (None, d)

print("== 5. Inicio de sesión con los tres roles")
ta, ua = login("admin@rhmanager.demo", "Admin#2026"); tr, ur = login("rh@rhmanager.demo", "RH#2026"); te, ue = login("empleado@rhmanager.demo", "Empleado#2026")
verificar("Administrador inicia sesión", ta and ua["rol"] == "Administrador")
verificar("Recursos Humanos inicia sesión", tr and ur["rol"] == "Recursos Humanos")
verificar("Empleado inicia sesión", te and ue["rol"] == "Empleado")
verificar("Credenciales incorrectas -> 401", llamar("POST", "/api/auth/login", cuerpo={"email": "admin@rhmanager.demo", "password": "x"})[0] == 401)

print("== 6. Registrar un empleado (como lo hace la web)")
import random, string
letras = "".join(random.choice("BCDFGHJKLMNPQRSTVWXYZ") for _ in range(4))
sufijo = letras  # los apellidos únicos permiten buscar al empleado creado
s, pu, _ = llamar("GET", "/api/puestos?departamentoId=3&soloActivos=true", tr)
nuevo = {"nombres": "Verificación", "apellidoPaterno": "Integral" + letras, "apellidoMaterno": "Prueba",
         "curp": letras + "900101HDFXYZ01", "rfc": letras + "900101AB1", "nss": "98765432101", "fechaNacimiento": "1990-01-01",
         "telefono": "55 1111 2222", "correo": "verificacion@aurora-demo.mx", "domicilio": "Calle Prueba 1, Col. Centro, CDMX",
         "fechaIngreso": time.strftime("%Y-%m-%d"), "departamentoId": 3, "puestoId": pu[0]["id"], "tipoContrato": "Indeterminado", "salario": 21000,
         "contactoEmergenciaNombre": "Contacto Prueba", "contactoEmergenciaTelefono": "55 3333 4444"}
s, emp, _ = llamar("POST", "/api/empleados", tr, nuevo)
verificar("Empleado registrado (201)", s == 201, f"{s} {emp}")
eid = emp.get("id") if isinstance(emp, dict) else None

print("== 7. Aparece en la 'app móvil' (misma API, rol Recursos Humanos)")
s, lista, _ = llamar("GET", "/api/empleados?busqueda=" + urllib.request.quote("Integral" + letras), tr)
verificar("Búsqueda por nombre lo encuentra", s == 200 and any(x["id"] == eid for x in lista["elementos"]))
s, det, _ = llamar("GET", f"/api/empleados/{eid}", ta)
verificar("Ficha de empleado consultable por Administrador", s == 200 and det["curp"] == nuevo["curp"])
s, dup, _ = llamar("POST", "/api/empleados", tr, nuevo)
verificar("Duplicado de CURP/RFC rechazado (409)", s == 409, f"{s}")

print("== 8. Cargar documento y comprobar almacenamiento")
pdf = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
s, doc, _ = llamar("POST", f"/api/empleados/{eid}/documentos", tr, multipart={"campos": {"tipo": "Curp"}, "nombre": "curp.pdf", "bytes": pdf})
verificar("Documento cargado (201)", s == 201, f"{s} {doc}")
s, cont, hdr = llamar("GET", f"/api/documentos/{doc['id']}/descargar", tr)
verificar("Descarga devuelve el mismo contenido", s == 200 and cont == pdf)
s, _, _ = llamar("POST", f"/api/empleados/{eid}/documentos", tr, multipart={"campos": {"tipo": "Curp"}, "nombre": "x.exe", "bytes": b"MZ\x90\x00"})
verificar("Formato .exe rechazado (400)", s == 400)

print("== 9. Generar y descargar un contrato")
s, c, _ = llamar("POST", "/api/contratos", tr, {"empleadoId": eid, "tipo": "TiempoDeterminado", "fechaInicio": time.strftime("%Y-%m-%d"),
                                                 "fechaVencimiento": time.strftime("%Y-%m-%d", time.localtime(time.time() + 15 * 86400)), "salario": 21000})
verificar("Contrato registrado", s == 201, f"{s} {c}")
s, g, _ = llamar("POST", f"/api/contratos/{c['id']}/generar-pdf", tr)
verificar("PDF generado", s == 201)
s, bytes_pdf, h = llamar("GET", f"/api/contratos/{c['id']}/descargar", tr)
verificar("PDF descargado (%PDF)", s == 200 and bytes_pdf[:4] == b"%PDF" and len(bytes_pdf) > 1500, f"{s} {len(bytes_pdf) if isinstance(bytes_pdf, bytes) else ''}")

print("== 10-11. Permisos y aislamiento de expedientes")
for ruta in ["/api/empleados", "/api/dashboard", "/api/usuarios", "/api/reportes/empleados", "/api/movimientos", "/api/auditoria"]:
    verificar(f"Empleado no accede a {ruta} (403)", llamar("GET", ruta, te)[0] == 403)
s, perfil, _ = llamar("GET", "/api/empleados/mi-perfil", te)
verificar("Empleado consulta su perfil", s == 200)
ajeno = 1 if perfil["id"] != 1 else 2
verificar("Empleado NO ve expediente ajeno (403)", llamar("GET", f"/api/empleados/{ajeno}/expediente", te)[0] == 403)
verificar("Empleado NO ve ficha ajena (403)", llamar("GET", f"/api/empleados/{ajeno}", te)[0] == 403)
_, exp_aj, _ = llamar("GET", f"/api/empleados/{ajeno}/expediente", ta)
verificar("Empleado NO descarga documento ajeno (403)", llamar("GET", f"/api/documentos/{exp_aj['documentos'][0]['id']}/descargar", te)[0] == 403)
s, exp_prop, _ = llamar("GET", f"/api/empleados/{perfil['id']}/expediente", te)
verificar("Empleado ve su expediente", s == 200 and len(exp_prop["documentos"]) > 0)
verificar("Empleado descarga su documento", llamar("GET", f"/api/documentos/{exp_prop['documentos'][0]['id']}/descargar", te)[0] == 200)
verificar("Empleado no sube documentos (403)", llamar("POST", f"/api/empleados/{perfil['id']}/documentos", te, multipart={"campos": {"tipo": "Curp"}, "nombre": "a.pdf", "bytes": pdf})[0] == 403)
verificar("RH no administra usuarios (403)", llamar("GET", "/api/usuarios", tr)[0] == 403)
verificar("Administrador administra usuarios", llamar("GET", "/api/usuarios", ta)[0] == 200)
verificar("Sin token -> 401", llamar("GET", "/api/empleados")[0] == 401)

print("== 12. Reportes")
for t in ["empleados", "movimientos", "contratos"]:
    s, j, _ = llamar("GET", f"/api/reportes/{t}", tr)
    verificar(f"Reporte {t} (json) con filas", s == 200 and j["total"] > 0)
for fmt, firma in [("csv", b"\xef\xbb\xbf"), ("xlsx", b"PK"), ("pdf", b"%PDF")]:
    s, b, _ = llamar("GET", f"/api/reportes/empleados?formato={fmt}&estado=Activo", tr)
    verificar(f"Reporte exportado a {fmt}", s == 200 and isinstance(b, bytes) and b.startswith(firma), f"{s}")

print("== Dashboard y CORS")
s, d, _ = llamar("GET", "/api/dashboard", ta)
verificar("Dashboard con datos reales", s == 200 and d["empleadosActivos"] > 0 and len(d["altasBajasSeisMeses"]) == 6)
s, _, h = llamar("OPTIONS", "/api/auth/login", origen="http://localhost:5173")
verificar("CORS permite http://localhost:5173", s in (200, 204) and h.get("Access-Control-Allow-Origin") == "http://localhost:5173", f"{s}")
s, _, h = llamar("OPTIONS", "/api/auth/login", origen="http://192.168.1.50:8081")
verificar("CORS permite origen Expo en la red local", s in (200, 204) and h.get("Access-Control-Allow-Origin") == "http://192.168.1.50:8081", f"{s}")
s, _, h = llamar("OPTIONS", "/api/auth/login", origen="http://sitio-malicioso.com")
verificar("CORS rechaza origen desconocido", not h.get("Access-Control-Allow-Origin"))

print("== Baja conserva historial")
s, _, _ = llamar("POST", f"/api/empleados/{eid}/desactivar", ta, {"motivo": "Prueba de verificación"})
verificar("Baja registrada", s == 204)
verificar("No se elimina empleado con historial (409)", llamar("DELETE", f"/api/empleados/{eid}", ta)[0] == 409)

fallos = [n for n, ok in resultados if not ok]
print(f"\nTotal: {len(resultados)} verificaciones, {len(resultados) - len(fallos)} correctas, {len(fallos)} con fallo")
sys.exit(1 if fallos else 0)
