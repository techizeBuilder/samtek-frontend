/** @format */

import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { toast } from "../Alert/Toast";
import { Eye, EyeOff, Upload, Download, X, FileText, AlertCircle, CheckCircle2, Camera, User, Shield, Wrench } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { modulesForRole, PERMISSION_ACTIONS, getDefaultModulesForRole, modulesForCustomRole, customRoleDefaults, isHeadBaseRole } from "@/lib/roleModulesConfig";
import BulkImportDialog from "@/components/inventory/BulkImportDialog";
import { HRMS_ROLES, DEPARTMENT_HEAD_ROLES, COMPANY_ADMIN_ROLES, MANAGER_OPTIONAL_ROLES, roleValue, roleLabel, usesModulePermissionsGrid } from "./loginRoles";
// Feature 71 (17 Dec 2026): the rest of HR's employee form.
import { EmployeeExtrasForm, EMPTY_EXTRAS, validateExtras, appendExtras } from "@/components/users/EmployeeExtras";

const API_BASE = import.meta.env.VITE_API_URL;

// Feature 30 (24 Nov 2026): the Company Admin adds users with this same form (forCompanyAdmin):
// always with a login, admin and Head roles only, no Bulk Import, back to Roles & Permissions.
export default function AddUser({ forCompanyAdmin = false }: { forCompanyAdmin?: boolean } = {}) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const token = localStorage.getItem("token");


  const [headPermissionModules, setHeadPermissionModules] = useState<any[]>([]);
  const [showPassword, setShowPassword] = useState(false);

  // No login (2026-11-06): the same details, no password or role, email optional,
  // and Aadhaar required, because they can't upload it themselves. Nothing is picked
  // at first: a login is real access, so it must be chosen, never fallen into.
  const [hasLogin, setHasLogin] = useState<boolean | null>(forCompanyAdmin ? true : null);
  const [docFiles, setDocFiles] = useState<Record<string, File>>({});
  const [docTypes, setDocTypes] = useState<{ key: string; label: string }[]>([{ key: "AADHAAR", label: "Aadhaar Card" }]);
  useEffect(() => {
    // The same list as Document Verification, with Aadhaar first because it's required.
    axios
      .get(`${API_BASE}/admin-settings/hrms-document-types`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        const types = Array.isArray(res.data?.data) ? res.data.data : [];
        const others = types.filter((t: any) => t.key !== "AADHAAR");
        setDocTypes([types.find((t: any) => t.key === "AADHAAR") || { key: "AADHAAR", label: "Aadhaar Card" }, ...others]);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [loginChoiceMissing, setLoginChoiceMissing] = useState(false);

  /* ================= PROFILE PICTURE ================= */
  const [profilePicFile, setProfilePicFile] = useState<File | null>(null);
  const [profilePicPreview, setProfilePicPreview] = useState<string | null>(null);
  const profilePicRef = useRef<HTMLInputElement>(null);

  /* ================= BULK IMPORT ================= */
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false); // feature 71: fill from the employee form

  /* ================= BASIC INFORMATION ================= */
  const [formData, setFormData] = useState({
    deviceCode: "",
    name: "",
    email: "",
    mobile: "",
    ivrNumber: "",
    address: "",
    gender: "",
    dob: "",
    joiningDate: "",
    password: "",
    role: "",
    companyId: "",
    branchId: "",
    departmentId: "",
    designationId: "",
    isTrainee: false,
    serviceZone: "",
    technicianSkills: [] as string[],
  });

  /* ================= COMPANY & JOB ================= */
  const [job, setJob] = useState({
    managerId: "",
    employmentType: "",
  });
  const [extras, setExtras] = useState(EMPTY_EXTRAS); // feature 71

  /* ================= DROPDOWNS ================= */
  const [companies, setCompanies] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [managers, setManagers] = useState<any[]>([]);
  // Custom roles added via Admin Settings > HRMS Setting > Role Setting —
  // labels only, shown alongside the built-in roles below.
  const [customRoles, setCustomRoles] = useState<{ _id: string; name: string; isBuiltIn: boolean; baseRole?: string; allowed?: any[]; needsApproval?: boolean }[]>([]);
  const [employeeIdPreview, setEmployeeIdPreview] = useState<string>("");

  const [errors, setErrors] = useState<any>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Managers
    axios
      .get(`${API_BASE}/users?role=Manager`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => setManagers(res.data?.data?.users || res.data?.users || []))
      .catch(() => setManagers([]));

    // Companies
    axios
      .get(`${API_BASE}/companies`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        const comps = res.data?.companies || [];
        setCompanies(comps);
      })
      .catch(() => setCompanies([]));

    // Custom roles (Admin Settings > HRMS Setting > Role Setting)
    axios
      .get(`${API_BASE}/admin-settings/roles`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => setCustomRoles((res.data?.data || []).filter((r: any) => !r.isBuiltIn)))
      .catch(() => setCustomRoles([]));
  }, []);

  /* ================= CASCADING FETCHES ================= */
  // Unit auto-derives from selected Company (no separate Branch/Unit records exist yet)
  useEffect(() => {
    if (formData.companyId) {
      const selectedComp = companies.find(c => c._id === formData.companyId);
      if (selectedComp) {
        setBranches([{ _id: selectedComp._id, name: selectedComp.unitName || "Unnamed Unit" }]);
      }

      // Also fetch employee ID preview
      axios
        .get(`${API_BASE}/users/generate-employee-id?companyId=${formData.companyId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .then((res) => setEmployeeIdPreview(res.data.employeeId))
        .catch(() => setEmployeeIdPreview(""));
    } else {
      setBranches([]);
      setEmployeeIdPreview("");
    }
    // Set Unit and reset the levels that cascade from it, in a single update
    setFormData(prev => ({
      ...prev,
      branchId: formData.companyId || "",
      departmentId: "",
      designationId: "",
    }));
  }, [formData.companyId, companies]);

  // Fetch Departments linked to the selected Unit/Company
  useEffect(() => {
    if (formData.companyId) {
      axios
        .get(`${API_BASE}/departments?companyId=${formData.companyId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .then((res) => setDepartments(res.data || []))
        .catch(() => setDepartments([]));
    } else {
      setDepartments([]);
    }
  }, [formData.companyId]);

  // Fetch Designations linked to the selected Department
  useEffect(() => {
    if (formData.departmentId) {
      axios
        .get(`${API_BASE}/designations?companyId=${formData.companyId}&departmentId=${formData.departmentId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .then((res) => setDesignations(res.data || []))
        .catch(() => setDesignations([]));
    } else {
      setDesignations([]);
    }
    // Reset lower level
    setFormData(prev => ({ ...prev, designationId: "" }));
  }, [formData.departmentId]);

  // Feature 30: on the Company Admin's form an HR Admin gets the grid too (HR's pages ticked).
  // A Company Admin never does: their pages come with the role, and the server gives them.
  const showsGrid = (role: string) =>
    usesModulePermissionsGrid(role) || (forCompanyAdmin && role === "HR-Admin");
  // Feature 34 (26 Nov 2026): a custom role is a cut-down version of one built-in role. The Role box
  // keeps its name; the rules (IVR, technician, manager) follow its base role, and the grid shows
  // only what it allows. Saved as the base role + customRoleId.
  const selectedCustom = customRoles.find((r) => r.name === formData.role && r.baseRole) || null;
  const rr = selectedCustom?.baseRole || formData.role;
  const gridShown = !!selectedCustom || showsGrid(formData.role);
  const managerOptional = forCompanyAdmin
    ? MANAGER_OPTIONAL_ROLES.includes(rr)
    : rr === "Manager";

  // The Company Admin adds people to their own company only: pick it for them.
  useEffect(() => {
    if (forCompanyAdmin && companies.length === 1 && !formData.companyId) {
      setFormData((prev) => ({ ...prev, companyId: companies[0]._id }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forCompanyAdmin, companies]);

  // Any role with a real ERP/HRMS module (Head or Employee tier) seeds
  // sensible default Module Permissions as soon as it's picked, same as
  // Company Admin's "Roles & Permissions" page does.
  // Feature 34: a custom role starts with everything it allows.
  useEffect(() => {
    if (selectedCustom) {
      setHeadPermissionModules(customRoleDefaults(selectedCustom));
    } else if (showsGrid(formData.role)) {
      setHeadPermissionModules(getDefaultModulesForRole(formData.role));
    } else {
      setHeadPermissionModules([]);
    }
  }, [formData.role, customRoles]);

  const toggleHeadFeaturePermission = (moduleName: string, featureKey: string, action: string, value: boolean) => {
    setHeadPermissionModules(prev => prev.map(m => {
      if (m.name !== moduleName) return m;
      // A row the role's default list doesn't hold yet is added when first ticked (26 Nov:
      // before, its boxes ignored clicks, e.g. a Sales Head's Task Management, Returns, Damages).
      const features = m.features.some((f: any) => f.key === featureKey)
        ? m.features
        : [...m.features, { key: featureKey, view: false, add: false, edit: false, delete: false }];
      return {
        ...m,
        features: features.map((f: any) => f.key === featureKey ? { ...f, [action]: value } : f)
      };
    }));
  };

  /* ================= PROFILE PICTURE HANDLER ================= */
  const handleProfilePicChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast({ variant: "destructive", title: "Invalid File", description: "Only image files are allowed." });
        return;
      }
      setProfilePicFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setProfilePicPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  /* ================= VALIDATION ================= */
  const validate = () => {
    const e: any = {};

    // Required text fields
    if (!formData.name.trim()) e.name = "Required";
    if (!formData.gender) e.gender = "Required";
    if (hasLogin && !formData.password) e.password = "Required";
    if (hasLogin && !formData.role) e.role = "Required";
    if (hasLogin === false && !docFiles.AADHAAR) e.aadhaar = "Aadhaar is required for someone with no login";
    if (hasLogin === false && !formData.deviceCode.trim()) e.deviceCode = "Device code is required for someone with no login";
    if (!formData.companyId) e.companyId = "Required";
    if (!formData.branchId) e.branchId = "Required";
    if (!formData.departmentId) e.departmentId = "Required";
    if (!formData.designationId) e.designationId = "Required";

    // Email — must be valid format
    if (!formData.email.trim()) {
      if (hasLogin) e.email = "Required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      e.email = "Enter a valid email address (e.g. name@domain.com)";
    }

    // Mobile — exactly 10 digits
    if (!formData.mobile.trim()) {
      e.mobile = "Required";
    } else if (!/^\d{10}$/.test(formData.mobile.trim())) {
      e.mobile = "Mobile must be exactly 10 digits";
    }

    // IVR Extension — required for Sales Employee, digits only if provided
    if (rr === "Sales Employee") {
      if (!formData.ivrNumber.trim()) {
        e.ivrNumber = "IVR Extension is required for Sales Employee";
      } else if (!/^\d+$/.test(formData.ivrNumber.trim())) {
        e.ivrNumber = "IVR Extension must contain only digits";
      }
    } else if (formData.ivrNumber && !/^\d+$/.test(formData.ivrNumber.trim())) {
      e.ivrNumber = "IVR Extension must contain only digits";
    }

    // DOB — required
    if (!formData.dob) e.dob = "Required";

    // Joining Date — required
    if (!formData.joiningDate) e.joiningDate = "Required";

    // Reporting Manager — required for all roles except Manager (and, on the Company Admin's
    // form, HR Admin and Company Admin, who often report to no one in the system)
    if (!managerOptional && !job.managerId) {
      e.managerId = "Required";
    }
    Object.assign(e, validateExtras(extras)); // feature 71

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  /* ================= SUBMIT ================= */
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (hasLogin === null) {
      // The choice is at the top of the form and the button at the bottom.
      setLoginChoiceMissing(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast({
        variant: "destructive",
        title: "Choose Yes or No",
        description: "Does this person get a login? Choose at the top of the form.",
      });
      return;
    }
    if (!validate()) return;

    try {
      setLoading(true);

      const data = new FormData();

      // BASIC
      data.append("fullName", formData.name);
      if (hasLogin || formData.email.trim()) data.append("email", formData.email);
      if (formData.deviceCode.trim()) data.append("deviceCode", formData.deviceCode.trim());
      data.append("mobile", formData.mobile);
      if (formData.ivrNumber) data.append("ivrNumber", formData.ivrNumber);
      if (formData.address) data.append("address", formData.address);
      data.append("gender", formData.gender);
      data.append("dob", formData.dob);
      data.append("joiningDate", formData.joiningDate);
      if (hasLogin) {
        data.append("password", formData.password);
        data.append("role", rr);
        if (selectedCustom) data.append("customRoleId", selectedCustom._id); // feature 34: saved as its base role
        data.append("isTrainee", String(formData.isTrainee));
      }
      // Feature 71: HR's documents for everyone (saved as Verified); Aadhaar is required only with no login.
      Object.entries(docFiles).forEach(([key, file]) => {
        data.append(key === "AADHAAR" ? "aadhaar" : `doc_${key}`, file);
      });
      appendExtras(data, extras, formData.address); // feature 71

      // HIERARCHY
      if (formData.companyId) data.append("companyId", formData.companyId);
      if (formData.branchId) data.append("branchId", formData.branchId);
      if (formData.departmentId) data.append("departmentId", formData.departmentId);
      if (formData.designationId) data.append("designationId", formData.designationId);

      // JOB
      if (job.managerId) data.append("managerId", job.managerId);
      if (job.employmentType) data.append("employmentType", job.employmentType);

      // TECHNICIAN BLOCK
      if (rr === 'Complaint Management Employee') {
        data.append("serviceZone", formData.serviceZone);
        data.append("technicianSkills", JSON.stringify(formData.technicianSkills));
      }

      // PERMISSIONS
      if (gridShown) {
        const permissions = {
          role: rr,
          canAccessAllUnits: false,
          modules: headPermissionModules,
        };
        data.append("permissions", JSON.stringify(permissions));
      }

      // PROFILE PICTURE
      if (profilePicFile) {
        data.append("profilePicture", profilePicFile);
      }

      const res = await axios.post(
        `${API_BASE}/users${hasLogin ? "" : "/manpower"}`,
        data,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data",
          },
        },
      );

      toast({
        // Feature 31: a Head added by HR waits for the Company Admin.
        title: res.data?.pendingApproval ? "Sent for approval" : "User Created",
        description: res.data?.message || "User has been created successfully.",
      });
      if (res.data?.warnings?.length) toast({ title: "Please check", description: res.data.warnings.join(" ") }); // feature 71: a PAN / Aadhaar on someone else
      setExtras(EMPTY_EXTRAS);

      // ✅ RESET FORM
      setHasLogin(forCompanyAdmin ? true : null);
      setDocFiles({});
      setFormData({
        deviceCode: "",
        name: "",
        email: "",
        mobile: "",
        ivrNumber: "",
        address: "",
        gender: "",
        dob: "",
        joiningDate: "",
        password: "",
        role: "",
        companyId: "",
        branchId: "",
        departmentId: "",
        designationId: "",
        isTrainee: false,
        serviceZone: "",
        technicianSkills: [] as string[],
      });

      setJob({
        managerId: "",
        employmentType: "",
      });

      setProfilePicFile(null);
      setProfilePicPreview(null);
      setErrors({});

      setTimeout(() => {
        navigate(forCompanyAdmin ? "/hrms/CompanyAdmin/user-management" : "/hrms/SuperAdmin/employees");
      }, 1500);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "User Creation Failed",
        description:
          error?.response?.data?.message ||
          "Unable to create user. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">Add User</h1>
        <div className="flex items-center gap-2">
        {/* Bulk Import stays HR's (feature 30) */}
        {!forCompanyAdmin && <Button
          variant="outline"
          className="flex items-center gap-2 border-[#49A7F5] text-[#49A7F5] hover:bg-[#49A7F5]/5 transition-all shadow-sm active:scale-95"
          onClick={() => setShowBulkModal(true)}
        >
          <Upload size={18} />
          Bulk Import
        </Button>}
        {/* Feature 71: fill the people already here from HR's employee form (Google Form responses) */}
        {!forCompanyAdmin && <Button
          variant="outline"
          className="flex items-center gap-2 border-[#49A7F5] text-[#49A7F5] hover:bg-[#49A7F5]/5 transition-all shadow-sm active:scale-95"
          onClick={() => setShowDetailsModal(true)}
        >
          <Upload size={18} />
          Fill details from form responses
        </Button>}
        </div>
      </div>

      {/* ================= BASIC INFORMATION ================= */}
      <Card className="max-w-4xl">
        <CardHeader>
          <CardTitle className="text-lg font-medium">Basic Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* The Company Admin always adds someone with a login (feature 30); no-login people are HR's. */}
          {!forCompanyAdmin && <div className="pb-4 border-b">
            <Label>Gets a login <span className="text-red-500">*</span></Label>
            <div className="flex gap-3 mt-2">
              {[
                { value: true, label: "Yes" },
                { value: false, label: "No" },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    setHasLogin(opt.value);
                    setLoginChoiceMissing(false);
                    setErrors({});
                    if (!opt.value) {
                      // Nothing that only applies to a login may go along with it.
                      setFormData((f) => ({ ...f, role: "", password: "", ivrNumber: "", isTrainee: false }));
                    } else {
                      setDocFiles({});
                    }
                  }}
                  className={`px-5 py-2 rounded-md border text-sm font-semibold transition-colors ${hasLogin === opt.value
                    ? "bg-[#49A7F5] text-white border-[#49A7F5]"
                    : "bg-white text-gray-600 border-gray-300 hover:border-[#49A7F5]"
                    }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {loginChoiceMissing && <p className="text-sm text-red-500 mt-2">Choose Yes or No</p>}
            {hasLogin === null && !loginChoiceMissing && (
              <p className="text-xs text-gray-500 mt-2">
                Choose one. The password and role, or the Aadhaar, appear once you do.
              </p>
            )}
            {hasLogin === false && (
              <p className="text-xs text-gray-500 mt-2">
                For labour and staff who only do the work. They can't sign in, and their role is Manpower. Department says where they work, and HR uploads their documents. They can be given a login later from their profile.
              </p>
            )}
          </div>}

          <div className="flex flex-col items-center gap-3 pb-4 border-b">
            <div
              className="relative w-28 h-28 rounded-full border-4 border-[#49A7F5]/30 cursor-pointer group overflow-hidden bg-gray-100 flex items-center justify-center shadow-inner"
              onClick={() => profilePicRef.current?.click()}
            >
              {profilePicPreview ? (
                <img src={profilePicPreview} alt="Profile Preview" className="w-full h-full object-cover" />
              ) : (
                <User size={40} className="text-gray-400" />
              )}
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-full">
                <Camera size={22} className="text-white" />
              </div>
            </div>
            <input
              ref={profilePicRef}
              type="file"
              accept="image/*"
              onChange={handleProfilePicChange}
              className="hidden"
            />
            <div className="text-center">
              <p className="text-sm font-medium text-gray-700">Profile Picture</p>
              <p className="text-xs text-gray-400">Click to upload (JPG, PNG, max 5MB)</p>
              {profilePicFile && (
                <button
                  type="button"
                  onClick={() => { setProfilePicFile(null); setProfilePicPreview(null); }}
                  className="text-xs text-red-500 hover:text-red-700 mt-1 flex items-center gap-1 mx-auto"
                >
                  <X size={12} /> Remove
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-5">
            <div>
              <Label>Full Name <span className="text-red-500">*</span></Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={errors.name ? "border-red-500" : ""}
              />
              {errors.name && <p className="text-sm text-red-500">{errors.name}</p>}
            </div>

            <div>
              <Label>
                {hasLogin === false ? "Email" : "Official Email (login)"} {hasLogin === true && <span className="text-red-500">*</span>}
                {hasLogin === false && <span className="text-[10px] text-gray-400 font-normal">(optional)</span>}
              </Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="name@domain.com"
                className={errors.email ? "border-red-500" : ""}
              />
              {errors.email && <p className="text-sm text-red-500">{errors.email}</p>}
            </div>

            <div>
              <Label>Personal Mobile <span className="text-red-500">*</span></Label>
              <Input
                value={formData.mobile}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setFormData({ ...formData, mobile: val });
                }}
                placeholder="10-digit mobile number"
                maxLength={10}
                inputMode="numeric"
                className={errors.mobile ? "border-red-500" : ""}
              />
              {errors.mobile && <p className="text-sm text-red-500">{errors.mobile}</p>}
            </div>

            <div>
              <Label className="flex items-center gap-1">
                Device Code {hasLogin === false
                  ? <span className="text-red-500">*</span>
                  : <span className="text-[10px] text-gray-400 font-normal">(optional)</span>}
              </Label>
              <Input
                placeholder="e.g. 0005"
                value={formData.deviceCode}
                onChange={(e) => setFormData({ ...formData, deviceCode: e.target.value })}
                className={errors.deviceCode ? "border-red-500" : ""}
              />
              {errors.deviceCode && <p className="text-sm text-red-500">{errors.deviceCode}</p>}
              <p className="text-xs text-gray-400 mt-0.5">This person's code on the attendance device.</p>
            </div>

            {hasLogin && <div>
              <Label className="flex items-center gap-1">
                Acefone IVR Extension
                {rr === "Sales Employee"
                  ? <span className="text-red-500"> *</span>
                  : <span className="text-[10px] text-gray-400 font-normal">(optional)</span>
                }
              </Label>
              <Input
                placeholder="e.g. 0602105320010"
                value={formData.ivrNumber}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "").slice(0, 15);
                  setFormData({ ...formData, ivrNumber: val });
                }}
                inputMode="numeric"
                maxLength={15}
                className={errors.ivrNumber ? "border-red-500" : ""}
              />
              {errors.ivrNumber && <p className="text-sm text-red-500">{errors.ivrNumber}</p>}
              <p className="text-xs text-gray-400 mt-0.5">PHP system ka ivr_number field — Acefone agent extension.</p>
            </div>}
            <div>
              <Label>Gender <span className="text-red-500">*</span></Label>
              <select
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                className={`w-full h-10 border rounded-md px-3 ${errors.gender ? "border-red-500" : ""}`}
              >
                <option value="">Select</option>
                <option>Male</option>
                <option>Female</option>
              </select>
              {errors.gender && <p className="text-sm text-red-500">{errors.gender}</p>}
            </div>

            <div>
              <Label>Date of Birth <span className="text-red-500">*</span></Label>
              <Input
                type="date"
                value={formData.dob}
                onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                className={errors.dob ? "border-red-500" : ""}
              />
              {errors.dob && <p className="text-sm text-red-500">{errors.dob}</p>}
            </div>

            <div>
              <Label>Joining Date <span className="text-red-500">*</span></Label>
              <Input
                type="date"
                value={formData.joiningDate}
                onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                className={errors.joiningDate ? "border-red-500" : ""}
              />
              {errors.joiningDate && <p className="text-sm text-red-500">{errors.joiningDate}</p>}
            </div>

            {hasLogin && <div>
              <Label>Password <span className="text-red-500">*</span></Label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className={errors.password ? "border-red-500 pr-10" : "pr-10"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <p className="text-sm text-red-500">{errors.password}</p>}
            </div>}

            <div className="col-span-2">
              <Label>Current Address</Label>
              <textarea
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Employee's residential address"
                rows={2}
                className="w-full border rounded-md px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#49A7F5]/40"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ================= DOCUMENTS (feature 71: for everyone; Aadhaar required with no login) ================= */}
      {hasLogin !== null && (
        <Card className="max-w-4xl">
          <CardHeader>
            <CardTitle className="text-lg font-medium">Documents</CardTitle>
            <p className="text-xs text-gray-500 mt-1">
              {hasLogin === false ? "They can't upload these themselves. Aadhaar is required. The rest are optional" : "Optional: what HR has in hand (saved as verified)"}, and can be added later on Document Verification. PDF, JPG or PNG, up to 10 MB each.
            </p>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {docTypes.map((dt) => {
              const isAadhaar = dt.key === "AADHAAR";
              const file = docFiles[dt.key];
              return (
                <div key={dt.key}>
                  <Label className="flex items-center gap-1">
                    {dt.label} {isAadhaar && hasLogin === false
                      ? <span className="text-red-500">*</span>
                      : <span className="text-[10px] text-gray-400 font-normal">(optional)</span>}
                  </Label>
                  <Input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      setDocFiles((prev) => {
                        const next = { ...prev };
                        if (picked) next[dt.key] = picked;
                        else delete next[dt.key];
                        return next;
                      });
                    }}
                    className={isAadhaar && errors.aadhaar ? "border-red-500" : ""}
                  />
                  {file && <p className="text-xs text-gray-500 mt-0.5">{file.name}</p>}
                  {isAadhaar && errors.aadhaar && <p className="text-sm text-red-500">{errors.aadhaar}</p>}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* ================= COMPANY & JOB ================= */}
      <Card className="max-w-4xl">
        <CardHeader>
          <CardTitle className="text-lg font-medium">Company &amp; Job Details</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {employeeIdPreview && (
            <div className="col-span-2 p-3 bg-[#49A7F5]/5 border border-[#49A7F5]/20 rounded-xl flex items-center gap-2 mb-2">
              <AlertCircle size={14} className="text-[#49A7F5]" />
              <p className="text-xs font-medium text-[#49A7F5]">
                Next Employee ID: <span className="font-bold">{employeeIdPreview}</span>
              </p>
            </div>
          )}

          <div>
            <Label>Company <span className="text-red-500">*</span></Label>
            <select
              value={formData.companyId}
              onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
              className={`w-full h-10 border rounded-md px-3 ${errors.companyId ? "border-red-500" : ""}`}
            >
              <option value="">Select Company</option>
              {companies.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <Label>Unit <span className="text-red-500">*</span></Label>
            <select
              value={formData.branchId}
              onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
              className={`w-full h-10 border rounded-md px-3 ${errors.branchId ? "border-red-500" : ""}`}
              disabled={!formData.companyId}
            >
              <option value="">Select Unit</option>
              {branches.map((b) => (
                <option key={b._id} value={b._id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div>
            <Label>Department <span className="text-red-500">*</span></Label>
            <select
              value={formData.departmentId}
              onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
              className={`w-full h-10 border rounded-md px-3 ${errors.departmentId ? "border-red-500" : ""}`}
              disabled={!formData.branchId}
            >
              <option value="">Select Department</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
            {errors.departmentId && <p className="text-sm text-red-500">{errors.departmentId}</p>}
          </div>

          <div>
            <Label>Designation <span className="text-red-500">*</span></Label>
            <select
              value={formData.designationId}
              onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
              className={`w-full h-10 border rounded-md px-3 ${errors.designationId ? "border-red-500" : ""}`}
              disabled={!formData.departmentId}
            >
              <option value="">Select Designation</option>
              {designations.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          </div>

          {hasLogin && <div>
            <Label>Role <span className="text-red-500">*</span></Label>
            <select
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              className={`w-full h-10 border rounded-md px-3 ${errors.role ? "border-red-500" : ""}`}
            >
              <option value="">Select Role</option>
              {/* Feature 30: the Company Admin gives admin and Head roles; employee roles are HR's. */}
              <optgroup label={forCompanyAdmin ? "Admins" : "Employee Roles"}>
                {(forCompanyAdmin ? COMPANY_ADMIN_ROLES : HRMS_ROLES).map((role) => (
                  <option key={roleValue(role)} value={roleValue(role)}>{roleLabel(role)}</option>
                ))}
              </optgroup>
              <optgroup label="Department Heads">
                {DEPARTMENT_HEAD_ROLES.map((role) => (
                  <option key={roleValue(role)} value={roleValue(role)}>{roleLabel(role)}</option>
                ))}
              </optgroup>
              {/* Feature 34: HR and the Company Admin both give custom roles (decision M). */}
              {customRoles.length > 0 && (
                <optgroup label="Custom Roles">
                  {customRoles.map((role) => (
                    <option key={role._id} value={role.name} disabled={!role.baseRole}>
                      {role.name}{role.baseRole ? ` (${role.baseRole})` : " (the Company Admin must pick what it's based on)"}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {selectedCustom && (
              <p className="text-xs text-gray-500 mt-1">
                Based on {selectedCustom.baseRole}: only the pages it allows can be ticked below.
                {!forCompanyAdmin && (selectedCustom.needsApproval || isHeadBaseRole(selectedCustom.baseRole)) && " It waits for the Company Admin's approval."}
              </p>
            )}
            {errors.role && <p className="text-sm text-red-500">{errors.role}</p>}
          </div>}

          <div>
            <Label>
              Reporting Manager 1
              {!managerOptional && <span className="text-red-500"> *</span>}
              {managerOptional && <span className="text-gray-400 text-xs font-normal"> (Optional)</span>}
            </Label>
            <select
              value={job.managerId}
              onChange={(e) => setJob({ ...job, managerId: e.target.value })}
              className={`w-full h-10 border rounded-md px-3 ${errors.managerId ? "border-red-500" : ""}`}
            >
              <option value="">
                {managerOptional ? "Select Manager (Optional)" : "Select Manager"}
              </option>
              {managers?.map((m) => (
                <option key={m._id} value={m._id}>{m.fullName || m.name}</option>
              ))}
            </select>
            {errors.managerId && <p className="text-sm text-red-500">{errors.managerId}</p>}
            <p className="text-xs text-gray-400 mt-0.5">Approves their leave, attendance, expenses and reviews their tasks.</p>
          </div>

          {/* Feature 71: the employee form's second manager, next to the first (17 Dec, the user). */}
          {hasLogin !== null && <div>
            <Label>Reporting Manager 2 <span className="text-gray-400 text-xs font-normal">(Optional)</span></Label>
            <select
              value={extras.reportingManager2}
              onChange={(e) => setExtras({ ...extras, reportingManager2: e.target.value })}
              className="w-full h-10 border rounded-md px-3"
            >
              <option value="">Select Manager (Optional)</option>
              {managers?.filter((m) => m._id !== job.managerId).map((m) => (
                <option key={m._id} value={m._id}>{m.fullName || m.name}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-0.5">A record only: approvals stay with Reporting Manager 1.</p>
          </div>}

          <div>
            <Label>Employee Type</Label>
            <select
              value={job.employmentType}
              onChange={(e) => setJob({ ...job, employmentType: e.target.value })}
              className="w-full h-10 border rounded-md px-3"
            >
              <option value="">Select Type (Optional)</option>
              <option value="Full-Time">Full-Time</option>
              <option value="Part-Time">Part-Time</option>
              <option value="Intern">Intern</option>
              <option value="Contract">Contract</option>
            </select>
          </div>

          {hasLogin && <div className="flex items-center space-x-2 pt-8">
            <input
              type="checkbox"
              id="isTrainee"
              checked={formData.isTrainee}
              onChange={(e) => setFormData({ ...formData, isTrainee: e.target.checked })}
              className="w-4 h-4 text-[#49A7F5] border-gray-300 rounded focus:ring-[#49A7F5] cursor-pointer"
            />
            <Label htmlFor="isTrainee" className="cursor-pointer">Is Trainee</Label>
          </div>}
        </CardContent>
      </Card>

      {/* ================= FEATURE 71: THE REST OF HR'S EMPLOYEE FORM ================= */}
      {hasLogin !== null && (
        <EmployeeExtrasForm value={extras} onChange={setExtras} errors={errors} managers={managers} joiningDate={formData.joiningDate} />
      )}

      {/* ================= IVR / CALLING SETTINGS (SALES EMPLOYEE ONLY) ================= */}
      {(rr === 'Sales Employee' || rr === 'Sales Head' || rr === 'Sales') && (
        <Card className="max-w-4xl border border-emerald-200 bg-emerald-50/10">
          <CardHeader className="pb-3 border-b border-emerald-100">
            <CardTitle className="text-lg font-medium text-emerald-900 flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600">
                📞
              </span>
              IVR / Calling Settings
            </CardTitle>
            <p className="text-xs text-emerald-700 mt-1">
              Acefone IVR extension number — yeh field Sales Employee ke click-to-call ke liye zaroori hai.
              Super Admin ne API Key aur Caller ID pehle se set ki hogi.
            </p>
          </CardHeader>
          <CardContent className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <Label className="text-emerald-900 flex items-center gap-1">
                IVR Extension Number
                <span className="text-red-500 text-xs ml-1">(Required for calling)</span>
              </Label>
              <Input
                placeholder="e.g. 0602105320010"
                value={formData.ivrNumber}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "").slice(0, 15);
                  setFormData({ ...formData, ivrNumber: val });
                }}
                inputMode="numeric"
                maxLength={15}
                className="mt-1 border-emerald-300 focus:ring-emerald-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Acefone dashboard se milta hai. Is number pe Sales Employee ka phone ring hoga jab click-to-call kare.
              </p>
            </div>
            <div>
              <Label className="text-emerald-900">Personal Mobile</Label>
              <Input
                placeholder="Employee ka personal mobile number"
                value={formData.mobile}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setFormData({ ...formData, mobile: val });
                }}
                inputMode="numeric"
                maxLength={10}
                className="mt-1 border-emerald-300 focus:ring-emerald-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Personal number — IVR alag hota hai. Customer ko Caller ID (company number) dikhti hai.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ================= TECHNICIAN SETTINGS (CONDITIONAL) ================= */}
      {rr === 'Complaint Management Employee' && (
        <Card className="max-w-4xl border border-indigo-200 bg-indigo-50/10">
          <CardHeader className="pb-3 border-b border-indigo-100">
            <CardTitle className="text-lg font-medium text-indigo-900 flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-600">
                <Wrench size={16} />
              </span>
              Service & Technician Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <Label className="text-indigo-900">Service Zone / Region</Label>
              <Input
                placeholder="e.g., North Zone, Alpha Unit, All"
                value={formData.serviceZone}
                onChange={(e) => setFormData({ ...formData, serviceZone: e.target.value })}
                className="mt-1 border-indigo-200 focus:ring-indigo-500"
              />
              <p className="text-xs text-gray-500 mt-1">Leave blank to default to their assigned Unit.</p>
            </div>
            <div>
              <Label className="text-indigo-900 mb-2 block">Specialized Skills</Label>
              <div className="flex flex-wrap gap-2 mt-1">
                {['Breakdown', 'Performance Issue', 'Installation', 'Training'].map(skill => {
                  const isSelected = formData.technicianSkills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => {
                        setFormData(prev => ({
                          ...prev,
                          technicianSkills: isSelected
                            ? prev.technicianSkills.filter(s => s !== skill)
                            : [...prev.technicianSkills, skill]
                        }));
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-all ${isSelected
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                        : 'bg-white border-gray-300 text-gray-600 hover:border-indigo-400'
                        }`}
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* A Company Admin's pages come with the role (feature 27); nothing to tick here (feature 30). */}
      {forCompanyAdmin && formData.role === "Company Admin" && (
        <Card className="max-w-4xl border border-[#49A7F5]/30">
          <CardContent className="p-4 text-sm text-gray-600 flex items-center gap-2">
            <Shield size={16} className="text-[#49A7F5]" />
            A Company Admin's pages come with the role.
          </CardContent>
        </Card>
      )}

      {/* ================= MODULE PERMISSIONS (CONDITIONAL) ================= */}
      {gridShown && (
        <Card className="max-w-4xl border border-[#49A7F5]/30">
          <CardHeader className="bg-[#49A7F5]/5 border-b border-[#49A7F5]/10 rounded-t-xl">
            <CardTitle className="text-lg font-medium text-[#49A7F5] flex items-center gap-2">
              <Shield size={18} />
              Module Permissions
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            {(() => {
              const activeModulesForRole: any[] = selectedCustom ? modulesForCustomRole(selectedCustom) : modulesForRole(formData.role);
              if (activeModulesForRole.length === 0) {
                return <p className="text-sm text-gray-400 italic">No module permissions configured for this role.</p>;
              }
              // A role spanning more than one module (e.g. Dispatch Head/Employee,
              // which now covers both Packing and Dispatches) renders as ONE combined
              // card with a sub-heading per module, instead of a separate bordered
              // card per module — it's a single combined role, not two.
              const isCombined = activeModulesForRole.length > 1;
              return (
                <div className={isCombined ? "border rounded-xl p-4" : ""}>
                  {isCombined && (
                    <p className="text-sm font-bold text-gray-800 mb-4">
                      {activeModulesForRole.map((m) => m.label).join(' & ')}
                    </p>
                  )}
                  <div className={isCombined ? "space-y-5" : ""}>
                    {activeModulesForRole.map((module) => {
                      const activeModule = headPermissionModules.find((m) => m.name === module.name);
                      return (
                        <div key={module.name} className={isCombined ? "" : "border rounded-xl p-4"}>
                          <p className={isCombined ? "text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2" : "text-sm font-bold text-gray-800 mb-3"}>
                            {module.label}
                          </p>
                          <div className="hidden md:grid grid-cols-5 gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider pb-2 border-b mb-2">
                            <span>Feature</span>
                            <span className="text-center">View</span>
                            <span className="text-center">Add</span>
                            <span className="text-center">Edit</span>
                            <span className="text-center">Delete</span>
                          </div>
                          {module.features.map((feature) => {
                            const featurePerm: any = activeModule?.features.find((f: any) => f.key === feature.key);
                            return (
                              <div key={feature.key} className="grid grid-cols-2 md:grid-cols-5 gap-2 items-center py-1.5 text-sm border-b border-gray-50 last:border-0">
                                <span className="text-gray-700 col-span-2 md:col-span-1">{feature.label}{feature.key === 'taskManagement' && <span className="block text-[11px] text-amber-700">Off for a Head: their department gets no KRA tasks from them.</span>}</span>
                                {PERMISSION_ACTIONS.map((action) => (
                                  <label key={action} className="flex items-center justify-start md:justify-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={!!featurePerm?.[action]}
                                      disabled={!!feature.allow && !feature.allow[action]} // feature 34: outside the custom role's list
                                      onChange={(e) => toggleHeadFeaturePermission(module.name, feature.key, action, e.target.checked)}
                                      className="w-4 h-4 text-[#49A7F5] rounded border-gray-300 focus:ring-[#49A7F5] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                    />
                                    <span className="md:hidden text-xs text-gray-400 capitalize">{action}</span>
                                  </label>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </CardContent>
        </Card>
      )}

      <div className="flex justify-center pt-6">
        <Button onClick={handleSubmit} disabled={loading} className="bg-[#49A7F5] hover:bg-[#3D96E1] text-white px-10 py-6 text-lg font-bold shadow-lg transition-all active:scale-95">
          Add User
        </Button>
      </div>

      {/* Feature 32 (25 Nov 2026): HR's people import (login and no login), the same window as R&D's imports */}
      {showBulkModal && !forCompanyAdmin && (
        <BulkImportDialog kind="people" onClose={() => setShowBulkModal(false)} />
      )}
      {showDetailsModal && !forCompanyAdmin && (
        <BulkImportDialog kind="peopleDetails" onClose={() => setShowDetailsModal(false)} />
      )}
    </div>
  );
}
