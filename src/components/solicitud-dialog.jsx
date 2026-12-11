import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { HorarioSelector } from "@/components/horario-selector";
import { PSICOLOGOS } from "@/lib/domain";
import { useDatos } from "@/context/data-context";
import { enviarCitacionEntrevista } from "@/services/resendService";
import { toast } from "sonner";

const hoyISO = () => new Date().toISOString().slice(0, 10);

export function SolicitudDialog({ open, onOpenChange, candidatoInicialId = "" }) {
  const {
    candidatos,
    solicitudes = [],
    crearSolicitud,
    psicologos: listaPsicologos,
    evaluadores = []
  } = useDatos();

  const psicologosDisponibles = useMemo(
    () => (listaPsicologos?.length ? listaPsicologos : PSICOLOGOS),
    [listaPsicologos]
  );

  const [candidatoId, setCandidatoId] = useState("");
  const [cargo, setCargo] = useState("");
  const [psicologo, setPsicologo] = useState(psicologosDisponibles[0] || PSICOLOGOS[0]);
  const [prioridad, setPrioridad] = useState("Media");
  const [fecha, setFecha] = useState(() => hoyISO());
  const [horaEntrevista, setHoraEntrevista] = useState("");
  const [errores, setErrores] = useState({});

  useEffect(() => {
    if (!open) return;
    const cid = candidatoInicialId || "";
    setCandidatoId(cid);
    const cand = candidatos.find((c) => c.id === cid);
    setCargo(cand?.cargo || "");
    setPsicologo(psicologosDisponibles[0] || PSICOLOGOS[0]);
    setPrioridad("Media");
    setFecha(hoyISO());
    setHoraEntrevista("");
    setErrores({});
  }, [open, psicologosDisponibles, candidatoInicialId, candidatos]);

  const candidato = candidatos.find((c) => c.id === candidatoId);

  const evaluadorSeleccionado = useMemo(
    () =>
      evaluadores.find(
        (e) => e.nombre?.trim().toLowerCase() === String(psicologo || "").trim().toLowerCase()
      ) || null,
    [evaluadores, psicologo]
  );

  async function enviar(ev) {
    ev.preventDefault();
    const e = {};
    if (!candidatoId) e["candidato"] = "Seleccione un candidato.";
    if (!fecha) e["fecha"] = "Indique la fecha de la entrevista.";
    if (!horaEntrevista) e["hora"] = "Seleccione un bloque horario disponible.";
    setErrores(e);
    if (Object.keys(e).length || !candidato) return;

    const cargoFinal = cargo.trim() || candidato.cargo;
    const creada = await crearSolicitud({
      candidatoId,
      cargo: cargoFinal,
      familia: candidato.familia,
      psicologo,
      psicologoId: evaluadorSeleccionado?.id || null,
      psicologoCorreo: evaluadorSeleccionado?.correo || "",
      prioridad,
      fechaSolicitud: hoyISO(),
      fechaEntrevista: fecha,
      horaEntrevista
    });

    const evaluadorCorreo = evaluadorSeleccionado?.correo || creada?.psicologoCorreo || "";

    // Enviar citación con invitación .ics y enlace de Google Calendar vía Resend
    if (candidato.correo || evaluadorCorreo) {
      enviarCitacionEntrevista({
        nombre: candidato.nombre,
        rut: candidato.rut || "",
        correo: candidato.correo || "",
        cargo: cargoFinal,
        familia: candidato.familia,
        psicologo,
        evaluadorNombre: psicologo,
        evaluadorCorreo,
        fecha_entrevista: fecha,
        hora_entrevista: horaEntrevista,
        fechaEntrevista: fecha,
        horaEntrevista,
        candidato: {
          nombre: candidato.nombre,
          rut: candidato.rut || "",
          correo: candidato.correo || "",
          telefono: candidato.telefono || ""
        },
        evaluador: {
          nombre: psicologo,
          correo: evaluadorCorreo
        }
      });
    }

    toast.success("Solicitud de evaluación creada y citación enviada");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva solicitud de evaluación</DialogTitle>
          <DialogDescription>
            Asigne un psicólogo evaluador y seleccione fecha y bloque horario disponible.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="candidato">Candidato</Label>
            <Select value={candidatoId} onValueChange={setCandidatoId}>
              <SelectTrigger id="candidato" className="w-full">
                <SelectValue placeholder="Seleccione un candidato" />
              </SelectTrigger>
              <SelectContent>
                {candidatos.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nombre} — {c.familia}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errores["candidato"] && (
              <p className="text-xs text-destructive">{errores["candidato"]}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cargo">Cargo evaluado</Label>
              <Input
                id="cargo"
                value={cargo}
                placeholder={candidato?.cargo ?? "Cargo"}
                onChange={(e) => setCargo(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Familia de cargo</Label>
              <Input value={candidato?.familia ?? ""} readOnly placeholder="Automática" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="psicologo">Psicólogo evaluador</Label>
              <Select value={psicologo} onValueChange={setPsicologo}>
                <SelectTrigger id="psicologo" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {psicologosDisponibles.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prioridad">Prioridad</Label>
              <Select value={prioridad} onValueChange={(v) => setPrioridad(v)}>
                <SelectTrigger id="prioridad" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["Alta", "Media", "Baja"].map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fecha">Fecha de la entrevista</Label>
            <Input
              id="fecha"
              type="date"
              value={fecha}
              onChange={(e) => {
                setFecha(e.target.value);
                if (errores["fecha"]) setErrores((prev) => ({ ...prev, fecha: "" }));
              }}
            />
            {errores["fecha"] && <p className="text-xs text-destructive">{errores["fecha"]}</p>}
          </div>

          <HorarioSelector
            fechaEntrevista={fecha}
            evaluadorId={evaluadorSeleccionado?.id || null}
            evaluadorNombre={psicologo}
            solicitudes={solicitudes}
            value={horaEntrevista}
            onChange={(h) => {
              setHoraEntrevista(h);
              if (errores["hora"]) setErrores((prev) => ({ ...prev, hora: "" }));
            }}
            error={errores["hora"]}
          />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">Crear solicitud</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
