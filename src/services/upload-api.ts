import { apiService } from "@/lib/services/new-api-service";
import { toast } from "sonner";
import { z } from "zod";

const startManualUploadSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  circular_fetcher_id: z.string(),
  regulatory_communication_id: z.string(),
  clause_ids: z.array(z.string()),
  metadata: z.object({
    circular_title: z.string(),
    doc_type: z.string(),
    regulator: z.string(),
    dates: z.array(
      z.object({
        date_type: z.string(),
        date_value: z.string(),
      })
    ),
  }),
  parsed_clause_url: z.string(),
  existing_regulatory_communication_id: z.string().optional(),
  // Add new fields for initial PDF rendering
  s3_url: z.string().optional(),
  coordinates: z
    .object({
      clause_dict: z.record(
        z.string(),
        z.object({
          pages: z.array(
            z.object({
              page: z.number(),
              height: z.number(),
              red_lines: z.array(z.number()),
            })
          ),
        })
      ),
      clause_s3_url: z.string(),
    })
    .optional(),
});

export type StartManualUploadResponse = z.infer<typeof startManualUploadSchema>;

const basicMetadataDataSchema = z.object({
  circular_number: z.string(),
  circular_title: z.string(),
  common_tag: z.string(),
  addressees: z.array(z.string()),
  dates: z.array(
    z.object({
      date_type: z.string(),
      date_description: z.string(),
      date_value: z.string(),
      date_reference: z.string(),
    })
  ),
});

const basicMetadataSchema = z.object({
  success: z.boolean(),
  data: basicMetadataDataSchema,
});

const referencesDataSchema = z.array(
  z.object({
    box_number: z.number(),
    clause_number: z.string(),
    reference_number: z.string(),
    referenced_document: z.string(),
    referenced_clause_number: z.string(),
    reference_context: z.string(),
    is_vague_reference: z.boolean().optional(),
    detailed_references: z.array(
      z.object({
        reference_id: z.string(),
        referring_doc: z.object({
          clause_id: z.string(),
          clause_title: z.string(),
          clause_number: z.string(),
          clause_content: z.string(),
        }),
        referred_doc: z.object({
          id: z.string(),
          title: z.string(),
          clause_id: z.string(),
          clause_title: z.string(),
          clause_number: z.string(),
          clause_content: z.string(),
        }),
        reference_context: z.string(),
      })
    ),
  })
);

const referencesSchema = z.object({
  success: z.boolean(),
  data: z.object({
    references_response: referencesDataSchema,
    references_string_response: z.array(
      z.object({
        reference_id: z.string(),
        referring_doc: z.object({
          clause_id: z.string(),
          clause_title: z.string(),
          clause_number: z.string(),
          clause_content: z.string(),
        }),
        referred_doc: z.object({
          clause: z.string(),
          title: z.string(),
        }),
        is_vague_reference: z.boolean(),
      })
    ),
  }),
});

const regulationLibraryDataSchema = z.array(
  z.object({
    library_id: z.string(),
    modifying_communication: z.string(),
    modifying_clauses: z.array(
      z.object({
        clause_number: z.string(),
        clause_title: z.string(),
        clause_content: z.string(),
      })
    ),
    old_clause_content: z.object({
      clause_number: z.string(),
      clause_title: z.string(),
      clause_content: z.string(),
    }),
    new_clause_content: z.object({
      clause_number: z.string(),
      clause_title: z.string(),
      clause_content: z.string(),
    }),
    clarifications: z.string(),
    update_context: z.string(),
    diff: z.string().nullable().optional(),
    new_compliance_requirement: z
      .object({
        id: z.string(),
        requirement_title: z.string(),
        requirement_description: z.string(),
      })
      .nullable(),
    old_compliance_requirement: z
      .object({
        id: z.string(),
        requirement_title: z.string(),
        requirement_description: z.string(),
      })
      .nullable(),
  })
);

const regulationLibrarySchema = z.object({
  success: z.boolean(),
  data: regulationLibraryDataSchema,
});

const actionableSchema = z.object({
  id: z.string(),
  actionable_title: z.string(),
  actionable_content: z.string(),
  due_date: z.string(),
  completion_status: z.string(),
  frequency: z
    .object({
      id: z.string(),
      note_title: z.string(),
      note_content: z.string(),
    })
    .nullable(),
  common_tag: z
    .object({
      id: z.string(),
      note_title: z.string(),
      note_content: z.string(),
    })
    .nullable(),
});

