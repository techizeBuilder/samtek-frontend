import {
  LayoutDashboard, Cog, Truck, TrendingUp, Calculator, Package, Users, Handshake, Receipt,
  Settings, Factory, Shield, Building2, Building,
  PieChart, ShoppingCart, CreditCard, RotateCcw, Calendar, FileText, CheckCircle,
  BarChart, Clock, AlertTriangle, History, Target, Star, MessageSquare, Briefcase,
  ClipboardList, CalendarCheck, CheckSquare, UserCircle, Beaker, ShieldAlert,
  FolderOpen, Upload, Pen, User, Bell, Megaphone, Inbox, ShieldCheck, Image, PackagePlus, Lock, PackageCheck, Tag, Award, MapPin, Timer
} from 'lucide-react';

// ============================================================
// MENU ITEM DEFINITIONS
//
// Single source of truth for two things:
//   1. Sidebar.jsx renders these to build the nav for each role.
//   2. getRoutePermission() below flattens them into a path -> {module,
//      feature} lookup used by the route guards (ProtectedRoute /
//      RoleBasedLayout) so a URL requires the same permission as the
//      sidebar link that points to it.
// ============================================================
const superAdminMenuItems = [
  { label: 'Super Admin Dashboard', path: '/super-admin-dashboard', icon: Shield, module: 'dashboard' },
  { label: 'Orders', path: '/super-admin/orders', icon: Receipt, module: 'orders' },
  { label: 'Sales', path: '/super-admin/sales', icon: TrendingUp, module: 'sales' },
  // { label: 'Dispatches', path: '/super-admin/dispatches', icon: Truck, module: 'dispatches' },
  // { label: 'Accounts', path: '/super-admin/accounts', icon: Calculator, module: 'accounts' },
  // { label: 'Inventory', path: '/super-admin/inventory', icon: Package, module: 'inventory' },
  { label: 'Customers', path: '/super-admin/customers', icon: Users, module: 'customers' },
  { label: 'Companies', path: '/super-admin/companies', icon: Building2, module: 'companies' },
  { label: 'Login log', path: '/super-admin/login-log', icon: History, module: 'companies' }, // feature 64
  // Feature 27 (24 Nov 2026): Role & Permissions removed from the Super Admin (the client's ask);
  // each company's Company Admin sets their people's permissions on their own page.
  { label: 'Settings', path: '/admin/settings', icon: Settings, module: 'settings' },
];

const productionMenuItems = [
  { label: 'Dashboard', path: '/production/dashboard', icon: Factory, module: 'production' },
  { label: 'Task Management', path: '/production/task-management', icon: CheckSquare, module: 'production', feature: 'taskManagement' },
  { label: 'My Task', path: '/production/my-task', icon: CheckSquare, module: 'production' },
  { label: 'Orders', path: '/production/orders', icon: ClipboardList, module: 'production', feature: 'orders' },
  { label: 'Work Planning', path: '/production/work-planning', icon: Calendar, module: 'production', feature: 'workPlanning' },
  { label: 'Process & QC', path: '/production/process-execution', icon: Cog, module: 'production', feature: 'processQc' },
  { label: 'Manpower', path: '/production/manpower', icon: Users, module: 'production', feature: 'manpower' },
  // { label: 'Production Sheet', path: '/production/production-sheet', icon: Clock, module: 'production', feature: 'productionSheet' },
  // { label: 'Production Reports', path: '/production/reports', icon: BarChart, module: 'production', feature: 'productionReports' },
  { label: 'Expenses', path: '/production/expenses', icon: Receipt, module: 'production', feature: 'expenses' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'production',
    feature: 'lms',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'lms' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'lms' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'lms' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'lms' },
    ]
  },
  { label: 'Training', path: '/lms/training', icon: Pen, module: 'production', feature: 'traineeDashboard' },
];

const packingMenuItems = [
  { label: 'Dashboard', path: '/packing-dashboard', icon: LayoutDashboard, module: 'packing', feature: 'dashboard' },
  { label: 'Task Management', path: '/packing/task-management', icon: CheckSquare, module: 'packing', feature: 'taskManagement' },
  { label: 'My Task', path: '/packing/my-task', icon: CheckSquare, module: 'packing' },
  { label: 'Packing Sheet', path: '/packing/packing-sheet', icon: FileText, module: 'packing', feature: 'packingSheet' },
  { label: 'Packing History', path: '/packing/history', icon: BarChart, module: 'packing', feature: 'packingHistory' },
  { label: 'Expenses', path: '/packaging-dispatch/expenses', icon: Receipt, module: 'packing', feature: 'expenses' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'packing',
    feature: 'lms',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'lms' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'lms' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'lms' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'lms' },
    ]
  },
  { label: 'Training', path: '/lms/training', icon: Pen, module: 'packing', feature: 'traineeDashboard' },
];

// Dispatch's own combined view — includes Packaging Queue/Jobs (Dispatch's
// visibility into the packaging pipeline) but not the Packing team's own
// Packing Sheet/History creation pages, which stay exclusive to the Packing
// role above.
const packagingDispatchMenuItems = [
  { label: 'Dashboard', path: '/packaging-dispatch/dashboard', icon: LayoutDashboard, module: 'dispatches' },
  { label: 'Task Management', path: '/dispatch/task-management', icon: CheckSquare, module: 'dispatches', feature: 'taskManagement' },
  { label: 'My Task', path: '/dispatch/my-task', icon: CheckSquare, module: 'dispatches' },
  { label: 'Packaging Queue', path: '/packaging/queue', icon: Package, module: 'dispatches', feature: 'packagingQueue' },
  { label: 'Packaging Jobs', path: '/packaging/jobs', icon: ClipboardList, module: 'dispatches', feature: 'packagingJobs' },
  { label: 'Dispatch Planning', path: '/dispatch/planning', icon: Truck, module: 'dispatches', feature: 'dispatchPlanning' },
  { label: 'Active Dispatches', path: '/dispatch/active', icon: CheckSquare, module: 'dispatches', feature: 'activeDispatches' },
  { label: 'Dispatch History', path: '/dispatch/completed', icon: BarChart, module: 'dispatches', feature: 'dispatchHistory' },
  { label: 'Delivery Challan', path: '/dispatch/delivery-challan', icon: FileText, module: 'dispatches', feature: 'deliveryChallan' },
  // Vendor trips (outsource-v2 slice 6, 2026-10-20): "We pick up" POs and
  // outsource sends; its own permission now (dispatches › vendorPickups),
  // which also covers the Vehicles list.
  { label: 'Vendor Pickups', path: '/dispatch/vendor-pickups', icon: Truck, module: 'dispatches', feature: 'vendorPickups' },
  { label: 'Vehicles', path: '/dispatch/vehicles', icon: Truck, module: 'dispatches', feature: 'vendorPickups' },
  { label: 'Expenses', path: '/packaging-dispatch/expenses', icon: Receipt, module: 'dispatches', feature: 'expenses' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'dispatches',
    feature: 'lms',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'lms' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'lms' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'lms' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'lms' },
    ]
  },
  { label: 'Training', path: '/lms/training', icon: Pen, module: 'dispatches', feature: 'traineeDashboard' },
];

