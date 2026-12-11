// Supabase Edge Function — enviar-confirmacion
// Entrypoint principal de la función HTTP

import { enviarEmailConfirmacion, enviarEmailCitacion } from "./services/resendService.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const payload = await req.json();

    const fechaEntrevista =
      payload.fecha_entrevista || payload.fechaEntrevista || payload.fecha || "";
    const horaEntrevista =
      payload.hora_entrevista || payload.horaEntrevista || payload.hora || "";

    const candidato = payload.candidato || {};
    const evaluador = payload.evaluador || {};

    const nombre = payload.nombre || candidato.nombre || "";
    const rut = payload.rut || candidato.rut || "";
    const correo = payload.correo || candidato.correo || "";
    const telefono = payload.telefono || candidato.telefono || "";
    const cargo = payload.cargo || "";
    const familia = payload.familia || "";
    const psicologo =
      payload.psicologo || payload.evaluadorNombre || evaluador.nombre || "";
    const evaluadorCorreo = payload.evaluadorCorreo || evaluador.correo || "";

    const esCitacion =
      payload.tipo === "citacion" ||
      Boolean(payload.fecha_entrevista || payload.hora_entrevista || payload.horaEntrevista);

    if (esCitacion) {
      if (!nombre) {
        return new Response(
          JSON.stringify({
            error: "Faltan campos obligatorios para la citación: nombre del candidato",
          }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
    } else if (!correo || !nombre || !rut) {
      return new Response(
        JSON.stringify({ error: "Faltan campos obligatorios: correo, nombre, rut" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const resultado = esCitacion
      ? await enviarEmailCitacion({
          nombre,
          rut,
          correo,
          telefono,
          cargo,
          familia,
          fechaEntrevista,
          horaEntrevista,
          psicologo,
          evaluadorCorreo,
        })
      : await enviarEmailConfirmacion({
          nombre,
          rut,
          cargo,
          familia,
          correo,
          fecha: payload.fecha,
        });

    if (!resultado.ok) {
      return new Response(JSON.stringify({ error: resultado.error }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        id: resultado.data?.id,
        idCandidato: resultado.data?.idCandidato ?? null,
        idEvaluador: resultado.data?.idEvaluador ?? null,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("Error inesperado en edge function:", err);
    return new Response(
      JSON.stringify({ error: "Error interno del servidor al procesar la solicitud" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
