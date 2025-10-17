import { StreamingStep } from "@/components/upload/streaming-progress";
import { API_BASE_URL } from "@/lib/services/new-api-config";
import { apiService } from "@/lib/services/new-api-service";
import {
  getBoxesApiResponse,
  getUploadStepCompletionStatus,
  UploadStepCompletionResponse,
} from "@/services/upload-api";
import { useCallback, useEffect, useRef, useState } from "react";

export type UploadStatus =
  | "ready"
  | "processing"
  | "completed"
  | "failed"
  | "no_data";

export type ProcessingStep =
  | "basic_metadata"
  | "references"
  | "regulatory_library"
  | "tasks"
  | "detailed_metadata";

interface UploadStatusState {
  status: UploadStatus;
  currentStep: ProcessingStep | null;
  completedSteps: ProcessingStep[];
  lastStatusMessage: string | null;
  error: string | null;
  completionData: UploadStepCompletionResponse | null;
  isProcessing: boolean;
  regulatoryCommunicationId: string | null;
  clause_dict: Record<
    string,
    {
      y_top: {
        y_top: number;
        page_number: number;
        page_height: number;
      };
      y_bottom: {
        y_bottom: number;
        page_number: number;
        page_height: number;
      };
    }
  >;
  pdf_url: string | null;
  // Initial upload response data for PDF rendering
  initialUploadData: {
    s3_url: string;
    coordinates: any;
  } | null;
  // Streaming progress state
  streamingSteps: StreamingStep[];
  isStreaming: boolean;
}

interface UploadCompletionCache {
  uploadId: string;
  completionData: UploadStepCompletionResponse;
  regulatoryCommunicationId: string | null;
  timestamp: number;
  lastUpdatedStep: ProcessingStep | null;
}

interface InitialUploadResponse {
  success: boolean;
  s3_url: string;
  coordinates: {
    clause_dict: Record<
      string,
      {
        pages: Array<{
          page: number;
          height: number;
          red_lines: number[];
        }>;
      }
    >;
    clause_s3_url: string;
  };
  circular_fetcher_id: string;
  isReupload?: boolean; // Flag to identify if this is from reupload
  timestamp?: number; // Timestamp for when this was stored
}

const STEP_SEQUENCE: ProcessingStep[] = [
  "basic_metadata",
  "references",
  "regulatory_library",
  "tasks",
  "detailed_metadata",
];

const CACHE_KEY_PREFIX = "upload_completion_cache_";
const INITIAL_UPLOAD_KEY_PREFIX = "initial_upload_response_";
const REUPLOAD_KEY_PREFIX = "reupload_response_"; // New prefix for reupload data
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

