/**
 * Shared Module Permissions catalogue + defaults.
 *
 * Single source of truth for which ERP/HRMS modules exist, which module(s)
 * are assignable per role, and what a sensible default permission set looks
 * like for a role. Used by both Company Admin's "Roles & Permissions" page
 * (RolePermissionManagement.jsx) and HR-Admin's "Add Employee" page
 * (AddUser.tsx) so Department Head users get identical, working permissions
 * no matter which page creates them.
 */

export const MODULES = [
  {
    name: 'superAdmin',
    label: 'Superadmin',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'orders', label: 'Orders' },
      { key: 'production', label: 'Production' },
      { key: 'dispatches', label: 'Dispatches' },
      { key: 'sales', label: 'Sales' },
      { key: 'accounts', label: 'Accounts' },
      { key: 'inventory', label: 'Inventory' },
      { key: 'customers', label: 'Customers' },
      { key: 'companies', label: 'Companies' },
      { key: 'rolePermissions', label: 'Role Permissions' },
      { key: 'userManagement', label: 'User Management' },
      { key: 'setting', label: 'Settings' },
      { key: 'lms', label: 'LMS' }
    ]
  },
  {
    name: 'sales',
    label: 'Sales',
    features: [
      { key: 'orders', label: 'My Orders' },
      { key: 'leads', label: 'Leads' },
      { key: 'paymentRequests', label: 'Payment Requests' },
      { key: 'myCustomers', label: 'My Customers' },
      { key: 'myDeliveries', label: 'My Dispatches' },
      { key: 'myInvoices', label: 'My Payments' },
      { key: 'returns', label: 'Returns' },
      { key: 'damages', label: 'Damages' },
      // Feature 12 (2026-11-14): the order tracker, view-only for Sales Head by default.
      { key: 'orderTracking', label: 'Order Tracking' },
      // Feature 47 slice 2 (2026-12-09): the Sales Funnel page (report + dashboard). Heads by default, view only.
      { key: 'salesFunnel', label: 'Sales Funnel (report + dashboard)' },
      // F27 (2026-12-24): Marketing Content (the library's approved files, sent to a buyer). Every Sales role by default.
      { key: 'marketingContent', label: 'Marketing Content (send approved files)' },
      { key: 'lms', label: 'LMS' },
      // Feature 33 (2026-11-25): the switch for the Task Management page (feature 25).
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' },
    ]
  },
  {
    name: 'dispatches',
    label: 'Dispatches',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'deliveryChallan', label: 'Delivery Challan' },
      { key: 'packagingQueue', label: 'Packaging Queue' },
      { key: 'packagingJobs', label: 'Packaging Jobs' },
      { key: 'dispatchPlanning', label: 'Dispatch Planning' },
      { key: 'activeDispatches', label: 'Active Dispatches' },
      { key: 'dispatchHistory', label: 'History' },
      { key: 'vendorPickups', label: 'Vendor Pickups' },
      { key: 'expenses', label: 'Expenses' },
      { key: 'lms', label: 'LMS' },
      // Feature 33 (2026-11-25): the switch for the Task Management page (feature 25).
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' },
    ]
  },
  {
    name: 'production',
    label: 'Production',
    features: [
      { key: 'orders', label: 'Orders' },
      { key: 'workPlanning', label: 'Work Planning' },
      { key: 'processQc', label: 'Process & QC' },
      { key: 'manpower', label: 'Manpower' },
      { key: 'expenses', label: 'Expenses' },
      { key: 'lms', label: 'LMS' },
      // Feature 33 (2026-11-25): the switch for the Task Management page (feature 25).
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' },
    ]
  },
  {
    name: 'packing',
    label: 'Packing',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'packingSheet', label: 'Packing Sheet' },
      { key: 'packingHistory', label: 'History' },
      { key: 'expenses', label: 'Expenses' },
      { key: 'lms', label: 'LMS' },
      // Feature 33 (2026-11-25): the switch for the Task Management page (feature 25).
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' },
    ]
  },
  {
    name: 'accounts',
    label: 'Accounts',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'chartOfAccounts', label: 'Chart of Accounts' },
      { key: 'sales', label: 'Sales' },
      // Purchase separated from Accounts (2026-11-16, docs/purchase-separation): the
      // buying work is its own 'purchase' module below; Accounts keeps the money side.
      { key: 'vendorPayments', label: 'Vendor Payments (bills, payments, ageing, refunds)' },
      { key: 'tenderExpenses', label: 'Tender Expenses' },
      // Security row 7, A2 / A4 (3 Dec 2026): the Accounts → Expenses page (company expenses + paying employees'
      // approved expense claims) needs this switch, and the server now checks it. It was missing here, so HR couldn't give it.
      { key: 'expenses', label: 'Expenses (company expenses, pay employee claims)' },
      { key: 'gstAndTds', label: 'GST & TDS' },
      { key: 'damageAndExpiry', label: 'Damage & Expiry' },
      { key: 'salesmanSettlement', label: 'Salesman Settlement' },
      { key: 'bankAndCash', label: 'Bank & Cash' },
      { key: 'interUnit', label: 'Inter-Unit' },
      { key: 'reports', label: 'Reports' },
      { key: 'settings', label: 'Settings' },
      { key: 'lms', label: 'LMS' },
      // Feature 33 (2026-11-25): the switch for the Task Management page (feature 25).
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' },
    ]
  },
  // Purchase separated from Accounts (2026-11-16, docs/purchase-separation/01-logic.md):
  // the buying side, for the Accounts roles. Vendor bills / payments stay in Accounts.
  {
    name: 'purchase',
    label: 'Purchase',
    features: [
      { key: 'purchases', label: 'Purchases (vendors, requests, quotations, POs, outsource, inventory, reports)' },
      { key: 'purchaseExpenses', label: 'Purchase Expenses' },
      // procurement-v2 (2026-10-08): who may edit the PO charge / payment-term templates.
      { key: 'purchaseSettings', label: 'Purchase Settings (PO templates)' },
      // procurement-v2 gap 17 (2026-10-10): the purchase audit log and each PO's History.
      { key: 'purchaseAuditLog', label: 'Purchase Audit Log' },
      // The head's powers: the whole team on the Purchase Dashboard, editing anyone's
      // Purchase Expenses, the "purchase request for approval" bell.
      { key: 'purchaseHead', label: 'Purchase Head (team view, approvals)' },
    ]
  },
  {
    name: 'hrms',
    label: 'HRMS / Company Admin',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'employeeManagement', label: 'Employee Management' },
      { key: 'myCompany', label: 'My Company' },
      { key: 'pricingValue', label: 'Pricing Value' },
      { key: 'operatingUnits', label: 'Operating Units' },
      { key: 'departments', label: 'Departments' },
      { key: 'designations', label: 'Designations' },
      { key: 'rolePermissions', label: 'Roles & Permissions' },
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' }
    ]
  },
  {
    name: 'rnd',
    label: 'Research & Development',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'inventory', label: 'Inventory' },
      { key: 'productMaster', label: 'Product Master' },
      { key: 'motorMaster', label: 'Motor Master' },
      { key: 'plantMaster', label: 'Plant Master' },
      { key: 'designApproval', label: 'Approval (Design, BOM, QC List, Release)' },
      { key: 'bomManagement', label: 'BOM Management' },
      { key: 'toolProcess', label: 'Tool & Process' },
      { key: 'prototype', label: 'Prototype Testing (inside Approval)' },
      { key: 'changeManagement', label: 'Change Management' },
      // Replaces the old single 'qualityParameters' feature — client asked
      // for the sidebar split three ways (see
      // server/docs/qc-module-restructure-client-request.md). Each becomes
      // its own reusable-checklist module, one at a time.
      { key: 'qcInventory', label: 'Inventory QC' },
      { key: 'qcProductMaster', label: 'Product Master QC' },
      { key: 'qcMotorMaster', label: 'Motor Master QC' },
      // New independent modules (2026-09-14) — Inventory QC page's own
      // Child Part / Sub Child Part tabs, decoupled from qcProductMaster
      // (see server/docs/qc-module-restructure-client-request.md's follow-on).
      { key: 'qcChildPart', label: 'Child Part QC' },
      { key: 'qcSubChildPart', label: 'Sub Child Part QC' },
      { key: 'documentation', label: 'Documentation' },
      { key: 'expenses', label: 'Expenses' },
      { key: 'lms', label: 'LMS' },
      // Feature 33 (2026-11-25): the switch for the Task Management page (feature 25).
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' },
    ]
  },
  {
    name: 'complaints',
    label: 'Complaint Management',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'supportManagement', label: 'Support Management' },
      { key: 'technicians', label: 'Technicians' },
      { key: 'customerRecords', label: 'Customer Records' },
      { key: 'dealVerifications', label: 'Deal Verifications' },
      // Feature 12 (2026-11-14): where a customer's order is, and enquiry notes.
      { key: 'orderTracking', label: 'Order Tracking' },
      { key: 'deliveryConfirmation', label: 'Delivery Confirmation' },
      { key: 'installationSchedule', label: 'Installation Schedule' },
      { key: 'feedbackRatings', label: 'Feedback & Ratings' },
      { key: 'expenses', label: 'Expenses' },
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' }, // feature 46
    ]
  },
  {
    name: 'settings',
    label: 'Settings',
    features: [
      { key: 'general', label: 'General Settings' },
      { key: 'users', label: 'User Management' },
      { key: 'system', label: 'System Configuration' },
      { key: 'lms', label: 'LMS' }
    ]
  },
  {
    name: 'Store',
    label: 'Store',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'orders', label: 'Orders' },
      { key: 'inventory', label: 'Inventory' },
      { key: 'purchaseOrders', label: 'Purchase Orders' },
      { key: 'materialTransfers', label: 'Material Transfers' },
      { key: 'outsourceReceive', label: 'Outsource Receive' },
      { key: 'defectiveInventory', label: 'Defective Inventory' },
      { key: 'lms', label: 'LMS' },
      // Feature 33 (2026-11-25): the switch for the Task Management page (feature 25).
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' },
    ]
  },
  {
    name: 'marketing',
    label: 'Marketing',
    features: [
      { key: 'library', label: 'Marketing Library' },
      { key: 'upload', label: 'Library: add files' }, // 25 Dec 2026: was "Upload Content" (the old page); the key stays 'upload'
      { key: 'categories', label: 'Category Management' },
      { key: 'reports', label: 'Reports' },
      { key: 'auditLogs', label: 'Audit Logs' },
      { key: 'notifications', label: 'Notifications' },
      { key: 'expenses', label: 'Marketing Expenses' },
      { key: 'eventFlyer', label: 'Event Flyer' },
      { key: 'salesRequests', label: 'Sales Requests' },
      { key: 'lms', label: 'LMS' },
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' }, // feature 46
      { key: 'salesFunnel', label: 'Sales Funnel (report + dashboard)' }, // feature 47 slice 2
      { key: 'campaigns', label: 'Campaigns (register, spend, results)' }, // feature 47 slice 3
      { key: 'agencies', label: 'Agencies (scope, delivery, exit)' }, // feature 62
    ]
  },
  {
    name: 'mis',
    label: 'MIS Admin',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'salesReport', label: 'Sales Reports' },
      { key: 'financeReport', label: 'Finance Reports' },
      { key: 'productionReport', label: 'Production Summary' },
      { key: 'inventoryReport', label: 'Inventory Reports' },
      { key: 'complaintReport', label: 'Complaint & Service' },
      { key: 'hrmsReport', label: 'HRMS Report' },
      { key: 'qualityReport', label: 'Quality Reports' },
    ]
  },
  {
    name: 'quality-control',
    label: 'Quality Control',
    features: [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'qcJobs', label: 'QC Jobs' },
      { key: 'qcInspection', label: 'QC Inspection' },
      { key: 'qcInward', label: 'QC Inward' },
      { key: 'lms', label: 'LMS' },
      // Feature 33 (2026-11-25): the switch for the Task Management page (feature 25).
      { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' },
    ]
  }
];

