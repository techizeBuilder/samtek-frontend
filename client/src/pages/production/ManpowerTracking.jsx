import ProductName from '@/components/products/ProductName'; // feature 68: name, variant under it
import { productLabel } from '@/lib/productLabel'; // feature 68: one line in sentences
import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useProduction } from '@/contexts/ProductionContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useLocation } from 'wouter';
import WhenPicker, { nowWhen, whenToIso, whenProblem } from '@/components/production/WhenPicker';
import ManpowerScores from '@/components/production/ManpowerScores';
import ListPager from '@/components/ListPager';
import { ScoreValue, gradeTone, num } from '@/components/score/ScoreParts';
import { apiRequest } from '@/lib/queryClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Users, TrendingUp, Wrench, CheckCircle, Clock, Plus, Star, X, Pencil, Archive, Search } from 'lucide-react';

// Shared by the live "Active" board (over context's active-orders) and the
// on-demand "View Full History" query below (over a team's full history) —
// both just need to flatten (order × process) down to one team's assignments.
const assignmentsForTeam = (ordersArr, teamId) =>
  ordersArr.flatMap(o =>
    o.processes
      .filter(p => {
        const pid = p.assignedTeam?._id || p.assignedTeam;
        return pid && String(pid) === String(teamId);
      })
      .map(p => ({ orderId: o.orderId || o._id || o.id, machineName: o.machineName, priority: o.priority, ...p }))
  );

// A team is built from people HR entered (2026-11-11): Production department only,
// never the Production Head, one person in one team; the supervisor is one of them.
// The score isn't typed: it's the month's scorecard (feature 13, 2026-11-17; was feature 10's timing + QC).
const emptyTeam = { name: '', people: [], supervisorPerson: '' };
// Skills are each person's own (2026-11-12): Process Template step names, set by
// Production. A team's skills are everything its people can do.
const skillKey = (s) => String(s || '').trim().toLowerCase();
const unionSkills = (lists) => {
  const seen = new Map();
  lists.forEach(list => (list || []).forEach(s => { const k = skillKey(s); if (k && !seen.has(k)) seen.set(k, s); }));
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
};
// This month's scorecard on a team or person: { score, grade } (a team's = its people's, by hours).
const scored = (s) => typeof s?.score === 'number';

