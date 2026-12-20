import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Shield, User, Wrench, LayoutDashboard } from 'lucide-react';
import type { UserRole } from '@civicsense/shared';
import { toast } from 'sonner';
import { useAuth, getHomePathForRole } from '@/hooks/useAuth';
import { CivicLogo } from '@/components/ui/CivicLogo';
import { Button, DemoBadge, ErrorBanner, Input } from '@/components/ui/primitives';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  locality: z.string().optional(),
});

const DEMO_ROLES: Array<{
  role: UserRole;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { role: 'citizen', title: 'Citizen', desc: 'Report issues, detect duplicates, track repairs', icon: User },
  { role: 'officer', title: 'Municipal Officer', desc: 'Command Center, Monsoon Mode, Verification, Copilot', icon: LayoutDashboard },
  { role: 'worker', title: 'Field Worker', desc: 'Mobile task queue, start work, upload completion photo', icon: Wrench },
  { role: 'admin', title: 'City Administrator', desc: 'Scoring rules, wards, SLA monitoring, audit logs', icon: Shield },
];

export function LoginPage() {
  const { login, demoLogin, demoMode } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');
  const [serverError, setServerError] = useState('');
  const [demoLoading, setDemoLoading] = useState<UserRole | null>(null);

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (vals: z.infer<typeof loginSchema>) => {
    setServerError('');
    try {
      const user = await login(vals.email, vals.password);
      toast.success(`Signed in as ${user.name}`);
      navigate(next || getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      setServerError((err as Error).message);
    }
  };

  const handleDemo = async (role: UserRole) => {
    setServerError('');
    setDemoLoading(role);
    try {
      const user = await demoLogin(role);
      toast.success(`Demo session active: ${user.name}`);
      navigate(next && role === 'citizen' ? next : getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      setServerError((err as Error).message);
    } finally {
      setDemoLoading(null);
    }
  };

  return (
    <div className="mx-auto grid min-h-[calc(100vh-140px)] max-w-5xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:items-center">
      <div className="rounded-xl border border-border bg-surface p-6 shadow-xs lg:col-span-5">
        <CivicLogo darkText className="mb-5" />
        <h1 className="font-heading text-[24px] font-bold text-text-primary">Sign in to CivicSense</h1>
        <p className="mt-1 text-[13px] text-text-secondary">
          Access citizen reporting, municipal operations, or field workflows.
        </p>

        {serverError && (
          <div className="mt-4">
            <ErrorBanner message={serverError} />
          </div>
        )}

        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-text-primary">Email address</label>
            <Input type="email" autoComplete="email" placeholder="name@example.com" {...form.register('email')} />
            {form.formState.errors.email && (
              <p className="mt-1 text-[11.5px] text-[#DC2626]">{form.formState.errors.email.message}</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-text-primary">Password</label>
            <Input type="password" autoComplete="current-password" placeholder="Enter password" {...form.register('password')} />
            {form.formState.errors.password && (
              <p className="mt-1 text-[11.5px] text-[#DC2626]">{form.formState.errors.password.message}</p>
            )}
          </div>
          <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
            Sign In
          </Button>
        </form>

        <p className="mt-4 text-center text-[13px] text-text-secondary">
          New citizen account?{' '}
          <Link to="/register" className="font-medium text-brand hover:underline">
            Register here
          </Link>
        </p>
      </div>

      {demoMode && (
        <div className="rounded-xl border border-border bg-surface p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-[18px] font-bold text-text-primary">
                Hackathon Demo Mode
              </h2>
              <p className="text-[12.5px] text-text-secondary">
                One-click isolated sessions for seeded Pune demonstration accounts.
              </p>
            </div>
            <DemoBadge label="Isolated Demo" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {DEMO_ROLES.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => handleDemo(item.role)}
                  disabled={demoLoading !== null}
                  className="flex flex-col items-start rounded-lg border border-border bg-bg/70 p-4 text-left transition-colors hover:border-brand hover:bg-brand-tint/40 disabled:opacity-60"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-brand">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-brand">
                      {demoLoading === item.role ? 'Signing in...' : 'Launch →'}
                    </span>
                  </div>
                  <div className="mt-3 text-[14.5px] font-semibold text-text-primary">{item.title}</div>
                  <div className="mt-0.5 text-[12px] text-text-secondary">{item.desc}</div>
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-[11.5px] text-text-secondary">
            Demo access is disabled automatically in production unless explicitly enabled via server environment flags. Public registration creates citizen accounts only.
          </p>
        </div>
      )}
    </div>
  );
}

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', locality: 'Kothrud' },
  });

  const onSubmit = async (vals: z.infer<typeof registerSchema>) => {
    setServerError('');
    try {
      const user = await registerUser(vals);
      toast.success(`Welcome to CivicSense, ${user.name}`);
      navigate('/citizen/dashboard', { replace: true });
    } catch (err) {
      setServerError((err as Error).message);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-160px)] max-w-md items-center px-4 py-10">
      <div className="w-full rounded-xl border border-border bg-surface p-6 shadow-xs">
        <CivicLogo darkText className="mb-5" />
        <h1 className="font-heading text-[24px] font-bold text-text-primary">Create Citizen Account</h1>
        <p className="mt-1 text-[13px] text-text-secondary">
          Public registration creates citizen accounts only. Officer and worker access is administrator-managed.
        </p>

        {serverError && (
          <div className="mt-4">
            <ErrorBanner message={serverError} />
          </div>
        )}

        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium">Full Name</label>
            <Input placeholder="e.g. Aarav Deshmukh" {...form.register('name')} />
            {form.formState.errors.name && <p className="mt-1 text-[11.5px] text-[#DC2626]">{form.formState.errors.name.message}</p>}
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium">Email</label>
            <Input type="email" placeholder="you@example.com" {...form.register('email')} />
            {form.formState.errors.email && <p className="mt-1 text-[11.5px] text-[#DC2626]">{form.formState.errors.email.message}</p>}
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium">Locality (Pune)</label>
            <Input placeholder="Kothrud, Katraj, Baner..." {...form.register('locality')} />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium">Password</label>
            <Input type="password" placeholder="At least 8 characters" {...form.register('password')} />
            {form.formState.errors.password && <p className="mt-1 text-[11.5px] text-[#DC2626]">{form.formState.errors.password.message}</p>}
          </div>
          <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
            Create Account
          </Button>
        </form>

        <p className="mt-4 text-center text-[13px] text-text-secondary">
          Already registered?{' '}
          <Link to="/login" className="font-medium text-brand hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