// Which MODULES entries are relevant/assignable for each role.
// Keeps "Module Permissions" scoped to only what that role actually uses -
// e.g. nobody outside Superadmin can ever be granted the Superadmin module
// because 'Superadmin' never appears as a value here for any other role.
export const ROLE_MODULE_MAP = {
  'Superadmin': ['superAdmin', 'settings'],
  'HR-Admin': ['hrms'],
  'Company Admin': ['hrms'],
  'Manager': ['hrms'],
  'Production Head': ['production'],
  'Packing Head': ['packing'],
  'Dispatch Head': ['dispatches'],
  'Dispatch Employee': ['dispatches'],
  'Sales Head': ['sales'],
  'Accounts Head': ['accounts', 'purchase'],
  'Research & Development Head': ['rnd'],
  'Complaint Management Head': ['complaints'],
  // Store also gets 'rnd' here (view-only, on Product Master + BOM
  // Management — see getDefaultModulesForRole below) so those checkboxes
  // are actually visible/editable on this page for a Store role: Store's own
  // Inventory page reads Product Master and Sub Child Part Inventory
  // (the latter lives under BOM Management's endpoints) read-only.
  'Store Head': ['Store', 'rnd'],
  'QC Head': ['quality-control'],
  'Marketing Head': ['marketing'],
  'MIS Admin': ['mis'],
  // Employee-tier department roles — same real module as their Head
  // counterpart, so their Module Permissions actually match the Sidebar.
  'Sales Employee': ['sales'],
  'Production Employee': ['production'],
  'Account Employee': ['accounts', 'purchase'],
  'Research Development Employee': ['rnd'],
  'Complaint Management Employee': ['complaints'],
  'Store Employee': ['Store', 'rnd'],
  'QC Employee': ['quality-control'],
  'Marketing Employee': ['marketing'],
};

