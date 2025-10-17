import { apiService } from "@/lib/services/new-api-service";
import { toast } from "sonner";
import useSWR from "swr";

const API_CACHE_KEYS = {
  ALL_REGULATORS: "all-regulators",
  ORG_REGULATORS: (orgId: string) => `org-regulators-${orgId}`,
};

export interface RegulatorResponse {
  id: string;
  regulator_name: string;
  communication_types: {
    comm_type: string;
    comm_type_name: string;
  }[];
}

const fetchAllRegulators = async (): Promise<RegulatorResponse[]> => {
  const response = await apiService.fetchRegulators(null);
  return response;
};

const fetchOrgRegulators = async (
  orgId: string
): Promise<RegulatorResponse[]> => {
  const response = await apiService.fetchRegulators(orgId);
  return response;
};

export function useRegulators() {
  const {
    data,
    error,
    isLoading,
    mutate: mutateAllRegulators,
  } = useSWR(API_CACHE_KEYS.ALL_REGULATORS, fetchAllRegulators, {
    onError: (err) => {
      toast.error(`Error fetching regulators: ${err.message}`);
    },
  });
  return {
    regulators: data,
    error,
    isLoading,
    mutateAllRegulators,
  };
}

export function useOrgRegulators(orgId: string) {
  const {
    data,
    error,
    isLoading,
    mutate: mutateOrgRegulators,
  } = useSWR(
    API_CACHE_KEYS.ORG_REGULATORS(orgId),
    () => fetchOrgRegulators(orgId),
    {
      onError: (err) => {
        toast.error(`Error fetching regulators: ${err.message}`);
      },
    }
  );
  return {
    regulators: data,
    error,
    isLoading,
    mutateOrgRegulators,
  };
}
