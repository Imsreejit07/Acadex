'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase, isSupabaseConfigured } from '@/shared/lib/supabase';
import { getURL } from '@/shared/lib/url-resolver';
import { toast, Toaster } from 'sonner';
import { Loader2, MailCheck } from 'lucide-react';

export default function SignupPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);

  const persistLocalProfile = (fullName: string) => {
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
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    if (!supabase || !isSupabaseConfigured) {
      persistLocalProfile(name.trim());
      toast.success('Account created locally! Redirecting to setup...');
      setTimeout(() => {
        window.location.href = '/onboarding';
      }, 600);
      return;
    }

    setIsLoading(true);
    try {
      const redirectUrl = getURL('/auth/callback');
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: name.trim(),
          },
        },
      });

      if (error) throw error;

      persistLocalProfile(name.trim());

      if (data.session) {
        toast.success('Account created successfully!');
        setTimeout(() => {
          window.location.href = '/onboarding';
        }, 800);
      } else {
        setPendingConfirmation(true);
        toast.success('Account created! Please check your email to verify your account.');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to sign up';
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  if (pendingConfirmation) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 bg-background text-foreground">
        <Toaster position="top-center" richColors />
        <div className="w-full max-w-sm space-y-5 bg-card p-8 rounded-2xl border border-border shadow-md text-center">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto">
            <MailCheck className="text-emerald-500" size={24} />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-foreground tracking-tight">Check your email</h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              We sent a verification link to <span className="font-semibold text-foreground">{email}</span>. Open it to finish activating your account.
            </p>
          </div>
          <div className="space-y-2 pt-1">
            <Link
              href="/onboarding"
              className="w-full flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Continue to Setup
            </Link>
            <Link
              href="/login"
              className="w-full flex items-center justify-center rounded-lg border border-border bg-secondary px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
            >
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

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
          <p className="text-xs text-muted-foreground">Create your account to get started</p>
        </div>

        <form onSubmit={handleSignup} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="name" className="text-xs font-semibold text-muted-foreground">Full Name</label>
            <input
              id="name"
              type="text"
              placeholder="Sreejit Das"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isLoading}
              className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:border-foreground transition-colors"
              required
            />
          </div>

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
              minLength={6}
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
                Signing up...
              </>
            ) : (
              'Sign Up'
            )}
          </button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{' '}
          <Link href="/login" className="text-foreground hover:underline font-bold">Log in</Link>
        </p>
      </div>
    </div>
  );
}