const taskClauseSchema = z.object({
  circular_id: z.string(),
  circular_title: z.string(),
  circular_number: z.string(),
  clause_id: z.string(),
  clause_number: z.string(),
  clause_title: z.string(),
  clause_content: z.string(),
  actionables: actionableSchema,
  assigned_to: z.string(),
});

const tasksDataSchema = z.array(taskClauseSchema);

const tasksSchema = z.object({
  success: z.boolean(),
  data: tasksDataSchema,
});

const detailedMetadataDataSchema = z.object({
  dates: z.array(
    z.object({
      id: z.string(),
      date_type: z.string(),
      date_description: z.string(),
      date_value: z.string(),
      date_reference: z.string(),
    })
  ),
  notes: z.array(
    z.object({
      id: z.string(),
      note_title: z.string(),
      note_content: z.string(),
    })
  ),
  regulatory_communication_id: z.string(),
});

const detailedMetadataSchema = z.object({
  success: z.boolean(),
  data: detailedMetadataDataSchema,
});

export interface BoxesApiResponse {
  success: boolean;
  data: {
    document_s3_url: string;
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
    regulatory_communication_id: string;
  };
}

export interface SaveBoxesRequest {
  [key: string]: {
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
  };
}

const uploadStepDataSchema = z.object({
  success: z.boolean(),
  data: z.object({
    document_s3_url: z.string().url(),
    parsed_data: z.any(),
    basic_metadata: basicMetadataSchema.optional(),
    references: referencesSchema.optional(),
    regulatory_library: regulationLibrarySchema.optional(),
    tasks: tasksSchema.optional(),
    detailed_metadata: detailedMetadataSchema.optional(),
  }),
  regulatory_communication_id: z.string(),
});

const allUploadTrackerSchema = z.object({
  success: z.boolean(),
  data: z.array(
    z.object({
      _id: z.string(),
      circular_title: z.string(),
      doc_type: z.string(),
      regulator: z.string(),
      issue_date: z.string(),
      status: z.enum([
        "in_tracker",
        "basic_metadata_done",
        "references_done",
        "timeline_done",
        "tasks_done",
        "final_done",
      ]), // in_tracker - Initial state for scraped circulars, basic_metadata_done - Basic metadata extracted, references_done - References extracted, timeline_done - Regulatory library updated, tasks_done - Actionable tasks generated, final_done - Complete processing finished
      circular_file_url: z.string(),
      source_url: z.string().optional(),
      is_scraped: z.boolean(),
      scraped_at: z.string().optional(),
      regulator_website_url: z.string().optional(),
      created_at: z.string(),
      updated_at: z.string(),
    })
  ),
});

export type UploadStepDataResponse = z.infer<typeof uploadStepDataSchema>;

export interface UploadStepCompletionResponse {
  success: boolean;
  data: {
    basic_metadata_done: boolean;
    references_done: boolean;
    timeline_done: boolean;
    tasks_done: boolean;
    dates_notes_done: boolean;
    final_done: boolean;
  };
}

// Individual section types
export type BasicMetadataData = z.infer<typeof basicMetadataDataSchema>;
export type BasicMetadata = z.infer<typeof basicMetadataSchema>;
export type ReferencesData = z.infer<typeof referencesDataSchema>;
export type References = z.infer<typeof referencesSchema>;
export type RegulatoryLibraryData = z.infer<typeof regulationLibraryDataSchema>;
export type RegulatoryLibrary = z.infer<typeof regulationLibrarySchema>;
export type TasksData = z.infer<typeof tasksDataSchema>;
export type Tasks = z.infer<typeof tasksSchema>;
export type DetailedMetadataData = z.infer<typeof detailedMetadataDataSchema>;
export type DetailedMetadata = z.infer<typeof detailedMetadataSchema>;
export type Actionable = z.infer<typeof actionableSchema>;
export type TaskClause = z.infer<typeof taskClauseSchema>;
export type AllUploadTracker = z.infer<typeof allUploadTrackerSchema>;

const uploadStepStatusSchema = z.object({
  status: z.boolean(),
  message: z.enum([
    "References successfully extracted",
    "Regulatory Library successfully updated",
    "Tasks successfully generated",
    "CircularFetcher processed successfully",
  ]),
});

