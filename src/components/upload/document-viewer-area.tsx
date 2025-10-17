import type {
  PdfViewerAreaProps,
  PdfViewerRef,
} from "@/components/upload/pdf-viewer-area";
import {
  CursorAddSelection02Icon,
  Pdf01Icon,
  TextAlignLeftIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ChevronLeft, Undo } from "lucide-react";
import dynamic from "next/dynamic";
import { RefAttributes, useEffect, useRef, useState } from "react";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../ui/tooltip";

// Dynamically load PDF viewer component only on the client
// Updated to properly handle forwardRef type
const PdfViewerArea = dynamic<PdfViewerAreaProps & RefAttributes<PdfViewerRef>>(
  () => import("@/components/upload/pdf-viewer-area"),
  { ssr: false }
);

interface DocumentViewerAreaProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  documentUrl: string;
  extractedClauseData: any;
  onCoordinatesChange?: (coordinates: Record<string, any>) => void;
  onPdfPagesReady?: (pageImages: string[]) => void;
  isAddingHighlight?: boolean;
  onAddHighlightComplete?: () => void;
  onAddHighlight?: () => void;
  coordinates?: Record<string, any>;
  uploadId?: string;
  onReuploadSuccess?: (result?: any) => void; // Callback for successful re-upload
  initialCoordinates?: any; // Initial upload coordinates for red line rendering
  isVerifying?: boolean; // Verification loading state for right sidebar
  isSidebarHidden?: boolean; // Whether the right sidebar is hidden
  highlightedClauseNumber?: number | null; // Clause number to highlight in PDF
  readOnly?: boolean; // New prop for read-only mode
  onViewToggle?: () => void; // Callback to toggle to library view
  isLibraryAvailable?: boolean; // Whether regulation library is available
}

