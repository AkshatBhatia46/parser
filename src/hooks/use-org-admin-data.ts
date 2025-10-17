import {
  API_CACHE_KEYS,
  AddBusinessUnitRequest,
  AddDepartmentRequest,
  AddPersonRequest,
  AddReportingRelationRequest,
  AddTopicRequest,
  EditRiskGradingRequest,
  UpdateDepartmentRequest,
  UpdatePersonRequest,
  UpdateRegulatoryScope,
  UpdateReportingRelationRequest,
  UpdateTaskWorkflowStepRequest,
  UpdateTopicRequest,
  UpdateWorkflowStepRequest,
  addBusinessUnit,
  addDepartment,
  addPerson,
  addReportingRelation,
  addTopic,
  deleteComplianceWorkflow,
  deleteComplianceWorkflowStep,
  deleteDepartment,
  deletePerson,
  deleteRegulatoryScope,
  deleteReportingRelation,
  deleteTaskWorkflow,
  deleteTaskWorkflowStep,
  deleteTopic,
  editRiskGrading,
  fetchBusinessUnit,
  fetchBusinessUnitComplianceWorkflow,
  fetchBusinessUnitDepartments,
  fetchBusinessUnitPeople,
  fetchBusinessUnitReportingMatrix,
  fetchBusinessUnitTaskWorkflow,
  fetchBusinessUnitTopics,
  fetchRegulatoryScopes,
  getRiskGrading,
  reorderComplianceWorkflowSteps,
  reorderTaskWorkflowSteps,
  updateComplianceWorkflowStep,
  updateDepartment,
  updatePerson,
  updateRegulatoryScope,
  updateReportingRelation,
  updateTaskWorkflowStep,
  updateTopic,
} from "@/services/org-admin-api";
import { toast } from "sonner";
import useSWR, { mutate as globalMutate } from "swr";

// Custom hook for regulatory scopes
export function useRegulatoryScopes() {
  const {
    data: regulatoryScopes,
    error,
    isLoading,
    mutate: mutateScopes,
  } = useSWR(API_CACHE_KEYS.REGULATORY_SCOPES, fetchRegulatoryScopes, {
    revalidateOnFocus: false,
    dedupingInterval: 15 * 60 * 1000, // 15 minutes - shorter than other endpoints as this is main admin data
    refreshInterval: 60 * 60 * 1000, // Poll every 60 minutes to ensure data is fresh
    onError: (err) => {
      toast.error(`Error fetching regulatory scopes: ${err.message}`);
    },
  });

  // Function to add a new business unit
  const addNewBusinessUnit = async (data: AddBusinessUnitRequest) => {
    try {
      const response = await addBusinessUnit(data);

      // Update the cache with the new business unit
      if (regulatoryScopes && response.unit) {
        const updatedScopes = {
          ...regulatoryScopes,
          regulatory_scopes: [
            ...regulatoryScopes.regulatory_scopes,
            response.unit,
          ],
        };

        // Update the cache with the new data
        mutateScopes(updatedScopes, false);

        // Show success message
        toast.success("Business unit added successfully");

        return response.unit;
      }

      // If we don't have the current scopes, just revalidate
      mutateScopes();
      return response.unit;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to add business units"
        : "Failed to add business unit";
      toast.error(message || "Error adding business unit");
      throw error;
    }
  };

  // Function to delete a business unit
  const deleteBusinessUnit = async (unitId: string) => {
    try {
      await deleteRegulatoryScope(unitId);

      // Update the cache by removing the deleted business unit
      if (regulatoryScopes) {
        const updatedScopes = {
          ...regulatoryScopes,
          regulatory_scopes: regulatoryScopes.regulatory_scopes.filter(
            (scope) => scope.unit_id !== unitId
          ),
        };

        // Update the cache with the filtered data
        mutateScopes(updatedScopes, false);
      }

      // Show success message
      toast.success("Business unit deleted successfully");
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to delete business units"
        : "Failed to delete business unit";
      toast.error(message || "Error deleting business unit");
      throw error;
    }
  };

  // Function to update a business unit
  const updateBusinessUnit = async (
    unitId: string,
    data: UpdateRegulatoryScope
  ) => {
    try {
      const response = await updateRegulatoryScope(unitId, data);

      // Update the cache with the updated business unit
      if (regulatoryScopes && response.unit) {
        const updatedScopes = {
          ...regulatoryScopes,
          regulatory_scopes: regulatoryScopes.regulatory_scopes.map((scope) =>
            scope.unit_id === response.unit.unit_id ? response.unit : scope
          ),
        };

        // Update the cache with the new data
        mutateScopes(updatedScopes, false);

        // Show success message
        toast.success("Business unit updated successfully");

        return response.unit;
      }

      // If we don't have the current scopes, just revalidate
      mutateScopes();
      return response.unit;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to update business units"
        : "Failed to update business unit";
      toast.error(message || "Error updating business unit");
      throw error;
    }
  };

  return {
    regulatoryScopes,
    isLoading,
    error,
    mutateScopes,
    addNewBusinessUnit,
    deleteBusinessUnit,
    updateBusinessUnit,
  };
}