export type UploadStepStatusResponse = z.infer<typeof uploadStepStatusSchema>;

export const API_CACHE_KEYS = {
  UPLOAD_BOXES: (uploadId: string) => ["upload-boxes", uploadId],
  BASIC_METADATA: (uploadId: string) => ["basic-metadata", uploadId],
  REFERENCES: (uploadId: string) => ["references", uploadId],
  TIMELINE: (uploadId: string) => ["timeline", uploadId],
  TASKS: (uploadId: string) => ["tasks", uploadId],
  DETAILED_METADATA: (uploadId: string) => ["detailed-metadata", uploadId],
};

export async function startManualUpload(
  file: File,
  docType: string,
  regulator: string
) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("doc_type", docType);
  formData.append("regulator", regulator);

  const response = await apiService.startManualUpload(formData);
  return response;
}

export async function startNextUploadStep(uploadId: string) {
  const response = await apiService.startNextUploadStep(uploadId);

  return response;
}

export async function getUploadStepData(uploadId: string) {
  const response = await apiService.getUploadStepData(uploadId);

  return response;
}

export async function getBoxesApiResponse(
  uploadId: string
): Promise<BoxesApiResponse> {
  const response = await apiService.getBoxesApiResponse(uploadId);

  return response;
}

export async function getBasicMetadata(
  uploadId: string
): Promise<BasicMetadata> {
  try {
    const response = await apiService.getBasicMetadata(uploadId);
    return response;
  } catch (error) {
    console.error("Error fetching circular metadata: ", error);
    toast.error("Error fetching circular metadata");
    return {
      success: false,
      data: {
        circular_title: "",
        dates: [],
        circular_number: "",
        common_tag: "",
        addressees: [],
      },
    };
  }
}

export async function getReferencesData(uploadId: string): Promise<References> {
  try {
    const response = await apiService.getReferencesData(uploadId);
    return response;
  } catch (error) {
    console.error("Error fetching references data: ", error);
    toast.error("Error fetching references data");
    return {
      success: false,
      data: {
        references_response: [],
        references_string_response: [],
      },
    };
  }
}

export async function getTimelineData(
  uploadId: string
): Promise<RegulatoryLibrary> {
  try {
    const response = await apiService.getTimelineData(uploadId);
    return response;
  } catch (error) {
    console.error("Error fetching regulatory library data: ", error);
    toast.error("Error fetching regulatory library data");
    return {
      success: false,
      data: [],
    };
  }
}

export async function getTasksData(uploadId: string): Promise<Tasks> {
  try {
    const response = await apiService.getTasksData(uploadId);
    return response;
  } catch (error) {
    console.error("Error fetching tasks data: ", error);
    toast.error("Error fetching tasks data");
    return {
      success: false,
      data: [],
    };
  }
}

export async function getDetailedMetadata(
  uploadId: string
): Promise<DetailedMetadata> {
  try {
    const response = await apiService.getDetailedMetadata(uploadId);
    return response;
  } catch (error) {
    console.error("Error fetching detailed metadata: ", error);
    toast.error("Error fetching detailed metadata");
    return {
      success: false,
      data: {
        dates: [],
        notes: [],
        regulatory_communication_id: "",
      },
    };
  }
}

export async function getUploadStepCompletionStatus(
  uploadId: string
): Promise<UploadStepCompletionResponse> {
  const response = await apiService.getUploadStepStatus(uploadId);

  return response;
}

export async function getAllUploadTracker(businessUnit: string) {
  const response = await apiService.getAllUploadTracker(businessUnit);

  return response;
}

// To start an upload from the tracker for an existing upload
export async function startManualUploadFromTracker(uploadId: string) {
  const response = await apiService.startManualUploadFromTracker(uploadId);

  return response;
}

export async function deleteUploadFromTracker(uploadId: string) {
  const response = await apiService.deleteUploadFromTracker(uploadId);

  return response;
}

export async function saveBoxes(uploadId: string, boxes: SaveBoxesRequest) {
  const response = await apiService.saveBoxes(uploadId, boxes);

  return response;
}

// ===== TASK MANAGEMENT APIs =====

export interface CreateTaskRequest {
  title: string;
  description: string;
  due_date: string;
  priority: "low" | "medium" | "high";
  status: "pending" | "in_progress" | "completed";
  frequency: string;
  assigned_to: string[];
  departments: string[];
  business_unit_id: string;
  regulator_ids: string[];
  communication_ids: string[];
}

