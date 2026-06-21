import { useState, useRef, useCallback } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  Folder,
  FolderOpen,
  FileText,
  FileSpreadsheet,
  File,
  Plus,
  Trash2,
  Eye,
  Upload,
  ChevronRight,
  ChevronLeft,
  Loader2,
  X,
  FolderPlus,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import DocumentViewer from "@/components/DocumentViewer";

type FolderItem = { id: number; name: string; description: string | null; parentFolderId: number | null; createdBy: number; createdAt: Date; updatedAt: Date };
type FileItem = { id: number; name: string; folderId: number; fileKey: string; mimeType: string; fileSize: number; uploadedBy: number; createdAt: Date; updatedAt: Date };

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getMimeIcon(mimeType: string) {
  if (mimeType === "application/pdf") return <FileText className="w-4 h-4 text-red-500" />;
  if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
  if (mimeType.includes("word") || mimeType.includes("msword")) return <File className="w-4 h-4 text-blue-500" />;
  return <File className="w-4 h-4 text-muted-foreground" />;
}

function getMimeLabel(mimeType: string) {
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) return "Excel";
  if (mimeType.includes("word") || mimeType.includes("msword")) return "Word";
  return "Archivo";
}

export default function FileManager() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const utils = trpc.useUtils();

  const [currentFolderId, setCurrentFolderId] = useState<number | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<{ id: number; name: string }[]>([]);

  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderDesc, setNewFolderDesc] = useState("");

  const [showUpload, setShowUpload] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [deleteFolderId, setDeleteFolderId] = useState<number | null>(null);
  const [deleteFileId, setDeleteFileId] = useState<number | null>(null);

  const [viewingFileId, setViewingFileId] = useState<number | null>(null);

  // Queries
  const rootFoldersQuery = trpc.files.getRootFolders.useQuery(undefined, { enabled: currentFolderId === null });
  const subfoldersQuery = trpc.files.getSubfolders.useQuery(
    { parentFolderId: currentFolderId! },
    { enabled: currentFolderId !== null }
  );
  const filesQuery = trpc.files.getFilesByFolder.useQuery(
    { folderId: currentFolderId! },
    { enabled: currentFolderId !== null }
  );

  const folders = currentFolderId === null ? (rootFoldersQuery.data ?? []) : (subfoldersQuery.data ?? []);
  const files = currentFolderId !== null ? (filesQuery.data ?? []) : [];
  const isLoading = currentFolderId === null ? rootFoldersQuery.isLoading : (subfoldersQuery.isLoading || filesQuery.isLoading);

  // Mutations
  const createFolderMutation = trpc.files.createFolder.useMutation({
    onSuccess: () => {
      toast.success("Carpeta creada");
      utils.files.getRootFolders.invalidate();
      if (currentFolderId) utils.files.getSubfolders.invalidate({ parentFolderId: currentFolderId });
      setShowCreateFolder(false);
      setNewFolderName("");
      setNewFolderDesc("");
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteFolderMutation = trpc.files.deleteFolder.useMutation({
    onSuccess: () => {
      toast.success("Carpeta eliminada");
      utils.files.getRootFolders.invalidate();
      if (currentFolderId) utils.files.getSubfolders.invalidate({ parentFolderId: currentFolderId });
      setDeleteFolderId(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteFileMutation = trpc.files.deleteFile.useMutation({
    onSuccess: () => {
      toast.success("Archivo eliminado");
      if (currentFolderId) utils.files.getFilesByFolder.invalidate({ folderId: currentFolderId });
      setDeleteFileId(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const uploadMutation = trpc.files.uploadFile.useMutation({
    onSuccess: () => {
      toast.success("Archivo subido correctamente");
      if (currentFolderId) utils.files.getFilesByFolder.invalidate({ folderId: currentFolderId });
      setShowUpload(false);
      setUploadFile(null);
      setUploading(false);
    },
    onError: (e) => {
      toast.error(e.message);
      setUploading(false);
    },
  });

  const navigateToFolder = (folder: FolderItem) => {
    setCurrentFolderId(folder.id);
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const navigateToBreadcrumb = (index: number) => {
    if (index === -1) {
      setCurrentFolderId(null);
      setBreadcrumbs([]);
    } else {
      const crumb = breadcrumbs[index];
      setCurrentFolderId(crumb.id);
      setBreadcrumbs((prev) => prev.slice(0, index + 1));
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const allowed = [
      "application/pdf",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowed.includes(f.type)) {
      toast.error("Solo se permiten archivos PDF, Excel o Word");
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      toast.error("El archivo no puede superar 20 MB");
      return;
    }
    setUploadFile(f);
  };

  const handleUpload = async () => {
    if (!uploadFile || !currentFolderId) return;
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = (e.target?.result as string).split(",")[1];
      await uploadMutation.mutateAsync({
        folderId: currentFolderId,
        name: uploadFile.name,
        mimeType: uploadFile.type,
        fileSize: uploadFile.size,
        fileData: base64,
      });
    };
    reader.readAsDataURL(uploadFile);
  };

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-5xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Documentos</h1>
            <p className="text-muted-foreground mt-1">
              {isAdmin ? "Gestiona carpetas y archivos" : "Consulta los documentos disponibles"}
            </p>
          </div>
          {isAdmin && currentFolderId && (
            <Button onClick={() => setShowUpload(true)} className="gap-2">
              <Upload className="w-4 h-4" />
              Subir archivo
            </Button>
          )}
        </div>

        {/* Breadcrumbs */}
        <div className="flex items-center gap-1 flex-wrap">
          <button
            onClick={() => navigateToBreadcrumb(-1)}
            className={`text-sm px-2 py-1 rounded-md transition-colors ${currentFolderId === null ? "text-foreground font-medium bg-accent" : "text-muted-foreground hover:text-foreground hover:bg-accent"}`}
          >
            Inicio
          </button>
          {breadcrumbs.map((crumb, i) => (
            <div key={crumb.id} className="flex items-center gap-1">
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
              <button
                onClick={() => navigateToBreadcrumb(i)}
                className={`text-sm px-2 py-1 rounded-md transition-colors ${i === breadcrumbs.length - 1 ? "text-foreground font-medium bg-accent" : "text-muted-foreground hover:text-foreground hover:bg-accent"}`}
              >
                {crumb.name}
              </button>
            </div>
          ))}
        </div>

        {/* Admin actions bar */}
        {isAdmin && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setShowCreateFolder(true)}
            >
              <FolderPlus className="w-4 h-4" />
              Nueva carpeta
            </Button>
          </div>
        )}

        {isLoading && (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        )}

        {/* Folders */}
        {folders.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Carpetas</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  className="group flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:border-primary/40 hover:bg-accent/30 transition-all cursor-pointer"
                  onClick={() => navigateToFolder(folder)}
                >
                  <FolderOpen className="w-8 h-8 text-amber-500 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground text-sm truncate">{folder.name}</p>
                    {folder.description && (
                      <p className="text-xs text-muted-foreground truncate">{folder.description}</p>
                    )}
                  </div>
                  {isAdmin && (
                    <button
                      className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-destructive/10 text-destructive transition-all"
                      onClick={(e) => { e.stopPropagation(); setDeleteFolderId(folder.id); }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Files */}
        {currentFolderId !== null && files.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Archivos</p>
            <div className="space-y-2">
              {files.map((file) => (
                <div
                  key={file.id}
                  className="group flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:border-primary/40 hover:bg-accent/30 transition-all"
                >
                  <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center shrink-0">
                    {getMimeIcon(file.mimeType)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground text-sm truncate">{file.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <Badge variant="outline" className="text-xs px-1.5 py-0">
                        {getMimeLabel(file.mimeType)}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{formatBytes(file.fileSize)}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(file.createdAt), { addSuffix: true, locale: es })}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 h-8"
                      onClick={() => setViewingFileId(file.id)}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Ver
                    </Button>
                    {isAdmin && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive hover:text-destructive opacity-0 group-hover:opacity-100"
                        onClick={() => setDeleteFileId(file.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && folders.length === 0 && (currentFolderId === null || files.length === 0) && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <FolderOpen className="w-12 h-12 text-muted-foreground/30 mb-4" />
              <p className="font-medium text-muted-foreground">
                {currentFolderId === null ? "No hay carpetas disponibles" : "Esta carpeta está vacía"}
              </p>
              {isAdmin && (
                <Button
                  variant="outline"
                  className="mt-4 gap-2"
                  onClick={() => currentFolderId ? setShowUpload(true) : setShowCreateFolder(true)}
                >
                  <Plus className="w-4 h-4" />
                  {currentFolderId ? "Subir archivo" : "Crear carpeta"}
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Document Viewer */}
      {viewingFileId && (
        <DocumentViewer
          fileId={viewingFileId}
          onClose={() => setViewingFileId(null)}
        />
      )}

      {/* Create folder dialog */}
      <Dialog open={showCreateFolder} onOpenChange={setShowCreateFolder}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nueva carpeta</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nombre *</Label>
              <Input
                placeholder="Nombre de la carpeta"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && newFolderName.trim() && createFolderMutation.mutate({ name: newFolderName.trim(), description: newFolderDesc || undefined, parentFolderId: currentFolderId ?? undefined })}
              />
            </div>
            <div className="space-y-2">
              <Label>Descripción (opcional)</Label>
              <Input
                placeholder="Descripción breve"
                value={newFolderDesc}
                onChange={(e) => setNewFolderDesc(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateFolder(false)}>Cancelar</Button>
            <Button
              onClick={() => createFolderMutation.mutate({ name: newFolderName.trim(), description: newFolderDesc || undefined, parentFolderId: currentFolderId ?? undefined })}
              disabled={!newFolderName.trim() || createFolderMutation.isPending}
            >
              {createFolderMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Crear carpeta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upload dialog */}
      <Dialog open={showUpload} onOpenChange={(v) => { setShowUpload(v); if (!v) setUploadFile(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Subir archivo</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div
              className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-accent/20 transition-colors"
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadFile ? (
                <div className="flex items-center justify-center gap-3">
                  {getMimeIcon(uploadFile.type)}
                  <div className="text-left">
                    <p className="text-sm font-medium text-foreground">{uploadFile.name}</p>
                    <p className="text-xs text-muted-foreground">{formatBytes(uploadFile.size)}</p>
                  </div>
                  <button
                    className="ml-2 p-1 hover:bg-muted rounded"
                    onClick={(e) => { e.stopPropagation(); setUploadFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                  >
                    <X className="w-3.5 h-3.5 text-muted-foreground" />
                  </button>
                </div>
              ) : (
                <>
                  <Upload className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
                  <p className="text-sm font-medium text-foreground">Haz clic para seleccionar</p>
                  <p className="text-xs text-muted-foreground mt-1">PDF, Excel o Word · Máx. 20 MB</p>
                </>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xls,.xlsx,.doc,.docx"
              className="hidden"
              onChange={handleFileSelect}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowUpload(false)}>Cancelar</Button>
            <Button onClick={handleUpload} disabled={!uploadFile || uploading}>
              {uploading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Subir archivo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete folder confirmation */}
      <AlertDialog open={deleteFolderId !== null} onOpenChange={(v) => !v && setDeleteFolderId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar carpeta?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán todos los archivos y subcarpetas contenidos. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteFolderId && deleteFolderMutation.mutate({ folderId: deleteFolderId })}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete file confirmation */}
      <AlertDialog open={deleteFileId !== null} onOpenChange={(v) => !v && setDeleteFileId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar archivo?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteFileId && deleteFileMutation.mutate({ fileId: deleteFileId })}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
