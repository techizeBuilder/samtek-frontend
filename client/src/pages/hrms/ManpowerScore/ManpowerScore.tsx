/** @format */
// Employee Performance (feature 13, 2026-11-17; was "Manpower Score", feature 10):
// HR sees every employee's monthly scorecard (100 points: attendance & time,
// work, behaviour & discipline, responsibility, safety & learning), verifies the
// conduct notes department heads send, decides incentive requests, and can give
// an incentive directly (paid with that month's payroll).
// Server: /api/manpower-score (HR permission manpowerScore).
// Rules: server/docs/client-features-2026-11/13-employee-scorecard-logic.md
import { useEffect, useState } from "react";
import { Award, Search } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import PersonPicker, { PickedPerson, personName } from "@/pages/hrms/PersonPicker";
import {
  ScoreExplain, PeriodPicker, defaultPeriod, periodQuery, periodLabel, periodReady, GradeChip,
  num, monthName, IncentiveStatus, rupees, dateText, noScoreText, NoteStatus, noteTitle, GROUPS,
} from "@/components/score/ScoreParts";
import PersonScoreDialog from "@/components/score/PersonScoreDialog";
import IncentiveDialog from "@/components/score/IncentiveDialog";
import ConductNoteDialog, { openNoteFile } from "@/components/score/ConductNoteDialog";

const LIMIT = 20;
const NOTES = "/api/manpower-score/conduct-notes";
type Tab = "scores" | "notes" | "incentives" | "rules";
const RULE_TYPES = ["Behaviour", "Discipline", "Teamwork", "Ownership", "Safety"];
const initialTab = (): Tab => {
  try {
    const t = new URLSearchParams(window.location.search).get("tab");
    return t === "requests" ? "incentives" : t === "notes" ? "notes" : t === "rules" ? "rules" : "scores";
  } catch { return "scores"; }
};