// Custom hook for business unit data
export function useBusinessUnit(unitId: string | null) {
  const {
    data: businessUnit,
    error,
    isLoading,
    mutate: mutateUnit,
  } = useSWR(
    unitId ? API_CACHE_KEYS.BUSINESS_UNIT(unitId) : null,
    unitId ? () => fetchBusinessUnit(unitId) : null,
    {
      revalidateOnFocus: false,
      dedupingInterval: 15 * 60 * 1000, // 15 minutes
      onError: (err) => {
        toast.error(`Error fetching business unit: ${err.message}`);
      },
    }
  );

  // Manually trigger a revalidation of business unit data
  const refreshBusinessUnit = () => {
    if (unitId) {
      mutateUnit();
    }
  };

  return {
    businessUnit,
    isLoading,
    error,
    refreshBusinessUnit,
    mutateUnit,
  };
}

// Hooks for fetching business unit data by tab
export function useBusinessUnitTopics(unitId: string | null) {
  const {
    data,
    error,
    isLoading,
    mutate: mutateTopics,
  } = useSWR(
    unitId ? [API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-topics", unitId] : null,
    () => (unitId ? fetchBusinessUnitTopics(unitId) : null),
    {
      revalidateOnFocus: false,
      dedupingInterval: 30000,
    }
  );

  const addNewTopic = async (topicData: AddTopicRequest) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      const response = await addTopic(unitId, topicData);

      // Update the cache with the new topic
      if (data && response.topic) {
        const updatedTopics = {
          ...data,
          topics: [...data.topics, response.topic],
        };

        // Update the cache with the new data
        mutateTopics(updatedTopics, false);

        // Also invalidate the main business unit data if it contains topics
        if (unitId) {
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success(response.message);

        return response.topic;
      }

      // If we don't have the current topics, just revalidate
      mutateTopics();

      // Also invalidate the main business unit data if it contains topics
      if (unitId) {
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
      }

      return response.topic;
    } catch (error: any) {
      console.error("Topic error caught:", error);
      const message = error.message.includes("403")
        ? "You are not authorized to add topics"
        : "Failed to add topic";
      toast.error(message || "Error adding topic");
      throw error;
    }
  };

  const updateExistingTopic = async (
    topicId: string,
    topicData: UpdateTopicRequest
  ) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      const response = await updateTopic(unitId, topicId, topicData);

      // Update the cache with the updated topic
      if (data && response.topic) {
        const updatedTopics = {
          ...data,
          topics: data.topics.map((topic) =>
            topic.topic_id === topicId ? response.topic : topic
          ),
        };

        // Update the cache with the new data
        mutateTopics(updatedTopics, false);

        // Also invalidate the main business unit data if it contains topics
        if (unitId) {
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success(response.message || "Topic updated successfully");

        return response.topic;
      }

      // If we don't have the current topics, just revalidate
      mutateTopics();

      // Also invalidate the main business unit data
      if (unitId) {
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
      }

      return response.topic;
    } catch (error: any) {
      console.error("Topic update error:", error);

      // Display an appropriate error message
      const message = error.message.includes("403")
        ? "You are not authorized to update topics"
        : "Failed to update topic";
      toast.error(message || "Error updating topic");
      throw error;
    }
  };

  const deleteExistingTopic = async (topicId: string) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      await deleteTopic(unitId, topicId);

      // Update the cache by removing the deleted topic
      if (data) {
        const updatedTopics = {
          ...data,
          topics: data.topics.filter((topic) => topic.topic_id !== topicId),
        };

        // Update the cache with the filtered data
        mutateTopics(updatedTopics, false);

        // Also invalidate the main business unit data if it contains topics
        if (unitId) {
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success("Topic deleted successfully");
      } else {
        // If we don't have the current topics, just revalidate
        mutateTopics();

        // Also invalidate the main business unit data
        if (unitId) {
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }
      }
    } catch (error: any) {
      console.error("Topic delete error:", error);
      const message = error.message.includes("403")
        ? "You are not authorized to delete topics"
        : "Failed to delete topic";
      toast.error(message || "Error deleting topic");
      throw error;
    }
  };

  return {
    businessUnitTopics: data,
    isLoading,
    error,
    mutateTopics,
    addNewTopic,
    updateExistingTopic,
    deleteExistingTopic,
  };
}

