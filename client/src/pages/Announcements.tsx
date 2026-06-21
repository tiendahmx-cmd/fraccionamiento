import { useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Megaphone, Pin, Plus, Pencil, Trash2, Clock, Loader2, Calendar } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow, format } from "date-fns";
import { es } from "date-fns/locale";
type Announcement = {
  id: number;
  title: string;
  content: string;
  createdBy: number;
  isPinned: boolean;
  isActive: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type AnnouncementForm = {
  title: string;
  content: string;
  isPinned: boolean;
  expiresAt: string;
};

const defaultForm: AnnouncementForm = {
  title: "",
  content: "",
  isPinned: false,
  expiresAt: "",
};

export default function Announcements() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const utils = trpc.useUtils();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<AnnouncementForm>(defaultForm);

  const query = isAdmin
    ? trpc.announcements.getAll.useQuery()
    : trpc.announcements.getActive.useQuery();

  const createMutation = trpc.announcements.create.useMutation({
    onSuccess: () => {
      toast.success("Aviso creado correctamente");
      utils.announcements.getAll.invalidate();
      utils.announcements.getActive.invalidate();
      setShowForm(false);
      setForm(defaultForm);
    },
    onError: (e) => toast.error(e.message),
  });

  const updateMutation = trpc.announcements.update.useMutation({
    onSuccess: () => {
      toast.success("Aviso actualizado");
      utils.announcements.getAll.invalidate();
      utils.announcements.getActive.invalidate();
      setShowForm(false);
      setEditingId(null);
      setForm(defaultForm);
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = trpc.announcements.delete.useMutation({
    onSuccess: () => {
      toast.success("Aviso eliminado");
      utils.announcements.getAll.invalidate();
      utils.announcements.getActive.invalidate();
      setDeleteId(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(defaultForm);
    setShowForm(true);
  };

  const openEdit = (ann: Announcement) => {
    setEditingId(ann.id);
    setForm({
      title: ann.title,
      content: ann.content,
      isPinned: ann.isPinned,
      expiresAt: ann.expiresAt ? format(new Date(ann.expiresAt), "yyyy-MM-dd") : "",
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      toast.error("Título y contenido son requeridos");
      return;
    }
    const payload = {
      title: form.title.trim(),
      content: form.content.trim(),
      isPinned: form.isPinned,
      expiresAt: form.expiresAt || undefined,
    };
    if (editingId) {
      await updateMutation.mutateAsync({ id: editingId, ...payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
  };

  const announcements = query.data ?? [];
  const pinned = announcements.filter((a) => a.isPinned && a.isActive);
  const regular = announcements.filter((a) => !a.isPinned);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-3xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Avisos</h1>
            <p className="text-muted-foreground mt-1">Comunicados del fraccionamiento</p>
          </div>
          {isAdmin && (
            <Button onClick={openCreate} className="gap-2">
              <Plus className="w-4 h-4" />
              Nuevo aviso
            </Button>
          )}
        </div>

        {query.isLoading && (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        )}

        {/* Pinned */}
        {pinned.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Pin className="w-4 h-4 text-amber-600" />
              <h2 className="font-semibold text-foreground text-sm uppercase tracking-wide">Avisos fijados</h2>
            </div>
            <div className="space-y-3">
              {pinned.map((ann) => (
                <AnnouncementCard
                  key={ann.id}
                  ann={ann}
                  isAdmin={isAdmin}
                  onEdit={openEdit}
                  onDelete={setDeleteId}
                />
              ))}
            </div>
          </div>
        )}

        {/* Regular */}
        {regular.length > 0 && (
          <div>
            {pinned.length > 0 && (
              <div className="flex items-center gap-2 mb-3">
                <Clock className="w-4 h-4 text-muted-foreground" />
                <h2 className="font-semibold text-foreground text-sm uppercase tracking-wide">Otros avisos</h2>
              </div>
            )}
            <div className="space-y-3">
              {regular.map((ann) => (
                <AnnouncementCard
                  key={ann.id}
                  ann={ann}
                  isAdmin={isAdmin}
                  onEdit={openEdit}
                  onDelete={setDeleteId}
                />
              ))}
            </div>
          </div>
        )}

        {!query.isLoading && announcements.length === 0 && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <Megaphone className="w-12 h-12 text-muted-foreground/30 mb-4" />
              <p className="font-medium text-muted-foreground">No hay avisos disponibles</p>
              {isAdmin && (
                <Button variant="outline" className="mt-4 gap-2" onClick={openCreate}>
                  <Plus className="w-4 h-4" />
                  Crear primer aviso
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={showForm} onOpenChange={(v) => { setShowForm(v); if (!v) { setEditingId(null); setForm(defaultForm); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar aviso" : "Nuevo aviso"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Título *</Label>
              <Input
                placeholder="Título del aviso"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Contenido *</Label>
              <Textarea
                placeholder="Escribe el contenido del aviso..."
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                rows={5}
              />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30">
              <div>
                <p className="text-sm font-medium">Fijar aviso</p>
                <p className="text-xs text-muted-foreground">Se mostrará destacado en el inicio</p>
              </div>
              <Switch
                checked={form.isPinned}
                onCheckedChange={(v) => setForm({ ...form, isPinned: v })}
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                Fecha de expiración (opcional)
              </Label>
              <Input
                type="date"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">Déjalo vacío para un aviso permanente</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
            <Button
              onClick={handleSubmit}
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {(createMutation.isPending || updateMutation.isPending) && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              {editingId ? "Guardar cambios" : "Publicar aviso"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={deleteId !== null} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar aviso?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El aviso será eliminado permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}

function AnnouncementCard({
  ann,
  isAdmin,
  onEdit,
  onDelete,
}: {
  ann: Announcement;
  isAdmin: boolean;
  onEdit: (ann: Announcement) => void;
  onDelete: (id: number) => void;
}) {
  const isExpired = ann.expiresAt && new Date(ann.expiresAt) < new Date();

  return (
    <Card className={`${ann.isPinned ? "border-amber-200 bg-amber-50/30 dark:border-amber-800/30 dark:bg-amber-900/10" : "border-border"} ${isExpired ? "opacity-60" : ""}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <h3 className="font-semibold text-foreground">{ann.title}</h3>
              {ann.isPinned && (
                <Badge variant="outline" className="text-xs border-amber-300 text-amber-700 bg-transparent gap-1">
                  <Pin className="w-2.5 h-2.5" />
                  Fijado
                </Badge>
              )}
              {!ann.isActive && (
                <Badge variant="outline" className="text-xs text-muted-foreground">Inactivo</Badge>
              )}
              {isExpired && (
                <Badge variant="outline" className="text-xs text-destructive border-destructive/30">Expirado</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{ann.content}</p>
            <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
              <span>{formatDistanceToNow(new Date(ann.createdAt), { addSuffix: true, locale: es })}</span>
              {ann.expiresAt && !isExpired && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Expira {format(new Date(ann.expiresAt), "d MMM yyyy", { locale: es })}
                </span>
              )}
            </div>
          </div>
          {isAdmin && (
            <div className="flex items-center gap-1 shrink-0">
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => onEdit(ann)}>
                <Pencil className="w-3.5 h-3.5" />
              </Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => onDelete(ann.id)}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
