/** @format */
// Feature 71 (17 Dec 2026): the rest of HR's employee form on a person's profile — Family & Emergency, Work Details
// (second manager, official mobile, weekly off), Education & Experience, Bank & ID, and for HR the details still missing.
// docs/client-features-2026-12/71-employee-details-logic.md. Used by HR's Profile and the person's own page.
//   Bank & ID comes from GET /users/:id/private, which answers only the person, HR and the Company Admin (never the
//   Manager), so the card simply isn't there for anyone else. HR changes it (PUT …/private) and the weekly off
//   (PUT …/weekly-off, from a date). The person may edit their own family / education details (PATCH /users/:id).
import { useEffect, useState } from "react";
import axios from "axios";
import { Pencil, X } from "lucide-react";
import { toast } from "@/pages/Alert/Toast";
import { MARITAL, BLOOD, WEEKDAYS, WeeklyOffPicker, missingDetails, OtherRowsEditor, filledOthers, otherRowsError, blankOther } from "./EmployeeExtras";
// Feature 79 (19 Dec 2026): Work Details shows the official email (login) + official mobile (the personal ones are in
// the page's Contact Information); a new Other Details section (rows, with the Bank & ID readers).
// docs/client-features-2026-12/79-hr-other-details-profile-contact-logic.md

const API = import.meta.env.VITE_API_URL;
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const daysText = (d?: number[]) => (d && d.length ? [...d].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => WEEKDAYS[x]).join(" & ") : ""); // Monday-first
/** The entry in force today (latest `from` on or before today). */
const entryNow = (list: any[] = []) => [...list].filter((e) => e?.from && e.from <= today()).sort((a, b) => (a.from < b.from ? -1 : 1)).at(-1) || null;

