const TIME_ZONE = "America/Santiago";
const DURACION_MINUTOS = 60;

function escaparTextoIcs(texto = "") {
  return String(texto)
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function normalizarFechaYHora(fechaEntrevista, horaEntrevista) {
  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(String(fechaEntrevista || "").trim())
    ? String(fechaEntrevista).trim()
    : "";
  const horaMatch = String(horaEntrevista || "").trim().match(/^([01]\d|2[0-3]):([0-5]\d)/);
  const horaValida = horaMatch ? `${horaMatch[1]}:${horaMatch[2]}` : "";
  return { fecha: fechaValida, hora: horaValida };
}

export function calcularRangoEntrevista(fechaEntrevista, horaEntrevista) {
  const { fecha, hora } = normalizarFechaYHora(fechaEntrevista, horaEntrevista);
  if (!fecha || !hora) return null;

  const [anio, mes, dia] = fecha.split("-").map(Number);
  const [horas, minutos] = hora.split(":").map(Number);

  const totalMinutos = horas * 60 + minutos + DURACION_MINUTOS;
  const diasExtra = Math.floor(totalMinutos / (24 * 60));
  const minutosFin = totalMinutos % (24 * 60);
  const fechaFinDate = new Date(Date.UTC(anio, mes - 1, dia + diasExtra));

  const fechaFin = fechaFinDate.toISOString().slice(0, 10);
  const horaFin = `${String(Math.floor(minutosFin / 60)).padStart(2, "0")}:${String(
    minutosFin % 60
  ).padStart(2, "0")}`;

  const inicioCompacto = `${fecha.replace(/-/g, "")}T${hora.replace(":", "")}00`;
  const finCompacto = `${fechaFin.replace(/-/g, "")}T${horaFin.replace(":", "")}00`;

  return {
    fechaInicio: fecha,
    horaInicio: hora,
    fechaFin,
    horaFin,
    inicioCompacto,
    finCompacto
  };
}

export function generarUrlGoogleCalendar({
  fechaEntrevista,
  horaEntrevista,
  cargo,
  candidatoNombre,
  candidatoRut,
  evaluadorNombre,
  familia
}) {
  const rango = calcularRangoEntrevista(fechaEntrevista, horaEntrevista);
  const titulo = cargo
    ? `Entrevista Psicolaboral AquaChile - ${cargo}`
    : "Entrevista Psicolaboral AquaChile";

  const detalles = [
    `Candidato: ${candidatoNombre || "Postulante"}${candidatoRut ? ` (${candidatoRut})` : ""}`,
    `Cargo: ${cargo || "Por definir"}`,
    `Área / Familia: ${familia || "Área General"}`,
    `Evaluador/a: ${evaluadorNombre || "Equipo de Selección AquaChile"}`,
    "Duración estimada: 60 minutos"
  ].join("\n");

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: titulo,
    details: detalles,
    ctz: TIME_ZONE
  });

  if (rango) {
    params.set("dates", `${rango.inicioCompacto}/${rango.finCompacto}`);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function generarContenidoIcs({
  fechaEntrevista,
  horaEntrevista,
  cargo,
  familia,
  candidato = {},
  evaluador = {},
  organizerEmail = "seleccion@aquachile.cl"
}) {
  const rango = calcularRangoEntrevista(fechaEntrevista, horaEntrevista);
  if (!rango) return null;

  const summary = cargo
    ? `Entrevista Psicolaboral AquaChile - ${cargo}`
    : "Entrevista Psicolaboral AquaChile";

  const description = [
    `Entrevista psicolaboral para el cargo: ${cargo || "No especificado"}`,
    `Candidato: ${candidato.nombre || "Postulante"}${candidato.rut ? ` (${candidato.rut})` : ""}`,
    `Área / Familia: ${familia || "Área General"}`,
    `Evaluador/a: ${evaluador.nombre || "Equipo de Selección AquaChile"}`
  ].join("\n");

  const dtStamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const uidBase = `${rango.inicioCompacto}-${(candidato.rut || candidato.correo || "entrevista").replace(/[^a-zA-Z0-9]/g, "")}`;
  const uid = `${uidBase}@aquachile.cl`;

  const organizerMail = evaluador.correo?.trim() || organizerEmail;
  const organizerCn = escaparTextoIcs(evaluador.nombre || "Equipo de Selección AquaChile");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AquaChile//Candidate Compass//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VTIMEZONE",
    `TZID:${TIME_ZONE}`,
    "BEGIN:STANDARD",
    "DTSTART:19700405T000000",
    "TZOFFSETFROM:-0300",
    "TZOFFSETTO:-0400",
    "TZNAME:-04",
    "END:STANDARD",
    "BEGIN:DAYLIGHT",
    "DTSTART:19700906T000000",
    "TZOFFSETFROM:-0400",
    "TZOFFSETTO:-0300",
    "TZNAME:-03",
    "END:DAYLIGHT",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=${TIME_ZONE}:${rango.inicioCompacto}`,
    `DTEND;TZID=${TIME_ZONE}:${rango.finCompacto}`,
    `SUMMARY:${escaparTextoIcs(summary)}`,
    `DESCRIPTION:${escaparTextoIcs(description)}`,
    `ORGANIZER;CN=${organizerCn}:mailto:${organizerMail}`
  ];

  if (candidato.correo?.trim()) {
    const cnCand = escaparTextoIcs(candidato.nombre || "Candidato");
    lines.push(
      `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=${cnCand}:mailto:${candidato.correo.trim()}`
    );
  }

  if (evaluador.correo?.trim()) {
    const cnEval = escaparTextoIcs(evaluador.nombre || "Evaluador");
    lines.push(
      `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE;CN=${cnEval}:mailto:${evaluador.correo.trim()}`
    );
  }

  lines.push("STATUS:CONFIRMED", "SEQUENCE:0", "END:VEVENT", "END:VCALENDAR");

  return `${lines.join("\r\n")}\r\n`;
}

export function codificarBase64Utf8(contenido) {
  const bytes = new TextEncoder().encode(contenido);
  let binario = "";
  for (const b of bytes) {
    binario += String.fromCharCode(b);
  }
  return btoa(binario);
}
