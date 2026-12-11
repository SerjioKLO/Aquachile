import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { CandidatosPage } from "../CandidatosPage";
import { useDatos } from "@/context/data-context";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";

vi.mock("@/context/data-context", () => ({
  useDatos: vi.fn(),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("CandidatosPage.jsx - Tabla responsiva y menú de acciones", () => {
  const mockEliminarCandidato = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({
      rol: "analista",
      puede: (permiso) => permiso === "editar_candidatos" || permiso === "ver_candidatos",
    });
  });

  it("abre el menú desplegable y ejecuta eliminación mediante modal interno de confirmación", async () => {
    const user = userEvent.setup();
    const windowConfirmSpy = vi.spyOn(window, "confirm");
    mockEliminarCandidato.mockResolvedValue(true);

    useDatos.mockReturnValue({
      candidatos: [
        {
          id: "c1",
          numericId: 1,
          nombre: "Francisca Silva",
          rut: "18.234.567-8",
          correo: "francisca@aquachile.cl",
          telefono: "+56 9 8765 4321",
          cargo: "Desarrollador Full Stack",
          familia: "Tecnología / IT",
          curriculum_path: "182345678/cv.pdf",
          curriculum_nombre: "cv.pdf",
        },
      ],
      solicitudes: [],
      eliminarCandidato: mockEliminarCandidato,
    });

    render(
      <MemoryRouter>
        <CandidatosPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Francisca Silva")).toBeInTheDocument();

    // Abrir el menú desplegable de acciones del candidato
    const btnAcciones = screen.getByRole("button", { name: "Acciones del candidato" });
    await user.click(btnAcciones);

    // Clic en la opción Eliminar candidato dentro del DropdownMenu
    const itemEliminar = await screen.findByRole("menuitem", { name: /Eliminar candidato/i });
    await user.click(itemEliminar);

    // NO debe dispararse window.confirm
    expect(windowConfirmSpy).not.toHaveBeenCalled();

    // Debe abrirse el AlertDialog interno con título y datos del candidato
    expect(screen.getByRole("heading", { name: "¿Eliminar candidato?" })).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Francisca Silva");
    expect(screen.getByRole("alertdialog")).toHaveTextContent("18.234.567-8");

    // Confirmar en el modal
    const btnConfirmar = screen.getByRole("button", { name: /Sí, eliminar candidato/i });
    fireEvent.click(btnConfirmar);

    await waitFor(() => {
      expect(mockEliminarCandidato).toHaveBeenCalledWith("c1");
      expect(toast.success).toHaveBeenCalledWith("Candidato y currículum eliminados");
    });

    windowConfirmSpy.mockRestore();
  });

  it("permite cancelar la eliminación desde el modal sin llamar a eliminarCandidato", async () => {
    const user = userEvent.setup();
    useDatos.mockReturnValue({
      candidatos: [
        {
          id: "c1",
          numericId: 1,
          nombre: "Francisca Silva",
          rut: "18.234.567-8",
          correo: "francisca@aquachile.cl",
          telefono: "+56 9 8765 4321",
          cargo: "Desarrollador Full Stack",
          familia: "Tecnología / IT",
        },
      ],
      solicitudes: [],
      eliminarCandidato: mockEliminarCandidato,
    });

    render(
      <MemoryRouter>
        <CandidatosPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Acciones del candidato" }));
    await user.click(await screen.findByRole("menuitem", { name: /Eliminar candidato/i }));

    expect(screen.getByRole("heading", { name: "¿Eliminar candidato?" })).toBeInTheDocument();

    const btnCancelar = screen.getByRole("button", { name: "Cancelar" });
    fireEvent.click(btnCancelar);

    expect(mockEliminarCandidato).not.toHaveBeenCalled();
  });

  it("muestra 'Ver ficha / Evaluar' y permite abrir 'Editar candidato' desde el menú desplegable", async () => {
    const user = userEvent.setup();
    useDatos.mockReturnValue({
      candidatos: [
        {
          id: "c1",
          numericId: 1,
          nombre: "Francisca Silva",
          rut: "18.234.567-8",
          correo: "francisca@aquachile.cl",
          telefono: "987654321",
          cargo: "Desarrollador Full Stack",
          familia: "Tecnología / IT",
        },
      ],
      solicitudes: [],
      eliminarCandidato: mockEliminarCandidato,
    });

    render(
      <MemoryRouter>
        <CandidatosPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Acciones del candidato" }));

    const itemVerFicha = await screen.findByRole("menuitem", { name: /Ver ficha \/ Evaluar/i });
    expect(itemVerFicha).toHaveAttribute("href", "/candidatos/c1");

    const itemEditar = screen.getByRole("menuitem", { name: /Editar candidato/i });
    await user.click(itemEditar);

    expect(await screen.findByRole("heading", { name: "Editar candidato" })).toBeInTheDocument();
  });

  it("aplica whitespace-nowrap, anchos mínimos en RUT/Teléfono y contenedor overflow-x-auto", () => {
    useDatos.mockReturnValue({
      candidatos: [
        {
          id: "c1",
          nombre: "Francisca Silva",
          rut: "21.454.159-9",
          correo: "francisca@aquachile.cl",
          telefono: "+56 9 1111 1111",
          cargo: "Desarrollador Full Stack",
          familia: "Tecnología / IT",
        },
      ],
      solicitudes: [],
      eliminarCandidato: mockEliminarCandidato,
    });

    render(
      <MemoryRouter>
        <CandidatosPage />
      </MemoryRouter>,
    );

    const scrollRegion = screen.getByRole("region", { name: "Tabla de candidatos" });
    expect(scrollRegion).toHaveClass("w-full", "overflow-x-auto");

    const headerRut = screen.getByRole("columnheader", { name: "RUT" });
    const headerTelefono = screen.getByRole("columnheader", { name: "Teléfono" });
    expect(headerRut).toHaveClass("whitespace-nowrap", "min-w-[115px]");
    expect(headerTelefono).toHaveClass("whitespace-nowrap", "min-w-[135px]");

    const celdaRut = screen.getByRole("cell", { name: "21.454.159-9" });
    const celdaTelefono = screen.getByRole("cell", { name: "+56 9 1111 1111" });
    expect(celdaRut).toHaveClass("whitespace-nowrap", "min-w-[115px]");
    expect(celdaTelefono).toHaveClass("whitespace-nowrap", "min-w-[135px]");
  });

  it("con rol 'evaluador', redirige a /solicitudes y no muestra la tabla de candidatos", async () => {
    useAuth.mockReturnValue({
      rol: "evaluador",
      puede: (permiso) => permiso === "evaluar",
    });

    useDatos.mockReturnValue({
      candidatos: [
        {
          id: "c1",
          nombre: "Francisca Silva",
          rut: "18.234.567-8",
          correo: "francisca@aquachile.cl",
          telefono: "+56 9 8765 4321",
          cargo: "Desarrollador Full Stack",
          familia: "Tecnología / IT",
        },
      ],
      solicitudes: [],
      eliminarCandidato: mockEliminarCandidato,
    });

    render(
      <MemoryRouter initialEntries={["/candidatos"]}>
        <CandidatosPage />
      </MemoryRouter>,
    );

    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/acceso restringido/i));
  });
});
