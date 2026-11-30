import React, { useMemo, useState, useEffect } from 'react';
import {
  StudentAccount,
  StudentResult,
  FeePayment,
  SchoolBankAccountConfig,
  ResultCheckerFeeRecord,
  ParentAccount,
  ResultPublishRequest,
  GradeLevel
} from '../types';
import { StandardReportCard } from './StandardReportCard';
import { computeClassRankings, computeSubjectRankings } from '../utils/ranking';
import {
  RESULT_FEE_AMOUNT_NAIRA,
  isTermResultFeePaid,
  getPaystackPublicKey,
  buildResultFeePaymentPayload,
  getResultFeeAmount,
  verifyPaystackTransactionWithBackend,
  formatSubjectName,
  VACATION_HARD_COPY_ASSURANCE_NOTE,
  normalizeGradeKey,
  normalizeTermKey,
  normalizeSessionKey,
  doesResultBelongToStudent,
  getBroadcastStatusForDossier,
  getDossierResultFeePayments,
  isPaystackLiveConfigured
} from '../utils/resultFeeService';
import { PaystackResultFeeModal } from './PaystackResultFeeModal';
import { PaystackCheckoutButton, PaystackCheckoutResponse } from './PaystackCheckoutButton';
import { OFFICIAL_SCHOOL_DOMAIN } from '../constants';
import { uploadMediaToStorage } from '../services/supabaseService';

interface StudentResultCheckerProps {
  students: StudentAccount[];
  results: StudentResult[];
  payments: FeePayment[];
  currentParent?: ParentAccount | null;
  isParentLoggedIn?: boolean;
  onParentLogin?: (emailOrPhone: string, pass: string) => boolean | void;
  onGoToParentAuth?: () => void;
  onGoToParentPortal?: () => void;
  resultPublishRequests?: ResultPublishRequest[];
  activeTerm?: string;
  currentStudent?: StudentAccount | null;
  isLoggedIn?: boolean;
  onLogin?: (emailOrId: string, pass: string) => boolean | void;
  onSubmitResultPayment: (payment: Omit<FeePayment, 'id' | 'date'>) => FeePayment;
  onBack: () => void;
  onGoToStudentAuth?: () => void;
  bankAccountConfig?: SchoolBankAccountConfig;
  resultCheckerFees?: ResultCheckerFeeRecord[];
  resultCheckerFeesByGrade?: { [grade: string]: number };
}

interface ResultDossierKey {
  key: string;
  grade: GradeLevel;
  term: string;
  session: string;
  isCurrentClass: boolean;
}

const TERM_ORDER: { [k: string]: number } = {
  first_term: 1,
  second_term: 2,
  third_term: 3
};

