/** @format */
// Feature 71 (17 Dec 2026): the rest of HR's employee form (docs/client-features-2026-12/71-employee-details-logic.md).
// Add User's extra sections, the same checks as the server (services/people/employeeChecks.js), and the "missing
// details" list on Profile. Bank / PAN / Aadhaar go to the private record (only the person, HR, the Company Admin).
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const MARITAL = ["Single", "Married", "Divorced", "Widowed"];
export const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Feature 79 (19 Dec 2026): Other Details = rows of What / Details / Given on (e.g. a company bank account or mobile given
// to the person), kept with the bank details (only the person, HR, the Company Admin). Same checks as the server's
// cleanOtherDetails (services/people/employeeChecks.js). docs/client-features-2026-12/79-hr-other-details-profile-contact-logic.md
export type OtherRow = { what: string; details: string; givenOn: string };
export const blankOther = (): OtherRow => ({ what: "", details: "", givenOn: "" });
/** The rows someone filled in (all-empty rows dropped), trimmed. */
export const filledOthers = (rows: OtherRow[] = []) => (rows || [])
  .map((r) => ({ what: String(r?.what || "").trim(), details: String(r?.details || "").trim(), givenOn: r?.givenOn || "" }))
  .filter((r) => r.what || r.details || r.givenOn);
/** '' when the rows are fine, else what's wrong. */
export function otherRowsError(rows: OtherRow[] = []) {
  const f = filledOthers(rows);
  if (f.some((r) => !r.what)) return 'Each row needs a "What" (e.g. Company mobile)';
  if (f.some((r) => r.what.length > 80)) return '"What" is 80 characters at most';
  if (f.some((r) => r.details.length > 300)) return "Details are 300 characters at most";
  if (f.length > 20) return "At most 20 rows";
  return "";
}
/** Rows of What / Details / Given on, with add and remove. */
export function OtherRowsEditor({ rows, onChange }: { rows: OtherRow[]; onChange: (r: OtherRow[]) => void }) {
  const list = rows && rows.length ? rows : [blankOther()];
  const put = (i: number, k: keyof OtherRow, v: string) => onChange(list.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const cls = "border rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#49A7F5]/40";
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-12 gap-2 text-[11px] font-bold text-gray-500 uppercase">
        <span className="col-span-4">What</span><span className="col-span-5">Details</span><span className="col-span-2">Given on</span>
      </div>
      {list.map((r, i) => (
        <div key={i} className="grid grid-cols-12 gap-2 items-center">
          <input value={r.what} onChange={(e) => put(i, "what", e.target.value)} placeholder="e.g. Company mobile" maxLength={80} className={`col-span-4 ${cls}`} />
          <input value={r.details} onChange={(e) => put(i, "details", e.target.value)} placeholder="e.g. 98xxxxxx21, Jio SIM" maxLength={300} className={`col-span-5 ${cls}`} />
          <input type="date" value={r.givenOn} onChange={(e) => put(i, "givenOn", e.target.value)} title="Given on (optional)" className={`col-span-2 ${cls} text-xs px-1`} />
          <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} title="Remove this row"
            className="col-span-1 text-gray-400 hover:text-red-600 text-xl leading-none">×</button>
        </div>
      ))}
      {list.length < 20 && (
        <button type="button" onClick={() => onChange([...list, blankOther()])} className="text-xs font-semibold text-[#49A7F5] hover:underline">+ Add a row</button>
      )}
    </div>
  );
}

export const EMPTY_EXTRAS = {
  personalEmail: "", permanentAddress: "", sameAsCurrent: false, relativeName: "", maritalStatus: "", bloodGroup: "",
  emergencyName: "", emergencyRelation: "", emergencyMobile: "", reportingManager2: "", officialMobile: "",
  qualification: "", passingYear: "", previousCompany: "", previousDesignation: "", experienceYears: "",
  monthlySalary: "", bankName: "", accountNumber: "", ifsc: "", pan: "", aadhaar: "", weeklyOff: [] as number[],
  otherDetails: [] as OtherRow[], // feature 79
};
export type Extras = typeof EMPTY_EXTRAS;

