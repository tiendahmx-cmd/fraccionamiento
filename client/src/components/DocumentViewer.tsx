import { useState, useRef, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Loader2, X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, FileText, FileSpreadsheet, File } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

type Props = {
  fileId: number;
  onClose: () => void;
};

export default function DocumentViewer({ fileId, onClose }: Props) {
  const [content, setContent] = useState<{ type: "pdf" | "excel" | "word"; data: string | WorksheetData } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<any>(null);

  const fileViewQuery = trpc.files.getFileViewUrl.useQuery(
    { fileId },
    { retry: false }
  );

  type WorksheetData = { sheets: { name: string; rows: string[][] }[] };

  useEffect(() => {
    if (!fileViewQuery.data) return;
    const { url, mimeType } = fileViewQuery.data;

    const loadFile = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error("Error al cargar el archivo");
        const arrayBuffer = await response.arrayBuffer();

        if (mimeType === "application/pdf") {
          // Load PDF.js dynamically
          const pdfjsLib = await import("pdfjs-dist");
          pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
            "pdfjs-dist/build/pdf.worker.min.mjs",
            import.meta.url
          ).toString();
          const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
          pdfDocRef.current = pdf;
          setPdfTotalPages(pdf.numPages);
          setPdfPage(1);
          setContent({ type: "pdf", data: "" });
        } else if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) {
          const workbook = XLSX.read(arrayBuffer, { type: "array" });
          const sheets = workbook.SheetNames.map((name) => {
            const ws = workbook.Sheets[name];
            const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: "" });
            return { name, rows: rows as string[][] };
          });
          setContent({ type: "excel", data: { sheets } });
        } else if (mimeType.includes("word") || mimeType.includes("msword")) {
          const mammoth = await import("mammoth");
          const result = await mammoth.convertToHtml({ arrayBuffer });
          setContent({ type: "word", data: result.value });
        }
      } catch (err: any) {
        setError(err.message || "Error al cargar el documento");
        toast.error("No se pudo cargar el documento");
      } finally {
        setLoading(false);
      }
    };

    loadFile();
  }, [fileViewQuery.data]);

  // Render PDF page on canvas
  useEffect(() => {
    if (content?.type !== "pdf" || !pdfDocRef.current || !canvasRef.current) return;
    const renderPage = async () => {
      const page = await pdfDocRef.current.getPage(pdfPage);
      const viewport = page.getViewport({ scale: zoom });
      const canvas = canvasRef.current!;
      const ctx = canvas.getContext("2d")!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: ctx, viewport }).promise;
    };
    renderPage();
  }, [content, pdfPage, zoom]);

  const fileInfo = fileViewQuery.data;

  // Prevent right-click, copy, and selection
  useEffect(() => {
    const viewer = document.querySelector('[data-viewer-root]');
    if (!viewer) return;

    const handleContextMenu = (e: Event) => e.preventDefault();
    const handleCopy = (e: Event) => e.preventDefault();
    const handleCut = (e: Event) => e.preventDefault();
    const handleDrag = (e: Event) => e.preventDefault();

    viewer.addEventListener('contextmenu', handleContextMenu);
    viewer.addEventListener('copy', handleCopy);
    viewer.addEventListener('cut', handleCut);
    viewer.addEventListener('dragstart', handleDrag);

    return () => {
      viewer.removeEventListener('contextmenu', handleContextMenu);
      viewer.removeEventListener('copy', handleCopy);
      viewer.removeEventListener('cut', handleCut);
      viewer.removeEventListener('dragstart', handleDrag);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background/95 backdrop-blur" data-viewer-root style={{ userSelect: 'none' }}>
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-border bg-card shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {fileInfo?.mimeType === "application/pdf" && <FileText className="w-4 h-4 text-red-500 shrink-0" />}
          {(fileInfo?.mimeType?.includes("spreadsheet") || fileInfo?.mimeType?.includes("excel")) && <FileSpreadsheet className="w-4 h-4 text-green-600 shrink-0" />}
          {(fileInfo?.mimeType?.includes("word") || fileInfo?.mimeType?.includes("msword")) && <File className="w-4 h-4 text-blue-500 shrink-0" />}
          <span className="font-medium text-sm text-foreground truncate">{fileInfo?.name || "Documento"}</span>
        </div>

        <div className="flex items-center gap-2">
          {content?.type === "pdf" && (
            <>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
                  <ZoomOut className="w-3.5 h-3.5" />
                </Button>
                <span className="text-xs text-muted-foreground w-12 text-center">{Math.round(zoom * 100)}%</span>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
                  <ZoomIn className="w-3.5 h-3.5" />
                </Button>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPdfPage((p) => Math.max(1, p - 1))} disabled={pdfPage <= 1}>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="text-xs text-muted-foreground w-20 text-center">
                  {pdfPage} / {pdfTotalPages}
                </span>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPdfPage((p) => Math.min(pdfTotalPages, p + 1))} disabled={pdfPage >= pdfTotalPages}>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </>
          )}
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-auto p-4 flex items-start justify-center">
        {(loading || fileViewQuery.isLoading) && (
          <div className="flex flex-col items-center justify-center h-full gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Cargando documento...</p>
          </div>
        )}

        {error && !loading && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
            <p className="text-destructive font-medium">Error al cargar el documento</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" onClick={onClose}>Cerrar</Button>
          </div>
        )}

        {/* PDF Viewer */}
        {!loading && !error && content?.type === "pdf" && (
          <div className="shadow-xl rounded-sm overflow-hidden" style={{ userSelect: 'none', WebkitUserSelect: 'none' }}>
            <canvas ref={canvasRef} className="block" style={{ pointerEvents: 'none' }} />
          </div>
        )}

        {/* Excel Viewer */}
        {!loading && !error && content?.type === "excel" && (
          <div style={{ userSelect: 'none', WebkitUserSelect: 'none' }}>
            <ExcelViewer data={content.data as WorksheetData} />
          </div>
        )}

        {/* Word Viewer */}
        {!loading && !error && content?.type === "word" && (
          <div
            className="bg-white text-black rounded-lg shadow-xl p-8 max-w-3xl w-full prose prose-sm max-h-none"
            style={{ minHeight: "60vh", userSelect: 'none', WebkitUserSelect: 'none' }}
            dangerouslySetInnerHTML={{ __html: content.data as string }}
          />
        )}
      </div>
    </div>
  );
}