export default function ManpowerScore() {
  const { hasFeatureAccess } = usePermissions();
  const { user } = useAuth();
  const me = String(user?.id || user?._id || "");
  // The Company Admin always may (their permissions start empty; the server lets them too). 18 Nov 2026.
  const isAdmin = user?.role === "Company Admin";
  const canGive = isAdmin || hasFeatureAccess("hrms", "manpowerScore", "add");
  const canDecide = isAdmin || hasFeatureAccess("hrms", "manpowerScore", "edit");
  const [tab, setTab] = useState<Tab>(initialTab);

  // ── Scores ──
  const [period, setPeriod] = useState<any>(defaultPeriod);
  const [department, setDepartment] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState("low");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [openPerson, setOpenPerson] = useState<any>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 350); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [debounced, sort, period, department]);
  const q = periodQuery(period);
  useEffect(() => {
    if (tab !== "scores" || !periodReady(period)) return;
    let alive = true;
    setError("");
    apiRequest("GET", `/api/manpower-score?${q}&page=${page}&limit=${LIMIT}&sort=${sort}&department=${department}&search=${encodeURIComponent(debounced)}`)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setError(e?.message || "Could not load the scores"); });
    return () => { alive = false; };
  }, [tab, q, page, sort, department, debounced, refreshKey]);
  const people: any[] = data?.people || [];
  const pages = Math.max(1, Math.ceil((data?.total || 0) / LIMIT));

  // ── Conduct notes ──
  // Feature 24: the Company Admin's queue is immediate action (no warning first) to approve.
  const [noteStatus, setNoteStatus] = useState(isAdmin ? "AwaitingAdmin" : "Pending");
  const [notePage, setNotePage] = useState(1);
  const [noteSearch, setNoteSearch] = useState("");
  const [noteQ, setNoteQ] = useState("");
  const [notes, setNotes] = useState<any>(null);
  useEffect(() => { const t = setTimeout(() => { setNoteQ(noteSearch.trim()); setNotePage(1); }, 350); return () => clearTimeout(t); }, [noteSearch]);
  useEffect(() => {
    let alive = true;
    apiRequest("GET", `${NOTES}?page=${notePage}&limit=${LIMIT}${noteStatus ? `&status=${noteStatus}` : ""}&search=${encodeURIComponent(noteQ)}`)
      .then((d) => { if (alive) setNotes(d); })
      .catch(() => { if (alive) setNotes({ items: [], total: 0, waiting: 0 }); });
    return () => { alive = false; };
  }, [notePage, noteStatus, noteQ, refreshKey]);
  const notePages = Math.max(1, Math.ceil((notes?.total || 0) / LIMIT));

  // ── Incentives ──
  // Feature 15: what waits for this viewer — the Company Admin decides what's above the cap.
  const waitingStatus = isAdmin ? "AwaitingAdmin" : "Requested";
  const [status, setStatus] = useState(waitingStatus);
  const [incPage, setIncPage] = useState(1);
  const [incentives, setIncentives] = useState<any>(null);
  const [waiting, setWaiting] = useState(0);
  // Searched by the person's name on the server.
  const [incSearch, setIncSearch] = useState("");
  const [incQ, setIncQ] = useState("");
  useEffect(() => { const t = setTimeout(() => { setIncQ(incSearch.trim()); setIncPage(1); }, 350); return () => clearTimeout(t); }, [incSearch]);
  useEffect(() => {
    let alive = true;
    apiRequest("GET", `/api/manpower-score/incentives?page=${incPage}&limit=${LIMIT}${status ? `&status=${status}` : ""}&search=${encodeURIComponent(incQ)}`)
      .then((d) => { if (alive) setIncentives(d); })
      .catch(() => { if (alive) setIncentives({ items: [], total: 0 }); });
    apiRequest("GET", `/api/manpower-score/incentives?status=${waitingStatus}&limit=1`)
      .then((d) => { if (alive) setWaiting(d?.total || 0); })
      .catch(() => {});
    return () => { alive = false; };
  }, [incPage, status, incQ, refreshKey]);
  const incPages = Math.max(1, Math.ceil((incentives?.total || 0) / LIMIT));

  // ── Dialogs ──
  // give: { person?, name? } (no person = pick one); approve / reject: the request.
  const [giving, setGiving] = useState<any>(null);
  const [picked, setPicked] = useState<PickedPerson | null>(null);
  const [deciding, setDeciding] = useState<{ mode: "approve" | "reject"; item: any } | null>(null);
  const [noting, setNoting] = useState<any>(null); // { person, name }
  const [noteAction, setNoteAction] = useState<{ mode: "reject" | "cancel"; note: any } | null>(null);
  const [noteError, setNoteError] = useState("");
  const done = () => setRefreshKey((k) => k + 1);

  const give = async ({ month, amount, reason }: any) => {
    const person = giving?.person || picked?._id;
    if (!person) throw new Error("Choose the person first.");
    await apiRequest("POST", "/api/manpower-score/incentives", { person, month, amount, reason });
    setGiving(null); setPicked(null); done();
  };
  const decide = async ({ month, amount, reason }: any) => {
    if (!deciding) return;
    const id = deciding.item._id;
    if (deciding.mode === "approve") await apiRequest("PUT", `/api/manpower-score/incentives/${id}/approve`, { amount, month });
    else await apiRequest("PUT", `/api/manpower-score/incentives/${id}/reject`, { reason });
    setDeciding(null); done();
  };
  const verify = async (n: any) => {
    setNoteError("");
    try { await apiRequest("PUT", `${NOTES}/${n._id}/verify`); done(); } catch (e: any) { setNoteError(e?.message || "Could not verify"); }
  };
  const groupText = (p: any, key: string) => {
    const g = (p.groups || []).find((x: any) => x.key === key);
    return g?.points == null ? <span className="text-slate-300">–</span> : <span>{num(g.points)}<span className="text-slate-400">/{g.possible}</span></span>;
  };

  return (
    <div className="p-6 space-y-4 bg-slate-50 min-h-screen">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Award className="h-6 w-6 text-blue-600" /> Employee Performance</h1>
          <p className="text-slate-500 text-sm mt-0.5">Each employee's monthly scorecard out of 100, with the reasons behind every mark. Conduct notes count only once someone other than the writer verifies them.</p>
        </div>
        {canGive && <Button onClick={() => { setPicked(null); setGiving({}); }}>Give incentive</Button>}
      </div>

      <div className="flex gap-2 flex-wrap">
        {([
          ["scores", "Scores"],
          ["notes", `Conduct notes${notes?.waiting ? ` (${notes.waiting} waiting)` : ""}${isAdmin && notes?.awaitingAdmin ? ` · ${notes.awaitingAdmin} immediate action for you` : ""}`],
          ["incentives", `Incentives${waiting ? ` (${waiting} waiting)` : ""}`],
          ["rules", "Warning rules"], // feature 24
        ] as [Tab, string][]).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold border ${tab === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"}`}>{label}</button>
        ))}
      </div>

      {tab === "scores" && (
        <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold text-slate-800">Scorecard · {periodLabel(period)}</p>
            <PeriodPicker value={period} onChange={setPeriod} />
          </div>
          <ScoreExplain settings={data?.settings} />
          <div className="flex flex-wrap items-center gap-2">
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
              <option value="">All departments</option>
              {(data?.departments || []).map((d: any) => <option key={d._id} value={d._id}>{d.name} ({d.people})</option>)}
            </select>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or Employee ID" className="pl-8 h-9 w-64" />
            </div>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
              <option value="low">Lowest score first</option>
              <option value="high">Highest score first</option>
            </select>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase">
                  <th className="text-left px-3 py-2">Person</th>
                  <th className="text-left px-3 py-2">Department</th>
                  <th className="text-right px-3 py-2">Score</th>
                  <th className="text-left px-3 py-2">Grade</th>
                  {GROUPS.map((g: any) => <th key={g.key} className="text-right px-2 py-2" title={g.label}>{g.key}</th>)}
                  <th className="text-right px-3 py-2">Days present</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {data && people.length === 0 && (
                  <tr><td colSpan={11} className="px-3 py-6 text-center text-xs text-slate-400">No one to score for this period.</td></tr>
                )}
                {people.map((p) => (
                  <tr key={p.person} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => setOpenPerson(p)}>
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-400">{p.employeeId}{p.active ? "" : " · inactive"}{p.noAttendance ? <span className="text-amber-600"> · no attendance recorded</span> : ""}</div>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">{p.department?.name || "–"}</td>
                    <td className="px-3 py-2 text-right font-bold">
                      {p.score == null ? <span className="text-xs font-normal text-slate-400">{noScoreText(p)}</span> : num(p.score)}
                      {p.score != null && p.possible < 100 && <div className="text-[10px] font-normal text-slate-400">of {p.possible} pts measured</div>}
                    </td>
                    <td className="px-3 py-2"><GradeChip grade={p.grade} /></td>
                    {GROUPS.map((g: any) => <td key={g.key} className="px-2 py-2 text-right text-xs">{groupText(p, g.key)}</td>)}
                    <td className="px-3 py-2 text-right">{num(p.presentDays)}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap space-x-1" onClick={(e) => e.stopPropagation()}>
                      {canGive && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setNoting(p)}>Note</Button>}
                      {canGive && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setGiving(p)}>Give incentive</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((x) => x - 1)}>Previous</Button>
              <span>Page {page} of {pages}</span>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((x) => x + 1)}>Next</Button>
            </div>
          )}
          <p className="text-[11px] text-slate-400">A Attendance & time · B Work performance · C Behaviour & discipline · D Responsibility · E Safety & development. "8/10" = points earned of the points measured. A part that can't be measured is filled in by the other measured parts, never by the conduct points.</p>
        </div>
      )}

      {tab === "notes" && (
        <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-800">Conduct notes</p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
                <Input value={noteSearch} onChange={(e) => setNoteSearch(e.target.value)} placeholder="Search person" className="pl-8 h-9 w-56" />
              </div>
              <select value={noteStatus} onChange={(e) => { setNoteStatus(e.target.value); setNotePage(1); }} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
                <option value="Pending">Waiting to verify</option>
                <option value="AwaitingAdmin">Immediate action, waiting for the Company Admin</option>
                <option value="Verified">Verified (counting)</option>
                <option value="Rejected">Rejected</option>
                <option value="Cancelled">Cancelled</option>
                <option value="">All</option>
              </select>
            </div>
          </div>
          <p className="text-xs text-slate-500">A verified concern takes points off that part in the month of its date; a warning never does. A concern is possible only after the type's warnings (Warning rules tab), except immediate action, which the Company Admin approves. You can't verify a note you wrote yourself. A verified note can be cancelled later with a reason; nothing is deleted.</p>
          {noteError && <p className="text-sm text-red-600">{noteError}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase">
                  <th className="text-left px-3 py-2">Person</th>
                  <th className="text-left px-3 py-2">Note</th>
                  <th className="text-left px-3 py-2">Date</th>
                  <th className="text-left px-3 py-2">What happened</th>
                  <th className="text-left px-3 py-2">Written by</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {(notes?.items || []).length === 0 && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-xs text-slate-400">Nothing here.</td></tr>
                )}
                {(notes?.items || []).map((n: any) => (
                  <tr key={n._id} className="border-b border-slate-50 align-top">
                    <td className="px-3 py-2">
                      <button type="button" className="font-medium text-blue-700 hover:underline text-left" onClick={() => setOpenPerson({ person: n.person, name: n.personName })}>{n.personName}</button>
                      <div className="text-xs text-slate-400">{n.department?.name || ""}</div>
                    </td>
                    <td className="px-3 py-2 text-xs font-semibold">{noteTitle(n)}</td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap">{dateText(n.date)}</td>
                    <td className="px-3 py-2 text-xs max-w-sm">
                      {n.immediate && <div className="text-red-700 font-medium">No warning first: {n.immediateReason}</div>}
                      {n.reason}
                      {n.attachment &&<div><button type="button" className="text-blue-600 underline" onClick={() => openNoteFile(`${NOTES}/${n._id}/file`).catch((e) => setNoteError(e.message))}>{n.attachment.name || "file"}</button></div>}
                      {n.status === "Rejected" && n.decisionReason && <div className="text-red-600">Rejected: {n.decisionReason}</div>}
                      {n.status === "Cancelled" && n.cancelReason && <div className="text-slate-500">Cancelled: {n.cancelReason}</div>}
                    </td>
                    <td className="px-3 py-2 text-xs">{n.recordedByName}<div className="text-slate-400">{dateText(n.createdAt)}</div></td>
                    <td className="px-3 py-2 text-xs"><NoteStatus n={n} />{(n.decidedByName || n.cancelledByName) && <div className="text-slate-400 mt-0.5">{n.cancelledByName || n.decidedByName}</div>}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {canDecide && n.status === "Pending" && String(n.recordedBy) === me && (
                        <span className="text-xs text-slate-400" title="You can't verify a note you wrote yourself.">Someone else verifies</span>
                      )}
                      {/* Feature 24: immediate action (no warning first) — only the Company Admin approves it. */}
                      {canDecide && n.status === "Pending" && n.immediate && !isAdmin && String(n.recordedBy) !== me && (
                        <span className="text-xs text-slate-400">The Company Admin approves</span>
                      )}
                      {canDecide && n.status === "Pending" && String(n.recordedBy) !== me && (!n.immediate || isAdmin) && (
                        <>
                          <Button size="sm" className="h-7 text-xs mr-1" onClick={() => verify(n)}>Verify</Button>
                          <Button size="sm" variant="outline" className="h-7 text-xs text-red-600" onClick={() => setNoteAction({ mode: "reject", note: n })}>Reject</Button>
                        </>
                      )}
                      {canDecide && n.status === "Verified" && (
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setNoteAction({ mode: "cancel", note: n })}>Cancel</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {notePages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs">
              <Button size="sm" variant="outline" disabled={notePage <= 1} onClick={() => setNotePage((x) => x - 1)}>Previous</Button>
              <span>Page {notePage} of {notePages}</span>
              <Button size="sm" variant="outline" disabled={notePage >= notePages} onClick={() => setNotePage((x) => x + 1)}>Next</Button>
            </div>
          )}
        </div>
      )}

      {tab === "rules" && <WarningRules canEdit={canDecide} />}

      {tab === "incentives" && (
        <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-800">Incentives</p>
            <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
              <Input value={incSearch} onChange={(e) => setIncSearch(e.target.value)} placeholder="Search person" className="pl-8 h-9 w-56" />
            </div>
            <select value={status} onChange={(e) => { setStatus(e.target.value); setIncPage(1); }} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
              <option value="Requested">Waiting for a decision</option>
              <option value="AwaitingAdmin">Waiting for Company Admin</option>
              <option value="Approved">Approved / given</option>
              <option value="Rejected">Rejected</option>
              <option value="">All</option>
            </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase">
                  <th className="text-left px-3 py-2">Person</th>
                  <th className="text-left px-3 py-2">Asked by</th>
                  <th className="text-left px-3 py-2">Paid with</th>
                  <th className="text-right px-3 py-2">Amount</th>
                  <th className="text-left px-3 py-2">Score then</th>
                  <th className="text-left px-3 py-2">Reason</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {(incentives?.items || []).length === 0 && (
                  <tr><td colSpan={8} className="px-3 py-6 text-center text-xs text-slate-400">Nothing here.</td></tr>
                )}
                {(incentives?.items || []).map((i: any) => (
                  <tr key={i._id} className="border-b border-slate-50 align-top">
                    <td className="px-3 py-2">
                      <button type="button" className="font-medium text-blue-700 hover:underline text-left" onClick={() => setOpenPerson({ person: i.person, name: i.personName })}>{i.personName}</button>
                      <div className="text-xs text-slate-400">{i.department?.name || ""}</div>
                    </td>
                    <td className="px-3 py-2 text-xs">{i.direct ? `${i.requestedByName || "HR"} (given directly)` : i.requestedByName}<div className="text-slate-400">{dateText(i.createdAt)}</div></td>
                    <td className="px-3 py-2 text-xs">{monthName(i.month)}</td>
                    <td className="px-3 py-2 text-right text-xs">
                      {i.status === "Approved" ? <b>{rupees(i.amount)}</b>
                        : i.status === "AwaitingAdmin" ? <span><b>{rupees(i.amount)}</b><div className="text-slate-400">{i.direct ? "proposed" : "approved"} by {i.forwardedByName || "HR"}</div></span>
                        : i.suggestedAmount ? `suggested ${rupees(i.suggestedAmount)}` : "–"}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {i.scoreSnapshot?.score != null ? <span>{num(i.scoreSnapshot.score)} <GradeChip grade={i.scoreSnapshot.grade || i.scoreSnapshot.band} /></span> : <span className="text-slate-400">no score then</span>}
                    </td>
                    <td className="px-3 py-2 text-xs max-w-xs">{i.reason || "–"}{i.status === "Rejected" && i.rejectReason && <div className="text-red-600">Not approved: {i.rejectReason}</div>}</td>
                    <td className="px-3 py-2 text-xs"><IncentiveStatus i={i} />{i.decidedByName && <div className="text-slate-400 mt-0.5">{i.decidedByName}</div>}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {canDecide && (i.status === "Requested" || (i.status === "AwaitingAdmin" && isAdmin)) && (
                        <>
                          <Button size="sm" className="h-7 text-xs mr-1" onClick={() => setDeciding({ mode: "approve", item: i })}>Approve</Button>
                          <Button size="sm" variant="outline" className="h-7 text-xs text-red-600" onClick={() => setDeciding({ mode: "reject", item: i })}>Reject</Button>
                        </>
                      )}
                      {i.status === "AwaitingAdmin" && !isAdmin && <span className="text-xs text-slate-400">Company Admin decides</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {incPages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs">
              <Button size="sm" variant="outline" disabled={incPage <= 1} onClick={() => setIncPage((x) => x - 1)}>Previous</Button>
              <span>Page {incPage} of {incPages}</span>
              <Button size="sm" variant="outline" disabled={incPage >= incPages} onClick={() => setIncPage((x) => x + 1)}>Next</Button>
            </div>
          )}
        </div>
      )}

      <PersonScoreDialog
        url={openPerson ? `/api/manpower-score/person/${openPerson.person}?${q}` : null}
        notesBase={NOTES}
        refreshKey={refreshKey}
        onClose={() => setOpenPerson(null)}
        actions={canGive && openPerson ? (
          <>
            <Button variant="outline" onClick={() => setNoting(openPerson)}>Conduct note</Button>
            <Button onClick={() => setGiving(openPerson)}>Give incentive</Button>
          </>
        ) : null}
      />
      <ConductNoteDialog byVerifier canImmediate person={noting} url={NOTES} warningsUrl={`${NOTES}/warnings`} deductions={data?.settings?.deductions}
        onClose={() => setNoting(null)} onDone={() => { setNoting(null); done(); }} />
      <ReasonDialog
        open={!!noteAction}
        title={noteAction?.mode === "cancel" ? `Cancel the note on ${noteAction?.note?.personName}` : `Reject the note on ${noteAction?.note?.personName}`}
        hint={noteAction?.mode === "cancel" ? "It stops counting from now. The note and why it was cancelled stay on record." : "It never counts. The person who wrote it is told why."}
        onClose={() => setNoteAction(null)}
        onSubmit={async (reason: string) => {
          if (!noteAction) return;
          await apiRequest("PUT", `${NOTES}/${noteAction.note._id}/${noteAction.mode}`, { reason });
          setNoteAction(null); done();
        }}
      />
      <IncentiveDialog
        mode={giving ? "give" : null}
        personName={giving?.name || ""}
        capUrl={(m: string) => { const p = giving?.person || picked?._id; return p ? `/api/manpower-score/incentives/cap?person=${p}&month=${m}` : null; }}
        onSubmit={give}
        onClose={() => { setGiving(null); setPicked(null); }}
      >
        {giving && !giving.person && (
          <div>
            <label className="text-xs font-semibold text-slate-600">Person</label>
            {picked ? (
              <div className="mt-1 flex items-center justify-between rounded-md border border-slate-200 px-2 py-1.5 text-sm">
                <span>{personName(picked)}{picked.employeeId ? ` · ${picked.employeeId}` : ""}</span>
                <button type="button" className="text-xs text-blue-600" onClick={() => setPicked(null)}>Change</button>
              </div>
            ) : (
              <PersonPicker value={picked} onChange={setPicked} />
            )}
          </div>
        )}
      </IncentiveDialog>
      <IncentiveDialog
        mode={deciding?.mode || null}
        personName={deciding?.item?.personName}
        initial={deciding ? { month: deciding.item.month, amount: deciding.item.status === "AwaitingAdmin" ? deciding.item.amount : deciding.item.suggestedAmount } : {}}
        capUrl={(m: string) => (deciding ? `/api/manpower-score/incentives/cap?person=${deciding.item.person}&month=${m}&except=${deciding.item._id}` : null)}
        onSubmit={decide}
        onClose={() => setDeciding(null)}
      >
        {deciding && (
          <p className="text-xs text-slate-600">
            {deciding.item.direct ? `${deciding.item.requestedByName} wants to give it directly` : `${deciding.item.requestedByName} asked${deciding.item.suggestedAmount ? ` ${rupees(deciding.item.suggestedAmount)}` : ""}`}: {deciding.item.reason || "–"}
            {deciding.item.status === "AwaitingAdmin" && (
              <span className="block mt-1 text-orange-700">
                {deciding.item.forwardedByName || "HR"} {deciding.item.direct ? "proposed" : "approved"} {rupees(deciding.item.amount)}. That's above the cap
                {deciding.item.capCheck?.cap != null ? ` of ${rupees(deciding.item.capCheck.cap)} (${rupees(deciding.item.capCheck.approvedBefore)} already approved that month)` : ""}, so it waits for you.
              </span>
            )}
          </p>
        )}
      </IncentiveDialog>
    </div>
  );
}

function ReasonDialog({ open, title, hint, onSubmit, onClose }: { open: boolean; title: string; hint: string; onSubmit: (r: string) => Promise<void>; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setReason(""); setError(""); } }, [open]);
  const submit = async () => {
    if (!reason.trim()) return setError("Say why.");
    setBusy(true); setError("");
    try { await onSubmit(reason.trim()); } catch (e: any) { setError(e?.message || "Could not save"); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <p className="text-xs text-slate-500">{hint}</p>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" placeholder="Why" />
        {error && <p className="text-xs text-red-600">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Back</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Feature 24 (client, 23 Nov 2026): HR's warning rules — for each type, how many warnings
// before a concern can be recorded (1–5: a warning always comes first), and whether a warning
// counts at once or after HR approves. Changes apply to new notes.
function WarningRules({ canEdit }: { canEdit: boolean }) {
  const [data, setData] = useState<any>(null);
  const [rules, setRules] = useState<any>({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => apiRequest("GET", "/api/manpower-score/warning-rules")
    .then((r) => { setData(r?.data); setRules(r?.data?.rules || {}); })
    .catch((e) => setError(e?.message || "Could not load the rules"));
  useEffect(() => { load(); }, []);
  const set = (t: string, patch: any) => { setSaved(""); setRules((x: any) => ({ ...x, [t]: { ...x[t], ...patch } })); };
  const save = async () => {
    setBusy(true); setError(""); setSaved("");
    try { const r = await apiRequest("PUT", "/api/manpower-score/warning-rules", { rules }); setData(r?.data); setRules(r?.data?.rules || {}); setSaved("Saved. The rules apply to new notes."); }
    catch (e: any) { setError(e?.message || "Could not save"); } finally { setBusy(false); }
  };
  return (
    <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <div>
        <p className="font-semibold text-slate-800">Warning rules</p>
        <p className="text-xs text-slate-500 mt-0.5">
          A warning always comes first: a concern (which takes points off) can be recorded only after a person has had this many warnings
          for that type in the last {data?.months || 3} months. A warning takes nothing off. For something that can't wait, HR can record
          immediate action, which the Company Admin approves. Changes apply to new notes; warnings already given stay as they are.
        </p>
      </div>
      {!data ? <p className="text-xs text-slate-400">{error || "Loading…"}</p> : (
        <table className="w-full text-sm max-w-2xl">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase">
              <th className="text-left px-3 py-2">Type</th>
              <th className="text-left px-3 py-2">Warnings before a concern</th>
              <th className="text-left px-3 py-2">A warning counts</th>
            </tr>
          </thead>
          <tbody>
            {RULE_TYPES.map((t) => (
              <tr key={t} className="border-b border-slate-50">
                <td className="px-3 py-2 font-medium text-slate-700">{t === "Safety" ? "Safety & rules" : t}</td>
                <td className="px-3 py-2">
                  <select disabled={!canEdit} value={rules[t]?.allowed ?? 1} onChange={(e) => set(t, { allowed: Number(e.target.value) })} className="h-8 rounded-md border border-slate-200 px-2 text-sm">
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <select disabled={!canEdit} value={rules[t]?.countsAt || "approval"} onChange={(e) => set(t, { countsAt: e.target.value })} className="h-8 rounded-md border border-slate-200 px-2 text-sm">
                    <option value="approval">After HR approves</option>
                    <option value="once">At once</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data?.savedByName && <p className="text-[11px] text-slate-400">Last saved by {data.savedByName}{data.updatedAt ? `, ${new Date(data.updatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""}</p>}
      {error && data && <p className="text-xs text-red-600">{error}</p>}
      {saved && <p className="text-xs text-emerald-700">{saved}</p>}
      {canEdit && data && <Button onClick={save} disabled={busy}>{busy ? "Saving..." : "Save rules"}</Button>}
    </div>
  );
}