const digits = (v: string) => String(v || "").replace(/\D/g, "");
const tenDigits = (v: string) => { const d = digits(v); return d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d; };

/** The same checks as the server. → { field: message } */
export function validateExtras(v: Extras) {
  const e: Record<string, string> = {};
  if (v.personalEmail.trim() && !EMAIL_RE.test(v.personalEmail.trim())) e.personalEmail = "Enter a valid personal email";
  for (const k of ["emergencyMobile", "officialMobile"] as const) if (v[k].trim() && !/^\d{10}$/.test(tenDigits(v[k]))) e[k] = "Must be 10 digits";
  if (v.passingYear.trim() && !(/^\d{4}$/.test(v.passingYear.trim()) && +v.passingYear >= 1950 && +v.passingYear <= new Date().getFullYear() + 1)) e.passingYear = "A year like 2015";
  if (v.experienceYears.trim() && !(Number(v.experienceYears) >= 0 && Number(v.experienceYears) <= 60)) e.experienceYears = "Years, 0 to 60";
  if (v.monthlySalary.trim() && !(Number(v.monthlySalary.replace(/[,\s₹]/g, "")) > 0)) e.monthlySalary = "An amount above 0";
  if (v.accountNumber.trim() && !/^\d{9,18}$/.test(v.accountNumber.replace(/[\s-]/g, ""))) e.accountNumber = "9 to 18 digits";
  if (v.ifsc.trim() && !IFSC_RE.test(v.ifsc.replace(/\s/g, "").toUpperCase())) e.ifsc = "Like SBIN0001234";
  if (v.pan.trim() && !PAN_RE.test(v.pan.replace(/\s/g, "").toUpperCase())) e.pan = "Like ABCDE1234F";
  if (v.aadhaar.trim() && !/^\d{12}$/.test(v.aadhaar.replace(/[\s-]/g, ""))) e.aadhaar_no = "12 digits";
  if (v.weeklyOff.length === 7) e.weeklyOff = "Someone can't be off all seven days";
  { const oe = otherRowsError(v.otherDetails); if (oe) e.otherDetails = oe; } // feature 79
  return e;
}

/** Puts the filled-in extras on Add User's form post. */
export function appendExtras(fd: FormData, v: Extras, currentAddress: string) {
  const perm = v.sameAsCurrent ? currentAddress : v.permanentAddress;
  const put = (k: string, val: string) => { if (String(val || "").trim()) fd.append(k, String(val).trim()); };
  put("permanentAddress", perm);
  for (const k of ["personalEmail", "relativeName", "maritalStatus", "bloodGroup", "emergencyName", "emergencyRelation", "emergencyMobile", "reportingManager2",
    "officialMobile", "qualification", "passingYear", "previousCompany", "previousDesignation", "experienceYears", "monthlySalary",
    "bankName", "accountNumber", "ifsc", "pan", "aadhaar"] as const) put(k, (v as any)[k]);
  if (v.weeklyOff.length) fd.append("weeklyOffDays", JSON.stringify(v.weeklyOff));
  { const others = filledOthers(v.otherDetails); if (others.length) fd.append("otherDetails", JSON.stringify(others)); } // feature 79
}

