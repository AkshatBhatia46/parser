import { RegulatorResponse } from "@/hooks/use-regulators";
import {
  AddReferenceRequest,
  ClauseResponse,
  Discussions,
  ReferenceResponse,
  RegLibraryResponse,
  StringReference,
  TimelineResponse,
} from "@/services/communications-api";
import {
  BusinessUnit,
  EditRiskGradingRequest,
  RegulatoryScopes,
  RiskGradingResponse,
} from "@/services/org-admin-api";
import {
  AllUploadTracker,
  BasicMetadata,
  BoxesApiResponse,
  DetailedMetadata,
  References,
  RegulatoryLibrary,
  SaveBoxesRequest,
  StartManualUploadResponse,
  Tasks,
  UploadStepCompletionResponse,
  UploadStepDataResponse,
  UploadStepStatusResponse,
} from "@/services/upload-api";
import { API_BASE_URL, API_ENDPOINTS } from "./new-api-config";

export interface ErrorResponse {
  message: string; // User friendly error message
  error_message: string; // Technical error message
  status_code: number; // HTTP status code
}

// Custom API Error class for structured error handling
export class ApiError extends Error {
  public readonly response: ErrorResponse;
  public readonly status: number;

  constructor(response: ErrorResponse) {
    super(response.message);
    this.name = "ApiError";
    this.response = response;
    this.status = response.status_code;

    // Maintains proper stack trace for where our error was thrown (only available on V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ApiError);
    }
  }
}

// Type guard to check if response is an error
export function isErrorResponse(response: any): response is ErrorResponse {
  return (
    response &&
    typeof response === "object" &&
    "message" in response &&
    "error_message" in response &&
    "status_code" in response &&
    typeof response.status_code === "number" &&
    response.status_code >= 400
  );
}

class ApiService {
  private token: string | null = null;

  setToken(token: string) {
    this.token = token;
  }

  getToken(): string | null {
    // If token is already set in memory, return it
    if (this.token) {
      return this.token;
    }

    // Otherwise try to get it from cookie
    const token = this.getTokenFromCookie();
    if (token) {
      this.token = token;
    }
    return this.token;
  }

  getTokenFromCookie(): string | null {
    if (typeof document === "undefined") {
      return null; // Handle server-side rendering case
    }

    const cookies = document.cookie.split(";");
    const tokenCookie = cookies.find((cookie) =>
      cookie.trim().startsWith("jwt=")
    );
    return tokenCookie ? tokenCookie.split("=")[1] : null;
  }

  clearToken() {
    this.token = null;
  }

  private async fetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
    let retryCount = 0;
    const maxRetries = 1;
    const retryDelay = 1000; // 1 second
    const timeoutMs = 30 * 60 * 1000; // 30 minutes

    while (retryCount < maxRetries) {
      const url = new URL(endpoint, window.location.origin);

      const headers: Record<string, string> = {};

      // Only set Content-Type to application/json if we're not sending FormData
      // When sending FormData, let the browser set the Content-Type automatically
      if (!(options?.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
      }

      // Add Authorization header only if token exists
      const token = this.getToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      try {
        // Create AbortController for timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        const response = await fetch(url.toString(), {
          headers,
          signal: controller.signal,
          ...options,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          // Parse error response if available
          try {
            const responseText = await response.text();
            console.log("Error response text:", responseText);

            let errorData: ErrorResponse;
            try {
              // Try to parse as JSON
              const parsedData = JSON.parse(responseText);

              // Check if it matches our error response structure
              if (isErrorResponse(parsedData)) {
                errorData = parsedData;
              } else {
                // If it doesn't match, create a structured error response
                errorData = {
                  message:
                    parsedData.message ||
                    `HTTP error! status: ${response.status}`,
                  error_message:
                    parsedData.error_message ||
                    responseText ||
                    `HTTP error! status: ${response.status}`,
                  status_code: response.status,
                };
              }
            } catch (jsonParseError) {
              // If it's not JSON, create error response structure
              errorData = {
                message:
                  responseText || `HTTP error! status: ${response.status}`,
                error_message:
                  responseText || `HTTP error! status: ${response.status}`,
                status_code: response.status,
              };
            }

            console.log("API Error Response:", errorData);

            // If unauthorized, try to retry
            if (response.status === 401 && retryCount < maxRetries - 1) {
              console.log("Unauthorized, retrying...");
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
              retryCount++;
              continue;
            }

            // Always throw an ApiError for error responses
            throw new ApiError(errorData);
          } catch (error: any) {
            // If it's already an ApiError, re-throw it
            if (error instanceof ApiError) {
              throw error;
            }

            // If unauthorized, try to retry
            if (response.status === 401 && retryCount < maxRetries - 1) {
              console.log("Unauthorized, retrying...");
              await new Promise((resolve) => setTimeout(resolve, retryDelay));
              retryCount++;
              continue;
            }

            // If we can't parse the error response, create and throw an ApiError
            const errorData: ErrorResponse = {
              message: `HTTP error! status: ${response.status}`,
              error_message: `HTTP error! status: ${response.status}`,
              status_code: response.status,
            };
            throw new ApiError(errorData);
          }
        }

        const data = await response.json();
        if (!data) {
          throw new Error("No data received");
        }

        return data;
      } catch (error) {
        // Log the error to see its structure
        console.error("Caught error in fetch:", error);

        // Handle timeout errors specifically
        if (error instanceof DOMException && error.name === "AbortError") {
          const timeoutError = new Error(
            `Request timed out after ${timeoutMs / 1000 / 60} minutes`
          );
          timeoutError.name = "TimeoutError";
          throw timeoutError;
        }

        // On last retry, throw the error
        if (retryCount === maxRetries - 1) {
          this.handleError(error);
          throw error;
        }

        // Otherwise retry
        console.log(
          `Request failed, attempt ${retryCount + 1} of ${maxRetries}`
        );
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
        retryCount++;
      }
    }