export const PERMISSION_ACTIONS = ['view', 'add', 'edit', 'delete'];

// HR permissions each role's menu requires beyond the shared 'hrms' list above
// (2026-11-11). Listed per role, so a role only sees what its menu has. Keep the
// same as the server's services/hrPermissionBackfill.js; suite hrperms checks it.
export const HRMS_ROLE_FEATURES = {
  'HR-Admin': [
    { key: 'companies', label: 'Companies' },
    { key: 'branches', label: 'Branches' },
    { key: 'leaveRequests', label: 'Leave Requests' },
    { key: 'leaveTypes', label: 'Leave Types & Rules' },
    { key: 'attendanceRecord', label: 'Attendance Record & Device' },
    { key: 'attendanceRequests', label: 'Attendance Requests' },
    { key: 'salaryStructure', label: 'Salary Structure' },
    { key: 'payrollRun', label: 'Payroll Run' },
    { key: 'payslips', label: 'Payslips' },
    { key: 'statutoryReport', label: 'Statutory Reports' },
    { key: 'jobOpenings', label: 'Job Openings' },
    { key: 'candidates', label: 'Candidates' },
    { key: 'interviewPipeline', label: 'Interview Pipeline' },
    { key: 'trainees', label: 'Trainees' },
    { key: 'trainingModules', label: 'Training Modules' },
    { key: 'questionBank', label: 'Question Bank' },
    { key: 'manpowerScore', label: 'Employee Performance' },
    { key: 'kra', label: 'KRA' }, // feature 25 (2026-11-23)
    // Security re-check M5 (27 Nov 2026): these pages had no switch. Same list on the server
    // (services/hrPermissionBackfill.js HR_ADMIN_FEATURES); existing HR got them fully on, once.
    { key: 'holidays', label: 'Holidays' },
    { key: 'hrPolicy', label: 'HR Policy (and attendance policy)' },
    { key: 'hrExpenses', label: 'HR Expenses' },
  ],
  Manager: [
    { key: 'teamMembers', label: 'Team Members' },
    { key: 'teamAttendance', label: 'Team Attendance' },
    { key: 'leaveRequests', label: 'Leave Requests' },
    { key: 'attendanceCorrections', label: 'Attendance Corrections' },
    { key: 'overtimeRequests', label: 'Overtime Requests' },
    { key: 'expenseRequests', label: 'Expense / Reimbursement' },
    { key: 'travelRequests', label: 'Travel Requests' },
    { key: 'profileRequests', label: 'Profile Update Requests' },
    { key: 'interviewFeedback', label: 'Interview Feedback' },
    { key: 'taskManagement', label: 'Task Management (give and review KRA tasks)' }, // feature 33
  ],
};

