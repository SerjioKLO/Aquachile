import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  calcularRangoEntrevista,
  generarUrlGoogleCalendar,
  generarContenidoIcs,
  codificarBase64Utf8
} from "../../../supabase/functions/enviar-confirmacion/services/calendarInvite.js";
import {
  enviarEmailCitacion,
  enviarEmailConfirmacion
} from "../../../supabase/functions/enviar-confirmacion/services/resendService.js";

describe("calendarInvite.js - Generación de invitación .ics y Google Calendar", () => {
  it("calcula un rango de 60 minutos desde fecha_entrevista y hora_entrevista", () => {
    const rango = calcularRangoEntrevista("2026-12-15", "09:00:00");
    expect(rango).toEqual({
      fechaInicio: "2026-12-15",
      horaInicio: "09:00",
      fechaFin: "2026-12-15",
      horaFin: "10:00",
      inicioCompacto: "20261215T090000",
      finCompacto: "20261215T100000"
    });
  });

  it("genera .ics RFC 5545 con saltos CRLF (\\r\\n) y soporte Base64 UTF-8 para tildes y ñ", () => {
    const ics = generarContenidoIcs({
      fechaEntrevista: "2026-12-15",
      horaEntrevista: "14:30",
      cargo: "Ingeniero de Diseño",
      familia: "Tecnología / IT",
      candidato: {
        nombre: "María José Peña",
        rut: "18.234.567-8",
        correo: "maria@example.com"
      },
      evaluador: {
        nombre: "Ps. Camila Rojas",
        correo: "camila@aquachile.cl"
      }
    });

    expect(ics).toContain("\r\n");
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("METHOD:REQUEST\r\n");
    expect(ics).toContain("DTSTART;TZID=America/Santiago:20261215T143000\r\n");
    expect(ics).toContain("DTEND;TZID=America/Santiago:20261215T153000\r\n");
    expect(ics).toContain("SUMMARY:Entrevista Psicolaboral AquaChile - Ingeniero de Diseño\r\n");
    expect(ics).toContain("ORGANIZER;CN=Ps. Camila Rojas:mailto:camila@aquachile.cl\r\n");

    const b64 = codificarBase64Utf8(ics);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const decodificado = new TextDecoder().decode(bytes);
    expect(decodificado).toContain("María José Peña");
    expect(decodificado).toContain("Ingeniero de Diseño");
  });

  it("genera URL dinámica de Google Calendar sin correos personales hardcodeados", () => {
    const url = generarUrlGoogleCalendar({
      fechaEntrevista: "2026-12-15",
      horaEntrevista: "15:30",
      cargo: "Supervisor de Planta",
      candidatoNombre: "Juan Pérez",
      candidatoRut: "12.345.678-9",
      evaluadorNombre: "Ps. Andrés Miranda",
      familia: "Operaciones / Producción"
    });

    expect(url).toContain("https://calendar.google.com/calendar/render?");
    expect(url).toContain("action=TEMPLATE");
    expect(url).toContain("dates=20261215T153000%2F20261215T163000");
    expect(url).toContain("ctz=America%2FSantiago");
  });
});

