import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PanelPage } from "../PanelPage";
import { useDatos } from "@/context/data-context";
import { useAuth } from "@/context/auth-context";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(),
    storage: { from: vi.fn() },
    functions: { invoke: vi.fn() },
  },
}));

vi.mock("@/context/data-context", () => ({
  useDatos: vi.fn(),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: vi.fn(),
}));

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div data-testid="responsive-container" style={{ width: 420, height: 240 }}>
        {React.isValidElement(children)
          ? React.cloneElement(children, { width: 420, height: 240 })
          : children}
      </div>
    ),
  };
});

describe("PanelPage.jsx - Dashboard, KPIs y Gráficos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({
      puede: (permiso) => permiso === "crear_solicitudes" || permiso === "editar_candidatos",
    });

    useDatos.mockReturnValue({
      candidatos: [
        { id: "c1", nombre: "Candidato Uno" },
        { id: "c2", nombre: "Candidato Dos" },
        { id: "c3", nombre: "Candidato Tres" },
      ],
      solicitudes: [
        {
          id: "s1",
          codigo: "SOL-001",
          candidatoId: "c1",
          cargo: "Supervisor",
          familia_cargo: "Operaciones / Producción",
          familia: "Operaciones / Producción",
          psicologo: "Ps. Camila",
          estado: "Pendiente",
          actualizada: "2026-11-01",
        },
        {
          id: "s2",
          codigo: "SOL-002",
          candidatoId: "c2",
          cargo: "Analista",
          familia_cargo: "Tecnología / IT",
          familia: "Tecnología / IT",
          psicologo: "Ps. Andrés",
          estado: "En proceso",
          actualizada: "2026-11-02",
        },
        {
          id: "s3",
          codigo: "SOL-003",
          candidatoId: "c3",
          cargo: "Enfermera",
          familia_cargo: "Operaciones / Producción",
          familia: "Operaciones / Producción",
          psicologo: "Ps. Camila",
          estado: "Completada",
          actualizada: "2026-11-03",
        },
        {
          id: "s4",
          codigo: "SOL-004",
          candidatoId: "c1",
          cargo: "Operario",
          psicologo: "Ps. Andrés",
          estado: "Cancelada",
          actualizada: "2026-11-04",
        },
      ],
      nombreCandidato: (id) =>
        id === "c1" ? "Candidato Uno" : id === "c2" ? "Candidato Dos" : "Candidato Tres",
    });
  });

  it("debe calcular y mostrar correctamente los KPIs de resumen con los 4 estados", () => {
    render(
      <MemoryRouter>
        <PanelPage />
      </MemoryRouter>,
    );

    // Total candidatos: 3
    const kpiTotalCandidatos = screen.getByText("Total candidatos").closest("div")?.parentElement;
    expect(kpiTotalCandidatos).toBeTruthy();
    expect(within(kpiTotalCandidatos).getByText("3")).toBeInTheDocument();

    // 4 Estados consistentes
    expect(screen.getAllByText("Pendientes")[0]).toBeInTheDocument();
    expect(screen.getAllByText("En proceso")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Completadas")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Canceladas")[0]).toBeInTheDocument();
  });

  it("debe renderizar los gráficos de distribución por estado y evaluaciones por área / familia", () => {
    render(
      <MemoryRouter>
        <PanelPage />
      </MemoryRouter>,
    );

    // Títulos y subtítulos de las 2 tarjetas de gráficos
    expect(screen.getByText("Distribución por estado")).toBeInTheDocument();
    expect(screen.getByText("Proporción actual del flujo de evaluaciones")).toBeInTheDocument();
    expect(screen.getByText("Evaluaciones por área / familia")).toBeInTheDocument();
    expect(screen.getByText("Demanda de selección según familia de cargo")).toBeInTheDocument();

    // Total centrado en el anillo del donut
    expect(screen.getByTestId("donut-total")).toHaveTextContent("4");
    expect(screen.getByText("Solicitudes")).toBeInTheDocument();

    // Leyenda con los 4 estados exactos y su desglose numérico / porcentual
    expect(screen.getAllByText("Pendiente").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("En proceso").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Completada").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Cancelada").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("(25%)")).toHaveLength(4);

    // Agrupación por familia_cargo incluyendo fallback "Sin área asignada"
    expect(screen.getAllByText("Operaciones / Producción").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Tecnología / IT").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Sin área asignada")).toBeInTheDocument();

    // Se renderizan ambos contenedores responsivos de Recharts
    expect(screen.getAllByTestId("responsive-container")).toHaveLength(2);
  });

  it("debe mostrar un estado vacío limpio cuando hay 0 solicitudes totales", () => {
    useDatos.mockReturnValue({
      candidatos: [],
      solicitudes: [],
      nombreCandidato: () => "Sin nombre",
    });

    render(
      <MemoryRouter>
        <PanelPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Sin solicitudes registradas")).toBeInTheDocument();
    expect(screen.getByText("Sin evaluaciones por área")).toBeInTheDocument();
    expect(screen.queryByTestId("donut-total")).not.toBeInTheDocument();
    expect(screen.queryByTestId("responsive-container")).not.toBeInTheDocument();
  });

  it("debe filtrar la tabla de solicitudes recientes al escribir en el buscador", () => {
    render(
      <MemoryRouter>
        <PanelPage />
      </MemoryRouter>,
    );

    const inputBusqueda = screen.getByPlaceholderText(/buscar candidato, código o cargo/i);
    fireEvent.change(inputBusqueda, { target: { value: "SOL-001" } });

    expect(screen.getByText("SOL-001")).toBeInTheDocument();
    expect(screen.queryByText("SOL-002")).not.toBeInTheDocument();
  });

  it("debe mostrar los botones de acción si el usuario posee los permisos", () => {
    render(
      <MemoryRouter>
        <PanelPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: /registrar candidato/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /nueva solicitud/i })).toBeInTheDocument();
  });
});
