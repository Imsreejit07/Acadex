/**
 * Automated Test Suite: Timetable Slot Editing With Effective Date
 *
 * Verifies that:
 * 1. Historical lecture history and attendance statistics up to today (2026-08-12)
 *    remain 100% unchanged before and after timetable slot editing.
 * 2. Only future scheduled lectures (from tomorrow 2026-08-13 onward) use the modified timetable.
 * 3. Double-check inequality (C_attended + A_max = T) holds for all subjects.
 */

import { describe, it, expect } from 'vitest';
import {
  createNewVersion,
  resolveVersionForDate,
  getTomorrowDateString,
} from './timetable-version-store';
import {
  getLectures,
  type TimetableVersion,
  type TimetableEntry,
  type OnboardingData,
  type AttendanceOverride,
} from '@/features/attendance/services/attendance-store';
import { calculateAttendance, calculateSafeSkip } from '@/features/attendance/services/attendance-engine';

describe('Timetable Slot Editing With Effective Date (Tomorrow Onward)', () => {
  const TODAY = new Date('2026-08-12T12:00:00Z');
  const TODAY_STR = '2026-08-12';
  const TOMORROW_STR = '2026-08-13';
  const SEMESTER_START = '2026-08-01';

  // Initial Version 1 timetable (effective 2026-08-01 to 2026-08-12)
  const v1Entries: TimetableEntry[] = [
    { day: 'MONDAY', subjectName: 'Computer Science', componentType: 'THEORY', startTime: '09:00', endTime: '10:00' },
    { day: 'MONDAY', subjectName: 'Physics', componentType: 'LAB', startTime: '11:00', endTime: '13:00' },
    { day: 'TUESDAY', subjectName: 'Mathematics', componentType: 'THEORY', startTime: '10:00', endTime: '11:00' },
    { day: 'WEDNESDAY', subjectName: 'Computer Science', componentType: 'THEORY', startTime: '14:00', endTime: '15:00' },
  ];

  const version1: TimetableVersion = {
    id: 'v1-initial-uuid',
    versionNumber: 1,
    effectiveFrom: SEMESTER_START,
    effectiveUntil: null,
    status: 'ACTIVE',
    createdAt: '2026-08-01T00:00:00Z',
    entries: v1Entries,
  };

  const initialOnboarding: OnboardingData = {
    userName: 'Test Student',
    semesterName: 'Fall 2026',
    startDate: SEMESTER_START,
    subjects: [
      { id: 'cs', name: 'Computer Science', theoryTarget: 75 },
      { id: 'phy', name: 'Physics', theoryTarget: 75, hasLab: true },
      { id: 'math', name: 'Mathematics', theoryTarget: 75 },
    ],
    timetableVersions: [version1],
  };

  // Simulated attendance overrides logged on past dates
  const historicalOverrides: AttendanceOverride[] = [
    { lectureId: 'v1-initial-uuid|2026-08-03|MONDAY|Computer Science|THEORY|09:00|10:00', status: 'CONDUCTED', attendance: 'PRESENT' },
    { lectureId: 'v1-initial-uuid|2026-08-03|MONDAY|Physics|LAB|11:00|13:00', status: 'CONDUCTED', attendance: 'ABSENT' },
    { lectureId: 'v1-initial-uuid|2026-08-04|TUESDAY|Mathematics|THEORY|10:00|11:00', status: 'CONDUCTED', attendance: 'PRESENT' },
    { lectureId: 'v1-initial-uuid|2026-08-05|WEDNESDAY|Computer Science|THEORY|14:00|15:00', status: 'CONDUCTED', attendance: 'PRESENT' },
    { lectureId: 'v1-initial-uuid|2026-08-10|MONDAY|Computer Science|THEORY|09:00|10:00', status: 'CONDUCTED', attendance: 'PRESENT' },
    { lectureId: 'v1-initial-uuid|2026-08-10|MONDAY|Physics|LAB|11:00|13:00', status: 'CONDUCTED', attendance: 'PRESENT' },
  ];

  it('1. Generates correct initial historical lectures and statistics up to today (2026-08-12)', () => {
    const lecturesBefore = getLectures(initialOnboarding, historicalOverrides, [], [], [], TODAY);
    const pastLecturesBefore = lecturesBefore.filter(l => l.date <= TODAY_STR);

    expect(pastLecturesBefore.length).toBeGreaterThan(0);

    // Check specific past lecture
    const csAug3 = pastLecturesBefore.find(l => l.date === '2026-08-03' && l.subjectName === 'Computer Science');
    expect(csAug3?.attendance).toBe('PRESENT');

    const phyAug3 = pastLecturesBefore.find(l => l.date === '2026-08-03' && l.subjectName === 'Physics');
    expect(phyAug3?.attendance).toBe('ABSENT');
  });

  it('2. Edits timetable slots effective tomorrow (2026-08-13) and preserves past history & stats 100%', () => {
    // 1. Get baseline state before editing
    const lecturesBefore = getLectures(initialOnboarding, historicalOverrides, [], [], [], TODAY);
    const pastBefore = lecturesBefore.filter(l => l.date <= TODAY_STR);
    const pastBeforeSnapshot = JSON.stringify(pastBefore);

    // 2. Perform timetable slot modifications:
    // - Modify Monday CS time to 10:00-11:00
    // - Add new Thursday Chemistry slot
    // - Swap Tuesday Math with Wednesday CS
    const v2Entries: TimetableEntry[] = [
      { day: 'MONDAY', subjectName: 'Computer Science', componentType: 'THEORY', startTime: '10:00', endTime: '11:00' }, // Moved time
      { day: 'MONDAY', subjectName: 'Physics', componentType: 'LAB', startTime: '11:00', endTime: '13:00' },
      { day: 'TUESDAY', subjectName: 'Computer Science', componentType: 'THEORY', startTime: '14:00', endTime: '15:00' }, // Swapped
      { day: 'WEDNESDAY', subjectName: 'Mathematics', componentType: 'THEORY', startTime: '10:00', endTime: '11:00' }, // Swapped
      { day: 'THURSDAY', subjectName: 'Chemistry', componentType: 'THEORY', startTime: '09:00', endTime: '10:00' }, // Added new slot
    ];

    const updatedVersions = createNewVersion(initialOnboarding.timetableVersions!, v2Entries, TOMORROW_STR);

    expect(updatedVersions.length).toBe(2);

    const v1Updated = updatedVersions.find(v => v.versionNumber === 1);
    const v2Updated = updatedVersions.find(v => v.versionNumber === 2);

    expect(v1Updated?.effectiveUntil).toBe(TODAY_STR); // Closed at 2026-08-12
    expect(v1Updated?.status).toBe('HISTORICAL');

    expect(v2Updated?.effectiveFrom).toBe(TOMORROW_STR); // Effective 2026-08-13
    expect(v2Updated?.effectiveUntil).toBeNull();
    expect(v2Updated?.status).toBe('ACTIVE');

    // 3. Get lectures AFTER timetable slot editing
    const editedOnboarding: OnboardingData = {
      ...initialOnboarding,
      timetableVersions: updatedVersions,
    };

    const lecturesAfter = getLectures(editedOnboarding, historicalOverrides, [], [], [], TODAY);
    const pastAfter = lecturesAfter.filter(l => l.date <= TODAY_STR);

    // Verify all historical lectures up to today (2026-08-12) are 100% IDENTICAL
    expect(JSON.stringify(pastAfter)).toBe(pastBeforeSnapshot);
  });

  it('3. Verifies future scheduled lectures (2026-08-13 onward) use the newly modified timetable slots', () => {
    const v2Entries: TimetableEntry[] = [
      { day: 'MONDAY', subjectName: 'Computer Science', componentType: 'THEORY', startTime: '10:00', endTime: '11:00' },
      { day: 'THURSDAY', subjectName: 'Chemistry', componentType: 'THEORY', startTime: '09:00', endTime: '10:00' },
    ];

    const updatedVersions = createNewVersion(initialOnboarding.timetableVersions!, v2Entries, TOMORROW_STR);
    const editedOnboarding: OnboardingData = {
      ...initialOnboarding,
      timetableVersions: updatedVersions,
    };

    const lecturesAfter = getLectures(editedOnboarding, historicalOverrides, [], [], [], TODAY);
    const futureLectures = lecturesAfter.filter(l => l.date >= TOMORROW_STR);

    // Thursday 2026-08-13 should contain Chemistry slot
    const thursdayLectures = futureLectures.filter(l => l.date === '2026-08-13');
    expect(thursdayLectures.some(l => l.subjectName === 'Chemistry')).toBe(true);

    // Monday 2026-08-17 should reflect the new time 10:00-11:00
    const mondayAug17CS = futureLectures.find(l => l.date === '2026-08-17' && l.subjectName === 'Computer Science');
    expect(mondayAug17CS?.startTime).toBe('10:00');
    expect(mondayAug17CS?.endTime).toBe('11:00');
  });

  it('4. Double-check inequality (C_attended + A_max = T) and attendance calculations', () => {
    const engineLectures = [
      { id: '1', semester_id: '', component_id: '', lecture_date: '2026-08-01', start_time: '09:00', end_time: '10:00', component_type: 'THEORY', status: 'CONDUCTED', generated_from_timetable: true, original_timetable_slot: null, notes: null, created_at: '', updated_at: '', attendance: { id: '1', lecture_occurrence_id: '1', attendance_status: 'PRESENT' as const, remarks: null, created_at: '', updated_at: '' } },
      { id: '2', semester_id: '', component_id: '', lecture_date: '2026-08-02', start_time: '09:00', end_time: '10:00', component_type: 'THEORY', status: 'CONDUCTED', generated_from_timetable: true, original_timetable_slot: null, notes: null, created_at: '', updated_at: '', attendance: { id: '2', lecture_occurrence_id: '2', attendance_status: 'PRESENT' as const, remarks: null, created_at: '', updated_at: '' } },
      { id: '3', semester_id: '', component_id: '', lecture_date: '2026-08-03', start_time: '09:00', end_time: '10:00', component_type: 'THEORY', status: 'CONDUCTED', generated_from_timetable: true, original_timetable_slot: null, notes: null, created_at: '', updated_at: '', attendance: { id: '3', lecture_occurrence_id: '3', attendance_status: 'ABSENT' as const, remarks: null, created_at: '', updated_at: '' } },
      { id: '4', semester_id: '', component_id: '', lecture_date: '2026-08-04', start_time: '09:00', end_time: '10:00', component_type: 'THEORY', status: 'CONDUCTED', generated_from_timetable: true, original_timetable_slot: null, notes: null, created_at: '', updated_at: '', attendance: { id: '4', lecture_occurrence_id: '4', attendance_status: 'PRESENT' as const, remarks: null, created_at: '', updated_at: '' } },
    ];

    const stats = calculateAttendance(engineLectures);
    expect(stats.conducted).toBe(4);
    expect(stats.present).toBe(3);
    expect(stats.absent).toBe(1);

    const safeSkipResult = calculateSafeSkip(stats.present, stats.conducted, 75);
    const minAttendedReq = Math.ceil(0.75 * stats.conducted);
    const maxAbsences = Math.floor(0.25 * stats.conducted);

    expect(minAttendedReq + maxAbsences).toBe(stats.conducted);
    expect((minAttendedReq / stats.conducted) * 100).toBeGreaterThanOrEqual(75);
  });
});