const salesMenuItems = [
  { label: 'Dashboard', path: '/sales-dashboard', icon: LayoutDashboard, module: 'sales', feature: 'dashboard' },
  { label: 'Leads', path: '/sales/leads', icon: Target, module: 'sales', feature: 'leads' },
  { label: 'Sales Funnel', path: '/sales/funnel', icon: TrendingUp, module: 'sales', feature: 'salesFunnel' }, // feature 47 slice 2
  { label: 'Payment Requests', path: '/sales/payment-requests', icon: Receipt, module: 'sales', feature: 'paymentRequests' },
  { label: 'My Customers', path: '/sales/my-customers', icon: Users, module: 'sales', feature: 'myCustomers' },
  { label: 'My Orders', path: '/sales/orders', icon: ShoppingCart, module: 'sales', feature: 'orders' },
  { label: 'My Dispatches', path: '/sales/my-deliveries', icon: Truck, module: 'sales', feature: 'myDeliveries' },
  { label: 'Order Tracking', path: '/sales/order-tracking', icon: MapPin, module: 'sales', feature: 'orderTracking' },
  { label: 'My Payments', path: '/sales/my-invoices', icon: CreditCard, module: 'sales', feature: 'myInvoices' },
  { label: 'Returns', path: '/sales/returns', icon: RotateCcw, module: 'sales', feature: 'returns' },
  { label: 'Damages', path: '/sales/damages', icon: AlertTriangle, module: 'sales', feature: 'damages' },
  { label: 'Customers', path: '/customers', icon: Users, module: 'customers' },
  { label: 'Marketing Content', path: '/sales/marketing-content', icon: Megaphone, module: 'sales', feature: 'marketingContent' }, // F27: its own Sales tick
  { label: 'Task Management', path: '/sales/task-management', icon: CheckSquare, module: 'sales', feature: 'taskManagement' },
  { label: 'My Task', path: '/sales/my-task', icon: CheckSquare, module: 'sales' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'sales',
    feature: 'lms',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'lms' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'lms' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'lms' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'lms' },
    ]
  },
  { label: 'Training', path: '/lms/training', icon: Pen, module: 'sales', feature: 'traineeDashboard' },
];

const accountsMenuItems = [
  { label: 'Dashboard', path: '/accounts-dashboard', icon: LayoutDashboard, module: 'accounts', feature: 'dashboard' },
  // feature 'sales' (2026-11-16): a purchaser-only user (Purchase separated from Accounts) doesn't see it.
  { label: 'Payment Verifications', path: '/accounts/payment-verifications', icon: CheckCircle, module: 'accounts', feature: 'sales' },
  { label: 'Task Management', path: '/accounts/task-management', icon: CheckSquare, module: 'accounts', feature: 'taskManagement' },
  { label: 'My Task', path: '/accounts/my-task', icon: CheckSquare, module: 'accounts' },
  {
    label: 'Sales',
    path: '/accounts/sales',
    icon: TrendingUp,
    module: 'accounts',
    feature: 'sales',
    submodules: [
      { label: 'Sales Order', path: '/accounts/sales/orders', feature: 'sales' },
      { label: 'Customer Master', path: '/accounts/sales/customers', feature: 'sales' },
      { label: 'Sales Invoice', path: '/accounts/sales/invoices', feature: 'sales' },
      // { label: 'Sales Return', path: '/accounts/sales/returns', feature: 'sales' },
      { label: 'Customer Payment', path: '/accounts/sales/payments', feature: 'sales' },
      // { label: 'Sales Order Tracking', path: '/accounts/sales/order-tracking', feature: 'sales' },
      { label: 'NOC Requests', path: '/accounts/sales/noc-request', feature: 'sales' },
      { label: 'Packed Orders (Payment)', path: '/accounts/sales/packed-orders', feature: 'sales' },
      { label: 'Order Form', path: '/accounts/sales/order-forms', feature: 'sales' },
      // { label: 'Receivable Ageing', path: '/accounts/sales/ageing', feature: 'sales' },
      { label: 'Sales Reports', path: '/accounts/sales/reports', feature: 'sales' }
    ]
  },
  // Purchase separated from Accounts (2026-11-16, docs/purchase-separation/01-logic.md §3):
  // the money side of buying stays in Accounts as "Vendor Payments"; the buying
  // pages are the "Purchase" group below (its own module). Old /accounts/purchases/...
  // addresses redirect (App.jsx).
  {
    label: 'Vendor Payments',
    path: '/accounts/vendor-payments-group',
    icon: CreditCard,
    module: 'accounts',
    feature: 'vendorPayments',
    submodules: [
      { label: 'Purchase Invoice', path: '/accounts/purchase-invoices', feature: 'vendorPayments' },
      { label: 'Vendor Payment', path: '/accounts/vendor-payments', feature: 'vendorPayments' },
      { label: 'Payable Ageing', path: '/accounts/payable-ageing', feature: 'vendorPayments' },
    ]
  },
  {
    label: 'Purchase',
    path: '/purchase',
    icon: ShoppingCart,
    module: 'purchase',
    feature: 'purchases',
    submodules: [
      // Purchase Dashboard (2026-10-13, blueprint §21): my work, or the team for the Purchase Head.
      { label: 'Purchase Dashboard', path: '/purchase/dashboard', feature: 'purchases' },
      { label: 'Vendor Master', path: '/purchase/vendors', feature: 'purchases' },
      // PRs live inside this page's "Purchase" tab (Store's "Purchase Orders" entry opens the same page).
      { label: 'Purchase & Outsource', path: '/purchase/purchase-outsource', feature: 'purchases' },
      { label: 'Inventory', path: '/purchase/inventory', feature: 'purchases' },
      { label: 'Purchase Expenses', path: '/purchase/expenses', feature: 'purchaseExpenses' },
      { label: 'Purchase Reports', path: '/purchase/reports', feature: 'purchases' }
    ]
  },
  { label: 'GST & TDS', path: '/accounts/gst-tds', icon: FileText, module: 'accounts', feature: 'gstAndTds' },
  { label: 'Expenses', path: '/accounts/expenses', icon: Receipt, module: 'accounts', feature: 'expenses' },
  { label: 'Tender Expenses', path: '/accounts/tender-expenses', icon: Receipt, module: 'accounts', feature: 'tenderExpenses' },
  // { label: 'Salesman Settlement', path: '/accounts/salesman-settlement', icon: Handshake, module: 'accounts', feature: 'salesmanSettlement' },
  { label: 'Bank & Cash', path: '/accounts/bank-cash', icon: CreditCard, module: 'accounts', feature: 'bankAndCash' },
  { label: 'Ledger', path: '/accounts/ledger', icon: History, module: 'accounts', feature: 'bankAndCash' },
  { label: 'Reports', path: '/accounts/financial-summary', icon: BarChart, module: 'accounts', feature: 'reports' },
  { label: 'Payment Reminders', path: '/accounts/payment-reminders', icon: Bell, module: 'accounts', feature: 'bankAndCash' },
  { label: 'Settings', path: '/accounts/settings', icon: Settings, module: 'accounts', feature: 'settings' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'accounts',
    feature: 'lms',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'lms' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'lms' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'lms' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'lms' },
    ]
  },
  { label: 'Training', path: '/lms/training', icon: Pen, module: 'accounts', feature: 'traineeDashboard' },
];