// Upload completion caching utilities
const uploadCompletionCache = {
  set(
    uploadId: string,
    completionData: UploadStepCompletionResponse,
    regulatoryCommunicationId: string | null,
    lastUpdatedStep: ProcessingStep | null = null
  ) {
    const cacheData: UploadCompletionCache = {
      uploadId,
      completionData,
      regulatoryCommunicationId,
      timestamp: Date.now(),
      lastUpdatedStep,
    };
    localStorage.setItem(
      `${CACHE_KEY_PREFIX}${uploadId}`,
      JSON.stringify(cacheData)
    );
  },

  get(uploadId: string): UploadCompletionCache | null {
    const cached = localStorage.getItem(`${CACHE_KEY_PREFIX}${uploadId}`);
    if (!cached) return null;

    try {
      const cacheData: UploadCompletionCache = JSON.parse(cached);

      // Check if cache has expired
      if (Date.now() - cacheData.timestamp > CACHE_DURATION) {
        this.clear(uploadId);
        return null;
      }

      return cacheData;
    } catch {
      this.clear(uploadId);
      return null;
    }
  },

  clear(uploadId: string) {
    localStorage.removeItem(`${CACHE_KEY_PREFIX}${uploadId}`);
  },

  markReupload(uploadId: string) {
    // Mark that a re-upload occurred, which will force a fresh data fetch
    localStorage.setItem(
      `${CACHE_KEY_PREFIX}${uploadId}_reupload`,
      Date.now().toString()
    );
  },

  wasReuploadPerformed(uploadId: string): boolean {
    const reuploadMarker = localStorage.getItem(
      `${CACHE_KEY_PREFIX}${uploadId}_reupload`
    );
    if (!reuploadMarker) return false;

    // Check if re-upload happened recently (within last 5 minutes)
    const reuploadTime = parseInt(reuploadMarker);
    const wasRecent = Date.now() - reuploadTime < 5 * 60 * 1000;

    if (!wasRecent) {
      localStorage.removeItem(`${CACHE_KEY_PREFIX}${uploadId}_reupload`);
    }

    return wasRecent;
  },

  clearReuploadMarker(uploadId: string) {
    localStorage.removeItem(`${CACHE_KEY_PREFIX}${uploadId}_reupload`);
  },

  hasDataBeenFetched(uploadId: string): boolean {
    // Check if data has ever been fetched for this upload
    return (
      localStorage.getItem(`${CACHE_KEY_PREFIX}${uploadId}_fetched`) === "true"
    );
  },

  markDataFetched(uploadId: string) {
    // Mark that data has been fetched at least once for this upload
    localStorage.setItem(`${CACHE_KEY_PREFIX}${uploadId}_fetched`, "true");
  },

  // Initial upload response methods
  setInitialUploadResponse(uploadId: string, response: InitialUploadResponse) {
    localStorage.setItem(
      `${INITIAL_UPLOAD_KEY_PREFIX}${uploadId}`,
      JSON.stringify({
        ...response,
        timestamp: Date.now(),
        isReupload: false, // Mark as initial upload
      })
    );
  },

  getInitialUploadResponse(uploadId: string): InitialUploadResponse | null {
    // First check if there's reupload data, which takes precedence
    const reuploadData = this.getReuploadResponse(uploadId);
    if (reuploadData) {
      return reuploadData;
    }

    // Fall back to initial upload data
    const cached = localStorage.getItem(
      `${INITIAL_UPLOAD_KEY_PREFIX}${uploadId}`
    );
    if (!cached) return null;

    try {
      const cacheData = JSON.parse(cached);

      // Check if cache has expired
      if (Date.now() - cacheData.timestamp > CACHE_DURATION) {
        localStorage.removeItem(`${INITIAL_UPLOAD_KEY_PREFIX}${uploadId}`);
        return null;
      }

      return cacheData;
    } catch {
      localStorage.removeItem(`${INITIAL_UPLOAD_KEY_PREFIX}${uploadId}`);
      return null;
    }
  },

  clearInitialUploadResponse(uploadId: string) {
    localStorage.removeItem(`${INITIAL_UPLOAD_KEY_PREFIX}${uploadId}`);
  },

  // New methods for reupload data
  setReuploadResponse(uploadId: string, response: any) {
    const dataToStore: InitialUploadResponse = {
      success: response.success || true,
      s3_url: response.s3_url || "",
      coordinates: response.parsed_data || response.coordinates || {},
      circular_fetcher_id: uploadId,
      isReupload: true,
      timestamp: Date.now(),
    };
    localStorage.setItem(
      `${REUPLOAD_KEY_PREFIX}${uploadId}`,
      JSON.stringify(dataToStore)
    );
  },

  getReuploadResponse(uploadId: string): InitialUploadResponse | null {
    const cached = localStorage.getItem(`${REUPLOAD_KEY_PREFIX}${uploadId}`);
    if (!cached) return null;

    try {
      const cacheData = JSON.parse(cached);

      // Check if cache has expired
      if (Date.now() - cacheData.timestamp > CACHE_DURATION) {
        localStorage.removeItem(`${REUPLOAD_KEY_PREFIX}${uploadId}`);
        return null;
      }

      return cacheData;
    } catch {
      localStorage.removeItem(`${REUPLOAD_KEY_PREFIX}${uploadId}`);
      return null;
    }
  },

  clearReuploadResponse(uploadId: string) {
    localStorage.removeItem(`${REUPLOAD_KEY_PREFIX}${uploadId}`);
  },

  // Check if reupload data exists
  hasReuploadData(uploadId: string): boolean {
    return localStorage.getItem(`${REUPLOAD_KEY_PREFIX}${uploadId}`) !== null;
  },
};

