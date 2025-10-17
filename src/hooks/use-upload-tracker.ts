import {
  AllUploadTracker,
  deleteUploadFromTracker,
  getAllUploadTracker,
  startManualUploadFromTracker,
} from "@/services/upload-api";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";
import { uploadCompletionCache } from "./use-upload-status";

export interface CommunicationUploadItem {
  id: string;
  title: string;
  authority: string;
  issueDate?: string;
  uploadStartDate?: string;
  uploadCompletedDate?: string;
  status:
    | "complete"
    | "to-be-processed"
    | "metadata-extracted"
    | "references-extracted"
    | "timeline-updated"
    | "tasks-generated"
    | "failed";
  progress?: number;
  errorMessage?: string;
  communicationType: string;
  sourceUrl?: string;
  fileUrl?: string;
  scrapedAt?: string;
  apiStatus?: AllUploadTracker["data"][0]["status"]; // Keep track of original API status
  isScraped?: boolean;
  scrapedUrl?: string;
}

// Map API status to UI status
const mapApiStatusToUIStatus = (
  apiStatus: AllUploadTracker["data"][0]["status"]
): CommunicationUploadItem["status"] => {
  switch (apiStatus) {
    case "in_tracker":
      return "to-be-processed";
    case "basic_metadata_done":
      return "metadata-extracted";
    case "references_done":
      return "references-extracted";
    case "timeline_done":
      return "timeline-updated";
    case "tasks_done":
      return "tasks-generated";
    case "final_done":
      return "complete";
    default:
      return "failed";
  }
};

// Map API data to UI data
const mapApiDataToUIData = (
  apiData: AllUploadTracker["data"][0]
): CommunicationUploadItem => {
  return {
    id: apiData._id,
    title: apiData.circular_title,
    authority: apiData.regulator,
    issueDate: apiData.issue_date,
    uploadStartDate: apiData.created_at,
    uploadCompletedDate:
      apiData.status === "final_done" ? apiData.updated_at : undefined,
    status: mapApiStatusToUIStatus(apiData.status),
    communicationType: apiData.doc_type,
    sourceUrl: apiData.source_url,
    fileUrl: apiData.circular_file_url,
    scrapedAt: apiData.scraped_at,
    apiStatus: apiData.status,
    isScraped: apiData.is_scraped,
    scrapedUrl: apiData.regulator_website_url,
  };
};

export const useUploadTracker = (businessUnitId?: string) => {
  const router = useRouter();
  const [isStartingUpload, setIsStartingUpload] = useState<
    Record<string, boolean>
  >({});

  // Fetch upload tracker data from API
  const {
    data: apiData,
    error,
    isLoading,
    mutate,
  } = useSWR<AllUploadTracker>(
    businessUnitId ? ["upload-tracker", businessUnitId] : null,
    () =>
      businessUnitId
        ? getAllUploadTracker(businessUnitId)
        : Promise.resolve({ success: false, data: [] }),
    {
      revalidateOnFocus: true,
    }
  );

  // Map API data to UI format
  const items: CommunicationUploadItem[] =
    apiData?.data?.map(mapApiDataToUIData) || [];

  const removeItem = useCallback(
    async (id: string) => {
      try {
        await deleteUploadFromTracker(id);
        await mutate();
      } catch (error) {
        console.error("Error deleting upload from tracker:", error);
        toast.error(
          error instanceof Error ? error.message : "Failed to delete upload"
        );
      }
    },
    [mutate]
  );

  const startUpload = useCallback(
    async (itemId: string) => {
      try {
        setIsStartingUpload((prev) => ({ ...prev, [itemId]: true }));

        // Call the API to start upload from tracker
        const response = await startManualUploadFromTracker(itemId);

        if (response.success) {
          // Store initial upload response for PDF rendering with red lines
          if (response.s3_url && response.coordinates) {
            uploadCompletionCache.setInitialUploadResponse(
              response.circular_fetcher_id,
              {
                success: response.success,
                s3_url: response.s3_url,
                coordinates: response.coordinates,
                circular_fetcher_id: response.circular_fetcher_id,
              }
            );
          }

          toast.success("Upload started successfully");

          // Navigate to upload page
          router.push(`/upload/${response.circular_fetcher_id}`);
        } else {
          throw new Error(response.message || "Failed to start upload");
        }
      } catch (error) {
        console.error("Error starting upload:", error);
        toast.error(
          error instanceof Error ? error.message : "Failed to start upload"
        );
      } finally {
        setIsStartingUpload((prev) => ({ ...prev, [itemId]: false }));
      }
    },
    [router]
  );

  const resumeUpload = useCallback(
    async (itemId: string) => {
      try {
        setIsStartingUpload((prev) => ({ ...prev, [itemId]: true }));

        const response = await startManualUploadFromTracker(itemId);

        if (response.success) {
          const uploadId = response.circular_fetcher_id;

          // Store initial upload response for PDF rendering
          if (response.s3_url && response.coordinates) {
            const dataToStore = {
              success: response.success,
              s3_url: response.s3_url,
              coordinates: response.coordinates,
              circular_fetcher_id: response.circular_fetcher_id,
            };

            uploadCompletionCache.setInitialUploadResponse(
              uploadId,
              dataToStore
            );

            // Immediately verify the data was stored
            const storedData =
              uploadCompletionCache.getInitialUploadResponse(uploadId);

            // Also check localStorage directly
            const localStorageKey = `initial_upload_response_${uploadId}`;
            const rawStoredData = localStorage.getItem(localStorageKey);
          } else {
          }

          // Get the item from tracker to check its status
          const trackerItem = items.find((item) => item.id === itemId);

          const shouldFetchData =
            trackerItem &&
            !["to-be-processed", "failed"].includes(trackerItem.status);

          // // For resumed uploads with existing progress, fetch the processed data
          // if (shouldFetchData) {
          //   try {
          //     const dataResponse = await getUploadStepData(uploadId);

          //     if (dataResponse.success && dataResponse.data) {
          //       uploadDataCache.set(
          //         uploadId,
          //         dataResponse.data,
          //         dataResponse.regulatory_communication_id,
          //       );
          //     }
          //   } catch (error) {}
          // }

          // Add delay to ensure localStorage operations complete
          await new Promise((resolve) => setTimeout(resolve, 200));

          toast.success("Resuming upload");

          // Navigate to upload page
          router.push(`/upload/${uploadId}`);
        } else {
          throw new Error(response.message || "Failed to resume upload");
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Failed to resume upload"
        );
      } finally {
        setIsStartingUpload((prev) => ({ ...prev, [itemId]: false }));
      }
    },
    [router, items]
  );

  const retryUpload = useCallback(
    async (itemId: string) => {
      // For failed uploads, try to restart the process
      await startUpload(itemId);
    },
    [startUpload]
  );

  const refreshData = useCallback(() => {
    mutate();
  }, [mutate]);

  // Legacy methods for backward compatibility (can be removed if not used elsewhere)
  const addItem = useCallback(
    (item: Omit<CommunicationUploadItem, "id">) => {
      // This would typically involve calling an API to add a new tracker item
      // For now, just refresh the data
      mutate();
      return Date.now().toString();
    },
    [mutate]
  );

  const updateItem = useCallback(
    (id: string, updates: Partial<CommunicationUploadItem>) => {
      // This would typically involve calling an API to update a tracker item
      // For now, just refresh the data
      mutate();
    },
    [mutate]
  );

  return {
    items,
    isLoading,
    error,
    addItem,
    updateItem,
    removeItem,
    resumeUpload,
    retryUpload,
    startUpload,
    refreshData,
    isStartingUpload,
  };
};
