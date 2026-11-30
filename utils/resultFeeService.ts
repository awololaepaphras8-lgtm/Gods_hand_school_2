import {
  FeePayment,
  StudentAccount,
  StudentResult,
  ResultPublishRequest,
  SchoolBankAccountConfig,
  ResultCheckerFeeRecord,
  GradeLevel
} from '../types';

export const RESULT_FEE_AMOUNT_NAIRA = 1000;
export const RESULT_FEE_AMOUNT_KOBO = 100000; // ₦1,000 in kobo

/**
 * Strips class/grade suffixes from subject names (e.g. "Mathematics (Primary 1)" -> "Mathematics")
 * while preserving important academic acronyms like "(CRS)", "(IRS)", "(PHE)", "(CCA)", etc.
 */
export const formatSubjectName = (name: string): string => {
  if (!name) return '';
  // Removes suffixes like (Primary 1), (Basic 2), (JSS 3), (SS 1), (SSS 2), (KG 1), (Nursery 2), (Creche), (Pre-Nursery)
  const cleaned = name.replace(/\s*\((Primary|Basic|JSS|SSS|SS|KG|Kindergarten|Nursery|Crèche|Creche|Prenursery|Pre-Nursery|Grade|Class)[^)]*\)/gi, '').trim();
  return cleaned || name;
};

/**
 * Official school assurance note regarding vacation hard-copy issuance
 */
export const VACATION_HARD_COPY_ASSURANCE_NOTE = 
  "Official Vacation Notice to Parents & Guardians: When you pay to check and download your child's terminal report card online, please be assured that a formal printed hard copy with the official school crest and signature will also be issued to your child upon school vacation / closing day.";

/**
 * Retrieve dynamic Result Checker fee prioritizing per-class override, then term fee table,
 * then school bank settings (defaults to ₦1,000).
 */
export const getResultFeeAmount = (
  bankConfig?: SchoolBankAccountConfig | null,
  termFees?: ResultCheckerFeeRecord[] | null,
  term?: string,
  session?: string,
  grade?: string,
  resultCheckerFeesByGrade?: { [grade: string]: number } | null
): number => {
  if (grade && resultCheckerFeesByGrade) {
    const exactAmt = resultCheckerFeesByGrade[grade];
    if (typeof exactAmt === 'number' && exactAmt > 0) {
      return exactAmt;
    }
    const targetGradeNorm = normalizeGradeKey(grade);
    const matchedEntry = Object.entries(resultCheckerFeesByGrade).find(
      ([g, amt]) => normalizeGradeKey(g) === targetGradeNorm && typeof amt === 'number' && amt > 0
    );
    if (matchedEntry) {
      return matchedEntry[1];
    }
  }

  if (termFees && termFees.length > 0) {
    if (grade) {
      const targetGradeNorm = normalizeGradeKey(grade);
      const targetTermNorm = term ? normalizeTermKey(term) : null;
      const gradeMatched = termFees.find(tf => {
        if (tf.isActive === false || !tf.grade) return false;
        if (normalizeGradeKey(tf.grade) !== targetGradeNorm) return false;
        if (targetTermNorm && tf.term) {
          return normalizeTermKey(tf.term) === targetTermNorm;
        }
        return true;
      });
      if (gradeMatched && gradeMatched.feeAmount > 0) {
        return gradeMatched.feeAmount;
      }
    }

    if (term) {
      const targetTermNorm = normalizeTermKey(term);
      const targetSessionNorm = session ? normalizeSessionKey(session) : null;
      const matched = termFees.find(tf => {
        if (tf.isActive === false || tf.grade) return false;
        const matchesTerm = normalizeTermKey(tf.term) === targetTermNorm;
        if (!matchesTerm) return false;
        if (targetSessionNorm && tf.session) {
          return normalizeSessionKey(tf.session) === targetSessionNorm;
        }
        return true;
      });
      if (matched && matched.feeAmount > 0) {
        return matched.feeAmount;
      }
    }
    const activeRecord = termFees.find(tf => tf.isActive !== false && !tf.grade && tf.feeAmount > 0);
    if (activeRecord) {
      return activeRecord.feeAmount;
    }
  }

  if (bankConfig?.resultCheckerFee && bankConfig.resultCheckerFee > 0) {
    return bankConfig.resultCheckerFee;
  }
  return RESULT_FEE_AMOUNT_NAIRA;
};

/**
 * Standardize academic term name for robust comparison
 * Handles: 'First Term', '1st Term', 'First', 'first_term', etc.
 */
