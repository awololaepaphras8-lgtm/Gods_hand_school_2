import React, { useMemo, useState } from 'react';
import { CbtAttempt, CbtExam, CbtOptionKey, CbtQuestion } from '../types';
import { GRADE_ORDER, STANDARD_SUBJECTS } from '../constants';
import { draftsToCbtQuestions, parseBulkObjectiveQuestions, parseObjectiveAnswerKey, ParsedCbtQuestionDraft } from '../utils/cbtParser';
import { realtimeService } from '../services/supabaseService';

interface AdminCbtManagerProps {
  exams: CbtExam[];
  attempts: CbtAttempt[];
  adminName?: string;
  onSaveExam: (exam: CbtExam) => Promise<{ ok: boolean; error?: string }> | void;
  onDeleteExam: (examId: string) => void;
  onLaunchExam?: (examId: string) => void;
}

const SAMPLE_PASTE_TEXT = `1. What is the value of 3/4 + 1/2?
A) 1 1/4
B) 5/4
C) 4/6
D) 1 1/2
Answer: A

2. Which of the following is a primary source of solar energy on Earth?
A) The Moon
B) The Sun
C) Wind Turbines
D) Coal
Answer: B

3. Who is the founder of faith-based excellence? Choose the correctly punctuated sentence:
A) we are going to school today
B) We are going to school today.
C) we Are going to School today!
D) Going to school today we are
Answer: B`;

const DURATION_PRESETS = [10, 15, 20, 30, 45, 60, 90];
const QUESTIONS_PER_STUDENT_PRESETS = [10, 20, 25, 30, 40, 50];
const MIN_BANK_QUESTIONS = 50;