export interface UpdateTaskRequest extends Partial<CreateTaskRequest> {}

export interface TaskResponse {
  _id?: string;
  id?: string;
  title: string;
  description: string;
  due_date: string;
  priority: string;
  status: string;
  assigned_to: string[];
  departments:
    | string[]
    | Array<{ department: { id: string; name: string }; status: string }>;
  business_unit_id: string;
  regulator_ids: string[];
  communication_ids: string[];
  created_at: string;
  updated_at: string;
  data?: any; // To handle nested responses
  message?: string;
}

export interface AddTaskApiRequest {
  task_data: {
    title: string;
    description: string;
    status:
      | "compliant"
      | "non-compliant"
      | "partially-compliant"
      | "noted-for-compliance";
    due_date: string;
    priority: "low" | "medium" | "high";
    frequency: string;
    assigned_to: string[];
    dept_id: string[];
    communication_ids: string[];
    linked_communication: string;
  };
}

export async function createTask(taskData: any): Promise<TaskResponse> {
  const response = await apiService.createComplianceTask(taskData);
  console.log("Create task response:", response);

  // Extract the actual task data from the response
  const taskResponse = response.data || response;
  console.log("Extracted create task data structure:", {
    hasTaskId: !!taskResponse.id || !!taskResponse._id,
    hasTaskTitle: !!taskResponse.title,
    responseType: typeof taskResponse,
  });

  return taskResponse;
}

export async function updateTask(
  taskId: string,
  taskData: UpdateTaskRequest
): Promise<TaskResponse> {
  console.log(
    `Updating task ${taskId} with data:`,
    JSON.stringify(taskData, null, 2)
  );
  // Ensure payload is wrapped inside task_data for API compatibility
  const wrappedPayload = { task_data: taskData } as any;
  const response = await apiService.updateComplianceTask(
    taskId,
    wrappedPayload
  );
  console.log("Task update response:", response);

  // Extract the actual task data from the response
  const taskResponse = response.data || response;
  console.log("Extracted task data structure:", {
    hasTaskId: !!taskResponse.id,
    hasTaskTitle: !!taskResponse.title,
    responseType: typeof taskResponse,
  });

  return taskResponse;
}

export async function deleteTask(
  taskId: string
): Promise<{ success: boolean; message: string }> {
  const response = await apiService.deleteComplianceTask(taskId);
  return response;
}

// ===== MAPPING MANAGEMENT APIs =====

export interface MappingRequest {
  reg_comm_id?: string;
  clause_id?: string;
  actionable_id?: string; // ID of the task/actionable
  mapping_id?: string; // For direct deletion by mapping ID
}

export interface MappingResponse {
  success: boolean;
  message: string;
  mapping_id?: string;
}

export async function createMapping(
  mappingData: MappingRequest
): Promise<MappingResponse> {
  console.log("Creating mapping with data:", mappingData);

  // Validate the mapping data for creation (requires all fields)
  if (
    !mappingData.actionable_id ||
    !mappingData.clause_id ||
    !mappingData.reg_comm_id
  ) {
    console.error("Invalid mapping data:", mappingData);
    throw new Error(
      "Mapping data validation failed: missing required fields for creation"
    );
  }

  const response = await apiService.createMapping(mappingData);
  return response;
}

export async function updateMapping(
  mappingData: MappingRequest
): Promise<MappingResponse> {
  const response = await apiService.updateMapping(mappingData);
  return response;
}

export async function deleteMapping(
  mappingData: MappingRequest
): Promise<MappingResponse> {
  console.log("Deleting mapping with data:", mappingData);

  // Validate the mapping data for deletion (requires either mapping_id OR all other fields)
  if (
    !mappingData.mapping_id &&
    (!mappingData.actionable_id ||
      !mappingData.clause_id ||
      !mappingData.reg_comm_id)
  ) {
    console.error("Invalid mapping data for deletion:", mappingData);
    throw new Error(
      "Mapping data validation failed: missing mapping_id or required fields for deletion"
    );
  }

  const response = await apiService.deleteMapping(mappingData);
  return response;
}

// ===== COMPLIANCE TASKS WORKFLOW APIs =====