export const normalizeTermKey = (term?: string): string => {
  if (!term) return 'first_term';
  const clean = term.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  if (clean.includes('1') || clean.includes('first')) return 'first_term';
  if (clean.includes('2') || clean.includes('second')) return 'second_term';
  if (clean.includes('3') || clean.includes('third')) return 'third_term';
  return clean;
};

/**
 * Standardize academic session name for robust comparison
 * Handles: '2025/2026 Academic Session', '2025/2026', '2025-2026'
 */
export const normalizeSessionKey = (session?: string): string => {
  if (!session) return '2025/2026';
  const match = session.match(/\d{4}\s*[\/\-]\s*\d{4}/);
  if (match) {
    return match[0].replace(/\s+/g, '').replace('-', '/');
  }
  return session.trim().toLowerCase();
};

/**
 * Standardize class/grade label for robust dossier comparison
 */
export const normalizeGradeKey = (grade?: string): string => {
  if (!grade) return '';
  return grade.toLowerCase().trim().replace(/\s+/g, ' ');
};

/**
 * Check if a StudentResult belongs to a given StudentAccount (matches by studentId or exact name)
 */
export const doesResultBelongToStudent = (result: StudentResult, student: StudentAccount): boolean => {
  if (!result || !student) return false;
  if (result.studentId && student.id && result.studentId.trim().toLowerCase() === student.id.trim().toLowerCase()) {
    return true;
  }
  return (result.studentName || '').trim().toLowerCase() === (student.name || '').trim().toLowerCase();
};

/**
 * Determine whether Admin has approved staff permission to broadcast results for a given (grade, term).
 * Returns:
 * - 'approved': Admin approved a ResultPublishRequest OR directly published/broadcast results for this (grade, term).
 * - 'pending': Staff has submitted results & requested broadcast approval, awaiting Admin review.
 * - 'rejected': Admin declined the broadcast request with feedback.
 * - 'unreleased': Not yet submitted/published.
 */
export type BroadcastApprovalStatus = 'approved' | 'pending' | 'rejected' | 'unreleased';

export const getBroadcastStatusForDossier = (
  results: StudentResult[] = [],
  publishRequests: ResultPublishRequest[] = [],
  grade: string,
  term: string
): {
  status: BroadcastApprovalStatus;
  request?: ResultPublishRequest;
  approvedBy?: string;
  approvedAt?: string;
  feedback?: string;
} => {
  const targetGradeNorm = normalizeGradeKey(grade);
  const targetTermNorm = normalizeTermKey(term);

  const matchingRequests = (publishRequests || []).filter(
    req =>
      normalizeGradeKey(req.grade) === targetGradeNorm &&
      normalizeTermKey(req.term) === targetTermNorm
  );

  const matchingResults = (results || []).filter(
    res =>
      normalizeGradeKey(res.grade) === targetGradeNorm &&
      normalizeTermKey(res.term) === targetTermNorm
  );

  const approvedReq = matchingRequests.find(req => req.status === 'approved');
  const hasPublishedResult = matchingResults.some(res => res.published === true);

  if (approvedReq || hasPublishedResult) {
    return {
      status: 'approved',
      request: approvedReq,
      approvedBy: approvedReq?.reviewedBy || 'School Administrator',
      approvedAt: approvedReq?.reviewedAt
    };
  }

  const pendingReq = matchingRequests.find(req => req.status === 'pending');
  if (pendingReq) {
    return {
      status: 'pending',
      request: pendingReq
    };
  }

  const rejectedReq = matchingRequests.find(req => req.status === 'rejected');
  if (rejectedReq) {
    return {
      status: 'rejected',
      request: rejectedReq,
      feedback: rejectedReq.adminFeedback
    };
  }

  return { status: 'unreleased' };
};

/**
 * Checks whether a student's result checker fee has been paid specifically
 * for the requested class (grade), academic term, and session.
 *
 * One-time per term & class:
 * - Once paid for e.g. (Primary 4, First Term), the parent can always come back
 *   to view that Primary 4 First Term dossier even after the child is promoted to Primary 5.
 * - Every new term (Second Term, Third Term, or a new class's term) requires a fresh ₦1,000 payment.
 */
