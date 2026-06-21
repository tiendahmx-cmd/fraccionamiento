import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Trash2, Eye } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

const createFeeSchema = z.object({
  userId: z.string().transform(Number),
  amount: z.string().transform(v => Math.round(parseFloat(v) * 100)),
  description: z.string().min(1),
  dueDate: z.string().transform(v => new Date(v)),
});

type CreateFeeForm = z.infer<typeof createFeeSchema>;

export default function AdminFees() {
  const { data: fees, isLoading, refetch } = trpc.fees.getAllFees.useQuery();
  const { data: users } = trpc.admin.getUsers.useQuery();
  const [open, setOpen] = useState(false);
  const createFeeMutation = trpc.fees.createFee.useMutation();
  const cancelFeeMutation = trpc.fees.cancelFee.useMutation();

  const form = useForm<any>({
    resolver: zodResolver(createFeeSchema),
  });

  const handleCreateFee = async (data: any) => {
    try {
      await createFeeMutation.mutateAsync({
        userId: data.userId,
        amount: data.amount,
        description: data.description,
        dueDate: data.dueDate,
        currency: "USD",
      });
      toast.success("Cuota creada correctamente");
      form.reset({} as any);
      setOpen(false);
      refetch();
    } catch (error) {
      toast.error("Error al crear la cuota");
    }
  };

  const handleCancelFee = async (feeId: number) => {
    if (!confirm("¿Estás seguro de que deseas cancelar esta cuota?")) return;
    try {
      await cancelFeeMutation.mutateAsync({ feeId, reason: "Cancelada por administrador" });
      toast.success("Cuota cancelada");
      refetch();
    } catch (error) {
      toast.error("Error al cancelar la cuota");
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, any> = {
      paid: { label: "Pagada", className: "bg-green-100 text-green-800" },
      overdue: { label: "Vencida", className: "bg-red-100 text-red-800" },
      pending: { label: "Pendiente", className: "bg-yellow-100 text-yellow-800" },
      cancelled: { label: "Cancelada", className: "bg-gray-100 text-gray-800" },
    };
    const variant = variants[status] || variants.pending;
    return <Badge className={variant.className}>{variant.label}</Badge>;
  };

  const totalAmount = fees?.reduce((sum, f) => sum + f.amount, 0) || 0;
  const paidAmount = fees?.filter(f => f.status === "paid").reduce((sum, f) => sum + f.amount, 0) || 0;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <p className="text-muted-foreground">Cargando cuotas...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Gestión de Cuotas</h1>
          <p className="text-muted-foreground mt-2">Administra las cuotas del fraccionamiento</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="w-4 h-4" />
              Nueva Cuota
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Crear Nueva Cuota</DialogTitle>
              <DialogDescription>Asigna una nueva cuota a un usuario</DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(handleCreateFee)} className="space-y-4">
              <div>
                <Label htmlFor="userId">Usuario</Label>
                <select
                  {...form.register("userId")}
                  className="w-full px-3 py-2 border rounded-md"
                >
                  <option value="">Selecciona un usuario</option>
                  {users?.map(user => (
                    <option key={user.id} value={user.id}>
                      {user.name || user.email}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="description">Descripción</Label>
                <Input
                  {...form.register("description")}
                  placeholder="Ej: Cuota Enero 2026"
                />
              </div>
              <div>
                <Label htmlFor="amount">Monto (USD)</Label>
                <Input
                  {...form.register("amount")}
                  type="number"
                  step="0.01"
                  min="0.50"
                  placeholder="50.00"
                />
              </div>
              <div>
                <Label htmlFor="dueDate">Fecha de Vencimiento</Label>
                <Input
                  {...form.register("dueDate")}
                  type="date"
                />
              </div>
              <Button type="submit" disabled={createFeeMutation.isPending} className="w-full">
                {createFeeMutation.isPending ? "Creando..." : "Crear Cuota"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total de Cuotas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${(totalAmount / 100).toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">{fees?.length || 0} cuota(s)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Pagado</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">${(paidAmount / 100).toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">{fees?.filter(f => f.status === "paid").length || 0} pagada(s)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Pendiente</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">${((totalAmount - paidAmount) / 100).toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">{fees?.filter(f => f.status !== "paid").length || 0} pendiente(s)</p>
          </CardContent>
        </Card>
      </div>

      {/* Fees Table */}
      <Card>
        <CardHeader>
          <CardTitle>Todas las Cuotas</CardTitle>
          <CardDescription>Historial completo de cuotas y pagos</CardDescription>
        </CardHeader>
        <CardContent>
          {fees && fees.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Usuario</TableHead>
                    <TableHead>Descripción</TableHead>
                    <TableHead>Monto</TableHead>
                    <TableHead>Vencimiento</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fees.map(fee => (
                    <TableRow key={fee.id}>
                      <TableCell className="font-medium">{fee.userId}</TableCell>
                      <TableCell>{fee.description}</TableCell>
                      <TableCell>${fee.amountFormatted}</TableCell>
                      <TableCell>
                        {format(new Date(fee.dueDate), "dd MMM yyyy", { locale: es })}
                      </TableCell>
                      <TableCell>{getStatusBadge(fee.status)}</TableCell>
                      <TableCell className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1"
                        >
                          <Eye className="w-4 h-4" />
                          Ver
                        </Button>
                        {fee.status !== "paid" && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => handleCancelFee(fee.id)}
                            disabled={cancelFeeMutation.isPending}
                            className="gap-1"
                          >
                            <Trash2 className="w-4 h-4" />
                            Cancelar
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No hay cuotas registradas</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