export interface ActionableEditRequest {
  actionable: {
    id: string;
    actionable_title: string;
    actionable_content: string;
    due_date: string;
    completion_status: string;
    department?: string;
    departments?: string[]; // multi-select department IDs
    frequency?: string;
    common_tag?: string;
  };
  clauses: Array<{
    clause_id: string;
    clause_number: string;
  }>;
  communicationId: string;
}

export interface ActionableWorkflowResponse {
  success: boolean;
  message: string;
  task_id?: string;
  mappings?: Array<{
    mapping_id: string;
    clause_id: string;
  }>;
  task_data?: any; // Store the API response data
  error?: {
    type: string;
    details: string;
    code: number;
  };
}

// Helper function to clean payload by removing empty values
function cleanPayload(obj: any): any {
  const cleaned: any = {};

  for (const [key, value] of Object.entries(obj)) {
    // Skip empty arrays, empty strings, null, undefined
    if (value === null || value === undefined || value === "") {
      continue;
    }

    // Skip empty arrays and arrays containing only "none" or empty strings
    if (Array.isArray(value)) {
      // Skip completely empty arrays
      if (value.length === 0) {
        continue;
      }

      const filteredArray = value.filter((item) => {
        if (!item) return false;
        if (typeof item === "string") {
          const trimmed = item.trim().toLowerCase();
          return trimmed !== "" && trimmed !== "none";
        }
        return true;
      });

      // Don't include arrays that become empty after filtering
      if (filteredArray.length === 0) {
        continue;
      }

      cleaned[key] = filteredArray;
      continue;
    }

    // Skip string values that are just "none" or empty
    if (typeof value === "string") {
      const trimmed = value.trim().toLowerCase();
      if (trimmed === "none" || trimmed === "") {
        continue; // Don't include "none" or empty string values
      }
    }

    // For objects, recursively clean them
    if (typeof value === "object" && !Array.isArray(value)) {
      const cleanedObj = cleanPayload(value);
      if (Object.keys(cleanedObj).length > 0) {
        cleaned[key] = cleanedObj;
      }
    } else {
      cleaned[key] = value;
    }
  }

  return cleaned;
}

