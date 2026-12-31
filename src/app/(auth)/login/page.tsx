'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase, isSupabaseConfigured } from '@/shared/lib/supabase';
import { toast, Toaster } from 'sonner';
import { Loader2 } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    if (!supabase || !isSupabaseConfigured) {
      const localName = email.split('@')[0] || 'Student';
      const existing = localStorage.getItem('onboarding_data');
      const parsed = existing ? JSON.parse(existing) : null;
      const target = parsed?.subjects?.length > 0 ? '/dashboard' : '/onboarding';
      if (!parsed) {
        localStorage.setItem(
          'onboarding_data',
          JSON.stringify({
            userName: localName,
            semesterName: '',
            academicYear: '',
            startDate: '',
            subjects: [],
            timetableEntries: [],
            onboardingCompletedAt: '',
            midSemesterBackfilled: false,
          })
        );
      }
      window.dispatchEvent(new Event('attendance-tool-store-change'));
      toast.success('Signed in locally (cloud sync is not configured).');
      setTimeout(() => {
        window.location.href = target;
      }, 600);
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      toast.success('Logged in successfully!');

      const fullName =
        data.user?.user_metadata?.full_name ||
        data.user?.email?.split('@')[0] ||
        'User';
      const existing = localStorage.getItem('onboarding_data');
      const parsed = existing ? JSON.parse(existing) : null;
      if (!parsed || !parsed.subjects || parsed.subjects.length === 0) {
        const onboardingData = {
          userName: fullName,
          semesterName: '',
          academicYear: '',
          startDate: '',
          subjects: [],
          timetableEntries: [],
          onboardingCompletedAt: '',
          midSemesterBackfilled: false,
        };
        localStorage.setItem('onboarding_data', JSON.stringify(onboardingData));
        localStorage.removeItem('attendance_overrides');
      } else {
        parsed.userName = fullName;
        localStorage.setItem('onboarding_data', JSON.stringify(parsed));
      }
      window.dispatchEvent(new Event('attendance-tool-store-change'));

      const target = parsed?.subjects?.length > 0 ? '/dashboard' : '/onboarding';
      setTimeout(() => {
        window.location.href = target;
      }, 1000);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to sign in';
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-background text-foreground">
      <Toaster position="top-center" richColors />

      <div className="w-full max-w-sm space-y-6 bg-card p-8 rounded-2xl border border-border shadow-md">
        <div className="text-center space-y-2">
          <img
            src="/icons/acadex-logo.png"
            alt="Acadex Logo"
            width={44}
            height={44}
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-xl object-cover mx-auto border border-border/60"
          />
          <h1 className="text-2xl font-bold text-foreground tracking-tight">
            Acadex
          </h1>
          <p className="text-xs text-muted-foreground">Sign in to your university portal Co-Pilot</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-semibold text-muted-foreground">Email Address</label>
            <input
              id="email"
              type="email"
              placeholder="name@iiitnr.edu.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading}
              className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-foreground transition-colors"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="text-xs font-semibold text-muted-foreground">Password</label>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
              className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-foreground transition-colors"
              required
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity shadow-sm"
          >
            {isLoading ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Signing in...
              </>
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          Don&apos;t have an account?{' '}
          <Link href="/signup" className="text-foreground hover:underline font-bold">Sign up</Link>
        </p>
      </div>
    </div>
  );
}