const hrAdminMenuItems = [
  { label: 'Dashboard', path: '/hrms/SuperAdmin/dashboard', icon: LayoutDashboard, module: 'hrms' },
  {
    label: 'System Configuration',
    path: '/hrms/SuperAdmin/system-configuration',
    icon: Settings,
    module: 'hrms',
    submodules: [
      { label: 'Companies', path: '/hrms/SuperAdmin/companies', feature: 'companies' },
      { label: 'Branches', path: '/hrms/SuperAdmin/branches', feature: 'branches' },
      { label: 'Departments', path: '/hrms/SuperAdmin/departments', feature: 'departments' },
      { label: 'Designations', path: '/hrms/SuperAdmin/designations', feature: 'designations' }
    ]
  },
  { label: 'Employee Management', path: '/hrms/SuperAdmin/employees', icon: Users, module: 'hrms' },
  { label: 'Document Verification', path: '/hrms/SuperAdmin/document-verification', icon: ShieldCheck, module: 'hrms' },
  {
    label: 'Leave Management',
    path: '/hrms/SuperAdmin/leave-management',
    icon: CalendarCheck,
    module: 'hrms',
    submodules: [
      { label: 'Leave Requests', path: '/hrms/SuperAdmin/leave-requests', feature: 'leaveRequests' },
      { label: 'Leave Types & Rules', path: '/hrms/SuperAdmin/leave-types', feature: 'leaveTypes' }
    ]
  },
  {
    label: 'Attendance',
    path: '/hrms/SuperAdmin/attendance-module',
    icon: Clock,
    module: 'hrms',
    submodules: [
      { label: 'Attendance Record', path: '/hrms/SuperAdmin/attendance-record', feature: 'attendanceRecord' },
      { label: 'Attendance Requests', path: '/hrms/SuperAdmin/attendance-requests', feature: 'attendanceRequests' },
      { label: 'Attendance Device', path: '/hrms/SuperAdmin/attendance-device', feature: 'attendanceRecord' }
    ]
  },
  {
    label: 'Payroll',
    path: '/hrms/SuperAdmin/payroll',
    icon: Calculator,
    module: 'hrms',
    submodules: [
      { label: 'Salary Structure', path: '/hrms/SuperAdmin/payroll/salary-structure', feature: 'salaryStructure' },
      { label: 'Payroll Run', path: '/hrms/SuperAdmin/payroll/run', feature: 'payrollRun' },
      { label: 'Payslips', path: '/hrms/SuperAdmin/payroll/payslips', feature: 'payslips' },
      { label: 'Statutory Reports', path: '/hrms/SuperAdmin/payroll/statutory-report', feature: 'statutoryReport' }
    ]
  },
  // Feature 10 (2026-11-13): every department's performance scores + incentives.
  { label: 'Employee Performance', path: '/hrms/SuperAdmin/manpower-score', icon: Award, module: 'hrms', feature: 'manpowerScore' },
  // Feature 25 (2026-11-23): each role's Key Result Areas; every task falls under them.
  { label: 'KRA', path: '/hrms/SuperAdmin/kra', icon: Target, module: 'hrms', feature: 'kra' },
  {
    label: 'Recruitment',
    path: '/hrms/SuperAdmin/recruitment',
    icon: Handshake,
    module: 'hrms',
    submodules: [
      { label: 'Job Opening', path: '/hrms/SuperAdmin/recruitment/job-openings', feature: 'jobOpenings' },
      { label: 'Candidate', path: '/hrms/SuperAdmin/recruitment/candidates', feature: 'candidates' },
      { label: 'Interview Pipeline', path: '/hrms/SuperAdmin/recruitment/pipeline', feature: 'interviewPipeline' }
    ]
  },
  { label: 'Holidays', path: '/hrms/SuperAdmin/holidays', icon: Calendar, module: 'hrms', feature: 'holidays' }, // security re-check M5 (27 Nov 2026)
  { label: 'HR Policy', path: '/hrms/SuperAdmin/hr-policy', icon: Shield, module: 'hrms', feature: 'hrPolicy' },
  { label: 'Expenses', path: '/hrms/SuperAdmin/expenses', icon: Receipt, module: 'hrms', feature: 'hrExpenses' },
  { label: 'Task Management', path: '/hrms/SuperAdmin/task-management', icon: CheckSquare, module: 'hrms', feature: 'taskManagement' },
  // 26 Nov 2026: HR's own tasks, Today and My KRA (no switch, like every role's My Task).
  { label: 'My Task', path: '/hrms/SuperAdmin/my-task', icon: CheckSquare, module: 'hrms' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'hrms',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'dashboard' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'trainees' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'trainingModules' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'questionBank' },
    ]
  },
];