// Complex workflow function to handle all scenarios
export async function handleActionableWorkflow(
  editRequest: ActionableEditRequest,
  originalClauses: Array<{
    clause_id: string;
    clause_number: string;
    mapping_id?: string;
  }>
): Promise<ActionableWorkflowResponse> {
  try {
    const { actionable, clauses, communicationId } = editRequest;
    const isNewActionable = !actionable.id || actionable.id.startsWith("new-");

    // Scenario 1: New actionable being added
    if (isNewActionable) {
      console.log("🆕 Handling new actionable creation");

      // Create new task with the simplified payload structure
      const rawTaskData: AddTaskApiRequest = {
        task_data: {
          title: actionable.actionable_title,
          description: actionable.actionable_content,
          status:
            actionable.completion_status === ""
              ? "noted-for-compliance"
              : (actionable.completion_status as
                  | "compliant"
                  | "non-compliant"
                  | "partially-compliant"
                  | "noted-for-compliance"),
          due_date: actionable.due_date,
          priority: "medium", // default
          frequency: actionable.frequency || "",
          assigned_to:
            actionable.departments && actionable.departments.length > 0
              ? actionable.departments
              : actionable.department && actionable.department !== "none"
              ? [actionable.department]
              : [],
          dept_id:
            actionable.departments && actionable.departments.length > 0
              ? actionable.departments
              : actionable.department && actionable.department !== "none"
              ? [actionable.department]
              : [],
          communication_ids: [communicationId],
          linked_communication: communicationId,
        },
      };

      // Clean the payload to remove empty values
      const taskData = cleanPayload(rawTaskData);

      console.log(
        "🧹 Cleaned task data payload:",
        JSON.stringify(taskData, null, 2)
      );

      const newTask = await createTask(taskData);
      console.log("New task response:", newTask);

      // Create mappings for all selected clauses
      // Get the task ID for the newly created task
      const newTaskId = newTask._id || newTask.id || "";
      if (!newTaskId) {
        console.error("Missing task ID in response:", newTask);
        throw new Error("Failed to get task ID from API response");
      }

      console.log(
        `📋 Creating ${clauses.length} mappings for new task ${newTaskId}`
      );

      const mappingPromises = clauses.map((clause) =>
        createMapping({
          reg_comm_id: communicationId,
          clause_id: clause.clause_id,
          actionable_id: newTaskId,
        })
      );

      const mappingResults = await Promise.all(mappingPromises);
      console.log(`✅ Successfully created ${mappingResults.length} mappings`);

      return {
        success: true,
        message: `Actionable created successfully with ${mappingResults.length} clause mappings`,
        task_id: newTaskId,
        task_data: newTask,
        mappings: mappingResults.map((result, index) => ({
          mapping_id: result.mapping_id || "",
          clause_id: clauses[index].clause_id,
        })),
      };
    }

    // For existing actionables, determine the scenario
    const originalClauseIds = originalClauses.map((c) => c.clause_id);
    const newClauseIds = clauses.map((c) => c.clause_id);

    const removedClauses = originalClauses.filter(
      (oc) => !newClauseIds.includes(oc.clause_id)
    );
    const addedClauses = clauses.filter(
      (c) => !originalClauseIds.includes(c.clause_id)
    );
    const commonClauses = clauses.filter((c) =>
      originalClauseIds.includes(c.clause_id)
    );

    console.log("🔄 Actionable edit analysis:", {
      original: originalClauseIds.length,
      new: newClauseIds.length,
      removed: removedClauses.length,
      added: addedClauses.length,
      common: commonClauses.length,
    });

    // Scenario 2: Actionable edited for all original clauses (no clause changes)
    if (removedClauses.length === 0 && addedClauses.length === 0) {
      console.log("✏️ Simple edit - all clauses remain the same");

      // Just update the task
      const updateData: UpdateTaskRequest = {
        title: actionable.actionable_title,
        description: actionable.actionable_content,
        due_date: actionable.due_date,
        status:
          actionable.completion_status === ""
            ? "pending"
            : (actionable.completion_status as any),
        frequency: actionable.frequency,
        assigned_to:
          actionable.departments && actionable.departments.length > 0
            ? actionable.departments
            : actionable.department
            ? [actionable.department]
            : [],
        departments:
          actionable.departments && actionable.departments.length > 0
            ? actionable.departments
            : actionable.department
            ? [actionable.department]
            : [],
      };

      const updatedTask = await updateTask(actionable.id, updateData);
      console.log("Updated task response:", updatedTask);

      // Ensure we're getting the right structure from the response
      const responseData = updatedTask.data || updatedTask;

      return {
        success: true,
        message: "Actionable updated successfully",
        task_id: actionable.id,
        task_data: responseData,
      };
    }

    // Scenario 3 & 4: Partial clause changes or clause additions/removals
    if (removedClauses.length > 0 || addedClauses.length > 0) {
      console.log("🔄 Complex edit - clause mappings changed");

      // Delete old mappings for removed clauses
      for (const removedClause of removedClauses) {
        if (removedClause.mapping_id) {
          await deleteMapping({
            mapping_id: removedClause.mapping_id,
          });
        } else {
          await deleteMapping({
            reg_comm_id: communicationId,
            clause_id: removedClause.clause_id,
            actionable_id: actionable.id,
          });
        }
      }

      // Create new task with updated details using the simplified payload structure
      const rawTaskData: AddTaskApiRequest = {
        task_data: {
          title: actionable.actionable_title,
          description: actionable.actionable_content,
          status:
            actionable.completion_status === ""
              ? "pending"
              : (actionable.completion_status as any),
          due_date: actionable.due_date,
          priority: "medium",
          frequency: actionable.frequency || "",
          assigned_to:
            actionable.departments && actionable.departments.length > 0
              ? actionable.departments
              : actionable.department && actionable.department !== "none"
              ? [actionable.department]
              : [],
          dept_id:
            actionable.departments && actionable.departments.length > 0
              ? actionable.departments
              : actionable.department && actionable.department !== "none"
              ? [actionable.department]
              : [],
          communication_ids: [communicationId],
          linked_communication: communicationId,
        },
      };

      // Clean the payload to remove empty values
      const taskData = cleanPayload(rawTaskData);

      console.log(
        "🧹 Cleaned task data payload (complex edit):",
        JSON.stringify(taskData, null, 2)
      );

      const newTask = await createTask(taskData);
      console.log("New task with updated mappings response:", newTask);

      // Ensure we're getting the right structure from the response
      const responseData = newTask.data || newTask;

      // Get the task ID and make sure it's a string
      const taskId = responseData._id || responseData.id || "";
      if (!taskId) {
        console.error("Missing task ID in response:", responseData);
        throw new Error("Failed to get task ID from API response");
      }

      // Create new mappings for all current clauses
      const mappingPromises = clauses.map((clause) =>
        createMapping({
          reg_comm_id: communicationId,
          clause_id: clause.clause_id,
          actionable_id: taskId,
        })
      );

      const mappingResults = await Promise.all(mappingPromises);

      return {
        success: true,
        message: "Actionable updated with new clause mappings",
        task_id: taskId,
        task_data: responseData,
        mappings: mappingResults.map((result, index) => ({
          mapping_id: result.mapping_id || "",
          clause_id: clauses[index].clause_id,
        })),
      };
    }

    return {
      success: false,
      message: "Unknown scenario encountered",
    };
  } catch (error: any) {
    console.error("❌ Actionable workflow error:", error);
    // Provide more specific error messages based on the error type or stage
    let errorMessage = "Failed to process actionable workflow";

    if (error.response) {
      // API errors with response
      const status = error.response.status;
      const apiMessage =
        error.response.data?.message || error.response.data?.detail || "";

      if (status === 401) {
        errorMessage =
          "Authentication error: Your session may have expired. Please log in again.";
      } else if (status === 403) {
        errorMessage =
          "Permission denied: You don't have access to perform this action.";
      } else if (status === 404) {
        const isNewAction =
          !editRequest.actionable.id ||
          editRequest.actionable.id.startsWith("new-");
        if (isNewAction) {
          errorMessage = "Failed to create new actionable: Resource not found";
        } else {
          errorMessage = `Actionable with ID ${editRequest.actionable.id} not found`;
        }
      } else if (status === 409) {
        errorMessage =
          "Conflict error: The actionable may have been modified by another user.";
      } else if (status >= 500) {
        errorMessage =
          "Server error: The system is currently unavailable. Please try again later.";
      } else if (apiMessage) {
        errorMessage = `API Error: ${apiMessage}`;
      }
    } else if (error.request) {
      // Request made but no response received
      errorMessage =
        "Network error: Unable to reach the server. Please check your connection.";
    } else if (error.message) {
      // Other errors with a message
      errorMessage = error.message;
    }

    return {
      success: false,
      message: errorMessage,
      error: {
        type: error.name || "Error",
        details: error.message || "",
        code: error.response?.status || 0,
      },
    };
  }
}

