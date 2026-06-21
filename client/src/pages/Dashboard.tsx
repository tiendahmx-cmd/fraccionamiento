import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FolderOpen,
  Megaphone,
  Pin,
  Clock,
  ChevronRight,
  ShieldCheck,
  Users,
  FileText,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";

export default function Dashboard() {
  const { user } = useAuth();
  const [, navigate] = useLocation();

  const announcementsQuery = trpc.announcements.getActive.useQuery();
  const announcements = announcementsQuery.data ?? [];
  const pinned = announcements.filter((a) => a.isPinned);
  const recent = announcements.filter((a) => !a.isPinned).slice(0, 3);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Bienvenido, {user?.name?.split(" ")[0] || "Usuario"}
          </h1>
          <p className="text-muted-foreground mt-1">
            {user?.role === "admin"
              ? "Panel de administración del fraccionamiento"
              : "Portal de residentes — consulta documentos y avisos"}
          </p>
        </div>

        {/* Quick access cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            onClick={() => navigate("/files")}
            className="group text-left p-5 rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all duration-200"
          >
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                <FolderOpen className="w-5 h-5 text-primary" />
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
            <h3 className="font-semibold text-foreground">Documentos</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Accede a archivos PDF, Excel y Word
            </p>
          </button>

          <button
            onClick={() => navigate("/announcements")}
            className="group text-left p-5 rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all duration-200"
          >
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500/20 transition-colors">
                <Megaphone className="w-5 h-5 text-amber-600" />
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-amber-600 transition-colors" />
            </div>
            <h3 className="font-semibold text-foreground">Avisos</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Comunicados y notificaciones
            </p>
          </button>

          {user?.role === "admin" && (
            <button
              onClick={() => navigate("/admin/users")}
              className="group text-left p-5 rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all duration-200"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center group-hover:bg-emerald-500/20 transition-colors">
                  <Users className="w-5 h-5 text-emerald-600" />
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-emerald-600 transition-colors" />
              </div>
              <h3 className="font-semibold text-foreground">Usuarios</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Gestionar cuentas y permisos
              </p>
            </button>
          )}
        </div>

        {/* Pinned announcements */}
        {pinned.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Pin className="w-4 h-4 text-amber-600" />
              <h2 className="font-semibold text-foreground">Avisos fijados</h2>
            </div>
            <div className="space-y-3">
              {pinned.map((ann) => (
                <Card key={ann.id} className="border-amber-200 bg-amber-50/50 dark:border-amber-800/30 dark:bg-amber-900/10">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold text-foreground text-sm">{ann.title}</h3>
                          <Badge variant="outline" className="text-xs border-amber-300 text-amber-700 bg-transparent">
                            Fijado
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-2">{ann.content}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Recent announcements */}
        {recent.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-muted-foreground" />
                <h2 className="font-semibold text-foreground">Avisos recientes</h2>
              </div>
              <Button variant="ghost" size="sm" onClick={() => navigate("/announcements")} className="text-primary">
                Ver todos
              </Button>
            </div>
            <div className="space-y-2">
              {recent.map((ann) => (
                <div
                  key={ann.id}
                  className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card hover:bg-accent/30 transition-colors cursor-pointer"
                  onClick={() => navigate("/announcements")}
                >
                  <FileText className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{ann.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDistanceToNow(new Date(ann.createdAt), { addSuffix: true, locale: es })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {announcements.length === 0 && !announcementsQuery.isLoading && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-10 text-center">
              <Megaphone className="w-10 h-10 text-muted-foreground/40 mb-3" />
              <p className="text-muted-foreground">No hay avisos disponibles por el momento</p>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
