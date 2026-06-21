import { useState } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  ShieldCheck,
  FolderOpen,
  FileText,
  FileSpreadsheet,
  File,
  Loader2,
  Users,
  ChevronRight,
  Check,
  X,
} from "lucide-react";
import { toast } from "sonner";

type FolderItem = { id: number; name: string; parentFolderId: number | null };
type FileItem = { id: number; name: string; folderId: number; mimeType: string };
type UserItem = { id: number; name: string | null; email: string; role: "user" | "admin" };
type Permission = { id: number; userId: number; folderId: number | null; fileId: number | null; canView: boolean };

function getMimeIcon(mimeType: string) {
  if (mimeType === "application/pdf") return <FileText className="w-4 h-4 text-red-500" />;
  if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
  return <File className="w-4 h-4 text-blue-500" />;
}

export default function AdminPermissions() {
  const { user: currentUser } = useAuth();
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null);
  const [view, setView] = useState<"by-user" | "by-folder">("by-user");

  const usersQuery = trpc.admin.getUsers.useQuery();
  const users = (usersQuery.data ?? []) as UserItem[];
  const regularUsers = users.filter((u) => u.role === "user");

  const rootFoldersQuery = trpc.files.getRootFolders.useQuery();
  const rootFolders = (rootFoldersQuery.data ?? []) as FolderItem[];

  const subfoldersQuery = trpc.files.getSubfolders.useQuery(
    { parentFolderId: selectedFolderId! },
    { enabled: selectedFolderId !== null }
  );

  const filesQuery = trpc.files.getFilesByFolder.useQuery(
    { folderId: selectedFolderId! },
    { enabled: selectedFolderId !== null }
  );

  const userPermissionsQuery = trpc.admin.getUserPermissions.useQuery(
    { userId: selectedUserId! },
    { enabled: selectedUserId !== null }
  );

  const folderPermissionsQuery = trpc.admin.getFolderPermissions.useQuery(
    { folderId: selectedFolderId! },
    { enabled: selectedFolderId !== null }
  );

  const setFolderPermMutation = trpc.admin.setFolderPermission.useMutation({
    onSuccess: () => {
      utils.admin.getUserPermissions.invalidate();
      utils.admin.getFolderPermissions.invalidate();
      toast.success("Permiso actualizado");
    },
    onError: (e) => toast.error(e.message),
  });

  const setFilePermMutation = trpc.admin.setFilePermission.useMutation({
    onSuccess: () => {
      utils.admin.getUserPermissions.invalidate();
      toast.success("Permiso actualizado");
    },
    onError: (e) => toast.error(e.message),
  });

  if (currentUser?.role !== "admin") {
    navigate("/dashboard");
    return null;
  }

  const userPerms = (userPermissionsQuery.data ?? []) as Permission[];
  const folderPerms = (folderPermissionsQuery.data ?? []) as Permission[];

  const hasFolderPerm = (userId: number, folderId: number) =>
    userPerms.some((p) => p.userId === userId && p.folderId === folderId && p.canView);

  const hasFilePerm = (userId: number, fileId: number) =>
    userPerms.some((p) => p.userId === userId && p.fileId === fileId && p.canView);

  const userHasFolderPerm = (userId: number) =>
    folderPerms.some((p) => p.userId === userId && p.canView);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">Permisos</h1>
          <p className="text-muted-foreground mt-1">Controla qué usuarios pueden ver cada carpeta y archivo</p>
        </div>

        {/* View toggle */}
        <div className="flex gap-2">
          <Button
            variant={view === "by-user" ? "default" : "outline"}
            size="sm"
            onClick={() => setView("by-user")}
            className="gap-2"
          >
            <Users className="w-4 h-4" />
            Por usuario
          </Button>
          <Button
            variant={view === "by-folder" ? "default" : "outline"}
            size="sm"
            onClick={() => setView("by-folder")}
            className="gap-2"
          >
            <FolderOpen className="w-4 h-4" />
            Por carpeta
          </Button>
        </div>

        {/* By User view */}
        {view === "by-user" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* User list */}
            <Card className="md:col-span-1">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Usuarios</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {usersQuery.isLoading ? (
                  <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : (
                  <div>
                    {regularUsers.map((u) => (
                      <button
                        key={u.id}
                        onClick={() => setSelectedUserId(u.id)}
                        className={`w-full text-left px-4 py-3 border-b border-border last:border-0 hover:bg-accent/50 transition-colors ${selectedUserId === u.id ? "bg-primary/5 border-l-2 border-l-primary" : ""}`}
                      >
                        <p className="text-sm font-medium text-foreground truncate">{u.name || "Sin nombre"}</p>
                        <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                      </button>
                    ))}
                    {regularUsers.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-6">No hay usuarios</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Permissions for selected user */}
            <Card className="md:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">
                  {selectedUserId
                    ? `Acceso de ${regularUsers.find((u) => u.id === selectedUserId)?.name || "usuario"}`
                    : "Selecciona un usuario"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!selectedUserId && (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <ShieldCheck className="w-10 h-10 text-muted-foreground/30 mb-3" />
                    <p className="text-sm text-muted-foreground">Selecciona un usuario para gestionar sus permisos</p>
                  </div>
                )}
                {selectedUserId && userPermissionsQuery.isLoading && (
                  <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                )}
                {selectedUserId && !userPermissionsQuery.isLoading && (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground mb-4">
                      Activa el acceso a las carpetas que este usuario puede ver. Los administradores tienen acceso total.
                    </p>
                    {rootFolders.map((folder) => (
                      <div key={folder.id} className="flex items-center justify-between p-3 rounded-lg border border-border">
                        <div className="flex items-center gap-2">
                          <FolderOpen className="w-4 h-4 text-amber-500" />
                          <span className="text-sm font-medium text-foreground">{folder.name}</span>
                        </div>
                        <Switch
                          checked={hasFolderPerm(selectedUserId, folder.id)}
                          onCheckedChange={(v) =>
                            setFolderPermMutation.mutate({ userId: selectedUserId, folderId: folder.id, canView: v })
                          }
                        />
                      </div>
                    ))}
                    {rootFolders.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-4">No hay carpetas creadas</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* By Folder view */}
        {view === "by-folder" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Folder list */}
            <Card className="md:col-span-1">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Carpetas</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {rootFoldersQuery.isLoading ? (
                  <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : (
                  <div>
                    {rootFolders.map((folder) => (
                      <button
                        key={folder.id}
                        onClick={() => setSelectedFolderId(folder.id)}
                        className={`w-full text-left px-4 py-3 border-b border-border last:border-0 hover:bg-accent/50 transition-colors flex items-center gap-2 ${selectedFolderId === folder.id ? "bg-primary/5 border-l-2 border-l-primary" : ""}`}
                      >
                        <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="text-sm font-medium text-foreground truncate">{folder.name}</span>
                      </button>
                    ))}
                    {rootFolders.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-6">No hay carpetas</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Users with access to selected folder */}
            <Card className="md:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">
                  {selectedFolderId
                    ? `Usuarios con acceso a "${rootFolders.find((f) => f.id === selectedFolderId)?.name}"`
                    : "Selecciona una carpeta"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!selectedFolderId && (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <FolderOpen className="w-10 h-10 text-muted-foreground/30 mb-3" />
                    <p className="text-sm text-muted-foreground">Selecciona una carpeta para ver sus permisos</p>
                  </div>
                )}
                {selectedFolderId && folderPermissionsQuery.isLoading && (
                  <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                )}
                {selectedFolderId && !folderPermissionsQuery.isLoading && (
                  <div className="space-y-2">
                    {regularUsers.map((u) => (
                      <div key={u.id} className="flex items-center justify-between p-3 rounded-lg border border-border">
                        <div>
                          <p className="text-sm font-medium text-foreground">{u.name || "Sin nombre"}</p>
                          <p className="text-xs text-muted-foreground">{u.email}</p>
                        </div>
                        <Switch
                          checked={userHasFolderPerm(u.id)}
                          onCheckedChange={(v) =>
                            setFolderPermMutation.mutate({ userId: u.id, folderId: selectedFolderId, canView: v })
                          }
                        />
                      </div>
                    ))}
                    {regularUsers.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-4">No hay usuarios regulares</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
