import {
  API_CACHE_KEYS,
  BasicMetadata,
  BoxesApiResponse,
  DetailedMetadata,
  getBasicMetadata,
  getBoxesApiResponse,
  getDetailedMetadata,
  getReferencesData,
  getTasksData,
  getTimelineData,
  References,
  RegulatoryLibrary,
  Tasks,
} from "@/services/upload-api";
import useSWR from "swr";

export function useUploadBoxes(uploadId: string) {
  const { data, error, isLoading } = useSWR<BoxesApiResponse>(
    uploadId ? [API_CACHE_KEYS.UPLOAD_BOXES(uploadId)] : null,
    () => getBoxesApiResponse(uploadId)
  );

  return {
    clause_dict: { clause_dict: data?.data.clause_dict },
    pdf_url: data?.data.document_s3_url,
    loadingBoxes: isLoading,
    errorBoxes: error,
  };
}

export function useBasicMetadata(uploadId: string) {
  const { data, error, isLoading } = useSWR<BasicMetadata | null>(
    uploadId ? [API_CACHE_KEYS.BASIC_METADATA(uploadId)] : null,
    () => getBasicMetadata(uploadId)
  );

  return {
    basicMetadata: data?.data,
    loadingBasicMetadata: isLoading,
    errorBasicMetadata: error,
  };
}

export function useReferences(uploadId: string) {
  const { data, error, isLoading } = useSWR<References | null>(
    uploadId ? [API_CACHE_KEYS.REFERENCES(uploadId)] : null,
    () => getReferencesData(uploadId)
  );

  return {
    references: data?.data,
    loadingReferences: isLoading,
    errorReferences: error,
  };
}

export function useRegulatoryLibrary(uploadId: string) {
  const { data, error, isLoading } = useSWR<RegulatoryLibrary | null>(
    uploadId ? [API_CACHE_KEYS.TIMELINE(uploadId)] : null,
    () => getTimelineData(uploadId)
  );

  return {
    regulatoryLibrary: data?.data,
    loadingRegulatoryLibrary: isLoading,
    errorRegulatoryLibrary: error,
  };
}

export function useTasks(uploadId: string) {
  const { data, error, isLoading } = useSWR<Tasks | null>(
    uploadId ? [API_CACHE_KEYS.TASKS(uploadId)] : null,
    () => getTasksData(uploadId)
  );

  return {
    tasks: data?.data,
    loadingTasks: isLoading,
    errorTasks: error,
  };
}

export function useDetailedMetadata(uploadId: string) {
  const { data, error, isLoading } = useSWR<DetailedMetadata | null>(
    uploadId ? [API_CACHE_KEYS.DETAILED_METADATA(uploadId)] : null,
    () => getDetailedMetadata(uploadId)
  );

  return {
    dates: data?.data.dates,
    notes: data?.data.notes,
    loadingDates: isLoading,
    loadingNotes: isLoading,
    errorMetadata: error,
  };
}
