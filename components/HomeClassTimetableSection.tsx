import React, { useMemo, useState } from 'react';
import { ClassTimetable, ExamTimetable, GradeLevel } from '../types';
import { GRADE_GROUPS, GRADE_ORDER } from '../constants';
import { createDefaultClassTimetable } from '../constants/timetableDefaults';
import { StudentTimetableCard } from './StudentTimetableCard';

interface HomeClassTimetableSectionProps {
  timetables: ClassTimetable[];
  examTimetables: ExamTimetable[];
  activeTerm?: string;
  onOpenCbtPortal?: (grade?: string) => void;
}

export const HomeClassTimetableSection: React.FC<HomeClassTimetableSectionProps> = ({
  timetables = [],
  examTimetables = [],
  activeTerm = 'First Term',
  onOpenCbtPortal
}) => {
  const [selectedGrade, setSelectedGrade] = useState<GradeLevel>('Basic 1');

  // Ensure every class in GRADE_ORDER has an active timetable on School Home
  // (prioritizing Admin/Teacher saved timetables from Supabase, with structured default fallback)
  const resolvedTimetables = useMemo(() => {
    const map = new Map<string, ClassTimetable>();
    (timetables || []).forEach(tt => {
      if (tt?.grade) {
        map.set(`${tt.grade}::${tt.term || activeTerm}`, tt);
        if (!map.has(tt.grade)) {
          map.set(tt.grade, tt);
        }
      }
    });

    const selectedKey = `${selectedGrade}::${activeTerm}`;
    if (!map.has(selectedKey) && !map.has(selectedGrade)) {
      return [...(timetables || []), createDefaultClassTimetable(selectedGrade, activeTerm)];
    }
    return timetables || [];
  }, [timetables, selectedGrade, activeTerm]);

  return (
    <section
      id="home-class-timetable"
      className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 sm:mt-10"
      aria-labelledby="home-timetable-heading"
    >
      <div className="bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-yellow-400/80 overflow-hidden">
        {/* Section Header + Quick Class Picker */}
        <div className="bg-slate-900 text-white px-5 py-6 sm:px-8 sm:py-7 border-b border-slate-800">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5 min-w-0">
              <p className="text-[11px] font-black uppercase tracking-widest text-yellow-400">
                Academic Class Schedule • {activeTerm}
              </p>
              <h2
                id="home-timetable-heading"
                className="text-xl sm:text-3xl font-serif font-black text-white tracking-tight"
              >
                School Class Timetables
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                Select any class from Crèche to SS 3 to view its weekly lessons, daily break times, and published examination timetable.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="home-timetable-grade-select"
                  className="text-[10px] font-black uppercase tracking-wider text-slate-300"
                >
                  Quick Select Class
                </label>
                <select
                  id="home-timetable-grade-select"
                  value={selectedGrade}
                  onChange={(e) => setSelectedGrade(e.target.value as GradeLevel)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-600 text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-yellow-400"
                >
                  {GRADE_GROUPS.map(group => (
                    <optgroup key={group.name} label={group.name} className="bg-slate-900 text-white">
                      {group.levels.map(lvl => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {onOpenCbtPortal && (
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-transparent hidden sm:block select-none">
                    CBT Portal
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenCbtPortal(selectedGrade)}
                    className="min-h-[44px] px-4 py-2.5 bg-yellow-400 hover:bg-yellow-300 text-blue-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
                  >
                    <span>💻</span>
                    <span>Take Timed CBT Exam</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Class Group Quick Selector Buttons */}
          <div className="mt-5 pt-4 border-t border-slate-800 space-y-2.5">
            {GRADE_GROUPS.map(group => (
              <div key={group.name} className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 w-full sm:w-36 shrink-0">
                  {group.name}
                </span>
                <div className="flex flex-wrap gap-1.5 flex-1">
                  {group.levels.map(lvl => {
                    const isSelected = selectedGrade === lvl;
                    const hasSaved = (timetables || []).some(
                      t => t.grade === lvl && (t.term || activeTerm) === activeTerm
                    );
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setSelectedGrade(lvl as GradeLevel)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-yellow-400 text-blue-950 font-black shadow-sm'
                            : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700 border border-slate-700'
                        }`}
                        title={hasSaved ? `${lvl} (Synced from Academic Office)` : `${lvl} Standard Schedule`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Class Timetable Card */}
        <div className="p-3 sm:p-6 bg-slate-50">
          <StudentTimetableCard
            grade={selectedGrade}
            activeTerm={activeTerm}
            timetables={resolvedTimetables}
            examTimetables={examTimetables}
          />
        </div>
      </div>
    </section>
  );
};

export { GRADE_ORDER };