const managerMenuItems = [
  { label: 'Dashboard', path: '/hrms/Manager/dashboard', icon: LayoutDashboard, module: 'hrms' },
  { label: 'Task Management', path: '/hrms/Manager/task-management', icon: CheckSquare, module: 'hrms', feature: 'taskManagement' },
  { label: 'My Task', path: '/hrms/Manager/my-task', icon: CheckSquare, module: 'hrms' },
  {
    label: 'Team',
    path: '/hrms/Manager/team',
    icon: Users,
    module: 'hrms',
    submodules: [
      { label: 'Team Members', path: '/hrms/Manager/employees', feature: 'teamMembers' },
      { label: 'Team Attendance', path: '/hrms/Manager/attendance', feature: 'teamAttendance' }
    ]
  },
  { label: 'Holiday Calendar', path: '/hrms/Manager/holidays', icon: Calendar, module: 'hrms' },
  { label: 'Leaves - Employee', path: '/hrms/Manager/leaves', icon: CalendarCheck, module: 'hrms' },
  { label: 'Performance Metrics', path: '/hrms/Manager/performance-metrics', icon: BarChart, module: 'hrms' },
  {
    label: 'Approvals',
    path: '/hrms/Manager/approvals',
    icon: CheckSquare,
    module: 'hrms',
    submodules: [
      { label: 'Leave Requests', path: '/hrms/Manager/approvals/leaves', feature: 'leaveRequests' },
      { label: 'Attendance Corrections', path: '/hrms/Manager/approvals/attendance', feature: 'attendanceCorrections' },
      { label: 'Overtime Requests', path: '/hrms/Manager/approvals/overtime', feature: 'overtimeRequests' },
      { label: 'Expense / Reimbursement', path: '/hrms/Manager/approvals/expense', feature: 'expenseRequests' },
      { label: 'Travel Requests', path: '/hrms/Manager/approvals/travel', feature: 'travelRequests' },
      { label: 'Profile Update Requests', path: '/hrms/Manager/approvals/profile', feature: 'profileRequests' }
    ]
  },
  {
    label: 'Recruitment',
    path: '/hrms/Manager/recruitment',
    icon: Briefcase,
    module: 'hrms',
    submodules: [
      { label: 'Interview Feedback', path: '/hrms/Manager/recruitment/pipeline', feature: 'interviewFeedback' },
    ]
  }
];

const employeeMenuItems = [
  { label: 'Dashboard', path: '/hrms/Employee/dashboard', icon: LayoutDashboard, module: 'hrms' },
  { label: 'My Task', path: '/hrms/Employee/my-task', icon: CheckSquare, module: 'hrms' },
  {
    label: 'My Profile',
    path: '/hrms/Employee/profile',
    icon: UserCircle,
    module: 'hrms',
    submodules: [
      { label: 'Personal Information', path: '/hrms/Employee/profile/personal', feature: 'profile' },
      { label: 'Document Upload', path: '/hrms/Employee/profile/documents', feature: 'profile' },
      { label: 'Organizational Info', path: '/hrms/Employee/profile/org', feature: 'profile' }
    ]
  },
  {
    label: 'Attendance',
    path: '/hrms/Employee/attendance',
    icon: Clock,
    module: 'hrms',
    submodules: [
      { label: 'Mark Attendance', path: '/hrms/Employee/attendance/mark', feature: 'attendance' },
      { label: 'Attendance Calendar', path: '/hrms/Employee/attendance/calendar', feature: 'attendance' },
      { label: 'Attendance Requests', path: '/hrms/Employee/attendance/requests', feature: 'attendance' }
    ]
  },
  {
    label: 'Leave',
    path: '/hrms/Employee/leave',
    icon: Calendar,
    module: 'hrms',
    submodules: [
      { label: 'Leave Balance', path: '/hrms/Employee/leave/balance', feature: 'leave' },
      { label: 'Apply Leave', path: '/hrms/Employee/leave/apply', feature: 'leave' }
    ]
  },
  { label: 'Holidays', path: '/hrms/Employee/holidays', icon: Calendar, module: 'hrms' },
  {
    label: 'Payroll',
    path: '/hrms/Employee/payroll',
    icon: Calculator,
    module: 'hrms',
    submodules: [
      { label: 'Payslips', path: '/hrms/Employee/payroll/payslips', feature: 'payroll' },
      { label: 'Salary Structure', path: '/hrms/Employee/payroll/structure', feature: 'payroll' }
    ]
  },
  {
    label: 'Expenses',
    path: '/hrms/Employee/expenses',
    icon: Receipt,
    module: 'hrms',
    submodules: [
      { label: 'Submit Expense', path: '/hrms/Employee/expenses/submit', feature: 'expenses' }
    ]
  },
  {
    label: 'Requests',
    path: '/hrms/Employee/requests',
    icon: ClipboardList,
    module: 'hrms',
    submodules: [
      { label: 'My Travel Requests', path: '/hrms/Employee/requests/travel', feature: 'requests' },
      { label: 'My Resign Requests', path: '/hrms/Employee/requests/resign', feature: 'requests' },
      { label: 'Overtime Requests', path: '/hrms/Employee/requests/overtime', feature: 'requests' },
      { label: 'Profile Update Requests', path: '/hrms/Employee/requests/profile-update', feature: 'requests' }
    ]
  },
];

// Reusable "core HRMS self-service" block for department-tier Employee roles
// (Sales Employee, Production Employee, etc.) — they're company employees
// too and should get the same self-service access as the plain 'Employee'
// role. Built from employeeMenuItems minus Dashboard/My Task (the
// department menu already has its own), with Expenses optionally skipped
// when the department menu already has its own expense-logging item.
const employeeSelfServiceItems = ({ skipExpenses = false } = {}) =>
  employeeMenuItems.filter(item =>
    item.label !== 'Dashboard' &&
    item.label !== 'My Task' &&
    !(skipExpenses && item.label === 'Expenses')
  );

