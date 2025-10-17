import { apiService } from "@/lib/services/new-api-service";

export interface RegulatoryScope {
  unit_id: string;
  unit_name: string;
  unit_description: string;
  regulators: {
    regulator_id: string;
    regulator_name: string;
  }[];
  keywords: string[];
}

export interface RegulatoryScopes {
  organization_id: string;
  organization_name: string;
  regulatory_scopes: RegulatoryScope[];
}

export interface Topic {
  topic_id: string;
  topic_name: string;
  departments: {
    id: string;
    name: string;
  }[];
  communications: number;
  added_by: {
    id: string;
    name: string;
  };
  added_on: string;
}

export interface BuDepartment {
  department_id: string;
  department_name: string;
  communications: number;
  department_description?: string;
  hod: {
    id: string;
    name: string;
    email: string;
  };
  auto_assign: {
    id: string;
    name: string;
  }[];
  topics: {
    id: string;
    name: string;
  }[];
}

export interface BuPerson {
  user_id: string;
  name: string;
  email: string;
  role: string;
  department: {
    id: string;
    name: string;
  };
  is_active: boolean;
}

export interface BuReportingMatrix {
  rel_id: string;
  reporting_manager: {
    id: string;
    name: string;
    department: string;
  };
  reportee: {
    id: string;
    name: string;
    department: string;
  };
}

export interface BusinessUnit {
  // We will not use this now
  unit_id: string;
  unit_name: string;
  keywords: string[];
  regulators: string[];
  topics: Topic[];
  departments: BuDepartment[];
  people: BuPerson[];
  reporting_matrix: BuReportingMatrix[];
}

export interface BusinessUnitTopic {
  unit_id: string;
  unit_name: string;
  topics: Topic[];
}

export interface BusinessUnitDepartments {
  unit_id: string;
  unit_name: string;
  departments: BuDepartment[];
}

export interface BusinessUnitPeople {
  unit_id: string;
  unit_name: string;
  people: BuPerson[];
}

export interface BusinessUnitReportingMatrix {
  unit_id: string;
  unit_name: string;
  reporting_matrix: BuReportingMatrix[];
}

// Compliance Workflow interfaces
export interface WorkflowStep {
  id: string;
  title: string;
  description: string;
  responsible_roles: {
    id: string;
    name: string;
  }[];
  responsible_departments: {
    id: string;
    name: string;
  }[];
  estimated_time: number;
}

// Task Workflow interfaces
export interface TaskWorkflowStep {
  id: string;
  title: string;
  description: string;
  ai_review: boolean;
  step_type: "maker" | "checker" | "senior_checker" | "final_signoff";
  instructions_for_review: string;
  instructions_for_escalation: string;
  manner_of_review: "manual" | "automated";
  template_file_url: string;
  estimated_time: number;
}

export interface ComplianceWorkflow {
  steps: WorkflowStep[];
}

export interface TaskWorkflow {
  steps: TaskWorkflowStep[];
}

export interface ComplianceWorkflowResponse {
  message: string;
  workflow: ComplianceWorkflow;
  status: string;
}

export interface TaskWorkflowResponse {
  message: string;
  workflow: TaskWorkflow;
  status: string;
}

// Interface for adding a workflow step (Request)
export interface AddWorkflowStepRequest {
  step_title: string;
  step_description?: string;
  responsible_roles: string[]; // Array of role IDs
  responsible_departments: string[]; // Array of department IDs
  estimated_time: number;
}

// Request payload for adding a task workflow step, including review settings and template
export interface AddTaskWorkflowStepRequest {
  step_title: string;
  step_description?: string;
  step_ai_review: boolean;
  step_type: "maker" | "checker" | "senior_checker" | "final_signoff";
  estimated_time: number;
  step_manner_of_review: "manual" | "automated";
  step_instructions_for_review: string;
  step_instructions_for_escalation: string;
  step_template_file: File | null;
}

// Interface for Roles fetched from API
export interface Role {
  role_id: string;
  role_name: string;
}

// Interface for Department fetched from API (for list)
export interface DepartmentListItem {
  id: string;
  name: string;
}

// Interface for Roles API response
export interface RolesResponse {
  message: string;
  roles: Role[];
}

// Interface for Department List API response
export interface DepartmentListResponse {
  message?: string; // Optional message
  departments: DepartmentListItem[];
}

export interface RiskGradingResponse {
  risk_assessment_non_compliant_tasks: string;
  risk_assessment_of_audit_findings: string;
  risk_likelihood_grading: string;
  risk_impact_grading: string;
  risk_mitigation_monitoring: string;
  business_unit_wide_risk_analysis: string;
}

