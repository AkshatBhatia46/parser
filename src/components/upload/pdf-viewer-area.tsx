import { useAutoSaveBoxes } from "@/hooks/use-auto-save-boxes";
import { Loading03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import React, {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Document, Page, pdfjs } from "react-pdf";

if (typeof window !== "undefined") {
  const isWindows = navigator.userAgent.includes("Windows");
  const isEdge = navigator.userAgent.includes("Edg");
  const isIE = navigator.userAgent.includes("Trident");

  if (isWindows || isEdge || isIE) {
    pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
  } else {
    pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.js`;
  }
}

export interface Clause {
  y_bottom: {
    y_bottom: number;
    page_number: number;
    page_height: number;
  };
  markdown: string;
  y_top: {
    y_top: number;
    page_number: number;
    page_height: number;
  };
}

export interface ExtractedClauseData {
  clause_dict: Record<string, Clause>;
}

export interface PdfViewerRef {
  handleUndo: () => void;
  canUndo: boolean;
  highlightClause: (clauseNumber: number) => void;
}

export interface PdfViewerAreaProps {
  pdfUrl: string;
  extractedClauseData: any;
  onCoordinatesChange?: (coordinates: Record<string, any>) => void;
  onPdfPagesReady?: (pageImages: string[]) => void;
  isAddingHighlight?: boolean;
  onAddHighlightComplete?: () => void;
  coordinates?: Record<string, any>;
  initialCoordinates?: any;
  isVerifying?: boolean;
  onError?: (error: any) => void;
  onUndoStatusChange?: (canUndo: boolean) => void;
  highlightedClauseNumber?: number | null;
  readOnly?: boolean;
  uploadId?: string;
}

interface HighlightData {
  top: number;
  bottom: number;
  type?: "metadata" | "clause" | "redline";
  pageHeight: number;
  clauseKey?: string;
  isMultiPage?: boolean;
  multiPageInfo?: {
    startPage: number;
    endPage: number;
    isFirstPage?: boolean;
    isLastPage?: boolean;
    isMiddlePage?: boolean;
  };
}

const ResizableHighlightComponent: React.FC<{
  highlight: HighlightData;
  pageNumber: number;
  index: number;
  scaledWidth: number;
  allHighlights: HighlightData[];
  allPageHighlights: Record<number, HighlightData[]>;
  isFirstBox: boolean;
  shouldGlow?: boolean;
  readOnly?: boolean;
  onResize: (
    pageNumber: number,
    index: number,
    newTopPct: number,
    newHeightPct: number
  ) => void;
  onDelete: (pageNumber: number, index: number) => void;
  onMerge: (
    pageNumber: number,
    index1: number,
    index2: number,
    targetPage?: number
  ) => void;
}> = ({
  highlight,
  pageNumber,
  index,
  scaledWidth,
  allHighlights,
  allPageHighlights,
  isFirstBox,
  shouldGlow = false,
  readOnly = false,
  onResize,
  onDelete,
  onMerge,
}) => {
  const [isResizing, setIsResizing] = useState<"top" | "bottom" | false>(false);
  const [startY, setStartY] = useState(0);
  const [startTopPct, setStartTopPct] = useState(0);
  const [startHeightPct, setStartHeightPct] = useState(0);
  const highlightRef = useRef<HTMLDivElement>(null);

  const topPct = (highlight.top / highlight.pageHeight) * 100;
  const heightPct =
    ((highlight.bottom - highlight.top) / highlight.pageHeight) * 100;

  const findCloseHighlights = () => {
    const threshold = highlight.pageHeight * 0.02;
    const isNewHighlight = highlight.clauseKey?.includes("new_highlight");
    const actualThreshold = isNewHighlight
      ? highlight.pageHeight * 0.01
      : threshold;
    const mergeableHighlights: Array<{
      highlight: HighlightData;
      index: number;
      pageNumber: number;
    }> = [];

    // Check current page highlights - look for boxes above OR multi-page clauses to extend
    allHighlights
      .map((h, i) => ({ highlight: h, index: i, pageNumber }))
      .forEach(({ highlight: h, index: i, pageNumber: p }) => {
        if (i === index) return; // Don't include self

        if (highlight.clauseKey === h.clauseKey) return;

        const distance = Math.abs(h.bottom - highlight.top);
        const isAbove = h.bottom <= highlight.top + actualThreshold;

        const isExtendingMultiPage =
          h.isMultiPage &&
          h.multiPageInfo?.isLastPage === true &&
          pageNumber === (h.multiPageInfo?.endPage || 0) &&
          highlight.top >= h.bottom - actualThreshold &&
          highlight.top <= h.bottom + actualThreshold;
        if ((distance <= actualThreshold && isAbove) || isExtendingMultiPage) {
          mergeableHighlights.push({ highlight: h, index: i, pageNumber: p });
        }
      });

    const prevPageHighlights = allPageHighlights[pageNumber - 1];
    if (prevPageHighlights && prevPageHighlights.length > 0) {
      const validCandidates = prevPageHighlights
        .map((h, i) => ({ highlight: h, index: i }))
        .filter(({ highlight: h }) => {
          if (
            highlight.clauseKey &&
            h.clauseKey &&
            highlight.clauseKey === h.clauseKey
          ) {
            return false;
          }
          return true;
        });

      if (validCandidates.length > 0) {
        const bottomMostCandidate = validCandidates.reduce((prev, current) =>
          current.highlight.bottom > prev.highlight.bottom ? current : prev
        );

        mergeableHighlights.push({
          highlight: bottomMostCandidate.highlight,
          index: bottomMostCandidate.index,
          pageNumber: pageNumber - 1,
        });
      }
    }

    mergeableHighlights.sort((a, b) => {
      const aDistance = Math.abs(a.highlight.bottom - highlight.top);
      const bDistance = Math.abs(b.highlight.bottom - highlight.top);

      return aDistance - bDistance;
    });

    return mergeableHighlights;
  };

  const closeHighlights = useMemo(
    () => findCloseHighlights(),
    [allHighlights, allPageHighlights, highlight, index, pageNumber]
  );

  const handleMouseDown = (e: React.MouseEvent, handle: "top" | "bottom") => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(handle);
    setStartY(e.clientY);
    setStartTopPct(topPct);
    setStartHeightPct(heightPct);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isResizing || !highlightRef.current) return;

    e.preventDefault();

    const containerRect =
      highlightRef.current.parentElement?.getBoundingClientRect();
    if (!containerRect) return;

    const deltaY = e.clientY - startY;
    const containerHeight = containerRect.height;
    const deltaPercent = (deltaY / containerHeight) * 100;

    if (isResizing === "bottom") {
      const newHeightPct = Math.max(1, startHeightPct + deltaPercent);

      const safeToResize = !allHighlights.some((h, i) => {
        if (i === index) return false;

        const isAbove = h.top > highlight.top;
        if (isAbove) {
          const newBottom =
            highlight.top + (newHeightPct / 100) * highlight.pageHeight;
          const wouldGetTooClose = Math.abs(h.top - newBottom) < 5;
          return wouldGetTooClose;
        }
        return false;
      });

      if (safeToResize) {
        onResize(pageNumber, index, startTopPct, newHeightPct);
      }
    } else if (isResizing === "top") {
      const deltaTopPct = Math.min(deltaPercent, startHeightPct - 1);
      const newTopPct = Math.max(0, Math.min(99, startTopPct + deltaTopPct));
      const newHeightPct = Math.max(1, startHeightPct - deltaTopPct);

      const safeToResize = !allHighlights.some((h, i) => {
        if (i === index) return false;

        const isBelow = h.bottom < highlight.bottom;
        if (isBelow) {
          const newTop = (newTopPct / 100) * highlight.pageHeight;
          const wouldGetTooClose = Math.abs(h.bottom - newTop) < 5;
          return wouldGetTooClose;
        }
        return false;
      });

      if (safeToResize) {
        onResize(pageNumber, index, newTopPct, newHeightPct);
      }
    }
  };

  const handleMouseUp = () => {
    setIsResizing(false);
  };

  useEffect(() => {
    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove, {
        passive: false,
      });
      document.addEventListener("mouseup", handleMouseUp);

      document.body.style.cursor = "ns-resize";
      document.body.style.userSelect = "none";

      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
    }
  }, [isResizing, startY, startTopPct, startHeightPct]);

  return (
    <div
      ref={highlightRef}
      className={`group transition-all duration-300 ease-out transform ${
        shouldGlow
          ? "border-2 border-orange-500/90 rounded-xl border-solid mx-2 bg-gradient-to-br from-yellow-100/20 to-orange-100/25 shadow-xl shadow-orange-300/30"
          : isFirstBox
          ? "border border-yellow-500/80 rounded-xl border-solid mx-2 bg-gradient-to-br from-yellow-100/25 to-amber-100/30 hover:from-yellow-200/40 hover:to-amber-200/45 hover:border-yellow-600/90 hover:shadow-xl hover:shadow-yellow-400/35 hover:scale-[1.002] transition-all duration-200"
          : highlight.type === "metadata"
          ? "border border-blue-500/80 rounded-xl border-dashed mx-2 bg-gradient-to-br from-blue-100/20 to-cyan-100/25 hover:from-blue-200/40 hover:to-cyan-200/45 hover:border-blue-700/90 hover:shadow-xl hover:shadow-blue-400/35 hover:scale-[1.002] transition-all duration-200"
          : highlight.type === "redline" && highlight.isMultiPage
          ? "border border-red-600/80 rounded-xl border-solid mx-2 bg-gradient-to-br from-red-100/25 to-pink-100/30 hover:from-red-200/45 hover:to-pink-200/50 hover:border-red-700/90 hover:shadow-xl hover:shadow-red-400/35 hover:scale-[1.002] transition-all duration-200"
          : highlight.type === "redline"
          ? "border border-red-500/80 rounded-xl border-dashed mx-2 bg-gradient-to-br from-red-100/20 to-orange-100/25 hover:from-red-200/40 hover:to-orange-200/45 hover:border-red-700/90 hover:shadow-xl hover:shadow-red-400/35 hover:scale-[1.002] transition-all duration-200"
          : highlight.isMultiPage
          ? "border border-purple-500/80 rounded-xl border-dashed mx-2 bg-gradient-to-br from-purple-100/20 to-violet-100/25 hover:from-purple-200/40 hover:to-violet-200/45 hover:border-purple-700/90 hover:shadow-xl hover:shadow-purple-400/35 hover:scale-[1.002] transition-all duration-200"
          : "border border-pink-500/80 rounded-xl border-dashed mx-2 bg-gradient-to-br from-pink-100/20 to-rose-100/25 hover:from-pink-200/40 hover:to-rose-200/45 hover:border-pink-700/90 hover:shadow-xl hover:shadow-pink-400/35 hover:scale-[1.002] transition-all duration-200"
      } absolute left-0 right-0 cursor-pointer z-10`}
      style={{
        position: "absolute",
        height: `${heightPct}%`,
        top: `${topPct}%`,
        left: 0,
        right: 0,
        cursor: isResizing ? "ns-resize" : "default",
        boxShadow: shouldGlow
          ? "0 0 20px rgba(255, 165, 0, 0.4), 0 0 40px rgba(255, 165, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.2)"
          : "inset 0 1px 0 rgba(255, 255, 255, 0.1)",
        animation: shouldGlow ? "glow-twice 2s ease-in-out" : undefined,
      }}
    >
      {highlight.isMultiPage && highlight.multiPageInfo && (
        <div className="absolute top-2 left-3 text-[11px] bg-gradient-to-br from-purple-500 to-violet-600 text-white px-2 py-1 rounded-lg font-semibold z-20 shadow-lg border border-white/20 opacity-90">
          {highlight.multiPageInfo.startPage}-{highlight.multiPageInfo.endPage}
        </div>
      )}
      {!readOnly &&
        (!highlight.isMultiPage || highlight.multiPageInfo?.isFirstPage) && (
          <div
            className={`absolute -top-2 left-4 right-4 h-4 opacity-0 group-hover:opacity-100 cursor-ns-resize transition-all duration-200 ease-out flex items-center justify-center`}
            onMouseDown={(e) => handleMouseDown(e, "top")}
            style={{ cursor: "ns-resize" }}
          >
            <div
              className={`w-8 h-0.5 rounded-full shadow-sm transition-all duration-200 ease-out hover:w-10 ${
                highlight.type === "metadata"
                  ? "bg-blue-400/70 hover:bg-blue-500"
                  : highlight.type === "redline" && highlight.isMultiPage
                  ? "bg-red-400/70 hover:bg-red-500"
                  : highlight.type === "redline"
                  ? "bg-red-400/70 hover:bg-red-500"
                  : highlight.isMultiPage
                  ? "bg-purple-400/70 hover:bg-purple-500"
                  : "bg-pink-400/70 hover:bg-pink-500"
              }`}
            />
          </div>
        )}

      {!readOnly &&
        (!highlight.isMultiPage || highlight.multiPageInfo?.isLastPage) && (
          <div
            className={`absolute -bottom-2 left-4 right-4 h-4 opacity-0 group-hover:opacity-100 cursor-ns-resize transition-all duration-200 ease-out flex items-center justify-center`}
            onMouseDown={(e) => handleMouseDown(e, "bottom")}
            style={{ cursor: "ns-resize" }}
          >
            <div
              className={`w-8 h-0.5 rounded-full shadow-sm transition-all duration-200 ease-out hover:w-10 ${
                highlight.type === "metadata"
                  ? "bg-blue-400/70 hover:bg-blue-500"
                  : highlight.type === "redline" && highlight.isMultiPage
                  ? "bg-red-400/70 hover:bg-red-500"
                  : highlight.type === "redline"
                  ? "bg-red-400/70 hover:bg-red-500"
                  : highlight.isMultiPage
                  ? "bg-purple-400/70 hover:bg-purple-500"
                  : "bg-pink-400/70 hover:bg-pink-500"
              }`}
            />
          </div>
        )}

      {!readOnly && (
        <div className="absolute top-1 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200 ease-out">
          {closeHighlights.length > 0 &&
            (!highlight.isMultiPage || highlight.multiPageInfo?.isFirstPage) &&
            !(
              highlight.clauseKey?.includes("new_highlight") &&
              closeHighlights.some((h) =>
                h.highlight.clauseKey?.includes("new_highlight")
              )
            ) && (
              <div className="relative group/merge">
                <div
                  className="w-4 h-4 cursor-pointer flex items-center justify-center rounded-full text-[10px] font-bold bg-gradient-to-br from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white shadow-md hover:shadow-lg transform transition-all duration-200 ease-out hover:scale-110"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();

                    const currentPageHighlights =
                      allPageHighlights[pageNumber] || [];
                    const currentIndex = currentPageHighlights.findIndex(
                      (h) =>
                        h.top === highlight.top &&
                        h.bottom === highlight.bottom &&
                        h.clauseKey === highlight.clauseKey
                    );

                    const target = closeHighlights[0];
                    const targetPageHighlights =
                      allPageHighlights[target.pageNumber] || [];
                    const targetIndex = targetPageHighlights.findIndex(
                      (h) =>
                        h.top === target.highlight.top &&
                        h.bottom === target.highlight.bottom &&
                        h.clauseKey === target.highlight.clauseKey
                    );

                    console.log("Selected merge target:", {
                      current: `${highlight.top}-${highlight.bottom} (${highlight.clauseKey}, index: ${currentIndex})`,
                      target: `${target.highlight.top}-${target.highlight.bottom} (${target.highlight.clauseKey}, index: ${targetIndex})`,
                      currentPage: pageNumber,
                      targetPage: target.pageNumber,
                    });

                    if (currentIndex >= 0 && targetIndex >= 0) {
                      let isValidMerge = false;

                      const isNewHighlight =
                        highlight.clauseKey?.includes("new_highlight");
                      const isNewTarget =
                        target.highlight.clauseKey?.includes("new_highlight");

                      if (isNewHighlight || isNewTarget) {
                        const currentTimestamp = isNewHighlight
                          ? parseInt(
                              highlight.clauseKey?.split("_").pop() || "0"
                            )
                          : 0;
                        const targetTimestamp = isNewTarget
                          ? parseInt(
                              target.highlight.clauseKey?.split("_").pop() ||
                                "0"
                            )
                          : 0;
                        const now = Date.now();

                        if (
                          (isNewHighlight && now - currentTimestamp < 5000) ||
                          (isNewTarget && now - targetTimestamp < 5000)
                        ) {
                          return;
                        }
                      }

                      if (target.pageNumber < pageNumber) {
                        isValidMerge = true;
                      } else if (target.pageNumber === pageNumber) {
                        const isAbove =
                          target.highlight.bottom <= highlight.top + 1;
                        const isExtendingMultiPage =
                          target.highlight.isMultiPage &&
                          target.highlight.multiPageInfo?.isLastPage === true &&
                          pageNumber ===
                            (target.highlight.multiPageInfo?.endPage || 0) &&
                          highlight.top >= target.highlight.bottom - 10 &&
                          highlight.top <= target.highlight.bottom + 10;

                        isValidMerge = isAbove || Boolean(isExtendingMultiPage);
                      } else {
                        isValidMerge = false;
                      }

                      if (isValidMerge) {
                        onMerge(
                          pageNumber,
                          currentIndex,
                          targetIndex,
                          target.pageNumber
                        );
                      }
                    }
                  }}
                >
                  ⋈
                </div>
                <div className="absolute bottom-full right-0 mb-1 px-2 py-1 text-xs text-white bg-neutral-800 rounded shadow-lg opacity-0 group-hover/merge:opacity-100 transition-opacity duration-200 whitespace-nowrap pointer-events-none z-50">
                  {closeHighlights.some((h) => h.pageNumber !== pageNumber)
                    ? "Merge with box above (cross-page)"
                    : "Merge with box above"}
                </div>
              </div>
            )}

          <div className="relative group/delete">
            <div
              className={`w-4 h-4 cursor-pointer flex items-center justify-center rounded-full text-[10px] font-bold shadow-md hover:shadow-lg transform transition-all duration-200 ease-out hover:scale-110 ${
                highlight.type === "metadata"
                  ? "bg-gradient-to-br from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white"
                  : highlight.type === "redline"
                  ? "bg-gradient-to-br from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white"
                  : highlight.isMultiPage
                  ? "bg-gradient-to-br from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white"
                  : "bg-gradient-to-br from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white"
              }`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDelete(pageNumber, index);
              }}
            >
              ×
            </div>
            <div className="absolute bottom-full right-0 mb-1 px-2 py-1 text-xs text-white bg-neutral-800 rounded shadow-lg opacity-0 group-hover/delete:opacity-100 transition-opacity duration-200 whitespace-nowrap pointer-events-none z-50">
              Delete box
            </div>
          </div>
        </div>
      )}

      <div
        className={`absolute top-1 left-3 text-sm opacity-0 group-hover:opacity-80 pointer-events-none transition-all duration-300 ease-out ${
          highlight.type === "metadata"
            ? "text-blue-400"
            : highlight.type === "redline"
            ? "text-orange-400"
            : "text-rose-400"
        }`}
        style={{ textShadow: "0 1px 3px rgba(0, 0, 0, 0.3)" }}
      >
        ⌃
      </div>
      <div
        className={`absolute bottom-1 left-3 text-sm opacity-0 group-hover:opacity-80 pointer-events-none transition-all duration-300 ease-out ${
          highlight.type === "metadata"
            ? "text-blue-400"
            : highlight.type === "redline"
            ? "text-orange-400"
            : "text-rose-400"
        }`}
        style={{ textShadow: "0 1px 3px rgba(0, 0, 0, 0.3)" }}
      >
        ⌄
      </div>
    </div>
  );
};

const ResizableHighlight = memo(ResizableHighlightComponent);

const PDF_SCALE = 1;

// Convert to forwardRef to expose methods to parent
const PdfViewerArea = forwardRef<PdfViewerRef, PdfViewerAreaProps>(
  (
    {
      pdfUrl,
      extractedClauseData,
      onCoordinatesChange,
      onPdfPagesReady,
      isAddingHighlight = false,
      onAddHighlightComplete,
      coordinates,
      initialCoordinates,
      isVerifying = false,
      onError,
      onUndoStatusChange,
      highlightedClauseNumber,
      readOnly = false,
      uploadId,
    },
    ref
  ) => {
    // State for dynamic highlights (resizable/editable)
    const [dynamicHighlights, setDynamicHighlights] = useState<
      Record<number, HighlightData[]>
    >({});
    const [highlightedClauseBox, setHighlightedClauseBox] = useState<
      number | null
    >(null);
    const [showClauseGlow, setShowClauseGlow] = useState(false);

    const { autoSave, cleanup } = useAutoSaveBoxes({
      uploadId,
      debounceMs: 1000,
      enabled: !readOnly && !!uploadId,
    });

    // Auto-highlight specific clause when prop changes
    useEffect(() => {
      if (
        highlightedClauseNumber !== null &&
        highlightedClauseNumber !== undefined
      ) {
        // Clear any existing highlights first
        setShowClauseGlow(false);
        setHighlightedClauseBox(null);

        // Set new highlight after a brief delay for smoother transition
        const highlightTimeout = setTimeout(() => {
          setHighlightedClauseBox(highlightedClauseNumber);
          setShowClauseGlow(true);

          // Auto-scroll to the highlighted clause
          const scrollTimeout = setTimeout(() => {
            const clauseElement = document.querySelector(
              `[data-clause-number="${highlightedClauseNumber}"]`
            );
            if (clauseElement) {
              clauseElement.scrollIntoView({
                behavior: "smooth",
                block: "center",
                inline: "center",
              });
            }
          }, 150);

          return () => clearTimeout(scrollTimeout);
        }, 50);

        // Stop glowing after 4 seconds (slightly longer for better UX)
        const glowTimeout = setTimeout(() => {
          setShowClauseGlow(false);
        }, 4000);

        return () => {
          clearTimeout(highlightTimeout);
          clearTimeout(glowTimeout);
        };
      } else {
        // Clear highlights when prop is null
        setHighlightedClauseBox(null);
        setShowClauseGlow(false);
      }
    }, [highlightedClauseNumber]);

    // History stack for undo functionality
    const [highlightsHistory, setHighlightsHistory] = useState<
      Array<Record<number, HighlightData[]>>
    >([]);
    const [canUndo, setCanUndo] = useState(false);

    // Function to push current state to history before making changes
    const saveToHistory = (currentState: Record<number, HighlightData[]>) => {
      // Deep clone the current state to avoid reference issues
      const stateCopy = JSON.parse(JSON.stringify(currentState));
      setHighlightsHistory((prev) => [...prev, stateCopy]);
      setCanUndo(true);

      // Notify parent of undo status change
      if (onUndoStatusChange) {
        onUndoStatusChange(true);
      }
    };

    // Undo function to restore previous state
    const handleUndo = () => {
      if (highlightsHistory.length > 0) {
        // Get the last state from history
        const previousState = highlightsHistory[highlightsHistory.length - 1];

        // Restore that state
        setDynamicHighlights(previousState);

        // Remove the used state from history
        setHighlightsHistory((prev) => prev.slice(0, -1));

        // Update canUndo
        const newCanUndo = highlightsHistory.length > 1;
        setCanUndo(newCanUndo);

        // Notify parent of undo status change
        if (onUndoStatusChange) {
          onUndoStatusChange(newCanUndo);
        }

        isUpdatingRef.current = false;
      }
    };

    // Expose methods to parent component via ref
    useImperativeHandle(
      ref,
      () => ({
        handleUndo,
        canUndo,
        highlightClause: (clauseNumber: number) => {
          setHighlightedClauseBox(clauseNumber);
          setShowClauseGlow(true);
          setTimeout(() => setShowClauseGlow(false), 4000);
        },
      }),
      [handleUndo, canUndo]
    );

    // Initialize from external coordinates only once
    const hasInitializedFromCoordinates = useRef(false);
    const isUpdatingRef = useRef(false); // Track if we're updating from external coordinates
    const processingExternalCoordinates = useRef(false); // Additional protection flag

    // Process coordinates from new API format and create simple line indicators
    const processCoordinatesFromNewFormat = (coords: any) => {
      if (!coords || !coords.clause_dict) return {};

      // First collect all highlights with their positions
      const allHighlights: Array<{
        top: number;
        bottom: number;
        pageNumber: number;
        pageHeight: number;
      }> = [];

      // Process each clause in the clause_dict to collect highlights
      Object.entries(coords.clause_dict).forEach(
        ([clauseId, clauseData]: [string, any]) => {
          if (!clauseData?.pages || !Array.isArray(clauseData.pages)) return;

          // Sort pages by page number to ensure correct processing order
          const sortedPages = clauseData.pages.sort(
            (a: any, b: any) => a.page - b.page
          );

          sortedPages.forEach((pageData: any, pageIndex: number) => {
            const {
              page: pageNumber,
              height: pageHeight,
              red_lines,
            } = pageData;

            if (!pageNumber || !pageHeight || !Array.isArray(red_lines)) return;

            // Create consecutive highlight boxes from red_lines
            for (let i = 0; i < red_lines.length - 1; i++) {
              // Each box goes from red_lines[i] to red_lines[i+1]
              const top = red_lines[i];
              const bottom = red_lines[i + 1];

              allHighlights.push({
                top,
                bottom,
                pageNumber,
                pageHeight,
              });
            }

            // If there's a last red_line, extend it to the bottom of the page
            if (red_lines.length > 0) {
              const lastTop = red_lines[red_lines.length - 1];
              if (lastTop < pageHeight) {
                allHighlights.push({
                  top: lastTop,
                  bottom: pageHeight,
                  pageNumber,
                  pageHeight,
                });
              }
            }
          });
        }
      );

      // Sort all highlights by position (page first, then top position)
      allHighlights.sort((a, b) => {
        if (a.pageNumber !== b.pageNumber) {
          return a.pageNumber - b.pageNumber;
        }
        return a.top - b.top;
      });

      // Now create the highlights with simple sequential clause keys
      const newDynamicHighlights: Record<number, HighlightData[]> = {};

      allHighlights.forEach((highlight, index) => {
        const pageNumber = highlight.pageNumber;

        if (!newDynamicHighlights[pageNumber]) {
          newDynamicHighlights[pageNumber] = [];
        }

        newDynamicHighlights[pageNumber].push({
          top: highlight.top,
          bottom: highlight.bottom,
          type: "clause",
          pageHeight: highlight.pageHeight,
          clauseKey: `clause_${index + 1}`, // Simple sequential key
          isMultiPage: false,
        });
      });

      return newDynamicHighlights;
    };

    // Convert clause entries with null checks (memoized)
    const clauseEntries = useMemo(
      () =>
        extractedClauseData?.clause_dict
          ? (Object.entries(extractedClauseData.clause_dict) as [
              string,
              Clause
            ][])
          : [],
      [extractedClauseData]
    );

    // Map: pageNumber -> page data (memoized)
    const pagesData = useMemo(() => {
      const localPagesData: Record<
        number,
        {
          pageHeight: number;
          highlights: Array<{
            top: number;
            bottom: number;
            type?: "metadata" | "clause";
            clauseKey?: string;
            isMultiPage?: boolean;
            multiPageInfo?: {
              startPage: number;
              endPage: number;
              isFirstPage?: boolean;
              isLastPage?: boolean;
              isMiddlePage?: boolean;
            };
          }>;
        }
      > = {};

      clauseEntries.forEach(([key, item]) => {
        if (!item || !item.y_top || !item.y_bottom) {
          console.warn(`Invalid clause data for key: ${key}`);
          return;
        }

        const { y_top, y_bottom } = item;

        if (
          typeof y_top.page_number !== "number" ||
          typeof y_bottom.page_number !== "number" ||
          typeof y_top.page_height !== "number" ||
          typeof y_bottom.page_height !== "number" ||
          typeof y_top.y_top !== "number" ||
          typeof y_bottom.y_bottom !== "number"
        ) {
          console.warn(`Invalid clause properties for key: ${key}`);
          return;
        }

        if (key === "metadata") {
          if (!localPagesData[y_bottom.page_number]) {
            localPagesData[y_bottom.page_number] = {
              pageHeight: y_bottom.page_height,
              highlights: [],
            };
          }
          localPagesData[y_bottom.page_number].highlights.push({
            top: y_top.y_top,
            bottom: y_bottom.y_bottom,
            type: "metadata",
            clauseKey: "metadata",
            isMultiPage: false,
          });
          return;
        }

        const startPage = y_top.page_number;
        const endPage = y_bottom.page_number;
        for (let page = startPage; page <= endPage; page++) {
          let pageHeight: number;
          if (page === startPage && page === endPage) {
            pageHeight = y_top.page_height;
          } else if (page === startPage) {
            pageHeight = y_top.page_height;
          } else if (page === endPage) {
            pageHeight = y_bottom.page_height;
          } else {
            pageHeight = y_top.page_height;
          }

          if (typeof pageHeight !== "number" || pageHeight <= 0) {
            console.warn(`Invalid pageHeight for page ${page}:`);
            pageHeight = 800;
          }

          if (!localPagesData[page]) {
            localPagesData[page] = { pageHeight, highlights: [] };
          }
          let top: number, bottom: number;
          if (page === startPage && page === endPage) {
            top = y_top.y_top;
            bottom = y_bottom.y_bottom;
          } else if (page === startPage) {
            top = y_top.y_top;
            bottom = pageHeight;
          } else if (page === endPage) {
            top = 0;
            bottom = y_bottom.y_bottom;
          } else {
            top = 0;
            bottom = pageHeight;
          }
          localPagesData[page].highlights.push({
            top,
            bottom,
            type: "clause",
            clauseKey: key,
            isMultiPage: startPage !== endPage,
            multiPageInfo:
              startPage !== endPage
                ? {
                    startPage,
                    endPage,
                    isFirstPage: page === startPage,
                    isLastPage: page === endPage,
                    isMiddlePage: page !== startPage && page !== endPage,
                  }
                : undefined,
          });
          localPagesData[page].pageHeight = pageHeight;
        }
      });

      return localPagesData;
    }, [clauseEntries]);

    // Derive dynamicHighlights from pagesData instead of using useEffect (memoized)
    const derivedHighlights = useMemo(
      () =>
        Object.keys(pagesData).length > 0
          ? Object.entries(pagesData).reduce((acc, [pageNum, pageData]) => {
              const pageNumber = parseInt(pageNum);
              acc[pageNumber] = pageData.highlights.map((highlight, index) => ({
                top: highlight.top,
                bottom: highlight.bottom,
                type: highlight.type || "clause",
                pageHeight: pageData.pageHeight,
                clauseKey: highlight.clauseKey ?? `clause_${index + 1}`,
                isMultiPage: highlight.isMultiPage ?? false,
                multiPageInfo: highlight.multiPageInfo,
              }));
              return acc;
            }, {} as Record<number, HighlightData[]>)
          : {},
      [pagesData]
    );

    // Use derived highlights if no dynamic highlights exist yet (memoized)
    const effectiveHighlights = useMemo(
      () =>
        Object.keys(dynamicHighlights).length > 0
          ? dynamicHighlights
          : derivedHighlights,
      [dynamicHighlights, derivedHighlights]
    );

    // Memoized sorted entries for highlights to avoid repeated sorts in render and calculators
    const dynamicHighlightEntriesSorted = useMemo(
      () =>
        Object.entries(dynamicHighlights).sort(
          (a, b) => parseInt(a[0]) - parseInt(b[0])
        ),
      [dynamicHighlights]
    );

    const effectiveHighlightEntriesSorted = useMemo(
      () =>
        Object.entries(effectiveHighlights).sort(
          (a, b) => parseInt(a[0]) - parseInt(b[0])
        ),
      [effectiveHighlights]
    );

    // State to track total number of pages
    const [totalPages, setTotalPages] = useState<number>(0);

    // Render all pages (not just ones with data) to allow adding highlights anywhere (memoized)
    const pagesToRender = useMemo(
      () =>
        totalPages > 0
          ? Array.from({ length: totalPages }, (_, i) => i + 1)
          : Object.keys(pagesData)
              .map(Number)
              .sort((a, b) => a - b),
      [totalPages, pagesData]
    );

    const containerRef = useRef<HTMLDivElement>(null);
    // Keep a ref to each page wrapper for scrolling
    const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
    const [width, setWidth] = useState<number>(0);
    const scaledWidth = Math.floor(width * PDF_SCALE);
    const [loading, setLoading] = useState<boolean>(true);
    // Virtualization: track visible pages
    const [visiblePages, setVisiblePages] = useState<Set<number>>(new Set());
    const VIRTUALIZATION_BUFFER = 2;
    const defaultPageHeightEstimate = useMemo(
      () => Math.max(300, Math.floor(scaledWidth * 1.3)),
      [scaledWidth]
    );

    // Track if we're currently updating to prevent infinite loops
    const coordinatesRef = useRef<string>("");

    useEffect(() => {
      if (coordinates && Object.keys(coordinates).length > 0) {
        const currentCoordinatesHash = JSON.stringify(coordinates);
        const hasCoordinatesChanged =
          coordinatesRef.current !== currentCoordinatesHash;

        if (hasCoordinatesChanged || !hasInitializedFromCoordinates.current) {
          coordinatesRef.current = currentCoordinatesHash;
          hasInitializedFromCoordinates.current = true;
          isUpdatingRef.current = true; // Prevent coordinate update back to parent
          processingExternalCoordinates.current = true; // Additional protection

          let newDynamicHighlights: Record<number, HighlightData[]> = {};

          // Check coordinate format and process accordingly
          if (coordinates.clause_dict) {
            const clauseDict = coordinates.clause_dict;
            const firstClauseKey = Object.keys(clauseDict)[0];
            const firstClause = clauseDict[firstClauseKey];

            if (
              firstClause &&
              firstClause.pages &&
              Array.isArray(firstClause.pages)
            ) {
              newDynamicHighlights =
                processCoordinatesFromNewFormat(coordinates);
            } else if (
              firstClause &&
              firstClause.y_top &&
              firstClause.y_bottom
            ) {
              // Process y_top/y_bottom format directly inline
              Object.entries(clauseDict).forEach(
                ([key, coordData]: [string, any]) => {
                  if (coordData && typeof coordData === "object") {
                    if (
                      "y_top" in coordData &&
                      typeof coordData.y_top === "object" &&
                      "y_bottom" in coordData &&
                      typeof coordData.y_bottom === "object"
                    ) {
                      const startPage = coordData.y_top.page_number;
                      const endPage = coordData.y_bottom.page_number;
                      const isMultiPage = startPage !== endPage;

                      if (isMultiPage) {
                        for (let page = startPage; page <= endPage; page++) {
                          let top: number, bottom: number, pageHeight: number;

                          if (page === startPage) {
                            top = coordData.y_top.y_top;
                            bottom = coordData.y_top.page_height;
                            pageHeight = coordData.y_top.page_height;
                          } else if (page === endPage) {
                            top = 0;
                            bottom = coordData.y_bottom.y_bottom;
                            pageHeight = coordData.y_bottom.page_height;
                          } else {
                            top = 0;
                            bottom = coordData.y_top.page_height;
                            pageHeight = coordData.y_top.page_height;
                          }

                          if (!newDynamicHighlights[page]) {
                            newDynamicHighlights[page] = [];
                          }

                          newDynamicHighlights[page].push({
                            top,
                            bottom,
                            type: key.includes("metadata")
                              ? "metadata"
                              : "clause",
                            pageHeight,
                            clauseKey: key,
                            isMultiPage: true,
                            multiPageInfo: {
                              startPage,
                              endPage,
                              isFirstPage: page === startPage,
                              isLastPage: page === endPage,
                              isMiddlePage:
                                page !== startPage && page !== endPage,
                            },
                          });
                        }
                      } else {
                        const pageNumber = startPage;
                        const pageHeight =
                          coordData.y_top.page_height ||
                          coordData.page_height ||
                          1000;

                        if (!newDynamicHighlights[pageNumber]) {
                          newDynamicHighlights[pageNumber] = [];
                        }

                        newDynamicHighlights[pageNumber].push({
                          top: coordData.y_top.y_top,
                          bottom: coordData.y_bottom.y_bottom,
                          type: key.includes("metadata")
                            ? "metadata"
                            : "clause",
                          pageHeight,
                          clauseKey: key,
                          isMultiPage: false,
                        });
                      }
                    }
                  }
                }
              );
            }
          } else {
            Object.entries(coordinates).forEach(
              ([key, coordData]: [string, any]) => {
                if (coordData && typeof coordData === "object") {
                  // Handle old API format with y_top and y_bottom objects
                  if (
                    "y_top" in coordData &&
                    typeof coordData.y_top === "object" &&
                    "y_bottom" in coordData &&
                    typeof coordData.y_bottom === "object"
                  ) {
                    const startPage = coordData.y_top.page_number;
                    const endPage = coordData.y_bottom.page_number;
                    const isMultiPage = startPage !== endPage;

                    // Handle multi-page clauses
                    if (isMultiPage) {
                      for (let page = startPage; page <= endPage; page++) {
                        let top: number, bottom: number, pageHeight: number;

                        if (page === startPage) {
                          // First page: from y_top to bottom of page
                          top = coordData.y_top.y_top;
                          bottom = coordData.y_top.page_height;
                          pageHeight = coordData.y_top.page_height;
                        } else if (page === endPage) {
                          // Last page: from top of page to y_bottom
                          top = 0;
                          bottom = coordData.y_bottom.y_bottom;
                          pageHeight = coordData.y_bottom.page_height;
                        } else {
                          // Middle pages: full page
                          top = 0;
                          bottom = coordData.y_top.page_height; // Use consistent page height
                          pageHeight = coordData.y_top.page_height;
                        }

                        if (!newDynamicHighlights[page]) {
                          newDynamicHighlights[page] = [];
                        }

                        newDynamicHighlights[page].push({
                          top,
                          bottom,
                          type: key.includes("metadata")
                            ? "metadata"
                            : "clause",
                          pageHeight,
                          clauseKey: key,
                          isMultiPage: true,
                          multiPageInfo: {
                            startPage,
                            endPage,
                            isFirstPage: page === startPage,
                            isLastPage: page === endPage,
                            isMiddlePage:
                              page !== startPage && page !== endPage,
                          },
                        });
                      }
                    } else {
                      // Single page clause
                      const pageNumber = startPage;
                      const pageHeight =
                        coordData.y_top.page_height ||
                        coordData.page_height ||
                        1000;

                      if (!newDynamicHighlights[pageNumber]) {
                        newDynamicHighlights[pageNumber] = [];
                      }

                      newDynamicHighlights[pageNumber].push({
                        top: coordData.y_top.y_top,
                        bottom: coordData.y_bottom.y_bottom,
                        type: key.includes("metadata") ? "metadata" : "clause",
                        pageHeight,
                        clauseKey: key,
                        isMultiPage: false,
                      });
                    }
                  } else if ("page_number" in coordData) {
                    // Old simple format fallback
                    const pageNumber = coordData.page_number as number;
                    const pageHeight =
                      (coordData.page_height as number) || 1000;

                    if (!newDynamicHighlights[pageNumber]) {
                      newDynamicHighlights[pageNumber] = [];
                    }

                    newDynamicHighlights[pageNumber].push({
                      top: (coordData.top as number) || 0,
                      bottom: (coordData.bottom as number) || 100,
                      type: key.includes("metadata") ? "metadata" : "clause",
                      pageHeight,
                      clauseKey: key,
                      isMultiPage: false,
                    });
                  }
                }
              }
            );
          }

          setDynamicHighlights(newDynamicHighlights);

          setTimeout(() => {
            isUpdatingRef.current = false;
            processingExternalCoordinates.current = false;
          }, 500);
        }
      }
    }, [coordinates]); // Only depend on coordinates, not the hash

    // Extract updated coordinates and convert to y_top/y_bottom format for reupload
    // CRITICAL: Preserve multi-page merges by emitting a single clause spanning start->end pages
    const extractCoordinates = () => {
      const coordinates: Record<string, any> = { clause_dict: {} };

      type SingleUnit = {
        kind: "single";
        pageNumber: number;
        top: number;
        bottom: number;
        pageHeight: number;
      };

      type MultiUnit = {
        kind: "multi";
        startPage: number;
        endPage: number;
        startTop: number;
        endBottom: number;
        startPageHeight: number;
        endPageHeight: number;
      };

      const clauseUnits: Array<SingleUnit | MultiUnit> = [];
      let metadataHighlight: { highlight: any; pageNumber: number } | null =
        null;

      // Group multi-page highlights by clauseKey
      const multiPageGroups = new Map<
        string,
        {
          startPage: number;
          endPage: number;
          startTop: number;
          endBottom: number;
          startPageHeight: number;
          endPageHeight: number;
        }
      >();

      Object.entries(dynamicHighlights).forEach(([pageNum, highlights]) => {
        const pageNumber = parseInt(pageNum);
        highlights.forEach((h) => {
          if (h.type === "metadata") {
            metadataHighlight = { highlight: h, pageNumber };
            return;
          }

          if (h.isMultiPage && h.clauseKey) {
            const existing = multiPageGroups.get(h.clauseKey) || {
              startPage: Number.POSITIVE_INFINITY,
              endPage: Number.NEGATIVE_INFINITY,
              startTop: 0,
              endBottom: 0,
              startPageHeight: 0,
              endPageHeight: 0,
            };

            if (pageNumber < existing.startPage) {
              existing.startPage = pageNumber;
              existing.startTop = Math.round(h.top);
              existing.startPageHeight = h.pageHeight;
            }
            if (pageNumber > existing.endPage) {
              existing.endPage = pageNumber;
              existing.endBottom = Math.round(h.bottom);
              existing.endPageHeight = h.pageHeight;
            }

            multiPageGroups.set(h.clauseKey, existing);
            return;
          }

          if (h.type === "clause" || h.type === "redline") {
            clauseUnits.push({
              kind: "single",
              pageNumber,
              top: Math.round(h.top),
              bottom: Math.round(h.bottom),
              pageHeight: h.pageHeight,
            });
          }
        });
      });

      // Turn multi-page groups into units
      multiPageGroups.forEach((g) => {
        if (Number.isFinite(g.startPage) && Number.isFinite(g.endPage)) {
          clauseUnits.push({
            kind: "multi",
            startPage: g.startPage,
            endPage: g.endPage,
            startTop: g.startTop,
            endBottom: g.endBottom,
            startPageHeight: g.startPageHeight,
            endPageHeight: g.endPageHeight,
          });
        }
      });

      // Process metadata first (special fixed key)
      if (metadataHighlight) {
        const { highlight, pageNumber } = metadataHighlight as {
          highlight: any;
          pageNumber: number;
        };
        coordinates.clause_dict.metadata = {
          y_bottom: {
            y_bottom: Math.round(highlight.bottom),
            page_number: pageNumber,
            page_height: highlight.pageHeight,
          },
          y_top: {
            y_top: Math.round(highlight.top),
            page_number: pageNumber,
            page_height: highlight.pageHeight,
          },
          page_height: highlight.pageHeight,
          page_number: pageNumber,
        };
      }

      // Normalize for ordering: compute a sortable key for every unit
      const sortableUnits = clauseUnits.map((u) => {
        if (u.kind === "single") {
          return {
            sortPage: u.pageNumber,
            sortTop: u.top,
            unit: u,
          };
        }
        return {
          sortPage: u.startPage,
          sortTop: u.startTop,
          unit: u,
        };
      });

      sortableUnits.sort((a, b) => {
        if (a.sortPage !== b.sortPage) return a.sortPage - b.sortPage;
        return a.sortTop - b.sortTop;
      });

      // Emit sequential keys in y_top/y_bottom format
      let seq = 1;
      for (const { unit } of sortableUnits) {
        const key = `clause_${seq++}`;
        if (unit.kind === "single") {
          coordinates.clause_dict[key] = {
            y_top: {
              y_top: unit.top,
              page_number: unit.pageNumber,
              page_height: unit.pageHeight,
            },
            y_bottom: {
              y_bottom: unit.bottom,
              page_number: unit.pageNumber,
              page_height: unit.pageHeight,
            },
            page_height: unit.pageHeight,
            page_number: unit.pageNumber,
          };
        } else {
          coordinates.clause_dict[key] = {
            y_top: {
              y_top: unit.startTop,
              page_number: unit.startPage,
              page_height: unit.startPageHeight,
            },
            y_bottom: {
              y_bottom: unit.endBottom,
              page_number: unit.endPage,
              page_height: unit.endPageHeight,
            },
          };
        }
      }

      coordinates.clause_s3_url = "";

      return coordinates;
    };

    // Helper function to check if this is the first box (metadata/circular information) across all pages
    const isFirstBox = (currentPageNumber: number, currentIndex: number) => {
      const currentHighlight =
        dynamicHighlights[currentPageNumber]?.[currentIndex];
      if (!currentHighlight) return false;

      // MULTI-PAGE METADATA FIX: Check if this highlight is a metadata box
      // Metadata boxes should be labeled as "Circular Information" regardless of page
      if (currentHighlight.type === "metadata") {
        return true;
      }

      // Also check for metadata by clauseKey pattern (backup check)
      if (currentHighlight.clauseKey?.includes("metadata")) {
        return true;
      }

      // For multi-page highlights, check if this belongs to the first logical box
      // by finding the metadata box across all pages
      const allPages = Object.keys(dynamicHighlights)
        .map(Number)
        .filter(
          (pageNum) =>
            dynamicHighlights[pageNum] && dynamicHighlights[pageNum].length > 0
        )
        .sort((a, b) => a - b);

      if (allPages.length === 0) return false;

      // Find the metadata/first box across all pages by checking the first page first
      const firstPage = allPages[0];
      const firstPageHighlights = dynamicHighlights[firstPage];

      if (!firstPageHighlights || firstPageHighlights.length === 0)
        return false;

      // Find the original first box on the first page (topmost non-new highlight)
      const originalHighlights = firstPageHighlights.filter(
        (h) => !h.clauseKey?.includes("new_highlight")
      );

      let firstBoxClauseKey: string | undefined;

      if (originalHighlights.length > 0) {
        // Get the topmost original highlight
        let topMostOriginalIndex = -1;
        let minTopOriginal = Number.MAX_VALUE;

        for (let i = 0; i < firstPageHighlights.length; i++) {
          const highlight = firstPageHighlights[i];
          if (
            !highlight.clauseKey?.includes("new_highlight") &&
            highlight.top < minTopOriginal
          ) {
            minTopOriginal = highlight.top;
            topMostOriginalIndex = i;
          }
        }

        if (topMostOriginalIndex >= 0) {
          firstBoxClauseKey =
            firstPageHighlights[topMostOriginalIndex].clauseKey;
        }
      }

      // Fall back to original logic if no original boxes found
      if (!firstBoxClauseKey) {
        let topMostIndex = 0;
        let minTop = firstPageHighlights[0].top;

        for (let i = 1; i < firstPageHighlights.length; i++) {
          if (firstPageHighlights[i].top < minTop) {
            minTop = firstPageHighlights[i].top;
            topMostIndex = i;
          }
        }

        firstBoxClauseKey = firstPageHighlights[topMostIndex].clauseKey;
      }

      // Now check if current highlight belongs to the same clause as the first box
      // This handles multi-page metadata boxes properly
      if (
        firstBoxClauseKey &&
        currentHighlight.clauseKey === firstBoxClauseKey
      ) {
        return true;
      }

      return false;
    };

    // Helper function to calculate clause number for a specific highlight
    const calculateClauseNumber = (
      currentPageNumber: number,
      currentIndex: number
    ) => {
      // Get all pages and their highlights for numbering across pages (memoized sorted entries)
      const allHighlightPages = dynamicHighlightEntriesSorted; // already sorted by page number

      // Start clause counter at 1 instead of 0 (first clause should be "Clause 1")
      let clauseCounter = 1;
      const isFirst = isFirstBox(currentPageNumber, currentIndex);

      // Count clauses from previous pages
      for (let i = 0; i < allHighlightPages.length; i++) {
        const [pageNum, pageHighlightList] = allHighlightPages[i];
        const pageNumInt = parseInt(pageNum);

        if (pageNumInt > currentPageNumber) break; // Stop when we reach a later page

        pageHighlightList.forEach((h: HighlightData, hIdx: number) => {
          // If it's a previous page, count all non-first boxes
          if (pageNumInt < currentPageNumber) {
            if (
              !isFirstBox(pageNumInt, hIdx) &&
              (!h.isMultiPage || h.multiPageInfo?.isFirstPage)
            ) {
              clauseCounter++;
            }
          }
          // If it's the current page, only count boxes before the current index
          else if (pageNumInt === currentPageNumber && hIdx < currentIndex) {
            if (
              !isFirstBox(pageNumInt, hIdx) &&
              (!h.isMultiPage || h.multiPageInfo?.isFirstPage)
            ) {
              clauseCounter++;
            }
          }
        });
      }

      // If current highlight is the first box (metadata), return 0 to exclude from clause numbering
      if (isFirst) {
        return 0; // This shouldn't be used anyway since first box gets "Circular Information" label
      }

      return clauseCounter;
    };

    // Update parent with coordinates whenever highlights change (but not when updating from external)
    useEffect(() => {
      if (
        onCoordinatesChange &&
        !isUpdatingRef.current &&
        !processingExternalCoordinates.current
      ) {
        // Add additional check: only extract coordinates if we have user-generated highlights
        // Skip if this is just from processing external coordinates
        if (Object.keys(dynamicHighlights).length > 0) {
          // Debounce the coordinate extraction to prevent rapid calls
          const timeoutId = setTimeout(() => {
            if (
              !isUpdatingRef.current &&
              !processingExternalCoordinates.current
            ) {
              const coords = extractCoordinates();
              onCoordinatesChange(coords);

              // Auto-save in background (Google Drive-like experience)
              console.log("🔄 Triggering auto-save for coordinate changes");
              autoSave(coords);
            }
          }, 200);

          return () => clearTimeout(timeoutId);
        }
      } else if (
        isUpdatingRef.current ||
        processingExternalCoordinates.current
      ) {
      }
    }, [dynamicHighlights, onCoordinatesChange, autoSave]);

    // Cleanup auto-save on unmount
    useEffect(() => {
      return () => {
        cleanup();
      };
    }, [cleanup]);

    // Convert PDF pages to images for reupload
    const convertPagesToImages = async () => {
      const images: string[] = [];

      try {
        // Ensure worker is set up before using pdfjs
        if (!pdfjs.GlobalWorkerOptions.workerSrc) {
          pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
        }

        const pdf = await pdfjs.getDocument(pdfUrl).promise;

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          const page = await pdf.getPage(pageNum);
          const viewport = page.getViewport({ scale: 1.5 });

          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          if (context) {
            await page.render({
              canvasContext: context,
              viewport: viewport,
            }).promise;

            const imageData = canvas.toDataURL("image/png");
            images.push(imageData);
          }
        }

        return images;
      } catch (error) {
        console.error("Error converting PDF pages to images:", error);
        return [];
      }
    };

    // Update parent with page images when PDF loads
    useEffect(() => {
      if (!loading && onPdfPagesReady) {
        convertPagesToImages().then((images) => {
          onPdfPagesReady(images);
        });
      }
    }, [loading, onPdfPagesReady]);

    // Virtualization: observe page visibility using IntersectionObserver
    useEffect(() => {
      const observer = new IntersectionObserver(
        (entries) => {
          const newlyVisible = new Set<number>();
          entries.forEach((entry) => {
            const target = entry.target as HTMLDivElement;
            const pn = Number(target.getAttribute("data-page-number"));
            if (!pn) return;
            if (entry.isIntersecting) newlyVisible.add(pn);
          });
          if (newlyVisible.size > 0) {
            setVisiblePages((prev) => {
              let changed = false;
              const updated = new Set(prev);
              newlyVisible.forEach((pn) => {
                if (!updated.has(pn)) {
                  updated.add(pn);
                  changed = true;
                }
              });
              return changed ? updated : prev;
            });
          }
        },
        {
          root: null,
          rootMargin: "600px 0px",
          threshold: 0.01,
        }
      );

      const refs = pageRefs.current;
      Object.entries(refs).forEach(([, el]) => {
        if (el) observer.observe(el);
      });

      return () => observer.disconnect();
    }, [pagesToRender, scaledWidth]);

    const maxPageNumber = useMemo(
      () =>
        totalPages > 0
          ? totalPages
          : pagesToRender.length > 0
          ? pagesToRender[pagesToRender.length - 1]
          : 0,
      [totalPages, pagesToRender]
    );

    const visiblePagesWithBuffer = useMemo(() => {
      if (maxPageNumber === 0) return new Set<number>();
      const out = new Set<number>();
      visiblePages.forEach((p) => {
        for (
          let i = p - VIRTUALIZATION_BUFFER;
          i <= p + VIRTUALIZATION_BUFFER;
          i++
        ) {
          if (i >= 1 && i <= maxPageNumber) out.add(i);
        }
      });
      return out;
    }, [visiblePages, VIRTUALIZATION_BUFFER, maxPageNumber]);

    const hasAutoScrolledToFirstBoxes = useRef(false);

    useEffect(() => {
      if (loading || hasAutoScrolledToFirstBoxes.current) return;

      const highlightsSource =
        Object.keys(dynamicHighlights).length > 0
          ? dynamicHighlights
          : derivedHighlights;

      if (!highlightsSource || Object.keys(highlightsSource).length === 0)
        return;

      const pagesWithHighlights = Object.keys(highlightsSource)
        .map((n) => parseInt(n))
        .filter((pageNum) => (highlightsSource[pageNum] || []).length > 0)
        .sort((a, b) => a - b);

      if (pagesWithHighlights.length === 0) return;

      const firstPageWithBoxes = pagesWithHighlights[0];

      const page1HasBoxes = (highlightsSource[1] || []).length > 0;
      if (!page1HasBoxes && firstPageWithBoxes > 1) {
        const targetEl = pageRefs.current[firstPageWithBoxes];
        if (targetEl) {
          setTimeout(() => {
            try {
              targetEl.scrollIntoView({
                behavior: "smooth",
                block: "start",
                inline: "nearest",
              });
              hasAutoScrolledToFirstBoxes.current = true;
            } catch (_) {
              // no-op
            }
          }, 100);
        }
      }
    }, [loading, dynamicHighlights, derivedHighlights]);

    const handleHighlightResize = (
      pageNumber: number,
      index: number,
      newTopPct: number,
      newHeightPct: number
    ) => {
      saveToHistory({ ...dynamicHighlights });
      isUpdatingRef.current = false;
      setDynamicHighlights((prev) => {
        const pageHighlights = [...(prev[pageNumber] || [])];
        if (pageHighlights[index]) {
          const highlight = pageHighlights[index];
          const newTop = (newTopPct / 100) * highlight.pageHeight;
          const newHeight = (newHeightPct / 100) * highlight.pageHeight;

          pageHighlights[index] = {
            ...highlight,
            top: newTop,
            bottom: newTop + newHeight,
          };
        }

        return { ...prev, [pageNumber]: pageHighlights };
      });
    };

    const handleHighlightDelete = (pageNumber: number, index: number) => {
      saveToHistory({ ...dynamicHighlights });
      isUpdatingRef.current = false;
      setDynamicHighlights((prev) => {
        const newHighlights = { ...prev };
        const pageHighlights = [...(newHighlights[pageNumber] || [])];
        const targetHighlight = pageHighlights[index];

        if (!targetHighlight) return prev;

        if (targetHighlight.isMultiPage && targetHighlight.clauseKey) {
          Object.keys(newHighlights).forEach((page) => {
            const highlights = newHighlights[parseInt(page)];
            if (highlights) {
              newHighlights[parseInt(page)] = highlights.filter(
                (h) => h.clauseKey !== targetHighlight.clauseKey
              );
            }
          });
        } else {
          pageHighlights.splice(index, 1);
          newHighlights[pageNumber] = pageHighlights;
        }

        return newHighlights;
      });
    };

    const handleHighlightMerge = (
      pageNumber: number,
      index1: number,
      index2: number,
      targetPage?: number
    ) => {
      saveToHistory({ ...dynamicHighlights });
      isUpdatingRef.current = false;

      setDynamicHighlights((prev) => {
        const newHighlights = { ...prev };

        if (targetPage && targetPage !== pageNumber) {
          const currentPageHighlights = [...(newHighlights[pageNumber] || [])];
          const targetPageHighlights = [...(newHighlights[targetPage] || [])];

          const currentHighlight = currentPageHighlights[index1];
          const targetHighlight = targetPageHighlights[index2];

          if (!currentHighlight || !targetHighlight) {
            return prev;
          }

          const isExtendingExistingClause =
            currentHighlight.isMultiPage || targetHighlight.isMultiPage;

          if (isExtendingExistingClause) {
            const existingClause = currentHighlight.isMultiPage
              ? currentHighlight
              : targetHighlight;
            const newBox = currentHighlight.isMultiPage
              ? targetHighlight
              : currentHighlight;
            const newBoxPage = currentHighlight.isMultiPage
              ? targetPage
              : pageNumber;

            // Use existing clause key and extend the range
            const originalStartPage =
              existingClause.multiPageInfo?.startPage || 0;
            const originalEndPage = existingClause.multiPageInfo?.endPage || 0;
            const newStartPage = Math.min(
              originalStartPage,
              newBoxPage,
              pageNumber,
              targetPage
            );
            const newEndPage = Math.max(
              originalEndPage,
              newBoxPage,
              pageNumber,
              targetPage
            );

            // Remove both highlights
            currentPageHighlights.splice(index1, 1);
            newHighlights[pageNumber] = currentPageHighlights;

            const updatedTargetHighlights = [...targetPageHighlights];
            const targetIndex = updatedTargetHighlights.findIndex(
              (h) => h === targetHighlight
            );
            if (targetIndex >= 0) {
              updatedTargetHighlights.splice(targetIndex, 1);
              newHighlights[targetPage] = updatedTargetHighlights;
            }

            // Update ALL existing parts of this clause AND add new parts
            const clauseKey = existingClause.clauseKey;

            // First, update all existing parts with new multiPageInfo
            if (clauseKey) {
              Object.keys(newHighlights).forEach((pageKey) => {
                const pageNum = parseInt(pageKey);
                newHighlights[pageNum] = newHighlights[pageNum].map((h) => {
                  if (h.clauseKey === clauseKey && h.isMultiPage) {
                    return {
                      ...h,
                      multiPageInfo: {
                        startPage: newStartPage,
                        endPage: newEndPage,
                        isFirstPage: pageNum === newStartPage,
                        isLastPage: pageNum === newEndPage,
                        isMiddlePage:
                          pageNum !== newStartPage && pageNum !== newEndPage,
                      },
                    };
                  }
                  return h;
                });
              });
            }

            // Add new parts for the extended pages
            for (let page = newStartPage; page <= newEndPage; page++) {
              const pageAlreadyHasClause = newHighlights[page]?.some(
                (h) => h.clauseKey === clauseKey
              );
              if (!pageAlreadyHasClause) {
                // Add new part for this page
                if (!newHighlights[page]) newHighlights[page] = [];

                let top, bottom, pageHeight;
                if (page === newBoxPage) {
                  // Use the new box's dimensions
                  top = newBox.top;
                  bottom = newBox.bottom;
                  pageHeight = newBox.pageHeight;
                } else {
                  // Fill the entire page for intermediate pages
                  top = 0;
                  bottom = 1000; // Default page height
                  pageHeight = 1000;
                }

                newHighlights[page].push({
                  top,
                  bottom,
                  type: existingClause.type,
                  pageHeight,
                  clauseKey: clauseKey!,
                  isMultiPage: true,
                  multiPageInfo: {
                    startPage: newStartPage,
                    endPage: newEndPage,
                    isFirstPage: page === newStartPage,
                    isLastPage: page === newEndPage,
                    isMiddlePage: page !== newStartPage && page !== newEndPage,
                  },
                });
              }
            }

            return newHighlights;
          }

          // Remove both original highlights
          currentPageHighlights.splice(index1, 1);
          newHighlights[pageNumber] = currentPageHighlights;

          const updatedTargetHighlights = [...targetPageHighlights];
          const targetIndex = updatedTargetHighlights.findIndex(
            (h) => h === targetHighlight
          );
          if (targetIndex >= 0) {
            updatedTargetHighlights.splice(targetIndex, 1);
            newHighlights[targetPage] = updatedTargetHighlights;
          }

          // Determine which page comes first
          const firstPage = Math.min(pageNumber, targetPage);
          const secondPage = Math.max(pageNumber, targetPage);

          // Get highlights in page order
          const firstPageHighlight =
            pageNumber < targetPage ? currentHighlight : targetHighlight;
          const secondPageHighlight =
            pageNumber < targetPage ? targetHighlight : currentHighlight;

          // Create new merged multi-page clause
          const mergedClauseKey = `merged_${Date.now()}`;

          // First page: extend from top of first highlight to bottom of page
          if (!newHighlights[firstPage]) newHighlights[firstPage] = [];
          newHighlights[firstPage].push({
            top: firstPageHighlight.top,
            bottom: firstPageHighlight.pageHeight,
            type: "clause" as const,
            pageHeight: firstPageHighlight.pageHeight,
            clauseKey: mergedClauseKey,
            isMultiPage: true,
            multiPageInfo: {
              startPage: firstPage,
              endPage: secondPage,
              isFirstPage: true,
              isLastPage: false,
              isMiddlePage: false,
            },
          });

          // Second page: extend from top of page to bottom of second highlight
          if (!newHighlights[secondPage]) newHighlights[secondPage] = [];
          newHighlights[secondPage].push({
            top: 0,
            bottom: secondPageHighlight.bottom,
            type: "clause" as const,
            pageHeight: secondPageHighlight.pageHeight,
            clauseKey: mergedClauseKey,
            isMultiPage: true,
            multiPageInfo: {
              startPage: firstPage,
              endPage: secondPage,
              isFirstPage: false,
              isLastPage: true,
              isMiddlePage: false,
            },
          });
        } else {
          const pageHighlights = [...(newHighlights[pageNumber] || [])];
          const highlight1 = pageHighlights[index1];
          const highlight2 = pageHighlights[index2];

          if (!highlight1 || !highlight2) {
            return prev;
          }

          if (highlight1.isMultiPage || highlight2.isMultiPage) {
            const multiPageHighlight = highlight1.isMultiPage
              ? highlight1
              : highlight2;
            const singlePageHighlight = highlight1.isMultiPage
              ? highlight2
              : highlight1;

            const isExtending =
              multiPageHighlight.isMultiPage &&
              multiPageHighlight.multiPageInfo?.isLastPage === true &&
              pageNumber === (multiPageHighlight.multiPageInfo?.endPage || 0) &&
              singlePageHighlight.top >= multiPageHighlight.bottom - 10 &&
              singlePageHighlight.top <= multiPageHighlight.bottom + 10;

            if (isExtending) {
              const originalStartPage =
                multiPageHighlight.multiPageInfo?.startPage || pageNumber;
              const newEndPage = pageNumber;

              const updatedHighlights = pageHighlights.filter(
                (_, i) => i !== index1 && i !== index2
              );
              const extendedHighlight = {
                top: multiPageHighlight.top,
                bottom: singlePageHighlight.bottom, // Extend to new bottom
                type: multiPageHighlight.type as
                  | "clause"
                  | "metadata"
                  | "redline",
                pageHeight: multiPageHighlight.pageHeight,
                clauseKey: multiPageHighlight.clauseKey, // Keep same clauseKey!
                isMultiPage: true,
                multiPageInfo: {
                  startPage: originalStartPage,
                  endPage: newEndPage,
                  isFirstPage: pageNumber === originalStartPage,
                  isLastPage: true, // This is now the last page
                  isMiddlePage: pageNumber !== originalStartPage,
                },
              };

              updatedHighlights.push(extendedHighlight);
              newHighlights[pageNumber] = updatedHighlights;

              const clauseKey = multiPageHighlight.clauseKey;
              if (clauseKey) {
                Object.keys(newHighlights).forEach((pageKey) => {
                  const pageNum = parseInt(pageKey);
                  if (pageNum !== pageNumber) {
                    newHighlights[pageNum] = newHighlights[pageNum].map((h) => {
                      if (h.clauseKey === clauseKey && h.isMultiPage) {
                        return {
                          ...h,
                          multiPageInfo: {
                            startPage: originalStartPage,
                            endPage: newEndPage,
                            isFirstPage: pageNum === originalStartPage,
                            isLastPage: pageNum === newEndPage,
                            isMiddlePage:
                              pageNum !== originalStartPage &&
                              pageNum !== newEndPage,
                          },
                        };
                      }
                      return h;
                    });
                  }
                });
              }

              return newHighlights;
            }

            const updatedHighlights = pageHighlights.filter(
              (_, i) => i !== index1 && i !== index2
            );
            if (multiPageHighlight.clauseKey) {
              const affectedPages: number[] = [];
              Object.keys(newHighlights).forEach((page) => {
                const pageNum = parseInt(page);
                if (pageNum !== pageNumber) {
                  const hasClause = newHighlights[pageNum].some(
                    (h) => h.clauseKey === multiPageHighlight.clauseKey
                  );
                  if (hasClause) {
                    affectedPages.push(pageNum);
                  }
                }
              });

              if (affectedPages.length > 1) {
                const minPage = Math.min(...affectedPages);
                const maxPage = Math.max(...affectedPages);

                affectedPages.forEach((page) => {
                  newHighlights[page] = newHighlights[page].map((h) =>
                    h.clauseKey === multiPageHighlight.clauseKey
                      ? {
                          ...h,
                          isMultiPage: true,
                          multiPageInfo: {
                            startPage: minPage,
                            endPage: maxPage,
                            isFirstPage: page === minPage,
                            isLastPage: page === maxPage,
                          },
                        }
                      : h
                  );
                });
              } else if (affectedPages.length === 1) {
                const remainingPage = affectedPages[0];
                newHighlights[remainingPage] = newHighlights[remainingPage].map(
                  (h) =>
                    h.clauseKey === multiPageHighlight.clauseKey
                      ? {
                          ...h,
                          isMultiPage: false,
                          multiPageInfo: undefined,
                          clauseKey: `single_${
                            multiPageHighlight.clauseKey
                          }_${Date.now()}`,
                        }
                      : h
                );
              }
            }

            const upperHighlight =
              multiPageHighlight.top < singlePageHighlight.top
                ? multiPageHighlight
                : singlePageHighlight;
            const lowerHighlight =
              multiPageHighlight.top < singlePageHighlight.top
                ? singlePageHighlight
                : multiPageHighlight;
            const mergedHighlight: HighlightData = {
              top: upperHighlight.top,
              bottom: lowerHighlight.bottom,
              type: "clause",
              pageHeight: highlight1.pageHeight,
              clauseKey: `merged_${Date.now()}`,
              isMultiPage: false,
            };

            updatedHighlights.push(mergedHighlight);
            newHighlights[pageNumber] = updatedHighlights;

            return newHighlights;
          }

          const upperHighlight =
            highlight1.top < highlight2.top ? highlight1 : highlight2;
          const lowerHighlight =
            highlight1.top < highlight2.top ? highlight2 : highlight1;
          const mergedHighlight: HighlightData = {
            top: upperHighlight.top,
            bottom: lowerHighlight.bottom,
            type: "clause",
            pageHeight: highlight1.pageHeight,
            clauseKey: upperHighlight.clauseKey || `merged_${Date.now()}`,
            isMultiPage: false,
          };

          const updatedHighlights = pageHighlights.filter(
            (_, i) => i !== index1 && i !== index2
          );
          updatedHighlights.push(mergedHighlight);

          newHighlights[pageNumber] = updatedHighlights;
        }

        return newHighlights;
      });
    };

    const handlePageClick = (
      e: React.MouseEvent,
      pageNumber: number,
      pageHeight: number
    ) => {
      if (!isAddingHighlight) return;

      saveToHistory({ ...dynamicHighlights });

      isUpdatingRef.current = false; // Allow parent updates for user interactions

      const rect = e.currentTarget.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const yPercent = (y / rect.height) * 100;

      // Calculate actual position on PDF page
      const actualY = (yPercent / 100) * pageHeight;
      const highlightHeight = pageHeight * 0.05; // 5% of page height

      const rawTop = Math.max(0, actualY - highlightHeight / 2);
      const rawBottom = Math.min(pageHeight, actualY + highlightHeight / 2);

      let adjustedTop = rawTop;
      let adjustedBottom = rawBottom;

      const existingHighlights = dynamicHighlights[pageNumber] || [];
      const MIN_GAP = 10;
      existingHighlights.forEach((h) => {
        if (Math.abs(h.bottom - rawTop) < MIN_GAP && h.bottom < rawTop) {
          adjustedTop = h.bottom + MIN_GAP;
          adjustedBottom = adjustedTop + highlightHeight;
        }

        if (Math.abs(h.top - rawBottom) < MIN_GAP && h.top > rawBottom) {
          adjustedBottom = h.top - MIN_GAP;
          adjustedTop = adjustedBottom - highlightHeight;
        }
      });

      const newHighlight: HighlightData = {
        top: adjustedTop,
        bottom: adjustedBottom,
        type: "clause",
        pageHeight: pageHeight,
        clauseKey: `new_highlight_${Date.now()}`,
      };

      setDynamicHighlights((prev) => ({
        ...prev,
        [pageNumber]: [...(prev[pageNumber] || []), newHighlight],
      }));

      if (onAddHighlightComplete) {
        onAddHighlightComplete();
      }
    };

    useEffect(() => {
      const updateWidth = () => {
        if (containerRef.current) {
          setWidth(containerRef.current.clientWidth);
        }
      };
      updateWidth();
      window.addEventListener("resize", updateWidth);
      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== "undefined" && containerRef.current) {
        resizeObserver = new ResizeObserver((entries) => {
          for (const entry of entries) {
            if (entry.target === containerRef.current) {
              updateWidth();
            }
          }
        });
        resizeObserver.observe(containerRef.current);
      }
      return () => {
        window.removeEventListener("resize", updateWidth);
        if (resizeObserver) {
          resizeObserver.disconnect();
        }
      };
    }, []);

    if (!extractedClauseData) {
      return (
        <div ref={containerRef} className="w-3/4">
          <div className="flex items-center justify-center h-[calc(100vh-4.3rem)] text-neutral-500">
            No clause data available
          </div>
        </div>
      );
    }

    return (
      <div ref={containerRef} className="w-3/4">
        <style jsx>{`
          @keyframes gentle-pulse {
            0%,
            100% {
              opacity: 1;
              transform: scale(1.05);
            }
            50% {
              opacity: 0.95;
              transform: scale(1.08);
            }
          }
          @keyframes smooth-resize {
            from {
              transform: scale(0.98);
            }
            to {
              transform: scale(1);
            }
          }
        `}</style>
        {width > 0 && (
          <div className="relative bg-gradient-to-br from-neutral-50/50 to-white/80 dark:from-neutral-800/80 dark:to-neutral-900 backdrop-blur-sm rounded-3xl p-4 shadow-inner">
            {loading && (
              <div className="absolute inset-0 bg-gradient-to-br from-white/95 to-neutral-50/95 dark:from-neutral-900/95 dark:to-neutral-800/95 h-[calc(100vh-4.3rem)] rounded-3xl flex items-center justify-center z-10 backdrop-blur-lg">
                <div className="text-center">
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    className="w-12 h-12 text-pink-500 animate-spin mb-4 mx-auto"
                  />
                  <div className="text-neutral-600 dark:text-neutral-300 text-sm font-medium">
                    Loading PDF...
                  </div>
                </div>
              </div>
            )}
            <Document
              file={pdfUrl}
              onLoadSuccess={(pdf) => {
                setTotalPages(pdf.numPages);
                setLoading(false);
              }}
              onLoadError={(error) => {
                console.error("PDF loading failed:", error);
                setLoading(false);
                if (onError) {
                  onError(error);
                }
              }}
              className={"space-y-3"}
            >
              {pagesToRender.map((pageNumber) => {
                const pageData = pagesData[pageNumber];
                // For pages without existing data, we'll estimate page height (will be updated when highlights are added)
                const pageHeight = pageData?.pageHeight || 1000; // Default height
                const pageHighlights = effectiveHighlights[pageNumber] || [];

                return (
                  <div
                    key={pageNumber}
                    className={`relative mx-auto rounded-2xl overflow-hidden shadow-xl border border-neutral-200/50 dark:border-neutral-900 transition-all duration-300 hover:shadow-2xl ${
                      isAddingHighlight
                        ? "cursor-crosshair ring-2 ring-green-400/50 ring-offset-2"
                        : "backdrop-blur-sm"
                    }`}
                    ref={(el) => {
                      pageRefs.current[pageNumber] = el;
                    }}
                    data-page-number={pageNumber}
                    onClick={(e) => handlePageClick(e, pageNumber, pageHeight)}
                  >
                    {visiblePagesWithBuffer.has(pageNumber) ? (
                      <Page
                        pageNumber={pageNumber}
                        width={scaledWidth}
                        renderTextLayer={false}
                        renderAnnotationLayer={false}
                      />
                    ) : (
                      <div
                        style={{
                          width: scaledWidth,
                          height: defaultPageHeightEstimate,
                          background:
                            "linear-gradient(180deg, rgba(0,0,0,0.02), rgba(0,0,0,0.05))",
                        }}
                      />
                    )}

                    {visiblePagesWithBuffer.has(pageNumber) &&
                      (() => {
                        const allHighlightPages =
                          effectiveHighlightEntriesSorted;
                        let globalClauseCounter = 1;
                        for (let i = 0; i < allHighlightPages.length; i++) {
                          const [pageNum, pageHighlightList] =
                            allHighlightPages[i];
                          if (parseInt(pageNum) >= pageNumber) break;

                          pageHighlightList.forEach(
                            (h: HighlightData, hIdx: number) => {
                              if (
                                !isFirstBox(parseInt(pageNum), hIdx) &&
                                (!h.isMultiPage || h.multiPageInfo?.isFirstPage)
                              ) {
                                globalClauseCounter++;
                              }
                            }
                          );
                        }

                        const getReadOnlyClauseNumber = (h: HighlightData) => {
                          if (
                            h.type === "metadata" ||
                            h.clauseKey === "clause_1"
                          )
                            return 0;
                          const m = h.clauseKey?.match(/^clause_(\d+)$/);
                          if (m) {
                            const n = parseInt(m[1], 10);
                            return Math.max(0, n - 1);
                          }
                          return 0;
                        };

                        const getReadOnlyIsFirst = (h: HighlightData) =>
                          h.type === "metadata" || h.clauseKey === "clause_1";

                        return pageHighlights.map((highlight, idx) => {
                          const isFirst = readOnly
                            ? getReadOnlyIsFirst(highlight)
                            : isFirstBox(pageNumber, idx);
                          const clauseNumber = readOnly
                            ? getReadOnlyClauseNumber(highlight)
                            : calculateClauseNumber(pageNumber, idx);
                          const shouldGlow =
                            highlightedClauseBox === clauseNumber &&
                            showClauseGlow &&
                            !isFirst;

                          return (
                            <ResizableHighlight
                              key={`${pageNumber}-${idx}-${highlight.clauseKey}-${pageHighlights.length}`}
                              highlight={highlight}
                              pageNumber={pageNumber}
                              index={idx}
                              scaledWidth={scaledWidth}
                              allHighlights={pageHighlights}
                              allPageHighlights={effectiveHighlights}
                              isFirstBox={isFirst}
                              shouldGlow={shouldGlow}
                              readOnly={readOnly}
                              onResize={handleHighlightResize}
                              onDelete={handleHighlightDelete}
                              onMerge={handleHighlightMerge}
                            />
                          );
                        });
                      })()}

                    {visiblePagesWithBuffer.has(pageNumber) &&
                      (() => {
                        const allHighlightPages =
                          effectiveHighlightEntriesSorted;
                        let clauseCounter = 1;
                        if (pageNumber > 1) {
                          for (let i = 0; i < allHighlightPages.length; i++) {
                            const [pageNum, pageHighlightList] =
                              allHighlightPages[i];
                            if (parseInt(pageNum) >= pageNumber) break;

                            pageHighlightList.forEach(
                              (h: HighlightData, idx: number) => {
                                if (
                                  !isFirstBox(parseInt(pageNum), idx) &&
                                  (!h.isMultiPage ||
                                    h.multiPageInfo?.isFirstPage)
                                ) {
                                  clauseCounter++;
                                }
                              }
                            );
                          }
                        }

                        return pageHighlights.map((highlight, idx) => {
                          const isFirst = readOnly
                            ? highlight.type === "metadata" ||
                              highlight.clauseKey === "clause_1"
                            : isFirstBox(pageNumber, idx);

                          let clauseNumber: number;
                          if (readOnly) {
                            const getNum = (h: HighlightData) => {
                              if (
                                h.type === "metadata" ||
                                h.clauseKey === "clause_1"
                              )
                                return 0;
                              const m = h.clauseKey?.match(/^clause_(\d+)$/);
                              if (m) {
                                const n = parseInt(m[1], 10);
                                return Math.max(0, n - 1);
                              }
                              return 0;
                            };
                            clauseNumber = getNum(highlight);
                          } else if (
                            highlight.isMultiPage &&
                            highlight.multiPageInfo &&
                            !highlight.multiPageInfo.isFirstPage
                          ) {
                            const firstPage = highlight.multiPageInfo.startPage;
                            const firstPageHighlights =
                              effectiveHighlights[firstPage] || [];
                            const firstPagePart = firstPageHighlights.find(
                              (h) =>
                                h.clauseKey === highlight.clauseKey &&
                                h.multiPageInfo?.isFirstPage
                            );
                            if (firstPagePart) {
                              const firstPagePartIndex =
                                firstPageHighlights.indexOf(firstPagePart);
                              clauseNumber = calculateClauseNumber(
                                firstPage,
                                firstPagePartIndex
                              );
                            } else {
                              clauseNumber = calculateClauseNumber(
                                pageNumber,
                                idx
                              );
                            }
                          } else {
                            clauseNumber = calculateClauseNumber(
                              pageNumber,
                              idx
                            );
                          }

                          const topPct =
                            (highlight.top / highlight.pageHeight) * 100;
                          const heightPct =
                            ((highlight.bottom - highlight.top) /
                              highlight.pageHeight) *
                            100;

                          if (isFirst) {
                            return (
                              <div
                                key={`circular-info-label-${pageNumber}-${idx}`}
                                className="absolute left-4 text-[9px] bg-gradient-to-br from-amber-500/85 to-yellow-600/85 text-white px-2.5 py-0.5 rounded font-medium z-20 shadow-md border border-white/30 backdrop-blur-sm transition-all duration-300 ease-out hover:left-1 hover:shadow-lg"
                                style={{
                                  top: `${topPct + 0.5}%`,
                                }}
                              >
                                {readOnly
                                  ? "Communication Information"
                                  : "Circular Information"}
                              </div>
                            );
                          } else {
                            const isHighlighted =
                              highlightedClauseBox === clauseNumber &&
                              showClauseGlow;
                            return (
                              <div
                                key={`clause-label-${pageNumber}-${idx}`}
                                data-clause-number={clauseNumber}
                                className={`absolute left-4 text-[9px] px-2.5 py-0.5 rounded font-medium z-20 border backdrop-blur-sm transition-all duration-500 ease-out hover:left-1 hover:shadow-lg group ${
                                  isHighlighted
                                    ? "bg-gradient-to-br from-emerald-500/90 to-teal-600/90 text-white shadow-lg shadow-emerald-200/40 border-white/40 scale-105"
                                    : "bg-gradient-to-br from-blue-600/90 to-indigo-700/90 text-white shadow-md border-white/30 hover:from-blue-700/95 hover:to-indigo-800/95"
                                }`}
                                style={{
                                  top: `${topPct + heightPct / 2 - 1.2}%`, // Position in the middle
                                  boxShadow: isHighlighted
                                    ? "0 0 8px rgba(16, 185, 129, 0.3), 0 0 16px rgba(16, 185, 129, 0.15)"
                                    : undefined,
                                  animation: isHighlighted
                                    ? "gentle-pulse 2s ease-in-out"
                                    : undefined,
                                }}
                              >
                                Box {clauseNumber}
                              </div>
                            );
                          }
                        });
                      })()}

                    {isAddingHighlight && (
                      <div className="absolute inset-0 bg-gradient-to-br from-green-50/20 to-emerald-50/30 border-2 border-green-400/60 border-dashed rounded-2xl flex items-center justify-center pointer-events-none">
                        <div className="bg-gradient-to-br from-green-500 to-emerald-600 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-xl border border-white/20">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-white/70 rounded-full animate-pulse"></div>
                            Click anywhere to add highlight
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </Document>
          </div>
        )}
      </div>
    );
  }
);

// Set display name for debugging
PdfViewerArea.displayName = "PdfViewerArea";

export default PdfViewerArea;