type WorksheetData = { sheets: { name: string; rows: string[][] }[] };

function ExcelViewer({ data }: { data: WorksheetData }) {
  const [activeSheet, setActiveSheet] = useState(0);
  const sheet = data.sheets[activeSheet];
  if (!sheet) return null;

  const maxCols = Math.max(...sheet.rows.map((r) => r.length), 0);

  return (
    <div className="w-full max-w-6xl bg-white rounded-lg shadow-xl overflow-hidden">
      {/* Sheet tabs */}
      {data.sheets.length > 1 && (
        <div className="flex border-b border-gray-200 bg-gray-50 overflow-x-auto">
          {data.sheets.map((s, i) => (
            <button
              key={s.name}
              onClick={() => setActiveSheet(i)}
              className={`px-4 py-2 text-sm font-medium border-r border-gray-200 whitespace-nowrap transition-colors ${
                i === activeSheet
                  ? "bg-white text-blue-600 border-b-2 border-b-blue-600"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {/* Table */}
      <div className="overflow-auto max-h-[calc(100vh-10rem)]">
        <table className="text-xs border-collapse w-full">
          <tbody>
            {sheet.rows.map((row, ri) => (
              <tr key={ri} className={ri === 0 ? "bg-gray-100 font-semibold" : ri % 2 === 0 ? "bg-gray-50" : "bg-white"}>
                <td className="border border-gray-200 px-2 py-1 text-gray-400 text-right w-8 select-none">{ri + 1}</td>
                {Array.from({ length: maxCols }).map((_, ci) => (
                  <td key={ci} className="border border-gray-200 px-2 py-1 text-gray-800 whitespace-nowrap max-w-xs overflow-hidden text-ellipsis">
                    {row[ci] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {sheet.rows.length === 0 && (
          <div className="p-8 text-center text-gray-500 text-sm">Hoja vacía</div>
        )}
      </div>
    </div>
  );
}