export function useBusinessUnitDepartments(
  unitId: string | null,
  list: boolean = false
) {
  const {
    data,
    error,
    isLoading,
    mutate: mutateCurrentData,
  } = useSWR(
    unitId
      ? [API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-departments", unitId, list]
      : null,
    () => (unitId ? fetchBusinessUnitDepartments(unitId, list) : null),
    {
      revalidateOnFocus: false,
      dedupingInterval: 10000, // Shorter deduping interval to ensure data is refreshed more often
      revalidateIfStale: true, // Re-fetch if data is stale
      suspense: false, // Don't use suspense to allow for better error handling
      fallbackData: unitId
        ? { unit_id: unitId, unit_name: "", departments: [] }
        : null, // Provide fallback data
    }
  );

  const addNewDepartment = async (departmentData: AddDepartmentRequest) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      const response = await addDepartment(unitId, departmentData);

      // Update the cache with the new department
      if (data && response.department) {
        const updatedDepartments = {
          ...data,
          departments: [...data.departments, response.department],
        };

        // Update the cache with the new data
        mutateCurrentData(updatedDepartments, false);

        // If we're using the list view, also invalidate the non-list view and vice versa
        const alternateKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-departments",
          unitId,
          !list,
        ];
        globalMutate(alternateKey);

        // Also invalidate the main business unit data if it contains departments
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));

        // Invalidate topics cache since department changes can affect topics
        const topicsKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-topics",
          unitId,
        ];
        globalMutate(topicsKey);

        // Show success message
        toast.success("Department added successfully");

        return response.department;
      }

      // If we don't have the current departments, revalidate all related caches
      mutateCurrentData();

      // Invalidate other department caches
      if (unitId) {
        const alternateKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-departments",
          unitId,
          !list,
        ];
        globalMutate(alternateKey);

        // Also invalidate the main business unit data
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));

        // Invalidate topics cache since department changes can affect topics
        const topicsKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-topics",
          unitId,
        ];
        globalMutate(topicsKey);
      }

      return response.department;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to add departments"
        : "Failed to add department";
      toast.error(message || "Error adding department");
      throw error;
    }
  };

  const updateExistingDepartment = async (
    departmentId: string,
    departmentData: UpdateDepartmentRequest
  ) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      const response = await updateDepartment(
        unitId,
        departmentId,
        departmentData
      );

      // Update the cache with the updated department
      if (data && response.department) {
        const updatedDepartments = {
          ...data,
          departments: data.departments.map((dept) =>
            dept.department_id === departmentId ? response.department : dept
          ),
        };

        // Update the cache with the new data
        mutateCurrentData(updatedDepartments, false);

        // If we're using the list view, also invalidate the non-list view and vice versa
        const alternateKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-departments",
          unitId,
          !list,
        ];
        globalMutate(alternateKey);

        // Also invalidate the main business unit data if it contains departments
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));

        // Invalidate topics cache since department changes can affect topics
        const topicsKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-topics",
          unitId,
        ];
        globalMutate(topicsKey);

        // Show success message
        toast.success("Department updated successfully");

        return response.department;
      }

      // If we don't have the current departments, revalidate all related caches
      mutateCurrentData();

      // Invalidate other department caches
      if (unitId) {
        const alternateKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-departments",
          unitId,
          !list,
        ];
        globalMutate(alternateKey);

        // Also invalidate the main business unit data
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));

        // Invalidate topics cache since department changes can affect topics
        const topicsKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-topics",
          unitId,
        ];
        globalMutate(topicsKey);
      }

      return response.department;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to update departments"
        : "Failed to update department";
      toast.error(message || "Error updating department");
      throw error;
    }
  };

  const deleteExistingDepartment = async (departmentId: string) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      await deleteDepartment(unitId, departmentId);

      // Update the cache by removing the deleted department
      if (data) {
        const updatedDepartments = {
          ...data,
          departments: data.departments.filter(
            (dept) => dept.department_id !== departmentId
          ),
        };

        // Update the cache with the filtered data
        mutateCurrentData(updatedDepartments, false);

        // If we're using the list view, also invalidate the non-list view and vice versa
        const alternateKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-departments",
          unitId,
          !list,
        ];
        globalMutate(alternateKey);

        // Also invalidate the main business unit data if it contains departments
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));

        // Invalidate topics cache since department changes can affect topics
        const topicsKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-topics",
          unitId,
        ];
        globalMutate(topicsKey);

        // Show success message
        toast.success("Department deleted successfully");
      } else {
        // If we don't have the current departments, revalidate all related caches
        mutateCurrentData();

        // Invalidate other department caches
        const alternateKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-departments",
          unitId,
          !list,
        ];
        globalMutate(alternateKey);

        // Also invalidate the main business unit data
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));

        // Invalidate topics cache since department changes can affect topics
        const topicsKey = [
          API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-topics",
          unitId,
        ];
        globalMutate(topicsKey);
      }
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to delete departments"
        : "Failed to delete department";
      toast.error(message || "Error deleting department");
      throw error;
    }
  };

  return {
    businessUnitDepartments: data,
    isLoading,
    error,
    mutateDepartments: mutateCurrentData,
    addNewDepartment,
    updateExistingDepartment,
    deleteExistingDepartment,
  };
}

