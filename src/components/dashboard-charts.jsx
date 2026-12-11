import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { PieChart as PieChartIcon, BarChart3 } from "lucide-react";

const ESTADOS_CONFIG = [
  { key: "Pendiente", name: "Pendiente", color: "#f59e0b" },
  { key: "En proceso", name: "En proceso", color: "#0ea5e9" },
  { key: "Completada", name: "Completada", color: "#10b981" },
  { key: "Cancelada", name: "Cancelada", color: "#f43f5e" },
];

const BAR_COLOR = "#0284c7";

/**
 * Extrae el nombre de la familia de cargo desde una solicitud,
 * usando "Sin área asignada" como fallback cuando no tiene área.
 */
function obtenerFamiliaSolicitud(solicitud) {
  const raw =
    (typeof solicitud?.familia_cargo === "string"
      ? solicitud.familia_cargo
      : solicitud?.familia_cargo?.nombre) || solicitud?.familia;
  const limpia = typeof raw === "string" ? raw.trim() : "";
  if (!limpia || limpia.toLowerCase() === "sin familia") {
    return "Sin área asignada";
  }
  return limpia;
}

function acortarEtiqueta(texto, max = 14) {
  if (!texto || texto.length <= max) return texto;
  return `${texto.slice(0, max - 1)}…`;
}

function EstadoTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <div className="flex items-center gap-2 font-semibold text-slate-900">
        <span
          className="size-2 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
          aria-hidden="true"
        />
        <span>{item.name}</span>
      </div>
      <p className="mt-1 text-slate-600 tabular-nums">
        Cantidad: <strong className="text-slate-900">{item.value}</strong> ({item.porcentaje}%)
      </p>
    </div>
  );
}

function FamiliaTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-900">{item.familia}</p>
      <p className="mt-1 text-slate-600 tabular-nums">
        Solicitudes: <strong className="text-slate-900">{item.cantidad}</strong>
      </p>
    </div>
  );
}

/**
 * Grilla responsiva con dos gráficos ejecutivos para el panel:
 * 1. Gráfico de dona de distribución de solicitudes por estado.
 * 2. Gráfico de barras de solicitudes agrupadas por familia de cargo.
 */
export function DashboardCharts({ solicitudes = [] }) {
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    setMontado(true);
  }, []);

  const totalSolicitudes = solicitudes.length;

  const datosEstados = useMemo(() => {
    const conteos = {
      Pendiente: 0,
      "En proceso": 0,
      Completada: 0,
      Cancelada: 0,
    };

    solicitudes.forEach((s) => {
      if (s.estado === "Pendiente") conteos.Pendiente += 1;
      else if (s.estado === "En proceso") conteos["En proceso"] += 1;
      else if (s.estado === "Completada" || s.estado === "Finalizada") conteos.Completada += 1;
      else if (s.estado === "Cancelada") conteos.Cancelada += 1;
    });

    return ESTADOS_CONFIG.map((cfg) => {
      const value = conteos[cfg.key];
      const porcentaje =
        totalSolicitudes > 0 ? Number(((value / totalSolicitudes) * 100).toFixed(1)) : 0;
      return {
        ...cfg,
        value,
        porcentaje,
      };
    });
  }, [solicitudes, totalSolicitudes]);

  const datosEstadosActivos = useMemo(
    () => datosEstados.filter((d) => d.value > 0),
    [datosEstados],
  );

  const datosFamilias = useMemo(() => {
    const mapa = new Map();
    solicitudes.forEach((s) => {
      const area = obtenerFamiliaSolicitud(s);
      mapa.set(area, (mapa.get(area) || 0) + 1);
    });

    return Array.from(mapa.entries())
      .map(([familia, cantidad]) => ({ familia, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad || a.familia.localeCompare(b.familia, "es"));
  }, [solicitudes]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Gráfico 1: Distribución de Solicitudes por Estado (Donut) */}
      <figure
        aria-labelledby="titulo-distribucion-estado"
        className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex flex-col"
      >
        <div className="mb-4">
          <h2 id="titulo-distribucion-estado" className="text-sm font-semibold text-slate-900">
            Distribución por estado
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Proporción actual del flujo de evaluaciones
          </p>
        </div>

        {totalSolicitudes === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center min-h-[260px] text-center px-4">
            <div className="size-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <PieChartIcon className="size-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-slate-700">Sin solicitudes registradas</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              Cuando existan solicitudes en el flujo, aquí verás su distribución porcentual por
              estado.
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col justify-between">
            <div className="relative h-56 w-full">
              {montado ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={datosEstadosActivos}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={88}
                      paddingAngle={datosEstadosActivos.length > 1 ? 3 : 0}
                      strokeWidth={0}
                    >
                      {datosEstadosActivos.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<EstadoTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full" aria-hidden="true" />
              )}

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span
                  data-testid="donut-total"
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 tabular-nums"
                >
                  {totalSolicitudes}
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  {totalSolicitudes === 1 ? "Solicitud" : "Solicitudes"}
                </span>
              </div>
            </div>

            <figcaption className="mt-4 grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
              {datosEstados.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-lg bg-slate-50/80 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <span className="text-slate-700 truncate">{item.name}</span>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums ml-2 shrink-0">
                    {item.value}{" "}
                    <span className="font-normal text-slate-500">({item.porcentaje}%)</span>
                  </span>
                </div>
              ))}
            </figcaption>
          </div>
        )}
      </figure>

      {/* Gráfico 2: Solicitudes por Familia de Cargo (Barras) */}
      <figure
        aria-labelledby="titulo-evaluaciones-familia"
        className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex flex-col"
      >
        <div className="mb-4">
          <h2 id="titulo-evaluaciones-familia" className="text-sm font-semibold text-slate-900">
            Evaluaciones por área / familia
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Demanda de selección según familia de cargo
          </p>
        </div>

        {datosFamilias.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center min-h-[260px] text-center px-4">
            <div className="size-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <BarChart3 className="size-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-slate-700">Sin evaluaciones por área</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              Al registrar solicitudes asociadas a cargos, verás la demanda agrupada por familia.
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col justify-between">
            <div className="h-64 w-full">
              {montado ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={datosFamilias}
                    margin={{ top: 8, right: 8, left: -12, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="familia"
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      tick={{ fill: "#64748b", fontSize: 11 }}
                      tickFormatter={(val) => acortarEtiqueta(val, 14)}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#64748b", fontSize: 11 }}
                    />
                    <Tooltip cursor={{ fill: "#f1f5f9" }} content={<FamiliaTooltip />} />
                    <Bar
                      dataKey="cantidad"
                      name="Solicitudes"
                      fill={BAR_COLOR}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={48}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full" aria-hidden="true" />
              )}
            </div>

            <figcaption className="sr-only">
              <table>
                <caption>Solicitudes por familia de cargo</caption>
                <thead>
                  <tr>
                    <th scope="col">Área / Familia</th>
                    <th scope="col">Cantidad</th>
                  </tr>
                </thead>
                <tbody>
                  {datosFamilias.map((item) => (
                    <tr key={item.familia}>
                      <td>{item.familia}</td>
                      <td>{item.cantidad}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </figcaption>
          </div>
        )}
      </figure>
    </div>
  );
}