    throw new Error("Max retries reached");
  }
  // Fetch All Roles
  async fetchRoles(): Promise<{
    message: string;
    roles: { role_id: string; role_name: string }[];
  }> {
    const response = await this.fetch<{
      message: string;
      roles: { role_id: string; role_name: string }[];
    }>(`${API_ENDPOINTS.roles}`);
    return response;
  }

  // ORG ADMIN APIs
  async fetchRegulatoryScopes(): Promise<RegulatoryScopes> {
    const response = await this.fetch<RegulatoryScopes>(
      `${API_ENDPOINTS.orgConfig}/regulatory-scopes`
    );
    return response;
  }

  async fetchBusinessUnit(unitId: string): Promise<BusinessUnit> {
    const response = await this.fetch<BusinessUnit>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}`
    );
    return response;
  }

  async addBusinessUnit<T>(data: {
    name: string;
    description: string;
    keywords: string[];
    regulators: string[];
  }): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/regulatory-scopes`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  async fetchBusinessUnitTopics(unitId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/topics`
    );
    return response;
  }

  async fetchBusinessUnitDepartments(
    unitId: string,
    list: boolean = false
  ): Promise<any> {
    const apiUrl = list
      ? `${API_ENDPOINTS.orgConfig}/unit/${unitId}/departments/list`
      : `${API_ENDPOINTS.orgConfig}/unit/${unitId}/departments`;

    const response = await this.fetch<any>(apiUrl);
    return response;
  }

  async fetchBusinessUnitPeople(unitId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/people`
    );
    return response;
  }

  async fetchBusinessUnitReportingMatrix(unitId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/reporting-matrix`
    );
    return response;
  }

  async deleteRegulatoryScope(unitId: string): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/regulatory-scopes/${unitId}`,
      {
        method: "DELETE",
      }
    );
  }

  async updateRegulatoryScope<T>(
    unitId: string,
    data: {
      name: string;
      keywords: string[];
      regulators: string[];
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/regulatory-scopes/${unitId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  async fetchPermissions(): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.orgConfig}/permissions`
    );
    return response;
  }

  async addDepartment<T>(
    unitId: string,
    data: {
      department_name: string;
      department_description?: string;
      topics?: string[];
      hod?: string; // HOD user ID
      auto_assign?: string[]; // Auto assign people IDs
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/departments`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  async updateDepartment<T>(
    unitId: string,
    departmentId: string,
    data: {
      department_name: string;
      department_description?: string;
      topics?: string[];
      hod?: string; // HOD user ID
      auto_assign?: string[]; // Auto assign people IDs
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/departments/${departmentId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  async deleteDepartment(unitId: string, departmentId: string): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/departments/${departmentId}`,
      {
        method: "DELETE",
      }
    );
  }

  async addTopic<T>(
    unitId: string,
    data: {
      topic_name: string;
      department_ids: string[];
      added_by?: string;
    }
  ): Promise<T> {
    try {
      // Ensure data structure is compatible with API expectations
      const apiData = {
        topic_name: data.topic_name,
        department_ids: data.department_ids,
        // Include added_by if it exists
        ...(data.added_by && { added_by: data.added_by }),
      };

      const response = await this.fetch<T>(
        `${API_ENDPOINTS.orgConfig}/unit/${unitId}/topics`,
        {
          method: "POST",
          body: JSON.stringify(apiData),
        }
      );
      return response;
    } catch (error: any) {
      console.error("Error in addTopic:", error);

      // Just rethrow the error - it should already have the correct message from the fetch method
      throw error;
    }
  }

  async updateTopic<T>(
    unitId: string,
    topicId: string,
    data: {
      topic_name: string;
      department_ids: string[];
    }
  ): Promise<T> {
    try {
      const response = await this.fetch<T>(
        `${API_ENDPOINTS.orgConfig}/unit/${unitId}/topics/${topicId}`,
        {
          method: "PUT",
          body: JSON.stringify(data),
        }
      );
      return response;
    } catch (error: any) {
      console.error("Error in updateTopic:", error);
      throw error;
    }
  }

  async deleteTopic(unitId: string, topicId: string): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/topics/${topicId}`,
      {
        method: "DELETE",
      }
    );
  }

  async addPerson<T>(
    unitId: string,
    data: {
      name: string;
      email: string;
      role: string;
      department_id: string;
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/people`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  async updatePerson<T>(
    unitId: string,
    personId: string,
    data: {
      name: string;
      email: string;
      role: string;
      department_id: string;
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/people/${personId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  async deletePerson(unitId: string, personId: string): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/people/${personId}`,
      {
        method: "DELETE",
      }
    );
  }

  // Reporting Matrix endpoints
  async addReportingRelation<T>(
    unitId: string,
    data: {
      reporting_manager_id: string;
      reportee_id: string;
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/reporting-matrix`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  async updateReportingRelation<T>(
    unitId: string,
    relationId: string,
    data: {
      reporting_manager_id: string;
      reportee_id: string;
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/reporting-matrix/${relationId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  async deleteReportingRelation(
    unitId: string,
    relationId: string
  ): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/reporting-matrix/${relationId}`,
      {
        method: "DELETE",
      }
    );
  }

  async fetchBusinessUnitComplianceWorkflow(unitId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/communication-workflow`
    );
    return response;
  }

  // Add Compliance Workflow Step
  async addComplianceWorkflowStep<T>(
    unitId: string,
    data: {
      step_title: string;
      step_description?: string;
      responsible_roles: string[]; // Array of role IDs
      responsible_departments: string[]; // Array of department IDs
      estimated_time: number;
    }
  ): Promise<T> {
    const endpoint = `${API_ENDPOINTS.orgConfig}/unit/${unitId}/communication-workflow`;

    const response = await this.fetch<T>(endpoint, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return response;
  }

  async deleteComplianceWorkflow(unitId: string): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/communication-workflow`,
      {
        method: "DELETE",
      }
    );
  }

  async deleteComplianceWorkflowStep(
    unitId: string,
    stepId: string
  ): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/communication-workflow/${stepId}`,
      {
        method: "DELETE",
      }
    );
  }

  // Update a specific workflow step
  async updateComplianceWorkflowStep<T>(
    unitId: string,
    stepId: string,
    data: {
      step_title: string;
      step_description?: string;
      responsible_roles: string[];
      responsible_departments: string[];
      estimated_time: number;
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/communication-workflow/${stepId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  // Reorder workflow steps
  async reorderComplianceWorkflowSteps<T>(
    unitId: string,
    data: {
      step_ids: string[];
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/communication-workflow/reorder`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  // Fetch Business Unit Task Workflow
  async fetchBusinessUnitTaskWorkflow(unitId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/task-workflow`
    );
    return response;
  }

  // Add Task Workflow Step
  async addTaskWorkflowStep<T>(
    unitId: string,
    data: {
      step_title: string;
      step_description?: string;
      step_type: "maker" | "checker" | "senior_checker" | "final_signoff";
      step_ai_review: boolean;
      estimated_time: number;
      step_manner_of_review: "manual" | "automated";
      step_instructions_for_review: string;
      step_instructions_for_escalation: string;
      step_template_file: File | null;
    }
  ): Promise<T> {
    const endpoint = `${API_ENDPOINTS.orgConfig}/unit/${unitId}/task-workflow`;

    // Use FormData if there's a file, otherwise use JSON
    let body: FormData;

    const formData = new FormData();
    formData.append("step_title", data.step_title);
    if (data.step_description) {
      formData.append("step_description", data.step_description);
    }
    formData.append("step_type", data.step_type);
    formData.append("step_ai_review", data.step_ai_review.toString());
    formData.append("estimated_time", data.estimated_time.toString());
    formData.append("step_manner_of_review", data.step_manner_of_review);
    formData.append(
      "step_instructions_for_review",
      data.step_instructions_for_review
    );
    formData.append(
      "step_instructions_for_escalation",
      data.step_instructions_for_escalation
    );
    if (data.step_template_file) {
      formData.append("step_template_file", data.step_template_file);
    }
    body = formData;

    const response = await this.fetch<T>(endpoint, {
      method: "POST",
      body,
    });
    return response;
  }

  async deleteTaskWorkflow(unitId: string): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/task-workflow`,
      {
        method: "DELETE",
      }
    );
  }

  async deleteTaskWorkflowStep(unitId: string, stepId: string): Promise<void> {
    await this.fetch<void>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/task-workflow/${stepId}`,
      {
        method: "DELETE",
      }
    );
  }

  // Update a specific workflow step
  async updateTaskWorkflowStep<T>(
    unitId: string,
    stepId: string,
    data: {
      step_title: string;
      step_description?: string;
      step_type: "maker" | "checker" | "senior_checker" | "final_signoff";
      step_ai_review: boolean;
      estimated_time: number;
      step_manner_of_review: "manual" | "automated";
      step_instructions_for_review: string;
      step_instructions_for_escalation: string;
      step_template_file: File | null;
    }
  ): Promise<T> {
    const endpoint = `${API_ENDPOINTS.orgConfig}/unit/${unitId}/task-workflow/${stepId}`;

    // Use FormData if there's a file, otherwise use JSON
    let body: FormData;

    const formData = new FormData();
    formData.append("step_title", data.step_title);
    if (data.step_description) {
      formData.append("step_description", data.step_description);
    }
    formData.append("step_type", data.step_type);
    formData.append("step_ai_review", data.step_ai_review.toString());
    formData.append("estimated_time", data.estimated_time.toString());
    formData.append("step_manner_of_review", data.step_manner_of_review);
    formData.append(
      "step_instructions_for_review",
      data.step_instructions_for_review
    );
    formData.append(
      "step_instructions_for_escalation",
      data.step_instructions_for_escalation
    );
    if (data.step_template_file) {
      formData.append("step_template_file", data.step_template_file);
    }
    body = formData;

    const response = await this.fetch<T>(endpoint, {
      method: "PUT",
      body,
    });
    return response;
  }

  // Reorder workflow steps
  async reorderTaskWorkflowSteps<T>(
    unitId: string,
    data: {
      step_ids: string[];
    }
  ): Promise<T> {
    const response = await this.fetch<T>(
      `${API_ENDPOINTS.orgConfig}/unit/${unitId}/task-workflow/reorder`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      }
    );
    return response;
  }

  // Fetch Communications
  async fetchCommunications(queryParams: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}?${queryParams}`
    );
    return response;
  }

  // Fetch Communications List for Filters
  async fetchCommunicationsList(queryParams: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/list?${queryParams}`
    );
    return response;
  }

  async fetchCommunicationOverview(communicationId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/overview`
    );
    return response;
  }

  async addImplementationStep(
    communicationId: string,
    stepData: {
      title: string;
      description?: string;
      status:
        | "not-started"
        | "in-progress"
        | "completed"
        | "overdue"
        | "failed"
        | "pending";
      due_date: string;
      responsible_users: string[];
    }
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/implementation-details`,
      {
        method: "POST",
        body: JSON.stringify(stepData),
      }
    );
    return response;
  }

  async deleteImplementationStep(
    communicationId: string,
    stepId: string
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/implementation-details/${stepId}`,
      {
        method: "DELETE",
      }
    );

    return response;
  }

  async updateImplementationStep(
    communicationId: string,
    stepId: string,
    stepData: {
      title: string;
      description?: string;
      status:
        | "not-started"
        | "in-progress"
        | "completed"
        | "overdue"
        | "failed"
        | "pending";
      due_date: string;
      responsible_users: string[];
    }
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/implementation-details/${stepId}`,
      {
        method: "PUT",
        body: JSON.stringify(stepData),
      }
    );

    return response;
  }

  // Key Dates API methods
  async addKeyDate(
    communicationId: string,
    dateData: {
      date: string;
      date_type: "issue" | "effective" | "due";
      description?: string;
      date_reference?: string;
    }
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/key-date`,
      {
        method: "POST",
        body: JSON.stringify(dateData),
      }
    );
    return response;
  }

  async updateKeyDate(
    communicationId: string,
    dateId: string,
    dateData: {
      date: string;
      date_type: "issue" | "effective" | "due";
      description?: string;
      reference?: string;
    }
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/key-date/${dateId}`,
      {
        method: "PUT",
        body: JSON.stringify(dateData),
      }
    );
    return response;
  }

  async deleteKeyDate(communicationId: string, dateId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/key-date/${dateId}`,
      {
        method: "DELETE",
      }
    );
    return response;
  }

  async fetchDiscussions(communicationId: string): Promise<Discussions> {
    const response = await this.fetch<Discussions>(
      `${API_ENDPOINTS.communications}/${communicationId}/discussions`
    );

    return response;
  }

  async deleteDiscussion(
    communicationId: string,
    discussionId: string
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/discussions/${discussionId}`,
      {
        method: "DELETE",
      }
    );

    return response;
  }

  // Notes API methods
  async addNote(
    communicationId: string,
    noteData: {
      title: string;
      content: string;
    }
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/notes`,
      {
        method: "POST",
        body: JSON.stringify(noteData),
      }
    );
    return response;
  }

  async updateNote(
    communicationId: string,
    noteId: string,
    noteData: {
      title: string;
      content: string;
    }
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/notes/${noteId}`,
      {
        method: "PUT",
        body: JSON.stringify(noteData),
      }
    );
    return response;
  }

  async deleteNote(communicationId: string, noteId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/notes/${noteId}`,
      {
        method: "DELETE",
      }
    );
    return response;
  }

  // Communication Metadata API methods
  async updateCommunicationMetadata(
    communicationId: string,
    metadataData: {
      circular_title?: string;
      circular_number?: string;
      common_tag?: string;
      addressees?: string[];
    }
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}`,
      {
        method: "PUT",
        body: JSON.stringify(metadataData),
      }
    );
    return response;
  }

  async updateCommunicationKeyDate(
    communicationId: string,
    dateId: string,
    dateData: {
      date: string;
      date_type: string;
      description?: string;
      date_reference?: string;
    }
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/key-date/${dateId}`,
      {
        method: "PUT",
        body: JSON.stringify(dateData),
      }
    );
    return response;
  }

  // Task API Methods
  async fetchTasks(filters: any): Promise<any> {
    // Build query parameters
    const queryParams = new URLSearchParams();

    if (filters.business_unit) {
      queryParams.append("business_unit", filters.business_unit);
    }

    if (filters.regulators && filters.regulators.length > 0) {
      queryParams.append("regulators", filters.regulators.join(","));
    }

    if (filters.communications && filters.communications.length > 0) {
      queryParams.append("communications", filters.communications.join(","));
    }

    if (filters.controls && filters.controls.length > 0) {
      queryParams.append("controls", filters.controls.join(","));
    }

    if (filters.assigned_to && filters.assigned_to.length > 0) {
      queryParams.append("assigned_to", filters.assigned_to.join(","));
    }

    if (filters.due_date) {
      if (filters.due_date.from) {
        queryParams.append("from_date", filters.due_date.from);
      }
      if (filters.due_date.to) {
        queryParams.append("to_date", filters.due_date.to);
      }
    }

    if (filters.q) {
      queryParams.append("q", filters.q);
    }

    if (filters.status) {
      queryParams.append("status", filters.status);
    }

    if (filters.hide_rnd) {
      queryParams.append("hide_rnd", "true");
    }

    if (filters.is_approved !== undefined) {
      queryParams.append("is_approved", filters.is_approved.toString());
    }

    if (filters.page) {
      queryParams.append("page", filters.page.toString());
    }

    if (filters.per_page) {
      queryParams.append("per_page", filters.per_page.toString());
    }

    if (filters.sort_on) {
      queryParams.append("sort_on", filters.sort_on);
    }

    if (filters.sort_order) {
      queryParams.append("sort_order", filters.sort_order);
    }

    if (filters.checker) {
      queryParams.append("checker", filters.checker.toString());
    }

    const url = `${API_ENDPOINTS.tasks}?${queryParams.toString()}`;
    const response = await this.fetch<any>(url, {
      method: "GET",
    });
    return response;
  }

  async fetchTaskOverview(taskId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/overview`
    );
    return response;
  }

  async createTask(taskData: any): Promise<any> {
    const task_data = { ...taskData };
    if (taskData.communication_id) {
      task_data.linked_communication = taskData.communication_id;
    }
    const response = await this.fetch<any>(`${API_ENDPOINTS.tasks}`, {
      method: "POST",
      body: JSON.stringify({ task_data }),
    });
    return response;
  }

  async updateTask(taskId: string, taskData: any): Promise<any> {
    const response = await this.fetch<any>(`${API_ENDPOINTS.tasks}/${taskId}`, {
      method: "PUT",
      body: JSON.stringify(taskData),
    });
    return response;
  }

  async deleteTask(taskId: string): Promise<any> {
    const response = await this.fetch<any>(`${API_ENDPOINTS.tasks}/${taskId}`, {
      method: "DELETE",
    });
    return response;
  }

  async updateTaskStatus(taskId: string, status: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/status`,
      {
        method: "PUT",
        body: JSON.stringify({ status }),
      }
    );
    return response;
  }

  async batchUpdateTaskStatus(
    taskIds: string[],
    status:
      | "compliant"
      | "non-compliant"
      | "partially-compliant"
      | "noted-for-compliance"
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/status/batch`,
      {
        method: "PUT",
        body: JSON.stringify({ task_ids: taskIds, status }),
      }
    );
    return response;
  }

  async updateTaskDueDate(taskId: string, dueDate: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/due-date`,
      {
        method: "PUT",
        body: JSON.stringify({ due_date: dueDate }),
      }
    );
    return response;
  }

  async batchUpdateTaskDueDate(
    taskIds: string[],
    dueDate: string
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/due-date/batch`,
      {
        method: "PUT",
        body: JSON.stringify({ task_ids: taskIds, due_date: dueDate }),
      }
    );
    return response;
  }

  async batchDeleteTask(taskIds: string[]): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/delete/batch`,
      {
        method: "DELETE",
        body: JSON.stringify({ task_ids: taskIds }),
      }
    );
    return response;
  }

  async updateTaskUser(
    taskId: string,
    userIds: string[],
    action: "add" | "remove"
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/assigned-to`,
      {
        method: "PUT",
        body: JSON.stringify({ user_ids: userIds, action: action }),
      }
    );
    return response;
  }

  async batchUpdateTaskUser(
    taskIds: string[],
    userId: string,
    action: "add" | "remove"
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/batch-assign-user`,
      {
        method: "PUT",
        body: JSON.stringify({
          task_ids: taskIds,
          user: userId,
          action: action,
        }),
      }
    );
    return response;
  }

  async exportTasks(
    communicationId?: string,
    businessUnitId?: string,
    regulators?: string[]
  ): Promise<ArrayBuffer> {
    const queryPramas = new URLSearchParams();
    if (communicationId) {
      queryPramas.append("communication_id", communicationId);
    }
    if (businessUnitId) {
      queryPramas.append("business_unit_id", businessUnitId);
    }
    if (regulators) {
      regulators.forEach((regulator) => {
        queryPramas.append("regulator_ids", regulator);
      });
    }
    const url = `${API_ENDPOINTS.tasks}/export?${queryPramas.toString()}`;

    // Handle binary response for Excel file
    const headers: Record<string, string> = {};
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const response = await fetch(url, {
      method: "GET",
      headers,
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.arrayBuffer();
  }

  async updateTaskDepartment(
    taskId: string,
    departmentIds: string[],
    action: "add" | "remove"
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/departments`,
      {
        method: "PUT",
        body: JSON.stringify({ department_ids: departmentIds, action: action }),
      }
    );
    return response;
  }

  async updateTaskDepartmentStatus(
    taskId: string,
    departmentId: string,
    status:
      | "compliant"
      | "non-compliant"
      | "partially-compliant"
      | "noted-for-compliance"
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/departments/${departmentId}/status`,
      {
        method: "PUT",
        body: JSON.stringify({ status }),
      }
    );
    return response;
  }

  async updateTaskDraftStatus(taskId: string, isDraft: boolean): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/draft-status`,
      {
        method: "PUT",
        body: JSON.stringify({ is_draft: isDraft }),
      }
    );
    return response;
  }

  async addChildTask(parentTaskId: string, childTaskData: any): Promise<any> {
    const response = await this.fetch<any>(`${API_ENDPOINTS.tasks}/add-child`, {
      method: "POST",
      body: JSON.stringify({
        parent_task_id: parentTaskId,
        child_task_data: childTaskData,
      }),
    });
    return response;
  }

  async editTask(
    taskId: string,
    taskData: Partial<{
      title: string;
      description: string;
      status: string;
      due_date: string;
      assigned_to: string[];
    }>
  ): Promise<any> {
    const response = await this.fetch<any>(`${API_ENDPOINTS.tasks}/${taskId}`, {
      method: "PUT",
      body: JSON.stringify(taskData),
    });
    return response;
  }

  async deleteTaskStepDetails(taskId: string, stepId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/workflow/${stepId}`,
      {
        method: "DELETE",
      }
    );

    return response;
  }

  async restoreTaskVersion(taskId: string, versionId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/restore/${versionId}`,
      {
        method: "POST",
      }
    );
    return response;
  }

  async updateDisclosurePriority(
    disclosureId: string,
    priority: "high" | "medium" | "low"
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.disclosures}/${disclosureId}/priority`,
      {
        method: "PUT",
        body: JSON.stringify({ priority }),
      }
    );
    return response;
  }

  // Update Disclosure Assignees
  async updateDisclosureAssignees(
    disclosureId: string,
    assigneeId: string,
    action: "add" | "remove"
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.disclosures}/${disclosureId}/assigned-to`,
      {
        method: "PUT",
        body: JSON.stringify({ person_id: assigneeId, action }),
      }
    );
    return response;
  }

  // Update Disclosure SPOC
  async updateDisclosureSpoc(
    disclosureId: string,
    spocId: string,
    action: "add" | "remove"
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.disclosures}/${disclosureId}/spoc`,
      {
        method: "PUT",
        body: JSON.stringify({ person_id: spocId, action }),
      }
    );
    return response;
  }

  // Update Next Disclosure Date
  async updateNextDisclosureDate(
    disclosureId: string,
    nextDisclosureDate: string
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.disclosures}/${disclosureId}/next-date`,
      {
        method: "PUT",
        body: JSON.stringify({ next_date: nextDisclosureDate }),
      }
    );
    return response;
  }

  async deleteReporting(reportingId: string): Promise<any> {
    const url = `${API_ENDPOINTS.reportings}/${reportingId}`;
    const response = await this.fetch<any>(url, {
      method: "DELETE",
    });
    return response;
  }

  async unlinkRequirementFromDisclosure(
    disclosureId: string,
    taskId: string
  ): Promise<any> {
    const url = `${API_ENDPOINTS.disclosures}/${disclosureId}/unlink-task`;
    const response = await this.fetch<any>(url, {
      method: "PUT",
      body: JSON.stringify({ task_id: taskId }),
    });
    return response;
  }

  async deleteDisclosure(disclosureId: string): Promise<any> {
    const url = `${API_ENDPOINTS.disclosures}/${disclosureId}`;
    const response = await this.fetch<any>(url, {
      method: "DELETE",
    });
    return response;
  }

  async startManualUpload(
    formData: FormData
  ): Promise<StartManualUploadResponse> {
    const url = `${API_ENDPOINTS.upload}/upload`;

    const response = this.fetch<StartManualUploadResponse>(url, {
      method: "POST",
      body: formData,
    });

    return response;
  }

  // To start an upload from the tracker for an existing upload
  async startManualUploadFromTracker(
    uploadId: string
  ): Promise<StartManualUploadResponse> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/process`;

    const response = this.fetch<StartManualUploadResponse>(url, {
      method: "POST",
    });

    return response;
  }

  async deleteUploadFromTracker(uploadId: string): Promise<any> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}`;
    const response = this.fetch<any>(url, {
      method: "DELETE",
    });
    return response;
  }

  async saveBoxes(uploadId: string, boxes: SaveBoxesRequest): Promise<any> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/boxes`;
    const response = this.fetch<any>(url, {
      method: "PUT",
      body: JSON.stringify(boxes),
    });
    return response;
  }

  async startNextUploadStep(
    uploadId: string
  ): Promise<UploadStepStatusResponse> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/process-steps`;
    const response = this.fetch<UploadStepStatusResponse>(url, {
      method: "POST",
    });
    return response;
  }

  async getUploadStepData(uploadId: string): Promise<UploadStepDataResponse> {
    // Add limit and per_page to get all items
    const url = `${API_ENDPOINTS.upload}/${uploadId}/data?limit=100`;
    const response = this.fetch<UploadStepDataResponse>(url, {
      method: "GET",
    });
    return response;
  }

  async getBoxesApiResponse(uploadId: string): Promise<BoxesApiResponse> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/boxes`;
    const response = this.fetch<BoxesApiResponse>(url, {
      method: "GET",
    });
    return response;
  }

  async getBasicMetadata(uploadId: string): Promise<BasicMetadata> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/basic-metadata`;
    const response = this.fetch<BasicMetadata>(url, {
      method: "GET",
    });
    return response;
  }

  async getReferencesData(uploadId: string): Promise<References> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/references`;
    const response = this.fetch<References>(url, {
      method: "GET",
    });
    return response;
  }

  async getTimelineData(uploadId: string): Promise<RegulatoryLibrary> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/timeline`;
    const response = this.fetch<RegulatoryLibrary>(url, {
      method: "GET",
    });
    return response;
  }

  async getTasksData(uploadId: string): Promise<Tasks> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/tasks`;
    const response = this.fetch<Tasks>(url, {
      method: "GET",
    });
    return response;
  }

  async getDetailedMetadata(uploadId: string): Promise<DetailedMetadata> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/detailed-metadata`;
    const response = this.fetch<DetailedMetadata>(url, {
      method: "GET",
    });
    return response;
  }

  async getUploadStepStatus(
    uploadId: string
  ): Promise<UploadStepCompletionResponse> {
    const url = `${API_ENDPOINTS.upload}/${uploadId}/steps`;
    const response = this.fetch<UploadStepCompletionResponse>(url, {
      method: "GET",
    });
    return response;
  }

  async getAllUploadTracker(businessUnit: string): Promise<AllUploadTracker> {
    const queryParams = new URLSearchParams();
    if (businessUnit) queryParams.append("business_unit", businessUnit);
    const url = `${API_ENDPOINTS.upload}/all?${queryParams.toString()}`;
    const response = this.fetch<AllUploadTracker>(url, {
      method: "GET",
    });
    return response;
  }

  async fetchCommunicationTimeline(
    communicationId: string
  ): Promise<TimelineResponse> {
    const url = `${API_BASE_URL}/reg_library/get_time_line_of_communication?communication_id=${communicationId}`;
    const response = await this.fetch<TimelineResponse>(url, {
      method: "GET",
    });
    return response;
  }

  async fetchCommunicationReferences(
    communication_id: string
  ): Promise<ReferenceResponse> {
    const url = `${API_ENDPOINTS.communications}/${communication_id}/references`;
    const response = await this.fetch<ReferenceResponse>(url, {
      method: "GET",
    });
    return response;
  }

  async fetchCommunicationStringReferences(
    communication_id: string
  ): Promise<StringReference[]> {
    const url = `${API_ENDPOINTS.communications}/${communication_id}/references_string`;
    const response = await this.fetch<StringReference[]>(url, {
      method: "GET",
    });
    return response;
  }

  async fetchRegLibrary(communicationId: string): Promise<RegLibraryResponse> {
    const url = `${API_BASE_URL}/reg_library/get_modified_chapters_only?communication_id=${communicationId}`;
    const response = await this.fetch<RegLibraryResponse>(url, {
      method: "GET",
    });
    return response;
  }

  async reEvaluateArtifact(artifactId: string): Promise<any> {
    const url = `${API_ENDPOINTS.artifacts}/ai_review/${artifactId}`;
    const response = await this.fetch<any>(url, {
      method: "POST",
    });
    return response;
  }

  async deleteArtifact(artifactId: string): Promise<any> {
    const url = `${API_ENDPOINTS.artifacts}/${artifactId}`;
    const response = await this.fetch<any>(url, {
      method: "DELETE",
    });
    return response;
  }

  async updateArtifact(artifactId: string, data: FormData): Promise<any> {
    const url = `${API_ENDPOINTS.artifacts}/${artifactId}`;
    const response = await this.fetch<any>(url, {
      method: "PUT",
      body: data,
    });
    return response;
  }

  async revertArtifact(artifactId: string, versionId: string): Promise<any> {
    const url = `${API_ENDPOINTS.artifacts}/${artifactId}/restore/${versionId}`;
    const response = await this.fetch<any>(url, {
      method: "POST",
    });
    return response;
  }

  async fetchCommunicationClause(
    communicationId: string
  ): Promise<ClauseResponse[]> {
    const response = await this.fetch<ClauseResponse[]>(
      `${API_ENDPOINTS.communications}/${communicationId}/clauses`
    );

    return response;
  }

  async editClause(
    clauseId: string,
    formBody: {
      clause_number: string;
      clause_title?: string;
      clause_content: string;
    }
  ): Promise<any> {
    const url = `${API_BASE_URL}/clause-content/${clauseId}`;

    const response = await this.fetch<any>(url, {
      method: "PUT",
      body: JSON.stringify(formBody),
    });
    return response;
  }

  async deleteClause(clauseId: string): Promise<any> {
    const url = `${API_BASE_URL}/clause-content/${clauseId}`;

    const response = await this.fetch<any>(url, {
      method: "DELETE",
    });
    return response;
  }

  async addReference(
    request: AddReferenceRequest,
    isStringReference: boolean = false
  ): Promise<any> {
    const url = `${API_BASE_URL}/${
      isStringReference ? "references_string" : "references"
    }`;
    const response = await this.fetch<any>(url, {
      method: "POST",
      body: JSON.stringify(request),
    });
    return response;
  }

  async editReference(
    referenceId: string,
    request: AddReferenceRequest,
    isStringReference: boolean = false
  ): Promise<any> {
    const url = `${API_BASE_URL}/${
      isStringReference ? "references_string" : "references"
    }/${referenceId}`;
    const response = await this.fetch<any>(url, {
      method: "PUT",
      body: JSON.stringify(request),
    });
    return response;
  }

  async deleteReference(
    referenceId: string,
    isStringReference: boolean = false
  ): Promise<any> {
    const url = `${API_BASE_URL}/${
      isStringReference ? "references_string" : "references"
    }/${referenceId}`;
    const response = await this.fetch<any>(url, {
      method: "DELETE",
    });
    return response;
  }

  async getRiskGrading(unitId: string): Promise<RiskGradingResponse> {
    const url = `${API_ENDPOINTS.orgConfig}/unit/${unitId}/risk-grading`;
    const response = await this.fetch<RiskGradingResponse>(url);
    return response;
  }

  async editRiskGrading(
    unitId: string,
    request: EditRiskGradingRequest
  ): Promise<any> {
    const url = `${API_ENDPOINTS.orgConfig}/unit/${unitId}/risk-grading`;
    const response = await this.fetch<any>(url, {
      method: "PUT",
      body: JSON.stringify(request),
    });
    return response;
  }

  async deleteCommunication(communicationId: string): Promise<any> {
    const url = `${API_ENDPOINTS.communications}/${communicationId}`;
    const response = await this.fetch<any>(url, {
      method: "DELETE",
    });
    return response;
  }

  // Fetch All Regulators
  async fetchRegulators(orgId: string | null): Promise<RegulatorResponse[]> {
    const apiURl = orgId
      ? `${API_ENDPOINTS.regulators}/${orgId}`
      : `${API_ENDPOINTS.regulators}`;
    const response = await this.fetch<RegulatorResponse[]>(apiURl);
    return response;
  }

  // ===== COMPLIANCE TASKS UPLOAD MANAGEMENT APIs =====

  /**
   * Creates a new compliance task
   * @param taskData The task data to create
   * @returns The created task response
   */
  async createComplianceTask(taskData: any): Promise<any> {
    const response = await this.fetch<any>(API_ENDPOINTS.tasks, {
      method: "POST",
      body: JSON.stringify(taskData),
    });
    return response;
  }

  /**
   * Updates an existing compliance task
   * @param taskId The task ID to update
   * @param taskData The task data to update
   * @returns The updated task response
   */
  async updateComplianceTask(taskId: string, taskData: any): Promise<any> {
    const response = await this.fetch<any>(`${API_ENDPOINTS.tasks}/${taskId}`, {
      method: "PUT",
      body: JSON.stringify(taskData),
    });
    return response;
  }

  /**
   * Deletes a compliance task
   * @param taskId The task ID to delete
   * @returns The deletion response
   */
  async deleteComplianceTask(taskId: string): Promise<any> {
    const response = await this.fetch<any>(`${API_ENDPOINTS.tasks}/${taskId}`, {
      method: "DELETE",
    });
    return response;
  }

  /**
   * Creates a mapping between a clause and a task
   * @param mappingData The mapping data with reg_comm_id, clause_id, and actionable_id
   * @returns The mapping response
   */
  async createMapping(mappingData: any): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/create-mapping`,
      {
        method: "POST",
        body: JSON.stringify(mappingData),
      }
    );
    return response;
  }

  /**
   * Updates a mapping between a clause and a task
   * @param mappingData The mapping data with reg_comm_id, clause_id, and actionable_id
   * @returns The mapping response
   */
  async updateMapping(mappingData: any): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/edit-mapping`,
      {
        method: "PUT",
        body: JSON.stringify(mappingData),
      }
    );
    return response;
  }

  /**
   * Gets mappings for a specific actionable
   * @param actionableId The actionable ID
   * @returns The mappings for the actionable
   */
  async getMappingsByActionable(actionableId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${actionableId}/mappings`,
      {
        method: "GET",
      }
    );
    return response;
  }

  /**
   * Deletes a mapping by its ID
   * @param mappingId The mapping ID
   * @returns The mapping response
   */
  async deleteMappingById(mappingId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/mappings/${mappingId}`,
      {
        method: "DELETE",
      }
    );
    return response;
  }

  /**
   * Deletes a mapping between a clause and a task (legacy method)
   * @param mappingData The mapping data with reg_comm_id, clause_id, and actionable_id
   * @returns The mapping response
   */
  async deleteMapping(mappingData: any): Promise<any> {
    // Use the direct delete-mapping endpoint with mapping_id if provided
    try {
      console.log("Deleting mapping using direct endpoint:", mappingData);

      // If mapping_id is provided, use it directly; otherwise use the legacy approach
      const requestBody = mappingData.mapping_id
        ? { mapping_id: mappingData.mapping_id }
        : mappingData;

      console.log("Delete mapping request body:", requestBody);

      // Call the delete-mapping endpoint directly with the mapping data
      const response = await this.fetch<any>(
        `${API_ENDPOINTS.tasks}/delete-mapping`,
        {
          method: "DELETE",
          body: JSON.stringify(requestBody),
        }
      );
      return response;
    } catch (error: any) {
      console.error("Error in deleteMapping:", error);

      // If it's a 404 error, treat it as already deleted
      if (error.response?.status === 404) {
        console.warn("Mapping not found (404), treating as already deleted");
        return {
          success: true,
          message: "Mapping already deleted or not found",
        };
      }

      // Re-throw other errors
      throw error;
    }
  }

  // ===== API ENDPOINTS FOR MANAGING CLAUSES AND ACTIONABLE MAPPING =====

  /**
   * Fetches clause details for mapping
   * @param clauseId The clause ID
   * @returns The clause details
   */
  async fetchClauseDetails(clauseId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/clauses/${clauseId}`,
      {
        method: "GET",
      }
    );
    return response;
  }

  /**
   * Creates a new clause
   * @param communicationId The communication ID to add the clause to
   * @param clauseData The clause data to create
   * @returns The created clause response
   */
  async createClause(communicationId: string, clauseData: any): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/clauses`,
      {
        method: "POST",
        body: JSON.stringify(clauseData),
      }
    );
    return response;
  }

  /**
   * Updates an existing clause
   * @param clauseId The clause ID to update
   * @param clauseData The clause data to update
   * @returns The updated clause response
   */
  async updateClause(clauseId: string, clauseData: any): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/clauses/${clauseId}`,
      {
        method: "PUT",
        body: JSON.stringify(clauseData),
      }
    );
    return response;
  }

  /**
   * Bulk update clauses
   * @param communicationId The communication ID
   * @param clausesData Array of clause data to bulk update
   * @returns The bulk update response
   */
  async bulkUpdateClauses(
    communicationId: string,
    clausesData: any[]
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/clauses/bulk`,
      {
        method: "PUT",
        body: JSON.stringify({ clauses: clausesData }),
      }
    );
    return response;
  }

  /**
   * Fetches all actionables linked to a clause
   * @param clauseId The clause ID
   * @returns List of actionables linked to the clause
   */
  async getClauseActionables(clauseId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/clauses/${clauseId}/actionables`,
      {
        method: "GET",
      }
    );
    return response;
  }

  /**
   * Updates an actionable's mapping status
   * @param mappingId The mapping ID between clause and actionable
   * @param status The new status
   * @returns The updated mapping
   */
  async updateActionableStatus(
    mappingId: string,
    status: string
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/mapping/${mappingId}/status`,
      {
        method: "PUT",
        body: JSON.stringify({ status }),
      }
    );
    return response;
  }

  /**
   * Batch update actionable statuses
   * @param mappingIds Array of mapping IDs
   * @param status The status to apply to all
   * @returns Batch update response
   */
  async batchUpdateActionableStatus(
    mappingIds: string[],
    status: string
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/mapping/batch-status`,
      {
        method: "PUT",
        body: JSON.stringify({ mapping_ids: mappingIds, status }),
      }
    );
    return response;
  }

  /**
   * Get all actionables that can be mapped to clauses
   * @param filters Optional filters
   * @returns List of actionables
   */
  async getAvailableActionables(filters?: any): Promise<any> {
    let url = `${API_ENDPOINTS.tasks}/available`;
    if (filters) {
      const queryParams = new URLSearchParams(filters).toString();
      url += `?${queryParams}`;
    }
    const response = await this.fetch<any>(url, {
      method: "GET",
    });
    return response;
  }

  /**
   * Get detailed analytics for compliance tasks
   * @param communicationId The communication ID
   * @returns Analytics data
   */
  async getComplianceTaskAnalytics(communicationId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/analytics/${communicationId}`,
      {
        method: "GET",
      }
    );
    return response;
  }

  /**
   * Gets detailed action item history
   * @param actionId The action item ID
   * @returns History data
   */
  async getActionItemHistory(actionId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${actionId}/history`,
      {
        method: "GET",
      }
    );
    return response;
  }

  /**
   * Batch create action items from clauses
   * @param communicationId The communication ID
   * @param clauseIds Array of clause IDs to convert to actions
   * @returns Array of created action items
   */
  async batchCreateActionsFromClauses(
    communicationId: string,
    clauseIds: string[]
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.communications}/${communicationId}/actions/batch`,
      {
        method: "POST",
        body: JSON.stringify({ clause_ids: clauseIds }),
      }
    );
    return response;
  }

  /**
   * Gets task mapping details
   * @param taskId The task ID
   * @returns Mapping details including linked clauses
   */
  async getTaskMappings(taskId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/mappings`,
      {
        method: "GET",
      }
    );
    return response;
  }

  /**
   * Links a task to a user
   * @param taskId The task ID
   * @param userId The user ID
   * @returns Link response
   */
  async linkTaskToUser(taskId: string, userId: string): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/assign/${userId}`,
      {
        method: "POST",
      }
    );
    return response;
  }

  /**
   * Links a task to a department
   * @param taskId The task ID
   * @param departmentId The department ID
   * @returns Link response
   */
  async linkTaskToDepartment(
    taskId: string,
    departmentId: string
  ): Promise<any> {
    const response = await this.fetch<any>(
      `${API_ENDPOINTS.tasks}/${taskId}/department/${departmentId}`,
      {
        method: "POST",
      }
    );
    return response;
  }

  private handleError(error: any) {
    if (error instanceof ApiError) {
      console.error("API Error:", {
        message: error.response.message,
        error_message: error.response.error_message,
        status_code: error.response.status_code,
        stack: error.stack,
      });
    } else {
      console.error("API Error:", error);
    }
  }
}

export const apiService = new ApiService();