// A Manager runs a team, not the company, so they don't get the shared HR list.
const ROLES_WITHOUT_SHARED_HRMS = ['Manager'];

const TASK_MANAGEMENT_LABEL = 'Task Management (give and review KRA tasks)';

// ── Feature 34 (26 Nov 2026): custom roles ───────────────────────────────────────────────
// A custom role is a cut-down version of one built-in role (its base role): the person's real role
// is the base role; their switches never go beyond the custom role's `allowed` list (the server
// trims too: server/services/access/customRoles.js, which has the same base-role list).
export const CUSTOM_BASE_ROLES = [
  'Sales Head', 'Production Head', 'Dispatch Head', 'Accounts Head', 'Research & Development Head',
  'Complaint Management Head', 'Store Head', 'QC Head', 'Marketing Head',
  'Sales Employee', 'Production Employee', 'Dispatch Employee', 'Account Employee', 'Research Development Employee',
  'Complaint Management Employee', 'Store Employee', 'QC Employee', 'Marketing Employee',
  'Manager', 'Employee',
];
export const isHeadBaseRole = (role) => /Head$/.test(role || '');
/** The role a person shows as: their custom role's name, else their role. */
export const roleName = (u) => (u && (u.customRoleName || u.role)) || '';

// Who uses the Task Management page (giving and reviewing tasks); the same roles the
// Sidebar shows it to. Everyone else only has My tasks, which needs no switch (26 Nov 2026).
export const givesTasks = (role) =>
  /Head/.test(role || '') || ['Manager', 'HR-Admin', 'Company Admin', 'Superadmin'].includes(role);