export function useBusinessUnitPeople(unitId: string | null) {
  const {
    data,
    error,
    isLoading,
    mutate: mutatePeopleData,
  } = useSWR(
    unitId ? [API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-people", unitId] : null,
    () => (unitId ? fetchBusinessUnitPeople(unitId) : null),
    {
      revalidateOnFocus: false,
      dedupingInterval: 30000,
    }
  );

  const addNewPerson = async (personData: AddPersonRequest) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      const response = await addPerson(unitId, personData);

      // Update the cache with the new person
      if (data && response.user) {
        const updatedPeople = {
          ...data,
          people: [...data.people, response.user],
        };

        // Update the cache with the new data
        mutatePeopleData(updatedPeople, false);

        // Also invalidate the main business unit data if it contains people
        if (unitId) {
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success(response.message || "Person added successfully");

        return response.user;
      }

      // If we don't have the current people data, just revalidate
      mutatePeopleData();

      // Also invalidate the main business unit data
      if (unitId) {
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
      }

      return response.user;
    } catch (error: any) {
      console.error("Add person error:", error);

      const message = error.message.includes("403")
        ? "You are not authorized to add people"
        : error.message || "Failed to add person";
      toast.error(message || "Error adding person");

      throw error;
    }
  };

  const updateExistingPerson = async (
    personId: string,
    personData: UpdatePersonRequest
  ) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      const response = await updatePerson(unitId, personId, personData);

      // Update the cache with the updated person
      if (data && response.user) {
        const updatedPeople = {
          ...data,
          people: data.people.map((person) =>
            person.user_id === personId ? response.user : person
          ),
        };

        // Update the cache with the new data
        mutatePeopleData(updatedPeople, false);

        // Also invalidate the main business unit data if it contains people
        if (unitId) {
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success(response.message || "Person updated successfully");

        return response.user;
      }

      // If we don't have the current people data, just revalidate
      mutatePeopleData();

      // Also invalidate the main business unit data
      if (unitId) {
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
      }

      return response.user;
    } catch (error: any) {
      console.error("Update person error:", error);

      const message = error.message.includes("403")
        ? "You are not authorized to update people"
        : "Failed to update person";
      toast.error(message || "Error updating person");

      throw error;
    }
  };

  const deleteExistingPerson = async (personId: string) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      await deletePerson(unitId, personId);

      // Update the cache by removing the deleted person
      if (data) {
        const updatedPeople = {
          ...data,
          people: data.people.filter((person) => person.user_id !== personId),
        };

        // Update the cache with the filtered data
        mutatePeopleData(updatedPeople, false);

        // Also invalidate the main business unit data if it contains people
        if (unitId) {
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success("Person deleted successfully");
      } else {
        // If we don't have the current people data, just revalidate
        mutatePeopleData();

        // Also invalidate the main business unit data
        if (unitId) {
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }
      }
    } catch (error: any) {
      console.error("Delete person error:", error);

      const message = error.message.includes("403")
        ? "You are not authorized to delete people"
        : "Failed to delete person";
      toast.error(message || "Error deleting person");

      throw error;
    }
  };

  return {
    businessUnitPeople: {
      unit_id: data?.unit_id || "",
      unit_name: data?.unit_name || "",
      people:
        data?.people.map((person) => ({
          ...person,
          role: person.role === "admin" ? "access_manager" : person.role,
        })) || [],
    },
    isLoading,
    error,
    mutatePeople: mutatePeopleData,
    addNewPerson,
    updateExistingPerson,
    deleteExistingPerson,
  };
}