export const useUploadStatus = (uploadId: string) => {
  const [state, setState] = useState<UploadStatusState>({
    status: "no_data", // Start with no_data status
    currentStep: null,
    completedSteps: [],
    lastStatusMessage:
      "Upload completed. Re-upload document to fetch extracted data.",
    error: null,
    completionData: null,
    clause_dict: {},
    pdf_url: null,
    isProcessing: false,
    regulatoryCommunicationId: null,
    initialUploadData: null,
    streamingSteps: [],
    isStreaming: false,
  });

  const uploadIdRef = useRef<string>(uploadId);
  const hasInitializedRef = useRef<boolean>(false);

  useEffect(() => {
    uploadIdRef.current = uploadId;
    hasInitializedRef.current = false;
  }, [uploadId]);

  const analyzeCurrentStatus = (
    stepsResponse: UploadStepCompletionResponse
  ) => {
    const completedSteps: ProcessingStep[] = [];
    let currentStep: ProcessingStep | null = null;
    let status: UploadStatus = "ready";

    const d = (stepsResponse as any)?.data || {};
    const basicDone = !!d.basic_metadata_done;
    const referencesDone = !!d.references_done;
    const timelineDone = !!d.timeline_done;
    const tasksDone = !!d.tasks_done;
    const datesNotesDone = !!d.dates_notes_done;

    if (basicDone) {
      completedSteps.push("basic_metadata");
    }
    if (referencesDone) {
      completedSteps.push("references");
    }
    if (timelineDone) {
      completedSteps.push("regulatory_library");
    }
    if (tasksDone) {
      completedSteps.push("tasks");
    }
    if (datesNotesDone) {
      completedSteps.push("detailed_metadata");
      status = "completed";
    }

    if (completedSteps.length === 0) {
      status = "no_data";
    }

    if (status !== "completed" && status !== "no_data") {
      const nextStepIndex = completedSteps.length;
      if (nextStepIndex < STEP_SEQUENCE.length) {
        currentStep = STEP_SEQUENCE[nextStepIndex];
      }
    }

    return { completedSteps, currentStep, status };
  };

  const fetchCompletionStatus = useCallback(async () => {
    if (!uploadIdRef.current) return;

    try {
      setState((prev) => ({
        ...prev,
        isProcessing: true,
        status: "processing",
        lastStatusMessage: "Fetching completion status...",
      }));

      const stepCompletionResponse = await getUploadStepCompletionStatus(
        uploadIdRef.current
      );
      const boxesResponse = await getBoxesApiResponse(uploadIdRef.current);

      const { completedSteps, currentStep, status } = analyzeCurrentStatus(
        stepCompletionResponse
      );

      const lastCompletedStep =
        completedSteps.length > 0
          ? completedSteps[completedSteps.length - 1]
          : null;
      uploadCompletionCache.set(
        uploadIdRef.current,
        stepCompletionResponse,
        null,
        lastCompletedStep
      );
      uploadCompletionCache.markDataFetched(uploadIdRef.current);

      setState((prev) => ({
        ...prev,
        completionData: stepCompletionResponse,
        completedSteps,
        currentStep,
        status,
        isProcessing: false,
        lastStatusMessage:
          status === "completed"
            ? "All steps completed"
            : status === "no_data"
            ? "Re-upload needed to start processing"
            : `Ready to process ${currentStep}`,
        regulatoryCommunicationId:
          boxesResponse.data.regulatory_communication_id || null,
      }));
    } catch (error) {
      console.error("Error fetching completion status:", error);
      setState((prev) => ({
        ...prev,
        status: "failed",
        error:
          error instanceof Error
            ? error.message
            : "Failed to load completion status",
        isProcessing: false,
        lastStatusMessage: "Failed to fetch completion status",
        regulatoryCommunicationId: null,
      }));
    }
  }, []);

  const handleReuploadWithMetadata = useCallback(
    async (reuploadResult: any) => {
      if (!uploadIdRef.current || !reuploadResult) return;

      try {
        // Store reupload response coordinates separately for persistence across page refreshes
        if (
          reuploadResult.s3_url ||
          reuploadResult.parsed_data ||
          reuploadResult.coordinates
        ) {
          uploadCompletionCache.setReuploadResponse(
            uploadIdRef.current,
            reuploadResult
          );
        }

        await fetchCompletionStatus();
      } catch (error) {
        console.error("Error processing reupload with metadata:", error);
        await fetchCompletionStatus();
      }
    },
    [fetchCompletionStatus]
  );

  const processNextStep = useCallback(async () => {
    if (
      !uploadIdRef.current ||
      state.isProcessing ||
      state.status === "completed" ||
      state.status === "no_data" ||
      !state.completionData
    ) {
      return;
    }

    try {
      setState((prev) => ({
        ...prev,
        isProcessing: true,
        isStreaming: true,
        status: "processing",
        streamingSteps: [],
      }));

      const url = `${API_BASE_URL}/circular/${uploadIdRef.current}/process-steps`;

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiService.getToken()}`,
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      if (!response.body) {
        throw new Error("No response body available for streaming");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let currentSteps: StreamingStep[] = [];
      let buffer = "";

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;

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

                      if (
                        parsed.success &&
                        parsed.job_data &&
                        parsed.job_data.data
                      ) {
                        const step: StreamingStep = {
                          id: parsed.job_data._id || `step-${Date.now()}`,
                          status:
                            parsed.job_status === "completed"
                              ? "completed"
                              : "in_progress",
                          data: parsed.job_data.data,
                        };

                        // Always add new steps to show progression
                        const existingIndex = currentSteps.findIndex(
                          (s) => s.id === step.id
                        );
                        if (existingIndex >= 0) {
                          // Update existing step status
                          currentSteps[existingIndex] = step;
                        } else {
                          // Add new step
                          currentSteps = [step];
                        }

                        setState((prev) => ({
                          ...prev,
                          streamingSteps: [...currentSteps],
                        }));
                      }

                      if (parsed.final) {
                        done = true;
                        break;
                      }

                      // Remove processed JSON from buffer
                      buffer = buffer.substring(i + 1);
                      processedAny = true;
                      break;
                    } catch (parseError) {
                      break;
                    }
                  }
                }
              }

              if (done) break;
            } catch (e) {
              break;
            }
          }
        }
      }

      // Mark all steps as completed
      const completedSteps = currentSteps.map((step) => ({
        ...step,
        status: "completed" as const,
      }));

      setState((prev) => ({
        ...prev,
        streamingSteps: completedSteps,
      }));

      // Fetch the updated completion status immediately without artificial delay
      const completionResponse = await getUploadStepCompletionStatus(
        uploadIdRef.current
      );

      const {
        completedSteps: processedSteps,
        currentStep,
        status,
      } = analyzeCurrentStatus(completionResponse);

      // Update cache with new completion data
      const lastCompletedStep =
        processedSteps.length > 0
          ? processedSteps[processedSteps.length - 1]
          : null;
      uploadCompletionCache.set(
        uploadIdRef.current,
        completionResponse,
        state.regulatoryCommunicationId,
        lastCompletedStep
      );

      setState((prev) => ({
        ...prev,
        completionData: completionResponse,
        completedSteps: processedSteps,
        currentStep,
        status,
        isProcessing: false,
        isStreaming: false,
        streamingSteps: [],
        lastStatusMessage:
          status === "completed"
            ? "All steps completed successfully!"
            : "Processing completed",
      }));
    } catch (error) {
      console.error("Error processing upload step:", error);
      setState((prev) => ({
        ...prev,
        status: "failed",
        error:
          error instanceof Error
            ? error.message
            : "Failed to process upload step",
        isProcessing: false,
        isStreaming: false,
        streamingSteps: [],
      }));
    }
  }, [
    state.isProcessing,
    state.status,
    state.regulatoryCommunicationId,
    state.completionData,
  ]);

  const refreshDataAfterReupload = useCallback(async () => {
    uploadCompletionCache.markReupload(uploadIdRef.current);
    await fetchCompletionStatus();
    uploadCompletionCache.clearReuploadMarker(uploadIdRef.current);
  }, [fetchCompletionStatus]);

  const getNextStepLabel = () => {
    if (state.status === "completed") return null;
    if (state.status === "no_data") return "Re-upload document to fetch data";
    if (!state.currentStep) return null;

    const stepLabels: Record<ProcessingStep, string> = {
      basic_metadata: "Next: References",
      references: "Next: References",
      regulatory_library: "Next: Regulation Library",
      tasks: "Next: Tasks",
      detailed_metadata: "Next: Dates & Notes",
    };

    return stepLabels[state.currentStep];
  };

  const isCompleted = () => state.status === "completed";

  const getInitialUploadResponseWithRetry = async (
    uploadId: string,
    maxRetries = 3
  ): Promise<InitialUploadResponse | null> => {
    for (let i = 0; i < maxRetries; i++) {
      const result = uploadCompletionCache.getInitialUploadResponse(uploadId);
      if (result) {
        return result;
      }

      if (i < maxRetries - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, 50 * Math.pow(2, i))
        );
      }
    }
    return null;
  };

  // Initialize on mount - Always fetch fresh steps and boxes for context
  useEffect(() => {
    if (!uploadId || hasInitializedRef.current) return;

    hasInitializedRef.current = true;

    // Initialize with retry logic for race conditions
    const initializeWithRetry = async () => {
      try {
        const [stepsResult, boxesResult] = await Promise.allSettled([
          getUploadStepCompletionStatus(uploadId),
          getBoxesApiResponse(uploadId),
        ]);

        const apiCompletionData =
          stepsResult.status === "fulfilled" ? stepsResult.value : null;
        const boxes =
          boxesResult.status === "fulfilled" ? boxesResult.value : null;

        // Get initial upload response (and prioritize reupload cached response)
        const initialUploadResponse = await getInitialUploadResponseWithRetry(
          uploadId,
          5
        );

        // Cache steps response if present
        if (apiCompletionData) {
          const { completedSteps } = analyzeCurrentStatus(apiCompletionData);
          const lastCompletedStep =
            completedSteps.length > 0
              ? completedSteps[completedSteps.length - 1]
              : null;
          uploadCompletionCache.set(
            uploadId,
            apiCompletionData,
            null,
            lastCompletedStep
          );
          uploadCompletionCache.markDataFetched(uploadId);
        }

        if (apiCompletionData) {
          const { completedSteps, currentStep, status } =
            analyzeCurrentStatus(apiCompletionData);

          const getStatusMessage = () => {
            if (status === "completed") return "All steps completed";
            if (status === "no_data")
              return "Re-upload needed to start processing";
            return `Ready to process ${currentStep}`;
          };

          setState({
            status,
            currentStep,
            completedSteps,
            lastStatusMessage: getStatusMessage(),
            error: null,
            completionData: apiCompletionData,
            isProcessing: false,
            regulatoryCommunicationId:
              boxes?.data.regulatory_communication_id || null,
            clause_dict: boxes?.data?.clause_dict || {},
            pdf_url: boxes?.data?.document_s3_url || null,
            initialUploadData: initialUploadResponse
              ? {
                  s3_url: initialUploadResponse.s3_url,
                  coordinates: initialUploadResponse.coordinates,
                }
              : null,
            streamingSteps: [],
            isStreaming: false,
          });
        } else if (boxes) {
          setState({
            status: "no_data",
            currentStep: null,
            completedSteps: [],
            lastStatusMessage:
              "Upload completed. Re-upload document to fetch extracted data.",
            error: null,
            completionData: null,
            isProcessing: false,
            regulatoryCommunicationId:
              boxes.data.regulatory_communication_id || null,
            clause_dict: boxes?.data?.clause_dict || {},
            pdf_url: boxes?.data?.document_s3_url || null,
            initialUploadData: initialUploadResponse
              ? {
                  s3_url: initialUploadResponse.s3_url,
                  coordinates: initialUploadResponse.coordinates,
                }
              : null,
            streamingSteps: [],
            isStreaming: false,
          });
        } else if (initialUploadResponse) {
          setState({
            status: "no_data",
            currentStep: null,
            completedSteps: [],
            lastStatusMessage:
              "Upload completed. Re-upload document to fetch extracted data.",
            error: null,
            completionData: null,
            isProcessing: false,
            regulatoryCommunicationId: null,
            clause_dict: {},
            pdf_url: null,
            initialUploadData: {
              s3_url: initialUploadResponse.s3_url,
              coordinates: initialUploadResponse.coordinates,
            },
            streamingSteps: [],
            isStreaming: false,
          });
        } else {
          setState({
            status: "no_data",
            currentStep: null,
            completedSteps: [],
            lastStatusMessage: "Waiting for document re-upload to fetch data",
            error: null,
            completionData: null,
            isProcessing: false,
            regulatoryCommunicationId: null,
            clause_dict: {},
            pdf_url: null,
            initialUploadData: null,
            streamingSteps: [],
            isStreaming: false,
          });
        }
      } catch (error) {
        console.error("Error during initialization:", error);
        setState((prev) => ({
          ...prev,
          status: "failed",
          error: "Failed to initialize upload data",
          isProcessing: false,
        }));
      }
    };

    initializeWithRetry();
  }, [uploadId]);

  return {
    ...state,
    processNextStep,
    getNextStepLabel,
    isCompleted,
    refreshData: fetchCompletionStatus,
    refreshDataAfterReupload,
    handleReuploadWithMetadata,
    isPolling: state.isProcessing,
  };
};

// Export cache utilities for use by other components
export { uploadCompletionCache };