const companyAdminMenuItems = [
  { label: 'Dashboard', path: '/hrms/CompanyAdmin/dashboard', icon: LayoutDashboard, module: 'hrms', feature: 'dashboard' },
  { label: 'Sales Funnel', path: '/hrms/CompanyAdmin/sales-funnel', icon: TrendingUp, module: 'hrms' }, // feature 47 slice 2
  { label: 'Campaigns', path: '/hrms/CompanyAdmin/campaigns', icon: Megaphone, module: 'hrms' }, // feature 47 slice 3
  { label: 'Marketing Library', path: '/hrms/CompanyAdmin/library', icon: Image, module: 'hrms' }, // feature 60 slice 2: sees it, approves
  { label: 'Agencies', path: '/hrms/CompanyAdmin/agencies', icon: Handshake, module: 'hrms' }, // feature 62
  { label: 'Login log', path: '/hrms/CompanyAdmin/login-log', icon: History, module: 'hrms' }, // feature 64
  { label: 'Import leads', path: '/hrms/CompanyAdmin/lead-import', icon: Upload, module: 'hrms' }, // feature 65
  // Feature 39 (1 Dec 2026): no Employee Management for the Company Admin (it's HR's work); their people
  // page is Roles & Permissions. The employeeManagement switch stays: it allows their add / edit / delete there.
  { label: 'My Company', path: '/hrms/CompanyAdmin/companies', icon: Building2, module: 'hrms', feature: 'myCompany' },
  { label: 'Pricing Value', path: '/hrms/CompanyAdmin/pricing-value', icon: Calculator, module: 'hrms', feature: 'pricingValue' },
  { label: 'Operating Units', path: '/hrms/CompanyAdmin/branches', icon: Building, module: 'hrms', feature: 'operatingUnits' },
  { label: 'Departments', path: '/hrms/CompanyAdmin/departments', icon: Users, module: 'hrms', feature: 'departments' },
  { label: 'Designations', path: '/hrms/CompanyAdmin/designations', icon: Briefcase, module: 'hrms', feature: 'designations' },
  { label: 'Roles & Permissions', path: '/hrms/CompanyAdmin/user-management', icon: Shield, module: 'hrms', feature: 'rolePermissions' },
  { label: 'Task Management', path: '/hrms/CompanyAdmin/task-management', icon: CheckSquare, module: 'hrms', feature: 'taskManagement' },
  // 26 Nov 2026: the Company Admin's own tasks, Today and My KRA (no switch).
  { label: 'My Task', path: '/hrms/CompanyAdmin/my-task', icon: CheckSquare, module: 'hrms' },
  // No `feature` key on purpose — a freshly-created Company Admin's seeded
  // permissions (companyController.js createCompany) only grant the bare
  // 'hrms' module with an empty features list, so any feature-gated item
  // here stays invisible until someone manually edits their permissions.
  // This is a role-defining capability (every Company Admin reviews their
  // own company's Lead & Quotation Setting requests), not a togglable feature,
  // so it's gated by role alone — same convention as Sidebar.jsx's
  // `item.feature ? hasFeatureAccess(...) : true` fallback for module-level items.
  { label: 'Attendance Device', path: '/hrms/CompanyAdmin/attendance-device', icon: Clock, module: 'hrms' },
  // Feature 13 (2026-11-17): the scorecard's points, set by the Company Admin (role-defining, like the items around it).
  // 18 Nov: HR's Employee Performance page too, so a note HR writes can be verified when there's one HR person;
  // "Performance Settings" is short enough for the sidebar.
  { label: 'Employee Performance', path: '/hrms/CompanyAdmin/employee-performance', icon: Award, module: 'hrms' },
  { label: 'Performance Settings', path: '/hrms/CompanyAdmin/employee-performance-settings', icon: Award, module: 'hrms' },
  // Delivery estimate (2026-11-18): the buffer, packing/dispatch and travel days for Sales' estimate.
  { label: 'Delivery Settings', path: '/hrms/CompanyAdmin/delivery-settings', icon: Truck, module: 'hrms' },
  { label: 'Standard Hours', path: '/hrms/CompanyAdmin/standard-hours', icon: Timer, module: 'hrms' }, // feature 19
  { label: 'Photos & Videos', path: '/hrms/CompanyAdmin/step-media', icon: Image, module: 'hrms' }, // feature 23
  { label: 'KRA', path: '/hrms/CompanyAdmin/kra', icon: Target, module: 'hrms' }, // feature 25
  { label: 'Company Settings', path: '/hrms/CompanyAdmin/company-settings', icon: Settings, module: 'hrms' }, // feature 28: packing checklist, employee documents, custom roles
  { label: 'Lead & Quotation Settings', path: '/hrms/CompanyAdmin/lead-settings', icon: ClipboardList, module: 'hrms' },
  // procurement-v2 (2026-10-08): every Purchase/Vendor approval the client's
  // blueprint gives to Purchase Head / Manager / Management is the Company
  // Admin's — role-defining like the item above, so gated by role alone.
  { label: 'Purchase Approvals', path: '/hrms/CompanyAdmin/purchase-approvals', icon: ShieldCheck, module: 'hrms' },
];

const rdMenuItems = [
  { label: 'Dashboard', path: '/r&d/dashboard', icon: LayoutDashboard, module: 'rnd', feature: 'dashboard' },
  { label: 'Inventory', path: '/r&d/inventory', icon: Package, module: 'rnd', feature: 'inventory' },
  {
    label: 'Product Management',
    path: '/r&d/product-master',
    icon: Package,
    module: 'rnd',
    // No top-level `feature` — same convention as "Training Management" below:
    // access is governed per-submodule instead, so a role missing one of these
    // three features still sees the parent and whichever it does have.
    submodules: [
      { label: 'Product Master', path: '/r&d/product-master', feature: 'productMaster' },
      { label: 'Motor Master', path: '/r&d/motor-master', feature: 'motorMaster' },
      { label: 'Plant Master', path: '/r&d/plant-master', feature: 'plantMaster' },
    ]
  },
  { label: 'Approval', path: '/r&d/design-approval', icon: CheckCircle, module: 'rnd', feature: 'designApproval' },
  { label: 'BOM Management', path: '/r&d/bom-management', icon: ClipboardList, module: 'rnd', feature: 'bomManagement' },
  { label: 'Tool & Process', path: '/r&d/tool-process', icon: Cog, module: 'rnd', feature: 'toolProcess' },
  { label: 'Change Management', path: '/r&d/change-management', icon: AlertTriangle, module: 'rnd', feature: 'changeManagement' },
  {
    label: 'Quality Parameters',
    path: '/r&d/inventory-qc',
    icon: ShieldAlert,
    module: 'rnd',
    // No top-level `feature` — same convention as "Product Management" above:
    // access is governed per-submodule, one reusable-checklist module at a
    // time (see server/docs/qc-module-restructure-client-request.md).
    submodules: [
      { label: 'Inventory QC', path: '/r&d/inventory-qc', feature: 'qcInventory' },
      { label: 'Product Master QC', path: '/r&d/product-master-qc', feature: 'qcProductMaster' },
      { label: 'Motor Master QC', path: '/r&d/motor-master-qc', feature: 'qcMotorMaster' },
    ]
  },
  { label: 'Documentation', path: '/r&d/documentation', icon: FolderOpen, module: 'rnd', feature: 'documentation' },
  { label: 'Expenses', path: '/r&d/expenses', icon: Receipt, module: 'rnd', feature: 'expenses' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'rnd',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'dashboard' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'trainees' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'trainingModules' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'questionBank' },
    ]
  },
  { label: 'Task Management', path: '/r&d/task-management', icon: CheckSquare, module: 'rnd', feature: 'taskManagement' },
  { label: 'My Task', path: '/r&d/my-task', icon: CheckSquare, module: 'rnd' },
  { label: 'Training', path: '/lms/training', icon: Pen, module: 'rnd', feature: 'traineeDashboard' },
  { label: 'Sales Item Request', path: '/r&d/sales-item-requests', icon: PackagePlus, module: 'rnd' },
];

