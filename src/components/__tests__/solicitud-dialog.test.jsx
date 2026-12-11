import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SolicitudDialog } from "../solicitud-dialog";
import { useDatos } from "@/context/data-context";
import { enviarCitacionEntrevista } from "@/services/resendService";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(),
    storage: { from: vi.fn() },
    functions: { invoke: vi.fn() }
  }
}));

vi.mock("@/lib/supabase-db", () => ({
  obtenerHorasOcupadasSupabase: vi.fn().mockResolvedValue([])
}));

vi.mock("@/services/resendService", () => ({
  enviarCitacionEntrevista: vi.fn().mockResolvedValue({ ok: true })
}));

vi.mock("@/context/data-context", () => ({
  useDatos: vi.fn()
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

describe("solicitud-dialog.jsx - Diálogo de Solicitud de Evaluación y Disponibilidad Horaria", () => {
  const mockCrearSolicitud = vi.fn().mockResolvedValue({ id: "s99" });
  const mockOnOpenChange = vi.fn();
  const hoy = new Date().toISOString().slice(0, 10);

  beforeEach(() => {
    vi.clearAllMocks();
    useDatos.mockReturnValue({
      crearSolicitud: mockCrearSolicitud,
      candidatos: [
        {
          id: "c1",
          nombre: "Valentina Soto",
          rut: "18.111.222-3",
          correo: "valentina@aquachile.cl",
          cargo: "Analista Contable",
          familia: "Finanzas y Administración"
        }
      ],
      solicitudes: [],
      psicologos: ["Ps. Camila Rojas", "Ps. Andrés Miranda"],
      evaluadores: [
        { id: 10, nombre: "Ps. Camila Rojas", correo: "camila.rojas@aquachile.cl" },
        { id: 11, nombre: "Ps. Andrés Miranda", correo: "andres.miranda@aquachile.cl" }
      ]
    });
  });

  it("no se renderiza en pantalla cuando open es false", () => {
    render(<SolicitudDialog open={false} onOpenChange={mockOnOpenChange} />);
    expect(screen.queryByText("Nueva solicitud de evaluación")).not.toBeInTheDocument();
  });

  it("muestra error si se intenta enviar sin seleccionar un candidato", () => {
    render(<SolicitudDialog open={true} onOpenChange={mockOnOpenChange} />);

    const botonCrear = screen.getByRole("button", { name: /crear solicitud/i });
    fireEvent.click(botonCrear);

    expect(screen.getByText("Seleccione un candidato.")).toBeInTheDocument();
    expect(mockCrearSolicitud).not.toHaveBeenCalled();
  });

  it("permite cancelar y cerrar el modal", () => {
    render(<SolicitudDialog open={true} onOpenChange={mockOnOpenChange} />);

    const botonCancelar = screen.getByRole("button", { name: /cancelar/i });
    fireEvent.click(botonCancelar);

    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
  });

  it("deshabilita los bloques horarios ocupados para el mismo evaluador y fecha, normalizando HH:mm:ss", () => {
    useDatos.mockReturnValue({
      crearSolicitud: mockCrearSolicitud,
      candidatos: [
        {
          id: "c1",
          nombre: "Valentina Soto",
          rut: "18.111.222-3",
          correo: "valentina@aquachile.cl",
          cargo: "Analista Contable",
          familia: "Finanzas y Administración"
        }
      ],
      solicitudes: [
        {
          id: "s1",
          estado: "En proceso",
          psicologoId: 10,
          psicologo: "Ps. Camila Rojas",
          fecha_entrevista: hoy,
          hora_entrevista: "09:00:00"
        },
        {
          id: "s2",
          estado: "Pendiente",
          psicologoId: 11,
          psicologo: "Ps. Andrés Miranda",
          fecha_entrevista: hoy,
          hora_entrevista: "10:00:00"
        }
      ],
      psicologos: ["Ps. Camila Rojas", "Ps. Andrés Miranda"],
      evaluadores: [
        { id: 10, nombre: "Ps. Camila Rojas", correo: "camila.rojas@aquachile.cl" },
        { id: 11, nombre: "Ps. Andrés Miranda", correo: "andres.miranda@aquachile.cl" }
      ]
    });

    render(<SolicitudDialog open={true} onOpenChange={mockOnOpenChange} candidatoInicialId="c1" />);

    const boton0900 = screen.getByRole("button", { name: /09:00/i });
    const boton1000 = screen.getByRole("button", { name: /10:00/i });

    // 09:00 está ocupado para Ps. Camila Rojas
    expect(boton0900).toBeDisabled();
    expect(boton0900).toHaveTextContent("Ocupado");

    // 10:00 pertenece a otro evaluador (Ps. Andrés Miranda), así que sigue disponible para Camila
    expect(boton1000).not.toBeDisabled();
    expect(boton1000).toHaveTextContent("Disponible");
  });

  it("libera el bloque horario si la solicitud existente está en estado 'Cancelada'", () => {
    useDatos.mockReturnValue({
      crearSolicitud: mockCrearSolicitud,
      candidatos: [
        {
          id: "c1",
          nombre: "Valentina Soto",
          rut: "18.111.222-3",
          correo: "valentina@aquachile.cl",
          cargo: "Analista Contable",
          familia: "Finanzas y Administración"
        }
      ],
      solicitudes: [
        {
          id: "s1",
          estado: "Cancelada",
          psicologoId: 10,
          psicologo: "Ps. Camila Rojas",
          fecha_entrevista: hoy,
          hora_entrevista: "11:00:00"
        }
      ],
      psicologos: ["Ps. Camila Rojas", "Ps. Andrés Miranda"],
      evaluadores: [
        { id: 10, nombre: "Ps. Camila Rojas", correo: "camila.rojas@aquachile.cl" }
      ]
    });

    render(<SolicitudDialog open={true} onOpenChange={mockOnOpenChange} candidatoInicialId="c1" />);

    const boton1100 = screen.getByRole("button", { name: /11:00/i });
    expect(boton1100).not.toBeDisabled();
    expect(boton1100).toHaveTextContent("Disponible");
  });

  it("envía fecha_entrevista y hora_entrevista en crearSolicitud y enviarCitacionEntrevista", async () => {
    render(<SolicitudDialog open={true} onOpenChange={mockOnOpenChange} candidatoInicialId="c1" />);

    const inputFecha = screen.getByLabelText("Fecha de la entrevista");
    fireEvent.change(inputFecha, { target: { value: "2026-12-20" } });

    const boton1430 = screen.getByRole("button", { name: /Seleccionar 14:30/i });
    fireEvent.click(boton1430);

    const botonCrear = screen.getByRole("button", { name: /crear solicitud/i });
    fireEvent.click(botonCrear);

    await waitFor(() => {
      expect(mockCrearSolicitud).toHaveBeenCalledWith(
        expect.objectContaining({
          candidatoId: "c1",
          fechaEntrevista: "2026-12-20",
          horaEntrevista: "14:30"
        })
      );
      expect(enviarCitacionEntrevista).toHaveBeenCalledWith(
        expect.objectContaining({
          fecha_entrevista: "2026-12-20",
          hora_entrevista: "14:30",
          cargo: "Analista Contable",
          candidato: expect.objectContaining({
            nombre: "Valentina Soto",
            correo: "valentina@aquachile.cl"
          }),
          evaluador: expect.objectContaining({
            nombre: "Ps. Camila Rojas",
            correo: "camila.rojas@aquachile.cl"
          })
        })
      );
    });
  });
});
