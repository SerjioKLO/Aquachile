import { useMemo, useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, UserPlus, Pencil, Trash2, Eye, MoreHorizontal } from "lucide-react";
import { useDatos } from "@/context/data-context";
import { useAuth } from "@/context/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { CandidatoDialog } from "@/components/candidato-dialog";
import { ConfirmarEliminarCandidatoDialog } from "@/components/ConfirmarEliminarCandidatoDialog";
import { FAMILIAS, formatearFecha } from "@/lib/domain";
import { toast } from "sonner";
export function CandidatosPage() {
  const { candidatos, solicitudes, eliminarCandidato } = useDatos();
  const { rol, puede } = useAuth();
  const navigate = useNavigate();

  // El evaluador no tiene acceso al módulo de candidatos
  useEffect(() => {
    if (rol === "evaluador" || (rol && !puede("ver_candidatos"))) {
      toast.error("Acceso restringido: El rol Evaluador no tiene acceso al módulo de candidatos.");
      navigate("/solicitudes", { replace: true });
    }
  }, [rol, puede, navigate]);

  const [busqueda, setBusqueda] = useState("");
  const [familia, setFamilia] = useState("todas");
  const [editar, setEditar] = useState(null);
  const [abrir, setAbrir] = useState(false);
  const [detalle, setDetalle] = useState(null);
  const [candidatoAEliminar, setCandidatoAEliminar] = useState(null);
  const [eliminando, setEliminando] = useState(false);
  const filtrados = useMemo(
    () => candidatos.filter(
      (c) => (familia === "todas" || c.familia === familia) && (c.nombre.toLowerCase().includes(busqueda.toLowerCase()) || c.rut.toLowerCase().includes(busqueda.toLowerCase()))
    ),
    [candidatos, busqueda, familia]
  );

  async function handleConfirmarEliminar() {
    if (!candidatoAEliminar) return;
    setEliminando(true);
    try {
      await eliminarCandidato(candidatoAEliminar.id);
      toast.success("Candidato y currículum eliminados");
      setCandidatoAEliminar(null);
    } finally {
      setEliminando(false);
    }
  }
  return <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gestión de candidatos</h1>
          <p className="text-sm text-muted-foreground">
            {filtrados.length} de {candidatos.length} candidatos visibles.
          </p>
        </div>
        {puede("editar_candidatos") && <Button
    onClick={() => {
      setEditar(null);
      setAbrir(true);
    }}
  >
            <UserPlus className="size-4" />
            Registrar candidato
          </Button>}
      </div>

      <Card className="mt-6 p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-60 flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
    value={busqueda}
    onChange={(e) => setBusqueda(e.target.value)}
    placeholder="Buscar por nombre o RUT…"
    className="pl-9"
  />
          </div>
          <Select value={familia} onValueChange={setFamilia}>
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas las familias de cargo</SelectItem>
              {FAMILIAS.map((f) => <SelectItem key={f} value={f}>
                  {f}
                </SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="mt-4 p-0 overflow-hidden">
        <div
          className="w-full overflow-x-auto"
          role="region"
          aria-label="Tabla de candidatos"
          tabIndex={0}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap min-w-[115px]">RUT</TableHead>
                <TableHead className="whitespace-nowrap">Nombre</TableHead>
                <TableHead className="whitespace-nowrap">Correo</TableHead>
                <TableHead className="whitespace-nowrap min-w-[135px]">Teléfono</TableHead>
                <TableHead className="whitespace-nowrap">Cargo</TableHead>
                <TableHead className="whitespace-nowrap">Familia</TableHead>
                <TableHead className="whitespace-nowrap text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="whitespace-nowrap min-w-[115px] tabular-nums">
                    {c.rut}
                  </TableCell>
                  <TableCell className="font-medium">{c.nombre}</TableCell>
                  <TableCell className="text-muted-foreground">{c.correo}</TableCell>
                  <TableCell className="whitespace-nowrap min-w-[135px] tabular-nums text-muted-foreground">
                    {c.telefono}
                  </TableCell>
                  <TableCell>{c.cargo}</TableCell>
                  <TableCell className="text-muted-foreground">{c.familia}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Acciones del candidato"
                          className="h-8 w-8"
                        >
                          <MoreHorizontal className="size-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild className="cursor-pointer">
                          <Link to={`/candidatos/${c.id}`}>
                            <Eye className="size-4" aria-hidden="true" />
                            <span>Ver ficha / Evaluar</span>
                          </Link>
                        </DropdownMenuItem>
                        {puede("editar_candidatos") && (
                          <>
                            <DropdownMenuItem
                              className="cursor-pointer"
                              onSelect={() => {
                                setEditar(c);
                                setAbrir(true);
                              }}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                              <span>Editar candidato</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="cursor-pointer text-red-600 focus:text-red-600"
                              onSelect={() => setCandidatoAEliminar(c)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                              <span>Eliminar candidato</span>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
              {filtrados.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                    No se encontraron candidatos con los criterios de búsqueda.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <CandidatoDialog open={abrir} onOpenChange={setAbrir} candidato={editar} />

      <Dialog open={!!detalle} onOpenChange={(v) => !v && setDetalle(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{detalle?.nombre}</DialogTitle>
            <DialogDescription>Ficha resumida del candidato.</DialogDescription>
          </DialogHeader>
          {detalle && <dl className="space-y-2 text-sm">
              <Fila t="RUT" v={detalle.rut} />
              <Fila t="Correo" v={detalle.correo} />
              <Fila t="Teléfono" v={detalle.telefono} />
              <Fila t="Cargo" v={detalle.cargo} />
              <Fila t="Familia de cargo" v={detalle.familia} />
              <Fila t="Fecha de registro" v={formatearFecha(detalle.creado)} />
              <Fila
    t="Solicitudes asociadas"
    v={String(solicitudes.filter((s) => s.candidatoId === detalle.id).length)}
  />
            </dl>}
        </DialogContent>
      </Dialog>

      <ConfirmarEliminarCandidatoDialog
        open={!!candidatoAEliminar}
        onOpenChange={(v) => !v && setCandidatoAEliminar(null)}
        candidato={candidatoAEliminar}
        onConfirm={handleConfirmarEliminar}
        loading={eliminando}
      />
    </div>;
}
function Fila({ t, v }) {
  return <div className="flex justify-between gap-4 border-b border-border pb-2 last:border-0">
      <dt className="text-muted-foreground">{t}</dt>
      <dd className="font-medium">{v}</dd>
    </div>;
}
export const Candidatos = CandidatosPage;
export default CandidatosPage;
