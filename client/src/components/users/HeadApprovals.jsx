// Feature 31 (25 Nov 2026): Department Head roles from HR wait for the Company Admin.
// The Company Admin's "Waiting for your approval" box on Roles & Permissions: Approve, or Reject with
// a reason. Shown only when something waits. docs/client-features-2026-11/31-head-approval-logic.md
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { showSuccessToast, showSmartToast } from '@/lib/toast-utils';
import { ShieldCheck } from 'lucide-react';

const KIND = {
  new: 'New user',
  roleChange: 'Role change',
  login: 'Login',
};

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

// "Sales: 6 pages" for each module HR ticked.
const permissionSummary = (permissions) => (permissions?.modules || [])
  .map((m) => {
    const pages = (m.features || []).filter((f) => f.view).length;
    return `${m.name}: ${pages} page${pages === 1 ? '' : 's'}`;
  })
  .join(' · ');

export default function HeadApprovals() {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(null); // user id whose reason box is open
  const [reason, setReason] = useState('');

  const { data } = useQuery({
    queryKey: ['/api/users/head-approvals'],
    queryFn: () => apiRequest('GET', '/api/users/head-approvals'),
    retry: 1,
    refetchOnMount: 'always', // HR's requests arrive from elsewhere: fresh each time the page opens
  });
  const requests = data?.requests || [];

  const decide = useMutation({
    mutationFn: ({ id, approve, why }) => apiRequest('POST', `/api/users/${id}/head-approval`, { approve, reason: why }),
    onSuccess: (res) => {
      showSuccessToast('Saved', res?.message || 'Decision saved');
      setRejecting(null);
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['/api/users/head-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['/api/users'] });
    },
    onError: (error) => showSmartToast(error, 'Could not save the decision'),
  });

  if (!requests.length) return null;

  return (
    <Card className="border-amber-300">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <ShieldCheck className="h-5 w-5 text-amber-600" />
          Waiting for your approval ({requests.length})
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          HR asked for these Department Head roles. Nothing changes for the person until you approve.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {requests.map((u) => {
          const r = u.headApproval || {};
          const open = rejecting === u._id;
          return (
            <div key={u._id} className="rounded-lg border p-3 sm:p-4 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold break-words">
                    {u.fullName || u.username}
                    {u.employeeId && <span className="text-xs text-muted-foreground font-normal"> · {u.employeeId}</span>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <Badge className="text-xs">{r.customRoleName || r.role}</Badge>
                    <Badge variant="outline" className="text-xs">{KIND[r.kind] || r.kind}</Badge>
                    {r.kind === 'roleChange' && <span className="text-xs text-muted-foreground">now {u.customRoleName || u.role}</span>}
                  </div>
                  <div className="text-xs text-muted-foreground break-words">
                    {[r.kind === 'login' ? r.login?.email : u.email, u.departmentId?.name, u.designationId?.name].filter(Boolean).join(' · ')}
                  </div>
                  {permissionSummary(r.permissions) && (
                    <div className="text-xs text-muted-foreground break-words">Permissions: {permissionSummary(r.permissions)}</div>
                  )}
                  <div className="text-xs text-muted-foreground">
                    Asked by {r.requestedBy?.fullName || r.requestedBy?.username || 'HR'} · {when(r.requestedAt)}
                  </div>
                </div>
                {!open && (
                  <div className="flex gap-2 shrink-0">
                    <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: u._id, approve: true })}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => { setRejecting(u._id); setReason(''); }}>
                      Reject
                    </Button>
                  </div>
                )}
              </div>
              {open && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    id={`head-reject-${u._id}`}
                    autoFocus
                    placeholder="Why is it rejected? HR sees this."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <div className="flex gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={decide.isPending || !reason.trim()}
                      onClick={() => decide.mutate({ id: u._id, approve: false, why: reason.trim() })}
                    >
                      Reject
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setRejecting(null)}>Cancel</Button>
                  </div>
                </div>
              )}
              {open && r.kind === 'new' && (
                <p className="text-xs text-muted-foreground">Rejecting removes this new user; their email becomes free again.</p>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