export const StudentResultChecker: React.FC<StudentResultCheckerProps> = ({
  students,
  results,
  payments,
  currentParent = null,
  isParentLoggedIn = false,
  onParentLogin,
  onGoToParentAuth,
  onGoToParentPortal,
  resultPublishRequests = [],
  activeTerm: schoolActiveTerm = 'First Term',
  currentStudent = null,
  isLoggedIn = false,
  onSubmitResultPayment,
  onBack,
  bankAccountConfig,
  resultCheckerFees,
  resultCheckerFeesByGrade
}) => {
  const defaultSession = '2025/2026 Academic Session';

  // Read optional deep-link parameters (?studentId=...&term=...)
  const initialQueryParams = useMemo(() => {
    if (typeof window === 'undefined') return { studentId: '', term: '' };
    const sp = new URLSearchParams(window.location.search);
    return {
      studentId: sp.get('studentId') || '',
      term: sp.get('term') || ''
    };
  }, []);

  // Parent Sign-In Form State
  const [parentIdentifier, setParentIdentifier] = useState('');
  const [parentPassword, setParentPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Linked children belonging to logged-in parent
  const linkedChildren: StudentAccount[] = useMemo(() => {
    if (!currentParent) return [];
    return (students || []).filter(
      s =>
        (currentParent.childrenStudentIds || []).some(
          cid => cid.trim().toLowerCase() === s.id.trim().toLowerCase()
        ) ||
        (s.parentId && s.parentId === currentParent.id) ||
        (s.parentEmail &&
          currentParent.email &&
          s.parentEmail.trim().toLowerCase() === currentParent.email.trim().toLowerCase())
    );
  }, [currentParent, students]);

  // Selected child ID
  const [selectedChildId, setSelectedChildId] = useState<string>(initialQueryParams.studentId || '');

  const activeChild: StudentAccount | null = useMemo(() => {
    if (linkedChildren.length === 0) return null;
    if (selectedChildId) {
      const found = linkedChildren.find(
        c => c.id.trim().toLowerCase() === selectedChildId.trim().toLowerCase()
      );
      if (found) return found;
    }
    return linkedChildren[0];
  }, [linkedChildren, selectedChildId]);

  // Build available Class x Term x Session dossiers for activeChild
  // Includes both past-class archives (after promotion) and all standard terms of the current class.
  const childDossiers: ResultDossierKey[] = useMemo(() => {
    if (!activeChild) return [];
    const map = new Map<string, ResultDossierKey>();

    const addDossier = (grade: GradeLevel, term: string, session: string) => {
      const gKey = normalizeGradeKey(grade || activeChild.grade);
      const tKey = normalizeTermKey(term || schoolActiveTerm);
      const sKey = normalizeSessionKey(session || defaultSession);
      const compositeKey = `${gKey}::${tKey}::${sKey}`;
      if (!map.has(compositeKey)) {
        map.set(compositeKey, {
          key: compositeKey,
          grade: grade || activeChild.grade,
          term: term || schoolActiveTerm,
          session: session || defaultSession,
          isCurrentClass: normalizeGradeKey(grade || activeChild.grade) === normalizeGradeKey(activeChild.grade)
        });
      }
    };

    // 1. From all recorded academic results for this child (keeps past classes forever)
    (results || []).forEach(r => {
      if (doesResultBelongToStudent(r, activeChild)) {
        addDossier(r.grade || activeChild.grade, r.term || schoolActiveTerm, r.session || defaultSession);
      }
    });

    // 2. From any prior result fee payments for this child
    (payments || []).forEach(p => {
      const matchesChild =
        (p.studentId && p.studentId.trim().toLowerCase() === activeChild.id.trim().toLowerCase()) ||
        (p.studentName && p.studentName.trim().toLowerCase() === activeChild.name.trim().toLowerCase());
      if (matchesChild && p.type === 'result_fee') {
        addDossier(p.grade || activeChild.grade, p.term || schoolActiveTerm, p.session || defaultSession);
      }
    });

    // 3. Always include current class's three academic terms so parents can inspect current & upcoming term status
    ['First Term', 'Second Term', 'Third Term'].forEach(t => {
      addDossier(activeChild.grade, t, defaultSession);
    });

    return Array.from(map.values()).sort((a, b) => {
      // Current class first, then archived classes
      if (a.isCurrentClass !== b.isCurrentClass) return a.isCurrentClass ? -1 : 1;
      const termDiff = (TERM_ORDER[normalizeTermKey(a.term)] || 99) - (TERM_ORDER[normalizeTermKey(b.term)] || 99);
      if (termDiff !== 0) return termDiff;
      return a.grade.localeCompare(b.grade);
    });
  }, [activeChild, results, payments, schoolActiveTerm]);

  const [selectedDossierKey, setSelectedDossierKey] = useState<string>('');

  // Auto-select matching dossier when child changes or initial query term is set
  useEffect(() => {
    if (childDossiers.length === 0) {
      setSelectedDossierKey('');
      return;
    }
    const stillValid = childDossiers.some(d => d.key === selectedDossierKey);
    if (stillValid) return;

    const preferredTerm = initialQueryParams.term || activeChild?.activeTerm || schoolActiveTerm;
    const preferredMatch =
      childDossiers.find(
        d => d.isCurrentClass && normalizeTermKey(d.term) === normalizeTermKey(preferredTerm)
      ) || childDossiers[0];

    setSelectedDossierKey(preferredMatch.key);
  }, [childDossiers, selectedDossierKey, initialQueryParams.term, activeChild, schoolActiveTerm]);

  const activeDossier: ResultDossierKey | null = useMemo(() => {
    if (childDossiers.length === 0) return null;
    return childDossiers.find(d => d.key === selectedDossierKey) || childDossiers[0];
  }, [childDossiers, selectedDossierKey]);

  // Result display & payment UI state
  const [resultScoreMode, setResultScoreMode] = useState<'all' | 'test' | 'exam' | 'total'>('all');
  const [showPaystackModal, setShowPaystackModal] = useState(false);
  const [copiedResultLink, setCopiedResultLink] = useState(false);

  // Manual fallback payment receipt upload form state
  const [bankName, setBankName] = useState(bankAccountConfig?.bankName || 'First Bank of Nigeria');
  const [payerName, setPayerName] = useState(currentParent?.fullName || '');
  const [transactionRef, setTransactionRef] = useState('');
  const [receiptImage, setReceiptImage] = useState<string>('');
  const [fileName, setFileName] = useState('');
  const [studentNote, setStudentNote] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showManualUploadForm, setShowManualUploadForm] = useState(false);

  useEffect(() => {
    if (currentParent?.fullName && !payerName) {
      setPayerName(currentParent.fullName);
    }
  }, [currentParent?.fullName]);

  // Handle Parent quick login on Result Checker page
  const handleQuickParentLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!parentIdentifier.trim() || !parentPassword.trim()) {
      setLoginError('Please enter your Parent Email or Phone Number and password.');
      return;
    }
    if (!onParentLogin) {
      setLoginError('Parent sign-in service is unavailable. Please use the Parent Portal button.');
      return;
    }
    const ok = onParentLogin(parentIdentifier.trim(), parentPassword.trim());
    if (ok === false) {
      setLoginError('Invalid parent email, phone number, or password. Please verify your credentials.');
    }
  };

  // Active dossier calculations
  const dossierResults = useMemo(() => {
    if (!activeChild || !activeDossier) return [];
    return (results || []).filter(
      r =>
        doesResultBelongToStudent(r, activeChild) &&
        normalizeGradeKey(r.grade) === normalizeGradeKey(activeDossier.grade) &&
        normalizeTermKey(r.term) === normalizeTermKey(activeDossier.term)
    );
  }, [activeChild, activeDossier, results]);

  const broadcastInfo = useMemo(() => {
    if (!activeDossier) return { status: 'unreleased' as const };
    return getBroadcastStatusForDossier(results, resultPublishRequests, activeDossier.grade, activeDossier.term);
  }, [results, resultPublishRequests, activeDossier]);

  const isBroadcastApproved = broadcastInfo.status === 'approved';

  // Fee clearance check scoped to (student, grade, term, session):
  // Paying once unlocks (grade, term, session) forever (including after promotion),
  // while every new term or new class term requires a fresh ₦1,000 fee.
  const hasFeeAccess = useMemo(() => {
    if (!activeChild || !activeDossier) return false;
    return isTermResultFeePaid(
      payments,
      activeChild.id,
      activeChild.name,
      activeDossier.term,
      activeDossier.session,
      activeDossier.grade
    );
  }, [activeChild, activeDossier, payments]);

  const dossierPayments = useMemo(() => {
    if (!activeChild || !activeDossier) return [];
    return getDossierResultFeePayments(
      payments,
      activeChild.id,
      activeChild.name,
      activeDossier.term,
      activeDossier.session,
      activeDossier.grade
    );
  }, [activeChild, activeDossier, payments]);

  const pendingResultPayment = dossierPayments.find(p => p.status === 'pending');
  const declinedResultPayment = dossierPayments.find(p => p.status === 'declined');
  const confirmedResultPayment = dossierPayments.find(p => p.status === 'confirmed' || p.status === 'paid');

  // Fee amount for the active dossier class & term
  const currentResultFee = activeDossier
    ? getResultFeeAmount(
        bankAccountConfig,
        resultCheckerFees,
        activeDossier.term,
        activeDossier.session,
        activeDossier.grade,
        resultCheckerFeesByGrade
      )
    : RESULT_FEE_AMOUNT_NAIRA;
  const currentResultFeeKobo = Math.round(currentResultFee * 100);

  const [isVerifyingPaystack, setIsVerifyingPaystack] = useState(false);
  const [paystackVerifyError, setPaystackVerifyError] = useState('');

  // Paystack checkout configuration
  const paystackKey = getPaystackPublicKey(bankAccountConfig?.paystackPublicKey);
  const paystackLiveConfigured = isPaystackLiveConfigured(bankAccountConfig?.paystackPublicKey);
  const inlineTxRef = useMemo(
    () =>
      activeChild
        ? `PSK-PAR-${activeChild.id.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now()}`
        : `PSK-${Date.now()}`,
    [activeChild?.id, activeDossier?.key]
  );
  const parentEmailForPaystack =
    currentParent?.email ||
    activeChild?.parentEmail ||
    activeChild?.email ||
    'parent@godshandmodelschool.com';

  const handlePaystackPaymentSuccess = (paymentRecord: Omit<FeePayment, 'id' | 'date'>) => {
    onSubmitResultPayment(paymentRecord);
    setShowPaystackModal(false);
  };

  const handleInlinePaystackCallback = async (res: PaystackCheckoutResponse) => {
    if (!activeChild || !activeDossier || !currentParent) return;
    setPaystackVerifyError('');
    setIsVerifyingPaystack(true);

    const ref = res?.reference || inlineTxRef;
    const verification = await verifyPaystackTransactionWithBackend({
      reference: ref,
      expectedAmountKobo: currentResultFeeKobo,
      email: parentEmailForPaystack,
      studentId: activeChild.id,
      grade: activeDossier.grade,
      paymentType: 'result_fee'
    });

    if (!verification.verified) {
      setIsVerifyingPaystack(false);
      setPaystackVerifyError(
        verification.error ||
          'Backend Paystack verification failed. Result access remains locked.'
      );
      return;
    }

    const payload = buildResultFeePaymentPayload(
      activeChild,
      activeDossier.term,
      activeDossier.session,
      verification.reference,
      currentParent.fullName,
      parentEmailForPaystack,
      currentResultFee,
      activeDossier.grade
    );
    setIsVerifyingPaystack(false);
    handlePaystackPaymentSuccess(payload);
  };

  // Manual Bank Receipt Upload handlers (uploads to Supabase Storage with Data URL fallback)
  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid picture file (JPEG, PNG, WEBP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('Image size exceeds 8MB limit. Please upload a smaller image.');
      return;
    }
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = async event => {
      const dataUrl = (event.target?.result as string) || '';
      setReceiptImage(dataUrl);
      const storagePath = `result-fees/${activeChild?.id || 'student'}_${Date.now()}_${file.name}`;
      const uploadedUrl = await uploadMediaToStorage('receipts', storagePath, file, file.type);
      if (uploadedUrl) {
        setReceiptImage(uploadedUrl);
      }
    };
    reader.onerror = () => {
      setUploadError('Failed to read image file. Please try again.');
    };
    reader.readAsDataURL(file);
  };

  const handleManualPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    if (!activeChild || !activeDossier) {
      setUploadError('Please select a child and academic term first.');
      return;
    }
    if (!receiptImage) {
      setUploadError(`Please attach a photo or screenshot of your ₦${currentResultFee.toLocaleString()} bank transfer receipt.`);
      return;
    }

    setIsSubmitting(true);
    try {
      onSubmitResultPayment({
        studentId: activeChild.id,
        studentName: activeChild.name,
        grade: activeDossier.grade,
        amount: currentResultFee,
        amountPaid: currentResultFee,
        amountRemaining: 0,
        totalExpected: currentResultFee,
        type: 'result_fee',
        status: 'pending',
        term: activeDossier.term,
        session: activeDossier.session,
        bankName: bankName.trim() || 'Direct Transfer',
        payerName: payerName.trim() || currentParent?.fullName || `${activeChild.name}'s Parent`,
        transactionRef: transactionRef.trim() || `TRX-${Date.now().toString().slice(-6)}`,
        receiptImage,
        receiptFileName: fileName || 'payment_receipt.jpg',
        studentNote:
          studentNote.trim() ||
          `Parent result clearance upload of ₦${currentResultFee.toLocaleString()} for ${activeChild.name} (${activeDossier.grade} • ${activeDossier.term})`
      });

      setIsSubmitting(false);
      setShowManualUploadForm(false);
      setReceiptImage('');
      setFileName('');
      setTransactionRef('');
    } catch {
      setIsSubmitting(false);
      setUploadError('Failed to record receipt. Please try again.');
    }
  };

  const totalScore = dossierResults.reduce((sum, r) => sum + r.score, 0);
  const averageScore = dossierResults.length > 0 ? (totalScore / dossierResults.length).toFixed(1) : '0';

  const hasVerifiedParentSession = isParentLoggedIn && !!currentParent;

  return (
    <div className="w-full max-w-5xl mx-auto overflow-x-hidden">
      {/* Top Banner Card */}
      <div className="no-print bg-white rounded-3xl sm:rounded-[2.5rem] shadow-2xl border-4 border-blue-900 mb-8">
        <div className="bg-blue-900 rounded-[1.25rem] sm:rounded-[2.2rem] px-4 sm:px-8 py-6 sm:py-10 text-white">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 min-w-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white rounded-2xl border-2 border-yellow-400 shadow-xl overflow-hidden shrink-0 flex items-center justify-center p-1">
                <img
                  src="/logo.png"
                  alt="God's Hand International Model School Logo"
                  className="w-full h-full object-contain"
                  onError={e => {
                    e.currentTarget.src = 'hands.jpg';
                  }}
                />
              </div>
              <div className="min-w-0">
                <span className="inline-block px-3 py-1 bg-yellow-400 text-blue-900 font-black text-[10px] uppercase tracking-widest rounded-full">
                  Parents & Guardians Portal
                </span>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black font-serif mt-1.5 break-words">
                  Parent Result Checker
                </h1>
                <p className="text-[11px] sm:text-xs text-blue-200 uppercase font-black tracking-wider mt-0.5 break-words">
                  Admin-Approved Broadcast • Per-Class Result Fee • Permanent Class Archives
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasVerifiedParentSession && onGoToParentPortal && (
                <button
                  type="button"
                  onClick={onGoToParentPortal}
                  className="min-h-[44px] px-4 py-2.5 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md"
                >
                  👨‍👩‍👧‍👦 Parent Portal
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="min-h-[44px] px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all border border-white/20 flex items-center gap-2"
              >
                <span>←</span> Back Home
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* STATE 1: Not Logged In as Parent */}
      {!hasVerifiedParentSession ? (
        <div className="bg-white rounded-3xl shadow-xl p-5 sm:p-10 border-2 border-slate-100 max-w-xl mx-auto space-y-6">
          <div className="text-center">
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-blue-50 text-blue-900 rounded-3xl mx-auto flex items-center justify-center text-3xl sm:text-4xl mb-4 shadow-sm border border-blue-100">
              👨‍👩‍👧‍👦
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-blue-900 font-serif mb-2 break-words">
              Parent Sign-In to Check Children's Results
            </h2>
            <p className="text-xs text-slate-600 font-medium leading-relaxed break-words">
              Sign in with your Parent Account to check results for all your children. Once the School Administrator approves staff broadcast permission, pay a one-time <strong className="text-blue-950">₦1,000</strong> fee per term to unlock and permanently keep your child's report card — accessible even after promotion to another class.
            </p>
          </div>

          {isLoggedIn && currentStudent && (
            <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl text-left space-y-1">
              <p className="text-xs font-black text-amber-950 uppercase tracking-wider">
                🎓 Student Session Active ({currentStudent.name})
              </p>
              <p className="text-xs text-amber-900 font-medium leading-relaxed">
                Terminal result checking and ₦1,000 fee clearance are managed by Parents & Guardians. Please sign in with your Parent Account below to view {currentStudent.name}'s released results.
              </p>
            </div>
          )}

          <form onSubmit={handleQuickParentLogin} className="space-y-4 text-left">
            {loginError && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-bold break-words">
                ⚠️ {loginError}
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider">
                  Parent Email, Phone Number, or Parent ID
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setParentIdentifier('parent@Godshand.sch.ng');
                    setLoginError('');
                  }}
                  className="text-[11px] font-black text-blue-900 hover:underline"
                >
                  Fill Demo Parent Email
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="e.g. parent@Godshand.sch.ng or 08034567890"
                value={parentIdentifier}
                onChange={e => setParentIdentifier(e.target.value)}
                className="w-full min-h-[44px] px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-blue-900 outline-none focus:border-blue-900 focus:bg-white text-sm transition-all"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                Parent Password
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={parentPassword}
                onChange={e => setParentPassword(e.target.value)}
                className="w-full min-h-[44px] px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-blue-900 outline-none focus:border-blue-900 focus:bg-white text-sm transition-all"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] py-3.5 px-4 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black uppercase text-xs tracking-widest rounded-xl shadow-lg transition-all active:scale-95"
            >
              Sign In As Parent To Check Results
            </button>
          </form>

          {onGoToParentAuth && (
            <div className="pt-5 border-t border-slate-100 flex flex-col items-center gap-2 text-center">
              <p className="text-xs text-slate-400 font-bold break-words">
                Forgot your parent password or need to recover your Parent Portal access?
              </p>
              <button
                type="button"
                onClick={onGoToParentAuth}
                className="min-h-[44px] px-3 text-xs font-black text-blue-900 hover:underline uppercase tracking-wider"
              >
                Open Parent Login & Password Reset →
              </button>
            </div>
          )}
        </div>
      ) : linkedChildren.length === 0 ? (
        /* STATE 2: Logged In Parent has no linked children yet */
        <div className="bg-white rounded-3xl shadow-xl p-6 sm:p-10 border-2 border-slate-100 text-center max-w-xl mx-auto space-y-5">
          <div className="w-16 h-16 bg-amber-50 text-amber-800 rounded-3xl mx-auto flex items-center justify-center text-3xl border border-amber-200">
            👶
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-blue-900 font-serif">
            No Children Linked to {currentParent.fullName} Yet
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed">
            Link your child's Student ID in the Parent Portal to check broadcast-approved terminal results, pay result clearance fees, and view class report card archives.
          </p>
          {onGoToParentPortal && (
            <button
              type="button"
              onClick={onGoToParentPortal}
              className="min-h-[48px] px-6 py-3 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black uppercase text-xs tracking-widest rounded-xl shadow-lg transition-all"
            >
              Link Children in Parent Portal →
            </button>
          )}
        </div>
      ) : (
        /* STATE 3: Logged In Parent with Children */
        <div className="space-y-6 sm:space-y-8">
          {/* Parent Overview + Child Selector */}
          <div className="no-print bg-white rounded-3xl shadow-lg p-4 sm:p-6 border-2 border-slate-100 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full inline-block">
                  ✓ Verified Parent Session
                </span>
                <h2 className="text-lg sm:text-xl font-black text-blue-950 font-serif mt-1.5 break-words">
                  {currentParent.fullName}
                </h2>
                <p className="text-xs text-slate-500 font-bold break-all">
                  {currentParent.email} • {linkedChildren.length} Linked {linkedChildren.length === 1 ? 'Child' : 'Children'}
                </p>
              </div>

              {activeChild && activeDossier && (
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = `${OFFICIAL_SCHOOL_DOMAIN}/?view=resultChecker&studentId=${encodeURIComponent(
                      activeChild.id
                    )}&term=${encodeURIComponent(activeDossier.term)}`;
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(shareUrl);
                      setCopiedResultLink(true);
                      setTimeout(() => setCopiedResultLink(false), 2500);
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 shadow-sm shrink-0 self-start sm:self-center"
                >
                  <span>{copiedResultLink ? '✓' : '🔗'}</span>
                  <span>{copiedResultLink ? 'Link Copied' : 'Share Verification Link'}</span>
                </button>
              )}
            </div>

            {/* Child Switcher */}
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2.5">
                Step 1: Select Child
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {linkedChildren.map(child => {
                  const isSelected = activeChild?.id === child.id;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => {
                        setSelectedChildId(child.id);
                        setSelectedDossierKey('');
                      }}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-center gap-3 min-w-0 ${
                        isSelected
                          ? 'bg-blue-900 text-white border-yellow-400 shadow-lg'
                          : 'bg-slate-50 hover:bg-blue-50/60 text-blue-950 border-slate-200'
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-xl font-serif font-black text-lg flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-yellow-400 text-blue-950' : 'bg-blue-900 text-yellow-400'
                        }`}
                      >
                        {child.name.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif font-black text-sm break-words">{child.name}</p>
                        <p className={`text-[11px] font-bold break-words ${isSelected ? 'text-blue-200' : 'text-slate-500'}`}>
                          Current Class: <span className={isSelected ? 'text-yellow-300' : 'text-blue-900'}>{child.grade}</span>
                        </p>
                        <p className={`text-[10px] font-mono break-all ${isSelected ? 'text-blue-300' : 'text-slate-400'}`}>
                          {child.id}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Class & Term Dossiers Matrix (Includes Current Class Terms & Past Class Archives) */}
            {activeChild && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Step 2: Select Class & Term Dossier for {activeChild.name}
                  </p>
                  <span className="text-[11px] font-bold text-slate-500">
                    One-time ₦{currentResultFee.toLocaleString()} unlocks a term permanently across class promotions
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {childDossiers.map(dossier => {
                    const isSelected = activeDossier?.key === dossier.key;
                    const dossierBroadcast = getBroadcastStatusForDossier(
                      results,
                      resultPublishRequests,
                      dossier.grade,
                      dossier.term
                    );
                    const dossierPaid = isTermResultFeePaid(
                      payments,
                      activeChild.id,
                      activeChild.name,
                      dossier.term,
                      dossier.session,
                      dossier.grade
                    );
                    const dossierScoreCount = results.filter(
                      r =>
                        doesResultBelongToStudent(r, activeChild) &&
                        normalizeGradeKey(r.grade) === normalizeGradeKey(dossier.grade) &&
                        normalizeTermKey(r.term) === normalizeTermKey(dossier.term)
                    ).length;

                    return (
                      <button
                        key={dossier.key}
                        type="button"
                        onClick={() => setSelectedDossierKey(dossier.key)}
                        className={`p-4 rounded-2xl border-2 text-left transition-all space-y-2 min-w-0 ${
                          isSelected
                            ? 'bg-indigo-950 text-white border-yellow-400 shadow-lg ring-2 ring-yellow-400/40'
                            : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                              dossier.isCurrentClass
                                ? isSelected
                                  ? 'bg-yellow-400 text-blue-950'
                                  : 'bg-blue-100 text-blue-900'
                                : 'bg-purple-100 text-purple-900'
                            }`}
                          >
                            {dossier.grade} {dossier.isCurrentClass ? '• Current' : '• Archive'}
                          </span>
                          <span className={`text-[10px] font-bold ${isSelected ? 'text-blue-200' : 'text-slate-400'}`}>
                            {dossierScoreCount} {dossierScoreCount === 1 ? 'subject' : 'subjects'}
                          </span>
                        </div>

                        <div>
                          <p className="font-serif font-black text-sm break-words">{dossier.term}</p>
                          <p className={`text-[10px] font-medium ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                            {dossier.session}
                          </p>
                        </div>

                        <div className="pt-1">
                          {dossierBroadcast.status !== 'approved' ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                                dossierBroadcast.status === 'pending'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              <span>⏳</span>
                              <span>
                                {dossierBroadcast.status === 'pending'
                                  ? 'Awaiting Admin Broadcast'
                                  : 'Not Yet Broadcast'}
                              </span>
                            </span>
                          ) : dossierPaid ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-900 border border-emerald-300">
                              <span>✓</span>
                              <span>Unlocked Anytime</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-yellow-100 text-blue-950 border border-yellow-300">
                              <span>💳</span>
                              <span>Broadcast Ready • Pay ₦{currentResultFee.toLocaleString()}</span>
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ACTIVE DOSSIER CONTENT */}
          {activeChild && activeDossier && (
            !isBroadcastApproved ? (
              /* GATE 1: Awaiting Admin Broadcast Permission Approval */
              <div className="bg-white rounded-3xl shadow-xl p-6 sm:p-10 border-4 border-slate-200 text-center space-y-5">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-3xl bg-amber-100 text-amber-900 text-3xl border border-amber-200 shadow-sm">
                  ⏳
                </div>

                <div className="max-w-2xl mx-auto space-y-3">
                  <span className="inline-block px-3.5 py-1 bg-amber-100 text-amber-900 font-black text-[10px] uppercase tracking-widest rounded-full border border-amber-200">
                    {activeDossier.grade} • {activeDossier.term} • Broadcast Clearance Required
                  </span>
                  <h3 className="text-xl sm:text-2xl font-black text-blue-950 font-serif break-words">
                    {broadcastInfo.status === 'pending'
                      ? 'Awaiting Administrator Permission to Broadcast Result'
                      : broadcastInfo.status === 'rejected'
                        ? 'Term Result Under Academic Revision'
                        : 'Results Not Yet Released by School Administration'}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed break-words">
                    {broadcastInfo.status === 'pending'
                      ? `Staff assessment scores for ${activeDossier.grade} (${activeDossier.term}) have been submitted for administrative review. As soon as the School Administrator accepts the staff broadcast permission, you will be able to pay the ₦${currentResultFee.toLocaleString()} term clearance fee and view ${activeChild.name}'s report card here.`
                      : broadcastInfo.status === 'rejected'
                        ? `Academic staff are updating ${activeDossier.grade} (${activeDossier.term}) scores following administrative review. Payment and viewing will open once approved for broadcast.`
                        : `Academic results for ${activeDossier.grade} (${activeDossier.term}) have not been approved for parent broadcast yet. Please check back once staff submit grades and the School Administrator authorizes release.`}
                  </p>
                </div>

                <div className="max-w-lg mx-auto p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 font-medium">
                  💡 <strong>Parent Protection:</strong> You are never charged the ₦{currentResultFee.toLocaleString()} term checker fee until Admin officially approves broadcast permission for that term's results.
                </div>
              </div>
            ) : !hasFeeAccess ? (
              /* GATE 2: Broadcast Approved — Parent Pays ₦1,000 One-Time Fee for This Term */
              <div className="bg-white rounded-3xl shadow-xl p-4 sm:p-8 lg:p-10 border-4 border-yellow-400 space-y-6">
                <div className="max-w-2xl mx-auto text-center space-y-5">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-900 text-3xl shadow-sm border border-emerald-200">
                    🔓
                  </div>

                  <div>
                    <span className="inline-block px-3.5 py-1 bg-emerald-100 text-emerald-900 font-black text-[10px] uppercase tracking-widest rounded-full border border-emerald-200 break-words whitespace-normal">
                      ✓ Admin Broadcast Approved • {activeDossier.grade} • {activeDossier.term}
                    </span>
                    <h3 className="text-xl sm:text-3xl font-black text-blue-950 font-serif mt-3 break-words">
                      Pay ₦{currentResultFee.toLocaleString()} to View {activeChild.name}'s {activeDossier.term} Result
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 font-medium mt-2 leading-relaxed break-words">
                      Staff results for <strong className="text-blue-900">{activeDossier.grade} ({activeDossier.term})</strong> have been approved for broadcast. Pay a one-time clearance fee of <strong className="text-blue-900 font-black">₦{currentResultFee.toLocaleString()}</strong> for this term — once paid, you can revisit and download this result anytime even after {activeChild.name} is promoted to another class.
                    </p>
                  </div>

                  {pendingResultPayment && (
                    <div className="p-5 bg-amber-50 rounded-2xl border-2 border-amber-200 text-left space-y-2">
                      <div className="flex items-center gap-2 text-amber-900 font-black text-xs uppercase tracking-wider">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
                        <span>Bank Receipt Under Admin Confirmation ({activeDossier.grade} • {activeDossier.term})</span>
                      </div>
                      <p className="text-xs text-amber-800 font-medium">
                        Your bank transfer receipt of <strong>₦{pendingResultPayment.amount.toLocaleString()}</strong> (Ref: {pendingResultPayment.transactionRef || pendingResultPayment.id}) is awaiting administrator clearance. Pay via Paystack below for instant automated unlock.
                      </p>
                    </div>
                  )}

                  {declinedResultPayment && (
                    <div className="p-5 bg-rose-50 rounded-2xl border-2 border-rose-200 text-left space-y-2">
                      <div className="flex items-center gap-2 text-rose-900 font-black text-xs uppercase tracking-wider">
                        <span>❌</span>
                        <span>Previous Payment Note from Administrator</span>
                      </div>
                      <p className="text-xs text-rose-800 font-medium">
                        "{declinedResultPayment.adminNote || 'Could not verify transaction reference.'}"
                      </p>
                    </div>
                  )}

                  {/* Primary Paystack Payment Card */}
                  <div className="p-6 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white rounded-3xl border-2 border-yellow-400/50 shadow-xl space-y-5 text-left">
                    <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-white/10 pb-4">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-yellow-300 block">
                          Official Parent Result Clearance Gateway
                        </span>
                        <h4 className="font-serif font-black text-lg text-white">
                          One-Time Term Access Pass
                        </h4>
                        <p className="text-xs text-slate-300">
                          Child: <strong className="text-white">{activeChild.name}</strong> • {activeDossier.grade} • {activeDossier.term}
                        </p>
                      </div>

                      <div className="sm:text-right">
                        <span className="font-mono font-black text-3xl text-yellow-400">
                          ₦{currentResultFee.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-300 block font-mono">
                          {currentResultFeeKobo.toLocaleString()} Kobo
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      Paying <strong>₦{currentResultFee.toLocaleString()}</strong> permanently unlocks{' '}
                      <strong>{activeDossier.grade} • {activeDossier.term} ({activeDossier.session})</strong> for {activeChild.name}. You will still keep permanent access to view or download this report card even in future classes, while each new term requires its own ₦{currentResultFee.toLocaleString()} fee.
                    </p>

                    <div className="p-3.5 bg-white/10 rounded-2xl border border-yellow-400/40 flex items-start gap-2.5 text-xs">
                      <span className="text-lg shrink-0">📜</span>
                      <p className="text-yellow-200 leading-relaxed font-medium text-[11px]">
                        {VACATION_HARD_COPY_ASSURANCE_NOTE}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <div className="flex-1">
                        {paystackLiveConfigured ? (
                          <PaystackCheckoutButton
                            email={parentEmailForPaystack}
                            amount={currentResultFeeKobo}
                            reference={inlineTxRef}
                            publicKey={paystackKey}
                            metadata={{
                              custom_fields: [
                                { display_name: 'Parent / Sponsor', variable_name: 'parent_name', value: currentParent.fullName || '' },
                                { display_name: 'Student Name', variable_name: 'student_name', value: activeChild.name || '' },
                                { display_name: 'Student ID', variable_name: 'student_id', value: activeChild.id || '' },
                                { display_name: 'Academic Class', variable_name: 'grade', value: activeDossier.grade || '' },
                                { display_name: 'Academic Term', variable_name: 'term', value: activeDossier.term || schoolActiveTerm },
                                { display_name: 'Academic Session', variable_name: 'session', value: activeDossier.session || defaultSession },
                                { display_name: 'Fee Type', variable_name: 'fee_type', value: 'result_checker_fee' }
                              ]
                            }}
                            label={
                              isVerifyingPaystack
                                ? '⏳ Verifying Payment...'
                                : `⚡ Pay ₦${currentResultFee.toLocaleString()} with Paystack (Instant Unlock)`
                            }
                            disabled={isVerifyingPaystack}
                            onSuccess={handleInlinePaystackCallback}
                            onClose={() => setIsVerifyingPaystack(false)}
                            onError={(msg) => setPaystackVerifyError(msg)}
                            className="w-full min-h-[48px] py-3.5 px-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 text-center break-words whitespace-normal disabled:opacity-50"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowManualUploadForm(true)}
                            className="w-full min-h-[48px] py-3.5 px-5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 text-center break-words whitespace-normal"
                          >
                            <span>🏦</span>
                            <span>Online Card Gateway Pending Registration — Upload Bank Transfer Receipt</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowPaystackModal(true)}
                        className="min-h-[48px] py-3.5 px-5 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                      >
                        <span>💳</span>
                        <span>Checkout Options</span>
                      </button>
                    </div>

                    {paystackVerifyError && (
                      <div className="p-3 bg-rose-950/70 border border-rose-400/60 rounded-xl text-xs font-bold text-rose-200 break-words">
                        {paystackVerifyError}
                      </div>
                    )}

                    <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs">
                      <span className="text-[11px] text-emerald-400 font-bold flex items-center gap-1.5 break-words text-center sm:text-left">
                        <span className="shrink-0">🔒</span>
                        <span>Secured & Server-Verified: Verve, Mastercard, Visa, Bank Transfer & USSD</span>
                      </span>
                    </div>
                  </div>

                  {/* Secondary Option: Manual Bank Transfer & Receipt Upload */}
                  <div className="pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowManualUploadForm(!showManualUploadForm)}
                      className="min-h-[44px] px-3 py-2 text-xs font-bold text-slate-600 hover:text-blue-900 transition-colors break-words whitespace-normal"
                    >
                      {showManualUploadForm
                        ? '▲ Hide Bank Transfer Receipt Upload'
                        : '▼ Alternatively: Pay via Bank Transfer & Upload Receipt for Admin Approval'}
                    </button>

                    {showManualUploadForm && (
                      <div className="mt-4 p-4 sm:p-6 bg-slate-50 rounded-2xl border border-slate-200 text-left space-y-4">
                        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 space-y-2">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            School Account Details (Manual Transfers)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            <div>
                              <p className="text-slate-400 font-bold">Bank Name</p>
                              <p className="font-black text-blue-900 text-sm break-words">
                                {bankAccountConfig?.bankName || 'First Bank of Nigeria'}
                              </p>
                            </div>
                            <div>
                              <p className="text-slate-400 font-bold">Account Name</p>
                              <p className="font-black text-blue-900 text-sm break-words">
                                {bankAccountConfig?.accountName || "God's Hand Int'l Model School"}
                              </p>
                            </div>
                            <div>
                              <p className="text-slate-400 font-bold">Account Number</p>
                              <p className="font-mono font-black text-blue-900 text-base break-all">
                                {bankAccountConfig?.accountNumber || '3045892104'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <form onSubmit={handleManualPaymentSubmit} className="space-y-4">
                          {uploadError && (
                            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-bold break-words">
                              ⚠️ {uploadError}
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1">
                                Payer Name
                              </label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. Mrs. Folashade Adebayo"
                                value={payerName}
                                onChange={e => setPayerName(e.target.value)}
                                className="w-full min-h-[44px] px-4 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs text-blue-900 outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1">
                                Bank Used
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. GTBank, OPay, First Bank"
                                value={bankName}
                                onChange={e => setBankName(e.target.value)}
                                className="w-full min-h-[44px] px-4 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs text-blue-900 outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1">
                                Transaction Reference
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. 000013248921894"
                                value={transactionRef}
                                onChange={e => setTransactionRef(e.target.value)}
                                className="w-full min-h-[44px] px-4 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs text-blue-900 outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1">
                                Optional Note
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. First term result fee"
                                value={studentNote}
                                onChange={e => setStudentNote(e.target.value)}
                                className="w-full min-h-[44px] px-4 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs text-blue-900 outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <span className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1">
                              Photo / Screenshot of Transfer Receipt *
                            </span>
                            <label className="mt-1 min-h-[88px] flex justify-center items-center px-4 sm:px-6 py-5 border-2 border-blue-200 border-dashed rounded-2xl bg-white hover:bg-slate-50 transition-colors cursor-pointer">
                              <div className="space-y-2 text-center">
                                {receiptImage ? (
                                  <div className="space-y-2">
                                    <img
                                      src={receiptImage}
                                      alt="Receipt preview"
                                      className="max-h-40 mx-auto rounded-xl border border-slate-200 shadow-md object-contain"
                                    />
                                    <p className="text-xs font-bold text-green-700 break-all">
                                      ✓ {fileName || 'Receipt photo attached'}
                                    </p>
                                  </div>
                                ) : (
                                  <>
                                    <div className="text-3xl text-blue-900">📸</div>
                                    <p className="text-xs text-slate-600 font-bold">
                                      Click to attach bank receipt photo
                                    </p>
                                  </>
                                )}
                                <input type="file" accept="image/*" onChange={handleReceiptUpload} className="hidden" />
                              </div>
                            </label>
                          </div>

                          <button
                            type="submit"
                            disabled={isSubmitting || !receiptImage}
                            className="w-full min-h-[48px] py-3.5 px-4 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black uppercase text-xs tracking-widest rounded-xl shadow-md transition-all active:scale-95 disabled:opacity-50"
                          >
                            {isSubmitting
                              ? 'Submitting...'
                              : `Submit Receipt for ${activeDossier.grade} • ${activeDossier.term} Admin Approval (₦${currentResultFee.toLocaleString()})`}
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* GATE 3: Broadcast Approved AND ₦1,000 Paid — Full Permanent Access */
              <div className="space-y-6">
                <div className="no-print flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-4 sm:p-5 bg-emerald-50 rounded-2xl border-2 border-emerald-200 shadow-sm">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-lg font-black shadow-xs shrink-0">
                      ✓
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-emerald-950 text-xs uppercase tracking-wider break-words">
                        {activeDossier.grade} • {activeDossier.term} Permanently Unlocked
                      </p>
                      <p className="text-[11px] text-emerald-800 font-medium break-words">
                        Broadcast approved by {broadcastInfo.approvedBy || 'School Administrator'} • Fee of ₦
                        {currentResultFee.toLocaleString()} verified by{' '}
                        {confirmedResultPayment?.reviewedBy || 'Paystack / School Bursary'}
                      </p>
                      {!activeDossier.isCurrentClass && (
                        <p className="text-[11px] text-purple-800 font-black mt-1 break-words">
                          🗂️ Archive Access: Preserved from {activeDossier.grade} (child is now in {activeChild.grade}).
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Assessment Mode Selector */}
                <div className="no-print bg-slate-100 p-2 rounded-2xl flex flex-wrap gap-2 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setResultScoreMode('all')}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                      resultScoreMode === 'all'
                        ? 'bg-blue-900 text-yellow-400 shadow-md'
                        : 'text-slate-600 hover:text-blue-950 hover:bg-white/60'
                    }`}
                  >
                    <span>📊</span>
                    <span>Full Terminal Report</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResultScoreMode('test')}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                      resultScoreMode === 'test'
                        ? 'bg-amber-600 text-white shadow-md'
                        : 'text-slate-600 hover:text-blue-950 hover:bg-white/60'
                    }`}
                  >
                    <span>🧪</span>
                    <span>Test / CA Only (40)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResultScoreMode('exam')}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                      resultScoreMode === 'exam'
                        ? 'bg-indigo-700 text-white shadow-md'
                        : 'text-slate-600 hover:text-blue-950 hover:bg-white/60'
                    }`}
                  >
                    <span>📝</span>
                    <span>Exam Only (60)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResultScoreMode('total')}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                      resultScoreMode === 'total'
                        ? 'bg-emerald-700 text-white shadow-md'
                        : 'text-slate-600 hover:text-blue-950 hover:bg-white/60'
                    }`}
                  >
                    <span>🏆</span>
                    <span>Total & Position (Standings)</span>
                  </button>
                </div>

                {/* Mode-Specific Quick Subject Cards */}
                {resultScoreMode !== 'all' &&
                  (() => {
                    const classStandings = computeClassRankings(
                      results,
                      students,
                      activeDossier.grade,
                      activeDossier.term
                    );
                    const myRank =
                      classStandings.get(activeChild.id) ||
                      classStandings.get(activeChild.name.trim().toLowerCase());

                    return (
                      <div className="no-print space-y-4">
                        <div className="p-4 bg-gradient-to-r from-blue-950 to-indigo-900 rounded-2xl text-white flex flex-wrap items-center justify-between gap-4 border border-yellow-400/30 shadow-sm">
                          <div className="flex items-center gap-3">
                            <span className="text-2xl">🏆</span>
                            <div>
                              <p className="text-[10px] uppercase font-black tracking-widest text-yellow-300">
                                {activeDossier.grade} • {activeDossier.term} Standing
                              </p>
                              <p className="font-serif font-black text-base">
                                Overall Position:{' '}
                                <strong className="text-yellow-400 text-xl">{myRank?.positionOrdinal || '1st'}</strong>{' '}
                                out of {myRank?.totalStudentsInClass || 1} pupils
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-blue-200 uppercase font-bold block">Term Average</span>
                            <span className="font-mono font-black text-lg text-yellow-300">{averageScore}%</span>
                          </div>
                        </div>

                        {dossierResults.length === 0 ? (
                          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center text-xs font-bold text-slate-500">
                            No subject marks uploaded for {activeChild.name} in {activeDossier.grade} ({activeDossier.term}) yet.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {dossierResults.map(res => {
                              const ca = res.caScore !== undefined ? res.caScore : Math.round(res.score * 0.4);
                              const exam = res.examScore !== undefined ? res.examScore : res.score - ca;
                              const subjRankMap = computeSubjectRankings(
                                results,
                                res.subject,
                                activeDossier.grade,
                                res.term
                              );
                              const subjRank = subjRankMap.get(activeChild.name.trim().toLowerCase());

                              return (
                                <div
                                  key={res.id}
                                  className="p-4 bg-white rounded-2xl border-2 border-slate-100 shadow-xs space-y-2"
                                >
                                  <div className="flex justify-between items-start gap-2">
                                    <div className="min-w-0">
                                      <h4 className="font-serif font-black text-blue-950 text-sm break-words">
                                        {formatSubjectName(res.subject)}
                                      </h4>
                                      <span className="text-[10px] font-bold text-slate-400 uppercase">
                                        {activeDossier.grade} • {res.term}
                                      </span>
                                    </div>
                                    <span
                                      className={`px-2.5 py-1 rounded-xl text-xs font-black shrink-0 ${
                                        resultScoreMode === 'test'
                                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                          : resultScoreMode === 'exam'
                                            ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                                            : res.score >= 70
                                              ? 'bg-emerald-100 text-emerald-800'
                                              : 'bg-yellow-100 text-yellow-800'
                                      }`}
                                    >
                                      {resultScoreMode === 'test'
                                        ? `${ca} / 40 (CA)`
                                        : resultScoreMode === 'exam'
                                          ? `${exam} / 60 (Exam)`
                                          : `${res.score}% (Total)`}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                                    <span className="text-[11px] font-bold text-slate-500">Subject Position:</span>
                                    <span className="px-2 py-0.5 bg-yellow-100 text-blue-950 font-black rounded-lg text-[11px] border border-yellow-300">
                                      ★ {subjRank?.positionOrdinal || '1st'} in Subject
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                {/* Official Standard Report Card (Pinned to dossier.grade so past class archives never lose their original class & rank) */}
                <StandardReportCard
                  student={activeChild}
                  results={dossierResults}
                  allResults={results}
                  allStudents={students}
                  reportGrade={activeDossier.grade}
                  term={activeDossier.term}
                  session={activeDossier.session}
                  showControls={true}
                />
              </div>
            )
          )}
        </div>
      )}

      {/* Paystack Checkout Modal */}
      {showPaystackModal && activeChild && activeDossier && currentParent && (
        <PaystackResultFeeModal
          isOpen={showPaystackModal}
          onClose={() => setShowPaystackModal(false)}
          student={activeChild}
          targetGrade={activeDossier.grade}
          term={activeDossier.term}
          session={activeDossier.session}
          payerName={currentParent.fullName}
          payerEmail={parentEmailForPaystack}
          fallbackPublicKey={bankAccountConfig?.paystackPublicKey}
          feeAmount={currentResultFee}
          onSuccess={handlePaystackPaymentSuccess}
        />
      )}
    </div>
  );
};
