"use client";

import DocumentViewerArea from "@/components/upload/document-viewer-area";
import UploadTopBar from "@/components/upload/upload-top-bar";
import {
  uploadCompletionCache,
  useUploadStatus,
} from "@/hooks/use-upload-status";
import { useUploadTracker } from "@/hooks/use-upload-tracker";
import { API_BASE_URL } from "@/lib/services/new-api-config";
import { apiService } from "@/lib/services/new-api-service";
import { convertRedLinesToYTopBottom } from "@/utils/coordinates-utils";
import { fetchDocumentWithAuth } from "@/utils/document-url-utils";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const DUPLICATE_DECISIONS_KEY = "upload_duplicate_decisions";

interface DuplicateDecision {
  uploadId: string;
  isDuplicate: boolean;
  existingCommunicationId: string;
  userDecision: "continue" | "discard" | null;
  timestamp: number;
}

const getDuplicateDecision = (uploadId: string): DuplicateDecision | null => {
  if (typeof window === "undefined") return null;

  try {
    const stored = localStorage.getItem(DUPLICATE_DECISIONS_KEY);
    if (!stored) return null;

    const decisions: DuplicateDecision[] = JSON.parse(stored);
    return decisions.find((d) => d.uploadId === uploadId) || null;
  } catch (error) {
    console.error(
      "Error reading duplicate decisions from localStorage:",
      error
    );
    return null;
  }
};

const saveDuplicateDecision = (decision: DuplicateDecision) => {
  if (typeof window === "undefined") return;

  try {
    const stored = localStorage.getItem(DUPLICATE_DECISIONS_KEY);
    const decisions: DuplicateDecision[] = stored ? JSON.parse(stored) : [];

    // Remove existing decision for this upload
    const filteredDecisions = decisions.filter(
      (d) => d.uploadId !== decision.uploadId
    );

    // Add new decision
    filteredDecisions.push(decision);

    // Keep only last 50 decisions to prevent localStorage bloat
    const recentDecisions = filteredDecisions
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 10);

    localStorage.setItem(
      DUPLICATE_DECISIONS_KEY,
      JSON.stringify(recentDecisions)
    );
  } catch (error) {
    console.error("Error saving duplicate decision to localStorage:", error);
  }
};

interface ReuploadResponse {
  existing_regulatory_communication_id?: string;
}

