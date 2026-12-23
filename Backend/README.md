# PetMatch Backend API (Node.js + Express + TypeScript)

Servidor backend de **PetMatch**, desarrollado para cumplir con las especificaciones del **SRS v1.1** (Restricción R-07).

---

## 📌 Responsabilidades del Backend (R-07)

El sistema PetMatch sigue una arquitectura híbrida donde la base de datos PostgreSQL, Auth, Realtime y Storage están autoalojados en Supabase, y esta API propia en Express concentra exclusivamente las operaciones que requieren lógica de servidor o permisos privilegiados (`service_role`):

1. **Stripe Connect Express (Modo Prueba - R-03, RF-47 a RF-56, RN-07, RN-09, RN-13, RN-14):**
   - Onboarding de cuentas de refugio.
   - Sincronización de estado de cuentas conectadas.
   - Recepción e idempotencia criptográfica de webhooks (`/api/stripe/webhook`).
   - Creación de PaymentIntents para donaciones únicas y post-adopción (100% transferido al refugio).
   - Suscripciones mensuales para apadrinamientos y su cancelación.
   - Desvinculación de cuentas con cancelación de cargos en Stripe.
2. **Tareas Programadas (R-07, RNF-24):**
   - Ejecución periódica cada 5 minutos de la RPC maestra `ejecutar_tareas_programadas()` en PostgreSQL para:
     - Disponibilidad de hitos de seguimiento (7, 30, 90, 180, 365 días).
     - Recordatorios push de hitos (1 día antes y el día del hito).
     - Detección de hitos vencidos (más de 3 días sin registro) y alerta al refugio.
     - Expiración de donaciones pendientes tras 30 minutos sin webhook.
     - Alerta al Admin de Refugio tras 48 horas sin resultado registrado en entrevistas.
3. **Despacho Multicanal de Notificaciones (RF-58, RNF-04, RNF-16, RNF-30):**
   - Cola de notificaciones minuto a minuto:
     - Push vía Firebase Cloud Messaging (FCM) a dispositivos Android.
     - Correos electrónicos transaccionales vía SMTP (Gmail o Brevo).
4. **Registro Privilegiado de Representantes de Refugio (RF-08, RF-09, RN-03):**
   - Asignación segura del rol `representante` en `app_metadata` desde el servidor.
   - Carga inicial y validación de documentos obligatorios (máx. 5 MB en PDF/JPG/PNG) y fotos.

---

## 🛠️ Requisitos Previos

- **Node.js:** Versión 20 LTS o 22 LTS (se incluye Dockerfile con Node 22).
- **Supabase CLI:** Para base de datos local con Docker (`supabase start`).
- **Cuenta de Stripe:** En modo de pruebas (`sk_test_...`).
- **Cuenta de Firebase:** Service account JSON para FCM (opcional en desarrollo; el servicio funciona en modo simulado si no se provee).
- **Servidor SMTP:** Gmail con contraseña de aplicación o Brevo (opcional en desarrollo; funciona en modo simulado si no se provee).

---

## ⚙️ Configuración (.env)

Copia el archivo de plantilla `.env.example` a `.env` dentro de la carpeta `Backend`:

```bash
cp .env.example .env
```

Configura las variables requeridas:

| Variable | Descripción | Valor por defecto local |
| :--- | :--- | :--- |
| `PORT` | Puerto HTTP del servidor Express | `3001` |
| `NODE_ENV` | Entorno (`development`, `production`, `test`) | `development` |
| `WEB_URL` | URL del frontend web para CORS y redirecciones | `http://localhost:5173` |
| `SUPABASE_URL` | URL de la API de Supabase | `http://127.0.0.1:54321` |
| `SUPABASE_ANON_KEY` | Llave pública anónima de Supabase | *(obtenida con `supabase status`)* |
| `SUPABASE_SERVICE_ROLE_KEY` | Llave administrativa de servicio | *(obtenida con `supabase status`)* |
| `STRIPE_SECRET_KEY` | Clave secreta de prueba de Stripe | `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | Secreto para validar firma de webhooks | `whsec_...` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | JSON de la cuenta de servicio de Firebase | *(opcional)* |
| `SMTP_HOST` | Host del servidor SMTP saliente | `smtp.gmail.com` |
| `SMTP_PORT` | Puerto SMTP | `587` |
| `SMTP_USER` | Usuario / correo SMTP | *(opcional)* |
| `SMTP_PASS` | Contraseña de aplicación SMTP | *(opcional)* |

---

## 🚀 Comandos de Ejecución

Dentro del directorio `Backend`:

```bash
# Instalar dependencias
npm install

# Verificación de tipos TypeScript
npm run typecheck

# Compilar para producción (genera carpeta dist/)
npm run build

# Iniciar servidor en modo desarrollo (recarga en caliente con tsx)
npm run dev

# Iniciar servidor compilado en producción
npm start
```

---

## 🔍 Endpoints Principales

- `GET /api/health`: Estado de salud del servicio y verificación de conexión con la base de datos Supabase.
- `POST /api/auth/register-shelter`: Registro multipart con documentos y fotos del refugio (RF-08, RF-09).
- `POST /api/auth/submit-shelter-request`: Petición de pase a `pendiente_verificacion` tras validar documentación completa (RF-10).
- `GET /api/auth/me`: Perfil del usuario autenticado.
- `POST /api/stripe/connect/onboarding`: Enlace de alta Stripe Connect Express para el refugio (RF-47).
- `GET /api/stripe/connect/status`: Consulta el estado de vinculación de Stripe Connect (RF-47).
- `DELETE /api/stripe/connect`: Desvinculación de cuenta Connect y cancelación de cargos (RF-48).
- `POST /api/stripe/donations`: Creación de PaymentIntent para donación única o post-adopción (RF-49, RF-51).
- `POST /api/stripe/sponsorships`: Creación de suscripción para apadrinamiento mensual (RF-50).
- `DELETE /api/stripe/sponsorships/:id`: Cancelación de apadrinamiento mensual (RF-50).
- `POST /api/stripe/webhook`: Endpoint de eventos de Stripe con validación de firma y control de idempotencia (RF-53).
- `POST /api/notifications/devices`: Registro de token FCM de Android (RF-58).
- `DELETE /api/notifications/devices`: Desactivación de token FCM al cerrar sesión (RF-58).
- `POST /api/notifications/dispatch`: Disparo manual del despachador y tareas programadas (Super Admin).
