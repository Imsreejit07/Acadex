'use client';

import { useState, useMemo } from 'react';
import {
  Layers, Clock, CheckCircle2, History, CalendarDays,
  ChevronRight, Eye, Trash2, Copy, AlertTriangle, Info,
  ArrowRight, GitBranch, Download, Plus, Pencil, ArrowLeftRight, X, ShieldCheck, Check, Calendar
} from 'lucide-react';
import { useHydratedStore, ComponentType } from '@/features/attendance/services/attendance-store';
import type { TimetableVersion, TimetableEntry } from '@/features/attendance/services/attendance-store';
import { isVersionReferenced, getActiveVersion, getTomorrowDateString } from '@/features/timetable/services/timetable-version-store';
import EffectiveDateModal from '@/features/timetable/components/EffectiveDateModal';
import { toast } from 'sonner';

function formatDisplayDate(iso: string): string {
  return new Date(iso + 'T12:00:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fmtTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${hour}:${String(m).padStart(2, '0')} ${period}`;
}

const WEEKDAY_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const WEEKDAY_SHORT: Record<string, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
};

function StatusBadge({ status }: { status: TimetableVersion['status'] }) {
  if (status === 'ACTIVE') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25 flex items-center gap-1">
        <CheckCircle2 size={11} /> Active
      </span>
    );
  }
  if (status === 'HISTORICAL') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-secondary text-muted-foreground border border-border flex items-center gap-1">
        <History size={11} /> Historical
      </span>
    );
  }
  return (
    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/20 flex items-center gap-1">
      <Clock size={11} /> Scheduled
    </span>
  );
}

