import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Kanban, Table as TableIcon } from 'lucide-react';
import { toast } from 'sonner';
import { CATEGORY_LABELS, ISSUE_CATEGORIES, type IssueStatus, type PriorityLevel } from '@civicsense/shared';
import { api } from '@/services/api';
import { Button, Input, PageHeader, PriorityBadge, Select, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { formatCategory, formatDateShort, formatSlaRemaining } from '@/utils/format';

interface IssueRow {
  _id: string;
  complaintId: string;
  title: string;
  category: string;
  wardName?: string;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  status: IssueStatus;
  uniqueSupportCount: number;
  slaDeadline?: string;
  slaBreached?: boolean;
  createdAt: string;
  departmentId?: { shortName: string };
  assignedWorkerId?: { name: string };
}

export function OfficerComplaintsPage() {
  const qc = useQueryClient();
  const [urlParams] = useSearchParams();
  const [view, setView] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState(urlParams.get('priority') || 'all');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [overdue, setOverdue] = useState(urlParams.get('overdue') === 'true');
  const [sort, setSort] = useState('priority');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkWorkerId, setBulkWorkerId] = useState('');

  const params = new URLSearchParams({ page: String(page), limit: view === 'kanban' ? '100' : '20', sort });
  if (search.trim()) params.set('search', search.trim());
  if (priority !== 'all') params.set('priorityLevel', priority);
  if (category !== 'all') params.set('category', category);
  if (status !== 'all') params.set('status', status);
  if (overdue) params.set('overdue', 'true');

  const { data, isLoading } = useQuery({
    queryKey: ['issues', 'officer-table', params.toString()],
    queryFn: () => api.get<IssueRow[]>(`/issues?${params.toString()}`),
  });
  const { data: workersRes } = useQuery({
    queryKey: ['workers'],
    queryFn: () => api.get<Array<{ _id: string; name: string }>>('/workers'),
  });

  const bulkMut = useMutation({
    mutationFn: () => api.post('/issues/bulk-assign', { issueIds: selectedIds, workerId: bulkWorkerId }),
    onSuccess: () => {
      toast.success(`Assigned ${selectedIds.length} complaint(s).`);
      setSelectedIds([]);
      setBulkWorkerId('');
      qc.invalidateQueries({ queryKey: ['issues'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const items = data?.data ?? [];
  const totalPages = Number(data?.meta?.totalPages ?? 1);

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const kanbanCols: Array<{ key: IssueStatus; title: string }> = [
    { key: 'reported', title: 'Reported' },
    { key: 'under_review', title: 'Under Review' },
    { key: 'assigned', title: 'Assigned' },
    { key: 'in_progress', title: 'In Progress' },
    { key: 'awaiting_verification', title: 'Awaiting Verification' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Queue Management"
        title="All Complaints"
        description="Search, filter, bulk assign field workers, switch between dense table and Kanban workflow."
        actions={
          <>
            <a
              href={`/api/v1/issues/export/csv?${params.toString()}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-[12.5px] font-medium hover:bg-surface-muted"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
            <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
              <button onClick={() => setView('table')} className={`flex h-7 items-center gap-1 rounded px-2.5 text-[12px] font-medium ${view === 'table' ? 'bg-brand text-brand-fg' : 'text-text-secondary'}`}>
                <TableIcon className="h-3.5 w-3.5" /> Table
              </button>
              <button onClick={() => setView('kanban')} className={`flex h-7 items-center gap-1 rounded px-2.5 text-[12px] font-medium ${view === 'kanban' ? 'bg-brand text-brand-fg' : 'text-text-secondary'}`}>
                <Kanban className="h-3.5 w-3.5" /> Kanban
              </button>
            </div>
          </>
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-3">
        <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search ID, title, locality..." className="w-56" />
        <Select value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }} className="w-36">
          <option value="all">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </Select>
        <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="w-40">
          <option value="all">All Categories</option>
          {ISSUE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </Select>
        <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-40">
          <option value="all">All Statuses</option>
          <option value="reported">Reported</option>
          <option value="under_review">Under Review</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In Progress</option>
          <option value="awaiting_verification">Awaiting Review</option>
          <option value="resolved">Resolved</option>
          <option value="reopened">Reopened</option>
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} className="w-36">
          <option value="priority">Highest Priority</option>
          <option value="newest">Newest</option>
          <option value="support">Most Supported</option>
          <option value="sla">SLA Deadline</option>
        </Select>
        <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-[12.5px]">
          <input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} /> Overdue only
        </label>
      </div>

      {/* Bulk Assign Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand/40 bg-brand-tint px-4 py-2.5 text-[13px]">
          <span className="font-semibold text-brand">{selectedIds.length} complaint(s) selected</span>
          <div className="flex items-center gap-2">
            <Select value={bulkWorkerId} onChange={(e) => setBulkWorkerId(e.target.value)} className="h-8 w-48">
              <option value="">Choose worker...</option>
              {(workersRes?.data ?? []).map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
            </Select>
            <Button size="sm" disabled={!bulkWorkerId} loading={bulkMut.isPending} onClick={() => bulkMut.mutate()}>
              Bulk Assign
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <Skeleton className="h-80" />
      ) : view === 'table' ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-surface-muted/70 text-[11.5px] uppercase tracking-wide text-text-secondary">
              <tr>
                <th className="w-8 px-2.5 py-2.5">
                  <input
                    type="checkbox"
                    checked={items.length > 0 && selectedIds.length === items.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? items.map((i) => i._id) : [])}
                    aria-label="Select all"
                  />
                </th>
                <th className="px-2.5 py-2.5">ID</th>
                <th className="px-2.5 py-2.5">Complaint</th>
                <th className="px-2.5 py-2.5">Ward</th>
                <th className="px-2.5 py-2.5">Priority</th>
                <th className="px-2.5 py-2.5">Status</th>
                <th className="px-2.5 py-2.5">Dept / Worker</th>
                <th className="px-2.5 py-2.5">SLA</th>
                <th className="px-2.5 py-2.5 text-right" title="Unique citizen supporters">Sup.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((i) => {
                const isClosed = ['resolved', 'closed', 'rejected', 'duplicate'].includes(i.status);
                const sla = formatSlaRemaining(i.slaDeadline, isClosed);
                return (
                  <tr key={i._id} className="hover:bg-surface-muted/40">
                    <td className="px-2.5 py-2">
                      <input type="checkbox" checked={selectedIds.includes(i._id)} onChange={() => toggleSelect(i._id)} aria-label={`Select ${i.complaintId}`} />
                    </td>
                    <td className="mono-id whitespace-nowrap px-2.5 py-2 text-[11px] font-semibold">
                      <Link to={`/officer/complaints/${i._id}`} className="text-brand hover:underline">{i.complaintId}</Link>
                    </td>
                    <td className="max-w-[240px] px-2.5 py-2">
                      <Link to={`/officer/complaints/${i._id}`} className="line-clamp-1 font-medium text-text-primary hover:text-brand">{i.title}</Link>
                      <div className="text-[11px] text-text-secondary">{formatCategory(i.category)} · {formatDateShort(i.createdAt)}</div>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 text-[12px] text-text-secondary">{i.wardName}</td>
                    <td className="px-2.5 py-2"><PriorityBadge level={i.priorityLevel} score={i.priorityScore} showScore /></td>
                    <td className="px-2.5 py-2"><StatusBadge status={i.status} /></td>
                    <td className="max-w-[130px] px-2.5 py-2 text-[12px]">
                      <div className="font-medium text-text-primary">{i.departmentId?.shortName ?? '—'}</div>
                      <div className="truncate text-text-secondary">{i.assignedWorkerId?.name?.replace(' (Field Worker)', '') ?? 'Unassigned'}</div>
                    </td>
                    <td className={`whitespace-nowrap px-2.5 py-2 text-[12px] ${sla.breached ? 'font-semibold text-[#DC2626]' : 'text-text-secondary'}`}>
                      {['resolved', 'closed'].includes(i.status) ? 'Done' : sla.label}
                    </td>
                    <td className="tabular-nums px-2.5 py-2 text-right font-medium">{i.uniqueSupportCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-[12.5px] text-text-secondary">
            <span>Page {page} of {totalPages} ({data?.meta?.total ?? 0} records)</span>
            <div className="flex gap-1.5">
              <Button size="xs" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
              <Button size="xs" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {kanbanCols.map((col) => {
            const colItems = items.filter((i) => i.status === col.key);
            return (
              <div key={col.key} className="flex flex-col rounded-lg border border-border bg-surface-muted/50">
                <div className="flex items-center justify-between border-b border-border px-3 py-2 text-[12px] font-semibold">
                  <span>{col.title}</span>
                  <span className="mono-id rounded bg-surface px-1.5 text-[11px]">{colItems.length}</span>
                </div>
                <div className="space-y-2 p-2">
                  {colItems.slice(0, 10).map((i) => (
                    <Link
                      key={i._id}
                      to={`/officer/complaints/${i._id}`}
                      className="block rounded-md border border-border bg-surface p-2.5 shadow-xs hover:border-brand"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="mono-id text-[10px] font-semibold text-brand">{i.complaintId.slice(-6)}</span>
                        <PriorityBadge level={i.priorityLevel} score={i.priorityScore} showScore />
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12.5px] font-medium leading-snug text-text-primary">{i.title}</p>
                      <div className="mt-1.5 text-[11px] text-text-secondary">{i.wardName}</div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
