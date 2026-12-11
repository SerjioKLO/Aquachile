import {
  getTemplateConfirmacion,
  getTemplateCitacionEntrevista,
  getTemplateNotificacionEvaluador
} from "../templates/index.js";
import {
  codificarBase64Utf8,
  generarContenidoIcs,
  generarUrlGoogleCalendar
} from "./calendarInvite.js";

const RESEND_API_URL = "https://api.resend.com/emails";

function obtenerConfigResend() {
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const remitente = Deno.env.get("RESEND_FROM") || "AquaChile <onboarding@resend.dev>";
  const sandboxEmail = Deno.env.get("RESEND_SANDBOX_EMAIL") || "sesesergio.2003@gmail.com";
  const usaSandbox = remitente.toLowerCase().includes("resend.dev");
  return { resendApiKey, remitente, sandboxEmail, usaSandbox };
}

async function enviarViaResendApi(payload, resendApiKey) {
  const response = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detalle = data?.message || data?.error || response.statusText || "Error Resend";
    return { ok: false, error: detalle, data };
  }

  return { ok: true, data };
}

/**
 * Envío de correo de bienvenida/confirmación cuando se registra un candidato nuevo (sin fecha_entrevista).
 */
export async function enviarEmailConfirmacion({ nombre, rut, cargo, familia, correo, fecha }) {
  const { resendApiKey, remitente } = obtenerConfigResend();
  if (!resendApiKey) {
    throw new Error("No se encuentra configurada la variable de entorno RESEND_API_KEY");
  }

  const html = getTemplateConfirmacion({
    nombre,
    rut,
    cargo,
    familia,
    correo,
    fecha
  });

  const resultado = await enviarViaResendApi(
    {
      from: remitente,
      to: [correo],
      subject: `Confirmación de postulación — AquaChile`,
      html
    },
    resendApiKey
  );

  if (!resultado.ok) {
    console.error("Error al enviar correo de confirmación con Resend:", resultado.error);
    return { ok: false, error: resultado.error };
  }

  console.log("Resend correo bienvenida enviado, id:", resultado.data?.id);
  return { ok: true, data: resultado.data };
}

/**
 * Envía dos correos electrónicos independientes vía Resend (uno al candidato y otro al evaluador)
 * con invitación .ics (METHOD:REQUEST) en Base64 y botón dinámico de Google Calendar.
 */
