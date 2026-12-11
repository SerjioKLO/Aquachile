import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { DataProvider, useDatos } from "../data-context";
import { supabase } from "@/lib/supabase";
import { api } from "@/services/api";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    functions: {
      invoke: vi.fn().mockResolvedValue({ data: { ok: true }, error: null }),
    },
    from: vi.fn().mockReturnValue({
      select: () => ({
        order: vi.fn().mockResolvedValue({ data: null, error: new Error("offline") }),
        ilike: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
      insert: () => ({
        select: () => ({
          single: vi.fn().mockResolvedValue({ data: { id: 101 }, error: null }),
        }),
      }),
      update: () => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
      upsert: () => vi.fn().mockResolvedValue({ error: null }),
      delete: () => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    }),
  },
}));

vi.mock("@/lib/supabase-db", () => ({
  cargarCatalogoSupabase: vi.fn().mockResolvedValue({
    cargos: [],
    familias: ["Operaciones / Producción"],
    cargosPorFamilia: {},
  }),
  cargarEvaluadoresSupabase: vi.fn().mockResolvedValue([]),
  resolverCargoParaCandidato: vi.fn().mockResolvedValue({
    familia_id: 1,
    cargo_id: null,
    cargo_personalizado: "Operador Logístico",
  }),
  eliminarArchivosCurriculum: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock("@/services/api", () => ({
  api: {
    verificarConexion: vi.fn().mockResolvedValue(false),
    candidatos: {
      listar: vi.fn(),
      crear: vi.fn(),
      actualizar: vi.fn(),
      eliminar: vi.fn(),
    },
    solicitudes: {
      listar: vi.fn(),
      crear: vi.fn(),
      cambiarEstado: vi.fn(),
      guardarEvaluacion: vi.fn(),
    },
    catalogos: {
      obtener: vi.fn(),
    },
  },
  toFrontendCandidato: vi.fn(),
  toFrontendSolicitud: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("data-context.jsx - DataProvider y useDatos", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("debe inicializarse con arrays vacíos para candidatos y solicitudes si no hay storage", () => {
    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });
    expect(result.current.candidatos).toEqual([]);
    expect(result.current.solicitudes).toEqual([]);
    expect(result.current.cargos.length).toBeGreaterThan(0);
    expect(result.current.familias.length).toBeGreaterThan(0);
  });

  it("guardarEvaluacion() debe enviar citación vía enviar-confirmacion con fecha_entrevista y hora_entrevista", async () => {
    localStorage.setItem(
      "aquachile_solicitudes_v4",
      JSON.stringify([
        {
          id: "s10",
          candidatoId: "c1",
          cargo: "Analista de Datos",
          psicologo: "Ps. Andrés Miranda",
          psicologoCorreo: "andres@example.com",
          evaluacion: {},
        },
      ])
    );
    localStorage.setItem(
      "aquachile_candidatos_v4",
      JSON.stringify([
        {
          id: "c1",
          nombre: "Candidato de prueba",
          rut: "18.234.567-8",
          correo: "candidato@example.com",
        },
      ])
    );

    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });

    await act(async () => {
      await result.current.guardarEvaluacion("s10", {
        fechaEntrevista: "2026-12-10",
        horaEntrevista: "09:00",
        conclusiones: "",
        dictamen: "",
      });
    });

    expect(result.current.solicitudes[0].fecha_entrevista).toBe("2026-12-10");
    expect(result.current.solicitudes[0].hora_entrevista).toBe("09:00");

    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      "enviar-confirmacion",
      {
        body: expect.objectContaining({
          tipo: "citacion",
          fecha_entrevista: "2026-12-10",
          hora_entrevista: "09:00",
          cargo: "Analista de Datos",
          candidato: expect.objectContaining({
            nombre: "Candidato de prueba",
            correo: "candidato@example.com",
          }),
          evaluador: expect.objectContaining({
            nombre: "Ps. Andrés Miranda",
            correo: "andres@example.com",
          }),
        }),
      }
    );
  });

  it("guardarEvaluacion() debe limpiar fecha_entrevista y hora_entrevista cuando se quitan", async () => {
    localStorage.setItem(
      "aquachile_solicitudes_v4",
      JSON.stringify([
        {
          id: "s10",
          candidatoId: "c1",
          psicologo: "Ps. Andrés Miranda",
          fecha_entrevista: "2026-12-10",
          hora_entrevista: "09:00",
          evaluacion: {
            fechaEntrevista: "2026-12-10",
            horaEntrevista: "09:00",
          },
        },
      ])
    );

    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });

    await act(async () => {
      await result.current.guardarEvaluacion("s10", {
        fechaEntrevista: "",
        horaEntrevista: "",
        conclusiones: "",
        dictamen: "",
      });
    });

    expect(result.current.solicitudes[0].fecha_entrevista).toBe("");
    expect(result.current.solicitudes[0].hora_entrevista).toBe("");
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it("guardarCandidato() debe agregar un nuevo candidato a la lista y persistir en localStorage", async () => {
    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });

    const nuevo = {
      nombre: "Carlos Alvarado",
      rut: "15.432.123-4",
      correo: "carlos@aquachile.cl",
      telefono: "+56 9 1234 5678",
      cargo: "Operador Logístico",
      familia: "Operaciones / Producción",
    };

    await act(async () => {
      await result.current.guardarCandidato(nuevo);
    });

    expect(result.current.candidatos.length).toBe(1);
    expect(result.current.candidatos[0].nombre).toBe("Carlos Alvarado");
    expect(result.current.candidatos[0].rut).toBe("15.432.123-4");

    const guardadoStorage = JSON.parse(localStorage.getItem("aquachile_candidatos_v4"));
    expect(guardadoStorage.length).toBe(1);
    expect(guardadoStorage[0].nombre).toBe("Carlos Alvarado");
  });

  it("eliminarCandidato() debe remover el candidato de la lista y limpiar su CV de Storage", async () => {
    const { eliminarArchivosCurriculum } = await import("@/lib/supabase-db");
    localStorage.setItem(
      "aquachile_candidatos_v4",
      JSON.stringify([{ id: "c1", nombre: "Juan", rut: "11.111.111-1", curriculum_path: "111111111/cv.pdf" }])
    );

    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });
    expect(result.current.candidatos.length).toBe(1);

    await act(async () => {
      await result.current.eliminarCandidato("c1");
    });

    expect(result.current.candidatos.length).toBe(0);
    expect(eliminarArchivosCurriculum).toHaveBeenCalledWith(["111111111/cv.pdf"]);
  });

  it("debe preservar curriculum_path y curriculum_nombre de forma persistente tras recarga", async () => {
    localStorage.setItem(
      "aquachile_candidatos_v4",
      JSON.stringify([
        {
          id: "c10",
          nombre: "Francisca Silva",
          rut: "18.234.567-8",
          curriculum_path: "182345678/cv.pdf",
          curriculum_nombre: "CV_Francisca.pdf",
        },
      ])
    );

    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });
    expect(result.current.candidatos[0].curriculum_path).toBe("182345678/cv.pdf");
    expect(result.current.candidatos[0].curriculum_nombre).toBe("CV_Francisca.pdf");
  });

  it("crearSolicitud() debe generar una nueva solicitud con estado 'Pendiente'", async () => {
    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });

    await act(async () => {
      await result.current.crearSolicitud({
        candidatoId: "c1",
        cargo: "Supervisor",
        familia: "Operaciones / Producción",
        psicologo: "Ps. Andrés Miranda",
        prioridad: "Alta",
        fechaSolicitud: "2026-11-02",
      });
    });

    expect(result.current.solicitudes.length).toBe(1);
    expect(result.current.solicitudes[0].prioridad).toBe("Alta");
    expect(result.current.solicitudes[0].estado).toBe("Pendiente");
  });

  it("cambiarEstado() debe actualizar el estado de la solicitud", async () => {
    localStorage.setItem(
      "aquachile_solicitudes_v4",
      JSON.stringify([{ id: "s1", estado: "Pendiente" }])
    );

    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });
    expect(result.current.solicitudes[0].estado).toBe("Pendiente");

    await act(async () => {
      await result.current.cambiarEstado("s1", "En proceso");
    });

    expect(result.current.solicitudes[0].estado).toBe("En proceso");
  });

  it("restablecerDatosPrueba() debe reiniciar el estado a valores por defecto", () => {
    localStorage.setItem(
      "aquachile_candidatos_v4",
      JSON.stringify([{ id: "c1", nombre: "Candidato Temp" }])
    );

    const { result } = renderHook(() => useDatos(), { wrapper: DataProvider });
    expect(result.current.candidatos.length).toBe(1);

    act(() => {
      result.current.restablecerDatosPrueba();
    });

    expect(result.current.candidatos).toEqual([]);
    expect(result.current.solicitudes).toEqual([]);
  });
});
