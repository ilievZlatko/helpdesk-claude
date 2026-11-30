import { useNavigate } from 'react-router';
import { ThemeToggle } from '@/modules/theme/theme-toggle';
import { AppIcon } from '@/components/app-icon';
import { LoginBackground } from '@/components/login-background';
import { LoginForm } from '@/modules/auth/login-form';
import { useRedirectAfterLogin } from '@/modules/auth/login-redirect';

export function LoginPage() {
  const navigate = useNavigate();
  const redirectTo = useRedirectAfterLogin();

  return (
    <main className="relative isolate flex min-h-svh flex-col items-center justify-center gap-8 overflow-hidden p-6">
      <LoginBackground />
      <ThemeToggle className="absolute top-4 right-4 hover:bg-black/5 dark:hover:bg-white/10" />
      <div className="flex flex-col items-center gap-4 text-center">
        <AppIcon size="lg" />
        <div className="space-y-1">
          <p className="text-2xl font-semibold tracking-tight">Helpdesk</p>
          <p className="text-[0.9375rem] text-black/60 dark:text-white/65">
            AI-powered support, from inbox to answer
          </p>
        </div>
      </div>
      <LoginForm
        onSuccess={() => void navigate(redirectTo, { replace: true })}
      />
      <p className="text-center text-xs text-black/60 dark:text-white/65">
        No account? Ask your helpdesk administrator.
      </p>
    </main>
  );
}
