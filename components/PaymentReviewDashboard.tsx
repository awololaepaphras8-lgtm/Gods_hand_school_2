import React, { useState } from 'react';
import { FeePayment, PaymentStatus, StudentAccount, GradeLevel } from '../types';
import { exportSinglePaymentReceiptPDF } from '../utils/exportService';
import { FormattedChatText } from './FormattedChatText';
import { AutoExpandChatTextarea } from './AutoExpandChatTextarea';
import { normalizeChatMessage } from '../utils/chatFormatting';

interface PaymentReviewDashboardProps {
  payments: FeePayment[];
  students: StudentAccount[];
  onConfirmPayment: (paymentId: string, adminNote?: string, amountPaid?: number, amountRemaining?: number) => void;
  onDeclinePayment: (paymentId: string, reason: string) => void;
  onConfirmAllPending: () => void;
  onAddChatMessage: (paymentId: string, message: string, sender: 'admin' | 'student') => void;
  onRecordDirectPayment?: (payment: FeePayment) => void;
  fees?: { [grade: string]: number };
}

export const PaymentReviewDashboard: React.FC<PaymentReviewDashboardProps> = ({
  payments,
  students,
  onConfirmPayment,
  onDeclinePayment,
  onConfirmAllPending,
  onAddChatMessage,
  onRecordDirectPayment,
  fees = {}
}) => {
  const [activeFilter, setActiveFilter] = useState<'all' | 'pending' | 'confirmed' | 'declined'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReceiptImage, setSelectedReceiptImage] = useState<{ url: string; title: string; ref: string } | null>(null);
  const [chatInputs, setChatInputs] = useState<{ [paymentId: string]: string }>({});
  const [declinePromptId, setDeclinePromptId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [actionSuccessMsg, setActionSuccessMsg] = useState('');

  // Admin Direct Payment Entry Modal State
  const [showDirectModal, setShowDirectModal] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '');
  const [inputTotalExpected, setInputTotalExpected] = useState<number>(30000);
  const [inputAmountPaid, setInputAmountPaid] = useState<number>(30000);
  const [inputAmountRemaining, setInputAmountRemaining] = useState<number>(0);
  const [inputPaymentType, setInputPaymentType] = useState<'full' | 'installment_1' | 'installment_2' | 'result_fee'>('full');
  const [inputTerm, setInputTerm] = useState('First Term');
  const [inputPaymentMethod, setInputPaymentMethod] = useState('Cash at Bursary Desk');
  const [inputTransactionRef, setInputTransactionRef] = useState('');
  const [inputAdminNote, setInputAdminNote] = useState('');

  // Pending Review Confirmation Modal with Amount Adjustments
  const [inspectConfirmPayment, setInspectConfirmPayment] = useState<FeePayment | null>(null);
  const [reviewPaidInput, setReviewPaidInput] = useState<number>(0);
  const [reviewRemainingInput, setReviewRemainingInput] = useState<number>(0);
  const [reviewNoteInput, setReviewNoteInput] = useState<string>('');

  // Quick stats
  const pendingPayments = payments.filter(p => p.status === 'pending');
  const confirmedPayments = payments.filter(p => p.status === 'confirmed' || p.status === 'paid' || (!p.status));
  const declinedPayments = payments.filter(p => p.status === 'declined');

  const totalPendingAmount = pendingPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalConfirmedAmount = confirmedPayments.reduce((sum, p) => sum + p.amount, 0);

  // Filtered list
  const filteredPayments = payments.filter(p => {
    // Status filter
    if (activeFilter === 'pending' && p.status !== 'pending') return false;
    if (activeFilter === 'confirmed' && p.status !== 'confirmed' && p.status !== 'paid' && p.status) return false;
    if (activeFilter === 'declined' && p.status !== 'declined') return false;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = p.studentName.toLowerCase().includes(q);
      const matchPayer = (p.payerName || '').toLowerCase().includes(q);
      const matchRef = (p.transactionRef || '').toLowerCase().includes(q) || p.id.toLowerCase().includes(q);
      const matchGrade = p.grade.toLowerCase().includes(q);
      const matchBank = (p.bankName || '').toLowerCase().includes(q);
      return matchName || matchPayer || matchRef || matchGrade || matchBank;
    }
    return true;
  });

  const handleSendMessage = (paymentId: string) => {
    const text = normalizeChatMessage(chatInputs[paymentId] || '');
    if (!text) return;
    onAddChatMessage(paymentId, text, 'admin');
    setChatInputs(prev => ({ ...prev, [paymentId]: '' }));
    showNotification('Message sent to student chat!');
  };

  const handleConfirmSingle = (paymentId: string, note?: string, paid?: number, remaining?: number) => {
    onConfirmPayment(paymentId, note, paid, remaining);
    showNotification('Payment verified & confirmed! Student account credited & receipt issued.');
  };

  const handleOpenDirectModal = () => {
    const firstStudent = students[0];
    const initialExpected = firstStudent ? (fees[firstStudent.grade] || 30000) : 30000;
    setSelectedStudentId(firstStudent?.id || '');
    setInputTotalExpected(initialExpected);
    setInputAmountPaid(initialExpected);
    setInputAmountRemaining(0);
    setInputPaymentType('full');
    setInputTerm('First Term');
    setInputPaymentMethod('Cash at Bursary Desk');
    setInputTransactionRef(`BUR-${Date.now().toString().slice(-5)}`);
    setInputAdminNote('');
    setShowDirectModal(true);
  };

  const handleSelectStudent = (sId: string) => {
    setSelectedStudentId(sId);
    const stu = students.find(s => s.id === sId);
    if (stu) {
      const exp = fees[stu.grade] || 30000;
      setInputTotalExpected(exp);
      setInputAmountPaid(exp);
      setInputAmountRemaining(0);
    }
  };

  const handleAmountPaidChange = (val: number) => {
    setInputAmountPaid(val);
    const rem = Math.max(0, inputTotalExpected - val);
    setInputAmountRemaining(rem);
  };

  const handleSubmitDirectPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find(s => s.id === selectedStudentId);
    if (!stu) {
      alert('Please select a student.');
      return;
    }

    const receiptId = `GHS-REC-${Date.now().toString().slice(-6)}`;
    const newPayment: FeePayment = {
      id: receiptId,
      studentId: stu.id,
      studentName: stu.name,
      grade: stu.grade,
      amount: Number(inputAmountPaid),
      amountPaid: Number(inputAmountPaid),
      amountRemaining: Number(inputAmountRemaining),
      totalExpected: Number(inputTotalExpected),
      term: inputTerm,
      session: '2025/2026',
      receiptNumber: receiptId,
      type: inputPaymentType,
      date: new Date().toISOString(),
      status: 'confirmed',
      payerName: stu.name,
      bankName: inputPaymentMethod,
      transactionRef: inputTransactionRef || `DIR-PAY-${Date.now().toString().slice(-4)}`,
      adminNote: inputAdminNote || `Official Bursary Confirmed Receipt • Amount Paid: ₦${inputAmountPaid.toLocaleString()} • Balance Remaining: ₦${inputAmountRemaining.toLocaleString()}`,
      reviewedBy: 'School Administrator / Bursar',
      reviewedAt: new Date().toISOString()
    };

    if (onRecordDirectPayment) {
      onRecordDirectPayment(newPayment);
    }

    // Automatically generate and download the official receipt PDF immediately
    exportSinglePaymentReceiptPDF(newPayment, stu);

    setShowDirectModal(false);
    showNotification(`Payment confirmed for ${stu.name}! Official receipt (${receiptId}) automatically generated.`);
  };

  const handleOpenInspectConfirm = (payment: FeePayment) => {
    setInspectConfirmPayment(payment);
    const expected = payment.totalExpected || (fees[payment.grade] || payment.amount);
    setReviewPaidInput(payment.amount);
    setReviewRemainingInput(payment.amountRemaining !== undefined ? payment.amountRemaining : Math.max(0, expected - payment.amount));
    setReviewNoteInput(payment.adminNote || 'Payment confirmed and verified by school administration.');
  };

  const handleConfirmInspectSubmit = () => {
    if (!inspectConfirmPayment) return;
    handleConfirmSingle(
      inspectConfirmPayment.id,
      reviewNoteInput,
      Number(reviewPaidInput),
      Number(reviewRemainingInput)
    );

    // Auto-download receipt
    const matchStudent = students.find(s => s.id === inspectConfirmPayment.studentId || s.name.toLowerCase() === inspectConfirmPayment.studentName.toLowerCase());
    const updatedPayment: FeePayment = {
      ...inspectConfirmPayment,
      amount: Number(reviewPaidInput),
      amountPaid: Number(reviewPaidInput),
      amountRemaining: Number(reviewRemainingInput),
      status: 'confirmed',
      reviewedAt: new Date().toISOString()
    };
    exportSinglePaymentReceiptPDF(updatedPayment, matchStudent);

    setInspectConfirmPayment(null);
  };

  const handleDeclineSubmit = (paymentId: string) => {
    if (!declineReason.trim()) {
      alert('Please enter a reason for declining this payment receipt.');
      return;
    }
    onDeclinePayment(paymentId, declineReason);
    setDeclinePromptId(null);
    setDeclineReason('');
    showNotification('Payment declined. Feedback sent to student portal.');
  };

  const handleConfirmAll = () => {
    if (pendingPayments.length === 0) {
      alert('No pending payment receipts to confirm.');
      return;
    }
    const confirmed = window.confirm(
      `Are you sure you want to verify and confirm ALL ${pendingPayments.length} pending payments (total ₦${totalPendingAmount.toLocaleString()}) for all students?`
    );
    if (confirmed) {
      onConfirmAllPending();
      showNotification(`All ${pendingPayments.length} pending payments have been confirmed for all students!`);
    }
  };

  const showNotification = (msg: string) => {
    setActionSuccessMsg(msg);
    setTimeout(() => {
      setActionSuccessMsg('');
    }, 4000);
  };

  return (
    <div className="space-y-6 sm:space-y-8 w-full max-w-full animate-in fade-in duration-300">
      {/* Header Banner & Stats */}
      <div className="bg-gradient-to-r from-blue-900 via-blue-950 to-indigo-950 text-white p-4 sm:p-10 rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl border-2 border-yellow-400/30">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-3 py-1 bg-yellow-400 text-blue-900 font-black text-[10px] uppercase rounded-full tracking-wider">
                Bursary & Accounts
              </span>
              <span className="text-blue-300 text-xs font-bold break-words whitespace-normal">
                Wire & Cable, Apata, Ibadan
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black font-serif text-white break-words whitespace-normal">
              Payment Receipts Review Desk
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-xl leading-relaxed break-words whitespace-normal">
              Review student fee receipts, bank transfer confirmations, and exchange notes before validating student balances and gate entry passes.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-3 w-full lg:w-auto">
            <button
              type="button"
              onClick={handleOpenDirectModal}
              className="w-full sm:w-auto min-h-[44px] px-5 py-3.5 bg-yellow-400 text-blue-950 hover:bg-yellow-300 rounded-2xl font-black text-xs uppercase tracking-wider shadow-xl transition-all flex items-center justify-center gap-2 border-2 border-yellow-200 active:scale-95 shrink-0"
            >
              <span>💳</span>
              <span className="break-words whitespace-normal">Input Payment & Issue Receipt</span>
            </button>

            <button
              type="button"
              onClick={handleConfirmAll}
              disabled={pendingPayments.length === 0}
              className={`w-full sm:w-auto min-h-[44px] px-5 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider shadow-xl transition-all flex items-center justify-center gap-2 ${
                pendingPayments.length > 0
                  ? 'bg-white/10 text-white hover:bg-white/20 border border-white/20 active:scale-95'
                  : 'bg-slate-700 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span>⚡</span>
              <span className="break-words whitespace-normal">Confirm All Pending ({pendingPayments.length})</span>
            </button>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6 sm:mt-8 pt-6 sm:pt-8 border-t border-white/10">
          <div className="bg-white/5 backdrop-blur-md p-4 rounded-2xl border border-white/10">
            <p className="text-[10px] font-black uppercase tracking-wider text-yellow-300">Pending Review</p>
            <p className="text-2xl font-black text-white mt-1">{pendingPayments.length}</p>
            <p className="text-xs text-yellow-400 font-bold mt-0.5 break-all">₦{totalPendingAmount.toLocaleString()}</p>
          </div>

          <div className="bg-white/5 backdrop-blur-md p-4 rounded-2xl border border-white/10">
            <p className="text-[10px] font-black uppercase tracking-wider text-green-300">Confirmed / Paid</p>
            <p className="text-2xl font-black text-white mt-1">{confirmedPayments.length}</p>
            <p className="text-xs text-green-400 font-bold mt-0.5 break-all">₦{totalConfirmedAmount.toLocaleString()}</p>
          </div>

          <div className="bg-white/5 backdrop-blur-md p-4 rounded-2xl border border-white/10">
            <p className="text-[10px] font-black uppercase tracking-wider text-red-300">Declined / Returned</p>
            <p className="text-2xl font-black text-white mt-1">{declinedPayments.length}</p>
            <p className="text-xs text-slate-300 font-bold mt-0.5">Action required</p>
          </div>

          <div className="bg-white/5 backdrop-blur-md p-4 rounded-2xl border border-white/10">
            <p className="text-[10px] font-black uppercase tracking-wider text-blue-200">Total Submissions</p>
            <p className="text-2xl font-black text-white mt-1">{payments.length}</p>
            <p className="text-xs text-blue-300 font-bold mt-0.5">Across all classes</p>
          </div>
        </div>
      </div>

      {/* Action Notification */}
      {actionSuccessMsg && (
        <div className="p-4 bg-green-100 border-2 border-green-300 text-green-900 rounded-2xl font-black text-xs uppercase tracking-wider flex flex-wrap items-center justify-between gap-2 animate-in fade-in duration-200">
          <span className="break-words whitespace-normal flex-1">✓ {actionSuccessMsg}</span>
          <button
            type="button"
            onClick={() => setActionSuccessMsg('')}
            className="min-w-[44px] min-h-[44px] rounded-xl text-green-700 hover:text-green-900 hover:bg-green-200 flex items-center justify-center shrink-0"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4 bg-white p-4 rounded-3xl shadow-sm border border-slate-100">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveFilter('pending')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
              activeFilter === 'pending'
                ? 'bg-blue-900 text-yellow-400 shadow-md'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>⏳ Pending Review</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] ${
              activeFilter === 'pending' ? 'bg-yellow-400 text-blue-900' : 'bg-amber-100 text-amber-800'
            }`}>
              {pendingPayments.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter('confirmed')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
              activeFilter === 'confirmed'
                ? 'bg-blue-900 text-yellow-400 shadow-md'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>✅ Confirmed</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-200 text-slate-700">
              {confirmedPayments.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter('declined')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
              activeFilter === 'declined'
                ? 'bg-blue-900 text-yellow-400 shadow-md'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>❌ Declined</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-200 text-slate-700">
              {declinedPayments.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              activeFilter === 'all'
                ? 'bg-blue-900 text-yellow-400 shadow-md'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            All ({payments.length})
          </button>
        </div>

        {/* Search */}
        <div className="flex items-center gap-2 flex-1 w-full lg:max-w-md min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl focus-within:border-blue-900 focus-within:bg-white transition-all">
          <span className="text-slate-400 text-sm shrink-0" aria-hidden="true">🔍</span>
          <input
            type="text"
            placeholder="Search by student, payer, bank, or ref ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[40px] py-2 bg-transparent font-bold text-xs sm:text-sm outline-none text-blue-900"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-w-[36px] min-h-[36px] rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 text-xs font-bold flex items-center justify-center shrink-0"
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Receipts Review Feed */}
      {filteredPayments.length === 0 ? (
        <div className="bg-white rounded-3xl p-16 text-center border-2 border-dashed border-slate-200">
          <div className="text-5xl mb-4">📭</div>
          <h3 className="text-xl font-black text-blue-900 font-serif">No Payment Receipts Found</h3>
          <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-1">
            {activeFilter === 'pending'
              ? 'All submitted receipts have been reviewed and confirmed!'
              : 'No receipts match the current search or filter criteria.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredPayments.map((payment) => {
            const isPending = payment.status === 'pending';
            const isConfirmed = payment.status === 'confirmed' || payment.status === 'paid' || (!payment.status);
            const isDeclined = payment.status === 'declined';
            const matchingStudent = students.find(s => s.id === payment.studentId || s.name.toLowerCase() === payment.studentName.toLowerCase());

            return (
              <div
                key={payment.id}
                className={`bg-white rounded-3xl p-4 sm:p-8 border-2 shadow-sm transition-all ${
                  isPending
                    ? 'border-amber-300 bg-amber-50/20 hover:border-amber-400 hover:shadow-md'
                    : isConfirmed
                    ? 'border-green-200 hover:border-green-300'
                    : 'border-red-200 bg-red-50/10'
                }`}
              >
                <div className="flex flex-col lg:flex-row justify-between items-start gap-6">
                  {/* Left: Student & Transaction Info */}
                  <div className="space-y-4 flex-1 min-w-0 w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-black text-slate-500 uppercase bg-slate-100 px-2.5 py-1 rounded-lg break-all">
                        {payment.id}
                      </span>
                      <span className="text-xs font-black uppercase bg-blue-900 text-yellow-400 px-3 py-1 rounded-full">
                        {payment.grade}
                      </span>
                      {isPending && (
                        <span className="px-3 py-1 bg-amber-400 text-blue-900 font-black text-[10px] uppercase rounded-full animate-pulse inline-flex items-center gap-1">
                          <span>⏳</span>
                          <span>Pending Admin Review</span>
                        </span>
                      )}
                      {isConfirmed && (
                        <span className="px-3 py-1 bg-green-100 text-green-800 font-black text-[10px] uppercase rounded-full inline-flex items-center gap-1">
                          <span>✅</span>
                          <span>Confirmed & Cleared</span>
                        </span>
                      )}
                      {isDeclined && (
                        <span className="px-3 py-1 bg-red-100 text-red-800 font-black text-[10px] uppercase rounded-full inline-flex items-center gap-1">
                          <span>❌</span>
                          <span>Declined</span>
                        </span>
                      )}
                      <span className="text-slate-400 text-xs font-bold sm:ml-auto break-words whitespace-normal">
                        {new Date(payment.date).toLocaleString()}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">
                        {payment.studentName}
                      </h4>
                      <p className="text-xs text-slate-500 font-bold mt-0.5 break-words whitespace-normal">
                        Class: {payment.grade} {matchingStudent ? `• Student ID: ${matchingStudent.id}` : ''}
                      </p>
                    </div>

                    {/* Financial Meta Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="min-w-0">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Amount Paid</p>
                        <p className="text-lg font-black text-blue-900 break-all">₦{payment.amount.toLocaleString()}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Payment Purpose</p>
                        <p className="text-xs font-bold text-slate-700 capitalize break-words whitespace-normal">
                          {payment.type === 'full' ? 'Full Session' : payment.type === 'installment_1' ? '1st Installment' : payment.type === 'result_fee' ? 'Result Checker Fee (₦1,000)' : '2nd Installment'}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Payer / Guardian</p>
                        <p className="text-xs font-bold text-slate-700 break-words whitespace-normal">{payment.payerName || 'Not specified'}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Bank / Ref</p>
                        <p className="text-xs font-bold text-slate-700 break-all whitespace-normal">
                          {payment.bankName ? `${payment.bankName} - ` : ''}{payment.transactionRef || 'Direct Transfer'}
                        </p>
                      </div>
                    </div>

                    {/* Student Initial Note */}
                    {payment.studentNote && (
                      <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl text-xs font-medium text-blue-900 break-words whitespace-normal">
                        <span className="font-black uppercase tracking-wider text-[10px] text-blue-600 block mb-0.5">
                          Student / Parent Note:
                        </span>
                        "{payment.studentNote}"
                      </div>
                    )}

                    {/* Decline note if any */}
                    {payment.adminNote && isDeclined && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-900 break-words whitespace-normal">
                        <span className="font-black uppercase tracking-wider text-[10px] text-red-600 block mb-0.5">
                          Reason Declined:
                        </span>
                        "{payment.adminNote}"
                      </div>
                    )}
                  </div>

                  {/* Right: Receipt Image Thumbnail & Verification Action */}
                  <div className="w-full lg:w-72 space-y-3 shrink-0">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest">
                      Payment Proof / Receipt
                    </p>

                    {payment.receiptImage ? (
                      <div className="space-y-2">
                        <div
                          onClick={() => setSelectedReceiptImage({
                            url: payment.receiptImage!,
                            title: `${payment.studentName} - ₦${payment.amount.toLocaleString()}`,
                            ref: payment.transactionRef || payment.id
                          })}
                          className="cursor-pointer overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-100 aspect-video sm:aspect-square max-h-48 flex items-center justify-center shadow-inner hover:border-blue-900 transition-all"
                        >
                          <img
                            src={payment.receiptImage}
                            alt="Bank Payment Receipt"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedReceiptImage({
                            url: payment.receiptImage!,
                            title: `${payment.studentName} - ₦${payment.amount.toLocaleString()}`,
                            ref: payment.transactionRef || payment.id
                          })}
                          className="w-full min-h-[44px] py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-900 font-black text-xs uppercase tracking-wider rounded-xl border border-blue-200 flex items-center justify-center gap-1.5"
                        >
                          <span>🔍</span>
                          <span>Inspect Full Receipt</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-5 bg-slate-100 rounded-2xl border-2 border-dashed border-slate-200 text-center text-slate-400">
                        <span className="text-2xl block mb-1">📄</span>
                        <p className="text-[10px] font-black uppercase">No image uploaded</p>
                        <p className="text-[10px] mt-1 font-mono break-all">{payment.transactionRef || 'Ref: ' + payment.id}</p>
                      </div>
                    )}

                    {/* Action Controls */}
                    <div className="space-y-2">
                      {/* Mandated Feature: Allow Admin to Download Receipt Before Accepting */}
                      <button
                        type="button"
                        onClick={() => {
                          exportSinglePaymentReceiptPDF(payment, matchingStudent);
                          showNotification(`Official receipt voucher for ${payment.studentName} generated & downloaded!`);
                        }}
                        className="w-full min-h-[44px] py-2.5 px-3 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all flex items-center justify-center gap-2 border-2 border-yellow-400 active:scale-95"
                        title="Download official branded PDF receipt / audit voucher for this payment before accepting"
                      >
                        <span>📥</span>
                        <span>Download Receipt (PDF)</span>
                      </button>

                      {payment.receiptImage && (
                        <a
                          href={payment.receiptImage}
                          download={`payment_proof_${payment.studentName.replace(/\s+/g, '_')}_${payment.id}.jpg`}
                          className="w-full min-h-[44px] py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5 border border-slate-200 text-center"
                          title="Save original uploaded bank payment document/image to device"
                        >
                          <span>💾</span>
                          <span>Save Original Upload</span>
                        </a>
                      )}

                      {isPending && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenInspectConfirm(payment)}
                            className="w-full min-h-[44px] py-3 px-3 bg-yellow-400 hover:bg-yellow-300 text-blue-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 border border-yellow-500"
                            title="Verify amount paid and remaining balance before approving"
                          >
                            <span>✍️</span>
                            <span className="break-words whitespace-normal">Input Amount Paid & Remaining →</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmSingle(payment.id)}
                            className="w-full min-h-[44px] py-2.5 px-3 bg-green-600 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-sm hover:bg-green-700 transition-all flex items-center justify-center gap-1.5"
                          >
                            <span>✓</span>
                            <span>Quick Confirm (As Submitted)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeclinePromptId(payment.id)}
                            className="w-full min-h-[44px] py-2.5 px-3 bg-red-50 text-red-600 hover:bg-red-100 font-black text-xs uppercase tracking-wider rounded-xl transition-all border border-red-200"
                          >
                            ✕ Decline / Return
                          </button>
                        </>
                      )}

                      {isConfirmed && (
                        <div className="space-y-2">
                          <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-center">
                            <span className="text-xs font-black text-green-800 uppercase flex items-center justify-center gap-1">
                              <span>✓</span> Cleared for School Entry
                            </span>
                            {payment.reviewedAt && (
                              <p className="text-[10px] text-green-700 font-medium mt-0.5">
                                Verified: {new Date(payment.reviewedAt).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm("Reopen this payment receipt for review?")) {
                                onConfirmPayment(payment.id, "Reopened for re-audit");
                              }
                            }}
                            className="w-full min-h-[44px] py-2 text-slate-500 hover:text-slate-700 font-bold text-xs uppercase rounded-xl hover:bg-slate-50"
                          >
                            Re-open Review
                          </button>
                        </div>
                      )}

                      {isDeclined && (
                        <button
                          type="button"
                          onClick={() => handleConfirmSingle(payment.id, "Payment reconsidered and approved")}
                          className="w-full min-h-[44px] py-3 bg-blue-900 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-md hover:bg-blue-800 transition-all"
                        >
                          Re-approve Payment
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Decline Prompt Modal / Expandable Box */}
                {declinePromptId === payment.id && (
                  <div className="mt-6 p-4 sm:p-5 bg-red-50 border-2 border-red-200 rounded-2xl animate-in fade-in space-y-3">
                    <p className="text-xs font-black text-red-900 uppercase break-words whitespace-normal">
                      Decline Payment Receipt: Please provide a reason to the student
                    </p>
                    <textarea
                      rows={3}
                      value={declineReason}
                      onChange={(e) => setDeclineReason(e.target.value)}
                      placeholder="e.g. Receipt image is too blurry to read transaction reference. Kindly re-upload a clear screenshot or teller."
                      className="w-full p-3 bg-white border border-red-200 rounded-xl font-bold text-xs sm:text-sm text-red-900 outline-none focus:ring-2 focus:ring-red-400"
                    />
                    <div className="flex flex-wrap gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => { setDeclinePromptId(null); setDeclineReason(''); }}
                        className="min-h-[44px] px-4 py-2 bg-slate-200 text-slate-700 font-black text-xs uppercase rounded-xl"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineSubmit(payment.id)}
                        className="min-h-[44px] px-5 py-2 bg-red-600 text-white font-black text-xs uppercase rounded-xl shadow-md hover:bg-red-700"
                      >
                        Submit Decline
                      </button>
                    </div>
                  </div>
                )}

                {/* Chat & Verification Notes Thread */}
                <div className="mt-6 pt-6 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-black text-blue-900 uppercase tracking-wider flex items-center gap-1.5">
                      <span>💬</span>
                      <span>Review Discussion & Verification Notes ({payment.messages?.length || 0})</span>
                    </p>
                    <span className="text-[11px] text-slate-400 font-bold">
                      Visible in Student Portal
                    </span>
                  </div>

                  {/* Message History */}
                  <div className="space-y-2 mb-4 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                    {(!payment.messages || payment.messages.length === 0) ? (
                      <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl border border-slate-100">
                        No messages yet. Send a verification note or question to the student below.
                      </p>
                    ) : (
                      payment.messages.map((msg) => {
                        const isAdmin = msg.sender === 'admin';
                        return (
                          <div
                            key={msg.id}
                            className={`p-3 rounded-2xl text-xs max-w-xl ${
                              isAdmin
                                ? 'bg-blue-900 text-white ml-auto'
                                : 'bg-slate-100 text-slate-800 mr-auto'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                              <span className={`text-[10px] font-black uppercase break-words whitespace-normal ${isAdmin ? 'text-yellow-400' : 'text-blue-900'}`}>
                                {msg.senderName} ({isAdmin ? 'Bursar / Admin' : 'Student / Parent'})
                              </span>
                              <span className={`text-[10px] shrink-0 ${isAdmin ? 'text-blue-200' : 'text-slate-400'}`}>
                                {msg.timestamp}
                              </span>
                            </div>
                            <FormattedChatText
                              text={msg.message}
                              variant={isAdmin ? 'inverted' : 'light'}
                              className="font-medium"
                            />
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Quick Preset Reply Chips */}
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Quick Notes:</span>
                    {[
                      'Bank transfer confirmed. Entry cleared!',
                      'Received 1st installment. Balance due before midterm.',
                      'Receipt image is unclear, please re-upload screenshot.',
                      'Transaction reference not matched yet with bank statement.'
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setChatInputs(prev => ({ ...prev, [payment.id]: preset }))}
                        className="min-h-[44px] px-3 py-2 bg-slate-100 hover:bg-blue-50 hover:text-blue-900 text-slate-600 text-[11px] font-bold rounded-xl transition-all text-left break-words whitespace-normal"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {/* Reply Input */}
                  <div className="space-y-1.5">
                    <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                      <AutoExpandChatTextarea
                        minRows={1}
                        maxHeightPx={200}
                        placeholder="Type a message or verification note to student... (Enter for a new line)"
                        value={chatInputs[payment.id] || ''}
                        onChange={(val) => setChatInputs(prev => ({ ...prev, [payment.id]: val }))}
                        onSend={() => handleSendMessage(payment.id)}
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-900 outline-none focus:bg-white focus:border-blue-900 leading-relaxed"
                      />
                      <button
                        type="button"
                        onClick={() => handleSendMessage(payment.id)}
                        className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-blue-900 text-yellow-400 font-black text-xs uppercase rounded-xl hover:bg-blue-800 shadow-md transition-all shrink-0"
                      >
                        Send
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 font-medium px-1">
                      Press <span className="font-bold text-slate-500">Enter</span> for a new line • Click <span className="font-bold text-slate-500">Send</span> or press <span className="font-bold text-slate-500">Ctrl+Enter</span> to send
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full-Screen Receipt Inspection Modal */}
      {selectedReceiptImage && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 bg-blue-950/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-[2rem] sm:rounded-[2.5rem] p-4 sm:p-8 max-w-2xl w-full shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto flex flex-col">
            <div className="flex justify-between items-start gap-3 border-b border-slate-100 pb-3 shrink-0">
              <div className="min-w-0 flex-1">
                <h3 className="font-black text-blue-900 text-base sm:text-lg font-serif break-words whitespace-normal">
                  {selectedReceiptImage.title}
                </h3>
                <p className="text-xs text-slate-400 font-bold uppercase tracking-wider break-all">
                  Reference: {selectedReceiptImage.ref}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceiptImage(null)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-100 text-slate-600 hover:bg-red-100 hover:text-red-600 font-black text-lg flex items-center justify-center transition-all shrink-0"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-auto rounded-2xl bg-slate-50 border-2 border-slate-100 p-2 flex items-center justify-center min-h-[200px]">
              <img
                src={selectedReceiptImage.url}
                alt="Receipt Inspection"
                className="max-h-[55vh] w-auto object-contain rounded-xl shadow-md"
              />
            </div>

            <div className="flex flex-wrap justify-between items-center gap-3 pt-2 shrink-0">
              <span className="text-[11px] text-slate-400 font-bold uppercase break-words whitespace-normal">
                God's Hand International Model School Bursary Audit
              </span>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs uppercase rounded-xl transition-all"
                >
                  🖨️ Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedReceiptImage(null)}
                  className="flex-1 sm:flex-initial min-h-[44px] px-6 py-2 bg-blue-900 text-yellow-400 font-black text-xs uppercase rounded-xl hover:bg-blue-800 transition-all shadow-md"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: ADMIN DIRECT PAYMENT ENTRY & INSTANT RECEIPT GENERATION */}
      {showDirectModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 bg-blue-950/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-[2rem] sm:rounded-[2.5rem] p-4 sm:p-8 max-w-2xl w-full shadow-2xl space-y-5 border-4 border-yellow-400 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-start gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <span className="w-10 h-10 rounded-xl bg-yellow-400 text-blue-950 flex items-center justify-center text-xl font-black shrink-0">
                  💳
                </span>
                <div className="min-w-0">
                  <h3 className="font-black text-blue-950 text-lg sm:text-xl font-serif break-words whitespace-normal">
                    Record Payment & Generate Official Receipt
                  </h3>
                  <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider break-words whitespace-normal">
                    Instant Bursary Stamping & Automatic Receipt Download
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDirectModal(false)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 font-black flex items-center justify-center shrink-0"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitDirectPayment} className="space-y-4 text-xs font-bold text-left">
              {/* Student Dropdown */}
              <div>
                <label className="block text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                  Select Student / Pupil *
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => handleSelectStudent(e.target.value)}
                  className="w-full min-h-[44px] px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-sm text-blue-950 outline-none focus:border-blue-900 focus:bg-white"
                >
                  {students.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.grade}) — ID: {s.id}
                    </option>
                  ))}
                </select>
              </div>

              {/* Financial Inputs: Total Assessment, Amount Paid, Amount Remaining */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div>
                  <label className="block text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                    Total Term Fee (₦) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={inputTotalExpected}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setInputTotalExpected(val);
                      setInputAmountRemaining(Math.max(0, val - inputAmountPaid));
                    }}
                    className="w-full min-h-[44px] p-2.5 bg-white border border-slate-300 rounded-xl font-mono text-sm font-black text-blue-950 outline-none focus:border-blue-900"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Standard Term Fee</span>
                </div>

                <div>
                  <label className="block text-emerald-800 uppercase tracking-wider text-[10px] mb-1">
                    Amount Paid (₦) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={inputAmountPaid}
                    onChange={(e) => handleAmountPaidChange(Number(e.target.value))}
                    className="w-full min-h-[44px] p-2.5 bg-emerald-50 border-2 border-emerald-400 rounded-xl font-mono text-sm font-black text-emerald-950 outline-none focus:border-emerald-600"
                  />
                  <span className="text-[10px] text-emerald-700 mt-0.5 block font-bold">Received by Bursar</span>
                </div>

                <div>
                  <label className="block text-amber-800 uppercase tracking-wider text-[10px] mb-1">
                    Amount Remain (₦) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={inputAmountRemaining}
                    onChange={(e) => setInputAmountRemaining(Number(e.target.value))}
                    className="w-full min-h-[44px] p-2.5 bg-amber-50 border-2 border-amber-400 rounded-xl font-mono text-sm font-black text-amber-950 outline-none focus:border-amber-600"
                  />
                  <span className="text-[10px] text-amber-700 mt-0.5 block font-bold">
                    {inputAmountRemaining === 0 ? '✓ Fully Cleared (₦0)' : 'Outstanding Balance'}
                  </span>
                </div>
              </div>

              {/* Payment Details: Term, Purpose, Payment Method */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                    Academic Term
                  </label>
                  <select
                    value={inputTerm}
                    onChange={(e) => setInputTerm(e.target.value)}
                    className="w-full min-h-[44px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-950"
                  >
                    <option value="First Term">First Term</option>
                    <option value="Second Term">Second Term</option>
                    <option value="Third Term">Third Term</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                    Payment Purpose
                  </label>
                  <select
                    value={inputPaymentType}
                    onChange={(e) => setInputPaymentType(e.target.value as any)}
                    className="w-full min-h-[44px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-950"
                  >
                    <option value="full">Full Session / Term Fee</option>
                    <option value="installment_1">1st Installment (50%)</option>
                    <option value="installment_2">Final Installment (50%)</option>
                    <option value="result_fee">Terminal Result Clearance (₦1,000)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                    Payment Method
                  </label>
                  <select
                    value={inputPaymentMethod}
                    onChange={(e) => setInputPaymentMethod(e.target.value)}
                    className="w-full min-h-[44px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-950"
                  >
                    <option value="Cash at Bursary Desk">Cash at Bursary Desk</option>
                    <option value="Direct Bank Transfer">Direct Bank Transfer</option>
                    <option value="First Bank of Nigeria Teller">First Bank Teller / Deposit</option>
                    <option value="POS Terminal">POS Card Terminal</option>
                    <option value="Online Gateway">Online Gateway</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                  Bank Reference / Teller Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. FBN-TRX-84920 or Teller No. 104829"
                  value={inputTransactionRef}
                  onChange={(e) => setInputTransactionRef(e.target.value)}
                  className="w-full min-h-[44px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                  Bursary Notes / Remarks
                </label>
                <input
                  type="text"
                  placeholder="e.g. Verified and approved at school cash office"
                  value={inputAdminNote}
                  onChange={(e) => setInputAdminNote(e.target.value)}
                  className="w-full min-h-[44px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-normal"
                />
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowDirectModal(false)}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] px-6 py-3.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-xl transition-all flex items-center justify-center gap-2 border-2 border-yellow-400"
                >
                  <span>✓</span>
                  <span className="break-words whitespace-normal">Confirm Payment & Issue Official Receipt</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: INSPECT & VERIFY AMOUNTS FOR PENDING RECEIPTS */}
      {inspectConfirmPayment && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 bg-blue-950/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-[2rem] sm:rounded-[2.5rem] p-4 sm:p-8 max-w-lg w-full shadow-2xl space-y-4 border-4 border-emerald-500 max-h-[92vh] overflow-y-auto text-left">
            <div className="flex justify-between items-start gap-3 border-b border-slate-100 pb-3">
              <div className="min-w-0 flex-1">
                <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-black text-[10px] uppercase tracking-wider inline-block">
                  Bursary Verification
                </span>
                <h3 className="font-black text-blue-950 text-lg font-serif mt-1 break-words whitespace-normal">
                  Verify & Confirm Payment Receipt
                </h3>
                <p className="text-xs text-slate-500 font-bold break-words whitespace-normal">
                  {inspectConfirmPayment.studentName} ({inspectConfirmPayment.grade})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectConfirmPayment(null)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 font-black flex items-center justify-center shrink-0"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs font-bold">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
                <span className="text-slate-500">Receipt Ref:</span>
                <span className="font-mono text-blue-900 font-black break-all">{inspectConfirmPayment.id}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-emerald-800 uppercase tracking-wider text-[10px] mb-1">
                    Amount Paid (₦) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={reviewPaidInput}
                    onChange={(e) => setReviewPaidInput(Number(e.target.value))}
                    className="w-full min-h-[44px] p-2.5 bg-emerald-50 border-2 border-emerald-400 rounded-xl font-mono text-sm font-black text-emerald-950"
                  />
                </div>

                <div>
                  <label className="block text-amber-800 uppercase tracking-wider text-[10px] mb-1">
                    Amount Remain (₦) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={reviewRemainingInput}
                    onChange={(e) => setReviewRemainingInput(Number(e.target.value))}
                    className="w-full min-h-[44px] p-2.5 bg-amber-50 border-2 border-amber-400 rounded-xl font-mono text-sm font-black text-amber-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                  Admin Verification Note
                </label>
                <input
                  type="text"
                  value={reviewNoteInput}
                  onChange={(e) => setReviewNoteInput(e.target.value)}
                  className="w-full min-h-[44px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm"
                />
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInspectConfirmPayment(null)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmInspectSubmit}
                  className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-green-600 hover:bg-green-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md flex items-center justify-center gap-1.5"
                >
                  <span>✓</span>
                  <span className="break-words whitespace-normal">Confirm & Issue Official Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
