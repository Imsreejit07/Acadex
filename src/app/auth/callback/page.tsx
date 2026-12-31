'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '@/shared/lib/supabase';
import { loadStateFromSupabase } from '@/shared/lib/supabase-service';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function handleAuthCallback() {
      try {
        if (!supabase || !isSupabaseConfigured) {
          const savedOnboarding = localStorage.getItem('onboarding_data');
          const hasOnboarded = savedOnboarding ? (JSON.parse(savedOnboarding)?.subjects?.length ?? 0) > 0 : false;
          setStatus('success');
          router.replace(hasOnboarded ? '/dashboard' : '/onboarding');
          return;
        }

        const errorDescription = searchParams?.get('error_description');
        if (errorDescription) {
          throw new Error(errorDescription);
        }

        const code = searchParams?.get('code');
        const tokenHash = searchParams?.get('token_hash');
        const type = searchParams?.get('type') as EmailOtpType | null;

        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) {
            console.warn('[Acadex Auth Callback] Code exchange error:', exchangeError.message);
          }
        } else if (tokenHash && type) {
          const { error: verifyError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (verifyError) {
            console.warn('[Acadex Auth Callback] OTP verification error:', verifyError.message);
          }
        }

        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        let activeUserId = session?.user.id || '';
        if (!activeUserId) {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) {
            throw new Error('Could not establish an authenticated session. The verification link may have expired or already been used.');
          }
          activeUserId = user.id;
        }

        setStatus('success');

        const hydrated = await loadStateFromSupabase();
        const { data: semData } = await supabase
          .from('semesters')
          .select('id')
          .eq('user_id', activeUserId)
          .eq('status', 'ACTIVE')
          .maybeSingle();

        const targetPath = semData || hydrated ? '/dashboard' : '/onboarding';

        setTimeout(() => {
          router.replace(targetPath);
        }, 1000);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'An unexpected error occurred during email verification.';

        if (supabase && isSupabaseConfigured) {
          try {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
              setStatus('success');
              setTimeout(() => {
                router.replace('/dashboard');
              }, 1000);
              return;
            }
          } catch {
            // Ignore fallback error
          }
        }

        setStatus('error');
        setErrorMessage(msg);
      }
    }

    handleAuthCallback();
  }, [router, searchParams]);

  return (
    <div className="w-full max-w-sm space-y-6 bg-card p-8 rounded-2xl border border-border shadow-lg text-center">
      <img
        src="/icons/acadex-logo.png"
        alt="Acadex Logo"
        width={48}
        height={48}
        referrerPolicy="no-referrer"
        className="w-12 h-12 rounded-xl object-cover mx-auto border border-border/60"
      />

      {status === 'loading' && (
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-2">
            <Loader2 className="animate-spin text-primary" size={24} />
          </div>
          <h2 className="text-lg font-bold tracking-tight">Verifying your email</h2>
          <p className="text-xs text-muted-foreground">
            Please wait while we confirm your account and set up your session...
          </p>
        </div>
      )}

      {status === 'success' && (
        <div className="space-y-4">
          <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto">
            <CheckCircle2 size={24} />
          </div>
          <h2 className="text-lg font-bold tracking-tight">Email Verified!</h2>
          <p className="text-xs text-muted-foreground">
            Your account has been successfully verified. Redirecting...
          </p>
        </div>
      )}

      {status === 'error' && (
        <div className="space-y-4">
          <div className="w-10 h-10 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
            <AlertCircle size={24} />
          </div>
          <h2 className="text-lg font-bold tracking-tight">Verification Status</h2>
          <p className="text-xs text-muted-foreground">{errorMessage}</p>

          <div className="pt-2 space-y-2">
            <button
              onClick={() => router.replace('/dashboard')}
              className="w-full py-2.5 px-4 rounded-lg bg-primary text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Go to Dashboard
            </button>
            <button
              onClick={() => router.replace('/login')}
              className="w-full py-2.5 px-4 rounded-lg border border-border bg-secondary text-xs font-semibold text-foreground hover:bg-muted transition-colors"
            >
              Return to Login
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-background text-foreground">
      <Suspense
        fallback={
          <div className="w-full max-w-sm space-y-6 bg-card p-8 rounded-2xl border border-border shadow-lg text-center">
            <img
              src="/icons/acadex-logo.png"
              alt="Acadex Logo"
              width={48}
              height={48}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover mx-auto border border-border/60"
            />
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2">
                <Loader2 className="animate-spin text-primary" size={24} />
              </div>
              <h2 className="text-lg font-bold tracking-tight">Verifying your email</h2>
              <p className="text-xs text-muted-foreground">Loading authentication parameters...</p>
            </div>
          </div>
        }
      >
        <AuthCallbackContent />
      </Suspense>
    </div>
  );
}