// 26 Nov 2026: what a role may hold of ANOTHER department's module. Store reads R&D's machines (Product
// Master) and sub child parts (BOM Management), view only; the R&D routes check only the switch, so
// anything more would be real R&D powers. The server holds the same list (services/access/roleLimits.js).
export const ROLE_LIMITS = {
  'Store Head': { rnd: { productMaster: ['view'], bomManagement: ['view'] } },
  'Store Employee': { rnd: { productMaster: ['view'], bomManagement: ['view'] } },
};

// The modules, and each module's features, that can be granted to this role.
// An employee role doesn't list the Task Management switch: it would do nothing for them.
// A limited module (ROLE_LIMITS) lists only its pages, each with `allow` (the actions that may be ticked).
export const modulesForRole = (role) => MODULES
  .filter((m) => (ROLE_MODULE_MAP[role] || []).includes(m.name))
  .map((m) => {
    if (m.name !== 'hrms' || !HRMS_ROLE_FEATURES[role]) return m;
    const shared = ROLES_WITHOUT_SHARED_HRMS.includes(role) ? [] : m.features;
    return { ...m, features: [...shared, ...HRMS_ROLE_FEATURES[role]] };
  })
  .map((m) => (givesTasks(role) ? m : { ...m, features: m.features.filter((f) => f.key !== 'taskManagement') }))
  .map((m) => {
    const limit = ROLE_LIMITS[role]?.[m.name];
    if (!limit) return m;
    return {
      ...m,
      features: m.features.filter((f) => limit[f.key])
        .map((f) => ({ ...f, allow: Object.fromEntries(PERMISSION_ACTIONS.map((a) => [a, limit[f.key].includes(a)])) })),
    };
  });

/**
 * Feature 34: the grid for someone on a custom role: its base role's modules and pages, only those the
 * custom role allows, each feature carrying `allow` (which of view / add / edit / delete may be ticked).
 */
export const modulesForCustomRole = (customRole) => {
  if (!customRole?.baseRole) return [];
  const allow = new Map((customRole.allowed || []).map((m) => [m.name, new Map((m.features || []).map((f) => [f.key, f]))]));
  return modulesForRole(customRole.baseRole)
    .map((m) => ({
      ...m,
      features: m.features.filter((f) => allow.get(m.name)?.has(f.key)).map((f) => {
        const a = allow.get(m.name).get(f.key);
        // Within the base role's own limit too (e.g. Store's R&D views).
        return { ...f, allow: Object.fromEntries(PERMISSION_ACTIONS.map((x) => [x, !!a[x] && (!f.allow || !!f.allow[x])])) };
      }),
    }))
    .filter((m) => m.features.length);
};
/** Feature 34: a new person on the custom role starts with everything it allows. */
export const customRoleDefaults = (customRole) => modulesForCustomRole(customRole).map((m) => ({
  name: m.name, dashboard: true,
  features: m.features.map((f) => ({ key: f.key, label: f.label, view: !!f.allow.view, add: !!f.allow.add, edit: !!f.allow.edit, delete: !!f.allow.delete })),
}));

/**
 * Sensible default (view/add/edit/delete) permission set for a role, seeded
 * as soon as that role is selected in a create/edit form.
 */