const complaintHeadMenuItems = [
  { label: 'Dashboard', path: '/complaints/dashboard', icon: LayoutDashboard, module: 'complaints', feature: 'dashboard' },
  // Feature 46 (8 Dec 2026): Complaint and Marketing had neither task page.
  { label: 'Task Management', path: '/complaints/task-management', icon: CheckSquare, module: 'complaints', feature: 'taskManagement' },
  { label: 'My Task', path: '/complaints/my-task', icon: CheckSquare, module: 'complaints' },
  { label: 'Support Management', path: '/complaints/support', icon: MessageSquare, module: 'complaints', feature: 'supportManagement' },
  { label: 'Technicians', path: '/complaints/technicians', icon: User, module: 'complaints', feature: 'technicians' },
  { label: 'Customer Records', path: '/complaints/customer-records', icon: Users, module: 'complaints', feature: 'customerRecords' },
  { label: 'Deal Verifications', path: '/complaints/deal-verifications', icon: CheckCircle, module: 'complaints', feature: 'dealVerifications' },
  { label: 'Order Tracking', path: '/complaints/order-tracking', icon: Truck, module: 'complaints', feature: 'orderTracking' },
  { label: 'Delivery Confirmation', path: '/complaints/delivery-confirmation', icon: CheckCircle, module: 'complaints', feature: 'deliveryConfirmation' },
  { label: 'Installation Schedule', path: '/complaints/installation-schedule', icon: CalendarCheck, module: 'complaints', feature: 'installationSchedule' },
  { label: 'Feedback & Ratings', path: '/complaints/feedback-ratings', icon: Star, module: 'complaints', feature: 'feedbackRatings' },
  { label: 'Expenses', path: '/complaints/expenses', icon: Receipt, module: 'complaints', feature: 'expenses' },
];

const complaintAgentMenuItems = [
  { label: 'Service Requests', path: '/complaints/service', icon: MessageSquare, module: 'complaints' },
  { label: 'My Task', path: '/complaints/my-task', icon: CheckSquare, module: 'complaints' },
  { label: 'Deal Verifications', path: '/complaints/deal-verifications', icon: CheckCircle, module: 'complaints' },
  { label: 'Order Tracking', path: '/complaints/order-tracking', icon: Truck, module: 'complaints', feature: 'orderTracking' },
  { label: 'Delivery Confirmation', path: '/complaints/delivery-confirmation', icon: CheckCircle, module: 'complaints' },
  { label: 'Installation Schedule', path: '/complaints/installation-schedule', icon: CalendarCheck, module: 'complaints' },
  { label: 'Feedback & Ratings', path: '/complaints/feedback-ratings', icon: Star, module: 'complaints' },
  { label: 'Expenses', path: '/complaints/expenses', icon: Receipt, module: 'complaints' },
];

const marketingMenuItems = [
  { label: 'Dashboard', path: '/marketing/dashboard', icon: LayoutDashboard, module: 'marketing' },
  { label: 'Task Management', path: '/marketing/task-management', icon: CheckSquare, module: 'marketing', feature: 'taskManagement' },
  { label: 'My Task', path: '/marketing/my-task', icon: CheckSquare, module: 'marketing' },
  { label: 'Library', path: '/marketing/library', icon: Image, module: 'marketing', feature: 'library' }, // feature 60 (was Upload Content)
  { label: 'Event Flyer', path: '/marketing/events', icon: Image, module: 'marketing', feature: 'eventFlyer' },
  { label: 'Sales Requests', path: '/marketing/sales-requests', icon: Inbox, module: 'marketing', feature: 'salesRequests' },
  { label: 'Marketing Expenses', path: '/marketing/expenses', icon: Receipt, module: 'marketing', feature: 'expenses' },
  { label: 'Reports', path: '/marketing/reports', icon: BarChart, module: 'marketing', feature: 'reports' },
  { label: 'Sales Funnel', path: '/marketing/funnel', icon: TrendingUp, module: 'marketing', feature: 'salesFunnel' }, // feature 47 slice 2
  { label: 'Campaigns', path: '/marketing/campaigns', icon: Megaphone, module: 'marketing', feature: 'campaigns' }, // feature 47 slice 3
  { label: 'Agencies', path: '/marketing/agencies', icon: Handshake, module: 'marketing', feature: 'agencies' }, // feature 62
  { label: 'Import leads', path: '/marketing/lead-import', icon: Upload, module: 'marketing' }, // feature 65 (the Marketing Head)
  { label: 'Audit Logs', path: '/marketing/audit-logs', icon: History, module: 'marketing', feature: 'auditLogs' },
  { label: 'Notifications', path: '/marketing/notifications', icon: Bell, module: 'marketing', feature: 'notifications' },
];