export interface EditRiskGradingRequest {
  key: keyof RiskGradingResponse;
  value: string;
}

// API Keys for SWR cache
export const API_CACHE_KEYS = {
  REGULATORY_SCOPES: "regulatory-scopes",
  BUSINESS_UNIT: (unitId: string) => `business-unit-${unitId}`,
};

// Fetch regulatory scopes for an organization
export async function fetchRegulatoryScopes(): Promise<RegulatoryScopes> {
  const response = await apiService.fetchRegulatoryScopes();

  return response;
}

// Fetch a specific business unit
export async function fetchBusinessUnit(unitId: string): Promise<BusinessUnit> {
  const response = await apiService.fetchBusinessUnit(unitId);

  return response;
}

export async function fetchPermissions(): Promise<any> {
  const response = await apiService.fetchPermissions();
  return response;
}

// Add a new business unit to the organization
export interface AddBusinessUnitRequest {
  name: string;
  description: string;
  keywords: string[];
  regulators: string[];
}

export interface AddBusinessUnitResponse {
  message: string;
  unit: RegulatoryScope;
}

export async function addBusinessUnit(
  data: AddBusinessUnitRequest
): Promise<AddBusinessUnitResponse> {
  const response = await apiService.addBusinessUnit<AddBusinessUnitResponse>(
    data
  );
  return response;
}

// Fetch business unit topics
export async function fetchBusinessUnitTopics(
  unitId: string
): Promise<BusinessUnitTopic> {
  const response = await apiService.fetchBusinessUnitTopics(unitId);
  return response;
}

// Fetch business unit departments
export async function fetchBusinessUnitDepartments(
  unitId: string,
  list: boolean = false
): Promise<BusinessUnitDepartments> {
  const response = await apiService.fetchBusinessUnitDepartments(unitId, list);
  return response;
}

// Fetch business unit people
export async function fetchBusinessUnitPeople(
  unitId: string
): Promise<BusinessUnitPeople> {
  const response = await apiService.fetchBusinessUnitPeople(unitId);
  return response;
}

// Fetch business unit reporting matrix
export async function fetchBusinessUnitReportingMatrix(
  unitId: string
): Promise<BusinessUnitReportingMatrix> {
  const response = await apiService.fetchBusinessUnitReportingMatrix(unitId);
  return response;
}

// Delete a regulatory scope
export async function deleteRegulatoryScope(unitId: string): Promise<void> {
  await apiService.deleteRegulatoryScope(unitId);
}

// Update a regulatory scope
export interface UpdateRegulatoryScope {
  name: string;
  description: string;
  keywords: string[];
  regulators: string[];
}

export interface UpdateRegulatoryResponse {
  message: string;
  unit: RegulatoryScope;
}

export async function updateRegulatoryScope(
  unitId: string,
  data: UpdateRegulatoryScope
): Promise<UpdateRegulatoryResponse> {
  const response =
    await apiService.updateRegulatoryScope<UpdateRegulatoryResponse>(
      unitId,
      data
    );
  return response;
}

// Add a new department to the business unit
export interface AddDepartmentRequest {
  department_name: string;
  department_description?: string;
  topics?: string[];
  hod?: string; // HOD user ID
  auto_assign?: string[]; // Auto assign people IDs
}

export interface AddDepartmentResponse {
  message: string;
  department: BuDepartment;
}

export async function addDepartment(
  unitId: string,
  data: AddDepartmentRequest
): Promise<AddDepartmentResponse> {
  const response = await apiService.addDepartment<AddDepartmentResponse>(
    unitId,
    data
  );
  return response;
}

// Update an existing department in the business unit
export interface UpdateDepartmentRequest {
  department_name: string;
  department_description?: string;
  topics?: string[];
  hod?: string; // HOD user ID
  auto_assign?: string[]; // Auto assign people IDs
}

export interface UpdateDepartmentResponse {
  message: string;
  department: BuDepartment;
}

export async function updateDepartment(
  unitId: string,
  departmentId: string,
  data: UpdateDepartmentRequest
): Promise<UpdateDepartmentResponse> {
  const response = await apiService.updateDepartment<UpdateDepartmentResponse>(
    unitId,
    departmentId,
    data
  );
  return response;
}

// Delete an existing department in the business unit
export async function deleteDepartment(
  unitId: string,
  departmentId: string
): Promise<void> {
  await apiService.deleteDepartment(unitId, departmentId);
}