const roleDefaultModules = (role) => {
  // Helper function to create feature with permissions and label
  const createFeaturePermissions = (moduleName, featureKey, permissions) => ({
    key: featureKey,
    label: (() => {
      const module = MODULES.find(m => m.name === moduleName);
      const feature = module?.features.find(f => f.key === featureKey);
      return feature?.label || featureKey;
    })(),
    ...permissions
  });

  // Least-privilege default for Employee-tier roles: can view and add, not
  // edit/delete. The admin creating them can adjust any toggle before saving.
  // Feature 47 slice 2: pages only heads get by default (decision H); the Company Admin can still tick them for anyone.
  const HEAD_ONLY_FEATURES = ['salesFunnel', 'campaigns'];
  const employeeDefaultFeatures = (moduleName) =>
    (MODULES.find(m => m.name === moduleName)?.features || []).filter(f => !HEAD_ONLY_FEATURES.includes(f.key)).map(f => ({
      key: f.key,
      label: f.label,
      view: true,
      add: true,
      edit: false,
      delete: false
    }));

  // Full-access default for a Head role, reused for the combined
  // Packing-and-Dispatch Head across both its modules.
  const headDefaultFeatures = (moduleName) =>
    (MODULES.find(m => m.name === moduleName)?.features || []).map(f => ({
      key: f.key,
      label: f.label,
      view: true,
      add: true,
      edit: true,
      delete: true
    }));

  switch (role) {
    case 'Superadmin':
      return [
        {
          name: 'superAdmin',
          dashboard: true,
          features: [
            { key: 'dashboard', view: true, add: true, edit: true, delete: true },
            { key: 'orders', view: true, add: true, edit: true, delete: true },
            { key: 'production', view: true, add: true, edit: true, delete: true },
            { key: 'dispatches', view: true, add: true, edit: true, delete: true },
            { key: 'sales', view: true, add: true, edit: true, delete: true },
            { key: 'accounts', view: true, add: true, edit: true, delete: true },
            { key: 'inventory', view: true, add: true, edit: true, delete: true },
            { key: 'customers', view: true, add: true, edit: true, delete: true },
            { key: 'companies', view: true, add: true, edit: true, delete: true },
            { key: 'rolePermissions', view: true, add: true, edit: true, delete: true },
            { key: 'userManagement', view: true, add: true, edit: true, delete: true },
            { key: 'setting', view: true, add: true, edit: true, delete: true },
            { key: 'lms', view: true, add: true, edit: true, delete: true }
          ]
        }
      ];
    case 'Production Head':
      return [
        {
          name: 'production',
          dashboard: true,
          features: [
            createFeaturePermissions('production', 'orders', { view: true, add: true, edit: true, delete: true, alter: true }),
            createFeaturePermissions('production', 'workPlanning', { view: true, add: true, edit: true, delete: true, alter: true }),
            createFeaturePermissions('production', 'processQc', { view: true, add: true, edit: true, delete: true, alter: true }),
            createFeaturePermissions('production', 'manpower', { view: true, add: true, edit: true, delete: true, alter: true }),
            createFeaturePermissions('production', 'expenses', { view: true, add: true, edit: true, delete: true, alter: true }),
            { key: 'lms', label: 'LMS', view: true, add: false, edit: false, delete: false, alter: false }
          ]
        }
      ];
    case 'Sales Head':
      return [
        {
          name: 'sales',
          dashboard: true,
          features: [
            { key: 'orders', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'leads', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'paymentRequests', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'myCustomers', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'myDeliveries', view: true, add: false, edit: false, delete: false, alter: false },
            { key: 'myInvoices', view: true, add: false, edit: false, delete: false, alter: false },
            { key: 'refundReturn', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'orderTracking', view: true, add: false, edit: false, delete: false, alter: false },
            { key: 'salesFunnel', view: true, add: false, edit: false, delete: false, alter: false }, // feature 47 slice 2
            { key: 'marketingContent', view: true, add: false, edit: false, delete: false, alter: false }, // F27
            { key: 'lms', label: 'LMS', view: true, add: false, edit: false, delete: false, alter: false }
          ]
        }
      ];
    case 'Packing Head':
      return [
        {
          name: 'packing',
          dashboard: true,
          features: [
            { key: 'dashboard', view: true, add: true, edit: true, delete: true },
            { key: 'packingSheet', view: true, add: true, edit: true, delete: true },
            { key: 'lms', label: 'LMS', view: true, add: false, edit: false, delete: false }
          ]
        }
      ];
    case 'Dispatch Head':
      return [{ name: 'dispatches', dashboard: true, features: headDefaultFeatures('dispatches') }];
    case 'Dispatch Employee':
      // Expenses is self-service (log your own, backend scopes edit/delete
      // to entries you added) so default it to full CRUD like Dispatch Head,
      // unlike the rest of the module which stays view+add only.
      return [{
        name: 'dispatches',
        dashboard: true,
        features: employeeDefaultFeatures('dispatches').map(f =>
          f.key === 'expenses' ? { ...f, edit: true, delete: true } : f
        )
      }];
    case 'Accounts Head':
      return [
        {
          name: 'accounts',
          dashboard: true,
          features: (MODULES.find(m => m.name === 'accounts')?.features || []).map(f => ({
            key: f.key,
            label: f.label,
            view: true,
            add: true,
            edit: true,
            delete: true
          }))
        },
        // Purchase (2026-11-16): all of it, Purchase Head included, for a new Accounts Head.
        { name: 'purchase', dashboard: true, features: headDefaultFeatures('purchase') }
      ];
    case 'Marketing Head':
      return [
        {
          name: 'marketing',
          dashboard: true,
          features: [
            { key: 'library', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'upload', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'categories', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'reports', view: true, add: false, edit: false, delete: false, alter: false },
            { key: 'auditLogs', view: true, add: false, edit: false, delete: false, alter: false },
            { key: 'notifications', view: true, add: false, edit: false, delete: false, alter: false },
            { key: 'expenses', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'eventFlyer', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'salesRequests', view: true, add: false, edit: true, delete: false, alter: false },
            { key: 'salesFunnel', view: true, add: false, edit: false, delete: false, alter: false }, // feature 47 slice 2
            { key: 'campaigns', view: true, add: true, edit: true, delete: true, alter: true }, // feature 47 slice 3
            { key: 'agencies', view: true, add: true, edit: true, delete: true, alter: true }, // feature 62
            { key: 'lms', label: 'LMS', view: true, add: false, edit: false, delete: false, alter: false }
          ]
        },
        {
          name: 'customers',
          dashboard: false,
          features: [
            { key: 'addEditView', view: true, add: false, edit: false, delete: false, alter: false }
          ]
        }
      ];
    case 'MIS Admin':
      return [
        {
          name: 'mis',
          dashboard: true,
          features: [
            { key: 'dashboard', label: 'Dashboard', view: true, add: false, edit: false, delete: false },
            { key: 'salesReport', label: 'Sales Reports', view: true, add: false, edit: false, delete: false },
            { key: 'financeReport', label: 'Finance Reports', view: true, add: false, edit: false, delete: false },
            { key: 'productionReport', label: 'Production Summary', view: true, add: false, edit: false, delete: false },
            { key: 'inventoryReport', label: 'Inventory Reports', view: true, add: false, edit: false, delete: false },
            { key: 'complaintReport', label: 'Complaint & Service', view: true, add: false, edit: false, delete: false },
            { key: 'hrmsReport', label: 'HRMS Report', view: true, add: false, edit: false, delete: false },
            { key: 'qualityReport', label: 'Quality Reports', view: true, add: false, edit: false, delete: false },
          ]
        }
      ];
    case 'QC Head':
      return [
        {
          name: 'quality-control',
          dashboard: true,
          features: [
            { key: 'dashboard', label: 'Dashboard', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'qcJobs', label: 'QC Jobs', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'qcInspection', label: 'QC Inspection', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'qcInward', label: 'QC Inward', view: true, add: true, edit: true, delete: true, alter: true },
            { key: 'lms', label: 'LMS', view: true, add: false, edit: false, delete: false, alter: false }
          ]
        }
      ];
    case 'HR-Admin':
    case 'Company Admin':
    case 'Manager':
      return [
        {
          name: 'hrms',
          dashboard: true,
          features: (modulesForRole(role).find(m => m.name === 'hrms')?.features || []).map(f => ({
            key: f.key,
            label: f.label,
            view: true,
            add: true,
            edit: true,
            delete: true
          }))
        }
      ];
    case 'Research & Development Head':
      return [
        {
          name: 'rnd',
          dashboard: true,
          features: (MODULES.find(m => m.name === 'rnd')?.features || []).map(f => ({
            key: f.key,
            label: f.label,
            view: true,
            add: true,
            edit: true,
            delete: true
          }))
        }
      ];
    case 'Complaint Management Head':
      return [
        {
          name: 'complaints',
          dashboard: true,
          features: (MODULES.find(m => m.name === 'complaints')?.features || []).map(f => ({
            key: f.key,
            label: f.label,
            view: true,
            add: true,
            edit: true,
            delete: true
          }))
        }
      ];
    case 'Store Head':
      return [
        {
          name: 'Store',
          dashboard: true,
          features: [
            { key: 'dashboard', view: true, add: true, edit: true, delete: true },
            { key: 'orders', view: true, add: true, edit: true, delete: true },
            { key: 'inventory', view: true, add: true, edit: true, delete: true },
            { key: 'purchaseOrders', view: true, add: true, edit: true, delete: true },
            { key: 'materialTransfers', view: true, add: true, edit: true, delete: true },
            { key: 'outsourceReceive', view: true, add: true, edit: true, delete: true },
            { key: 'defectiveInventory', view: true, add: true, edit: true, delete: true },
            { key: 'lms', label: 'LMS', view: true, add: false, edit: false, delete: false }
          ]
        },
        // Read-only into two R&D catalogs Store's own Inventory page shows
        // (Product Master tab, Sub Child Parts tab — the latter's endpoints
        // live under BOM Management). Everything else in rnd stays
        // unchecked/inaccessible.
        {
          name: 'rnd',
          dashboard: false,
          features: [
            { key: 'productMaster', view: true, add: false, edit: false, delete: false },
            { key: 'bomManagement', view: true, add: false, edit: false, delete: false }
          ]
        }
      ];

    // ── Employee-tier department roles ──────────────────────────────────
    case 'Sales Employee':
      return [{ name: 'sales', dashboard: true, features: employeeDefaultFeatures('sales') }];
    case 'Production Employee':
      // Expenses is self-service (log your own, backend scopes edit/delete
      // to entries you added) so default it to full CRUD like Production
      // Head, unlike the rest of the module which stays view+add only.
      return [{
        name: 'production',
        dashboard: true,
        features: employeeDefaultFeatures('production').map(f =>
          f.key === 'expenses' ? { ...f, edit: true, delete: true } : f
        )
      }];
    case 'Account Employee':
      // Purchase / Tender Expenses are self-service (log your own, backend
      // scopes edit/delete to entries you added) so they default to full CRUD,
      // unlike the rest, which stays view + add. Purchase separated from Accounts
      // (2026-11-16): the buying side is its own module; never the Purchase Head.
      return [{
        name: 'accounts',
        dashboard: true,
        features: employeeDefaultFeatures('accounts').map(f =>
          f.key === 'tenderExpenses' ? { ...f, edit: true, delete: true } : f
        )
      }, {
        name: 'purchase',
        dashboard: true,
        features: employeeDefaultFeatures('purchase').filter(f => f.key !== 'purchaseHead').map(f =>
          f.key === 'purchaseExpenses' ? { ...f, edit: true, delete: true } : f
        )
      }];
    case 'Research Development Employee':
      // Expenses is self-service (log your own, backend scopes edit/delete
      // to entries you added) so default it to full CRUD like R&D Head,
      // unlike the rest of the module which stays view+add only.
      return [{
        name: 'rnd',
        dashboard: true,
        features: employeeDefaultFeatures('rnd').map(f =>
          f.key === 'expenses' ? { ...f, edit: true, delete: true } : f
        )
      }];
    case 'Complaint Management Employee':
      // Starting/completing visits, confirming delivery, scheduling
      // installation and logging feedback are this role's actual job (the
      // backend gates all of them behind 'edit', not 'add'), and expenses is
      // self-service like other Employee roles — so those default to edit
      // access too, unlike the generic view+add-only employee template.
      return [{
        name: 'complaints',
        dashboard: true,
        features: employeeDefaultFeatures('complaints').map(f =>
          ['supportManagement', 'deliveryConfirmation', 'installationSchedule', 'feedbackRatings', 'expenses'].includes(f.key)
            ? { ...f, edit: true, delete: f.key === 'expenses' }
            : f
        )
      }];
    case 'Store Employee':
      return [
        { name: 'Store', dashboard: true, features: employeeDefaultFeatures('Store') },
        // Same read-only rnd grant as Store Head — see that case above.
        {
          name: 'rnd',
          dashboard: false,
          features: [
            { key: 'productMaster', view: true, add: false, edit: false, delete: false },
            { key: 'bomManagement', view: true, add: false, edit: false, delete: false }
          ]
        }
      ];
    case 'QC Employee':
      return [{ name: 'quality-control', dashboard: true, features: employeeDefaultFeatures('quality-control') }];
    case 'Marketing Employee':
      // Expenses/Event Flyer are self-service (log your own, backend scopes
      // edit/delete to entries you added) so default them to full CRUD like
      // Marketing Head, unlike the rest of the module which stays view+add
      // only via the generic employee default.
      return [{
        name: 'marketing',
        dashboard: true,
        features: employeeDefaultFeatures('marketing').map(f =>
          (f.key === 'expenses' || f.key === 'eventFlyer')
            ? { ...f, edit: true, delete: true }
            : f.key === 'agencies' ? { ...f, add: false } : f // feature 62: an employee sees agencies
        )
      }];

    default:
      return [];
  }
};

/**
 * The role's defaults, with the Task Management switch settled (26 Nov 2026, feature 33):
 * - a role that gives tasks gets it with all four ticks on its main module, also where the
 *   list above is hand-written without it (Production, Sales, Packing, QC, Store Heads)
 * - an employee role never gets it: the page is only for those who give tasks
 */
export const getDefaultModulesForRole = (role) => {
  const modules = roleDefaultModules(role);
  if (!givesTasks(role)) {
    return modules.map((m) => ({ ...m, features: (m.features || []).filter((f) => f.key !== 'taskManagement') }));
  }
  const main = modules.find((m) => MODULES.find((x) => x.name === m.name)?.features.some((f) => f.key === 'taskManagement'));
  if (main && !main.features.some((f) => f.key === 'taskManagement')) {
    main.features = [...main.features, { key: 'taskManagement', label: TASK_MANAGEMENT_LABEL, view: true, add: true, edit: true, delete: true }];
  }
  return modules;
};
