const API_BASE = import.meta.env.VITE_API_URL || '/api';

const apiFetch = (url, options = {}) => {
  const token = localStorage.getItem('token');
  return fetch(`${API_BASE}/admin-settings${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  }).then(async (res) => {
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  });
};

export const adminSettingsApi = {
  // Full settings
  getAll: () => apiFetch('/'),

  // Feature 37 (1 Dec 2026): the company's own mailboxes (Company Admin; passwords never come back)
  getSmtp: () => apiFetch('/smtp'),
  addSmtp: (body) => apiFetch('/smtp', { method: 'POST', body: JSON.stringify(body) }),
  updateSmtp: (id, body) => apiFetch(`/smtp/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSmtp: (id) => apiFetch(`/smtp/${id}`, { method: 'DELETE' }),

  // Feature 37: the company's own integrations (lead sources + WhatsApp), one source saved at a time
  getIntegrations: () => apiFetch('/integrations'),
  getIntegrationHealth: () => apiFetch('/integrations/health'), // feature 50
  saveIntegration: (channel, body) => apiFetch(`/integrations/${channel}`, { method: 'PUT', body: JSON.stringify(body) }),
  revealIntegrationKey: (key, account) => apiFetch(`/integrations/reveal?key=${encodeURIComponent(key)}${account ? `&account=${encodeURIComponent(account)}` : ''}`),

  // Lead Stages
  addLeadStage: (body) => apiFetch('/lead-stages', { method: 'POST', body: JSON.stringify(body) }),
  updateLeadStage: (id, body) => apiFetch(`/lead-stages/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteLeadStage: (id) => apiFetch(`/lead-stages/${id}`, { method: 'DELETE' }),

  // Lead Sources
  addLeadSource: (body) => apiFetch('/lead-sources', { method: 'POST', body: JSON.stringify(body) }),
  updateLeadSource: (id, body) => apiFetch(`/lead-sources/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteLeadSource: (id) => apiFetch(`/lead-sources/${id}`, { method: 'DELETE' }),

  // Business Types
  addBusinessType: (body) => apiFetch('/business-types', { method: 'POST', body: JSON.stringify(body) }),
  updateBusinessType: (id, body) => apiFetch(`/business-types/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteBusinessType: (id) => apiFetch(`/business-types/${id}`, { method: 'DELETE' }),

  // Document Types
  addDocumentType: (body) => apiFetch('/document-types', { method: 'POST', body: JSON.stringify(body) }),
  updateDocumentType: (id, body) => apiFetch(`/document-types/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDocumentType: (id) => apiFetch(`/document-types/${id}`, { method: 'DELETE' }),

  // Lead Reject Reasons
  addLeadRejectReason: (body) => apiFetch('/lead-reject-reasons', { method: 'POST', body: JSON.stringify(body) }),
  updateLeadRejectReason: (id, body) => apiFetch(`/lead-reject-reasons/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteLeadRejectReason: (id) => apiFetch(`/lead-reject-reasons/${id}`, { method: 'DELETE' }),

  // Terms & Conditions / Additional Charges / Quotation Notes / Quotation
  // Number Setting are per-company now — proposed by a Sales Head and approved
  // by a Company Admin via leadSettingRequestApi, not edited here.

  // Dispatch Checklist
  addDispatchChecklistItem: (body) => apiFetch('/dispatch-checklist', { method: 'POST', body: JSON.stringify(body) }),
  updateDispatchChecklistItem: (id, body) => apiFetch(`/dispatch-checklist/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDispatchChecklistItem: (id) => apiFetch(`/dispatch-checklist/${id}`, { method: 'DELETE' }),

  // Sales Checklist (Deal Won commitments)
  addSalesChecklistItem: (body) => apiFetch('/sales-checklist', { method: 'POST', body: JSON.stringify(body) }),
  updateSalesChecklistItem: (id, body) => apiFetch(`/sales-checklist/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSalesChecklistItem: (id) => apiFetch(`/sales-checklist/${id}`, { method: 'DELETE' }),

  // HRMS: Upload Document Settings
  addHrmsDocumentType: (body) => apiFetch('/hrms-document-types', { method: 'POST', body: JSON.stringify(body) }),
  updateHrmsDocumentType: (id, body) => apiFetch(`/hrms-document-types/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteHrmsDocumentType: (id) => apiFetch(`/hrms-document-types/${id}`, { method: 'DELETE' }),

  // HRMS: Role Setting
  getRoles: () => apiFetch('/roles'),
  addRole: (body) => apiFetch('/roles', { method: 'POST', body: JSON.stringify(body) }),
  updateRole: (id, body) => apiFetch(`/roles/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteRole: (id) => apiFetch(`/roles/${id}`, { method: 'DELETE' }),
};