// Function to handle actionable deletion
export async function handleActionableDeletion(
  actionableId: string,
  communicationId: string,
  mappingIds: string[]
): Promise<ActionableWorkflowResponse> {
  try {
    console.log(
      "🗑️ Handling actionable deletion with mapping IDs:",
      mappingIds
    );

    // Delete all mappings for this actionable using mapping_ids
    const deleteMappingPromises = mappingIds.map((mappingId) =>
      deleteMapping({
        mapping_id: mappingId,
      })
    );

    await Promise.all(deleteMappingPromises);

    // Delete the task
    await deleteTask(actionableId);

    return {
      success: true,
      message: "Actionable deleted successfully",
    };
  } catch (error: any) {
    console.error("❌ Actionable deletion error:", error);

    // Provide more specific error messages based on the error type or stage
    let errorMessage = "Failed to delete actionable";

    if (error.response) {
      // API errors with response
      const status = error.response.status;
      const apiMessage =
        error.response.data?.message || error.response.data?.detail || "";

      if (status === 401) {
        errorMessage =
          "Authentication error: Your session may have expired. Please log in again.";
      } else if (status === 403) {
        errorMessage =
          "Permission denied: You don't have access to delete this actionable.";
      } else if (status === 404) {
        errorMessage = `Actionable with ID ${actionableId} not found`;
      } else if (status >= 500) {
        errorMessage =
          "Server error: The system is currently unavailable. Please try again later.";
      } else if (apiMessage) {
        errorMessage = `API Error: ${apiMessage}`;
      }
    } else if (error.request) {
      // Request made but no response received
      errorMessage =
        "Network error: Unable to reach the server. Please check your connection.";
    } else if (error.message) {
      // Other errors with a message
      errorMessage = error.message;
    }

    return {
      success: false,
      message: errorMessage,
      error: {
        type: error.name || "Error",
        details: error.message || "",
        code: error.response?.status || 0,
      },
    };
  }
}