const DocumentViewerArea = ({
  isCollapsed,
  onToggleCollapse,
  documentUrl,
  extractedClauseData,
  onCoordinatesChange,
  onPdfPagesReady,
  isAddingHighlight,
  onAddHighlightComplete,
  onAddHighlight,
  coordinates,
  uploadId,
  onReuploadSuccess,
  initialCoordinates,
  isVerifying: externalIsVerifying,
  isSidebarHidden = false,
  highlightedClauseNumber,
  readOnly,
  onViewToggle,
  isLibraryAvailable = false,
}: DocumentViewerAreaProps) => {
  const [showPdf, setShowPdf] = useState(!isCollapsed);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [canUndo, setCanUndo] = useState(false);

  // Reference to the PDF viewer to access its methods
  const pdfViewerRef = useRef<PdfViewerRef>(null);

  // Handle undo button click
  const handleUndoClick = () => {
    if (pdfViewerRef.current) {
      pdfViewerRef.current.handleUndo();
    }
  };

  // Track whether undo is available
  const handleUndoStatusChange = (canUndo: boolean) => {
    setCanUndo(canUndo);
  };

  // Use external isVerifying state if provided, otherwise use false
  const currentIsVerifying =
    externalIsVerifying !== undefined ? externalIsVerifying : false;

  // Windows-specific error handling
  const isWindows =
    typeof window !== "undefined" && navigator.userAgent.includes("Windows");

  const handlePdfError = (error: any) => {
    console.error("PDF loading error:", error);
    const errorMessage = isWindows
      ? `PDF loading failed on Windows (attempt ${
          retryCount + 1
        }/3). This may be due to browser compatibility issues.`
      : `PDF loading failed (attempt ${retryCount + 1}/3)`;

    setPdfError(errorMessage);

    // Auto-retry on Windows up to 3 times
    if (retryCount < 2) {
      setTimeout(() => {
        setRetryCount((prev) => prev + 1);
        setPdfError(null);
      }, 2000);
    }
  };

  const retryPdfLoad = () => {
    setPdfError(null);
    setRetryCount(0);
  };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (isCollapsed) {
      setShowPdf(false);
    } else {
      // Delay showing PDF until width transition completes (300ms)
      timer = setTimeout(() => {
        setShowPdf(true);
      }, 300);
    }
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [isCollapsed]);

  return (
    <div
      className={`relative group transition-all duration-300 ease-in-out ${
        isCollapsed ? "w-10" : isSidebarHidden ? "w-full" : "w-4/6"
      }`}
    >
      {isCollapsed ? (
        <div className="w-10 h-[calc(100vh-4.3rem)] flex flex-col items-center justify-center bg-neutral-50 dark:bg-neutral-900/50 rounded-l-lg border-r border-neutral-200 dark:border-neutral-800">
          {/* Expand document viewer */}
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onToggleCollapse}
                  className="h-10 w-8 p-0 items-center justify-center gap-1 bg-orange-100 hover:bg-orange-200 border-orange-200 text-orange-700 hover:text-orange-800 dark:bg-orange-400/20 dark:hover:bg-orange-400/30 dark:border-orange-400/30 dark:text-orange-200 dark:hover:text-orange-200 transition-colors"
                >
                  <HugeiconsIcon icon={Pdf01Icon} className="!h-5 !w-5" />
                  {/* <span className="text-[10px] leading-none">PDF</span> */}
                </Button>
              </TooltipTrigger>
              <TooltipContent
                side="right"
                className="bg-white border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 dark:bg-neutral-900"
              >
                <p>Expand Document Viewer</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      ) : (
        <Card className="w-full h-[calc(100vh-4.3rem)]">
          <CardContent className="h-full relative p-0">
            {/* Left side buttons - vertical layout */}
            {
              <div className="absolute top-3 left-3 transition-opacity duration-200 z-10 flex flex-col gap-3">
                {/* Add Line Button */}
                {!readOnly && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onAddHighlight && onAddHighlight()}
                            disabled={!onAddHighlight}
                            className={`h-8 px-3 bg-green-100 dark:bg-green-400/20 backdrop-blur-sm hover:bg-green-100/90 dark:hover:bg-green-400/30 hover:text-green-700 dark:hover:text-green-100 shadow-sm border transition-colors ${
                              isAddingHighlight
                                ? "border-green-600 dark:border-green-400/30 bg-green-100/90 text-green-700 dark:text-green-100"
                                : "border-green-500 dark:border-green-400/30 text-green-700 dark:text-green-100 hover:bg-green-100/90 dark:hover:bg-green-400/30"
                            } disabled:border-neutral-300 disabled:text-neutral-400`}
                          >
                            <HugeiconsIcon icon={CursorAddSelection02Icon} />
                            Add Line
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="bg-white border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 dark:bg-neutral-900">
                        <p>
                          {isAddingHighlight
                            ? "Click on PDF to add highlight"
                            : "Add new highlight to PDF"}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}

                {/* Undo Button */}
                {!readOnly && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleUndoClick}
                            className="h-8 px-3 bg-blue-100 dark:bg-blue-400/20 hover:bg-blue-100/90 dark:hover:bg-blue-400/30 text-blue-700 dark:text-blue-100 border border-blue-500 dark:border-blue-400/30 backdrop-blur-sm disabled:cursor-not-allowed"
                            disabled={!canUndo}
                          >
                            <Undo className="h-4 w-4 mr-1" />
                            Undo
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="bg-white border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 dark:bg-neutral-900">
                        <p>Undo last change</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {/* View Library Button */}
                {window.location.pathname.includes("upload") ? (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onViewToggle && onViewToggle()}
                            disabled={!isLibraryAvailable || !onViewToggle}
                            className={`h-8 px-3 backdrop-blur-sm transition-colors ${
                              onViewToggle
                                ? "bg-pink-100 dark:bg-pink-400/20 hover:bg-pink-100/90 dark:hover:bg-pink-400/30 text-pink-700 dark:text-pink-100 border border-pink-500 dark:border-pink-400/30"
                                : "bg-pink-100 dark:bg-pink-400/20 text-pink-700 dark:text-pink-100 border border-pink-500 dark:border-pink-400/30 cursor-not-allowed"
                            }`}
                          >
                            <HugeiconsIcon
                              icon={TextAlignLeftIcon}
                              className="h-4 w-4 mr-1"
                            />
                            View Library
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="bg-white border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 dark:bg-neutral-900">
                        <p>
                          {!onViewToggle
                            ? "Complete the regulatory library step first"
                            : isLibraryAvailable
                            ? "Switch to regulation library view"
                            : "Complete the regulatory library step first"}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : null}
              </div>
            }

            {/* Control buttons - Right side */}
            <div className="absolute top-3 right-3 transition-opacity duration-200 z-10 flex gap-2">
              {/* Collapse Button */}
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={onToggleCollapse}
                      className="h-8 px-2 gap-1 bg-orange-100 hover:bg-orange-200 border-orange-200 text-orange-700 hover:text-orange-800 dark:bg-orange-400/20 dark:hover:bg-orange-400/30 dark:border-orange-400/30 dark:text-orange-200 dark:hover:text-orange-200 transition-colors"
                    >
                      <ChevronLeft className="h-3 w-3" />
                      <span className="text-xs font-medium">Collapse</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-white border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 dark:bg-neutral-900">
                    <p>Collapse Document Viewer</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            {/* Client-only PDF viewer */}
            <div className="h-full overflow-y-auto p-6 flex items-start justify-center">
              {pdfError ? (
                <div className="flex flex-col items-center justify-center h-full space-y-4 p-8 text-center">
                  <div className="text-red-500 text-lg">⚠️</div>
                  <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                    PDF Loading Error
                  </h3>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md">
                    {pdfError}
                  </p>
                  {isWindows && (
                    <div className="text-xs text-neutral-500 dark:text-neutral-500 bg-yellow-50 dark:bg-yellow-900/20 p-3 rounded-lg max-w-md">
                      <p className="font-medium mb-2">
                        Windows Troubleshooting:
                      </p>
                      <ul className="space-y-1 text-left">
                        <li>
                          • Try using Chrome or Firefox instead of Edge/IE
                        </li>
                        <li>• Clear your browser cache and cookies</li>
                        <li>• Disable browser extensions temporarily</li>
                        <li>
                          • Check if your antivirus is blocking the PDF worker
                        </li>
                      </ul>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button
                      onClick={retryPdfLoad}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      Retry Loading
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => window.location.reload()}
                    >
                      Refresh Page
                    </Button>
                  </div>
                </div>
              ) : (
                showPdf && (
                  <PdfViewerArea
                    ref={pdfViewerRef}
                    pdfUrl={documentUrl}
                    extractedClauseData={extractedClauseData}
                    onCoordinatesChange={onCoordinatesChange}
                    onPdfPagesReady={onPdfPagesReady}
                    isAddingHighlight={isAddingHighlight}
                    onAddHighlightComplete={onAddHighlightComplete}
                    coordinates={coordinates}
                    initialCoordinates={initialCoordinates}
                    isVerifying={currentIsVerifying}
                    onError={handlePdfError}
                    onUndoStatusChange={handleUndoStatusChange}
                    highlightedClauseNumber={highlightedClauseNumber}
                    readOnly={readOnly}
                    uploadId={uploadId}
                  />
                )
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DocumentViewerArea;
