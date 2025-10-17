export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

// API Endpoints
export const API_ENDPOINTS = {
  login: `${API_BASE_URL}/login`,
  logout: `${API_BASE_URL}/logout`,
  dashboard: `${API_BASE_URL}/dashboard`,
  regulators: `${API_BASE_URL}/regulators`,
  roles: `${API_BASE_URL}/roles`,
  orgConfig: `${API_BASE_URL}/org-config`,
  communications: `${API_BASE_URL}/communications`,
  tasks: `${API_BASE_URL}/tasks`,
  reportings: `${API_BASE_URL}/reporting`,
  disclosures: `${API_BASE_URL}/disclosures`,
  artifacts: `${API_BASE_URL}/artifacts`,
  audits: `${API_BASE_URL}/audits`,
  controls: `${API_BASE_URL}/controls`,
  policies: `${API_BASE_URL}/policies`,
  risks: `${API_BASE_URL}/risks`,
  upload: `${API_BASE_URL}/circular`,
  audit_logs: `${API_BASE_URL}/audit-logs`,
  comments: `${API_BASE_URL}/comments`,
  signup: `${API_BASE_URL}/signup`,
  questions: `${API_BASE_URL}/questions`,
};

export const ROLES = [
  {
    role_id: "user",
    role_name: "User",
  },
  {
    role_id: "admin",
    role_name: "Access Manager",
  },
  {
    role_id: "approver",
    role_name: "Approver",
  },
  {
    role_id: "function_head",
    role_name: "Function Head",
  },
  {
    role_id: "auditor",
    role_name: "Auditor",
  },
  {
    role_id: "compliance_officer",
    role_name: "Compliance Officer",
  },
  {
    role_id: "maker",
    role_name: "Maker",
  },
];
