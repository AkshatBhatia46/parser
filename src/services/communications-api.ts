import { apiService } from "@/lib/services/new-api-service";

// Define interfaces
export interface ImplementationStatus {
  id: string;
  title: string;
  due_date: string | null;
  status: "not-started" | "in-progress" | "completed" | "overdue" | "failed";
  description: string | null;
  completion_date: string | null;
  responsible_users: {
    id: string;
    name: string;
    department: string;
  }[];
}

export interface Communication {
  id: string;
  title: string;
  issued_date: string;
  due_date: string;
  effective_date: string | null;
  regulator: {
    id: string;
    name: string;
  };
  tags: string[];
  status: string;
  tasks: number;
  departments: string[];
  references: number;
  completion_rate: number;
  implementation_details: ImplementationStatus[];
  internal_discussions: {
    count: number;
    communicated_to: string[];
  };
}

export interface CommunicationOverview {
  id: string;
  title: string;
  common_tags: string[];
  regulator: {
    id: string;
    name: string;
  };
  key_dates: KeyDate[];
  notes: Note[];
  implementation_details: ImplementationStatus[];
  business_unit: string;
  task_status: {
    total_tasks: number;
    compliant: number;
    non_compliant: number;
    partially_compliant: number;
    noted_for_compliance: number;
    unassigned: number;
  };
  circular_file_url: string;
  parsed_data: {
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
  };
}

export interface KeyDate {
  id: string;
  type: string;
  description: string;
  date: string;
  reference: string | null;
}

export interface Note {
  id: string;
  title: string;
  content: string;
}

export interface CommunicationResponse {
  pagination: {
    per_page: number;
    total_pages: number;
    total_communications: number;
    current_page: number;
  };
  data: Communication[];
}

export interface Discussion {
  id: string;
  channel: string;
  communicated_to: string[];
  discussion_date: string;
  discussion_summary: string;
  discussion_transcript: string;
}

export interface Discussions {
  message: string;
  discussions: Discussion[];
}

// Interface for communications list item
export interface CommunicationListItem {
  id: string;
  communication_title: string;
  regulator: {
    id: string;
    name: string;
  };
  business_unit: {
    id: string;
    name: string;
  };
}

export interface CommunicationsListResponse {
  message: string;
  communications: CommunicationListItem[];
}

export interface Timeline {
  library_id: string;
  modified_communications: {
    communication_id: string;
    communication_title: string;
    communication_number: string;
  }[];
  modified_clauses: {
    clause_number: string;
    clause_title: string;
    clause_content: string;
  }[];
  old_clause_content: {
    clause_number: string;
    clause_title: string;
    clause_content: string;
  };
  new_clause_content: {
    clause_number: string;
    clause_title: string;
    clause_content: string;
  };
  old_compliance_requirement: {
    id: string;
    requirement_title: string;
    requirement_description: string;
  } | null;
  new_compliance_requirement: {
    id: string;
    requirement_title: string;
    requirement_description: string;
  } | null;
  old_sub_compliance_requirements:
    | {
        id: string;
        requirement_description: string;
      }[]
    | null;
  new_sub_compliance_requirements:
    | {
        id: string;
        requirement_description: string;
      }[]
    | null;
  clarifications: string;
  update_context: string;
}

export interface TimelineResponse {
  success: boolean;
  data: Timeline[];
}

export interface Amendment {
  modified_by: {
    id: string;
    title: string;
    date: string;
  };
  old_clause: {
    id: string;
    number: string;
    content: string;
  };
  new_clause: {
    id: string;
    number: string;
    content: string;
  };
  diff: string;
}

export interface Clause {
  clause_id: string;
  clause_number: string;
  clause_title: string;
  clause_content: string;
  parent_clause_id?: string;
  children: Clause[];
  libraries: {
    library_id: string;
    modifying_communication_id: string | null;
    modifying_communication_title: string | null;
    modifying_communication_issue_date: string | null;
    old_clause_id?: string;
    old_clause_content?: {
      clause_content: string;
    };
    new_clause_id?: string;
    new_clause_content?: {
      clause_content: string;
    };
    diff?: string;
    clarifications?: string;
    old_compliance_requirement?: {
      id: string;
      requirement_title: string;
      requirement_description: string;
    };
    new_compliance_requirement?: {
      id: string;
      requirement_title: string;
      requirement_description: string;
    };
    old_sub_compliance_requirements?: {
      id: string;
      requirement_description: string;
    }[];
    new_sub_compliance_requirements?: {
      id: string;
      requirement_description: string;
    }[];
  }[];
}

export interface Chapters {
  [key: string]: {
    clauses: Clause[];
  };
}

