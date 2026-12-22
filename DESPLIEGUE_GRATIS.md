# Guía de Despliegue Gratis (\$0/mes) — SG Gestión de Clientes

Esta guía te permite publicar **SG Gestión de Clientes** en internet **sin pagar hosting ni base de datos**, con los datos 100% persistentes para entregar pruebas gratis de 7, 15 o 30 días a asesores y empezar a monetizar.

---

## Paso 1: Crear la base de datos gratuita en Turso (\$0/mes, sin tarjeta)

1. Entra a [https://turso.tech](https://turso.tech) y regístrate con tu cuenta de **GitHub** (plan **Free**: 5 GB gratis, nunca pausa tu base de datos).
2. Haz clic en **Create Database**, ponle nombre `sg-gestion-clientes` y selecciona la región más cercana (ej. `us-east` / Virginia).
3. Abre tu base de datos recién creada y haz clic en **Create Token** (permisos `Read & Write`, duración `Never expires`).
4. Guarda estos dos valores:
   - **`TURSO_DATABASE_URL`**: empieza por `libsql://...`
   - **`TURSO_AUTH_TOKEN`**: el token largo que generó Turso.

---

## Paso 2: Subir el código a GitHub (gratis)

1. Crea un repositorio **privado** en [https://github.com/new](https://github.com/new) llamado `sg-gestion-de-clientes`.
2. Desde la carpeta del proyecto en tu PC, ejecuta en PowerShell:

```powershell
git init
git add .
git commit -m "Lanzamiento SG Gestion de Clientes"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/sg-gestion-de-clientes.git
git push -u origin main
```

*(El archivo `.gitignore` ya protege tu base de datos local para que no se suba a GitHub.)*

---

## Paso 3: Publicar en Render (\$0/mes, sin tarjeta)

1. Entra a [https://render.com](https://render.com) e inicia sesión con **GitHub**.
2. Haz clic en **New + → Blueprint** (o **Web Service**) y selecciona tu repositorio `sg-gestion-de-clientes`.
3. Si usas **Blueprint**, Render leerá automáticamente `render.yaml` y solo te pedirá pegar:
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
4. Si usas **Web Service manual**:
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Plan:** `Free`
   - **Environment Variables:**
     - `TURSO_DATABASE_URL` = *(tu URL de Turso)*
     - `TURSO_AUTH_TOKEN` = *(tu token de Turso)*
     - `JWT_SECRET` = *(escribe una frase larga secreta, ej. 32+ caracteres)*
5. Haz clic en **Deploy Web Service**. En 2–3 minutos tendrás tu enlace HTTPS público:
   `https://sg-gestion-de-clientes.onrender.com`

---

## Paso 4: Empieza a dar pruebas gratis y cobrar

1. Entra a tu enlace en Render con tu cuenta de **Administrador** (`admin@sggestion.com` / `admin123` — recuerda cambiar la contraseña desde tu panel o base de datos al iniciar).
2. Haz clic en **Crear nuevo asesor**, elige **Prueba Gratis (15 días)** y pásale su link, correo y contraseña.
3. El asesor verá en su menú lateral cuántos días de prueba le quedan. Cuando venza la prueba, su acceso se pausa automáticamente **sin borrar ninguno de sus clientes**.
4. Apenas te pague la mensualidad, haces clic en **Activar Pago** en la fila del asesor y queda activo al instante.

> **Cuándo pasar a hosting pago:** En Render Free el servidor duerme tras 15 minutos sin uso y tarda ~25 segundos en despertar. Apenas tengas tus primeros 2 o 3 asesores pagando mensualidad, puedes subir Render al plan **Starter (\$7 USD/mes)** con 1 clic y quedará instantáneo 24/7 sin migrar nada.
