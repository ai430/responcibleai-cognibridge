const API_BASE = window.location.port === '4000' ? window.location.origin : 'http://localhost:4000';
const SESSION_KEY = 'cognibridge_session';
const SAMPLE_CREDENTIALS = {
  PAN: 'AFQCN3500E',
  password: 'Abcd1234$',
  officerId: 'officer@gov.in',
  officerPassword: 'Abcd1234$',
};
const PORTAL_CONFIG = {
  sws: {
    portalLabel: 'SWS Portal',
    sourceSystem: 'SWS',
    serviceLabel: 'Change in Registered Address',
    fieldName: 'address',
    fieldLabel: '',
    fieldPlaceholder: '',
    loginModes: ['PAN', 'OFFICER'],
    captchaForOfficer: true,
    showOfficerApproval: true,
    officerId: 'officer@gov.in',
  },
  factories: {
    portalLabel: 'Factories Department Portal',
    sourceSystem: 'Factories',
    serviceLabel: 'Change in Authorised Signatory',
    fieldName: 'authorised_signatory',
    fieldLabel: '',
    fieldPlaceholder: '',
    loginModes: ['PAN', 'OFFICER'],
    captchaForOfficer: false,
    showOfficerApproval: true,
    officerId: 'officer_fac@gov.in',
  },
  shop: {
    portalLabel: 'Shop Establishment Portal',
    sourceSystem: 'ShopEstablishment',
    serviceLabel: 'Change in Registered Address',
    fieldName: 'address',
    fieldLabel: '',
    fieldPlaceholder: 'Enter the new registered address',
    loginModes: ['PAN', 'OFFICER'],
    captchaForOfficer: false,
    showOfficerApproval: true,
    officerId: 'officer_se@gov.in',
  },
};

function formatTimestamp(value) {
  if (!value) return 'Not Required';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not Required' : date.toLocaleString();
}

function normalizeSourceLabel(source) {
  if (!source) return 'Not Required';
  if (source === 'InteropReconcile' || source === 'Reconciliation Engine' || source === 'Interop') {
    return 'Reconciliation Engine';
  }
  return source;
}

function formatValue(value) {
  if (value === null || value === undefined || value === '') {
    return 'Not Required';
  }
  return String(value);
}

function statusLabel(status) {
  const map = {
    received: { label: 'Received', className: 'status-received' },
    applied: { label: 'Applied', className: 'status-applied' },
    propagated: { label: 'Propagated', className: 'status-applied' },
    pending_approval: { label: 'Pending Approval', className: 'status-pending_approval' },
    approved: { label: 'Approved', className: 'status-approved' },
    conflict_detected: { label: 'Conflict Detected', className: 'status-conflict_detected' },
    conflict: { label: 'Conflict', className: 'status-conflict' },
    resolved: { label: 'Resolved', className: 'status-resolved' },
    failed: { label: 'Failed', className: 'status-failed' },
    retried: { label: 'Retried', className: 'status-retried' },
    skipped: { label: 'Skipped', className: 'status-skipped' },
    rejected: { label: 'Rejected', className: 'status-failed' },
  };
  return map[status] || { label: status || 'Unknown', className: 'status-not-required' };
}

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function validateCaptcha(expected, input) {
  return expected && input && expected.toLowerCase() === input.toLowerCase();
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let result;
  try {
    result = JSON.parse(text);
  } catch (e) {
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${text.substring(0, 100)}...`);
    }
    throw new Error(`Invalid JSON response: ${text.substring(0, 50)}...`);
  }
  if (!response.ok) {
    throw new Error(result.error || `HTTP ${response.status}`);
  }
  return result;
}

async function fetchUpdate(payload) {
  return requestJson(`${API_BASE}/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function fetchEntity(ubid) {
  return requestJson(`${API_BASE}/entity/${encodeURIComponent(ubid)}`);
}

async function fetchAudit(ubid) {
  return requestJson(`${API_BASE}/audit/${encodeURIComponent(ubid)}`);
}

async function fetchTrace(requestId) {
  return requestJson(`${API_BASE}/trace/${encodeURIComponent(requestId)}`);
}

async function fetchRetry(requestId) {
  return requestJson(`${API_BASE}/retry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId }),
  });
}

async function fetchReject(requestId) {
  return requestJson(`${API_BASE}/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId }),
  });
}

async function fetchApprove(requestId) {
  return requestJson(`${API_BASE}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId }),
  });
}

async function fetchReconcile(ubid) {
  return requestJson(`${API_BASE}/reconcile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ubid }),
  });
}

export {
  API_BASE,
  PORTAL_CONFIG,
  SAMPLE_CREDENTIALS,
  getSession,
  saveSession,
  clearSession,
  validateCaptcha,
  formatTimestamp,
  normalizeSourceLabel,
  formatValue,
  statusLabel,
  fetchUpdate,
  fetchEntity,
  fetchAudit,
  fetchTrace,
  fetchRetry,
  fetchReconcile,
  fetchReject,
  fetchApprove,
};
