import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertCircle, CheckCircle2, Clock, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function MyFees() {
  const { data: fees, isLoading } = trpc.fees.getMyFees.useQuery();
  const [selectedFeeId, setSelectedFeeId] = useState<number | null>(null);
  const createPaymentMutation = trpc.fees.createPaymentIntent.useMutation();

  const handlePayFee = async (feeId: number) => {
    try {
      const result = await createPaymentMutation.mutateAsync({ feeId });
      
      // Redirect to Stripe checkout
      if (result.clientSecret) {
        // For now, show the client secret (in production, integrate with Stripe Elements)
        toast.info("Redirigiendo a Stripe...");
        // window.location.href = checkoutUrl;
      }
    } catch (error) {
      toast.error("Error al procesar el pago");
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "paid":
        return <CheckCircle2 className="w-4 h-4 text-green-600" />;
      case "overdue":
        return <AlertCircle className="w-4 h-4 text-red-600" />;
      case "pending":
        return <Clock className="w-4 h-4 text-yellow-600" />;
      default:
        return null;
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

  const pendingFees = fees?.filter(f => f.status === "pending") || [];
  const totalPending = pendingFees.reduce((sum, f) => sum + f.amount, 0);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <p className="text-muted-foreground">Cargando cuotas...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Mis Cuotas</h1>
        <p className="text-muted-foreground mt-2">Gestiona tus cuotas del fraccionamiento</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Cuotas Pendientes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${(totalPending / 100).toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">{pendingFees.length} cuota(s)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Cuotas Pagadas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{fees?.filter(f => f.status === "paid").length || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">Historial de pagos</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Cuotas Vencidas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{fees?.filter(f => f.status === "overdue").length || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">Requieren atención</p>
          </CardContent>
        </Card>
      </div>

      {/* Fees Table */}
      <Card>
        <CardHeader>
          <CardTitle>Historial de Cuotas</CardTitle>
          <CardDescription>Lista de todas tus cuotas y su estado de pago</CardDescription>
        </CardHeader>
        <CardContent>
          {fees && fees.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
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
                      <TableCell className="font-medium">{fee.description}</TableCell>
                      <TableCell>${fee.amountFormatted}</TableCell>
                      <TableCell>
                        {format(new Date(fee.dueDate), "dd MMM yyyy", { locale: es })}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {getStatusIcon(fee.status)}
                          {getStatusBadge(fee.status)}
                        </div>
                      </TableCell>
                      <TableCell>
                        {fee.status === "pending" && (
                          <Button
                            size="sm"
                            onClick={() => handlePayFee(fee.id)}
                            disabled={createPaymentMutation.isPending}
                            className="gap-2"
                          >
                            <CreditCard className="w-4 h-4" />
                            Pagar
                          </Button>
                        )}
                        {fee.status === "paid" && (
                          <span className="text-sm text-green-600 font-medium">
                            Pagado {fee.paidAt && format(new Date(fee.paidAt), "dd MMM", { locale: es })}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No tienes cuotas registradas</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment Info */}
      <Card className="bg-blue-50 border-blue-200">
        <CardHeader>
          <CardTitle className="text-base">Información de Pago</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>• Los pagos se procesan de forma segura a través de Stripe</p>
          <p>• Recibirás una confirmación por correo electrónico después de pagar</p>
          <p>• Las cuotas vencidas pueden generar intereses según lo establecido</p>
        </CardContent>
      </Card>
    </div>
  );
}