export const isTermResultFeePaid = (
  payments: FeePayment[],
  studentId: string,
  studentName: string,
  term: string = 'First Term',
  session: string = '2025/2026 Academic Session',
  targetGrade?: string
): boolean => {
  if (!payments || payments.length === 0) return false;

  const targetTermNorm = normalizeTermKey(term);
  const targetSessionNorm = normalizeSessionKey(session);
  const targetGradeNorm = normalizeGradeKey(targetGrade);
  const cleanId = studentId.trim().toLowerCase();
  const cleanName = studentName.trim().toLowerCase();

  return payments.some(p => {
    // 1. Must match student by ID or exact full name
    const matchesStudent = 
      (p.studentId && p.studentId.trim().toLowerCase() === cleanId) ||
      (p.studentName && p.studentName.trim().toLowerCase() === cleanName);
    if (!matchesStudent) return false;

    // 2. Must have successful status ('confirmed' or 'paid')
    const isSuccessful = p.status === 'confirmed' || p.status === 'paid';
    if (!isSuccessful) return false;

    // 3. Must be a result fee payment
    const isResultPayment = 
      p.type === 'result_fee' ||
      (p.studentNote && p.studentNote.toLowerCase().includes('report card')) ||
      (p.studentNote && p.studentNote.toLowerCase().includes('result')) ||
      (p.adminNote && p.adminNote.toLowerCase().includes('result')) ||
      (p.receiptFileName && p.receiptFileName.toLowerCase().includes('result_pass'));
    if (!isResultPayment) return false;

    // 4. Term persistence match:
    const pTermNorm = normalizeTermKey(p.term || term);
    if (pTermNorm !== targetTermNorm) return false;

    // 5. Session persistence match:
    if (p.session) {
      const pSessionNorm = normalizeSessionKey(p.session);
      if (pSessionNorm !== targetSessionNorm) return false;
    }

    // 6. Class/grade scoping so past-class paid dossiers persist across promotions
    // while new-class dossiers require their own per-term payment.
    if (targetGradeNorm && p.grade) {
      const pGradeNorm = normalizeGradeKey(p.grade);
      if (pGradeNorm && pGradeNorm !== targetGradeNorm) return false;
    }

    return true;
  });
};

/**
 * Find matching result-fee payment records for a specific (student, term, session, targetGrade)
 */
export const getDossierResultFeePayments = (
  payments: FeePayment[],
  studentId: string,
  studentName: string,
  term: string = 'First Term',
  session: string = '2025/2026 Academic Session',
  targetGrade?: string
): FeePayment[] => {
  if (!payments || payments.length === 0) return [];
  const targetTermNorm = normalizeTermKey(term);
  const targetSessionNorm = normalizeSessionKey(session);
  const targetGradeNorm = normalizeGradeKey(targetGrade);
  const cleanId = studentId.trim().toLowerCase();
  const cleanName = studentName.trim().toLowerCase();

  return payments.filter(p => {
    const matchesStudent =
      (p.studentId && p.studentId.trim().toLowerCase() === cleanId) ||
      (p.studentName && p.studentName.trim().toLowerCase() === cleanName);
    if (!matchesStudent) return false;
    if (p.type !== 'result_fee') return false;
    if (p.term && normalizeTermKey(p.term) !== targetTermNorm) return false;
    if (p.session && normalizeSessionKey(p.session) !== targetSessionNorm) return false;
    if (targetGradeNorm && p.grade && normalizeGradeKey(p.grade) !== targetGradeNorm) return false;
    return true;
  });
};

const isPlaceholderPaystackKey = (key: string): boolean => {
  const clean = key.trim();
  return (
    !clean ||
    /^pk_(test|live)_x+$/i.test(clean) ||
    clean === 'pk_test_godshand_result_access'
  );
};

/**
 * Returns true only if a real Paystack public key (env VITE_PAYSTACK_PUBLIC_KEY or config key)
 * is configured; returns false when Paystack registration is pending.
 */
export const isPaystackLiveConfigured = (fallbackConfigKey?: string): boolean => {
  const envKey = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY;
  if (
    envKey &&
    typeof envKey === 'string' &&
    !isPlaceholderPaystackKey(envKey) &&
    /^pk_(live|test)_[a-zA-Z0-9]{10,}$/.test(envKey.trim())
  ) {
    return true;
  }
  if (
    fallbackConfigKey &&
    typeof fallbackConfigKey === 'string' &&
    !isPlaceholderPaystackKey(fallbackConfigKey) &&
    /^pk_(live|test)_[a-zA-Z0-9]{10,}$/.test(fallbackConfigKey.trim())
  ) {
    return true;
  }
  return false;
};

