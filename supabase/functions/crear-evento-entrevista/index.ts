declare const Deno: any;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const TIME_ZONE = "America/Santiago";
const INTERVIEW_DURATION_MINUTES = 60;

type EventInput = {
  solicitudId: number;
  fecha: string;
  hora: string;
  evaluadorCorreo: string;
  evaluadorNombre: string;
  candidatoNombre: string;
  cargo: string;
};

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function requiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`Falta configurar el secreto ${name} en Supabase.`);
  }
  return value;
}

function esFechaValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [year, month, day] = fecha.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function esHoraValida(hora: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora);
}

function calcularTermino(fecha: string, hora: string): { fecha: string; hora: string } {
  const [year, month, day] = fecha.split("-").map(Number);
  const [hours, minutes] = hora.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + INTERVIEW_DURATION_MINUTES;
  const daysToAdd = Math.floor(totalMinutes / (24 * 60));
  const endMinutes = totalMinutes % (24 * 60);
  const endDate = new Date(Date.UTC(year, month - 1, day + daysToAdd));

  return {
    fecha: endDate.toISOString().slice(0, 10),
    hora: `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(
      endMinutes % 60,
    ).padStart(2, "0")}`,
  };
}

function limpiarTexto(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim()
    ? value.trim().replace(/\s+/g, " ").slice(0, 200)
    : fallback;
}

function validarInput(input: unknown): EventInput {
  if (!input || typeof input !== "object") {
    throw new Error("El cuerpo de la solicitud debe ser un objeto JSON.");
  }

  const body = input as Record<string, unknown>;
  const solicitudId = Number(body.solicitudId);
  const fecha = typeof body.fecha === "string" ? body.fecha : "";
  const hora = typeof body.hora === "string" ? body.hora : "";
  const evaluadorCorreo =
    typeof body.evaluadorCorreo === "string" ? body.evaluadorCorreo.trim() : "";

  if (!Number.isSafeInteger(solicitudId) || solicitudId <= 0) {
    throw new Error("solicitudId debe ser un número entero positivo.");
  }
  if (!esFechaValida(fecha) || !esHoraValida(hora)) {
    throw new Error("Debe indicar una fecha y hora de entrevista válidas.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(evaluadorCorreo)) {
    throw new Error("El correo del evaluador no es válido.");
  }

  return {
    solicitudId,
    fecha,
    hora,
    evaluadorCorreo,
    evaluadorNombre: limpiarTexto(body.evaluadorNombre, "Evaluador"),
    candidatoNombre: limpiarTexto(body.candidatoNombre, "Candidato"),
    cargo: limpiarTexto(body.cargo, ""),
  };
}

async function obtenerAccessTokenGoogle(): Promise<string> {
  const tokenParams = new URLSearchParams({
    client_id: requiredEnv("GOOGLE_CALENDAR_CLIENT_ID"),
    client_secret: requiredEnv("GOOGLE_CALENDAR_CLIENT_SECRET"),
    refresh_token: requiredEnv("GOOGLE_CALENDAR_REFRESH_TOKEN"),
    grant_type: "refresh_token",
  });

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenParams.toString(),
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok || !payload?.access_token) {
    const detail = payload?.error_description || payload?.error || response.statusText;
    throw new Error(`Google OAuth rechazó la renovación del token (${response.status}): ${detail}`);
  }

  return payload.access_token as string;
}

async function generarIdEvento(solicitudId: number): Promise<string> {
  const input = new TextEncoder().encode(`aquachile-entrevista-${solicitudId}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function guardarEvento(
  token: string,
  eventId: string,
  evento: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  const query = "?sendUpdates=all";
  const existingUrl = `${GOOGLE_EVENTS_URL}/${eventId}${query}`;
  let response = await fetch(existingUrl, {
    method: "PATCH",
    headers,
    body: JSON.stringify(evento),
  });

  if (response.status === 404) {
    response = await fetch(`${GOOGLE_EVENTS_URL}${query}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...evento, id: eventId }),
    });

    if (response.status === 409) {
      response = await fetch(existingUrl, {
        method: "PATCH",
        headers,
        body: JSON.stringify(evento),
      });
    }
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload?.error?.message || response.statusText;
    throw new Error(`Google Calendar rechazó el evento (${response.status}): ${detail}`);
  }
  return payload;
}

async function cancelarEventoGoogle(solicitudId: number): Promise<string> {
  const eventId = await generarIdEvento(solicitudId);
  const token = await obtenerAccessTokenGoogle();
  const response = await fetch(`${GOOGLE_EVENTS_URL}/${eventId}?sendUpdates=all`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status !== 404 && !response.ok) {
    const payload = await response.json().catch(() => ({}));
    const detail = payload?.error?.message || response.statusText;
    throw new Error(`Google Calendar rechazó la cancelación (${response.status}): ${detail}`);
  }

  return eventId;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405);
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonResponse({ error: "El cuerpo de la solicitud no es JSON válido." }, 400);
  }

  const body = input && typeof input === "object" ? (input as Record<string, unknown>) : null;
  if (body?.cancelar === true) {
    const solicitudId = Number(body.solicitudId);
    if (!Number.isSafeInteger(solicitudId) || solicitudId <= 0) {
      return jsonResponse({ error: "solicitudId debe ser un número entero positivo." }, 400);
    }

    try {
      const eventId = await cancelarEventoGoogle(solicitudId);
      return jsonResponse({ ok: true, cancelado: true, eventId });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error inesperado.";
      console.error("Error al cancelar evento de entrevista:", message);
      return jsonResponse({ error: message }, 500);
    }
  }

  let eventInput: EventInput;
  try {
    eventInput = validarInput(input);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Solicitud inválida.";
    return jsonResponse({ error: message }, 400);
  }

  try {
    const end = calcularTermino(eventInput.fecha, eventInput.hora);
    const eventId = await generarIdEvento(eventInput.solicitudId);
    const accessToken = await obtenerAccessTokenGoogle();
    const event = await guardarEvento(accessToken, eventId, {
      summary: `Entrevista: ${eventInput.candidatoNombre}`,
      description: [
        `Evaluador: ${eventInput.evaluadorNombre}`,
        `Cargo: ${eventInput.cargo || "No especificado"}`,
        `Solicitud: SOL-${eventInput.solicitudId}`,
      ].join("\n"),
      start: {
        dateTime: `${eventInput.fecha}T${eventInput.hora}:00`,
        timeZone: TIME_ZONE,
      },
      end: {
        dateTime: `${end.fecha}T${end.hora}:00`,
        timeZone: TIME_ZONE,
      },
      attendees: [{ email: eventInput.evaluadorCorreo }],
      extendedProperties: {
        private: { solicitudId: String(eventInput.solicitudId) },
      },
    });

    return jsonResponse({
      ok: true,
      eventId: event.id || eventId,
      eventUrl: event.htmlLink || null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error inesperado.";
    console.error("Error al crear o actualizar evento de entrevista:", message);
    return jsonResponse({ error: message }, 500);
  }
});
