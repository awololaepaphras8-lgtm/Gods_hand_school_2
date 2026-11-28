import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  ParentAccount,
  StudentAccount,
  TeacherAccount,
  UserRole,
} from '../types';
import { GRADE_GROUPS } from '../constants';
import {
  PortalTargetView,
  SearchCategory,
  SearchFilters,
  SearchResultMatch,
  buildSearchableIndex,
  executeLocalSearch,
} from '../utils/localSearchEngine';

interface LocalSmartSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
  state: AppState;
  role: UserRole;
  currentStudent?: StudentAccount | null;
  currentParent?: ParentAccount | null;
  currentTeacher?: TeacherAccount | null;
  onNavigate: (view: PortalTargetView) => void;
}

export const LocalSmartSearchModal: React.FC<LocalSmartSearchModalProps> = ({
  isOpen,
  onClose,
  initialQuery = '',
  state,
  role,
  currentStudent = null,
  currentParent = null,
  currentTeacher = null,
  onNavigate,
}) => {
  const [query, setQuery] = useState<string>(initialQuery);
  const [category, setCategory] = useState<SearchCategory>('all');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [termFilter, setTermFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'confirmed' | 'pending' | 'published'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialQuery) setQuery(initialQuery);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
    }
  }, [isOpen, initialQuery]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const index = useMemo(
    () =>
      buildSearchableIndex({
        state,
        role,
        currentStudent,
        currentParent,
        currentTeacher,
      }),
    [state, role, currentStudent, currentParent, currentTeacher]
  );

  // Compute counts per category matching current query/grade/term/status (excluding category tab itself)
  const categoryCounts = useMemo(() => {
    const baseResults = executeLocalSearch(index, {
      query,
      category: 'all',
      gradeFilter,
      termFilter,
      statusFilter,
    });
    const counts: Record<SearchCategory, number> = {
      all: baseResults.length,
      programs_fees: 0,
      subjects_timetables: 0,
      students: 0,
      payments_results: 0,
      staff_parents: 0,
      school_info: 0,
    };
    baseResults.forEach(item => {
      counts[item.record.category] += 1;
    });
    return counts;
  }, [index, query, gradeFilter, termFilter, statusFilter]);

  const results: SearchResultMatch[] = useMemo(() => {
    const filters: SearchFilters = {
      query,
      category,
      gradeFilter,
      termFilter,
      statusFilter,
    };
    return executeLocalSearch(index, filters);
  }, [index, query, category, gradeFilter, termFilter, statusFilter]);

  const selectedMatch = useMemo(() => {
    if (!results.length) return null;
    if (selectedId) {
      const found = results.find(r => r.record.id === selectedId);
      if (found) return found;
    }
    return results[0];
  }, [results, selectedId]);

  const categoryTabs = useMemo(() => {
    const base: { id: SearchCategory; label: string; icon: string }[] = [
      { id: 'all', label: 'All', icon: '🔎' },
      { id: 'programs_fees', label: 'Programs & Fees', icon: '💳' },
      { id: 'subjects_timetables', label: 'Subjects & Timetables', icon: '📚' },
      { id: 'school_info', label: 'School Info & FAQs', icon: '🏛️' },
    ];
    if (role !== UserRole.GUEST) {
      base.splice(2, 0, { id: 'students', label: 'Students', icon: '👨‍🎓' });
      base.splice(3, 0, { id: 'payments_results', label: 'Payments & Results', icon: '📜' });
    }
    if (role === UserRole.ADMIN || role === UserRole.TEACHER || role === UserRole.PARENT) {
      base.push({ id: 'staff_parents', label: role === UserRole.ADMIN ? 'Staff & Parents' : 'Academic Staff', icon: '👩‍🏫' });
    }
    return base;
  }, [role]);

  const quickQueries = useMemo(() => {
    const common = [
      'SS 1 (Science)',
      'SS 1 (Art)',
      'SS 1 (Commercial)',
      'Basic 5 fees',
      'Apata Ibadan location',
      'Result Checker',
    ];
    if (role === UserRole.ADMIN) {
      return ['Pending', 'SS 1 (Science)', 'Mathematics', 'Exam Timetable', ...common.slice(3)];
    }
    if (role === UserRole.TEACHER) {
      return ['Timetable', 'Mathematics', 'SS 1 (Art)', 'Basic 1'];
    }
    return common;
  }, [role]);

  const hasActiveFilters =
    query.trim() !== '' ||
    category !== 'all' ||
    gradeFilter !== 'ALL' ||
    termFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setGradeFilter('ALL');
    setTermFilter('ALL');
    setStatusFilter('ALL');
    setSelectedId(null);
    inputRef.current?.focus();
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Local School Search and Filter"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-start justify-center p-2 sm:p-4 md:p-6 overflow-y-auto"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-5xl bg-white dark:bg-slate-900 rounded-3xl border-2 border-yellow-400 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto"
      >
        {/* Top Search Bar Header */}
        <div className="p-4 sm:p-5 bg-blue-950 text-white border-b border-blue-800 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-yellow-400 text-blue-950 flex items-center justify-center font-black text-lg shrink-0">
                🔍
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-yellow-400 font-serif truncate">
                  Smart School Search & Filter
                </h2>
                <p className="text-[11px] text-blue-200 truncate">
                  Instant offline search across school programs, fees, subjects, timetables & your authorized records
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Search"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-black text-base transition-colors shrink-0"
            >
              ✕
            </button>
          </div>

          {/* Search Input Box */}
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                🔎
              </span>
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  setSelectedId(null);
                }}
                placeholder="Search class fees, Science / Art / Commercial, subjects, timetables, student ID, location..."
                className="w-full min-h-[46px] pl-10 pr-20 py-2.5 rounded-2xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 font-semibold text-sm border-2 border-yellow-400/80 focus:border-yellow-300 outline-none shadow-inner"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black hover:bg-slate-200 dark:hover:bg-slate-600"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Quick Suggestion Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-blue-300 mr-1">
              Quick Filter:
            </span>
            {quickQueries.map(chip => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setQuery(chip);
                  setSelectedId(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-blue-900/90 hover:bg-yellow-400 hover:text-blue-950 text-blue-100 border border-blue-700 text-[11px] font-bold transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Category Tabs & Multi-Filter Bar */}
        <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 space-y-3">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categoryTabs.map(tab => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCategory(tab.id);
                    setSelectedId(null);
                  }}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap transition-all border shrink-0 ${
                    active
                      ? 'bg-blue-900 text-yellow-400 border-blue-900 dark:bg-yellow-400 dark:text-blue-950 dark:border-yellow-400 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                      active
                        ? 'bg-white/20 text-current'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {categoryCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Secondary Structured Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            <select
              aria-label="Filter by Class or Department"
              value={gradeFilter}
              onChange={e => {
                setGradeFilter(e.target.value);
                setSelectedId(null);
              }}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-600"
            >
              <option value="ALL">All Classes & Departments</option>
              {GRADE_GROUPS.map(group => (
                <optgroup key={group.name} label={group.name}>
                  {group.levels.map(lvl => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <select
              aria-label="Filter by Academic Term"
              value={termFilter}
              onChange={e => {
                setTermFilter(e.target.value);
                setSelectedId(null);
              }}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-600"
            >
              <option value="ALL">All Academic Terms</option>
              <option value="First Term">First Term</option>
              <option value="Second Term">Second Term</option>
              <option value="Third Term">Third Term</option>
            </select>

            <select
              aria-label="Filter by Status"
              value={statusFilter}
              onChange={e => {
                setStatusFilter(e.target.value as any);
                setSelectedId(null);
              }}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-600"
            >
              <option value="ALL">All Record Statuses</option>
              <option value="published">Published / Active</option>
              <option value="confirmed">Confirmed / Cleared</option>
              <option value="pending">Pending Verification</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/60 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-xs font-black uppercase tracking-wider transition-colors"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Results Split Area */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Column: Matching Results List */}
          <div className="lg:col-span-7 overflow-y-auto p-3 sm:p-4 space-y-2.5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
              <span>
                {results.length} matching local {results.length === 1 ? 'record' : 'records'}
              </span>
              <span className="uppercase tracking-wider">Scope: {role}</span>
            </div>

            {results.length === 0 ? (
              <div className="p-8 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 space-y-3">
                <p className="text-2xl">🔎</p>
                <p className="text-sm font-black text-slate-800 dark:text-slate-100">
                  No local records match your current search or filters
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Try searching for a class name (e.g., Basic 3, JSS 2, SS 1 Art, SS 2 Science, SS 3 Commercial), a subject, or clear filters.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-900 text-yellow-400 text-xs font-black uppercase tracking-wider"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            ) : (
              results.map(({ record, matchedTerms }) => {
                const isSelected = selectedMatch?.record.id === record.id;
                return (
                  <div
                    key={record.id}
                    onClick={() => setSelectedId(record.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(record.id);
                      }
                    }}
                    className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all text-left space-y-1.5 ${
                      isSelected
                        ? 'border-blue-900 dark:border-yellow-400 bg-blue-50/80 dark:bg-blue-950/50 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-lg shrink-0">{record.icon}</span>
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 dark:text-yellow-400">
                            {record.categoryLabel}
                          </span>
                          <h3 className="text-sm font-black text-slate-900 dark:text-white break-words">
                            {record.title}
                          </h3>
                        </div>
                      </div>
                      {record.grade && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-black shrink-0">
                          {record.grade}
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 break-words">
                      {record.subtitle}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 break-words">
                      {record.description}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1">
                        {matchedTerms.slice(0, 3).map(term => (
                          <span
                            key={term}
                            className="px-1.5 py-0.5 rounded bg-yellow-100 dark:bg-yellow-950/60 text-blue-950 dark:text-yellow-300 text-[10px] font-bold"
                          >
                            match: {term}
                          </span>
                        ))}
                      </div>
                      {record.targetView && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            onNavigate(record.targetView!);
                            onClose();
                          }}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-blue-900 hover:bg-blue-800 text-yellow-400 text-[11px] font-black uppercase tracking-wider shrink-0"
                        >
                          {record.actionLabel || 'Open'} →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Selected Record Details Preview */}
          <div className="lg:col-span-5 overflow-y-auto p-4 sm:p-5 bg-slate-50/70 dark:bg-slate-950/50">
            {selectedMatch ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-blue-900 text-yellow-400 flex items-center justify-center text-xl shrink-0 shadow-sm">
                    {selectedMatch.record.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-blue-700 dark:text-yellow-400">
                      {selectedMatch.record.categoryLabel}
                    </p>
                    <h3 className="text-base sm:text-lg font-black text-blue-950 dark:text-white font-serif break-words">
                      {selectedMatch.record.title}
                    </h3>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                      {selectedMatch.record.subtitle}
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  {selectedMatch.record.details.map(detail => (
                    <div
                      key={detail.label}
                      className="border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-2 last:pb-0"
                    >
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                        {detail.label}
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 break-words whitespace-pre-wrap mt-0.5">
                        {detail.value}
                      </p>
                    </div>
                  ))}
                </div>

                {selectedMatch.record.targetView && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(selectedMatch.record.targetView!);
                      onClose();
                    }}
                    className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2"
                  >
                    <span>{selectedMatch.record.actionLabel || 'Open Section'}</span>
                    <span>→</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-center text-xs text-slate-400 p-6">
                Select any search result to inspect full local details.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