const UploadPage = () => {
  const [isDocumentViewerCollapsed, setIsDocumentViewerCollapsed] =
    useState(false);
  const [coordinates, setCoordinates] = useState<Record<string, any>>({});
  const [pageImages, setPageImages] = useState<string[]>([]);
  const [isAddingHighlight, setIsAddingHighlight] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [showInitialInstructions, setShowInitialInstructions] = useState(false);
  const [hasShownInitialInstructions, setHasShownInitialInstructions] =
    useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [hasReuploadedCoordinates, setHasReuploadedCoordinates] =
    useState(false);
  const reuploadCoordinatesRef = useRef<Record<string, any> | null>(null);
  const [currentDocumentUrl, setCurrentDocumentUrl] = useState<string>("");
  const [isDuplicate, setIsDuplicate] = useState<boolean>(false);
  const [duplicateCommunicationId, setDuplicateCommunicationId] = useState<
    string | null
  >(null);
  const [notProceeding, setNotProceeding] = useState<boolean>(false);
  const [userDuplicateDecision, setUserDuplicateDecision] = useState<
    "continue" | "discard" | null
  >(null);
  const [isHandlingDuplicateDecision, setIsHandlingDuplicateDecision] =
    useState<boolean>(false);
  const [highlightedClauseNumber, setHighlightedClauseNumber] = useState<
    number | null
  >(null);
  const [authenticatedDocumentUrl, setAuthenticatedDocumentUrl] =
    useState<string>("");
  const [currentView, setCurrentView] = useState<"pdf" | "library">("pdf");

  const handleBoxClick = useCallback((boxNumber: number) => {
    setHighlightedClauseNumber(boxNumber);
  }, []);
  const [isLoadingDocument, setIsLoadingDocument] = useState(false);
  const [reuploadStreamText, setReuploadStreamText] = useState<string>("");

  const { uploadId } = useParams();
  const router = useRouter();

  const { removeItem } = useUploadTracker();

  const handleCoordinatesChange = useCallback(
    (newCoordinates: Record<string, any>) => {
      const normalizedCoordinates = convertRedLinesToYTopBottom(newCoordinates);

      if (hasReuploadedCoordinates) {
        reuploadCoordinatesRef.current = normalizedCoordinates;
      }

      setCoordinates(normalizedCoordinates);
    },
    [hasReuploadedCoordinates]
  );

  if (!uploadId || typeof uploadId !== "string") {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="flex flex-col items-center justify-center gap-4">
          <span>The page you are looking for does not exist.</span>
          <Link href="/">Go to Home</Link>
        </div>
      </div>
    );
  }

  const {
    status,
    currentStep,
    completedSteps,
    lastStatusMessage,
    error,
    completionData,
    isProcessing,
    processNextStep,
    getNextStepLabel,
    isCompleted,
    regulatoryCommunicationId,
    refreshDataAfterReupload,
    initialUploadData,
    handleReuploadWithMetadata,
    streamingSteps,
    isStreaming,
    clause_dict,
    pdf_url,
  } = useUploadStatus(uploadId);

  // Mark as initialized when fresh steps/boxes or initial data are available
  useEffect(() => {
    const hasBoxesData =
      !!pdf_url || (clause_dict && Object.keys(clause_dict).length > 0);
    if (
      status &&
      (initialUploadData ||
        hasBoxesData ||
        completionData ||
        status === "failed")
    ) {
      setIsInitialized(true);
    }
  }, [status, initialUploadData, completionData, pdf_url, clause_dict]);

  // Check local storage for existing duplicate decisions on page load
  useEffect(() => {
    if (typeof uploadId === "string" && isInitialized) {
      const existingDecision = getDuplicateDecision(uploadId);
      if (existingDecision) {
        setIsDuplicate(existingDecision.isDuplicate);
        setDuplicateCommunicationId(existingDecision.existingCommunicationId);
        setUserDuplicateDecision(existingDecision.userDecision);

        if (existingDecision.userDecision === "discard") {
          setIsHandlingDuplicateDecision(true);
          removeItem(uploadId);

          if (existingDecision.existingCommunicationId) {
            window.location.href = `/communications/${existingDecision.existingCommunicationId}`;
          } else {
            window.location.href = "/";
          }
          return;
        }
      }
    }
  }, [uploadId, isInitialized]);

  // Handlers for duplicate decision
  const handleContinueUpload = useCallback(() => {
    if (typeof uploadId !== "string" || !duplicateCommunicationId) return;

    setUserDuplicateDecision("continue");

    // Save decision to local storage
    saveDuplicateDecision({
      uploadId,
      isDuplicate: true,
      existingCommunicationId: duplicateCommunicationId,
      userDecision: "continue",
      timestamp: Date.now(),
    });

    toast.success("Continuing with upload");

    // Clear any pending warnings since user has decided to continue
    setNotProceeding(false);
  }, [uploadId, duplicateCommunicationId]);

  const handleDiscardUpload = useCallback(
    async (communicationId?: string) => {
      if (typeof uploadId !== "string") return;

      setIsHandlingDuplicateDecision(true);

      // Save decision to local storage
      saveDuplicateDecision({
        uploadId,
        isDuplicate: true,
        existingCommunicationId:
          communicationId || duplicateCommunicationId || "",
        userDecision: "discard",
        timestamp: Date.now(),
      });

      // Remove from upload tracker
      await removeItem(uploadId);

      // Redirect to communication page if we have the ID
      const targetCommunicationId = communicationId || duplicateCommunicationId;
      router.push(`/communications`);
    },
    [uploadId, duplicateCommunicationId, removeItem]
  );

  // Check if we have parsed coordinates from API - if yes, set read-only mode
  useEffect(() => {
    if (isInitialized && clause_dict && Object.keys(clause_dict).length > 0) {
      setHasReuploadedCoordinates(true);
    }
  }, [isInitialized, clause_dict]);

  // Set initial coordinates from data when available (only if no reupload coordinates)
  // This effect should only run once during initialization
  useEffect(() => {
    if (isInitialized && !hasReuploadedCoordinates) {
      const currentCoordCount = Object.keys(coordinates).length;

      if (currentCoordCount === 0) {
        if (clause_dict && Object.keys(clause_dict).length > 0) {
          // Normalize API coordinates to use simple sequential keys
          const apiCoordinates = { clause_dict: clause_dict };
          const normalizedCoordinates =
            convertRedLinesToYTopBottom(apiCoordinates);

          setCoordinates(normalizedCoordinates);
        } else if (initialUploadData?.coordinates) {
          // Normalize initial upload coordinates to use simple sequential keys
          const normalizedCoordinates = convertRedLinesToYTopBottom(
            initialUploadData.coordinates
          );

          setCoordinates(normalizedCoordinates);
        }
      }
    }
  }, [isInitialized, clause_dict, initialUploadData, hasReuploadedCoordinates]);

  // Initialize current document URL when data becomes available
  useEffect(() => {
    if (!currentDocumentUrl && (pdf_url || initialUploadData?.s3_url)) {
      const initialUrl = pdf_url ?? initialUploadData?.s3_url ?? "";
      console.log("📄 Setting currentDocumentUrl:", initialUrl);
      console.log("   - pdf_url:", pdf_url);
      console.log("   - initialUploadData?.s3_url:", initialUploadData?.s3_url);
      setCurrentDocumentUrl(initialUrl);
    }
  }, [pdf_url, initialUploadData?.s3_url, currentDocumentUrl]);

  // Fetch document with authentication when document URL changes
  useEffect(() => {
    let isMounted = true;
    let currentBlobUrl = "";

    const loadDocument = async () => {
      const sourceUrl =
        currentDocumentUrl || pdf_url || initialUploadData?.s3_url;

      console.log("🔄 loadDocument effect triggered");
      console.log("   - currentDocumentUrl:", currentDocumentUrl);
      console.log("   - pdf_url:", pdf_url);
      console.log("   - initialUploadData?.s3_url:", initialUploadData?.s3_url);
      console.log("   - sourceUrl to use:", sourceUrl);

      if (!sourceUrl) {
        console.log("⚠️ No source URL available, skipping document load");
        setAuthenticatedDocumentUrl("");
        return;
      }

      console.log("🚀 Starting document load...");
      setIsLoadingDocument(true);
      try {
        const blobUrl = await fetchDocumentWithAuth(sourceUrl);
        currentBlobUrl = blobUrl;
        if (isMounted) {
          console.log("✅ Setting authenticatedDocumentUrl:", blobUrl);
          setAuthenticatedDocumentUrl(blobUrl);
        } else {
          console.log("⚠️ Component unmounted, not setting authenticatedDocumentUrl");
        }
      } catch (error) {
        console.error("❌ Failed to load document with auth:", error);
        if (isMounted) {
          setAuthenticatedDocumentUrl("");
        }
      } finally {
        if (isMounted) {
          setIsLoadingDocument(false);
        }
      }
    };

    loadDocument();

    return () => {
      isMounted = false;
      // Clean up blob URL to avoid memory leaks
      if (currentBlobUrl && currentBlobUrl.startsWith("blob:")) {
        console.log("🧹 Cleaning up blob URL:", currentBlobUrl);
        URL.revokeObjectURL(currentBlobUrl);
      }
    };
  }, [currentDocumentUrl, pdf_url, initialUploadData?.s3_url]);

  // Protection effect: Restore reupload coordinates if they get lost
  useEffect(() => {
    if (hasReuploadedCoordinates && reuploadCoordinatesRef.current) {
      const currentCoordCount = Object.keys(coordinates).length;
      const reuploadCoordCount = Object.keys(
        reuploadCoordinatesRef.current
      ).length;

      if (currentCoordCount === 0) {
        setCoordinates(reuploadCoordinatesRef.current);
      } else if (currentCoordCount > 0) {
        // Check if current coordinates are different from reupload coordinates (indicating a fallback happened)
        const currentKeys = Object.keys(coordinates);
        const reuploadKeys = Object.keys(reuploadCoordinatesRef.current);

        // Check if coordinates reverted to red_lines format (old format)
        const hasRevertedToRedLines =
          coordinates &&
          typeof coordinates === "object" &&
          "clause_dict" in coordinates &&
          typeof (coordinates as any).clause_dict === "object";

        if (hasRevertedToRedLines) {
          const clauseDict = (coordinates as any).clause_dict;
          const firstClauseKey = Object.keys(clauseDict)[0];
          const firstClause = clauseDict[firstClauseKey];

          if (
            firstClause &&
            firstClause.pages &&
            Array.isArray(firstClause.pages)
          ) {
            setCoordinates(reuploadCoordinatesRef.current);
            return;
          }
        }

        const isDifferentStructure =
          currentKeys.some((key) => !reuploadKeys.includes(key)) ||
          reuploadKeys.some((key) => !currentKeys.includes(key));

        if (isDifferentStructure) {
          setCoordinates(reuploadCoordinatesRef.current);
        }
      }
    }
  }, [coordinates, hasReuploadedCoordinates]);

  // Enhanced reupload handler with verification state management
  const handleReuploadWithVerificationState = useCallback(
    async (result?: any) => {
      setIsVerifying(true);
      try {
        if (
          result &&
          result.coordinates &&
          typeof result.coordinates === "object"
        ) {
          const convertedCoordinates = convertRedLinesToYTopBottom(
            result.coordinates
          );
          result.coordinates = convertedCoordinates;
        }

        if (result && typeof uploadId === "string") {
          uploadCompletionCache.setReuploadResponse(uploadId, result);
        }

        await handleReuploadWithMetadata(result);

        // Update coordinates with API response if available
        if (result) {
          let apiCoordinates: any = null;

          // Try different possible locations for coordinate data
          if (result.parsed_data) {
            if (result.parsed_data.clause_dict) {
              apiCoordinates = result.parsed_data;
            } else {
              apiCoordinates = { clause_dict: result.parsed_data };
            }
          } else if (result.data?.parsed_data) {
            if (result.data.parsed_data.clause_dict) {
              apiCoordinates = result.data.parsed_data;
            } else {
              apiCoordinates = { clause_dict: result.data.parsed_data };
            }
          } else if (result.coordinates) {
            apiCoordinates = convertRedLinesToYTopBottom(result.coordinates);
          }

          if (apiCoordinates) {
            // Handle both coordinate formats
            let processedCoordinates = apiCoordinates;

            if (
              apiCoordinates &&
              typeof apiCoordinates === "object" &&
              "clause_dict" in apiCoordinates
            ) {
              const clauseDict = (apiCoordinates as any).clause_dict;
              if (clauseDict && typeof clauseDict === "object") {
                const firstClause = Object.values(clauseDict)[0] as any;
                if (firstClause && firstClause.y_top && firstClause.y_bottom) {
                  processedCoordinates = apiCoordinates;
                }
              }
            } else if (
              apiCoordinates &&
              typeof apiCoordinates === "object" &&
              Object.keys(apiCoordinates).some((key) =>
                key.startsWith("clause_")
              )
            ) {
              processedCoordinates = apiCoordinates;
            }

            const normalizedReuploadCoordinates =
              convertRedLinesToYTopBottom(processedCoordinates);

            setCoordinates(normalizedReuploadCoordinates);
            setHasReuploadedCoordinates(true);
            reuploadCoordinatesRef.current = normalizedReuploadCoordinates;

            if (result.s3_url && result.s3_url !== currentDocumentUrl) {
              setCurrentDocumentUrl(result.s3_url);
            }
          }
        }
      } finally {
        setIsVerifying(false);
      }
    },
    [handleReuploadWithMetadata, convertRedLinesToYTopBottom]
  );

  // Auto-show instructions when page loads with no_data status and coordinates are ready (but not after reupload)
  useEffect(() => {
    if (
      isInitialized &&
      status === "no_data" &&
      !hasShownInitialInstructions &&
      !hasReuploadedCoordinates &&
      Object.keys(coordinates).length > 0 &&
      initialUploadData?.s3_url
    ) {
      // Show immediately without delay
      setShowInitialInstructions(true);
      setHasShownInitialInstructions(true);
    }
  }, [
    isInitialized,
    status,
    coordinates,
    hasShownInitialInstructions,
    hasReuploadedCoordinates,
    initialUploadData,
  ]);

  const toggleDocumentViewer = () => {
    setIsDocumentViewerCollapsed((prev) => !prev);
  };

  const handleAddHighlight = () => {
    setIsAddingHighlight(true);
  };

  const handleAddHighlightComplete = () => {
    setIsAddingHighlight(false);
  };

  const handleViewToggle = () => {
    setCurrentView(currentView === "pdf" ? "library" : "pdf");
  };

  const handleClauseClick = (clauseNumber: number) => {
    setHighlightedClauseNumber(clauseNumber);
    setTimeout(() => {
      setHighlightedClauseNumber(null);
    }, 3000);
  };

  const handleRefreshUploadData = useCallback(() => {
    if (typeof uploadId === "string") {
      refreshDataAfterReupload();
    }
  }, [uploadId, refreshDataAfterReupload]);

  // New verification handler for top bar
  const handleVerification = useCallback(async () => {
    let currentCoordinates = coordinates;
    if (!currentCoordinates || Object.keys(currentCoordinates).length === 0) {
      if (clause_dict && Object.keys(clause_dict).length > 0) {
        currentCoordinates = { clause_dict: clause_dict };
      } else if (initialUploadData?.coordinates) {
        currentCoordinates = initialUploadData.coordinates;
      }
    }

    if (!currentCoordinates || Object.keys(currentCoordinates).length === 0) {
      toast.error("No coordinate data available for verification");
      return;
    }

    // Check for document URL from either data or initialUploadData
    const docUrl = pdf_url || initialUploadData?.s3_url;
    if (!docUrl) {
      toast.error("No document URL available for verification");
      return;
    }

    if (!uploadId) {
      toast.error("No upload ID available for verification");
      return;
    }

    setIsVerifying(true);
    try {
      // Get token from apiService instead of cookie
      const token = apiService.getToken();
      if (!token) {
        throw new Error("Authentication token not found");
      }

      // Prepare the FormData for the API call in the correct format
      const formData = new FormData();
      formData.append("circular_fetcher_id", uploadId);

      const convertedCoordinates =
        convertRedLinesToYTopBottom(currentCoordinates);

      // Send coordinates in the correct format (y_top/y_bottom) that the reupload endpoint expects
      const clauseData = {
        clause_dict: convertedCoordinates.clause_dict,
        clause_s3_url: convertedCoordinates.clause_s3_url || "",
      };

      formData.append("clause_data", JSON.stringify(clauseData));

      // Construct the correct API endpoint URL (using the new reupload endpoint)
      const apiEndpoint = `${API_BASE_URL}/circular/reupload`;

      // Create AbortController for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30 * 60 * 1000); // 30 minutes

      const response = await fetch(apiEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `API request failed: ${response.status} - ${errorText}`
        );
      }

      const result = await response.json();

      if (result && typeof uploadId === "string") {
        uploadCompletionCache.setReuploadResponse(uploadId, result);
      }

      toast.success("Document verified successfully!");

      if (result.existing_regulatory_communication_id) {
        setIsDuplicate(true);
        setDuplicateCommunicationId(
          result.existing_regulatory_communication_id
        );

        // Save duplicate detection to local storage (without user decision yet)
        if (typeof uploadId === "string") {
          saveDuplicateDecision({
            uploadId,
            isDuplicate: true,
            existingCommunicationId:
              result.existing_regulatory_communication_id,
            userDecision: null,
            timestamp: Date.now(),
          });
        }
      }

      // Trigger data refresh after successful verification with metadata
      await handleReuploadWithVerificationState(result);
    } catch (error) {
      // Handle timeout errors specifically
      if (error instanceof DOMException && error.name === "AbortError") {
        console.error("Verification failed due to timeout:", error);
        toast.error("Request timed out after 30 minutes. Please try again.");
      } else {
        console.error("Verification failed:", error);
        toast.error(
          `Failed to verify document: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    } finally {
      setIsVerifying(false);
    }
  }, [
    coordinates,
    uploadId,
    pdf_url,
    initialUploadData?.s3_url,
    handleReuploadWithVerificationState,
    clause_dict,
    initialUploadData,
    convertRedLinesToYTopBottom,
  ]);

  // New verification handler for top bar
  const handleStreamingVerification = useCallback(async () => {
    let currentCoordinates = coordinates;
    if (!currentCoordinates || Object.keys(currentCoordinates).length === 0) {
      if (clause_dict && Object.keys(clause_dict).length > 0) {
        currentCoordinates = { clause_dict: clause_dict };
      } else if (initialUploadData?.coordinates) {
        currentCoordinates = initialUploadData.coordinates;
      }
    }

    if (!currentCoordinates || Object.keys(currentCoordinates).length === 0) {
      toast.error("No coordinate data available for verification");
      return;
    }

    // Check for document URL from either data or initialUploadData
    const docUrl = pdf_url || initialUploadData?.s3_url;
    if (!docUrl) {
      toast.error("No document URL available for verification");
      return;
    }

    if (!uploadId) {
      toast.error("No upload ID available for verification");
      return;
    }

    setIsVerifying(true);
    try {
      // Get token from apiService instead of cookie
      const token = apiService.getToken();
      if (!token) {
        throw new Error("Authentication token not found");
      }

      // Prepare the FormData for the API call in the correct format
      const formData = new FormData();
      formData.append("circular_fetcher_id", uploadId);

      const convertedCoordinates =
        convertRedLinesToYTopBottom(currentCoordinates);

      // Send coordinates in the correct format (y_top/y_bottom) that the reupload endpoint expects
      const clauseData = {
        clause_dict: convertedCoordinates.clause_dict,
        clause_s3_url: convertedCoordinates.clause_s3_url || "",
      };

      formData.append("clause_data", JSON.stringify(clauseData));

      // Construct the correct API endpoint URL (using the new reupload endpoint)
      const apiEndpoint = `${API_BASE_URL}/circular/reupload/job`;

      // Create AbortController for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30 * 60 * 1000); // 30 minutes

      const response = await fetch(apiEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `API request failed: ${response.status} - ${errorText}`
        );
      }

      if (!response.body) {
        throw new Error("No response body available for verification");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let error = false;
      let done = false;

      let result: ReuploadResponse = {};

      try {
        while (true) {
          const { value, done: doneReading } = await reader?.read();
          done = doneReading;

          if (done) {
            break;
          }

          if (value) {
            const chunk = decoder.decode(value, { stream: true });
            buffer += chunk;

            let processedAny = true;

            while (processedAny && buffer.length > 0) {
              processedAny = false;

              try {
                let braceCount = 0;
                let start = -1;

                for (let i = 0; i < buffer.length; i++) {
                  if (buffer[i] === "{") {
                    if (start === -1) start = i;
                    braceCount++;
                  } else if (buffer[i] === "}") {
                    braceCount--;

                    if (braceCount === 0 && start !== -1) {
                      const jsonStr = buffer.substring(start, i + 1);
                      try {
                        const parsed = JSON.parse(jsonStr);

                        if (parsed.data.error) {
                          setReuploadStreamText("");
                          error = true;
                          break;
                        }

                        if (parsed.final) {
                          done = true;
                          setReuploadStreamText("");
                          result.existing_regulatory_communication_id =
                            parsed.data.existing_regulatory_communication_id;
                          break;
                        }

                        if (parsed.success && parsed.message && !parsed.final) {
                          setReuploadStreamText(parsed.message);
                        }

                        buffer = buffer.substring(i + 1);
                        processedAny = true;
                        break;
                      } catch (parseError) {
                        setReuploadStreamText("");
                        break;
                      }
                    }
                  }
                }

                if (done) break;
              } catch (e) {
                setReuploadStreamText("");
                break;
              }
            }
          }
        }
      } catch (error) {
        console.error("Verification failed:", error);
        toast.error(
          `Failed to verify document: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }

      if (result && typeof uploadId === "string") {
        uploadCompletionCache.setReuploadResponse(uploadId, result);
      }

      if (error) {
        toast.error("Failed to verify document");
        return;
      }

      toast.success("Document verified successfully!");

      if (result.existing_regulatory_communication_id) {
        setIsDuplicate(true);
        setDuplicateCommunicationId(
          result.existing_regulatory_communication_id
        );

        // Save duplicate detection to local storage (without user decision yet)
        if (typeof uploadId === "string") {
          saveDuplicateDecision({
            uploadId,
            isDuplicate: true,
            existingCommunicationId:
              result.existing_regulatory_communication_id,
            userDecision: null,
            timestamp: Date.now(),
          });
        }
      }

      // Trigger data refresh after successful verification with metadata
      await handleReuploadWithVerificationState(result);
    } catch (error) {
      // Handle timeout errors specifically
      if (error instanceof DOMException && error.name === "AbortError") {
        console.error("Verification failed due to timeout:", error);
        toast.error("Request timed out after 30 minutes. Please try again.");
      } else {
        console.error("Verification failed:", error);
        toast.error(
          `Failed to verify document: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    } finally {
      setIsVerifying(false);
    }
  }, [
    coordinates,
    uploadId,
    pdf_url,
    initialUploadData?.s3_url,
    handleReuploadWithVerificationState,
    clause_dict,
    initialUploadData,
    convertRedLinesToYTopBottom,
  ]);

  // Show loading state until fully initialized to prevent 500 errors
  if (!isInitialized) {
    const isWindows =
      typeof window !== "undefined" && navigator.userAgent.includes("Windows");

    return (
      <div className="w-full h-[calc(100vh-4rem)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin h-8 w-8 border-2 border-blue-600 border-t-transparent rounded-full"></div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Loading document...
          </p>
        </div>
      </div>
    );
  }

  // Handle case where upload has no data at all
  if (
    isInitialized &&
    status === "no_data" &&
    !initialUploadData?.s3_url &&
    !clause_dict
  ) {
    return (
      <div className="w-full h-[calc(100vh-4rem)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="text-red-500 text-lg">⚠️</div>
          <p className="text-lg font-medium text-neutral-900 dark:text-neutral-100">
            Document Not Found
          </p>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md">
            This upload does not exist or has expired. Please go back and upload
            a new document.
          </p>
          <Link
            href="/"
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <UploadTopBar
        status={status}
        isPolling={isProcessing}
        onNextStep={processNextStep}
        nextStepLabel={getNextStepLabel()}
        isCompleted={isCompleted()}
        communicationId={regulatoryCommunicationId}
        coordinates={coordinates}
        uploadId={typeof uploadId === "string" ? uploadId : undefined}
        completedSteps={completedSteps || undefined}
        onVerification={handleStreamingVerification}
        reuploadStreamText={reuploadStreamText}
        isVerifying={isVerifying}
        isDuplicate={isDuplicate}
        userDuplicateDecision={userDuplicateDecision}
      />
      <div className="w-full flex gap-2 px-3 items-start">
        {currentView === "library" &&
        completedSteps.includes("regulatory_library") ? null : (
          <DocumentViewerArea
            isCollapsed={isDocumentViewerCollapsed}
            onToggleCollapse={toggleDocumentViewer}
            documentUrl={authenticatedDocumentUrl}
            extractedClauseData={
              clause_dict ? { clause_dict: clause_dict } : {}
            }
            onCoordinatesChange={handleCoordinatesChange}
            onPdfPagesReady={setPageImages}
            isAddingHighlight={isAddingHighlight}
            onAddHighlightComplete={handleAddHighlightComplete}
            onAddHighlight={handleAddHighlight}
            coordinates={coordinates}
            uploadId={typeof uploadId === "string" ? uploadId : undefined}
            onReuploadSuccess={handleReuploadWithVerificationState}
            readOnly={completedSteps.includes("basic_metadata")}
            initialCoordinates={initialUploadData?.coordinates}
            isVerifying={isVerifying}
            isSidebarHidden={isVerifying || status === "no_data"}
            highlightedClauseNumber={highlightedClauseNumber}
            onViewToggle={handleViewToggle}
            isLibraryAvailable={completedSteps.includes("regulatory_library")}
          />
        )}
      </div>
    </div>
  );
};

export default UploadPage;
