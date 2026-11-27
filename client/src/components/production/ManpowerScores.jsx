// Manpower's "Scores" tab (feature 13, 2026-11-17: the 100-point employee
// scorecard; was feature 10's timing + accuracy score). Production's people and
// teams for a month, the scorecard behind each, conduct notes (recorded here,
// verified by HR) and asking HR for an incentive. Server:
// GET /production-mfg/teams/scores, /teams/scores/person/:id, /incentives, /conduct-notes.
import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/queryClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Award, Search } from 'lucide-react';
import {
  ScoreExplain, PeriodPicker, defaultPeriod, periodQuery, periodLabel, periodReady, GradeChip, num, hoursText, monthName, IncentiveStatus, rupees, dateText,
  noScoreText, NoteStatus, noteTitle, GROUPS,
} from '@/components/score/ScoreParts';
import PersonScoreDialog from '@/components/score/PersonScoreDialog';
import IncentiveDialog from '@/components/score/IncentiveDialog';
import ConductNoteDialog from '@/components/score/ConductNoteDialog';

const LIMIT = 20;
const NOTES = '/api/production-mfg/conduct-notes';

export default function ManpowerScores({ canRequest }) {
  const [period, setPeriod] = useState(defaultPeriod);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [sort, setSort] = useState('low');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [openPerson, setOpenPerson] = useState(null); // { person, name }
  const [asking, setAsking] = useState(null); // { person, name }
  const [noting, setNoting] = useState(null); // { person, name }
  const [refreshKey, setRefreshKey] = useState(0);
  const [reqStatus, setReqStatus] = useState('');
  const [reqPage, setReqPage] = useState(1);
  const [requests, setRequests] = useState(null);

  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 350); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [debounced, sort, period]);

  const q = periodQuery(period);
  useEffect(() => {
    if (!periodReady(period)) return;
    let alive = true;
    setError('');
    apiRequest('GET', `/api/production-mfg/teams/scores?${q}&page=${page}&limit=${LIMIT}&sort=${sort}&search=${encodeURIComponent(debounced)}`)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setError(e?.message || 'Could not load the scores'); });
    return () => { alive = false; };
  }, [q, page, sort, debounced, refreshKey]);

  // Requests searched by the person's name on the server.
  const [reqSearch, setReqSearch] = useState('');
  const [reqQ, setReqQ] = useState('');
  useEffect(() => { const t = setTimeout(() => { setReqQ(reqSearch.trim()); setReqPage(1); }, 350); return () => clearTimeout(t); }, [reqSearch]);
  useEffect(() => {
    let alive = true;
    apiRequest('GET', `/api/production-mfg/incentives?page=${reqPage}&limit=10${reqStatus ? `&status=${reqStatus}` : ''}&search=${encodeURIComponent(reqQ)}`)
      .then((d) => { if (alive) setRequests(d); })
      .catch(() => { if (alive) setRequests({ items: [], total: 0 }); });
    return () => { alive = false; };
  }, [reqPage, reqStatus, reqQ, refreshKey]);

  // Conduct notes about Production's people, paged and searched on the server.
  const [noteStatus, setNoteStatus] = useState('');
  const [notePage, setNotePage] = useState(1);
  const [noteSearch, setNoteSearch] = useState('');
  const [noteQ, setNoteQ] = useState('');
  const [notes, setNotes] = useState(null);
  useEffect(() => { const t = setTimeout(() => { setNoteQ(noteSearch.trim()); setNotePage(1); }, 350); return () => clearTimeout(t); }, [noteSearch]);
  useEffect(() => {
    let alive = true;
    apiRequest('GET', `${NOTES}?page=${notePage}&limit=10${noteStatus ? `&status=${noteStatus}` : ''}&search=${encodeURIComponent(noteQ)}`)
      .then((d) => { if (alive) setNotes(d); })
      .catch(() => { if (alive) setNotes({ items: [], total: 0 }); });
    return () => { alive = false; };
  }, [notePage, noteStatus, noteQ, refreshKey]);

  const people = data?.people || [];
  const teams = (data?.teams || []).slice().sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const pages = Math.max(1, Math.ceil((data?.total || 0) / LIMIT));
  const reqPages = Math.max(1, Math.ceil((requests?.total || 0) / 10));
  const notePages = Math.max(1, Math.ceil((notes?.total || 0) / 10));

  const sendRequest = async ({ month, amount, reason }) => {
    await apiRequest('POST', '/api/production-mfg/incentives', { person: asking.person, month, reason, suggestedAmount: amount });
    setAsking(null);
    setRefreshKey((k) => k + 1);
  };
  const groupText = (p, key) => {
    const g = (p.groups || []).find((x) => x.key === key);
    return g?.points == null ? <span className="text-slate-300">–</span> : <span>{num(g.points)}<span className="text-slate-400">/{g.possible}</span></span>;
  };

  return (
    <div className="space-y-4">
      <Card className="border-none shadow-sm">
        <CardHeader className="border-b border-slate-50 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <Award className="h-5 w-5 text-blue-500" /> Scorecard · {periodLabel(period)}
            </CardTitle>
            <PeriodPicker value={period} onChange={setPeriod} />
          </div>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          <ScoreExplain settings={data?.settings} />
          <div className="flex flex-wrap items-center gap-2">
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
                  <th className="text-left px-3 py-2 font-semibold">Person</th>
                  <th className="text-right px-3 py-2 font-semibold">Score</th>
                  <th className="text-left px-3 py-2 font-semibold">Grade</th>
                  {GROUPS.map((g) => <th key={g.key} className="text-right px-2 py-2 font-semibold" title={g.label}>{g.key}</th>)}
                  <th className="text-right px-3 py-2 font-semibold">Days</th>
                  <th className="text-right px-3 py-2 font-semibold">Steps</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {data && people.length === 0 && (
                  <tr><td colSpan={11} className="px-3 py-6 text-center text-xs text-slate-400">No one in Production for this period.</td></tr>
                )}
                {people.map((p) => (
                  <tr key={p.person} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => setOpenPerson(p)}>
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-400">{p.employeeId}{p.active ? '' : ' · inactive'}{p.noAttendance ? <span className="text-amber-600"> · no attendance recorded</span> : ''}</div>
                    </td>
                    <td className="px-3 py-2 text-right font-bold">{p.score == null ? <span className="text-xs font-normal text-slate-400">{noScoreText(p)}</span> : num(p.score)}</td>
                    <td className="px-3 py-2"><GradeChip grade={p.grade} /></td>
                    {GROUPS.map((g) => <td key={g.key} className="px-2 py-2 text-right text-xs">{groupText(p, g.key)}</td>)}
                    <td className="px-3 py-2 text-right">{num(p.presentDays)}</td>
                    <td className="px-3 py-2 text-right">{p.measuredSteps}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap space-x-1" onClick={(e) => e.stopPropagation()}>
                      {canRequest && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setNoting(p)}>Note</Button>}
                      {canRequest && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setAsking(p)}>Request incentive</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <span>Page {page} of {pages}</span>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          )}
          <p className="text-[11px] text-slate-400">A Attendance & time · B Work performance · C Behaviour & discipline · D Responsibility · E Safety & development. "8/10" = points earned of the points measured.</p>
        </CardContent>
      </Card>

      <Card className="border-none shadow-sm">
        <CardHeader className="border-b border-slate-50 pb-3">
          <CardTitle className="text-base font-semibold text-slate-800">Teams · {periodLabel(period)}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase">
                <th className="text-left px-3 py-2 font-semibold">Team</th>
                <th className="text-right px-3 py-2 font-semibold">Score</th>
                <th className="text-left px-3 py-2 font-semibold">Grade</th>
                <th className="text-right px-3 py-2 font-semibold">People scored</th>
                <th className="text-right px-3 py-2 font-semibold">Hours</th>
              </tr>
            </thead>
            <tbody>
              {data && teams.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-5 text-center text-xs text-slate-400">No team work finished in this period.</td></tr>
              )}
              {teams.map((t) => (
                <tr key={t.team} className="border-b border-slate-50">
                  <td className="px-3 py-2 font-medium">{t.name}{t.active ? '' : <span className="text-xs text-slate-400"> · retired</span>}</td>
                  <td className="px-3 py-2 text-right font-bold">{t.score == null ? <span className="text-xs font-normal text-slate-400">no scores yet</span> : num(t.score)}</td>
                  <td className="px-3 py-2"><GradeChip grade={t.grade} /></td>
                  <td className="px-3 py-2 text-right">{t.people}</td>
                  <td className="px-3 py-2 text-right">{hoursText(t.hours)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-3 py-2 text-[11px] text-slate-400">A team's score = its people's scores, weighted by the hours each worked for the team in the period.</p>
        </CardContent>
      </Card>

      <Card className="border-none shadow-sm">
        <CardHeader className="border-b border-slate-50 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold text-slate-800">Conduct notes{notes?.waiting ? <span className="text-xs font-normal text-amber-700"> · {notes.waiting} waiting for HR</span> : null}</CardTitle>
            <Input value={noteSearch} onChange={(e) => setNoteSearch(e.target.value)} placeholder="Search person" className="h-8 w-48 text-xs ml-auto" />
            <select value={noteStatus} onChange={(e) => { setNoteStatus(e.target.value); setNotePage(1); }} className="h-8 rounded-md border border-slate-200 px-2 text-xs">
              <option value="">All</option>
              <option value="Pending">Waiting for HR</option>
              <option value="Verified">Verified</option>
              <option value="Rejected">Rejected</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="p-4 space-y-1.5">
          {(notes?.items || []).length === 0 && <p className="text-xs text-slate-400">No conduct notes yet. Use "Note" on a person: a concern counts once HR verifies it.</p>}
          {(notes?.items || []).map((n) => (
            <div key={n._id} className="rounded border border-slate-100 px-2.5 py-1.5 text-xs flex flex-wrap items-center gap-2">
              <NoteStatus n={n} pending="Waiting for HR" />
              <span className="font-semibold text-slate-800">{n.personName}</span>
              <span>{noteTitle(n)}</span>
              <span className="text-slate-500">{dateText(n.date)}</span>
              <span className="text-slate-600">· {n.reason}</span>
              {n.status === 'Rejected' && n.decisionReason && <span className="text-red-600">· HR: {n.decisionReason}</span>}
              {n.status === 'Cancelled' && n.cancelReason && <span className="text-slate-500">· cancelled: {n.cancelReason}</span>}
            </div>
          ))}
          {notePages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs pt-1">
              <Button size="sm" variant="outline" disabled={notePage <= 1} onClick={() => setNotePage((p) => p - 1)}>Previous</Button>
              <span>Page {notePage} of {notePages}</span>
              <Button size="sm" variant="outline" disabled={notePage >= notePages} onClick={() => setNotePage((p) => p + 1)}>Next</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-none shadow-sm">
        <CardHeader className="border-b border-slate-50 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold text-slate-800">Incentive requests</CardTitle>
            <Input value={reqSearch} onChange={(e) => setReqSearch(e.target.value)} placeholder="Search person" className="h-8 w-48 text-xs ml-auto" />
            <select value={reqStatus} onChange={(e) => { setReqStatus(e.target.value); setReqPage(1); }} className="h-8 rounded-md border border-slate-200 px-2 text-xs">
              <option value="">All</option>
              <option value="Requested">Waiting for HR</option>
              <option value="AwaitingAdmin">Waiting for Company Admin</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="p-4 space-y-1.5">
          {(requests?.items || []).length === 0 && <p className="text-xs text-slate-400">No incentive requests yet.</p>}
          {(requests?.items || []).map((i) => (
            <div key={i._id} className="rounded border border-slate-100 px-2.5 py-1.5 text-xs flex flex-wrap items-center gap-2">
              <IncentiveStatus i={i} />
              <span className="font-semibold text-slate-800">{i.personName}</span>
              <span>{i.status === 'Approved' ? rupees(i.amount) : i.status === 'AwaitingAdmin' ? `${rupees(i.amount)} ${i.direct ? 'proposed' : 'approved'} by HR, above the cap` : i.suggestedAmount ? `suggested ${rupees(i.suggestedAmount)}` : ''}</span>
              <span className="text-slate-500">paid with {monthName(i.month)}</span>
              {i.reason && <span className="text-slate-600">· {i.reason}</span>}
              <span className="text-slate-400">· {dateText(i.createdAt)}</span>
              {i.status === 'Rejected' && i.rejectReason && <span className="text-red-600">· {i.rejectReason}</span>}
            </div>
          ))}
          {reqPages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs pt-1">
              <Button size="sm" variant="outline" disabled={reqPage <= 1} onClick={() => setReqPage((p) => p - 1)}>Previous</Button>
              <span>Page {reqPage} of {reqPages}</span>
              <Button size="sm" variant="outline" disabled={reqPage >= reqPages} onClick={() => setReqPage((p) => p + 1)}>Next</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <PersonScoreDialog
        url={openPerson ? `/api/production-mfg/teams/scores/person/${openPerson.person}?${q}` : null}
        notesBase={NOTES}
        refreshKey={refreshKey}
        onClose={() => setOpenPerson(null)}
        actions={canRequest && openPerson ? (
          <>
            <Button variant="outline" onClick={() => setNoting(openPerson)}>Conduct note</Button>
            <Button onClick={() => setAsking(openPerson)}>Request incentive</Button>
          </>
        ) : null}
      />
      <IncentiveDialog mode={asking ? 'request' : null} personName={asking?.name} onSubmit={sendRequest} onClose={() => setAsking(null)} />
      <ConductNoteDialog person={noting} url={NOTES} warningsUrl={`${NOTES}/warnings`} deductions={data?.settings?.deductions}
        onClose={() => setNoting(null)} onDone={() => { setNoting(null); setRefreshKey((k) => k + 1); }} />
    </div>
  );
}