export interface RegLibraryResponse {
  success: boolean;
  data: {
    modifying_communication_id: string;
    modified_communication: {
      _id: string;
      circular_title: string;
    };
    chapters: Chapters;
  };
}

export interface Reference {
  reference_id: string;
  referring_doc: {
    clause_id: string;
    clause_title: string;
    clause_number: string;
    clause_content: string;
  };
  referred_doc: {
    id: string;
    title: string;
    clause_id: string;
    clause_title: string;
    clause_number: string;
    clause_content: string;
  };
  reference_context: string;
}

export interface ReferenceResponse {
  message: string;
  references: Reference[];
}

export interface StringReference {
  reference_id: string;
  referring_doc: {
    clause_id: string;
    clause_title: string;
    clause_number: string;
    clause_content: string;
  };
  referred_doc: {
    clause: string;
    title: string;
  };
  reference_context: string;
}

export interface ClauseResponse {
  id: string;
  clause_number: string;
  clause_title: string;
  clause_content: string;
}

export interface AddReferenceRequest {
  referencing_circular: string;
  referencing_clause: string;
  referenced_circular: string;
  referenced_clause: string;
  reference_context: string;
}

// API cache keys
export const API_CACHE_KEYS = {
  COMMUNICATIONS: (
    type: string,
    page: number,
    search?: string,
    dateType?: string,
    fromDate?: string,
    toDate?: string,
    sortOn?: "title" | "common_tag" | undefined,
    sortOrder?: "asc" | "desc" | undefined
  ) =>
    `communications-${type}-${page}${search ? `-${search}` : ""}${
      dateType ? `-${dateType}` : ""
    }${fromDate ? `-${fromDate}` : ""}${toDate ? `-${toDate}` : ""}${
      sortOn ? `-${sortOn}` : ""
    }${sortOrder ? `-${sortOrder}` : ""}`,
  COMMUNICATION_OVERVIEW: (communicationId: string) =>
    `communication-overview-${communicationId}`,
};

// Fetch communications
export async function fetchCommunications(
  businessUnitId: string,
  regulatorIds: string[],
  type: string,
  page: number = 1,
  perPage: number = 10,
  search?: string,
  dateType?: "issued" | "due",
  fromDate?: string,
  toDate?: string,
  sortOn?: "title" | "common_tag",
  sortOrder?: "asc" | "desc"
): Promise<CommunicationResponse> {
  // Build the query parameters
  const queryParams = new URLSearchParams();
  queryParams.append("business_unit_id", businessUnitId);
  regulatorIds.forEach((id) => queryParams.append("regulator_ids", id));
  queryParams.append("type", type);
  queryParams.append("page", page.toString());
  queryParams.append("per_page", perPage.toString());
  if (dateType) {
    queryParams.append("date_type", dateType);
  }
  if (fromDate) {
    queryParams.append("from_date", fromDate);
  }
  if (toDate) {
    queryParams.append("to_date", toDate);
  }
  if (sortOn) {
    queryParams.append("sort_on", sortOn);
  }
  if (sortOrder) {
    queryParams.append("sort_order", sortOrder);
  }
  // Add search if provided
  if (search && search.trim()) {
    queryParams.append("q", search.trim());
  }

  // We need to add a method to apiService for fetching communications
  // For now, we'll use a temporary workaround with any type
  const response = await (apiService as any).fetchCommunications(
    queryParams.toString()
  );

  return response;
}

export async function fetchCommunicationOverview(communicationId: string) {
  const response = await apiService.fetchCommunicationOverview(communicationId);
  return response;
}