function TimetableGrid({ entries }: { entries: TimetableEntry[] }) {
  const map = useMemo(() => {
    const res: Record<string, TimetableEntry[]> = {};
    for (const d of WEEKDAY_ORDER) res[d] = [];
    for (const e of entries) {
      const key = e.day.toUpperCase();
      if (!res[key]) res[key] = [];
      res[key].push(e);
    }
    for (const d of WEEKDAY_ORDER) {
      res[d].sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return res;
  }, [entries]);

  if (entries.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-muted-foreground">
        No timetable entries found in this version.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-2.5">
      {WEEKDAY_ORDER.map(day => {
        const daySlots = map[day] || [];
        return (
          <div key={day} className="rounded-xl border border-border bg-card/60 p-2.5 space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-border">
              <span className="text-xs font-bold text-foreground">{WEEKDAY_SHORT[day]}</span>
              <span className="text-[10px] text-muted-foreground">{daySlots.length} slots</span>
            </div>
            {daySlots.length === 0 ? (
              <p className="text-[10px] text-muted-foreground/50 py-3 text-center italic">No classes</p>
            ) : (
              <div className="space-y-1.5">
                {daySlots.map((slot, i) => (
                  <div
                    key={i}
                    className={`p-2 rounded-lg border text-xs space-y-0.5 ${
                      slot.componentType === 'LAB'
                        ? 'bg-purple-500/10 border-purple-500/20 text-purple-700 dark:text-purple-300'
                        : 'bg-secondary border-border text-foreground'
                    }`}
                  >
                    <p className="font-semibold truncate">{slot.subjectName}</p>
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>{fmtTime(slot.startTime)} - {fmtTime(slot.endTime)}</span>
                      <span className="font-mono text-[9px] uppercase px-1 rounded bg-background/50 border border-border">
                        {slot.componentType || 'THEORY'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Timetable Slot Editor Modal ───────────────────────────────────────────────

interface SlotEditorModalProps {
  initialEntries: TimetableEntry[];
  availableSubjects: Array<{ name: string }>;
  onSave: (entries: TimetableEntry[], effectiveFrom: string) => void;
  onCancel: () => void;
}

function TimetableSlotEditorModal({
  initialEntries,
  availableSubjects,
  onSave,
  onCancel,
}: SlotEditorModalProps) {
  const [entries, setEntries] = useState<TimetableEntry[]>([...initialEntries]);
  const [effectiveFrom, setEffectiveFrom] = useState(getTomorrowDateString());

  // Slot Form State
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [day, setDay] = useState('MONDAY');
  const [subjectName, setSubjectName] = useState('');
  const [customSubject, setCustomSubject] = useState('');
  const [componentType, setComponentType] = useState<ComponentType>('THEORY');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');

  // Swap State
  const [swapA, setSwapA] = useState<string>('');
  const [swapB, setSwapB] = useState<string>('');

  const resetForm = () => {
    setEditingIndex(null);
    setDay('MONDAY');
    setSubjectName(availableSubjects[0]?.name || '');
    setCustomSubject('');
    setComponentType('THEORY');
    setStartTime('09:00');
    setEndTime('10:00');
  };

  const handleStartEdit = (idx: number) => {
    const slot = entries[idx];
    setEditingIndex(idx);
    setDay(slot.day.toUpperCase());
    const match = availableSubjects.find(s => s.name.toLowerCase() === slot.subjectName.toLowerCase());
    if (match) {
      setSubjectName(match.name);
      setCustomSubject('');
    } else {
      setSubjectName('CUSTOM');
      setCustomSubject(slot.subjectName);
    }
    setComponentType(slot.componentType || 'THEORY');
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const finalSubject = subjectName === 'CUSTOM' ? customSubject.trim() : subjectName.trim();
    if (!finalSubject) {
      toast.error('Please enter or select a Subject Name');
      return;
    }
    if (startTime >= endTime) {
      toast.error('End time must be after start time');
      return;
    }

    const newSlot: TimetableEntry = {
      day: day.toUpperCase(),
      subjectName: finalSubject,
      componentType,
      startTime,
      endTime,
    };

    if (editingIndex !== null) {
      const next = [...entries];
      next[editingIndex] = newSlot;
      setEntries(next);
      toast.success('Slot updated!');
    } else {
      setEntries([...entries, newSlot]);
      toast.success('New slot added!');
    }

    resetForm();
  };

  const handleDeleteSlot = (idx: number) => {
    const target = entries[idx];
    setEntries(entries.filter((_, i) => i !== idx));
    toast.success(`Removed slot: ${target.day} ${target.subjectName}`);
  };

  const handleSwap = () => {
    if (swapA === '' || swapB === '') {
      toast.error('Select two slots to swap');
      return;
    }
    const idxA = Number(swapA);
    const idxB = Number(swapB);
    if (idxA === idxB) {
      toast.error('Select two different slots');
      return;
    }
    const next = [...entries];
    const a = next[idxA];
    const b = next[idxB];
    next[idxA] = { ...a, day: b.day, startTime: b.startTime, endTime: b.endTime };
    next[idxB] = { ...b, day: a.day, startTime: a.startTime, endTime: a.endTime };
    setEntries(next);
    toast.success(`Swapped ${a.subjectName} ↔ ${b.subjectName}`);
    setSwapA('');
    setSwapB('');
  };

  const handleFinalSave = () => {
    if (entries.length === 0) {
      toast.error('Timetable cannot be completely empty');
      return;
    }
    onSave(entries, effectiveFrom);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 overflow-y-auto">
      <div className="bg-card border border-border rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
              <Pencil size={16} className="text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Edit Timetable Slots</h2>
              <p className="text-xs text-muted-foreground">
                Modify, add, remove, or swap timetable slots starting tomorrow
              </p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Protection Banner */}
        <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-6 py-3 shrink-0 flex items-start gap-2.5 text-xs text-emerald-600 dark:text-emerald-300">
          <ShieldCheck size={16} className="shrink-0 mt-0.5 text-emerald-500" />
          <div>
            <strong>Historical Integrity Guaranteed:</strong> Changes take effect starting{' '}
            <strong className="underline decoration-emerald-500/40">{effectiveFrom}</strong> (tomorrow).
            All historical attendance records up to today remain completely untouched.
          </div>
        </div>

        {/* Body content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* Effective Date Selector */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-border bg-muted/20">
            <div className="flex items-center gap-2">
              <Calendar size={16} className="text-primary" />
              <div>
                <label className="text-xs font-bold text-foreground block">Effective Starting Date</label>
                <p className="text-[11px] text-muted-foreground">Date from which new schedule will apply</p>
              </div>
            </div>
            <input
              type="date"
              value={effectiveFrom}
              min={getTomorrowDateString()}
              onChange={e => setEffectiveFrom(e.target.value)}
              className="bg-secondary border border-border text-foreground text-xs rounded-lg px-3 py-2 font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {/* Add / Edit Form */}
          <form onSubmit={handleSaveSlot} className="p-4 rounded-xl border border-border bg-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                {editingIndex !== null ? <Pencil size={13} /> : <Plus size={13} />}
                {editingIndex !== null ? `Edit Slot #${editingIndex + 1}` : 'Add New Timetable Slot'}
              </h3>
              {editingIndex !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] text-muted-foreground hover:text-foreground underline"
                >
                  Cancel Editing
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">Day</label>
                <select
                  value={day}
                  onChange={e => setDay(e.target.value)}
                  className="w-full bg-secondary border border-border rounded-lg px-2.5 py-2 text-foreground font-semibold"
                >
                  {WEEKDAY_ORDER.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-muted-foreground mb-1 font-medium">Subject</label>
                <select
                  value={subjectName}
                  onChange={e => setSubjectName(e.target.value)}
                  className="w-full bg-secondary border border-border rounded-lg px-2.5 py-2 text-foreground font-semibold"
                >
                  {availableSubjects.map(s => (
                    <option key={s.name} value={s.name}>{s.name}</option>
                  ))}
                  <option value="CUSTOM">+ Custom Subject...</option>
                </select>
              </div>

              {subjectName === 'CUSTOM' && (
                <div>
                  <label className="block text-muted-foreground mb-1 font-medium">Subject Name</label>
                  <input
                    type="text"
                    placeholder="Subject Name"
                    value={customSubject}
                    onChange={e => setCustomSubject(e.target.value)}
                    className="w-full bg-secondary border border-border rounded-lg px-2.5 py-2 text-foreground font-semibold"
                  />
                </div>
              )}

              <div>
                <label className="block text-muted-foreground mb-1 font-medium">Type</label>
                <select
                  value={componentType}
                  onChange={e => setComponentType(e.target.value as ComponentType)}
                  className="w-full bg-secondary border border-border rounded-lg px-2.5 py-2 text-foreground font-semibold"
                >
                  <option value="THEORY">THEORY</option>
                  <option value="LAB">LAB</option>
                  <option value="TUTORIAL">TUTORIAL</option>
                  <option value="WORKSHOP">WORKSHOP</option>
                  <option value="SEMINAR">SEMINAR</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>

              <div>
                <label className="block text-muted-foreground mb-1 font-medium">Start Time</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={e => setStartTime(e.target.value)}
                  className="w-full bg-secondary border border-border rounded-lg px-2.5 py-2 text-foreground font-mono"
                />
              </div>

              <div>
                <label className="block text-muted-foreground mb-1 font-medium">End Time</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={e => setEndTime(e.target.value)}
                  className="w-full bg-secondary border border-border rounded-lg px-2.5 py-2 text-foreground font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity flex items-center gap-1.5"
              >
                {editingIndex !== null ? <Check size={14} /> : <Plus size={14} />}
                {editingIndex !== null ? 'Update Slot' : 'Add Slot'}
              </button>
            </div>
          </form>

          {/* Swap Slots Utility */}
          {entries.length >= 2 && (
            <div className="p-4 rounded-xl border border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <ArrowLeftRight size={15} className="text-primary shrink-0" />
                <span className="font-bold text-foreground">Swap Two Slots:</span>
              </div>
              <div className="flex items-center gap-2 flex-1 max-w-md">
                <select
                  value={swapA}
                  onChange={e => setSwapA(e.target.value)}
                  className="flex-1 bg-secondary border border-border rounded-lg px-2.5 py-1.5 text-foreground truncate"
                >
                  <option value="">Select Slot A...</option>
                  {entries.map((s, idx) => (
                    <option key={idx} value={idx}>#{idx + 1} {s.day} {s.subjectName} ({s.startTime})</option>
                  ))}
                </select>
                <span className="text-muted-foreground font-bold">↔</span>
                <select
                  value={swapB}
                  onChange={e => setSwapB(e.target.value)}
                  className="flex-1 bg-secondary border border-border rounded-lg px-2.5 py-1.5 text-foreground truncate"
                >
                  <option value="">Select Slot B...</option>
                  {entries.map((s, idx) => (
                    <option key={idx} value={idx}>#{idx + 1} {s.day} {s.subjectName} ({s.startTime})</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSwap}
                  className="px-3 py-1.5 font-bold text-xs rounded-lg bg-secondary hover:bg-secondary/80 border border-border text-foreground shrink-0"
                >
                  Swap
                </button>
              </div>
            </div>
          )}

          {/* Current Slots Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                Current Slots ({entries.length})
              </h3>
            </div>

            <div className="border border-border rounded-xl overflow-hidden bg-card">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border text-muted-foreground font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Day</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {entries.map((slot, idx) => (
                    <tr key={idx} className="hover:bg-muted/20 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-muted-foreground">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-bold text-foreground">{slot.day}</td>
                      <td className="py-2.5 px-3 font-semibold text-foreground">{slot.subjectName}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold border ${
                          slot.componentType === 'LAB'
                            ? 'bg-purple-500/10 text-purple-600 dark:text-purple-300 border-purple-500/20'
                            : 'bg-secondary text-foreground border-border'
                        }`}>
                          {slot.componentType || 'THEORY'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-muted-foreground">
                        {fmtTime(slot.startTime)} - {fmtTime(slot.endTime)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(idx)}
                            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-secondary"
                            title="Edit Slot"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSlot(idx)}
                            className="p-1 rounded text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                            title="Delete Slot"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/10 shrink-0">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleFinalSave}
            className="px-5 py-2 text-xs font-bold rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-all shadow-md flex items-center gap-1.5"
          >
            Save & Apply (Effective {effectiveFrom}) <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main TimetableVersionsPage Component ─────────────────────────────────────

export default function TimetableVersionsPage() {
  const {
    timetableVersions, overrides, onboarding, subjects,
    applyNewTimetableVersion, setOnboarding, isFullyHydrated
  } = useHydratedStore();

  const [expandedVersionId, setExpandedVersionId] = useState<string | null>(null);
  const [showEffectiveDateModal, setShowEffectiveDateModal] = useState(false);
  const [duplicatingVersion, setDuplicatingVersion] = useState<TimetableVersion | null>(null);
  const [showSlotEditorModal, setShowSlotEditorModal] = useState(false);

  const overrideKeys = useMemo(() => overrides.map(o => o.lectureId), [overrides]);
  const activeVersion = useMemo(() => getActiveVersion(timetableVersions), [timetableVersions]);

  const sortedVersions = useMemo(
    () => [...timetableVersions].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
    [timetableVersions]
  );

  const handleDeleteVersion = (version: TimetableVersion) => {
    if (version.status === 'ACTIVE') {
      alert('Cannot delete the currently active version.');
      return;
    }
    if (isVersionReferenced(version.id, overrideKeys)) {
      alert(
        `Version ${version.versionNumber} has historical lecture records referencing it and cannot be deleted.\n\n` +
        'Historical versions that are referenced by attendance data are permanently protected to guarantee data integrity.'
      );
      return;
    }
    if (confirm(`Delete Version ${version.versionNumber}? This action cannot be undone.`)) {
      const updated = timetableVersions.filter(v => v.id !== version.id);
      setOnboarding({ ...onboarding, timetableVersions: updated });
      toast.success(`Deleted Version ${version.versionNumber}`);
    }
  };

  const handleDuplicateAndApply = (version: TimetableVersion) => {
    setDuplicatingVersion(version);
    setShowEffectiveDateModal(true);
  };

  const handleEffectiveDateConfirm = (effectiveFrom: string) => {
    const entries = duplicatingVersion ? duplicatingVersion.entries : [];
    applyNewTimetableVersion(entries, effectiveFrom);
    setShowEffectiveDateModal(false);
    setDuplicatingVersion(null);
    toast.success(`Created new version starting from ${effectiveFrom}!`);
  };

  const handleSaveSlotEdits = (newEntries: TimetableEntry[], effectiveFrom: string) => {
    applyNewTimetableVersion(newEntries, effectiveFrom);
    setShowSlotEditorModal(false);
    toast.success(`Applied timetable edits effective from ${effectiveFrom}! Historical records remain fixed.`);
  };

  const handleExportVersion = (version: TimetableVersion) => {
    const data = {
      versionNumber: version.versionNumber,
      effectiveFrom: version.effectiveFrom,
      effectiveUntil: version.effectiveUntil,
      status: version.status,
      createdAt: version.createdAt,
      entries: version.entries,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timetable_v${version.versionNumber}_${version.effectiveFrom}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isFullyHydrated) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center space-y-4 max-w-md mx-auto">
        <div className="h-10 w-10 rounded-full border-2 border-border border-t-primary animate-spin" />
        <p className="text-xs text-muted-foreground font-semibold">Loading Timetable Versions...</p>
      </div>
    );
  }

  const activeEntries = activeVersion?.entries || onboarding.timetableEntries || [];

  return (
    <div className="space-y-6 text-foreground max-w-5xl mx-auto p-1">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Layers className="text-muted-foreground" />
            Timetable Versions
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Complete history of all timetable revisions. Historical records are permanently protected.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeEntries.length > 0 && (
            <button
              onClick={() => setShowSlotEditorModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:opacity-90 transition-all shadow-sm"
            >
              <Pencil size={13} />
              Edit Timetable Slots
            </button>
          )}
          <div className="flex items-center gap-2 text-xs text-muted-foreground border border-border rounded-lg px-3 py-2 bg-card">
            <GitBranch size={14} />
            <span>{timetableVersions.length} version{timetableVersions.length !== 1 ? 's' : ''}</span>
          </div>
        </div>
      </div>

      {/* Empty state */}
      {timetableVersions.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-3">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-secondary border border-border">
            <Layers size={20} className="text-muted-foreground" />
          </div>
          <h3 className="font-bold text-foreground">No Timetable Versions Yet</h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto">
            Set up your timetable through the Onboarding page. Your first timetable will automatically become Version 1.
          </p>
        </div>
      )}

      {/* Architecture notice */}
      {timetableVersions.length > 0 && (
        <div className="rounded-xl bg-muted/20 border border-border px-4 py-3 flex items-start gap-3">
          <Info size={14} className="text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground">
            <strong className="text-foreground">Historical Integrity:</strong> Each version is immutable once lecture history references it.
            Editing timetable slots takes effect starting <strong>tomorrow</strong>, leaving all past attendance logs and statistics fixed.
          </p>
        </div>
      )}

      {/* Version list */}
      <div className="space-y-3">
        {sortedVersions.map((version) => {
          const isExpanded = expandedVersionId === version.id;
          const isReferenced = isVersionReferenced(version.id, overrideKeys);
          const entryCount = version.entries.length;

          return (
            <div
              key={version.id}
              className={`rounded-2xl border bg-card shadow-sm overflow-hidden transition-all ${
                version.status === 'ACTIVE'
                  ? 'border-emerald-500/30'
                  : 'border-border'
              }`}
            >
              {/* Version header row */}
              <div className="flex flex-wrap items-center gap-4 px-5 py-4">

                {/* Version badge */}
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm border ${
                    version.status === 'ACTIVE'
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                      : 'bg-secondary border-border text-muted-foreground'
                  }`}>
                    v{version.versionNumber}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-foreground">Version {version.versionNumber}</span>
                      <StatusBadge status={version.status} />
                      {isReferenced && (
                        <span className="text-[10px] text-muted-foreground border border-border px-1.5 py-0.5 rounded-full">
                          Referenced by history
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-xs text-muted-foreground">
                      <CalendarDays size={11} />
                      <span>
                        {formatDisplayDate(version.effectiveFrom)}
                        {' → '}
                        {version.effectiveUntil ? formatDisplayDate(version.effectiveUntil) : <span className="text-emerald-500 font-semibold">Present</span>}
                      </span>
                      <span className="text-border mx-1">·</span>
                      <span>{entryCount} slot{entryCount !== 1 ? 's' : ''}</span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {version.status === 'ACTIVE' && (
                    <button
                      onClick={() => setShowSlotEditorModal(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-primary/10 hover:bg-primary/20 text-primary transition-colors border border-primary/20"
                      title="Edit slots in this active timetable"
                    >
                      <Pencil size={13} />
                      Edit Slots
                    </button>
                  )}
                  <button
                    onClick={() => setExpandedVersionId(isExpanded ? null : version.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-secondary hover:bg-muted-foreground/15 text-foreground transition-colors border border-border"
                  >
                    <Eye size={13} />
                    {isExpanded ? 'Hide' : 'View'}
                  </button>
                  <button
                    onClick={() => handleDuplicateAndApply(version)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-secondary hover:bg-muted-foreground/15 text-foreground transition-colors border border-border"
                    title="Duplicate this version as a new revision"
                  >
                    <Copy size={13} />
                    Duplicate
                  </button>
                  <button
                    onClick={() => handleExportVersion(version)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-secondary hover:bg-muted-foreground/15 text-foreground transition-colors border border-border"
                    title="Export as JSON"
                  >
                    <Download size={13} />
                    Export
                  </button>
                  {version.status !== 'ACTIVE' && (
                    <button
                      onClick={() => handleDeleteVersion(version)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 transition-colors"
                      title={isReferenced ? 'Cannot delete — referenced by history' : 'Delete version'}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {/* Meta footer */}
              <div className="px-5 pb-3 text-[11px] text-muted-foreground flex items-center gap-3 border-t border-border/50 pt-2.5">
                <Clock size={10} />
                <span>Created {formatDateTime(version.createdAt)}</span>
                <span className="text-border">·</span>
                <span>ID: <span className="font-mono">{version.id.slice(0, 8)}…</span></span>
              </div>

              {/* Expanded timetable grid */}
              {isExpanded && (
                <div className="border-t border-border bg-muted/10 px-5 py-4">
                  <TimetableGrid entries={version.entries} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Version timeline visualization */}
      {sortedVersions.length > 1 && (
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-4">Version Timeline</h2>
          <div className="flex items-center gap-0 overflow-x-auto pb-2">
            {[...sortedVersions].reverse().map((version, idx) => (
              <div key={version.id} className="flex items-center">
                <div className={`shrink-0 rounded-xl border px-3 py-2.5 text-center min-w-[120px] ${
                  version.status === 'ACTIVE'
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-secondary border-border'
                }`}>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase">v{version.versionNumber}</p>
                  <p className="text-xs font-semibold text-foreground mt-0.5">{formatDisplayDate(version.effectiveFrom)}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {version.effectiveUntil ? `→ ${formatDisplayDate(version.effectiveUntil)}` : '→ Present'}
                  </p>
                </div>
                {idx < sortedVersions.length - 1 && (
                  <ArrowRight size={14} className="text-muted-foreground mx-1 shrink-0" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Effective Date Modal */}
      {showEffectiveDateModal && (
        <EffectiveDateModal
          currentVersions={timetableVersions}
          newEntryCount={duplicatingVersion?.entries.length}
          onConfirm={handleEffectiveDateConfirm}
          onCancel={() => {
            setShowEffectiveDateModal(false);
            setDuplicatingVersion(null);
          }}
        />
      )}

      {/* Slot Editor Modal */}
      {showSlotEditorModal && (
        <TimetableSlotEditorModal
          initialEntries={activeEntries}
          availableSubjects={subjects}
          onSave={handleSaveSlotEdits}
          onCancel={() => setShowSlotEditorModal(false)}
        />
      )}
    </div>
  );
}
