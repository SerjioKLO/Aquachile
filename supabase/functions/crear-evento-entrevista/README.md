# Supabase Edge Function — `crear-evento-entrevista`

Crea o actualiza una invitación en el calendario de la cuenta Gmail organizadora y la envía al evaluador asignado. La duración es de 60 minutos y la zona horaria es `America/Santiago`.

El evento usa un identificador determinista derivado de la solicitud, por lo que guardar nuevamente o cambiar la hora actualiza la invitación existente en vez de crear otra.
Si se elimina la fecha o la hora, la función cancela la invitación y notifica el cambio a sus asistentes.

## Secretos requeridos

Configurar en **Supabase Dashboard → Edge Functions → Secrets**:

| Secreto                         | Valor                     |
| ------------------------------- | ------------------------- |
| `GOOGLE_CALENDAR_CLIENT_ID`     | ID de cliente OAuth       |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | Secreto del cliente OAuth |
| `GOOGLE_CALENDAR_REFRESH_TOKEN` | Token de renovación OAuth |

## Base de datos

Aplicar `supabase/migrations/20261130230000_add_hora_entrevista.sql` en SQL Editor para agregar la columna `hora_entrevista` a `resultado_evaluacion`.

## Despliegue

```bash
supabase functions deploy crear-evento-entrevista
```

La app envía invitaciones al correo del evaluador. En cuentas Gmail personales, la persona invitada puede tener que aceptar el evento; los avisos previos dependen de la configuración de su Google Calendar. Esta integración es para demostración con datos ficticios: la autenticación actual de la app no debe considerarse adecuada para producción.