// Interface for adding an implementation step
export interface AddImplementationStepRequest {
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

export interface AddImplementationStepResponse {
  message: string;
  implementation_step: ImplementationStatus;
  status: number;
}

// Add implementation step
export async function addImplementationStep(
  communicationId: string,
  stepData: AddImplementationStepRequest
): Promise<AddImplementationStepResponse> {
  const response = await apiService.addImplementationStep(
    communicationId,
    stepData
  );
  return response;
}

// Edit implementation step
export interface UpdateImplementationStepResponse {
  message: string;
  implementation_detail: ImplementationStatus;
}

export async function updateImplementationStep(
  communicationId: string,
  stepId: string,
  stepData: AddImplementationStepRequest
): Promise<UpdateImplementationStepResponse> {
  const response = await apiService.updateImplementationStep(
    communicationId,
    stepId,
    stepData
  );
  return response;
}

export async function deleteImplementationStep(
  communicationId: string,
  stepId: string
): Promise<any> {
  const response = await apiService.deleteImplementationStep(
    communicationId,
    stepId
  );

  return response;
}

// Interface for adding/updating a key date
export interface KeyDateRequest {
  date: string;
  date_type: "issue" | "effective" | "due";
  description?: string;
  date_reference?: string;
}

export interface KeyDateResponse {
  message: string;
  key_date: KeyDate;
  status: number;
}

// Add key date
export async function addKeyDate(
  communicationId: string,
  dateData: KeyDateRequest
): Promise<KeyDateResponse> {
  const response = await apiService.addKeyDate(communicationId, dateData);
  return response;
}

// Update key date
export async function updateKeyDate(
  communicationId: string,
  dateId: string,
  dateData: KeyDateRequest
): Promise<KeyDateResponse> {
  const response = await apiService.updateKeyDate(
    communicationId,
    dateId,
    dateData
  );
  return response;
}

// Delete key date
export async function deleteKeyDate(
  communicationId: string,
  dateId: string
): Promise<any> {
  const response = await apiService.deleteKeyDate(communicationId, dateId);
  return response;
}

// Fetch Internal Discussions For Communication
export async function fetchDiscussions(
  communicationId: string
): Promise<Discussions> {
  const response = await apiService.fetchDiscussions(communicationId);

  return response;
}

export async function deleteDiscussion(
  communicationId: string,
  discussionId: string
): Promise<any> {
  const response = await apiService.deleteDiscussion(
    communicationId,
    discussionId
  );
  return response;
}

// Interface for adding/updating a note
export interface NoteRequest {
  title: string;
  content: string;
}

export interface NoteResponse {
  message: string;
  note: Note;
  status: number;
}

// Add note
export async function addNote(
  communicationId: string,
  noteData: NoteRequest
): Promise<NoteResponse> {
  const response = await apiService.addNote(communicationId, noteData);
  return response;
}

// Update note
export async function updateNote(
  communicationId: string,
  noteId: string,
  noteData: NoteRequest
): Promise<NoteResponse> {
  const response = await apiService.updateNote(
    communicationId,
    noteId,
    noteData
  );
  return response;
}

// Delete note
export async function deleteNote(
  communicationId: string,
  noteId: string
): Promise<any> {
  const response = await apiService.deleteNote(communicationId, noteId);
  return response;
}

// Fetch communications list for filters
export async function fetchCommunicationsList(
  businessUnitId: string,
  regulatorIds: string[]
): Promise<CommunicationsListResponse> {
  // Build the query parameters
  const queryParams = new URLSearchParams();
  queryParams.append("business_unit", businessUnitId);
  regulatorIds.forEach((id) => queryParams.append("regulators", id));

  const response = await apiService.fetchCommunicationsList(
    queryParams.toString()
  );
  return response;
}

export async function fetchCommunicationTimeline(
  communicationId: string
): Promise<TimelineResponse> {
  const response = await apiService.fetchCommunicationTimeline(communicationId);
  return response;
}

export async function fetchRegLibrary(
  communicationId: string
): Promise<RegLibraryResponse> {
  const response = await apiService.fetchRegLibrary(communicationId);
  return response;
}

export async function fetchReferences(
  communicationId: string
): Promise<ReferenceResponse> {
  const response = await apiService.fetchCommunicationReferences(
    communicationId
  );
  return response;
}

export async function fetchStringReferences(
  communicationId: string
): Promise<StringReference[]> {
  const response = await apiService.fetchCommunicationStringReferences(
    communicationId
  );
  return response;
}

export async function fetchCommunicationClause(
  communicationId: string
): Promise<ClauseResponse[]> {
  const response = await apiService.fetchCommunicationClause(communicationId);
  return response;
}

export async function addReference(request: AddReferenceRequest): Promise<any> {
  const response = await apiService.addReference(request);
  return response;
}

export async function editReference(
  referenceId: string,
  request: AddReferenceRequest
): Promise<any> {
  const response = await apiService.editReference(referenceId, request);
  return response;
}

export async function deleteReference(referenceId: string): Promise<any> {
  const response = await apiService.deleteReference(referenceId);
  return response;
}

// String reference specific APIs
export async function addStringReference(
  request: AddReferenceRequest
): Promise<any> {
  const response = await apiService.addReference(request, true);
  return response;
}

export async function editStringReference(
  referenceId: string,
  request: AddReferenceRequest
): Promise<any> {
  const response = await apiService.editReference(referenceId, request, true);
  return response;
}

export async function deleteStringReference(referenceId: string): Promise<any> {
  const response = await apiService.deleteReference(referenceId, true);
  return response;
}

export async function deleteCommunication(
  communicationId: string
): Promise<any> {
  const response = await apiService.deleteCommunication(communicationId);
  return response;
}
