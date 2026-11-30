import React, { useState } from 'react';
import { StudentAccount, FeePayment, GradeLevel } from '../types';
import {
  RESULT_FEE_AMOUNT_NAIRA,
  getPaystackPublicKey,
  isPaystackLiveConfigured,
  buildResultFeePaymentPayload,
  verifyPaystackTransactionWithBackend,
  VACATION_HARD_COPY_ASSURANCE_NOTE
} from '../utils/resultFeeService';
import { PaystackCheckoutButton, PaystackCheckoutResponse } from './PaystackCheckoutButton';

interface PaystackResultFeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: StudentAccount;
  term: string;
  session?: string;
  targetGrade?: GradeLevel;
  payerName?: string;
  payerEmail?: string;
  onSuccess: (paymentRecord: Omit<FeePayment, 'id' | 'date'>) => void;
  fallbackPublicKey?: string;
  feeAmount?: number;
}

export const PaystackResultFeeModal: React.FC<PaystackResultFeeModalProps> = ({
  isOpen,
  onClose,
  student,
  term,
  session = '2025/2026 Academic Session',
  targetGrade,
  payerName,
  payerEmail,
  onSuccess,
  fallbackPublicKey,
  feeAmount
}) => {
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [customEmail, setCustomEmail] = useState(
    payerEmail || student.parentEmail || student.email || `${student.id.toLowerCase().replace(/[^a-z0-9]/g, '')}@godshand.edu.ng`
  );
  const [customPayerName, setCustomPayerName] = useState(payerName || `${student.name}'s Guardian`);
  const [txReference] = useState(
    () => `PSK-RES-${student.id.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now()}`
  );

  if (!isOpen) return null;

  const effectiveGrade = targetGrade || student.grade;
  const finalFeeAmount = feeAmount && feeAmount > 0 ? feeAmount : RESULT_FEE_AMOUNT_NAIRA;
  const finalFeeKobo = Math.round(finalFeeAmount * 100);

  const publicKey = getPaystackPublicKey(fallbackPublicKey);
  const paystackLiveConfigured = isPaystackLiveConfigured(fallbackPublicKey);
  const cleanEmail = customEmail.trim() || `${student.id.toLowerCase()}@godshand.edu.ng`;

  const handlePaystackSuccess = async (response: PaystackCheckoutResponse) => {
    setVerifyError('');
    setIsVerifying(true);
    const confirmedRef = response?.reference || txReference;

    const verification = await verifyPaystackTransactionWithBackend({
      reference: confirmedRef,
      expectedAmountKobo: finalFeeKobo,
      email: cleanEmail,
      studentId: student.id,
      grade: effectiveGrade,
      paymentType: 'result_fee'
    });

    if (!verification.verified) {
      setIsVerifying(false);
      setVerifyError(
        verification.error ||
          'Backend Paystack verification failed. Your fee has not been marked as paid.'
      );
      return;
    }

    const paymentPayload = buildResultFeePaymentPayload(
      student,
      term,
      session,
      verification.reference,
      customPayerName,
      cleanEmail,
      finalFeeAmount,
      effectiveGrade
    );

    setIsVerifying(false);
    onSuccess(paymentPayload);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto overflow-x-hidden p-4 sm:p-8 shadow-2xl border-4 border-yellow-400 space-y-5 my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center font-black text-2xl shadow-md shrink-0">
              💳
            </div>
            <div className="min-w-0">
              <h3 className="font-serif font-black text-lg sm:text-xl text-blue-950 break-words">
                Terminal Result Fee Clearance
              </h3>
              <p className="text-xs text-slate-500 font-bold break-words">
                God's Hand Int'l Model School • {paystackLiveConfigured ? 'Paystack Gateway Active' : 'Bank Transfer / Key Pending'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isVerifying}
            className="min-h-[44px] min-w-[44px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 font-black text-base flex items-center justify-center transition-all shrink-0 disabled:opacity-50"
            title="Close"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {/* Pending Paystack Registration Notice (Optional Key Mode) */}
        {!paystackLiveConfigured && (
          <div className="p-3.5 bg-blue-50 border-2 border-blue-200 rounded-2xl text-xs text-blue-950 space-y-1">
            <p className="font-black text-blue-900 flex items-center gap-1.5">
              <span>🏦</span>
              <span>Paystack Keys Required for Online Card Checkout</span>
            </p>
            <p className="text-[11px] leading-relaxed break-words text-slate-700">
              Configure <code className="font-mono font-bold">VITE_PAYSTACK_PUBLIC_KEY</code> and{' '}
              <code className="font-mono font-bold">PAYSTACK_SECRET_KEY</code> to accept live/test Paystack card payments with backend verification, or pay via <strong>School Bank Transfer</strong>.
            </p>
          </div>
        )}

        {/* Student & Term Identification Card */}
        <div className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50/60 border-2 border-blue-100 rounded-2xl space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase text-blue-900 tracking-wider">Candidate Dossier</span>
            <span className="px-2.5 py-0.5 bg-blue-900 text-yellow-300 font-black text-[10px] rounded-full uppercase shrink-0">
              {effectiveGrade}
            </span>
          </div>

          <div>
            <h4 className="font-serif font-black text-blue-950 text-base break-words">{student.name}</h4>
            <p className="text-xs text-slate-500 font-mono font-bold break-all">ID: {student.id}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-blue-200/50 text-xs">
            <span className="px-2.5 py-1 bg-white text-blue-950 font-black rounded-lg border border-blue-200">
              📌 {term}
            </span>
            <span className="px-2.5 py-1 bg-white text-slate-700 font-bold rounded-lg border border-blue-200">
              🗓️ {session}
            </span>
          </div>
        </div>

        {/* Amount & Policy Information */}
        <div className="p-4 sm:p-5 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white rounded-2xl border border-yellow-400/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-yellow-300 block">
                Official Result Access Fee ({effectiveGrade})
              </span>
              <span className="text-[10px] text-slate-300">One-time per academic term</span>
            </div>
            <div className="sm:text-right">
              <span className="font-mono font-black text-2xl sm:text-3xl text-yellow-400">
                ₦{finalFeeAmount.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-400 block font-mono">{finalFeeKobo.toLocaleString()} Kobo</span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed font-medium break-words">
            Paying this <strong>₦{finalFeeAmount.toLocaleString()}</strong> fee grants <strong>instant, unlimited permanent access</strong> to view, print, and download official signed terminal report cards with positions for <strong>{effectiveGrade} • {term}</strong>.
          </p>

          <div className="flex items-start sm:items-center gap-2 text-[11px] text-emerald-400 font-black pt-1">
            <span className="shrink-0">🔒</span>
            <span className="break-words">
              Verified server-side with Paystack before unlocking report card
            </span>
          </div>
        </div>

        {/* Vacation Hard Copy Assurance Banner */}
        <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl flex items-start gap-3 text-amber-950 shadow-xs">
          <span className="text-2xl shrink-0 mt-0.5">📜</span>
          <div className="space-y-0.5 min-w-0">
            <span className="font-serif font-black text-xs uppercase tracking-wider block text-blue-950">
              Vacation Hard-Copy Guarantee:
            </span>
            <p className="text-xs text-amber-900 leading-snug font-medium break-words">
              {VACATION_HARD_COPY_ASSURANCE_NOTE}
            </p>
          </div>
        </div>

        {/* Payer Email / Contact Info */}
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 break-words">
              Payer Email (For Official Transaction Receipt)
            </label>
            <input
              type="email"
              value={customEmail}
              onChange={(e) => setCustomEmail(e.target.value)}
              placeholder="e.g. parent@example.com"
              className="w-full min-h-[44px] px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl text-xs font-bold text-blue-950 outline-none focus:bg-white focus:border-blue-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-600 uppercase tracking-wider mb-1 break-words">
              Payer / Sponsor Full Name
            </label>
            <input
              type="text"
              value={customPayerName}
              onChange={(e) => setCustomPayerName(e.target.value)}
              placeholder="e.g. Mr. & Mrs. Adeleke"
              className="w-full min-h-[44px] px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl text-xs font-bold text-blue-950 outline-none focus:bg-white focus:border-blue-900"
            />
          </div>
        </div>

        {isVerifying && (
          <div className="p-3.5 bg-blue-50 border-2 border-blue-200 rounded-2xl text-xs font-black text-blue-900 flex items-center gap-2">
            <span className="animate-spin">⏳</span>
            <span>Verifying Paystack payment with server before unlocking...</span>
          </div>
        )}

        {verifyError && (
          <div className="p-3.5 bg-rose-50 border-2 border-rose-200 rounded-2xl text-xs font-bold text-rose-700 break-words">
            {verifyError}
          </div>
        )}

        {/* Actions & Buttons */}
        <div className="space-y-3 pt-2">
          <PaystackCheckoutButton
            email={cleanEmail}
            amount={finalFeeKobo}
            reference={txReference}
            publicKey={publicKey}
            metadata={{
              custom_fields: [
                { display_name: 'Student Name', variable_name: 'student_name', value: student.name },
                { display_name: 'Student ID', variable_name: 'student_id', value: student.id },
                { display_name: 'Academic Class', variable_name: 'grade', value: effectiveGrade },
                { display_name: 'Academic Term', variable_name: 'term', value: term },
                { display_name: 'Academic Session', variable_name: 'session', value: session },
                { display_name: 'Payer Name', variable_name: 'payer_name', value: customPayerName },
                { display_name: 'Fee Type', variable_name: 'fee_type', value: 'result_checker_fee' }
              ]
            }}
            label={
              isVerifying
                ? 'Verifying Paystack Payment...'
                : `⚡ Pay ₦${finalFeeAmount.toLocaleString()} with Paystack`
            }
            disabled={isVerifying || !paystackLiveConfigured}
            onSuccess={handlePaystackSuccess}
            onClose={() => setIsVerifying(false)}
            onError={(msg) => setVerifyError(msg)}
          />

          <button
            type="button"
            onClick={onClose}
            disabled={isVerifying}
            className="w-full min-h-[44px] py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors disabled:opacity-50"
          >
            Cancel & Return
          </button>
        </div>
      </div>
    </div>
  );
};