/** Day ticks; none ticked = the company's weekly off. */
export function WeeklyOffPicker({ value, onChange }: { value: number[]; onChange: (d: number[]) => void }) {
  const toggle = (d: number) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort((a, b) => a - b));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {WEEKDAYS.map((n, d) => (
          <button key={n} type="button" onClick={() => toggle(d)}
            className={`px-3 py-1.5 rounded-md border text-sm ${value.includes(d) ? "bg-[#49A7F5] text-white border-[#49A7F5]" : "bg-white text-gray-700 hover:bg-gray-50"}`}>
            {n.slice(0, 3)}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500">
        {value.length ? `Off every ${[...value].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAYS[d]).join(" & ")}. Payroll counts these as this person's weekly off.` : "Nothing ticked: the company's weekly off (Attendance Policy)."}
      </p>
    </div>
  );
}

const Field = ({ label, error, children, wide }: any) => (
  <div className={wide ? "md:col-span-2" : ""}>
    <Label>{label} <span className="text-[10px] text-gray-400 font-normal">(optional)</span></Label>
    {children}
    {error && <p className="text-sm text-red-500">{error}</p>}
  </div>
);
const Select = ({ value, onChange, options, placeholder }: any) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full h-10 border rounded-md px-3">
    <option value="">{placeholder}</option>
    {options.map((o: any) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);

/** Add User's extra cards: personal / emergency, job extras + weekly off + salary, bank & ID, education & experience. */
export function EmployeeExtrasForm({ value, onChange, errors = {}, managers = [], joiningDate }: {
  value: Extras; onChange: (v: Extras) => void; errors?: Record<string, string>; managers?: any[]; joiningDate?: string;
}) {
  const set = (k: keyof Extras, v: any) => onChange({ ...value, [k]: v });
  const inp = (k: keyof Extras, placeholder = "", extra: any = {}) => (
    <Input value={value[k] as string} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} className={errors[k as string] ? "border-red-500" : ""} {...extra} />
  );
  return (
    <>
      <Card className="max-w-4xl">
        <CardHeader><CardTitle className="text-lg font-medium">Family &amp; Emergency</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Father / Mother / Spouse Name">{inp("relativeName")}</Field>
          <Field label="Marital Status"><Select value={value.maritalStatus} onChange={(v: string) => set("maritalStatus", v)} options={MARITAL} placeholder="Select" /></Field>
          <Field label="Blood Group"><Select value={value.bloodGroup} onChange={(v: string) => set("bloodGroup", v)} options={BLOOD} placeholder="Select" /></Field>
          <Field label="Personal Email" error={errors.personalEmail}>{inp("personalEmail", "name@gmail.com", { type: "email" })}</Field>
          <Field label="Permanent Address" wide>
            <label className="flex items-center gap-2 text-sm text-gray-600 mb-1">
              <input type="checkbox" checked={value.sameAsCurrent} onChange={(e) => set("sameAsCurrent", e.target.checked)} /> Same as the current address
            </label>
            {!value.sameAsCurrent && (
              <textarea value={value.permanentAddress} onChange={(e) => set("permanentAddress", e.target.value)} rows={2}
                className="w-full border rounded-md px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#49A7F5]/40" />
            )}
          </Field>
          <Field label="Emergency Contact Name">{inp("emergencyName")}</Field>
          <Field label="Relation">{inp("emergencyRelation", "e.g. Father")}</Field>
          <Field label="Emergency Contact Number" error={errors.emergencyMobile}>{inp("emergencyMobile", "10-digit mobile", { inputMode: "numeric" })}</Field>
        </CardContent>
      </Card>

      <Card className="max-w-4xl">
        <CardHeader><CardTitle className="text-lg font-medium">Work Details</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Official Mobile (Company)" error={errors.officialMobile}>{inp("officialMobile", "10-digit mobile", { inputMode: "numeric" })}</Field>
          <Field label="Monthly Salary (₹)" error={errors.monthlySalary}>
            {inp("monthlySalary", "e.g. 25000", { inputMode: "numeric" })}
            <p className="text-xs text-gray-400 mt-0.5">Saved as the Salary Structure's Basic; split it later in Salary Structure.</p>
          </Field>
          <Field label="Weekly Off" error={errors.weeklyOff} wide>
            <WeeklyOffPicker value={value.weeklyOff} onChange={(d) => set("weeklyOff", d)} />
            {value.weeklyOff.length > 0 && <p className="text-xs text-gray-400">From the joining date{joiningDate ? ` (${joiningDate})` : ""}. HR can change it later on the profile.</p>}
          </Field>
        </CardContent>
      </Card>

      <Card className="max-w-4xl">
        <CardHeader>
          <CardTitle className="text-lg font-medium">Bank &amp; ID</CardTitle>
          <p className="text-xs text-gray-500 mt-1">Only this person, HR and the Company Admin can see these. Not their manager.</p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Bank Name">{inp("bankName")}</Field>
          <Field label="Bank Account Number" error={errors.accountNumber}>{inp("accountNumber", "", { inputMode: "numeric" })}</Field>
          <Field label="IFSC Code" error={errors.ifsc}>{inp("ifsc", "SBIN0001234")}</Field>
          <Field label="PAN Number" error={errors.pan}>{inp("pan", "ABCDE1234F")}</Field>
          <Field label="Aadhaar Number" error={errors.aadhaar_no}>{inp("aadhaar", "12 digits", { inputMode: "numeric" })}</Field>
        </CardContent>
      </Card>

      <Card className="max-w-4xl">
        <CardHeader>
          <CardTitle className="text-lg font-medium">Other Details</CardTitle>
          <p className="text-xs text-gray-500 mt-1">Things given to this person or worth recording, e.g. a company bank account or a company mobile. Only this person, HR and the Company Admin can see these.</p>
        </CardHeader>
        <CardContent>
          <OtherRowsEditor rows={value.otherDetails} onChange={(r) => set("otherDetails", r)} />
          {errors.otherDetails && <p className="text-sm text-red-500 mt-1">{errors.otherDetails}</p>}
        </CardContent>
      </Card>

      <Card className="max-w-4xl">
        <CardHeader><CardTitle className="text-lg font-medium">Education &amp; Experience</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Highest Qualification">{inp("qualification", "e.g. ITI Fitter, B.Tech")}</Field>
          <Field label="Passing Year" error={errors.passingYear}>{inp("passingYear", "e.g. 2015", { inputMode: "numeric" })}</Field>
          <Field label="Previous Company">{inp("previousCompany")}</Field>
          <Field label="Previous Designation">{inp("previousDesignation")}</Field>
          <Field label="Total Work Experience (Years)" error={errors.experienceYears}>{inp("experienceYears", "e.g. 3.5", { inputMode: "decimal" })}</Field>
        </CardContent>
      </Card>
    </>
  );
}

/** The form's details still empty for this person (Profile, for HR). priv = the private record, when readable. */
export function missingDetails(u: any, priv?: any) {
  const miss: string[] = [];
  const need: [string, any][] = [
    ["Date of Birth", u?.dob], ["Gender", u?.gender], ["Personal Mobile", u?.mobile], ["Official Email", u?.email], ["Personal Email", u?.personalEmail],
    ["Current Address", u?.address], ["Permanent Address", u?.permanentAddress], ["Father / Mother / Spouse Name", u?.relativeName],
    ["Marital Status", u?.maritalStatus], ["Blood Group", u?.bloodGroup], ["Emergency Contact", u?.emergencyContact?.name && u?.emergencyContact?.mobile],
    ["Joining Date", u?.joiningDate], ["Department", u?.departmentId], ["Designation", u?.designationId], ["Reporting Manager", u?.reportingManager],
    ["Reporting Manager 2", u?.reportingManager2], ["Employment Type", u?.employeeType], ["Official Mobile", u?.officialMobile],
    ["Highest Qualification", u?.qualification], ["Passing Year", u?.passingYear], ["Previous Company", u?.previousCompany],
    ["Previous Designation", u?.previousDesignation], ["Total Work Experience", u?.experienceYears ?? null],
  ];
  for (const [label, v] of need) if (v === undefined || v === null || v === "") miss.push(label);
  if (priv) for (const [label, k] of [["Bank Name", "bankName"], ["Bank Account Number", "accountNumber"], ["IFSC Code", "ifsc"], ["PAN Number", "pan"], ["Aadhaar Number", "aadhaar"]]) if (!priv[k]) miss.push(label);
  return miss;
}