describe("enviar-confirmacion/resendService.js - Envío dual independiente vía fetch Resend", () => {
  const originalDeno = globalThis.Deno;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.Deno = originalDeno;
    globalThis.fetch = originalFetch;
  });

  it("envía 2 correos independientes en Modo Sandbox (resend.dev) con avisos y adjunto .ics", async () => {
    globalThis.Deno = {
      env: {
        get: (key) => {
          if (key === "RESEND_API_KEY") return "re_test_key";
          if (key === "RESEND_FROM") return "AquaChile <onboarding@resend.dev>";
          if (key === "RESEND_SANDBOX_EMAIL") return "sesesergio.2003@gmail.com";
          return undefined;
        }
      }
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "email_cand_123" })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "email_eval_456" })
      });
    globalThis.fetch = fetchMock;

    const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const res = await enviarEmailCitacion({
      nombre: "María José Peña",
      rut: "18.234.567-8",
      correo: "maria@candidato.cl",
      telefono: "+56 9 1111 1111",
      cargo: "Supervisor de Planta",
      familia: "Operaciones / Producción",
      fechaEntrevista: "2026-12-20",
      horaEntrevista: "09:00",
      psicologo: "Ps. Camila Rojas",
      evaluadorCorreo: "camila@aquachile.cl"
    });

    expect(res.ok).toBe(true);
    expect(res.data).toEqual({
      id: "email_cand_123",
      idCandidato: "email_cand_123",
      idEvaluador: "email_eval_456"
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Correo 1: Candidato en Sandbox
    const [url1, opts1] = fetchMock.mock.calls[0];
    expect(url1).toBe("https://api.resend.com/emails");
    const body1 = JSON.parse(opts1.body);
    expect(body1.to).toEqual(["sesesergio.2003@gmail.com"]);
    expect(body1.subject).toBe(
      "Citación a Entrevista Psicolaboral AquaChile - Supervisor de Planta (2026-12-20 09:00)"
    );
    expect(body1.html).toContain("Modo Demo — Destinatario original: maria@candidato.cl");
    expect(body1.html).toContain("Agregar a Google Calendar");
    expect(body1.attachments[0].content_type).toBe(
      "text/calendar; method=REQUEST; charset=UTF-8"
    );

    // Correo 2: Evaluador en Sandbox
    const [url2, opts2] = fetchMock.mock.calls[1];
    expect(url2).toBe("https://api.resend.com/emails");
    const body2 = JSON.parse(opts2.body);
    expect(body2.to).toEqual(["sesesergio.2003@gmail.com"]);
    expect(body2.subject).toBe(
      "Nueva Entrevista Asignada: María José Peña - Supervisor de Planta (2026-12-20 09:00)"
    );
    expect(body2.html).toContain(
      "Modo Demo — Destinatario original (Evaluador): camila@aquachile.cl"
    );
    expect(body2.html).toContain("+56 9 1111 1111");
    expect(body2.attachments[0].content_type).toBe(
      "text/calendar; method=REQUEST; charset=UTF-8"
    );

    expect(consoleLogSpy).toHaveBeenCalledWith(
      "Resend correo candidato enviado, id:",
      "email_cand_123"
    );
    expect(consoleLogSpy).toHaveBeenCalledWith(
      "Resend correo evaluador enviado, id:",
      "email_eval_456"
    );
  });

  it("envía directamente al candidato y al evaluador cuando el remitente no usa resend.dev", async () => {
    globalThis.Deno = {
      env: {
        get: (key) => {
          if (key === "RESEND_API_KEY") return "re_prod_key";
          if (key === "RESEND_FROM") return "Selección AquaChile <seleccion@aquachile.cl>";
          return undefined;
        }
      }
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "prod_1" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "prod_2" }) });
    globalThis.fetch = fetchMock;

    await enviarEmailCitacion({
      nombre: "Juan Pérez",
      rut: "12.345.678-9",
      correo: "juan@correo.cl",
      cargo: "Analista TI",
      familia: "Tecnología / IT",
      fechaEntrevista: "2026-12-21",
      horaEntrevista: "11:00",
      psicologo: "Ps. Andrés Miranda",
      evaluadorCorreo: "andres@aquachile.cl"
    });

    const body1 = JSON.parse(fetchMock.mock.calls[0][1].body);
    const body2 = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body1.to).toEqual(["juan@correo.cl"]);
    expect(body1.html).not.toContain("Modo Demo");
    expect(body2.to).toEqual(["andres@aquachile.cl"]);
    expect(body2.html).not.toContain("Modo Demo");
  });

  it("mantiene intacto el flujo de correo de bienvenida sin fecha_entrevista", async () => {
    globalThis.Deno = {
      env: {
        get: (key) => {
          if (key === "RESEND_API_KEY") return "re_test_key";
          return undefined;
        }
      }
    };

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: "welcome_1" })
    });
    globalThis.fetch = fetchMock;

    const res = await enviarEmailConfirmacion({
      nombre: "Camila Soto",
      rut: "19.111.222-3",
      cargo: "Analista Contable",
      familia: "Finanzas y Administración",
      correo: "camila.soto@correo.cl",
      fecha: "11-12-2026"
    });

    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.to).toEqual(["camila.soto@correo.cl"]);
    expect(body.subject).toBe("Confirmación de postulación — AquaChile");
    expect(body.attachments).toBeUndefined();
  });
});