const Section = ({ title, onEdit, children, note }: any) => (
  <div className="bg-white border rounded-xl shadow-sm p-5 relative">
    <h3 className="text-sm font-bold text-gray-700 mb-1 uppercase tracking-wide">{title}</h3>
    {note && <p className="text-xs text-gray-400 mb-3">{note}</p>}
    {!note && <div className="mb-3" />}
    {onEdit && (
      <button onClick={onEdit} className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 p-1 hover:bg-gray-100 rounded" title="Edit">
        <Pencil size={16} />
      </button>
    )}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
  </div>
);
const Info = ({ label, value }: any) => (
  <div>
    <p className="text-xs font-bold text-gray-400 uppercase tracking-tighter">{label}</p>
    <p className="text-sm font-medium text-gray-800 whitespace-pre-line">{value === 0 ? "0" : value || "—"}</p>
  </div>
);
const Modal = ({ title, onClose, onSave, saving, children, wide }: any) => (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4" onClick={onClose}>
    <div className={`bg-white w-full ${wide ? "max-w-2xl" : "max-w-lg"} rounded-xl flex flex-col max-h-[90vh] shadow-2xl border`} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between px-6 py-4 border-b bg-gray-50">
        <h2 className="text-lg font-bold text-gray-800">{title}</h2>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-700"><X size={20} /></button>
      </div>
      <div className="px-6 py-5 overflow-y-auto flex-1 space-y-4">{children}</div>
      <div className="flex justify-end gap-3 px-6 py-4 border-t">
        <button onClick={onClose} className="px-4 py-2 rounded-lg border text-sm">Cancel</button>
        <button onClick={onSave} disabled={saving} className="px-4 py-2 rounded-lg bg-[#49A7F5] text-white text-sm disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
      </div>
    </div>
  </div>
);
const Text = ({ label, value, onChange, area, ...rest }: any) => (
  <div className="space-y-1">
    <label className="text-xs font-bold text-gray-500 uppercase">{label}</label>
    {area
      ? <textarea value={value ?? ""} onChange={(e) => onChange(e.target.value)} rows={2} className="w-full border rounded-lg px-3 py-2 text-sm" />
      : <input value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" {...rest} />}
  </div>
);
const Pick = ({ label, value, onChange, options }: any) => (
  <div className="space-y-1">
    <label className="text-xs font-bold text-gray-500 uppercase">{label}</label>
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
      <option value="">—</option>
      {options.map((o: any) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  </div>
);

export default function EmployeeDetailsSections({ user, userId, hrEdit = false, selfEdit = false, showMissing = false, onSaved }: {
  user: any; userId: string; hrEdit?: boolean; selfEdit?: boolean; showMissing?: boolean; onSaved: () => void;
}) {
  const token = localStorage.getItem("token");
  const headers = { Authorization: `Bearer ${token}` };
  const [priv, setPriv] = useState<any>(null);
  const [changes, setChanges] = useState<any[]>([]);
  const [companyDays, setCompanyDays] = useState<number[]>([0]);
  const [editing, setEditing] = useState<null | "family" | "work" | "education" | "bank" | "weekly" | "other">(null);
  const [draft, setDraft] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const loadPrivate = () => axios.get(`${API}/users/${userId}/private`, { headers })
    .then((r) => { setPriv(r.data?.private || null); setChanges(r.data?.changes || []); })
    .catch(() => setPriv(null)); // 404 = not theirs to see
  useEffect(() => {
    if (!userId) return;
    loadPrivate();
    axios.get(`${API}/attendance-policy`, { headers }).then((r) => setCompanyDays(r.data?.weeklyOffDays || [0])).catch(() => {});
  }, [userId]);

  const set = (k: string, v: any) => setDraft((d: any) => ({ ...d, [k]: v }));
  const open = (what: typeof editing) => {
    const u = user || {};
    if (what === "family") setDraft({ relativeName: u.relativeName, maritalStatus: u.maritalStatus, bloodGroup: u.bloodGroup, permanentAddress: u.permanentAddress, emergencyName: u.emergencyContact?.name, emergencyRelation: u.emergencyContact?.relation, emergencyMobile: u.emergencyContact?.mobile });
    if (what === "education") setDraft({ qualification: u.qualification, passingYear: u.passingYear ?? "", previousCompany: u.previousCompany, previousDesignation: u.previousDesignation, experienceYears: u.experienceYears ?? "" });
    if (what === "work") setDraft({ email: u.email, officialMobile: u.officialMobile }); // the second manager is with the first, under Job Information
    if (what === "other") setDraft({ rows: (priv?.otherDetails || []).length ? priv.otherDetails.map((r: any) => ({ ...r })) : [blankOther()] });
    if (what === "bank") setDraft({ ...(priv || {}) });
    if (what === "weekly") { const e = entryNow(u.weeklyOff); setDraft({ days: e?.days || [], from: today() }); }
    setEditing(what);
  };
  const save = async () => {
    if (editing === "other") { const oe = otherRowsError(draft.rows); if (oe) { toast({ type: "error", title: "Not saved", message: oe }); return; } }
    setSaving(true);
    try {
      let res: any;
      if (editing === "bank") res = await axios.put(`${API}/users/${userId}/private`, draft, { headers });
      else if (editing === "other") res = await axios.put(`${API}/users/${userId}/private`, { otherDetails: filledOthers(draft.rows) }, { headers });
      else if (editing === "weekly") res = await axios.put(`${API}/users/${userId}/weekly-off`, { days: draft.days, from: draft.from }, { headers });
      else {
        const payload = { ...draft };
        for (const k of Object.keys(payload)) if (payload[k] === undefined || payload[k] === null) payload[k] = "";
        // The official email is the login: sent only when it changed (someone with no login has none; "" must not be saved).
        if (editing === "work" && String(payload.email || "").trim().toLowerCase() === String(user?.email || "").toLowerCase()) delete payload.email;
        res = await axios.patch(`${API}/users/${userId}`, payload, { headers });
      }
      toast({ type: "success", title: "Saved", message: res?.data?.message && editing === "weekly" ? res.data.message : "The changes are saved." });
      if (res?.data?.warnings?.length) toast({ type: "warning", title: "Please check", message: res.data.warnings.join(" ") });
      setEditing(null);
      if (editing === "bank" || editing === "other") loadPrivate();
      onSaved();
    } catch (err: any) {
      toast({ type: "error", title: "Not saved", message: err?.response?.data?.message || "Could not save the changes." });
    } finally {
      setSaving(false);
    }
  };

  const u = user || {};
  const nowEntry = entryNow(u.weeklyOff);
  const weeklyNow = daysText(nowEntry?.days) || `The company's (${daysText(companyDays) || "none"})`;
  const history = [...(u.weeklyOff || [])].sort((a: any, b: any) => (a.from < b.from ? 1 : -1));
  const missing = showMissing && hrEdit ? missingDetails(u, priv) : [];
  const canPersonal = hrEdit || selfEdit;
  // Feature 79: each card names its own last change (the private record logs both).
  const bankChange = changes.find((c: any) => (c.fields || []).some((f: string) => f !== "otherDetails"));
  const otherChange = changes.find((c: any) => (c.fields || []).includes("otherDetails"));

  return (
    <>
      {showMissing && hrEdit && (
        <div className={`border rounded-xl p-4 ${missing.length ? "bg-amber-50 border-amber-200" : "bg-emerald-50 border-emerald-200"}`}>
          <p className="text-sm font-semibold text-gray-800">{missing.length ? `Missing details (${missing.length})` : "All the employee form's details are filled in."}</p>
          {missing.length > 0 && <p className="text-xs text-gray-600 mt-1">{missing.join(" · ")}</p>}
        </div>
      )}

      <Section title="Family & Emergency" onEdit={canPersonal ? () => open("family") : undefined}>
        <Info label="Father / Mother / Spouse" value={u.relativeName} />
        <Info label="Marital Status" value={u.maritalStatus} />
        <Info label="Blood Group" value={u.bloodGroup} />
        <Info label="Permanent Address" value={u.permanentAddress} />
        <Info label="Emergency Contact" value={u.emergencyContact?.name ? `${u.emergencyContact.name}${u.emergencyContact.relation ? ` (${u.emergencyContact.relation})` : ""}${u.emergencyContact.mobile ? ` · ${u.emergencyContact.mobile}` : ""}` : ""} />
      </Section>

      <Section title="Work Details" onEdit={hrEdit ? () => open("work") : undefined}>
        <Info label="Official Email (login)" value={u.email} />
        <Info label="Official Mobile" value={u.officialMobile} />
        <div className="md:col-span-2">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-tighter">Weekly Off</p>
          <p className="text-sm font-medium text-gray-800">{weeklyNow}{nowEntry?.from ? ` · from ${nowEntry.from}` : ""}</p>
          {history.length > 1 && (
            <p className="text-xs text-gray-500 mt-1">History: {history.map((e: any) => `${daysText(e.days) || "the company's"} from ${e.from}`).join(" · ")}</p>
          )}
          {hrEdit && <button onClick={() => open("weekly")} className="mt-2 text-xs font-semibold text-[#49A7F5] hover:underline">Change weekly off</button>}
        </div>
      </Section>

      <Section title="Education & Experience" onEdit={canPersonal ? () => open("education") : undefined}>
        <Info label="Highest Qualification" value={u.qualification} />
        <Info label="Passing Year" value={u.passingYear} />
        <Info label="Previous Company" value={u.previousCompany} />
        <Info label="Previous Designation" value={u.previousDesignation} />
        <Info label="Total Work Experience" value={u.experienceYears !== undefined && u.experienceYears !== null ? `${u.experienceYears} years` : ""} />
      </Section>

      {priv && (
        <Section title="Bank & ID" note="Seen only by this person, HR and the Company Admin." onEdit={hrEdit ? () => open("bank") : undefined}>
          <Info label="Bank Name" value={priv.bankName} />
          <Info label="Account Number" value={priv.accountNumber} />
          <Info label="IFSC Code" value={priv.ifsc} />
          <Info label="PAN Number" value={priv.pan} />
          <Info label="Aadhaar Number" value={priv.aadhaar} />
          {bankChange && <p className="text-xs text-gray-400 md:col-span-2">Last changed by {bankChange.byName || "—"} on {new Date(bankChange.at).toLocaleDateString()} ({(bankChange.fields || []).filter((f: string) => f !== "otherDetails").join(", ")}).</p>}
        </Section>
      )}

      {priv && (
        <Section title="Other Details" note="Things given to or recorded about this person, e.g. a company bank account or mobile. Seen only by this person, HR and the Company Admin." onEdit={hrEdit ? () => open("other") : undefined}>
          {(priv.otherDetails || []).length ? (
            <div className="md:col-span-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs font-bold text-gray-400 uppercase">
                    <th className="py-1 pr-3">What</th><th className="py-1 pr-3">Details</th><th className="py-1">Given on</th>
                  </tr>
                </thead>
                <tbody>
                  {priv.otherDetails.map((r: any, i: number) => (
                    <tr key={i} className="border-t">
                      <td className="py-1.5 pr-3 font-medium text-gray-800">{r.what}</td>
                      <td className="py-1.5 pr-3 text-gray-700 whitespace-pre-line">{r.details || "—"}</td>
                      <td className="py-1.5 text-gray-600 whitespace-nowrap">{r.givenOn ? new Date(`${r.givenOn}T00:00:00`).toLocaleDateString() : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-gray-500 md:col-span-2">None recorded.</p>
          )}
          {otherChange && <p className="text-xs text-gray-400 md:col-span-2">Last changed by {otherChange.byName || "—"} on {new Date(otherChange.at).toLocaleDateString()}.</p>}
        </Section>
      )}

      {editing === "family" && (
        <Modal title="Family & Emergency" onClose={() => setEditing(null)} onSave={save} saving={saving}>
          <Text label="Father / Mother / Spouse Name" value={draft.relativeName} onChange={(v: string) => set("relativeName", v)} />
          <Pick label="Marital Status" value={draft.maritalStatus} onChange={(v: string) => set("maritalStatus", v)} options={MARITAL} />
          <Pick label="Blood Group" value={draft.bloodGroup} onChange={(v: string) => set("bloodGroup", v)} options={BLOOD} />
          <Text label="Permanent Address" value={draft.permanentAddress} onChange={(v: string) => set("permanentAddress", v)} area />
          <Text label="Emergency Contact Name" value={draft.emergencyName} onChange={(v: string) => set("emergencyName", v)} />
          <Text label="Relation" value={draft.emergencyRelation} onChange={(v: string) => set("emergencyRelation", v)} />
          <Text label="Emergency Contact Number" value={draft.emergencyMobile} onChange={(v: string) => set("emergencyMobile", v)} inputMode="numeric" />
        </Modal>
      )}
      {editing === "education" && (
        <Modal title="Education & Experience" onClose={() => setEditing(null)} onSave={save} saving={saving}>
          <Text label="Highest Qualification" value={draft.qualification} onChange={(v: string) => set("qualification", v)} />
          <Text label="Passing Year" value={draft.passingYear} onChange={(v: string) => set("passingYear", v)} inputMode="numeric" />
          <Text label="Previous Company" value={draft.previousCompany} onChange={(v: string) => set("previousCompany", v)} />
          <Text label="Previous Designation" value={draft.previousDesignation} onChange={(v: string) => set("previousDesignation", v)} />
          <Text label="Total Work Experience (Years)" value={draft.experienceYears} onChange={(v: string) => set("experienceYears", v)} inputMode="decimal" />
        </Modal>
      )}
      {editing === "work" && (
        <Modal title="Work Details" onClose={() => setEditing(null)} onSave={save} saving={saving}>
          <Text label="Official Email (login)" value={draft.email} onChange={(v: string) => set("email", v)} type="email" />
          <p className="text-xs text-amber-700 -mt-2">This email is the login. Changing it changes how they sign in.</p>
          <Text label="Official Mobile (Company)" value={draft.officialMobile} onChange={(v: string) => set("officialMobile", v)} inputMode="numeric" />
        </Modal>
      )}
      {editing === "other" && (
        <Modal title="Other Details" onClose={() => setEditing(null)} onSave={save} saving={saving} wide>
          <p className="text-xs text-gray-500">E.g. "Company bank account" · "HDFC …1234, net banking", or "Company mobile" · "98xxxxxx21, Jio SIM". Remove a row when the thing is taken back.</p>
          <OtherRowsEditor rows={draft.rows || []} onChange={(r) => set("rows", r)} />
        </Modal>
      )}
      {editing === "bank" && (
        <Modal title="Bank & ID" onClose={() => setEditing(null)} onSave={save} saving={saving}>
          <Text label="Bank Name" value={draft.bankName} onChange={(v: string) => set("bankName", v)} />
          <Text label="Bank Account Number" value={draft.accountNumber} onChange={(v: string) => set("accountNumber", v)} inputMode="numeric" />
          <Text label="IFSC Code" value={draft.ifsc} onChange={(v: string) => set("ifsc", v)} placeholder="SBIN0001234" />
          <Text label="PAN Number" value={draft.pan} onChange={(v: string) => set("pan", v)} placeholder="ABCDE1234F" />
          <Text label="Aadhaar Number" value={draft.aadhaar} onChange={(v: string) => set("aadhaar", v)} inputMode="numeric" />
        </Modal>
      )}
      {editing === "weekly" && (
        <Modal title="Weekly Off" onClose={() => setEditing(null)} onSave={save} saving={saving}>
          <WeeklyOffPicker value={draft.days || []} onChange={(d) => set("days", d)} />
          <Text label="From" value={draft.from} onChange={(v: string) => set("from", v)} type="date" />
          <p className="text-xs text-gray-500">Days before this date keep the old weekly off. Payroll uses it; a month already processed can't be changed.</p>
        </Modal>
      )}
    </>
  );
}
