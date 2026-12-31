'use client';

import { useState } from 'react';
import { Archive, AlertTriangle, Download, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { archiveActiveSemester } from '@/shared/lib/supabase-service';

interface EndSemesterModalProps {
  semesterName: string;
  academicYear?: string;
  userName?: string;
  onClose: () => void;
}

export default function EndSemesterModal({
  semesterName,
  academicYear,
  userName,
  onClose,
}: EndSemesterModalProps) {
  const [downloadBackup, setDownloadBackup] = useState(true);
  const [isEnding, setIsEnding] = useState(false);

  const handleConfirmEndSemester = async () => {
    setIsEnding(true);
    try {
      if (downloadBackup) {
        try {
          const snapshot = {
            archivedAt: new Date().toISOString(),
            semesterName: semesterName || 'Semester',
            academicYear: academicYear || '',
            onboarding_data: JSON.parse(localStorage.getItem('onboarding_data') || '{}'),
            attendance_overrides: JSON.parse(localStorage.getItem('attendance_overrides') || '[]'),
            academic_events: JSON.parse(localStorage.getItem('academic_events') || '[]'),
            holidays_list: JSON.parse(localStorage.getItem('holidays_list') || '[]'),
            extra_classes: JSON.parse(localStorage.getItem('extra_classes') || '[]'),
            rescheduled_classes: JSON.parse(localStorage.getItem('rescheduled_classes') || '[]'),
            attendance_credits: JSON.parse(localStorage.getItem('attendance_credits') || '[]'),
          };
          const safeName = (semesterName || 'semester')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
          const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `acadex-${safeName}-archive.json`;
          a.click();
          URL.revokeObjectURL(url);
        } catch (err: unknown) {
          console.warn('Could not export semester backup:', err);
        }
      }

      // Archive active semester in Supabase if configured
      await archiveActiveSemester();

      // Clear semester-specific records while keeping user profile, theme, and BYOK key
      const semesterKeys = [
        'attendance_overrides',
        'academic_events',
        'holidays_list',
        'extra_classes',
        'rescheduled_classes',
        'attendance_credits',
        'supabase_semester_id',
      ];
      semesterKeys.forEach((key) => localStorage.removeItem(key));

      const freshOnboarding = {
        userName: userName || '',
        semesterName: '',
        academicYear: '',
        startDate: '',
        subjects: [],
        timetableEntries: [],
        timetableVersions: [],
        onboardingCompletedAt: '',
        midSemesterBackfilled: false,
      };
      localStorage.setItem('onboarding_data', JSON.stringify(freshOnboarding));
      window.dispatchEvent(new Event('attendance-tool-store-change'));

      toast.success('Semester ended! Redirecting to set up your new semester...');
      setTimeout(() => {
        window.location.href = '/onboarding';
      }, 900);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to end semester';
      toast.error(msg);
      setIsEnding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-xl overflow-hidden text-foreground">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <Archive size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">End Semester</h2>
              <p className="text-[11px] text-muted-foreground">
                {semesterName || 'Current Semester'}
                {academicYear ? ` · ${academicYear}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isEnding}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Ready to wrap up this term?</p>
              <p className="opacity-90 leading-relaxed">
                This will archive the current semester and clear subjects, timetable entries, lecture overrides, holidays, and events so you can start fresh with your next semester. Your name, theme, and API key will be kept.
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-secondary/50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={downloadBackup}
              onChange={(e) => setDownloadBackup(e.target.checked)}
              disabled={isEnding}
              className="rounded border-border"
            />
            <Download size={14} className="text-muted-foreground shrink-0" />
            <span className="text-xs font-medium text-foreground">
              Download JSON backup before ending semester
            </span>
          </label>
        </div>

        <div className="px-5 py-4 border-t border-border bg-secondary/30 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isEnding}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-border bg-card text-foreground hover:bg-secondary transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmEndSemester}
            disabled={isEnding}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition-colors disabled:opacity-50"
          >
            {isEnding ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                Ending Semester...
              </>
            ) : (
              <>
                <Archive size={13} />
                End Semester &amp; Start Fresh
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