export async function enviarEmailCitacion({
  nombre,
  rut,
  correo,
  telefono = "",
  cargo,
  familia,
  fechaEntrevista,
  horaEntrevista,
  psicologo,
  evaluadorCorreo = ""
}) {
  const { resendApiKey, remitente, sandboxEmail, usaSandbox } = obtenerConfigResend();
  if (!resendApiKey) {
    throw new Error("No se encuentra configurada la variable de entorno RESEND_API_KEY");
  }

  const candidatoNombre = String(nombre || "Candidato").trim();
  const candidatoCorreo = typeof correo === "string" ? correo.trim() : "";
  const evalCorreo = typeof evaluadorCorreo === "string" ? evaluadorCorreo.trim() : "";
  const evaluadorNombre = String(psicologo || "Equipo de Selección AquaChile").trim();
  const cargoTexto = String(cargo || "Postulación AquaChile").trim();
  const horaCorta = String(horaEntrevista || "").trim().slice(0, 5);
  const fechaHoraSubj = horaCorta ? `${fechaEntrevista} ${horaCorta}` : fechaEntrevista;

  if (!usaSandbox && !candidatoCorreo && !evalCorreo) {
    return { ok: false, error: "No se proporcionó un correo destinatario válido." };
  }

  const googleCalendarUrl = generarUrlGoogleCalendar({
    fechaEntrevista,
    horaEntrevista,
    cargo: cargoTexto,
    candidatoNombre,
    candidatoRut: rut,
    evaluadorNombre,
    familia
  });

  const icsContenido = generarContenidoIcs({
    fechaEntrevista,
    horaEntrevista,
    cargo: cargoTexto,
    familia,
    candidato: { nombre: candidatoNombre, rut, correo: candidatoCorreo },
    evaluador: { nombre: evaluadorNombre, correo: evalCorreo }
  });

  const adjuntos = icsContenido
    ? [
        {
          filename: "invitacion-entrevista.ics",
          content: codificarBase64Utf8(icsContenido),
          content_type: "text/calendar; method=REQUEST; charset=UTF-8"
        }
      ]
    : [];

  let idCandidato = null;
  let idEvaluador = null;
  const errores = [];

  // 1. Correo para el Candidato
  const destinoCandidato = usaSandbox ? sandboxEmail : candidatoCorreo;
  if (destinoCandidato) {
    const htmlCandidato = getTemplateCitacionEntrevista({
      nombre: candidatoNombre,
      rut: rut || "",
      cargo: cargoTexto,
      familia,
      fechaEntrevista,
      horaEntrevista: horaCorta,
      psicologo: evaluadorNombre,
      googleCalendarUrl,
      modoDemoBanner: usaSandbox
        ? `Modo Demo — Destinatario original: ${candidatoCorreo || "No especificado"}`
        : ""
    });

    const payloadCandidato = {
      from: remitente,
      to: [destinoCandidato],
      subject: `Citación a Entrevista Psicolaboral AquaChile - ${cargoTexto} (${fechaHoraSubj})`,
      html: htmlCandidato,
      ...(adjuntos.length > 0 ? { attachments: adjuntos } : {})
    };

    const resCandidato = await enviarViaResendApi(payloadCandidato, resendApiKey);
    if (resCandidato.ok) {
      idCandidato = resCandidato.data?.id || null;
      console.log("Resend correo candidato enviado, id:", idCandidato);
    } else {
      console.error("Error al enviar correo al candidato con Resend:", resCandidato.error);
      errores.push(`Candidato: ${resCandidato.error}`);
    }
  }

  // 2. Correo de Agenda para el Evaluador
  const destinoEvaluador = usaSandbox ? sandboxEmail : evalCorreo;
  if (destinoEvaluador) {
    const htmlEvaluador = getTemplateNotificacionEvaluador({
      evaluadorNombre,
      candidatoNombre,
      candidatoRut: rut || "",
      candidatoCorreo,
      candidatoTelefono: telefono || "",
      cargo: cargoTexto,
      familia,
      fechaEntrevista,
      horaEntrevista: horaCorta,
      googleCalendarUrl,
      modoDemoBanner: usaSandbox
        ? `Modo Demo — Destinatario original (Evaluador): ${evalCorreo || "No especificado"}`
        : ""
    });

    const payloadEvaluador = {
      from: remitente,
      to: [destinoEvaluador],
      subject: `Nueva Entrevista Asignada: ${candidatoNombre} - ${cargoTexto} (${fechaHoraSubj})`,
      html: htmlEvaluador,
      ...(adjuntos.length > 0 ? { attachments: adjuntos } : {})
    };

    const resEvaluador = await enviarViaResendApi(payloadEvaluador, resendApiKey);
    if (resEvaluador.ok) {
      idEvaluador = resEvaluador.data?.id || null;
      console.log("Resend correo evaluador enviado, id:", idEvaluador);
    } else {
      console.error("Error al enviar correo al evaluador con Resend:", resEvaluador.error);
      errores.push(`Evaluador: ${resEvaluador.error}`);
    }
  }

  if (errores.length > 0 && !idCandidato && !idEvaluador) {
    return { ok: false, error: errores.join(" | ") };
  }

  return {
    ok: true,
    data: {
      id: idCandidato || idEvaluador,
      idCandidato,
      idEvaluador,
      ...(errores.length > 0 ? { advertencias: errores } : {})
    }
  };
}