export function useBusinessUnitReportingMatrix(unitId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    unitId ? [API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-matrix", unitId] : null,
    () => (unitId ? fetchBusinessUnitReportingMatrix(unitId) : null),
    {
      revalidateOnFocus: false,
      dedupingInterval: 30000,
    }
  );

  const addReportingRelationship = async (
    relationData: AddReportingRelationRequest
  ) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      const response = await addReportingRelation(unitId, relationData);

      // Update the cache with the new relationship
      if (data && response.relationship) {
        const updatedMatrix = {
          ...data,
          reporting_matrix: [...data.reporting_matrix, response.relationship],
        };

        // Update the cache with the new data
        mutate(updatedMatrix, false);

        // Also invalidate the main business unit data
        if (unitId) {
          // Use globalMutate for global cache invalidation
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success("Reporting relationship added successfully");

        return response.relationship;
      }

      // If we don't have the current matrix, just revalidate
      mutate();

      // Also invalidate the main business unit data
      if (unitId) {
        // Use globalMutate for global cache invalidation
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
      }

      return response.relationship;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to add reporting relationships"
        : "Failed to add reporting relationship";
      toast.error(message || "Error adding reporting relationship");
      throw error;
    }
  };

  const updateReportingRelationship = async (
    relationId: string,
    relationData: UpdateReportingRelationRequest
  ) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      const response = await updateReportingRelation(
        unitId,
        relationId,
        relationData
      );

      // Update the cache with the updated relationship
      if (data && response.relationship) {
        const updatedMatrix = {
          ...data,
          reporting_matrix: data.reporting_matrix.map((relation) =>
            relation.rel_id === relationId ? response.relationship : relation
          ),
        };

        // Update the cache with the new data
        mutate(updatedMatrix, false);

        // Also invalidate the main business unit data
        if (unitId) {
          // Use globalMutate for global cache invalidation
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success("Reporting relationship updated successfully");

        return response.relationship;
      }

      // If we don't have the current matrix, just revalidate
      mutate();

      // Also invalidate the main business unit data
      if (unitId) {
        // Use globalMutate for global cache invalidation
        globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
      }

      return response.relationship;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to update reporting relationships"
        : "Failed to update reporting relationship";
      toast.error(message || "Error updating reporting relationship");
      throw error;
    }
  };

  const deleteReportingRelationship = async (relationId: string) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }

    try {
      await deleteReportingRelation(unitId, relationId);

      // Update the cache by removing the deleted relationship
      if (data) {
        const updatedMatrix = {
          ...data,
          reporting_matrix: data.reporting_matrix.filter(
            (relation) => relation.rel_id !== relationId
          ),
        };

        // Update the cache with the filtered data
        mutate(updatedMatrix, false);

        // Also invalidate the main business unit data
        if (unitId) {
          // Use globalMutate for global cache invalidation
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }

        // Show success message
        toast.success("Reporting relationship deleted successfully");
      } else {
        // If we don't have the current matrix, just revalidate
        mutate();

        // Also invalidate the main business unit data
        if (unitId) {
          // Use globalMutate for global cache invalidation
          globalMutate(API_CACHE_KEYS.BUSINESS_UNIT(unitId));
        }
      }
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to delete reporting relationships"
        : "Failed to delete reporting relationship";
      toast.error(message || "Error deleting reporting relationship");
      throw error;
    }
  };

  return {
    businessUnitMatrix: data,
    isLoading,
    error,
    mutateMatrix: mutate,
    addReportingRelationship,
    updateReportingRelationship,
    deleteReportingRelationship,
  };
}

