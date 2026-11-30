import React, { useState } from 'react';
import { usePaystackPayment } from 'react-paystack';
import { getPaystackPublicKey, isPaystackLiveConfigured } from '../utils/resultFeeService';

export interface PaystackCheckoutResponse {
  reference: string;
  trans?: string;
  trxref?: string;
  status?: string;
  message?: string;
  [key: string]: any;
}

export interface PaystackCheckoutButtonProps {
  email: string;
  amount: number; // Amount in Kobo (e.g. 100000 = ₦1,000)
  reference: string;
  publicKey?: string;
  currency?: string;
  firstname?: string;
  lastname?: string;
  phone?: string;
  channels?: string[];
  metadata?: {
    custom_fields?: Array<{
      display_name: string;
      variable_name: string;
      value: any;
    }>;
    [key: string]: any;
  };
  label?: string;
  disabled?: boolean;
  className?: string;
  onSuccess: (response: PaystackCheckoutResponse) => void | Promise<void>;
  onClose?: () => void;
  onError?: (errorMessage: string) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PaystackCheckoutButton: React.FC<PaystackCheckoutButtonProps> = ({
  email,
  amount,
  reference,
  publicKey,
  currency = 'NGN',
  firstname,
  lastname,
  phone,
  channels,
  metadata,
  label,
  disabled = false,
  className,
  onSuccess,
  onClose,
  onError
}) => {
  const [inlineError, setInlineError] = useState<string>('');
  const [isOpening, setIsOpening] = useState<boolean>(false);

  const resolvedPublicKey = (publicKey && publicKey.trim()) || getPaystackPublicKey();
  const isKeyConfigured = isPaystackLiveConfigured(resolvedPublicKey);
  const normalizedAmountKobo = Math.round(Number(amount) || 0);
  const trimmedEmail = (email || '').trim();
  const trimmedRef = (reference || '').trim();

  const initializePayment = usePaystackPayment({
    publicKey: resolvedPublicKey,
    email: trimmedEmail,
    amount: normalizedAmountKobo,
    reference: trimmedRef,
    currency,
    firstname,
    lastname,
    phone,
    channels,
    metadata: metadata
      ? {
          custom_fields: metadata.custom_fields || [],
          ...metadata
        }
      : undefined
  });

  const handleInitiateCheckout = () => {
    setInlineError('');

    if (!isKeyConfigured) {
      const msg =
        'Paystack public key is not configured yet (VITE_PAYSTACK_PUBLIC_KEY). Please use bank transfer receipt upload or configure a live/test Paystack key.';
      setInlineError(msg);
      onError?.(msg);
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      const msg = 'Please enter a valid payer email address before launching Paystack checkout.';
      setInlineError(msg);
      onError?.(msg);
      return;
    }

    if (!Number.isFinite(normalizedAmountKobo) || normalizedAmountKobo <= 0) {
      const msg = 'Fee amount in kobo must be greater than zero.';
      setInlineError(msg);
      onError?.(msg);
      return;
    }

    if (!trimmedRef) {
      const msg = 'Missing payment reference ID for Paystack checkout.';
      setInlineError(msg);
      onError?.(msg);
      return;
    }

    setIsOpening(true);
    try {
      initializePayment({
        onSuccess: async (resp: any) => {
          setIsOpening(false);
          const resolvedRef =
            (resp && (resp.reference || resp.trxref)) || trimmedRef;
          await onSuccess({
            ...(resp && typeof resp === 'object' ? resp : {}),
            reference: resolvedRef
          });
        },
        onClose: () => {
          setIsOpening(false);
          onClose?.();
        }
      });
    } catch (err) {
      setIsOpening(false);
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to initialize Paystack checkout modal.';
      setInlineError(msg);
      onError?.(msg);
    }
  };

  const amountNaira = normalizedAmountKobo / 100;
  const defaultLabel = `Pay ₦${amountNaira.toLocaleString()} with Paystack`;

  return (
    <div className="w-full space-y-2">
      <button
        type="button"
        disabled={disabled || isOpening}
        onClick={handleInitiateCheckout}
        className={
          className ||
          'w-full min-h-[48px] py-3.5 px-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed'
        }
      >
        <span>{isOpening ? 'Opening Paystack Checkout...' : label || defaultLabel}</span>
      </button>

      {inlineError && (
        <p className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl break-words">
          {inlineError}
        </p>
      )}
    </div>
  );
};

export default PaystackCheckoutButton;