const createBlankDraft = (): ParsedCbtQuestionDraft => ({
  id: `CBTQ-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
  questionText: '',
  optionA: '',
  optionB: '',
  optionC: '',
  optionD: '',
  correctOption: 'A'
});

const formatSeconds = (totalSec: number): string => {
  const safe = Math.max(0, Math.floor(totalSec || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const AdminCbtManager: React.FC<AdminCbtManagerProps> = ({
  exams = [],
  attempts = [],
  adminName = 'School Administrator',
  onSaveExam,
  onDeleteExam,
  onLaunchExam
}) => {
  const [subView, setSubView] = useState<'builder' | 'library' | 'results'>('builder');

  // Builder form state
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Mathematics');
  const [grade, setGrade] = useState<string>('Basic 5');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [questionsPerStudent, setQuestionsPerStudent] = useState<number>(30);
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(true);
  const [isPublished, setIsPublished] = useState<boolean>(true);
  const [pasteBoxText, setPasteBoxText] = useState('');
  const [answerKeyText, setAnswerKeyText] = useState('');
  const [questionDrafts, setQuestionDrafts] = useState<ParsedCbtQuestionDraft[]>([]);
  const [parseNotice, setParseNotice] = useState<{ type: 'info' | 'warn'; messages: string[] } | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Library & Results state
  const [libraryFilterGrade, setLibraryFilterGrade] = useState<string>('ALL');
  const [selectedResultsExamId, setSelectedResultsExamId] = useState<string>('ALL');
  const [copiedExamId, setCopiedExamId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetBuilder = () => {
    setEditingExamId(null);
    setTitle('');
    setSubject('Mathematics');
    setGrade('Basic 5');
    setDurationMinutes(30);
    setQuestionsPerStudent(30);
    setShuffleQuestions(true);
    setIsPublished(true);
    setPasteBoxText('');
    setAnswerKeyText('');
    setQuestionDrafts([]);
    setParseNotice(null);
    setSaveFeedback(null);
  };

  const handleLoadExamForEdit = (exam: CbtExam) => {
    setEditingExamId(exam.id);
    setTitle(exam.title);
    setSubject(exam.subject);
    setGrade(exam.grade);
    setDurationMinutes(exam.durationMinutes);
    setQuestionsPerStudent(exam.questionsPerStudent || exam.questions?.length || 30);
    setShuffleQuestions(exam.shuffleQuestions !== false);
    setIsPublished(exam.isPublished);
    setQuestionDrafts(
      (exam.questions || []).map(q => ({
        id: q.id,
        questionText: q.questionText,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: q.correctOption
      }))
    );
    setPasteBoxText('');
    setAnswerKeyText('');
    setParseNotice(null);
    setSaveFeedback(null);
    setSubView('builder');
  };

  const handleParsePasteBox = (mode: 'replace' | 'append') => {
    const result = parseBulkObjectiveQuestions(pasteBoxText);
    if (result.questions.length === 0) {
      setParseNotice({ type: 'warn', messages: result.warnings });
      return;
    }

    const extraKeyMap = answerKeyText.trim() ? parseObjectiveAnswerKey(answerKeyText) : {};
    const mergedQuestions = result.questions.map((q, idx) => {
      const overrideAns = extraKeyMap[idx + 1];
      return overrideAns ? { ...q, correctOption: overrideAns } : q;
    });

    setQuestionDrafts(prev =>
      mode === 'append' ? [...prev, ...mergedQuestions] : mergedQuestions
    );
    setParseNotice({
      type: result.warnings.length > 0 && Object.keys(extraKeyMap).length === 0 ? 'warn' : 'info',
      messages: [
        `Parsed ${mergedQuestions.length} objective question${mergedQuestions.length === 1 ? '' : 's'} into editable cards below.`,
        ...(Object.keys(extraKeyMap).length > 0
          ? [`Applied ${Object.keys(extraKeyMap).length} answer key mapping(s) from the Answer Key box.`]
          : result.warnings.slice(0, 5))
      ]
    });
  };

  const handleApplyAnswerKey = () => {
    const keyMap = parseObjectiveAnswerKey(answerKeyText);
    const entries = Object.entries(keyMap);
    if (entries.length === 0) {
      setParseNotice({
        type: 'warn',
        messages: ['No valid answer pairs found. Use format like: Objective Answer Key: 1-B, 2-C, 3-B, 4-B, 5-B']
      });
      return;
    }
    if (questionDrafts.length === 0) {
      setParseNotice({
        type: 'warn',
        messages: [`Detected ${entries.length} answer key entries. Add or parse questions first, then click Apply Answer Key.`]
      });
      return;
    }

    let appliedCount = 0;
    setQuestionDrafts(prev =>
      prev.map((q, idx) => {
        const mapped = keyMap[idx + 1];
        if (mapped) {
          appliedCount += 1;
          return { ...q, correctOption: mapped };
        }
        return q;
      })
    );

    setParseNotice({
      type: 'info',
      messages: [`Applied Objective Answer Key to ${appliedCount} of ${questionDrafts.length} question cards.`]
    });
  };

  const handleUpdateDraft = (idx: number, updates: Partial<ParsedCbtQuestionDraft>) => {
    setQuestionDrafts(prev =>
      prev.map((q, i) => (i === idx ? { ...q, ...updates } : q))
    );
  };

  const handleMoveDraft = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= questionDrafts.length) return;
    setQuestionDrafts(prev => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const handleRemoveDraft = (idx: number) => {
    setQuestionDrafts(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSaveExamToSupabase = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveFeedback(null);

    if (!title.trim()) {
      setSaveFeedback({ type: 'error', text: 'Please enter an Exam Title.' });
      return;
    }
    if (!subject.trim()) {
      setSaveFeedback({ type: 'error', text: 'Please specify a Subject.' });
      return;
    }
    if (!durationMinutes || durationMinutes < 1) {
      setSaveFeedback({ type: 'error', text: 'Duration must be at least 1 minute.' });
      return;
    }
    if (questionDrafts.length < MIN_BANK_QUESTIONS) {
      setSaveFeedback({
        type: 'error',
        text: `Please add at least ${MIN_BANK_QUESTIONS} objective questions to the exam bank before saving (currently ${questionDrafts.length}/${MIN_BANK_QUESTIONS}).`
      });
      return;
    }
    if (!questionsPerStudent || questionsPerStudent < 1 || questionsPerStudent > questionDrafts.length) {
      setSaveFeedback({
        type: 'error',
        text: `Questions for each student to answer must be between 1 and ${questionDrafts.length} (total questions in the bank).`
      });
      return;
    }

    const incompleteIdx = questionDrafts.findIndex(
      q =>
        !q.questionText.trim() ||
        !q.optionA.trim() ||
        !q.optionB.trim() ||
        !q.optionC.trim() ||
        !q.optionD.trim()
    );
    if (incompleteIdx !== -1) {
      setSaveFeedback({
        type: 'error',
        text: `Question ${incompleteIdx + 1} is missing prompt text or one of Options A–D.`
      });
      return;
    }

    const examId = editingExamId || `CBT-${Date.now()}`;
    const existingExam = exams.find(ex => ex.id === examId);
    const now = new Date().toISOString();
    const questions: CbtQuestion[] = draftsToCbtQuestions(questionDrafts, examId).map(q => ({
      ...q,
      createdAt: q.createdAt || now
    }));

    const examPayload: CbtExam = {
      id: examId,
      title: title.trim(),
      subject: subject.trim(),
      grade,
      durationMinutes: Number(durationMinutes),
      questionsPerStudent: Math.min(Number(questionsPerStudent), questions.length),
      shuffleQuestions,
      isPublished,
      createdBy: existingExam?.createdBy || adminName,
      createdAt: existingExam?.createdAt || now,
      updatedAt: now,
      questions
    };

    setIsSaving(true);
    try {
      const res = await onSaveExam(examPayload);
      const persistCheck = res || (await realtimeService.saveCbtExamWithQuestions(examPayload));
      if (persistCheck && !persistCheck.ok) {
        setSaveFeedback({
          type: 'error',
          text: `Saved locally, but Supabase sync reported: ${persistCheck.error}. Ensure you ran the CBT SQL tables.`
        });
      } else {
        setEditingExamId(examId);
        setSaveFeedback({
          type: 'success',
          text: `Saved "${examPayload.title}" (${questions.length} questions in bank; each student answers ${examPayload.questionsPerStudent} randomized questions) to Supabase.`
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const getCbtDirectLink = (examId: string) => {
    if (typeof window === 'undefined') return `?cbt=${encodeURIComponent(examId)}`;
    const url = new URL(window.location.href);
    url.search = `?cbt=${encodeURIComponent(examId)}`;
    return url.toString();
  };

  const handleCopyCbtLink = async (examId: string) => {
    const link = getCbtDirectLink(examId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedExamId(examId);
      setTimeout(() => setCopiedExamId(prev => (prev === examId ? null : prev)), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = link;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedExamId(examId);
      setTimeout(() => setCopiedExamId(prev => (prev === examId ? null : prev)), 2500);
    }
  };

  const filteredExams = useMemo(() => {
    if (libraryFilterGrade === 'ALL') return exams;
    return exams.filter(ex => ex.grade === libraryFilterGrade);
  }, [exams, libraryFilterGrade]);

  const filteredAttempts = useMemo(() => {
    if (selectedResultsExamId === 'ALL') return attempts;
    return attempts.filter(a => a.examId === selectedResultsExamId);
  }, [attempts, selectedResultsExamId]);

  const attemptStats = useMemo(() => {
    if (filteredAttempts.length === 0) {
      return { count: 0, avgPct: 0, highPct: 0 };
    }
    const totalPct = filteredAttempts.reduce((sum, a) => sum + Number(a.percentage || 0), 0);
    const highPct = Math.max(...filteredAttempts.map(a => Number(a.percentage || 0)));
    return {
      count: filteredAttempts.length,
      avgPct: Math.round((totalPct / filteredAttempts.length) * 10) / 10,
      highPct: Math.round(highPct * 10) / 10
    };
  }, [filteredAttempts]);

  const handleExportAttemptsCsv = () => {
    const headers = ['Exam Title', 'Subject', 'Class', 'Student Name', 'Student ID', 'Score', 'Total', 'Percentage', 'Time Taken', 'Submission Type', 'Submitted At'];
    const rows = filteredAttempts.map(a => {
      const exam = exams.find(ex => ex.id === a.examId);
      return [
        `"${(exam?.title || a.examId).replace(/"/g, '""')}"`,
        `"${(exam?.subject || '').replace(/"/g, '""')}"`,
        `"${(a.grade || exam?.grade || '').replace(/"/g, '""')}"`,
        `"${a.studentName.replace(/"/g, '""')}"`,
        `"${(a.studentId || 'Guest').replace(/"/g, '""')}"`,
        a.score,
        a.totalQuestions,
        `${a.percentage}%`,
        formatSeconds(a.timeTakenSeconds),
        a.submittedReason === 'timeout' ? 'Auto-Timeout' : 'Manual Submit',
        `"${new Date(a.submittedAt).toLocaleString()}"`
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gods_hand_cbt_results_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-[11px] font-black uppercase tracking-widest text-blue-700">
            Computer-Based Testing Suite
          </p>
          <h3 className="text-xl sm:text-2xl font-serif font-black text-blue-950">
            Timed Objective CBT Exam Builder & Results
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Create timed objective exams, paste formatted questions to auto-generate A–D cards, launch direct CBT links, and review live Supabase scores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSubView('builder')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
              subView === 'builder'
                ? 'bg-blue-950 text-yellow-400 shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {editingExamId ? 'Edit CBT Exam' : '+ Create CBT Exam'}
          </button>

          <button
            type="button"
            onClick={() => setSubView('library')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
              subView === 'library'
                ? 'bg-blue-950 text-yellow-400 shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Exam Library ({exams.length})
          </button>

          <button
            type="button"
            onClick={() => setSubView('results')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
              subView === 'results'
                ? 'bg-blue-950 text-yellow-400 shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Student Scores ({attempts.length})
          </button>
        </div>
      </div>

      {/* VIEW 1: BUILDER & DIRECT PASTE PARSER */}
      {subView === 'builder' && (
        <form onSubmit={handleSaveExamToSupabase} className="space-y-6">
          {/* Exam Setup Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="font-serif font-black text-base sm:text-lg text-blue-950">
                1. Exam Details & Countdown Duration
              </h4>
              {editingExamId && (
                <button
                  type="button"
                  onClick={resetBuilder}
                  className="min-h-[38px] px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold whitespace-nowrap"
                >
                  + Start New Exam
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Exam Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., First Term Mid-Term Mathematics CBT"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Subject *
                </label>
                <input
                  list="cbt-subject-options"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Select or type subject"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
                <datalist id="cbt-subject-options">
                  {STANDARD_SUBJECTS.map(s => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Class Level *
                </label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                >
                  <option value="All Classes">All Classes (General)</option>
                  {GRADE_ORDER.map(g => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Duration in Minutes (MM:SS Countdown) *
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={240}
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Math.max(1, parseInt(e.target.value || '1', 10)))}
                    className="w-24 min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {DURATION_PRESETS.map(mins => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDurationMinutes(mins)}
                        className={`min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums border transition-colors ${
                          durationMinutes === mins
                            ? 'bg-blue-900 text-yellow-400 border-blue-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-slate-800">Publish to Student CBT Portal</p>
                  <p className="text-[11px] text-slate-500">Allow students to open and take this exam immediately</p>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="w-5 h-5 accent-blue-900"
                  />
                  <span className="text-xs font-black uppercase text-slate-700">
                    {isPublished ? 'Published' : 'Draft'}
                  </span>
                </label>
              </div>
            </div>

            {/* Questions Per Student & Shuffling Policy */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end pt-2 border-t border-slate-200">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Questions Each Student Will Answer (From 50+ Question Bank) *
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(50, questionDrafts.length)}
                    required
                    value={questionsPerStudent}
                    onChange={(e) => setQuestionsPerStudent(Math.max(1, parseInt(e.target.value || '1', 10)))}
                    className="w-24 min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {QUESTIONS_PER_STUDENT_PRESETS.map(cnt => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setQuestionsPerStudent(cnt)}
                        className={`min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums border transition-colors ${
                          questionsPerStudent === cnt
                            ? 'bg-blue-900 text-yellow-400 border-blue-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {cnt} Qs
                      </button>
                    ))}
                    {questionDrafts.length > 50 && (
                      <button
                        type="button"
                        onClick={() => setQuestionsPerStudent(questionDrafts.length)}
                        className={`min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums border transition-colors ${
                          questionsPerStudent === questionDrafts.length
                            ? 'bg-blue-900 text-yellow-400 border-blue-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        All ({questionDrafts.length})
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Admin question bank must have at least <strong>50 questions</strong>. Each student draws <strong>{questionsPerStudent}</strong> randomized questions.
                </p>
              </div>

              <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-slate-800">Mix / Randomize Questions Per Student</p>
                  <p className="text-[11px] text-slate-500">Every student gets a different shuffled question order &amp; draw</p>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                    className="w-5 h-5 accent-blue-900"
                  />
                  <span className="text-xs font-black uppercase text-slate-700">
                    {shuffleQuestions ? 'Mixed' : 'Fixed'}
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Direct Paste Parser Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="font-serif font-black text-base sm:text-lg text-blue-950">
                  2. Paste Questions Directly (Auto-Parser)
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Paste numbered questions (<code className="font-mono bg-slate-100 px-1 rounded">1. Question...</code>) with options (<code className="font-mono bg-slate-100 px-1 rounded">A) ... B) ... C) ... D) ...</code>) and optional <code className="font-mono bg-slate-100 px-1 rounded">Answer: B</code> or <code className="font-mono bg-slate-100 px-1 rounded">Objective Answer Key: 1-B, 2-C, 3-B...</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteBoxText(SAMPLE_PASTE_TEXT)}
                className="min-h-[38px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold whitespace-nowrap self-start"
              >
                Insert Sample Format
              </button>
            </div>

            <textarea
              rows={7}
              value={pasteBoxText}
              onChange={(e) => setPasteBoxText(e.target.value)}
              placeholder={`1. What is the capital of Oyo State?\nA) Abeokuta\nB) Ibadan\nC) Osogbo\nD) Akure\n\nObjective Answer Key: 1-B, 2-C, 3-B, ...`}
              className="w-full p-3.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900 whitespace-pre-wrap"
            />

            {/* Optional Bulk Answer Key Box */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Optional Bulk Answer Key (or include it at the bottom of your pasted questions)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={answerKeyText}
                  onChange={(e) => setAnswerKeyText(e.target.value)}
                  placeholder="Objective Answer Key: 1-B, 2-C, 3-B, 4-B, 5-B, 6-C, 7-B, 8-B, 9-B, 10-B,"
                  className="flex-1 min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
                <button
                  type="button"
                  onClick={handleApplyAnswerKey}
                  className="min-h-[42px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
                >
                  Apply Answer Key
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleParsePasteBox('replace')}
                className="min-h-[44px] px-4 py-2 bg-blue-950 hover:bg-blue-900 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap"
              >
                Parse Questions Into Cards
              </button>
              {questionDrafts.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleParsePasteBox('append')}
                  className="min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap"
                >
                  + Append Parsed Questions
                </button>
              )}
              <button
                type="button"
                onClick={() => setQuestionDrafts(prev => [...prev, createBlankDraft()])}
                className="min-h-[44px] px-4 py-2 bg-white hover:bg-slate-50 text-blue-900 border border-blue-900/30 rounded-xl text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap"
              >
                + Add Question Manually
              </button>
            </div>

            {parseNotice && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                  parseNotice.type === 'warn'
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                }`}
              >
                {parseNotice.messages.map((msg, i) => (
                  <p key={i} className="font-semibold">{msg}</p>
                ))}
              </div>
            )}
          </div>

          {/* Editable Objective Question Cards */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h4 className="font-serif font-black text-base sm:text-lg text-blue-950">
                  3. Objective Question Bank (<span className="tabular-nums">{questionDrafts.length}</span>)
                </h4>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider tabular-nums ${
                    questionDrafts.length >= MIN_BANK_QUESTIONS
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {questionDrafts.length >= MIN_BANK_QUESTIONS
                    ? `${questionDrafts.length} / 50+ Minimum Met`
                    : `${questionDrafts.length} / 50 Minimum (${MIN_BANK_QUESTIONS - questionDrafts.length} more needed)`}
                </span>
              </div>
              {questionDrafts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuestionDrafts(prev => [...prev, createBlankDraft()])}
                  className="min-h-[40px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold whitespace-nowrap"
                >
                  + Add Another Question
                </button>
              )}
            </div>

            {questionDrafts.length === 0 ? (
              <div className="p-8 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl text-center space-y-3">
                <p className="text-sm font-bold text-slate-700">No questions added yet</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Paste multiple questions in the box above and click "Parse Questions Into Cards", or click "+ Add Question Manually".
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {questionDrafts.map((q, idx) => (
                  <div
                    key={q.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <span className="text-xs font-black uppercase tracking-wider text-blue-900 tabular-nums">
                        Question {idx + 1}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMoveDraft(idx, -1)}
                          disabled={idx === 0}
                          className="min-h-[36px] px-2.5 py-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 rounded-lg text-xs font-bold"
                          title="Move Up"
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveDraft(idx, 1)}
                          disabled={idx === questionDrafts.length - 1}
                          className="min-h-[36px] px-2.5 py-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 rounded-lg text-xs font-bold"
                          title="Move Down"
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraft(idx)}
                          className="min-h-[36px] px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Question Prompt
                      </label>
                      <textarea
                        rows={2}
                        value={q.questionText}
                        onChange={(e) => handleUpdateDraft(idx, { questionText: e.target.value })}
                        placeholder="Enter objective question text..."
                        className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(['A', 'B', 'C', 'D'] as CbtOptionKey[]).map(letter => {
                        const fieldKey = `option${letter}` as 'optionA' | 'optionB' | 'optionC' | 'optionD';
                        const isCorrect = q.correctOption === letter;
                        return (
                          <div
                            key={letter}
                            className={`p-2.5 rounded-xl border transition-colors ${
                              isCorrect ? 'bg-emerald-50 border-emerald-400' : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-black text-slate-700">
                                Option {letter}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateDraft(idx, { correctOption: letter })}
                                className={`px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider transition-colors ${
                                  isCorrect
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-white border border-slate-300 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                {isCorrect ? 'Correct Answer' : 'Mark Correct'}
                              </button>
                            </div>
                            <input
                              type="text"
                              value={q[fieldKey]}
                              onChange={(e) => handleUpdateDraft(idx, { [fieldKey]: e.target.value })}
                              placeholder={`Enter Option ${letter}...`}
                              className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Save Feedback & Submit Action */}
          {saveFeedback && (
            <div
              className={`p-4 rounded-xl border text-xs sm:text-sm font-bold ${
                saveFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {saveFeedback.text}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <p className="text-xs text-slate-500">
              Saves exam metadata and all <strong className="text-slate-800">{questionDrafts.length}</strong> objective questions directly to Supabase (<code className="font-mono">cbt_exams</code> & <code className="font-mono">cbt_questions</code>).
            </p>

            <div className="flex flex-wrap items-center gap-2">
              {editingExamId && onLaunchExam && (
                <button
                  type="button"
                  onClick={() => onLaunchExam(editingExamId)}
                  className="min-h-[44px] px-4 py-2.5 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap"
                >
                  Launch Exam Now
                </button>
              )}
              <button
                type="submit"
                disabled={isSaving}
                className="min-h-[44px] px-6 py-2.5 bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider shadow-sm whitespace-nowrap"
              >
                {isSaving ? 'Saving to Supabase...' : editingExamId ? 'Update CBT Exam in Supabase' : 'Save Exam & Questions to Supabase'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* VIEW 2: CREATED EXAMS LIBRARY */}
      {subView === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div>
              <h4 className="font-serif font-black text-base text-blue-950">Created Timed CBT Exams</h4>
              <p className="text-xs text-slate-500">Launch directly for students, copy shareable CBT exam links, or inspect submissions.</p>
            </div>
            <select
              value={libraryFilterGrade}
              onChange={(e) => setLibraryFilterGrade(e.target.value)}
              className="min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
            >
              <option value="ALL">All Class Levels</option>
              {GRADE_ORDER.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          {filteredExams.length === 0 ? (
            <div className="p-10 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl text-center space-y-3">
              <p className="text-base font-serif font-black text-blue-950">No CBT Exams Found</p>
              <p className="text-xs text-slate-500">Create your first timed CBT exam or paste objective questions to get started.</p>
              <button
                type="button"
                onClick={() => {
                  resetBuilder();
                  setSubView('builder');
                }}
                className="min-h-[44px] px-5 py-2.5 bg-blue-950 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider"
              >
                + Create CBT Exam
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredExams.map(exam => {
                const examAttemptCount = attempts.filter(a => a.examId === exam.id).length;
                const isConfirmingDelete = confirmDeleteId === exam.id;
                return (
                  <div
                    key={exam.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-2xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-black uppercase tracking-wider text-blue-700">
                            {exam.subject} • {exam.grade}
                          </p>
                          <h5 className="font-serif font-black text-lg text-blue-950 break-words">
                            {exam.title}
                          </h5>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase shrink-0 ${
                            exam.isPublished
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {exam.isPublished ? 'Published' : 'Draft'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-center bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                        <div>
                          <span className="block text-[10px] font-bold uppercase text-slate-500">Question Bank</span>
                          <span className="text-sm font-black text-blue-950 tabular-nums">{exam.questions?.length || 0}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold uppercase text-slate-500">Per Student</span>
                          <span className="text-sm font-black text-blue-950 tabular-nums">
                            {Math.min(exam.questionsPerStudent || exam.questions?.length || 0, exam.questions?.length || 0)}
                            {exam.shuffleQuestions !== false ? ' Mixed' : ''}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold uppercase text-slate-500">Duration</span>
                          <span className="text-sm font-black text-blue-950 tabular-nums">{exam.durationMinutes} min</span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold uppercase text-slate-500">Attempts</span>
                          <span className="text-sm font-black text-blue-950 tabular-nums">{examAttemptCount}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {onLaunchExam && (
                        <button
                          type="button"
                          onClick={() => onLaunchExam(exam.id)}
                          className="min-h-[40px] px-3.5 py-2 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap"
                        >
                          Start CBT Link / Launch Exam
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopyCbtLink(exam.id)}
                        className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold whitespace-nowrap"
                      >
                        {copiedExamId === exam.id ? 'Link Copied' : 'Copy Exam Link'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedResultsExamId(exam.id);
                          setSubView('results');
                        }}
                        className="min-h-[40px] px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-900 rounded-xl text-xs font-bold whitespace-nowrap"
                      >
                        Results ({examAttemptCount})
                      </button>

                      <button
                        type="button"
                        onClick={() => handleLoadExamForEdit(exam)}
                        className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold whitespace-nowrap"
                      >
                        Edit
                      </button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteExam(exam.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[40px] px-3 py-2 bg-rose-600 text-white rounded-xl text-xs font-black whitespace-nowrap"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[40px] px-2.5 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(exam.id)}
                          className="min-h-[40px] px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold whitespace-nowrap"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: STUDENT SCORES FROM cbt_attempts */}
      {subView === 'results' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div>
              <h4 className="font-serif font-black text-base text-blue-950">
                CBT Student Scores & Attempts (<span className="tabular-nums">{filteredAttempts.length}</span>)
              </h4>
              <p className="text-xs text-slate-500">Live auto-graded submissions stored in Supabase <code className="font-mono">cbt_attempts</code>.</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedResultsExamId}
                onChange={(e) => setSelectedResultsExamId(e.target.value)}
                className="min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
              >
                <option value="ALL">All CBT Exams</option>
                {exams.map(ex => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} ({ex.grade})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleExportAttemptsCsv}
                disabled={filteredAttempts.length === 0}
                className="min-h-[42px] px-4 py-2 bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap"
              >
                Export CSV
              </button>
            </div>
          </div>

          {/* Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 bg-white border border-slate-200 rounded-2xl">
              <span className="text-[11px] font-bold uppercase text-slate-500">Total Submissions</span>
              <p className="text-2xl font-black text-blue-950 tabular-nums mt-1">{attemptStats.count}</p>
            </div>
            <div className="p-4 bg-white border border-slate-200 rounded-2xl">
              <span className="text-[11px] font-bold uppercase text-slate-500">Average Percentage</span>
              <p className="text-2xl font-black text-blue-950 tabular-nums mt-1">{attemptStats.avgPct}%</p>
            </div>
            <div className="p-4 bg-white border border-slate-200 rounded-2xl">
              <span className="text-[11px] font-bold uppercase text-slate-500">Highest Score</span>
              <p className="text-2xl font-black text-emerald-700 tabular-nums mt-1">{attemptStats.highPct}%</p>
            </div>
          </div>

          {filteredAttempts.length === 0 ? (
            <div className="p-10 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl text-center space-y-2">
              <p className="text-base font-serif font-black text-blue-950">No Student Submissions Yet</p>
              <p className="text-xs text-slate-500">When students complete and submit a timed CBT exam, their scores appear here automatically.</p>
            </div>
          ) : (
            <div className="overflow-x-auto bg-white border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                <thead>
                  <tr className="bg-blue-950 text-white">
                    <th className="py-3 px-4 font-black uppercase tracking-wider text-yellow-400">Student</th>
                    <th className="py-3 px-3 font-black uppercase tracking-wider">ID / Reg No</th>
                    <th className="py-3 px-3 font-black uppercase tracking-wider">Exam & Subject</th>
                    <th className="py-3 px-3 font-black uppercase tracking-wider">Score</th>
                    <th className="py-3 px-3 font-black uppercase tracking-wider">Percent</th>
                    <th className="py-3 px-3 font-black uppercase tracking-wider">Time Used</th>
                    <th className="py-3 px-3 font-black uppercase tracking-wider">Submission</th>
                    <th className="py-3 px-4 font-black uppercase tracking-wider">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredAttempts.map(attempt => {
                    const exam = exams.find(e => e.id === attempt.examId);
                    const passed = attempt.percentage >= 50;
                    return (
                      <tr key={attempt.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-blue-950">{attempt.studentName}</td>
                        <td className="py-3 px-3 font-mono text-slate-600">{attempt.studentId || '—'}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{exam?.title || attempt.examId}</div>
                          <div className="text-[11px] text-slate-500">
                            {exam?.subject || ''} {attempt.grade || exam?.grade ? `• ${attempt.grade || exam?.grade}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono font-black text-blue-950 tabular-nums">
                          {attempt.score} / {attempt.totalQuestions}
                        </td>
                        <td className={`py-3 px-3 font-mono font-black tabular-nums ${passed ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {attempt.percentage}%
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-700 tabular-nums">
                          {formatSeconds(attempt.timeTakenSeconds)}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              attempt.submittedReason === 'timeout'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-blue-100 text-blue-900'
                            }`}
                          >
                            {attempt.submittedReason === 'timeout' ? 'Auto-Timeout' : 'Manual'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {new Date(attempt.submittedAt).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