// Marketing Employee has a narrower scope than Marketing Head — logging
// expenses and publishing event flyers, no access to content library/upload.
const marketingEmployeeMenuItems = [
  { label: 'Library', path: '/marketing/library', icon: Image, module: 'marketing', feature: 'library' }, // feature 60
  { label: 'Dashboard', path: '/marketing/dashboard', icon: LayoutDashboard, module: 'marketing' }, // feature 59: "My work"
  { label: 'My Task', path: '/marketing/my-task', icon: CheckSquare, module: 'marketing' },
  { label: 'Event Flyer', path: '/marketing/events', icon: Image, module: 'marketing', feature: 'eventFlyer' },
  { label: 'Marketing Expenses', path: '/marketing/expenses', icon: Receipt, module: 'marketing', feature: 'expenses' },
  { label: 'Agencies', path: '/marketing/agencies', icon: Handshake, module: 'marketing', feature: 'agencies' }, // feature 62 (View)
  // 23 Dec 2026 (the user's decision, walkthrough 3.27): Campaigns follows the tick: shown to a Marketing Employee the Company
  // Admin gave the Campaigns tick (off by default: only the Marketing Head is granted it).
  { label: 'Campaigns', path: '/marketing/campaigns', icon: Megaphone, module: 'marketing', feature: 'campaigns' },
];

const storeMenuItems = [
  { label: 'Dashboard', path: '/store-dashboard', icon: LayoutDashboard, module: 'Store', feature: 'dashboard' },
  { label: 'Inventory', path: '/store/inventory', icon: Package, module: 'Store', feature: 'inventory' },
  { label: 'Orders', path: '/store/orders', icon: Receipt, module: 'Store', feature: 'orders' },
  { label: 'Purchase Orders', path: '/store/purchases/requests', icon: ShoppingCart, module: 'Store', feature: 'purchaseOrders' },
  { label: 'Material Transfers', path: '/store/material-issues', icon: Handshake, module: 'Store', feature: 'materialTransfers' },
  // Outsourced work Dispatch brings back (2026-10-21) — receive it, its
  // leftovers, work waiting at Store, and the list of everything received.
  { label: 'Outsource Receive', path: '/store/outsource-receive', icon: PackageCheck, module: 'Store', feature: 'outsourceReceive' },
  // What production / job-work orders have reserved (2026-10-09) — read-only,
  // shown to anyone who can see Store's Inventory.
  { label: 'Reservations', path: '/store/reservations', icon: Lock, module: 'Store', feature: 'inventory' },
  { label: 'Label carriers', path: '/store/label-carriers', icon: Tag, module: 'Store', feature: 'inventory' },
  { label: 'Defective Inventory', path: '/store/defective-inventory', icon: AlertTriangle, module: 'Store', feature: 'defectiveInventory' },
  { label: 'Task Management', path: '/store/task-management', icon: CheckSquare, module: 'store', feature: 'taskManagement' },
  { label: 'My Task', path: '/store/my-task', icon: CheckSquare, module: 'store' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'store',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'dashboard' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'trainees' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'trainingModules' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'questionBank' },
    ]
  },
  { label: 'Training', path: '/lms/training', icon: Pen, module: 'store', feature: 'traineeDashboard' },
];

const qcMenuItems = [
  { label: 'Dashboard', path: '/qc/dashboard', icon: LayoutDashboard, module: 'quality-control', feature: 'dashboard' },
  { label: 'QC Inward Entry', path: '/qc/inward', icon: ClipboardList, module: 'quality-control', feature: 'qcInward' },
  { label: 'All QC Jobs', path: '/qc/jobs', icon: ShieldAlert, module: 'quality-control', feature: 'qcJobs' },
  { label: 'Pending Inspection', path: '/qc/jobs?status=Pending', icon: Clock, module: 'quality-control', feature: 'qcJobs' },
  { label: 'In Progress', path: '/qc/jobs?status=In Progress', icon: AlertTriangle, module: 'quality-control', feature: 'qcJobs' },
  { label: 'Task Management', path: '/qc/task-management', icon: CheckSquare, module: 'quality-control', feature: 'taskManagement' },
  { label: 'My Task', path: '/qc/my-task', icon: CheckSquare, module: 'quality-control' },
  {
    label: 'Training Management',
    path: '/lms',
    icon: CheckSquare,
    module: 'quality-control',
    submodules: [
      { label: 'Dashboard', path: '/lms/dashboard', feature: 'dashboard' },
      { label: 'Trainees', path: '/lms/trainees', feature: 'trainees' },
      { label: 'Training Modules', path: '/lms/training-modules', feature: 'trainingModules' },
      { label: 'Question Bank', path: '/lms/question-bank', feature: 'questionBank' },
    ]
  },
  { label: 'Training', path: '/lms/training', icon: Pen, module: 'quality-control', feature: 'traineeDashboard' },
];

const misAdminMenuItems = [
  { label: 'Dashboard', path: '/mis/dashboard', icon: LayoutDashboard, module: 'mis', feature: 'dashboard' },
  { label: 'Sales Reports', path: '/mis/sales-report', icon: TrendingUp, module: 'mis', feature: 'salesReport' },
  { label: 'Finance Reports', path: '/mis/finance-report', icon: Calculator, module: 'mis', feature: 'financeReport' },
  { label: 'Production Summary', path: '/mis/production-report', icon: Factory, module: 'mis', feature: 'productionReport' },
  { label: 'Inventory Reports', path: '/mis/inventory-report', icon: Package, module: 'mis', feature: 'inventoryReport' },
  { label: 'Complaint & Service', path: '/mis/complaint-report', icon: MessageSquare, module: 'mis', feature: 'complaintReport' },
  { label: 'HRMS Report', path: '/mis/hrms-report', icon: Users, module: 'mis', feature: 'hrmsReport' },
  { label: 'Quality Reports', path: '/mis/quality-report', icon: PieChart, module: 'mis', feature: 'qualityReport' },
  { label: 'Settings', path: '/mis/settings', icon: Settings, module: 'mis' },
];

// Pure Trainee Menu Items
const traineeMenuItems = [
  { label: 'Dashboard', path: '/lms/dashboard', icon: LayoutDashboard, module: 'lms' },
  { label: 'My Training', path: '/lms/training', icon: Pen, module: 'lms' }
];

// Route-permission-only entries — never surfaced in a sidebar (not returned
// by getMenuItemsByRole), just registered so ProtectedRoute's direct-URL
// guard has something to check for pages reached via an in-page action link
// rather than a nav item (e.g. "Send Quotation" from a lead row).
const hiddenRouteOnlyItems = [
  { label: 'Quotation', path: '/sales/quotation', module: 'sales', feature: 'leads' },
];

