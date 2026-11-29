# Supabase Edge Function — `subir-drive`

Crea automáticamente una carpeta en Google Drive con el formato `<Nombre Completo> - <RUT>` dentro de una carpeta padre configurada y sube el currículum del postulante dentro de ella usando Google Drive API v3 (OAuth2 Service Account JWT RS256).

## Variables de entorno (Secretos en Supabase)

Configura los siguientes secretos en tu proyecto de Supabase Edge Functions:

| Variable | Descripción |
| :--- | :--- |
| `GOOGLE_CLIENT_EMAIL` | Correo electrónico de la Service Account de Google Cloud (ej. `aquachile-drive@tu-proyecto.iam.gserviceaccount.com`). |
| `GOOGLE_PRIVATE_KEY` | Clave privada PEM completa de la Service Account (`-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n`). Los saltos de línea literales `\n` se normalizan automáticamente. |
| `GOOGLE_DRIVE_PARENT_FOLDER_ID` | ID de la carpeta padre en Google Drive donde se crearán las carpetas de cada postulante. **Importante:** la carpeta debe estar compartida con `GOOGLE_CLIENT_EMAIL` con permisos de **Editor**. |

### Configuración mediante Supabase CLI

```bash
supabase secrets set \
  GOOGLE_CLIENT_EMAIL="service-account@proyecto.iam.gserviceaccount.com" \
  GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n" \
  GOOGLE_DRIVE_PARENT_FOLDER_ID="1AbCdEfGhIjKlMnOpQrStUvWxYz"
```

### Despliegue

```bash
supabase functions deploy subir-drive --no-verify-jwt
```

> Nota: `--no-verify-jwt` permite que el portal público de postulación (`/`) invoque la función usando la `anon key` sin requerir sesión de Supabase Auth.
