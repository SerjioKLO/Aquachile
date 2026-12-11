import { supabase } from "@/lib/supabase";

/**
 * Servicio encargado de invocar el envío de correos mediante Resend
 * a través de la Edge Function de Supabase.
 *
 * @param {Object} datos
 * @param {string} datos.nombre - Nombre del candidato
 * @param {string} datos.rut - RUT del candidato
 * @param {string} datos.cargo - Cargo postulado
 * @param {string} datos.familia - Familia del cargo
 * @param {string} datos.correo - Correo electrónico
 * @param {string} datos.fecha - Fecha legible
 * @returns {Promise<{ ok: boolean, data?: any, error?: any }>}
 */
export async function enviarConfirmacionPostulacion(datos) {
  try {
    const { data, error } = await supabase.functions.invoke("enviar-confirmacion", {
      body: datos,
    });

    if (error) {
      console.warn("Aviso al enviar confirmación con Resend:", error);
      return { ok: false, error };
    }

    return { ok: true, data };
  } catch (err) {
    console.warn("Excepción al contactar el servicio de correo:", err);
    return { ok: false, error: err };
  }
}

/**
 * Servicio encargado de invocar el envío de citación a entrevista por correo
 * junto con la invitación iCalendar (.ics) y enlace de Google Calendar.
 *
 * @param {Object} datos
 * @param {string} [datos.nombre] - Nombre del candidato
 * @param {string} [datos.rut] - RUT del candidato
 * @param {string} [datos.correo] - Correo electrónico del candidato
 * @param {string} [datos.cargo] - Cargo postulado
 * @param {string} [datos.familia] - Familia del cargo
 * @param {string} [datos.fecha_entrevista] - Fecha de la entrevista (YYYY-MM-DD)
 * @param {string} [datos.hora_entrevista] - Hora de la entrevista (HH:mm)
 * @param {string} [datos.fechaEntrevista] - Alias de fecha de entrevista
 * @param {string} [datos.horaEntrevista] - Alias de hora de entrevista
 * @param {string} [datos.psicologo] - Nombre del evaluador asignado
 * @param {Object} [datos.candidato] - Objeto candidato ({ nombre, rut, correo })
 * @param {Object} [datos.evaluador] - Objeto evaluador ({ nombre, correo })
 * @returns {Promise<{ ok: boolean, data?: any, error?: any }>}
 */
export async function enviarCitacionEntrevista(datos = {}) {
  try {
    const fechaEntrevista = datos.fecha_entrevista || datos.fechaEntrevista || "";
    const horaEntrevista = (datos.hora_entrevista || datos.horaEntrevista || "").slice(0, 5);
    const candidato = datos.candidato || {
      nombre: datos.nombre || "",
      rut: datos.rut || "",
      correo: datos.correo || "",
    };
    const evaluador = datos.evaluador || {
      nombre: datos.evaluadorNombre || datos.psicologo || "",
      correo: datos.evaluadorCorreo || "",
    };

    const { data, error } = await supabase.functions.invoke("enviar-confirmacion", {
      body: {
        tipo: "citacion",
        ...datos,
        fecha_entrevista: fechaEntrevista,
        hora_entrevista: horaEntrevista,
        fechaEntrevista,
        horaEntrevista,
        candidato,
        evaluador,
      },
    });

    if (error) {
      console.warn("Aviso al enviar citación de entrevista con Resend:", error);
      return { ok: false, error };
    }

    return { ok: true, data };
  } catch (err) {
    console.warn("Excepción al contactar el servicio de citación:", err);
    return { ok: false, error: err };
  }
}
