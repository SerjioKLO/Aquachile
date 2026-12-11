import { useEffect, useMemo, useState } from "react";
import { Clock } from "lucide-react";
import {
  BLOQUES_HORARIOS,
  normalizarHoraCorta,
  obtenerHorasOcupadasLocal
} from "@/lib/domain";
import { obtenerHorasOcupadasSupabase } from "@/lib/supabase-db";
import { cn } from "@/lib/utils";

/**
 * Grilla visual de bloques horarios de atención ("09:00" a "17:30") con
 * detección en tiempo real de horas ocupadas para un evaluador y fecha dados.
 */
export function HorarioSelector({
  fechaEntrevista = "",
  evaluadorId = null,
  evaluadorNombre = "",
  excluirSolicitudId = null,
  solicitudes = [],
  value = "",
  onChange,
  disabled = false,
  error = ""
}) {
  const [horasRemotas, setHorasRemotas] = useState([]);
  const [cargando, setCargando] = useState(false);

  const valorNormalizado = normalizarHoraCorta(value);

  const horasLocales = useMemo(
    () =>
      obtenerHorasOcupadasLocal(solicitudes, {
        fechaEntrevista,
        evaluadorId,
        evaluadorNombre,
        excluirSolicitudId
      }),
    [solicitudes, fechaEntrevista, evaluadorId, evaluadorNombre, excluirSolicitudId]
  );

  useEffect(() => {
    let cancelado = false;

    if (!fechaEntrevista || (!evaluadorId && !evaluadorNombre)) {
      setHorasRemotas([]);
      setCargando(false);
      return;
    }

    if (typeof obtenerHorasOcupadasSupabase !== "function") {
      setHorasRemotas([]);
      return;
    }

    setCargando(true);
    obtenerHorasOcupadasSupabase({
      evaluadorId,
      evaluadorNombre,
      fechaEntrevista,
      excluirSolicitudId
    })
      .then((lista) => {
        if (!cancelado) {
          setHorasRemotas(Array.isArray(lista) ? lista : []);
        }
      })
      .catch(() => {
        if (!cancelado) setHorasRemotas([]);
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [fechaEntrevista, evaluadorId, evaluadorNombre, excluirSolicitudId]);

  const horasOcupadas = useMemo(() => {
    const combinadas = new Set(horasLocales);
    for (const h of horasRemotas) {
      const corta = normalizarHoraCorta(h);
      if (corta) combinadas.add(corta);
    }
    return combinadas;
  }, [horasLocales, horasRemotas]);

  // Si cambia fecha o evaluador y la hora seleccionada quedó ocupada, limpiar automáticamente
  useEffect(() => {
    if (valorNormalizado && horasOcupadas.has(valorNormalizado)) {
      onChange?.("");
    }
  }, [valorNormalizado, horasOcupadas, onChange]);

  return (
    <fieldset className="space-y-2" aria-describedby={error ? "horario-error" : undefined}>
      <div className="flex items-center justify-between gap-2">
        <legend className="text-sm font-medium leading-none flex items-center gap-1.5">
          <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>Horario de entrevista</span>
        </legend>
        {cargando && (
          <span className="text-[11px] text-muted-foreground">Verificando disponibilidad…</span>
        )}
      </div>

      {!fechaEntrevista ? (
        <p className="text-xs text-muted-foreground rounded-md border border-dashed border-slate-200 px-3 py-2.5">
          Seleccione una fecha de entrevista para consultar los bloques horarios disponibles.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {BLOQUES_HORARIOS.map((bloque) => {
            const ocupado = horasOcupadas.has(bloque);
            const seleccionado = valorNormalizado === bloque && !ocupado;
            const bloqueDeshabilitado = disabled || ocupado;

            return (
              <button
                key={bloque}
                type="button"
                disabled={bloqueDeshabilitado}
                aria-pressed={seleccionado}
                aria-label={ocupado ? `${bloque} (Ocupado)` : `Seleccionar ${bloque}`}
                onClick={() => onChange?.(seleccionado ? "" : bloque)}
                className={cn(
                  "flex flex-col items-center justify-center rounded-lg border px-3 py-2 text-xs font-medium transition-colors tabular-nums",
                  ocupado
                    ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-75"
                    : seleccionado
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs cursor-pointer"
                      : "border-slate-200 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50 cursor-pointer",
                  disabled && !ocupado && "opacity-60 cursor-not-allowed"
                )}
              >
                <span className="text-sm font-semibold">{bloque}</span>
                <span
                  className={cn(
                    "text-[10px] leading-tight mt-0.5",
                    ocupado
                      ? "font-medium text-rose-600"
                      : seleccionado
                        ? "text-slate-200"
                        : "text-slate-500"
                  )}
                >
                  {ocupado ? "Ocupado" : "Disponible"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <p id="horario-error" role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