// Custom hook for business unit compliance workflow data
export function useBusinessUnitComplianceWorkflow(unitId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    unitId
      ? [API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-workflow", unitId]
      : null,
    () => (unitId ? fetchBusinessUnitComplianceWorkflow(unitId) : null),
    {
      revalidateOnFocus: false,
      dedupingInterval: 30000,
    }
  );

  // Delete compliance workflow by workflowId
  const deleteExistingComplianceWorkflow = async () => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      await deleteComplianceWorkflow(unitId);
      // Invalidate or clear the workflow cache
      mutate(undefined, false); // Remove workflow from cache
      toast.success("Compliance workflow deleted successfully");
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to delete compliance workflows"
        : "Failed to delete compliance workflow";
      toast.error(message || "Error deleting compliance workflow");
      throw error;
    }
  };

  // Delete a single workflow step
  const deleteWorkflowStep = async (stepId: string) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      await deleteComplianceWorkflowStep(unitId, stepId);
      // Force revalidation to get the updated workflow
      mutate();
      toast.success("Workflow step deleted successfully");
      return true;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to delete workflow steps"
        : "Failed to delete workflow step";
      toast.error(message || "Error deleting workflow step");
      throw error;
    }
  };

  // Update a single workflow step
  const updateWorkflowStep = async (
    stepId: string,
    stepData: UpdateWorkflowStepRequest
  ) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      const response = await updateComplianceWorkflowStep(
        unitId,
        stepId,
        stepData
      );
      // Update the local cache with the response
      mutate(response, false);
      toast.success("Workflow step updated successfully");
      return response.workflow;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to update workflow steps"
        : "Failed to update workflow step";
      toast.error(message || "Error updating workflow step");
      throw error;
    }
  };

  // Reorder workflow steps
  const reorderWorkflowSteps = async (stepIds: string[]) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      const response = await reorderComplianceWorkflowSteps(unitId, {
        step_ids: stepIds,
      });
      // Update the local cache with the response
      mutate(response, false);
      toast.success("Workflow steps reordered successfully");
      return response.workflow;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to reorder workflow steps"
        : "Failed to reorder workflow steps";
      toast.error(message || "Error reordering workflow steps");
      throw error;
    }
  };

  return {
    businessUnitWorkflow: data,
    isLoading,
    error,
    mutateWorkflow: mutate,
    deleteExistingComplianceWorkflow,
    deleteWorkflowStep,
    updateWorkflowStep,
    reorderWorkflowSteps,
  };
}