// Add a new topic to the business unit
export interface AddTopicRequest {
  topic_name: string;
  department_ids: string[];
  added_by?: string; // Optional user ID
}

export interface AddTopicResponse {
  message: string;
  topic: Topic;
}

export async function addTopic(
  unitId: string,
  data: AddTopicRequest
): Promise<AddTopicResponse> {
  const response = await apiService.addTopic<AddTopicResponse>(unitId, data);
  return response;
}

// Update an existing topic in the business unit
export interface UpdateTopicRequest {
  topic_name: string;
  department_ids: string[];
}

export interface UpdateTopicResponse {
  message: string;
  topic: Topic;
}

export async function updateTopic(
  unitId: string,
  topicId: string,
  data: UpdateTopicRequest
): Promise<UpdateTopicResponse> {
  const response = await apiService.updateTopic<UpdateTopicResponse>(
    unitId,
    topicId,
    data
  );
  return response;
}

// Delete an existing topic in the business unit
export async function deleteTopic(
  unitId: string,
  topicId: string
): Promise<void> {
  await apiService.deleteTopic(unitId, topicId);
}

// Add a new person to the business unit
export interface AddPersonRequest {
  name: string;
  email: string;
  role: string;
  department_id: string;
}

export interface AddPersonResponse {
  message: string;
  user: BuPerson;
}

export async function addPerson(
  unitId: string,
  data: AddPersonRequest
): Promise<AddPersonResponse> {
  const response = await apiService.addPerson<AddPersonResponse>(unitId, data);
  return response;
}

// Update an existing person in the business unit
export interface UpdatePersonRequest {
  name: string;
  email: string;
  role: string;
  department_id: string;
}

export interface UpdatePersonResponse {
  message: string;
  user: BuPerson;
}

export async function updatePerson(
  unitId: string,
  personId: string,
  data: UpdatePersonRequest
): Promise<UpdatePersonResponse> {
  const response = await apiService.updatePerson<UpdatePersonResponse>(
    unitId,
    personId,
    data
  );
  return response;
}

// Delete a person from the business unit
export async function deletePerson(
  unitId: string,
  personId: string
): Promise<void> {
  await apiService.deletePerson(unitId, personId);
}

// Add a new reporting relationship to the business unit
export interface AddReportingRelationRequest {
  reporting_manager_id: string;
  reportee_id: string;
}

export interface AddReportingRelationResponse {
  message: string;
  relationship: BuReportingMatrix;
}

export async function addReportingRelation(
  unitId: string,
  data: AddReportingRelationRequest
): Promise<AddReportingRelationResponse> {
  const response =
    await apiService.addReportingRelation<AddReportingRelationResponse>(
      unitId,
      data
    );
  return response;
}

// Update an existing reporting relationship
export interface UpdateReportingRelationRequest {
  reporting_manager_id: string;
  reportee_id: string;
}

export interface UpdateReportingRelationResponse {
  message: string;
  relationship: BuReportingMatrix;
}

export async function updateReportingRelation(
  unitId: string,
  relationId: string,
  data: UpdateReportingRelationRequest
): Promise<UpdateReportingRelationResponse> {
  const response =
    await apiService.updateReportingRelation<UpdateReportingRelationResponse>(
      unitId,
      relationId,
      data
    );
  return response;
}

// Delete a reporting relationship
export async function deleteReportingRelation(
  unitId: string,
  relationId: string
): Promise<void> {
  await apiService.deleteReportingRelation(unitId, relationId);
}

// Fetch all available roles
export async function fetchRoles(): Promise<RolesResponse> {
  const response = await apiService.fetchRoles();
  return response;
}

// Fetch business unit departments (as a simple list)
export async function fetchDepartmentList(
  unitId: string
): Promise<DepartmentListResponse> {
  // Assuming list=true fetches the simplified list format
  const response = await apiService.fetchBusinessUnitDepartments(unitId, true);
  // Adapt the response if the structure is different than DepartmentListResponse
  // For now, we assume it matches or can be adapted here.
  // If the API returns BusinessUnitDepartments, we need to map it.
  if (response && Array.isArray(response.departments)) {
    return {
      departments: response.departments.map((dept: BuDepartment) => ({
        // Added type assertion
        id: dept.department_id,
        name: dept.department_name,
      })),
    };
  }
  // Handle cases where the response might not be as expected
  console.warn(
    "Unexpected response format from fetchBusinessUnitDepartments(list=true):",
    response
  );
  return { departments: [] }; // Return empty list if format is wrong
}

