import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CbtAttempt, CbtExam, CbtOptionKey, CbtQuestion, StudentAccount } from '../types';
import { GRADE_ORDER } from '../constants';

interface StudentCbtPortalProps {
  exams: CbtExam[];
  initialExamId?: string | null;
  initialGradeFilter?: string | null;
  currentStudent?: StudentAccount | null;
  onSubmitAttempt: (attempt: CbtAttempt) => Promise<{ ok: boolean; error?: string }> | void;
  onBack: () => void;
}

const OPTION_KEYS: CbtOptionKey[] = ['A', 'B', 'C', 'D'];

const formatCountdown = (secondsLeft: number): string => {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const shuffleQuestionsArray = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
};

const getEffectiveQuestionCount = (exam: CbtExam): number => {
  const bankLength = exam.questions?.length || 0;
  if (bankLength === 0) return 0;
  if (exam.questionsPerStudent && exam.questionsPerStudent > 0) {
    return Math.min(exam.questionsPerStudent, bankLength);
  }
  return bankLength;
};

export const StudentCbtPortal: React.FC<StudentCbtPortalProps> = ({
  exams = [],
  initialExamId = null,
  initialGradeFilter = null,
  currentStudent = null,
  onSubmitAttempt,
  onBack
}) => {
  const publishedExams = useMemo(
    () => (exams || []).filter(ex => ex.isPublished !== false && (ex.questions?.length || 0) > 0),
    [exams]
  );

  const [selectedExamId, setSelectedExamId] = useState<string | null>(initialExamId || null);
  const [gradeFilter, setGradeFilter] = useState<string>(initialGradeFilter || currentStudent?.grade || 'ALL');
  const [phase, setPhase] = useState<'select' | 'register' | 'taking' | 'summary'>(
    initialExamId ? 'register' : 'select'
  );

  // Student identity inputs
  const [studentName, setStudentName] = useState<string>(currentStudent?.name || '');
  const [studentIdInput, setStudentIdInput] = useState<string>(currentStudent?.id || '');
  const [entryError, setEntryError] = useState<string>('');

  // Active exam state
  const [assignedQuestions, setAssignedQuestions] = useState<CbtQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, CbtOptionKey>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [startedAtIso, setStartedAtIso] = useState<string>('');
  const [showSubmitConfirm, setShowSubmitConfirm] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittedAttempt, setSubmittedAttempt] = useState<CbtAttempt | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const submittedGuardRef = useRef<boolean>(false);
  const answersRef = useRef<Record<string, CbtOptionKey>>({});
  answersRef.current = answers;
  const assignedQuestionsRef = useRef<CbtQuestion[]>([]);
  assignedQuestionsRef.current = assignedQuestions;

  useEffect(() => {
    if (initialExamId) {
      setSelectedExamId(initialExamId);
      setPhase('register');
    }
  }, [initialExamId]);

  useEffect(() => {
    if (currentStudent?.name && !studentName) setStudentName(currentStudent.name);
    if (currentStudent?.id && !studentIdInput) setStudentIdInput(currentStudent.id);
  }, [currentStudent]);

  const activeExam = useMemo(
    () => (exams || []).find(ex => ex.id === selectedExamId) || null,
    [exams, selectedExamId]
  );

  const filteredPublishedExams = useMemo(() => {
    if (gradeFilter === 'ALL') return publishedExams;
    return publishedExams.filter(
      ex => ex.grade === gradeFilter || ex.grade === 'All Classes'
    );
  }, [publishedExams, gradeFilter]);

  const handleOpenExam = (exam: CbtExam) => {
    setSelectedExamId(exam.id);
    setEntryError('');
    setSubmittedAttempt(null);
    setSyncNotice(null);
    setPhase('register');
  };

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam) return;
    if (!studentName.trim()) {
      setEntryError('Please enter your full name before starting the CBT exam.');
      return;
    }

    setEntryError('');
    submittedGuardRef.current = false;

    const fullBank = activeExam.questions || [];
    const shouldShuffle = activeExam.shuffleQuestions !== false;
    const pool = shouldShuffle ? shuffleQuestionsArray(fullBank) : [...fullBank];
    const countToDraw = getEffectiveQuestionCount(activeExam);
    const drawnForStudent = pool.slice(0, countToDraw);

    assignedQuestionsRef.current = drawnForStudent;
    setAssignedQuestions(drawnForStudent);
    setAnswers({});
    setCurrentIndex(0);
    setShowSubmitConfirm(false);
    setSubmittedAttempt(null);
    setSyncNotice(null);
    setSecondsLeft(Math.max(60, Math.round((activeExam.durationMinutes || 30) * 60)));
    setStartedAtIso(new Date().toISOString());
    setPhase('taking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const finalizeAndSubmit = async (reason: 'manual' | 'timeout') => {
    if (!activeExam || submittedGuardRef.current) return;
    submittedGuardRef.current = true;
    setIsSubmitting(true);
    setShowSubmitConfirm(false);

    const questions =
      assignedQuestionsRef.current.length > 0
        ? assignedQuestionsRef.current
        : (activeExam.questions || []).slice(0, getEffectiveQuestionCount(activeExam));
    const recordedAnswers = { ...answersRef.current };
    let score = 0;

    questions.forEach(q => {
      if (recordedAnswers[q.id] && recordedAnswers[q.id] === q.correctOption) {
        score += 1;
      }
    });

    const totalQuestions = questions.length;
    const percentage = totalQuestions > 0 ? Math.round((score / totalQuestions) * 10000) / 100 : 0;
    const totalDurationSec = Math.max(60, Math.round((activeExam.durationMinutes || 30) * 60));
    const timeTakenSeconds =
      reason === 'timeout' ? totalDurationSec : Math.max(1, totalDurationSec - secondsLeft);

    const attempt: CbtAttempt = {
      id: `CBTA-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      examId: activeExam.id,
      studentName: studentName.trim(),
      studentId: studentIdInput.trim() || undefined,
      grade: currentStudent?.grade || activeExam.grade,
      answers: recordedAnswers,
      score,
      totalQuestions,
      percentage,
      timeTakenSeconds,
      submittedReason: reason,
      startedAt: startedAtIso || new Date().toISOString(),
      submittedAt: new Date().toISOString()
    };

    try {
      const res = await onSubmitAttempt(attempt);
      if (res && !res.ok) {
        setSyncNotice(`Score calculated locally, but Supabase sync reported: ${res.error}`);
      } else {
        setSyncNotice(null);
      }
    } finally {
      setSubmittedAttempt(attempt);
      setIsSubmitting(false);
      setPhase('summary');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Live MM:SS countdown timer with automatic submit on 00:00
  useEffect(() => {
    if (phase !== 'taking' || submittedGuardRef.current) return;

    if (secondsLeft <= 0) {
      void finalizeAndSubmit('timeout');
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, secondsLeft === 0]);

  const activeQuestionsList =
    assignedQuestions.length > 0
      ? assignedQuestions
      : activeExam
        ? activeExam.questions.slice(0, getEffectiveQuestionCount(activeExam))
        : [];
  const currentQuestion = activeQuestionsList[currentIndex] || null;
  const answeredCount = activeQuestionsList.filter(q => Boolean(answers[q.id])).length;
  const totalQuestions = activeQuestionsList.length;
  const isTimeCritical = secondsLeft <= 30;
  const isTimeWarning = secondsLeft > 30 && secondsLeft <= 120;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-black uppercase tracking-widest text-blue-700">
            God&apos;s Hand Computer-Based Test (CBT)
          </p>
          <h2 className="text-2xl sm:text-3xl font-serif font-black text-blue-950">
            Online Objective Examination Portal
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {phase !== 'taking' && phase !== 'select' && (
            <button
              type="button"
              onClick={() => {
                setSelectedExamId(null);
                setPhase('select');
              }}
              className="min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap"
            >
              All CBT Exams
            </button>
          )}
          {phase !== 'taking' && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-4 py-2 bg-blue-950 hover:bg-blue-900 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap"
            >
              Return Home
            </button>
          )}
        </div>
      </div>

      {/* PHASE 1: SELECT AN EXAM */}
      {phase === 'select' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div>
              <h3 className="font-serif font-black text-base sm:text-lg text-blue-950">
                Available Timed CBT Exams
              </h3>
              <p className="text-xs text-slate-600">
                Select your class level and launch an examination when ready. The countdown timer begins after you enter your name.
              </p>
            </div>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
            >
              <option value="ALL">All Class Levels</option>
              {GRADE_ORDER.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          {filteredPublishedExams.length === 0 ? (
            <div className="bg-white border-2 border-dashed border-slate-300 rounded-3xl p-10 text-center space-y-3">
              <p className="font-serif font-black text-xl text-blue-950">No CBT Exams Published Yet</p>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                No timed objective exams are currently active for {gradeFilter === 'ALL' ? 'your school' : gradeFilter}. Please check back soon or select &quot;All Class Levels&quot;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPublishedExams.map(exam => (
                <div
                  key={exam.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-blue-900/40 transition-colors"
                >
                  <div className="space-y-2">
                    <p className="text-[11px] font-black uppercase tracking-wider text-blue-700">
                      {exam.subject} • {exam.grade}
                    </p>
                    <h4 className="font-serif font-black text-lg text-blue-950 break-words">
                      {exam.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-bold text-slate-600 tabular-nums">
                      <span>{getEffectiveQuestionCount(exam)} Questions</span>
                      <span>•</span>
                      <span>{exam.durationMinutes} Minutes</span>
                      {exam.shuffleQuestions !== false && (
                        <>
                          <span>•</span>
                          <span className="text-blue-800">Shuffled</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenExam(exam)}
                    className="min-h-[44px] w-full px-4 py-2.5 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider transition-colors"
                  >
                    Open CBT Exam →
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PHASE 2: STUDENT NAME & ID ENTRY */}
      {phase === 'register' && (
        !activeExam ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
            <h3 className="font-serif font-black text-xl text-blue-950">CBT Exam Not Found</h3>
            <p className="text-xs sm:text-sm text-slate-600">
              The selected examination link may have been removed or has no questions yet.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedExamId(null);
                setPhase('select');
              }}
              className="min-h-[44px] px-5 py-2.5 bg-blue-950 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider"
            >
              Browse Available Exams
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleStartExam}
            className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6"
          >
            <div className="border-b border-slate-200 pb-4 space-y-1">
              <p className="text-[11px] font-black uppercase tracking-widest text-blue-700">
                {activeExam.subject} • {activeExam.grade}
              </p>
              <h3 className="text-xl sm:text-2xl font-serif font-black text-blue-950">
                {activeExam.title}
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
              <div>
                <span className="block text-[10px] font-bold uppercase text-slate-500">Questions to Answer</span>
                <span className="text-lg font-black text-blue-950 tabular-nums">
                  {getEffectiveQuestionCount(activeExam)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-slate-500">Duration</span>
                <span className="text-lg font-black text-blue-950 tabular-nums">{activeExam.durationMinutes} min</span>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Delivery</span>
                <span className="text-sm font-black text-blue-950">
                  {activeExam.shuffleQuestions !== false ? 'Mixed Order (A–D)' : 'Objective A–D'}
                </span>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="cbt-student-name" className="block text-xs font-bold text-slate-800 mb-1.5">
                  Student Full Name *
                </label>
                <input
                  id="cbt-student-name"
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Enter your full name (e.g., Samuel Adebayo)"
                  className="w-full min-h-[46px] px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              <div>
                <label htmlFor="cbt-student-id" className="block text-xs font-bold text-slate-800 mb-1.5">
                  Student ID / Admission Number (Optional)
                </label>
                <input
                  id="cbt-student-id"
                  type="text"
                  value={studentIdInput}
                  onChange={(e) => setStudentIdInput(e.target.value)}
                  placeholder="e.g., GHS20268001 (Optional)"
                  className="w-full min-h-[46px] px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>
            </div>

            {entryError && (
              <p className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800">
                {entryError}
              </p>
            )}

            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 font-medium">
              Once you click Begin Timed CBT Exam, your {activeExam.durationMinutes}:00 countdown timer starts immediately. Your answers are auto-submitted if the timer reaches 00:00.
            </div>

            <button
              type="submit"
              disabled={activeExam.questions.length === 0}
              className="min-h-[48px] w-full px-6 py-3 bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-yellow-400 rounded-xl text-sm font-black uppercase tracking-wider shadow-md"
            >
              Begin Timed CBT Exam ({activeExam.durationMinutes}:00)
            </button>
          </form>
        )
      )}

      {/* PHASE 3: TIMED TAKING INTERFACE */}
      {phase === 'taking' && activeExam && currentQuestion && (
        <div className="space-y-5">
          {/* Sticky Countdown & Progress Bar */}
          <div className="sticky top-16 z-30 bg-slate-900 text-white rounded-2xl p-4 shadow-xl border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300 truncate">
                {activeExam.title} • {studentName}
              </p>
              <p className="text-xs font-bold text-slate-200 tabular-nums mt-0.5">
                Answered <strong className="text-yellow-400">{answeredCount}</strong> of <strong>{totalQuestions}</strong> questions
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div
                className={`px-4 py-2 rounded-xl border font-mono text-lg sm:text-xl font-black tabular-nums flex items-center gap-2 ${
                  isTimeCritical
                    ? 'bg-rose-600 border-rose-400 text-white'
                    : isTimeWarning
                      ? 'bg-amber-500 border-amber-300 text-slate-950'
                      : 'bg-slate-800 border-slate-600 text-yellow-400'
                }`}
                aria-live="polite"
              >
                <span className="text-xs uppercase font-sans tracking-wider">
                  {isTimeCritical ? 'TIME LOW' : 'TIME'}
                </span>
                <span>{formatCountdown(secondsLeft)}</span>
              </div>

              <button
                type="button"
                onClick={() => setShowSubmitConfirm(true)}
                disabled={isSubmitting}
                className="min-h-[44px] px-5 py-2.5 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0"
              >
                Submit Exam
              </button>
            </div>
          </div>

          {showSubmitConfirm && (
            <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="font-serif font-black text-base text-amber-950">
                  Confirm Exam Submission
                </h4>
                <p className="text-xs sm:text-sm text-amber-900 mt-0.5">
                  You have answered <strong>{answeredCount}</strong> out of <strong>{totalQuestions}</strong> questions
                  {answeredCount < totalQuestions ? ` (${totalQuestions - answeredCount} still unanswered)` : ''}. Submit now?
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(false)}
                  className="min-h-[44px] px-4 py-2 bg-white border border-slate-300 text-slate-800 rounded-xl text-xs font-bold"
                >
                  Continue Exam
                </button>
                <button
                  type="button"
                  onClick={() => void finalizeAndSubmit('manual')}
                  disabled={isSubmitting}
                  className="min-h-[44px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider"
                >
                  {isSubmitting ? 'Submitting...' : 'Yes, Submit Exam'}
                </button>
              </div>
            </div>
          )}

          {/* Split Workspace: Active Question Stage + Question Navigator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Active Question Card */}
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <span className="text-xs font-black uppercase tracking-wider text-blue-900 tabular-nums">
                  Question {currentIndex + 1} of {totalQuestions}
                </span>
                <span className="text-xs font-bold text-slate-500">
                  {answers[currentQuestion.id] ? `Selected: Option ${answers[currentQuestion.id]}` : 'Not answered yet'}
                </span>
              </div>

              <h3 className="text-lg sm:text-xl font-bold text-slate-900 leading-relaxed whitespace-pre-wrap">
                {currentQuestion.questionText}
              </h3>

              <div className="space-y-3">
                {OPTION_KEYS.map(letter => {
                  const fieldKey = `option${letter}` as 'optionA' | 'optionB' | 'optionC' | 'optionD';
                  const optionLabel = currentQuestion[fieldKey];
                  const isSelected = answers[currentQuestion.id] === letter;
                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() =>
                        setAnswers(prev => ({
                          ...prev,
                          [currentQuestion.id]: letter
                        }))
                      }
                      className={`w-full min-h-[54px] p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3.5 ${
                        isSelected
                          ? 'bg-blue-950 text-white border-blue-950 shadow-md'
                          : 'bg-slate-50 hover:bg-blue-50/60 text-slate-900 border-slate-200 hover:border-blue-900/40'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                          isSelected
                            ? 'bg-yellow-400 text-blue-950'
                            : 'bg-white border border-slate-300 text-blue-950'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="flex-1 text-sm sm:text-base font-medium leading-snug pt-0.5 break-words">
                        {optionLabel}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] font-black uppercase tracking-wider text-yellow-400 pt-1.5 shrink-0">
                          Selected
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Previous / Next Navigation */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
                  disabled={currentIndex === 0}
                  className="min-h-[44px] px-5 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 rounded-xl text-xs font-black uppercase tracking-wider"
                >
                  ← Previous
                </button>

                <div className="flex items-center gap-2">
                  {currentIndex < totalQuestions - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentIndex(prev => Math.min(totalQuestions - 1, prev + 1))}
                      className="min-h-[44px] px-5 py-2.5 bg-blue-950 hover:bg-blue-900 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider"
                    >
                      Next Question →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSubmitConfirm(true)}
                      className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider"
                    >
                      Review & Submit Exam
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Question Navigator */}
            <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4">
              <div>
                <h4 className="font-serif font-black text-base text-blue-950">
                  Question Navigator
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tap any number to jump directly to a question.
                </p>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
                {activeQuestionsList.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = Boolean(answers[q.id]);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`min-h-[44px] rounded-xl font-mono text-xs font-black tabular-nums border transition-colors ${
                        isCurrent
                          ? 'bg-yellow-400 text-blue-950 border-blue-950 ring-2 ring-blue-950/30'
                          : isAnswered
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                      title={`Question ${idx + 1} (${isAnswered ? `Answered: ${answers[q.id]}` : 'Unanswered'})`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-3 text-[11px] font-bold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-emerald-600 inline-block"></span>
                  Answered ({answeredCount})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-slate-200 border border-slate-400 inline-block"></span>
                  Unanswered ({totalQuestions - answeredCount})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-yellow-400 border border-blue-950 inline-block"></span>
                  Current
                </span>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* PHASE 4: IMMEDIATE POST-SUBMISSION SCORE & SUMMARY */}
      {phase === 'summary' && activeExam && submittedAttempt && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-lg space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-emerald-700">
                  {submittedAttempt.submittedReason === 'timeout'
                    ? 'Time Elapsed — Auto-Submitted & Graded'
                    : 'Exam Submitted & Graded'}
                </p>
                <h3 className="text-2xl sm:text-3xl font-serif font-black text-blue-950 mt-1">
                  {activeExam.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Candidate: <strong className="text-slate-900">{submittedAttempt.studentName}</strong>
                  {submittedAttempt.studentId ? ` • ID: ${submittedAttempt.studentId}` : ''} • {activeExam.subject} ({activeExam.grade})
                </p>
              </div>

              <div className="bg-slate-900 text-white px-6 py-4 rounded-2xl text-center shrink-0">
                <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-300">
                  Final Score
                </span>
                <span className="text-3xl font-black text-yellow-400 tabular-nums">
                  {submittedAttempt.score} / {submittedAttempt.totalQuestions}
                </span>
                <span className="block text-sm font-bold text-emerald-400 tabular-nums">
                  {submittedAttempt.percentage}%
                </span>
              </div>
            </div>

            {syncNotice && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-900">
                {syncNotice}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Correct</span>
                <span className="text-xl font-black text-emerald-700 tabular-nums">{submittedAttempt.score}</span>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Incorrect / Missed</span>
                <span className="text-xl font-black text-rose-700 tabular-nums">
                  {submittedAttempt.totalQuestions - submittedAttempt.score}
                </span>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Time Taken</span>
                <span className="text-xl font-black text-blue-950 font-mono tabular-nums">
                  {formatCountdown(submittedAttempt.timeTakenSeconds)}
                </span>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Saved To Database</span>
                <span className="text-sm font-black text-emerald-700">Recorded</span>
              </div>
            </div>

            {/* Question-by-Question Review */}
            <div className="space-y-3 pt-2">
              <h4 className="font-serif font-black text-lg text-blue-950">
                Answer Breakdown
              </h4>
              <div className="space-y-3">
                {activeQuestionsList.map((q, idx) => {
                  const picked = submittedAttempt.answers[q.id];
                  const isCorrect = picked === q.correctOption;
                  return (
                    <div
                      key={q.id}
                      className={`p-4 rounded-2xl border ${
                        isCorrect
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : 'bg-rose-50/50 border-rose-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-black uppercase text-slate-700 tabular-nums">
                          Question {idx + 1}
                        </span>
                        <span
                          className={`text-xs font-black uppercase ${
                            isCorrect ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isCorrect ? 'Correct' : picked ? `Incorrect (Picked ${picked})` : 'Unanswered'}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 mb-2">{q.questionText}</p>
                      <div className="text-xs text-slate-700 flex flex-wrap gap-4">
                        <span>
                          Your Answer: <strong>{picked ? `${picked}) ${q[`option${picked}` as 'optionA' | 'optionB' | 'optionC' | 'optionD']}` : 'None'}</strong>
                        </span>
                        <span>
                          Correct Answer: <strong className="text-emerald-800">{q.correctOption}) {q[`option${q.correctOption}` as 'optionA' | 'optionB' | 'optionC' | 'optionD']}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setSelectedExamId(null);
                  setPhase('select');
                }}
                className="min-h-[44px] px-5 py-2.5 bg-blue-950 hover:bg-blue-900 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider"
              >
                Take Another CBT Exam
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[44px] px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-black uppercase tracking-wider"
              >
                Return to Portal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
