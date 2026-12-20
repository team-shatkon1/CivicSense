import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Copy, MapPin, Send, Sparkles, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import type { CopilotMessageResponse } from '@civicsense/shared';
import { api } from '@/services/api';
import { Button, DemoBadge, Input, PageHeader, PriorityBadge } from '@/components/ui/primitives';

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  response?: CopilotMessageResponse;
}

const SUGGESTIONS = [
  'Which ward has the most unresolved complaints?',
  'Which drainage issues may worsen during rainfall?',
  'Show critical potholes near hospitals.',
  'Which department has the most overdue tasks?',
  'Why did CS-PNQ-2026-900101 become critical?',
  "Generate today's municipal briefing.",
];

export function CopilotPage() {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text: 'Ask any operational question about Pune wards, overdue departments, rainfall impact, hospital-adjacent hazards, or a specific complaint ID. Every answer queries authorized backend data — never fabricated statistics.',
    },
  ]);
  const [confirmedActions, setConfirmedActions] = useState<Set<number>>(new Set());

  const askMut = useMutation({
    mutationFn: (q: string) => api.post<CopilotMessageResponse>('/copilot', { question: q }),
    onSuccess: (res) => {
      if (res.data) {
        setTurns((prev) => [...prev, { role: 'assistant', text: res.data!.answer, response: res.data }]);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const confirmAction = async (idx: number, payload: Record<string, unknown>) => {
    try {
      await api.post('/preventive-tasks', payload);
      setConfirmedActions((prev) => new Set(prev).add(idx));
      toast.success('Confirmed: preventive inspection task created.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const submit = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setTurns((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    askMut.mutate(trimmed);
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <PageHeader
        eyebrow="Controlled Analytics Assistant"
        title="CivicSense AI Copilot"
        description="Queries authorized municipal records via safe server-side tools. Mutating actions always require explicit officer confirmation."
        actions={<DemoBadge label="Honest Provenance Tagging" />}
      />

      {/* Suggested Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => submit(s)}
            disabled={askMut.isPending}
            className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-[12px] font-medium text-text-primary hover:border-brand hover:bg-brand-tint/50"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Chat Stream */}
      <div className="min-h-[420px] space-y-4 rounded-xl border border-border bg-surface p-4">
        {turns.map((turn, idx) => (
          <div key={idx} className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[92%] rounded-lg px-4 py-3 text-[13.5px] leading-relaxed ${
                turn.role === 'user'
                  ? 'bg-brand text-brand-fg'
                  : 'border border-border bg-bg text-text-primary'
              }`}
            >
              {turn.response && (
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5 text-[11px] text-text-secondary">
                  <span className="inline-flex items-center gap-1 font-medium text-brand">
                    <Sparkles className="h-3 w-3" />
                    {turn.response.source === 'ai_assisted' ? 'AI-assisted (Gemini)' : 'Deterministic analytics'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(turn.text);
                      toast.success('Briefing summary copied.');
                    }}
                    className="inline-flex items-center gap-1 hover:text-text-primary"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
              )}

              <div className="whitespace-pre-wrap">{turn.text.replace(/\*\*/g, '')}</div>

              {turn.response?.chart && (
                <div className="mt-3 rounded-md border border-border bg-surface p-3">
                  <div className="mb-2 text-[12px] font-semibold text-text-primary">{turn.response.chart.title}</div>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={turn.response.chart.data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis dataKey={turn.response.chart.xKey} tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} />
                        <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} />
                        <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 6, fontSize: 12 }} />
                        {turn.response.chart.series.map((s) => (
                          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color || '#0F766E'} radius={[4, 4, 0, 0]} />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {turn.response?.references && turn.response.references.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                    Referenced Complaints
                  </div>
                  {turn.response.references.map((ref) => (
                    <div key={ref.issueId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[12px]">
                      <Link to={`/officer/complaints/${ref.issueId}`} className="flex items-center gap-2 hover:text-brand">
                        <span className="mono-id font-semibold text-brand">{ref.complaintId}</span>
                        <span className="truncate">{ref.title}</span>
                      </Link>
                      <div className="flex items-center gap-1.5">
                        <PriorityBadge level={ref.priorityLevel} score={ref.priorityScore} showScore />
                        <Link to={`/officer/command-center?issue=${ref.issueId}`} className="inline-flex items-center gap-0.5 text-[11px] text-text-secondary hover:text-brand">
                          <MapPin className="h-3 w-3" /> Map
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {turn.response?.pendingAction && (
                <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-[12.5px] dark:border-amber-800 dark:bg-amber-950/40">
                  <div className="font-semibold text-text-primary">Suggested Action (confirmation required)</div>
                  <p className="mt-0.5 text-text-secondary">{turn.response.pendingAction.description}</p>
                  {confirmedActions.has(idx) ? (
                    <span className="mt-2 inline-flex items-center gap-1 font-medium text-brand">
                      <CheckCircle2 className="h-4 w-4" /> Preventive task created
                    </span>
                  ) : (
                    <Button
                      size="xs"
                      className="mt-2"
                      onClick={() => confirmAction(idx, turn.response!.pendingAction!.payload)}
                    >
                      Confirm & Create Task
                    </Button>
                  )}
                </div>
              )}

              {turn.response?.sourceNote && (
                <p className="mt-2 text-[11px] text-text-secondary">{turn.response.sourceNote}</p>
              )}
            </div>
          </div>
        ))}
        {askMut.isPending && (
          <div className="text-[13px] text-text-secondary">Querying authorized city data...</div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
        className="flex gap-2"
      >
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about wards, rainfall risks, overdue departments, or a complaint ID..."
          className="flex-1"
        />
        <Button type="submit" loading={askMut.isPending}>
          <Send className="h-4 w-4" /> Ask
        </Button>
      </form>
    </div>
  );
}