// Add a step to the compliance workflow
export async function addComplianceWorkflowStep(
  unitId: string,
  data: AddWorkflowStepRequest
): Promise<ComplianceWorkflowResponse> {
  const response =
    await apiService.addComplianceWorkflowStep<ComplianceWorkflowResponse>(
      unitId,
      data
    );
  return response;
}

// Fetch business unit compliance workflow
export async function fetchBusinessUnitComplianceWorkflow(
  unitId: string
): Promise<ComplianceWorkflowResponse> {
  const response = await apiService.fetchBusinessUnitComplianceWorkflow(unitId);
  return response;
}

// Delete a compliance workflow
export async function deleteComplianceWorkflow(unitId: string): Promise<void> {
  await apiService.deleteComplianceWorkflow(unitId);
}

// Delete a compliance workflow step
export async function deleteComplianceWorkflowStep(
  unitId: string,
  stepId: string
): Promise<void> {
  await apiService.deleteComplianceWorkflowStep(unitId, stepId);
}

// Interface for updating a workflow step (Request)
export interface UpdateWorkflowStepRequest {
  step_title: string;
  step_description?: string;
  responsible_roles: string[]; // Array of role IDs
  responsible_departments: string[]; // Array of department IDs
  estimated_time: number;
}

// Update a specific workflow step
export async function updateComplianceWorkflowStep(
  unitId: string,
  stepId: string,
  data: UpdateWorkflowStepRequest
): Promise<ComplianceWorkflowResponse> {
  const response =
    await apiService.updateComplianceWorkflowStep<ComplianceWorkflowResponse>(
      unitId,
      stepId,
      data
    );
  return response;
}

// Interface for reordering workflow steps
export interface ReorderWorkflowStepsRequest {
  step_ids: string[];
}

// Reorder workflow steps
export async function reorderComplianceWorkflowSteps(
  unitId: string,
  data: ReorderWorkflowStepsRequest
): Promise<ComplianceWorkflowResponse> {
  const response =
    await apiService.reorderComplianceWorkflowSteps<ComplianceWorkflowResponse>(
      unitId,
      data
    );
  return response;
}

// Add a step to the task workflow
export async function addTaskWorkflowStep(
  unitId: string,
  data: AddTaskWorkflowStepRequest
): Promise<TaskWorkflowResponse> {
  const response = await apiService.addTaskWorkflowStep<TaskWorkflowResponse>(
    unitId,
    data
  );
  return response;
}

// Fetch business unit task workflow
export async function fetchBusinessUnitTaskWorkflow(
  unitId: string
): Promise<TaskWorkflowResponse> {
  const response = await apiService.fetchBusinessUnitTaskWorkflow(unitId);
  return response;
}

// Delete a task workflow
export async function deleteTaskWorkflow(unitId: string): Promise<void> {
  await apiService.deleteTaskWorkflow(unitId);
}

// Delete a task workflow step
export async function deleteTaskWorkflowStep(
  unitId: string,
  stepId: string
): Promise<void> {
  await apiService.deleteTaskWorkflowStep(unitId, stepId);
}

// Interface for updating a workflow step (Request)
export interface UpdateTaskWorkflowStepRequest {
  step_title: string;
  step_description?: string;
  step_ai_review: boolean;
  step_type: "maker" | "checker" | "senior_checker" | "final_signoff";
  estimated_time: number;
  step_manner_of_review: "manual" | "automated";
  step_instructions_for_review: string;
  step_instructions_for_escalation: string;
  step_template_file: File | null;
}

// Update a specific workflow step
export async function updateTaskWorkflowStep(
  unitId: string,
  stepId: string,
  data: UpdateTaskWorkflowStepRequest
): Promise<TaskWorkflowResponse> {
  const response =
    await apiService.updateTaskWorkflowStep<TaskWorkflowResponse>(
      unitId,
      stepId,
      data
    );
  return response;
}

// Reorder workflow steps
export async function reorderTaskWorkflowSteps(
  unitId: string,
  data: ReorderWorkflowStepsRequest
): Promise<TaskWorkflowResponse> {
  const response =
    await apiService.reorderTaskWorkflowSteps<TaskWorkflowResponse>(
      unitId,
      data
    );
  return response;
}

export async function getRiskGrading(
  unitId: string
): Promise<RiskGradingResponse> {
  const response = await apiService.getRiskGrading(unitId);
  return response;
}

export async function editRiskGrading(
  unitId: string,
  request: EditRiskGradingRequest
): Promise<any> {
  const response = await apiService.editRiskGrading(unitId, request);
  return response;
}