const skillColor = {
  'Job Work': 'bg-purple-100 text-purple-700 border-purple-200',
  'Fabrication': 'bg-blue-100 text-blue-700 border-blue-200',
  'Assembly': 'bg-indigo-100 text-indigo-700 border-indigo-200',
  'Painting': 'bg-pink-100 text-pink-700 border-pink-200',
  'Re-Assembly': 'bg-orange-100 text-orange-700 border-orange-200',
  'Final Testing': 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

export default function ManpowerTracking() {
  const { orders, teams } = useProduction();
  const { hasFeatureAccess } = usePermissions();
  const canAdd = hasFeatureAccess('production', 'manpower', 'add');
  const canEdit = hasFeatureAccess('production', 'manpower', 'edit');
  const canRetire = hasFeatureAccess('production', 'manpower', 'delete');
  const qc = useQueryClient();
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [addTeamOpen, setAddTeamOpen] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState(null);
  const [teamForm, setTeamForm] = useState(emptyTeam);
  const [formError, setFormError] = useState('');
  const [peopleQuery, setPeopleQuery] = useState('');
  const [peopleResults, setPeopleResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const openAdd = () => {
    setEditingTeamId(null);
    setTeamForm(emptyTeam);
    setFormError('');
    setPeopleQuery('');
    setAddTeamOpen(true);
  };
  const openEdit = (team) => {
    setEditingTeamId(String(team._id));
    setTeamForm({
      name: team.name,
      people: (team.peopleInfo || []).map(p => ({ _id: String(p._id), name: p.name, employeeId: p.employeeId, canLogin: p.canLogin, skills: p.skills || [] })),
      supervisorPerson: String((team.peopleInfo || []).find(p => p.supervisor)?._id || ''),
    });
    setFormError('');
    setPeopleQuery('');
    setAddTeamOpen(true);
  };

  // The picker asks the server each time: Production people only.
  useEffect(() => {
    if (!addTeamOpen || peopleQuery.trim().length < 1) { setPeopleResults([]); return; }
    const t = setTimeout(async () => {
      try {
        setSearching(true);
        const res = await apiRequest('GET', `/api/production-mfg/teams/people?search=${encodeURIComponent(peopleQuery.trim())}&limit=20`);
        setPeopleResults(res?.people || []);
      } catch { setPeopleResults([]); } finally { setSearching(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [peopleQuery, addTeamOpen]);

  const addPerson = (p) => {
    setTeamForm(f => f.people.some(x => x._id === String(p._id)) ? f : {
      ...f,
      people: [...f.people, { _id: String(p._id), name: p.name, employeeId: p.employeeId, canLogin: p.canLogin, skills: p.skills || [] }],
      supervisorPerson: f.supervisorPerson || String(p._id),
    });
  };
  const removePerson = (id) => setTeamForm(f => {
    const people = f.people.filter(p => p._id !== id);
    return { ...f, people, supervisorPerson: f.supervisorPerson === id ? (people[0]?._id || '') : f.supervisorPerson };
  });

  const saveTeam = useMutation({
    mutationFn: (body) => editingTeamId
      ? apiRequest('PUT', `/api/production-mfg/teams/${editingTeamId}`, body)
      : apiRequest('POST', '/api/production-mfg/teams', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['production-mfg-teams'] });
      setAddTeamOpen(false);
    },
    onError: (e) => setFormError(e?.message || 'Could not save the team'),
  });
  const retireTeam = useMutation({
    mutationFn: (id) => apiRequest('DELETE', `/api/production-mfg/teams/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['production-mfg-teams'] }),
    onError: (e) => window.alert(e?.message || 'Could not retire the team'),
  });

  const handleSaveTeam = () => {
    setFormError('');
    saveTeam.mutate({
      name: teamForm.name.trim(),
      people: teamForm.people.map(p => p._id),
      supervisorPerson: teamForm.supervisorPerson,
    });
  };

  // The skill list: every Process Template step, with where a BOM uses it In-House.
  const { data: skillData } = useQuery({
    queryKey: ['production-mfg-team-skills'],
    queryFn: () => apiRequest('GET', '/api/production-mfg/teams/skills'),
  });
  const skillCatalog = skillData?.skills || [];

  // One person's skills, edited by Production.
  const [skillsFor, setSkillsFor] = useState(null); // { _id, name, employeeId }
  const [skillPick, setSkillPick] = useState([]);
  const [skillSearch, setSkillSearch] = useState('');
  const [skillError, setSkillError] = useState('');
  const openSkills = (person) => {
    setSkillsFor(person);
    setSkillPick(person.skills || []);
    setSkillSearch('');
    setSkillError('');
  };
  const toggleSkillPick = (name) => setSkillPick(list => list.some(s => skillKey(s) === skillKey(name)) ? list.filter(s => skillKey(s) !== skillKey(name)) : [...list, name]);
  const saveSkills = useMutation({
    mutationFn: () => apiRequest('PUT', `/api/production-mfg/teams/people/${skillsFor._id}/skills`, { skills: skillPick }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['production-mfg-teams'] });
      setSkillsFor(null);
    },
    onError: (e) => setSkillError(e?.message || 'Could not save the skills'),
  });

  // "Today" tab (2026-11-12): every Production person, today's attendance and
  // the step they're on. Open goes to Process Execution at that order and unit.
  const [view, setView] = useState(() => { try { const v = new URLSearchParams(window.location.search).get('view'); return ['today', 'scores'].includes(v) ? v : 'teams'; } catch { return 'teams'; } });
  const [, setLocation] = useLocation();
  const canEditOrders = hasFeatureAccess('production', 'orders', 'edit');
  // Paged and searched on the server (2026-11-13): it grows with headcount.
  const [todaySearch, setTodaySearch] = useState('');
  const [todayQ, setTodayQ] = useState('');
  const [todayPage, setTodayPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setTodayQ(todaySearch.trim()); setTodayPage(1); }, 350); return () => clearTimeout(t); }, [todaySearch]);
  const { data: todayData, refetch: refetchToday } = useQuery({
    queryKey: ['production-mfg-teams-today', todayQ, todayPage],
    queryFn: () => apiRequest('GET', `/api/production-mfg/teams/today?page=${todayPage}&limit=25&search=${encodeURIComponent(todayQ)}`),
    enabled: view === 'today',
    refetchInterval: view === 'today' ? 60000 : false,
  });
  const todayPeople = todayData?.people || [];
  // Feature 7 (2026-11-12): left now, or left at the time they really stopped.
  const [offAsk, setOffAsk] = useState(null); // a Today row
  const [offWhen, setOffWhen] = useState(nowWhen());
  const takeOffToday = async (p, leftAt = null) => {
    try {
      await apiRequest('DELETE', `/api/production-mfg/orders/${p.working.order}/processes/${p.working.stepIndex}/crew/${p.person}?unit=${p.working.unit}${leftAt ? `&leftAt=${encodeURIComponent(leftAt)}` : ''}`);
      refetchToday();
      qc.invalidateQueries({ queryKey: ['production-mfg-orders'] });
    } catch (e) { window.alert(e?.message || 'Could not take them off'); }
  };

  // Skill Matrix rows: each person, grouped under their team — paged and searched
  // on the server (2026-11-13). The key starts with 'production-mfg-teams', so
  // saving skills or a team refreshes it.
  const [matrixSearch, setMatrixSearch] = useState('');
  const [matrixQ, setMatrixQ] = useState('');
  const [matrixPage, setMatrixPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setMatrixQ(matrixSearch.trim()); setMatrixPage(1); }, 350); return () => clearTimeout(t); }, [matrixSearch]);
  const { data: matrixData } = useQuery({
    queryKey: ['production-mfg-teams', 'matrix', matrixQ, matrixPage],
    queryFn: () => apiRequest('GET', `/api/production-mfg/teams/matrix?page=${matrixPage}&limit=25&search=${encodeURIComponent(matrixQ)}`),
    enabled: view === 'teams',
  });
  const matrixRows = matrixData?.rows || [];

  // Active assignments (In Progress / QC Pending) only ever occur on
  // non-Completed orders, so the context's active-orders feed is safe here —
  // this is the live "what's happening right now" board.
  const getActiveAssignments = (teamId) => {
    return assignmentsForTeam(orders, teamId).filter(a => a.status === 'In Progress' || a.status === 'QC Pending');
  };

  const totalTeamMembers = teams.reduce((s, t) => s + t.members.length, 0);
  const totalActiveAssignments = teams.reduce((s, t) => s + getActiveAssignments(t._id || t.id).length, 0);
  const scoredTeams = teams.filter(t => scored(t.score));
  const avgScore = scoredTeams.length ? Math.round((scoredTeams.reduce((s, t) => s + t.score.score, 0) / scoredTeams.length) * 10) / 10 : null;

  const selectedTeam = selectedTeamId ? teams.find(t => String(t._id || t.id) === selectedTeamId) : null;

  // On-demand — fetched only while the history modal is open, over this
  // team's full order history (not just the active window), so old
  // completed assignments still show up here. The server returns one row per
  // step the team was on, a page at a time (2026-11-13).
  const [historyPage, setHistoryPage] = useState(1);
  useEffect(() => { setHistoryPage(1); }, [selectedTeamId]);
  const { data: teamHistoryData, isLoading: teamHistoryLoading } = useQuery({
    queryKey: ['production-mfg-orders', 'team-history', selectedTeamId, historyPage],
    queryFn: () => apiRequest('GET', `/api/production-mfg/teams/${selectedTeamId}/history?page=${historyPage}&limit=20`),
    enabled: !!selectedTeamId && viewDialogOpen,
  });
  const selectedTeamAssignments = selectedTeamId ? (teamHistoryData?.data || []) : [];

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-6 w-6 text-blue-600" /> Manpower Tracking
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">Team performance, skill mapping, and process assignments</p>
        </div>
        {canAdd && (
          <Button onClick={openAdd} className="bg-gradient-to-r from-blue-600 to-purple-600 text-white">
            <Plus className="h-4 w-4 mr-1" /> Add Team
          </Button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="border-none shadow-sm bg-white">
          <CardContent className="p-4">
            <p className="text-2xl font-bold text-slate-800">{teams.length}</p>
            <p className="text-xs text-slate-500 mt-0.5">Production Teams</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-blue-50">
          <CardContent className="p-4">
            <p className="text-2xl font-bold text-blue-700">{totalTeamMembers}</p>
            <p className="text-xs text-blue-500 mt-0.5">Total Manpower</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-amber-50">
          <CardContent className="p-4">
            <p className="text-2xl font-bold text-amber-700">{totalActiveAssignments}</p>
            <p className="text-xs text-amber-500 mt-0.5">Active Assignments</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-emerald-50">
          <CardContent className="p-4">
            <p className={`font-bold text-emerald-700 ${avgScore === null ? 'text-base pt-1.5' : 'text-2xl'}`}>{avgScore === null ? 'Not enough work yet' : avgScore}</p>
            <p className="text-xs text-emerald-500 mt-0.5">Avg team score · this month</p>
          </CardContent>
        </Card>
      </div>

      {/* Teams | Today | Scores */}
      <div className="flex gap-2">
        {[['teams', 'Teams'], ['today', 'Today'], ['scores', 'Scores']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setView(k)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold border ${view === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}`}>{label}</button>
        ))}
      </div>

      {view === 'today' && (
        <Card className="border-none shadow-sm">
          <CardHeader className="border-b border-slate-50 pb-3">
            <CardTitle className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <Clock className="h-5 w-5 text-blue-500" /> Today: who is on which step
            </CardTitle>
            <div className="relative mt-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
              <Input value={todaySearch} onChange={(e) => setTodaySearch(e.target.value)} placeholder="Search name or Employee ID" className="pl-8 h-9 w-64" />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase">
                    <th className="text-left px-5 py-3 font-semibold">Person</th>
                    <th className="text-left px-3 py-3 font-semibold">Team</th>
                    <th className="text-left px-3 py-3 font-semibold">Today</th>
                    <th className="text-left px-3 py-3 font-semibold">Working on</th>
                    <th className="text-left px-3 py-3 font-semibold">Since</th>
                    <th className="px-3 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {todayPeople.length === 0 && (
                    <tr><td colSpan={6} className="px-5 py-6 text-center text-xs text-slate-400">{todayQ ? 'No one matches the search.' : 'No Production people yet.'}</td></tr>
                  )}
                  {todayPeople.map((p) => (
                    <tr key={p.person} className={`border-b border-slate-50 ${!p.working && p.today?.state === 'present' ? 'bg-emerald-50/40' : ''}`}>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-400">{p.employeeId}{p.canLogin ? '' : ' · no login'}</div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">{p.team?.name || <span className="text-slate-400">No team</span>}</td>
                      <td className="px-3 py-3">
                        <span className={`text-xs px-1.5 py-0.5 rounded ${p.today?.state === 'present' ? 'bg-emerald-50 text-emerald-700' : p.today?.state === 'absent' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
                          {p.today?.label}{p.today?.since ? ` ${new Date(p.today.since).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {p.working ? (
                          <span>{p.working.orderNo} · {p.working.partName} · unit {p.working.unit} · <b>{p.working.stepName}</b>{p.working.covering
                            ? <span className="text-purple-600"> (covering for {p.working.covering.name}{p.working.covering.team ? `, ${p.working.covering.team}` : ''})</span>
                            : p.working.borrowed ? <span className="text-purple-600"> (borrowed)</span> : ''}</span>
                        ) : (
                          <span className={p.today?.state === 'present' ? 'font-semibold text-emerald-700' : 'text-slate-400'}>Free</span>
                        )}
                        {/* Feature 9: steps they're planned on (not started yet). */}
                        {p.planned?.length > 0 && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Planned: {p.planned.map((x) => `${x.orderNo} · ${x.stepName}${x.unit > 1 ? ` (unit ${x.unit})` : ''}${x.covering ? ` (covering for ${x.covering.name})` : ''}`).join('; ')}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {p.working ? new Date(p.working.since).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right">
                        {p.working && (
                          <>
                            <Button size="sm" variant="outline" className="h-7 text-xs mr-1" onClick={() => setLocation(`/production/process-execution?order=${p.working.order}&unit=${p.working.unit}`)}>Open</Button>
                            {canEditOrders && (
                              <Button size="sm" variant="outline" className="h-7 text-xs text-red-600" onClick={() => { setOffWhen(nowWhen()); setOffAsk(p); }}>Take off</Button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ListPager page={todayPage} total={todayData?.total} limit={todayData?.limit || 25} onPage={setTodayPage} className="px-5 py-3" />
          </CardContent>
        </Card>
      )}

      {view === 'scores' && <ManpowerScores canRequest={canEdit} />}

      {view === 'teams' && (<>
      {/* Team Cards */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
        {teams.map(team => {
          const tid = team._id || team.id;
          const active = getActiveAssignments(tid);
          // All-time counts from the backend (see getTeams) — independent of
          // the active-orders window, so these don't shrink to "recent only".
          const done = team.assignmentStats?.completed || 0;
          const total = team.assignmentStats?.total || 0;
          return (
            <Card key={tid} className="border-none shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-5">
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm">
                      {team.name.slice(-1)}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900">{team.name}</h3>
                      <p className="text-xs text-slate-500">Supervisor: {team.supervisor}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <ScoreValue s={team.score} />
                    <p className="text-xs text-slate-400">Score · this month</p>
                  </div>
                </div>

                {/* Score bar: only once there's enough work to score */}
                {scored(team.score) && (
                  <div className="mb-4">
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${gradeTone(team.score.grade).bg}`} style={{ width: `${Math.min(100, team.score.score)}%` }} />
                    </div>
                  </div>
                )}

                {/* Members: real people from HR, each with their own skills; flagged if they left Production or were deactivated */}
                <div className="mb-3">
                  <p className="text-xs text-slate-400 mb-1.5">Team Members ({team.members.length})</p>
                  <div className="space-y-1.5">
                    {(team.peopleInfo?.length ? team.peopleInfo : team.members.map(m => ({ name: m }))).map((m, i) => (
                      <div key={String(m._id || m.name) + i} className={`rounded-lg px-2.5 py-1.5 text-xs ${m.inactive || m.notInProduction ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-slate-50 text-slate-700'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium min-w-0">
                            {m.name}{m.employeeId ? ` · ${m.employeeId}` : ''}{m.supervisor ? ' (supervisor)' : ''}{scored(m.score) ? ` · score ${num(m.score.score)} ${m.score.grade}` : ''}
                            {m.canLogin === false ? ' · no login' : ''}
                            {m.inactive ? ' · Inactive' : m.notInProduction ? ' · No longer in Production' : ''}
                          </span>
                          {canEdit && m._id && (
                            <button type="button" onClick={() => openSkills(m)} className="shrink-0 text-[11px] font-semibold text-blue-600 hover:underline">Skills</button>
                          )}
                        </div>
                        {m._id && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {(m.skills || []).length === 0 ? (
                              <span className="text-[11px] text-slate-400 italic">No skills yet</span>
                            ) : m.skills.map(s => {
                              const stale = (m.staleSkills || []).some(x => skillKey(x) === skillKey(s));
                              return (
                                <span key={s} title={stale ? 'No longer a step in the Process Templates' : undefined}
                                  className={`px-1.5 py-0.5 rounded text-[11px] border ${stale ? 'line-through text-slate-400 border-slate-200 bg-white' : 'bg-white text-slate-600 border-slate-200'}`}>{s}</span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  {!team.peopleInfo?.length && (
                    <p className="text-[11px] text-amber-600 mt-1">Old team with typed names. Edit it to pick people from HR.</p>
                  )}
                </div>

                {/* Team skills: everything its people can do, worked out, never typed */}
                <div className="mb-4">
                  <p className="text-xs text-slate-400 mb-1.5">Process Skills <span className="text-slate-300">· from its people</span></p>
                  <div className="flex flex-wrap gap-1">
                    {(team.skills || []).length === 0 ? (
                      <span className="text-xs text-slate-400 italic">None yet. Give the people their skills.</span>
                    ) : team.skills.map(s => (
                      <span key={s} className="px-2 py-0.5 rounded text-xs font-semibold border bg-indigo-50 text-indigo-700 border-indigo-200">{s}</span>
                    ))}
                  </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-2 text-center mb-4">
                  <div className="bg-blue-50 rounded-lg p-2">
                    <p className="text-lg font-bold text-blue-700">{active.length}</p>
                    <p className="text-xs text-blue-500">Active</p>
                  </div>
                  <div className="bg-emerald-50 rounded-lg p-2">
                    <p className="text-lg font-bold text-emerald-700">{done}</p>
                    <p className="text-xs text-emerald-500">Completed</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2">
                    <p className="text-lg font-bold text-slate-700">{total}</p>
                    <p className="text-xs text-slate-500">Total</p>
                  </div>
                </div>

                {/* Active Assignment Highlight */}
                {active.length > 0 && (
                  <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 mb-3">
                    <p className="text-xs font-bold text-blue-700 mb-1.5">Currently Active</p>
                    {active.map((a, i) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800">{a.step}</span>
                        <span className="text-slate-500">{a.orderId}</span>
                        <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${a.status === 'QC Pending' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>{a.status}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={() => { setSelectedTeamId(String(team._id || team.id)); setViewDialogOpen(true); }}>
                    View Full History
                  </Button>
                  {canEdit && (
                    <Button size="sm" variant="outline" className="text-xs" onClick={() => openEdit(team)} title="Edit team">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {canRetire && (
                    <Button
                      size="sm" variant="outline" className="text-xs text-red-600" title="Retire team"
                      onClick={() => { if (window.confirm(`Retire ${team.name}? It leaves Manpower and the team pickers. Orders it worked on keep its name.`)) retireTeam.mutate(String(team._id)); }}
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Skill Matrix */}
      <Card className="border-none shadow-sm">
        <CardHeader className="border-b border-slate-50 pb-3">
          <CardTitle className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <Star className="h-5 w-5 text-amber-500" /> Skill Matrix
          </CardTitle>
          <div className="relative mt-2">
            <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
            <Input value={matrixSearch} onChange={(e) => setMatrixSearch(e.target.value)} placeholder="Search name or Employee ID" className="pl-8 h-9 w-64" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">Person</th>
                  {skillCatalog.map(step => (
                    <th key={step.name} className="text-center px-3 py-3 text-xs font-semibold text-slate-500 whitespace-nowrap" title={step.inTemplates ? undefined : 'No longer in the Process Templates'}>{step.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrixRows.length === 0 && (
                  <tr><td colSpan={skillCatalog.length + 1} className="px-5 py-6 text-center text-xs text-slate-400">{matrixQ ? 'No one matches the search.' : 'No team members yet.'}</td></tr>
                )}
                {matrixRows.map(({ team, person }, i) => {
                  const firstOfTeam = i === 0 || String(matrixRows[i - 1].team._id) !== String(team._id);
                  return (
                    <React.Fragment key={String(team._id) + String(person._id)}>
                      {firstOfTeam && (
                        <tr className="bg-slate-50/60"><td colSpan={skillCatalog.length + 1} className="px-5 py-1.5 text-xs font-semibold text-slate-600">{team.name}</td></tr>
                      )}
                      <tr className="border-b border-slate-50 hover:bg-slate-50">
                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="font-medium text-slate-900">{person.name}{person.supervisor ? ' (supervisor)' : ''}</div>
                          <div className="text-xs text-slate-400">{person.employeeId}</div>
                        </td>
                        {skillCatalog.map(step => (
                          <td key={step.name} className="text-center px-3 py-3">
                            {(person.skills || []).some(s => skillKey(s) === skillKey(step.name)) ? (
                              <CheckCircle className="h-4 w-4 text-emerald-500 mx-auto" />
                            ) : (
                              <span className="w-4 h-4 block mx-auto bg-slate-100 rounded-full" />
                            )}
                          </td>
                        ))}
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ListPager page={matrixPage} total={matrixData?.total} limit={matrixData?.limit || 25} onPage={setMatrixPage} className="px-5 py-3" />
        </CardContent>
      </Card>

      </>)}

      {offAsk && (
        <Dialog open onOpenChange={() => setOffAsk(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>Take {offAsk.name} off {offAsk.working.stepName}</DialogTitle></DialogHeader>
            <div className="py-2 space-y-2">
              <p className="text-xs text-slate-500">{offAsk.working.orderNo} · {offAsk.working.partName} · unit {offAsk.working.unit}. If they stopped before now, say when: their hours stop there.</p>
              <WhenPicker value={offWhen} onChange={setOffWhen} nowLabel="Left now" atLabel="Left at" min={offAsk.working.since} minWhy="they joined" />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOffAsk(null)}>Cancel</Button>
              <Button className="bg-red-600 hover:bg-red-700 text-white" disabled={!!whenProblem(offWhen, offAsk.working.since, 'they joined')}
                onClick={() => { const p = offAsk; setOffAsk(null); takeOffToday(p, whenToIso(offWhen)); }}>Take off</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Add / Edit Team Dialog: people are picked from HR's records */}
      <Dialog open={addTeamOpen} onOpenChange={setAddTeamOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-blue-600" /> {editingTeamId ? 'Edit Team' : 'Add New Team'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">Team Name *</label>
              <Input placeholder="e.g. Team D" value={teamForm.name} onChange={e => setTeamForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">People * <span className="font-normal text-slate-400">(Production department; tick the supervisor)</span></label>
              {teamForm.people.length > 0 && (
                <div className="space-y-1 mb-2">
                  {teamForm.people.map(p => (
                    <div key={p._id} className="flex items-center justify-between border rounded-lg px-3 py-1.5 text-sm">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="radio" name="supervisor" checked={teamForm.supervisorPerson === p._id} onChange={() => setTeamForm(f => ({ ...f, supervisorPerson: p._id }))} />
                        <span className="font-medium">{p.name}</span>
                        <span className="text-xs text-slate-400">{p.employeeId}{p.canLogin === false ? ' · no login' : ''}</span>
                        {teamForm.supervisorPerson === p._id && <span className="text-[10px] font-semibold text-blue-600 uppercase">Supervisor</span>}
                      </label>
                      <button type="button" className="text-slate-400 hover:text-red-600" onClick={() => removePerson(p._id)} title="Take out"><X className="h-4 w-4" /></button>
                    </div>
                  ))}
                </div>
              )}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input className="pl-9" placeholder="Type a name, Employee ID or device code..." value={peopleQuery} onChange={e => setPeopleQuery(e.target.value)} />
              </div>
              {peopleQuery.trim() && (
                <div className="border rounded-lg mt-1 divide-y max-h-48 overflow-y-auto">
                  {searching && peopleResults.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">Searching...</p>}
                  {!searching && peopleResults.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">No one in Production matches.</p>}
                  {peopleResults.map(p => {
                    const picked = teamForm.people.some(x => x._id === String(p._id));
                    const inOther = p.team && String(p.team._id) !== editingTeamId;
                    return (
                      <button
                        key={p._id} type="button" disabled={picked || inOther}
                        onClick={() => addPerson(p)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="font-medium">{p.name}</span>
                        <span className="text-xs text-slate-400 ml-2">
                          {[p.employeeId, p.designation, p.canLogin === false ? 'no login' : ''].filter(Boolean).join(' · ')}
                        </span>
                        {inOther && <span className="text-xs text-amber-600 ml-2">In {p.team.name}</span>}
                        {picked && <span className="text-xs text-blue-600 ml-2">Picked</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-[11px] text-slate-400 mt-1">Someone missing? HR sets their Department to Production. The Production Head isn't listed.</p>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">Process Skills <span className="font-normal text-slate-400">(worked out from its people)</span></label>
              <div className="flex flex-wrap gap-1">
                {unionSkills(teamForm.people.map(p => p.skills)).length === 0 ? (
                  <span className="text-xs text-slate-400 italic">None yet. Each person's skills are set with "Skills" on the team card.</span>
                ) : unionSkills(teamForm.people.map(p => p.skills)).map(s => (
                  <span key={s} className="px-2 py-0.5 rounded text-xs font-semibold border bg-indigo-50 text-indigo-700 border-indigo-200">{s}</span>
                ))}
              </div>
            </div>
          </div>
          {formError && <p className="text-sm text-red-600">{formError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddTeamOpen(false)}>Cancel</Button>
            <Button
              onClick={handleSaveTeam}
              disabled={!teamForm.name.trim() || !teamForm.people.length || !teamForm.supervisorPerson || saveTeam.isPending}
              className="bg-gradient-to-r from-blue-600 to-purple-600 text-white"
            >
              {saveTeam.isPending ? 'Saving...' : editingTeamId ? 'Save Team' : 'Add Team'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One person's skills, from the Process Templates */}
      <Dialog open={!!skillsFor} onOpenChange={(o) => { if (!o) setSkillsFor(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Skills: {skillsFor?.name}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-500">Steps this person can do, from R&amp;D's Process Templates. Stage 5 uses these when a step is given to one person.</p>
          <div className="border rounded-md p-2 bg-slate-50">
            <p className="text-[11px] font-semibold text-slate-500 uppercase mb-1.5">Picked ({skillPick.length})</p>
            <div className="flex flex-wrap gap-1">
              {skillPick.length === 0 ? <span className="text-xs text-slate-400 italic">None picked yet</span> : skillPick.map(s => (
                <span key={s} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-700">
                  {s}
                  <button type="button" onClick={() => toggleSkillPick(s)} className="hover:opacity-70" title="Remove"><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder="Search steps..." value={skillSearch} onChange={e => setSkillSearch(e.target.value)} />
          </div>
          <div className="border rounded-md max-h-72 overflow-y-auto divide-y">
            {skillCatalog.filter(s => !skillSearch.trim() || skillKey(s.name).includes(skillKey(skillSearch))).length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">{skillCatalog.length ? 'No step matches.' : 'No steps in the Process Templates yet. R&D adds them in BOM Management.'}</p>
            ) : skillCatalog.filter(s => !skillSearch.trim() || skillKey(s.name).includes(skillKey(skillSearch))).map(s => (
              <label key={s.name} className="flex items-start gap-2 px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer">
                <input type="checkbox" className="mt-1" checked={skillPick.some(x => skillKey(x) === skillKey(s.name))} onChange={() => toggleSkillPick(s.name)} />
                <span className="min-w-0">
                  <span className="font-medium text-slate-800">{s.name}</span>
                  {!s.inTemplates && <span className="ml-2 text-[10px] font-semibold text-amber-600 uppercase">Not in templates</span>}
                  <span className="block text-[11px] text-slate-500">
                    {s.inHouseIn.length > 0
                      ? <>In-House in: {s.inHouseIn.map(u => `${u.name} (${u.code})`).join(', ')}</>
                      : <span className="text-slate-400">Not In-House in any BOM yet</span>}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {skillError && <p className="text-sm text-red-600">{skillError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSkillsFor(null)}>Cancel</Button>
            <Button onClick={() => { setSkillError(''); saveSkills.mutate(); }} disabled={saveSkills.isPending} className="bg-gradient-to-r from-blue-600 to-purple-600 text-white">
              {saveSkills.isPending ? 'Saving...' : 'Save Skills'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Team History Dialog */}
      <Dialog open={viewDialogOpen && !!selectedTeam} onOpenChange={() => setViewDialogOpen(false)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selectedTeam && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  {selectedTeam.name} — Assignment History
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                {/* Team Info */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-50 rounded-lg p-3 text-center">
                    <ScoreValue s={selectedTeam.score} showParts={false} />
                    <p className="text-xs text-slate-400">Score · this month</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3 text-center">
                    <p className="text-xl font-bold text-slate-800">{selectedTeam.members.length}</p>
                    <p className="text-xs text-slate-400">Members</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3 text-center">
                    <p className="text-xl font-bold text-slate-800">{selectedTeam.assignmentStats?.total || 0}</p>
                    <p className="text-xs text-slate-400">Total Assignments</p>
                  </div>
                </div>

                {/* Every step the team was on, newest order first, paged on the server */}
                {teamHistoryLoading ? (
                  <p className="text-slate-400 text-center py-8">Loading history...</p>
                ) : selectedTeamAssignments.length === 0 ? (
                  <p className="text-slate-400 text-center py-8">No assignments yet for this team.</p>
                ) : (
                  <table className="w-full text-sm border border-slate-100 rounded-lg overflow-hidden">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500">Order</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500">Machine</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500">Process</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500">Start</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500">End</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedTeamAssignments.map((a, i) => (
                        <tr key={i} className="border-t border-slate-50 hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono text-xs text-blue-700 font-bold">{a.orderId}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-700"><ProductName name={a.machineName} variant={a.machineVariant} nameClassName="text-slate-700" subClassName="text-[11px] text-slate-500" /></td>
                          <td className="px-4 py-2.5 text-xs font-semibold text-slate-800">{a.step}{a.unit > 1 ? <span className="font-normal text-slate-400"> (unit {a.unit})</span> : null}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-500">{a.startDate || '—'}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-500">{a.endDate || '—'}</td>
                          <td className="px-4 py-2.5">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              a.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' :
                              a.status === 'In Progress' ? 'bg-blue-100 text-blue-700' :
                              a.status === 'QC Pending' ? 'bg-amber-100 text-amber-700' :
                              'bg-slate-100 text-slate-500'}`}>{a.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <ListPager page={historyPage} total={teamHistoryData?.total} limit={teamHistoryData?.limit || 20} onPage={setHistoryPage} />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewDialogOpen(false)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