// Custom hook for business unit task workflow data
export function useBusinessUnitTaskWorkflow(unitId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    unitId
      ? [API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-task-workflow", unitId]
      : null,
    () => (unitId ? fetchBusinessUnitTaskWorkflow(unitId) : null),
    {
      revalidateOnFocus: true,
      dedupingInterval: 30000,
    }
  );

  // Delete task workflow by workflowId
  const deleteExistingTaskWorkflow = async () => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      await deleteTaskWorkflow(unitId);
      // Invalidate or clear the workflow cache
      mutate(undefined, false); // Remove workflow from cache
      toast.success("Task workflow deleted successfully");
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to delete task workflows"
        : "Failed to delete task workflow";
      toast.error(message || "Error deleting task workflow");
      throw error;
    }
  };

  // Delete a single workflow step
  const deleteWorkflowStep = async (stepId: string) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      await deleteTaskWorkflowStep(unitId, stepId);
      // Force revalidation to get the updated workflow
      mutate();
      toast.success("Workflow step deleted successfully");
      return true;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to delete workflow steps"
        : "Failed to delete workflow step";
      toast.error(message || "Error deleting workflow step");
      throw error;
    }
  };

  // Update a single workflow step
  const updateWorkflowStep = async (
    stepId: string,
    stepData: UpdateTaskWorkflowStepRequest
  ) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      const response = await updateTaskWorkflowStep(unitId, stepId, stepData);
      // Update the local cache with the response
      mutate(response, false);
      toast.success("Workflow step updated successfully");
      return response.workflow;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to update workflow steps"
        : "Failed to update workflow step";
      toast.error(message || "Error updating workflow step");
      throw error;
    }
  };

  // Reorder workflow steps
  const reorderWorkflowSteps = async (stepIds: string[]) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      const response = await reorderTaskWorkflowSteps(unitId, {
        step_ids: stepIds,
      });
      // Update the local cache with the response
      mutate(response, false);
      toast.success("Workflow steps reordered successfully");
      return response.workflow;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to reorder workflow steps"
        : "Failed to reorder workflow steps";
      toast.error(message || "Error reordering workflow steps");
      throw error;
    }
  };

  return {
    businessUnitTaskWorkflow: data,
    isLoading,
    error,
    mutateWorkflow: mutate,
    deleteExistingTaskWorkflow,
    deleteWorkflowStep,
    updateWorkflowStep,
    reorderWorkflowSteps,
  };
}

export function useBusinessUnitRiskGrading(unitId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    unitId
      ? [API_CACHE_KEYS.BUSINESS_UNIT(unitId) + "-risk-grading", unitId]
      : null,
    () => (unitId ? getRiskGrading(unitId) : null),
    {
      revalidateOnFocus: false,
      dedupingInterval: 30000,
    }
  );

  const updateRiskGrading = async (request: EditRiskGradingRequest) => {
    if (!unitId) {
      toast.error("Business unit ID is required");
      throw new Error("Business unit ID is required");
    }
    try {
      const response = await editRiskGrading(unitId, request);
      await mutate();
      toast.success("Risk grading updated successfully");
      return response.risk_grading;
    } catch (error: any) {
      const message = error.message.includes("403")
        ? "You are not authorized to update risk grading"
        : "Failed to update risk grading";
      toast.error(message || "Error updating risk grading");
      throw error;
    }
  };

  return {
    businessUnitRiskGrading: data,
    isLoading,
    error,
    mutateRiskGrading: mutate,
    updateRiskGrading,
  };
}

// Function to invalidate all org admin data caches
export function invalidateOrgAdminCache() {
  // Invalidate the regulatory scopes cache
  globalMutate(API_CACHE_KEYS.REGULATORY_SCOPES);
}
