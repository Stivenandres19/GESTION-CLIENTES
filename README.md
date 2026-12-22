# SG Gestión de Clientes — CRM Comercial y Cartera Multitenant

Aplicativo web full-stack diseñado para equipos de asesores comerciales que otorgan créditos con cuota fija mensual flexible, enfocado en **telemercadeo por barrio, fidelización (cumpleaños, Día de la Madre/Padre), cobranza diaria y renovaciones de crédito**.

## Arquitectura y Características Principales

- **Multitenant con aislamiento estricto**:
  - **Administrador del Sistema (`admin`)**: crea, edita, suspende/activa y gestiona contraseñas de asesores y visualiza métricas globales consolidadas sin mezclar las carteras privadas.
  - **Asesores (`asesor`)**: cada asesor inicia sesión en su espacio privado e independiente. Sus clientes, créditos, abonos, codeudores, referencias y barrios nunca se mezclan con otros asesores.
- **Radar Comercial superior en vivo**:
  - Muestra inmediatamente quiénes **terminan su crédito este mes o el próximo** (para telemercadeo de renovación), quiénes **pagan hoy** y quiénes **cumplen años este mes**.
- **Motor de filtros combinables para telemercadeo**:
  - Por **barrio** normalizado (ej. *Andalucía*), **cumpleaños** (hoy, este mes o mes específico), **mamás**, **papás**, **género** (Mujeres / Hombres con conteo en vivo), **pagan hoy**, **por acabar crédito** y **en mora**.
  - **WhatsApp contextual en 1 clic**: genera automáticamente el mensaje adecuado según el filtro activo (visita al barrio, cumpleaños, Día de la Madre/Padre, oferta de renovación o recordatorio de pago).
  - **Exportación a Excel/CSV** de cualquier lista filtrada (Clientes, Codeudores o Referencias).
- **Cuota fija mensual flexible (Abonos parciales)**:
  - Registra abonos parciales o completos durante el mes que se aplican automáticamente al plan de cuotas, además de permitir agendar fecha de próximo compromiso de pago.
- **Módulos independientes de Codeudores y Referencias**:
  - **Codeudores** con los mismos campos del cliente, filtros propios y conversión en 1 clic a cliente activo.
  - **Referencias** con nombre, teléfono, parentesco y vínculo al cliente.

## Cómo ejecutar en tu equipo

```bash
npm install
npm run dev
```

- Frontend (desarrollo): `http://localhost:5173`
- Backend API: `http://localhost:3001`

### Modo Producción (un solo puerto)

```bash
npm run build
npm start
```

Disponible en `http://localhost:3001`.

## Usuarios de Demostración

| Rol | Correo | Contraseña | Descripción |
| --- | --- | --- | --- |
| **Administrador** | `admin@sggestion.com` | `admin123` | Consola multitenant para crear y gestionar asesores |
| **Asesora (Zona Norte)** | `camila@sggestion.com` | `asesor123` | Cartera aislada (Andalucía, Laureles, Belén, San Javier) |
| **Asesor (Zona Sur)** | `andres@sggestion.com` | `asesor123` | Cartera aislada (Envigado, Sabaneta) |