// Function to get menu items based on role
export const getMenuItemsByRole = (role) => {
  if (!role) return [];

  if (role.toLowerCase().includes('trainee')) {
    return traineeMenuItems;
  }

  switch (role) {
    case 'Superadmin':
    case 'Super Admin':
      return superAdminMenuItems;
    // Department-tier Employee and Head roles get their ERP menu PLUS the
    // standard HRMS self-service block (Profile/Attendance/Leave/Holidays/
    // Payroll/Requests): Heads have salaries and take leave too (2026-11-06). The
    // bare department role keeps just the ERP menu, unchanged.
    case 'Production Employee':
      return [...productionMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Production Head':
      return [...productionMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Production':
      return productionMenuItems;
    case 'Packing Employee':
      return [...packingMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Packing Head':
      return [...packingMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Packing':
      return packingMenuItems;
    case 'Dispatch Employee':
      return [...packagingDispatchMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Dispatch Head':
      return [...packagingDispatchMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Dispatch':
      return packagingDispatchMenuItems;
    case 'Sales Employee':
      return [...salesMenuItems, ...employeeSelfServiceItems()];
    case 'Sales Head':
      return [...salesMenuItems, ...employeeSelfServiceItems()];
    case 'Sales':
      return salesMenuItems;
    case 'Account Employee':
      return [...accountsMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Accounts Head':
      return [...accountsMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Accounts':
      return accountsMenuItems;
    case 'Hr Admin':
    case 'HR-Admin':
      return hrAdminMenuItems;
    case 'Manager':
      return managerMenuItems;
    case 'Employee':
      return employeeMenuItems;
    case 'Company Admin':
      return companyAdminMenuItems;
    case 'Research Development Employee':
      return [...rdMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Research & Development Head':
      return [...rdMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Store Employee':
      return [...storeMenuItems, ...employeeSelfServiceItems()];
    case 'Store Head':
      return [...storeMenuItems, ...employeeSelfServiceItems()];
    case 'Complaint Management Head':
      return [...complaintHeadMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Complaint Management Employee':
      return [...complaintAgentMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'QC Employee':
      return [...qcMenuItems, ...employeeSelfServiceItems()];
    case 'QC Head':
      return [...qcMenuItems, ...employeeSelfServiceItems()];
    case 'Marketing Head':
      return [...marketingMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'Marketing Employee':
      return [...marketingEmployeeMenuItems, ...employeeSelfServiceItems({ skipExpenses: true })];
    case 'MIS Admin':
      return misAdminMenuItems;
    default:
      return [];
  }
};

// All menu arrays, regardless of role — used to build the route permission
// index below. A path only needs to appear once; if multiple roles' arrays
// disagree on the feature key for the same path the first one encountered
// wins (in practice they agree everywhere this occurs today).
const ALL_MENU_ARRAYS = [
  superAdminMenuItems,
  productionMenuItems,
  packingMenuItems,
  packagingDispatchMenuItems,
  salesMenuItems,
  accountsMenuItems,
  hrAdminMenuItems,
  managerMenuItems,
  employeeMenuItems,
  companyAdminMenuItems,
  rdMenuItems,
  complaintHeadMenuItems,
  complaintAgentMenuItems,
  marketingMenuItems,
  marketingEmployeeMenuItems,
  storeMenuItems,
  qcMenuItems,
  misAdminMenuItems,
  traineeMenuItems,
  hiddenRouteOnlyItems,
];

function buildRoutePermissionIndex() {
  const index = new Map();
  const add = (path, module, feature) => {
    if (!path || !module) return;
    // Strip a trailing query string (e.g. '/qc/jobs?status=Pending') — the
    // guard matches on pathname only, permission is really about the base path.
    const cleanPath = path.split('?')[0];
    if (!index.has(cleanPath)) {
      index.set(cleanPath, { module, feature: feature || null, anyOf: [{ module, feature: feature || null }] });
      return;
    }
    // The same page in another department's menu (e.g. '/packaging-dispatch/expenses'
    // under both Packing and Dispatch): either department's grant opens it — the
    // sidebar shows it to both. Within one module the first entry still wins
    // (see the submodule note below), so a featureless parent can't widen it.
    const entry = index.get(cleanPath);
    if (!entry.anyOf.some(a => a.module === module)) entry.anyOf.push({ module, feature: feature || null });
  };

  for (const menuArray of ALL_MENU_ARRAYS) {
    for (const item of menuArray) {
      // Submodules first: a parent whose own `path` is just an alias for its
      // first submodule (e.g. "Product Management" / "Quality Parameters" —
      // both intentionally featureless at the top level, see their comments
      // above) would otherwise have that submodule's real feature permanently
      // shadowed by the parent's blank one, since `add` keeps whichever value
      // reaches a given path first. That silently downgraded the shadowed
      // path to a bare module-level check (any 'rnd' access, no matter what
      // the feature checkbox says) instead of the feature-level check its own
      // sidebar entry advertises — caught 2026-08-31 when a real per-role
      // grant correctly 403'd on the OTHER submodules but not this one.
      if (item.submodules) {
        for (const sub of item.submodules) {
          add(sub.path, item.module, sub.feature);
        }
      }
      add(item.path, item.module, item.feature);
    }
  }
  return index;
}

const routePermissionIndex = buildRoutePermissionIndex();

/**
 * Resolve which {module, feature} a URL path requires, using the same
 * path -> module/feature associations the Sidebar renders from. Used by
 * ProtectedRoute / RoleBasedLayout to gate direct navigation the same way
 * the sidebar already gates what's shown.
 *
 * Returns null when the path isn't governed by any module/feature (e.g.
 * /profile, /dashboard, /login) — those stay "authenticated access only",
 * unchanged from prior behavior.
 */
export function getRoutePermission(pathname) {
  if (!pathname) return null;
  const cleanPath = pathname.split('?')[0];

  // Self-service: someone's own attendance, leave, payslips and documents. There's
  // nothing to grant; the role check on the route still applies (2026-11-11).
  if (cleanPath.startsWith('/hrms/Employee/')) return null;

  const exact = routePermissionIndex.get(cleanPath);
  if (exact) return exact;

  // Longest-prefix ancestor match — covers detail/sub-pages (e.g. `/qc/jobs/:id`)
  // and pages rendered by a nested internal <Switch> (e.g. everything under
  // `/production/:rest*`) that share a parent's permission but aren't
  // themselves a literal sidebar entry.
  const segments = cleanPath.split('/').filter(Boolean);
  for (let i = segments.length - 1; i > 0; i--) {
    const ancestorPath = '/' + segments.slice(0, i).join('/');
    const match = routePermissionIndex.get(ancestorPath);
    if (match) return match;
  }

  return null;
}