/**
 * Get active Paystack public key prioritizing VITE_PAYSTACK_PUBLIC_KEY
 */
export const getPaystackPublicKey = (fallbackConfigKey?: string): string => {
  const envKey = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY;
  if (envKey && typeof envKey === 'string' && envKey.trim().startsWith('pk_') && !isPlaceholderPaystackKey(envKey)) {
    return envKey.trim();
  }
  if (
    fallbackConfigKey &&
    typeof fallbackConfigKey === 'string' &&
    fallbackConfigKey.trim().startsWith('pk_') &&
    !isPlaceholderPaystackKey(fallbackConfigKey)
  ) {
    return fallbackConfigKey.trim();
  }
  // Public demonstration test key for sandbox verification while Paystack registration is pending
  return 'pk_test_godshand_result_access';
};

export interface PaystackBackendVerifyParams {
  reference: string;
  expectedAmountKobo: number;
  email?: string;
  studentId?: string;
  grade?: string;
  paymentType?: string;
}

export interface PaystackBackendVerifyResponse {
  verified: boolean;
  reference: string;
  status?: string;
  amount?: number;
  currency?: string;
  channel?: string;
  paidAt?: string;
  gatewayResponse?: string;
  configured?: boolean;
  error?: string;
}

/**
 * Verifies a Paystack transaction reference with our backend endpoint (/api/paystack/verify)
 * BEFORE marking any school fee or result checker fee as paid.
 */
export const verifyPaystackTransactionWithBackend = async (
  params: PaystackBackendVerifyParams
): Promise<PaystackBackendVerifyResponse> => {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
  const endpoint = `${baseUrl}/api/paystack/verify`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        reference: params.reference,
        expectedAmountKobo: Math.round(params.expectedAmountKobo),
        email: params.email,
        studentId: params.studentId,
        grade: params.grade,
        paymentType: params.paymentType
      })
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.verified !== true) {
      return {
        verified: false,
        reference: params.reference,
        configured: data?.configured,
        status: data?.status,
        error:
          data?.error ||
          `Paystack backend verification failed (HTTP ${res.status}). Fee remains unpaid.`
      };
    }

    return {
      verified: true,
      reference: data.reference || params.reference,
      status: data.status || 'success',
      amount: typeof data.amount === 'number' ? data.amount : params.expectedAmountKobo,
      currency: data.currency || 'NGN',
      channel: data.channel || 'paystack',
      paidAt: data.paidAt || new Date().toISOString(),
      gatewayResponse: data.gatewayResponse || 'Successful'
    };
  } catch (err) {
    return {
      verified: false,
      reference: params.reference,
      error:
        err instanceof Error
          ? `Could not reach backend verification server: ${err.message}`
          : 'Could not reach backend verification server.'
    };
  }
};

/**
 * Factory to generate the database payload for a verified Paystack result-checker transaction
 */
export const buildResultFeePaymentPayload = (
  student: StudentAccount,
  term: string,
  session: string,
  transactionRef: string,
  payerName?: string,
  payerEmail?: string,
  feeAmount: number = RESULT_FEE_AMOUNT_NAIRA,
  targetGrade?: GradeLevel
): Omit<FeePayment, 'id' | 'date'> => {
  const effectiveGrade = targetGrade || student.grade;
  return {
    studentId: student.id,
    studentName: student.name,
    grade: effectiveGrade,
    amount: feeAmount,
    amountPaid: feeAmount,
    amountRemaining: 0,
    totalExpected: feeAmount,
    type: 'result_fee',
    status: 'paid', // marked as paid/confirmed after backend verification
    term: term,
    session: session,
    receiptNumber: `RCP-PSK-${Date.now().toString().slice(-6)}`,
    transactionRef: transactionRef,
    bankName: 'Paystack Payment Gateway',
    payerName: payerName || `${student.name}'s Sponsor`,
    receiptFileName: `Paystack_Result_Pass_${transactionRef}.pdf`,
    studentNote: `Paystack online payment of ₦${feeAmount.toLocaleString()} for ${student.name} (${effectiveGrade}) • ${term} (${session}) Official Report Card Access. ${VACATION_HARD_COPY_ASSURANCE_NOTE}`,
    adminNote: `Paystack Backend-Verified Ref: ${transactionRef}. Permanent clearance granted for ${effectiveGrade} • ${term} (${session}) — ₦${feeAmount.toLocaleString()}.`,
    reviewedAt: new Date().toISOString(),
    reviewedBy: 'Paystack Gateway (Backend Verified)'
  };
};
