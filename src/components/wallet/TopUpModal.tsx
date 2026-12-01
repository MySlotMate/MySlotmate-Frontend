"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { LuX, LuWallet, LuLoader2 } from "react-icons/lu";
import { useCreateTopupOrder, useVerifyTopupPayment } from "~/hooks/useApi";

// Razorpay types
declare global {
  interface Window {
    Razorpay: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpayResponse) => void;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  close: () => void;
}

interface TopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  currentBalance: number; // in paise
  userName?: string;
  userEmail?: string;
  userPhone?: string;
}

const PRESET_AMOUNTS = [10000, 50000, 100000, 200000]; // in paise (₹100, ₹500, ₹1000, ₹2000)

export default function TopUpModal({
  isOpen,
  onClose,
  userId,
  currentBalance,
  userName,
  userEmail,
  userPhone,
}: TopUpModalProps) {
  const [mounted, setMounted] = useState(false);
  const [amount, setAmount] = useState(50000); // default ₹500
  const [customAmount, setCustomAmount] = useState("");
  const [isCustom, setIsCustom] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const createOrder = useCreateTopupOrder();
  const verifyPayment = useVerifyTopupPayment();

  // Load Razorpay's script only once the modal opens: it is mounted (closed)
  // from the navbar on every signed-in page (CRO report S1).
  useEffect(() => {
    if (!isOpen || document.getElementById("razorpay-script")) return;
    const script = document.createElement("script");
    script.id = "razorpay-script";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.body.appendChild(script);
  }, [isOpen]);

  const formatCurrency = (paise: number) => {
    return `₹${(paise / 100).toLocaleString("en-IN")}`;
  };

  const handlePresetSelect = (preset: number) => {
    setIsCustom(false);
    setAmount(preset);
    setCustomAmount("");
  };

  const handleCustomAmountChange = (value: string) => {
    // Only allow numbers
    const numericValue = value.replace(/[^0-9]/g, "");
    setCustomAmount(numericValue);
    setIsCustom(true);
    if (numericValue) {
      setAmount(parseInt(numericValue) * 100); // Convert rupees to paise
    }
  };

  const handleTopUp = async () => {
    if (amount < 10000) {
      setError("Minimum top-up amount is ₹100");
      return;
    }
    if (amount > 10000000) {
      setError("Maximum top-up amount is ₹1,00,000");
      return;
    }

    setError(null);
    setIsProcessing(true);

    try {
      // Create Razorpay order
      const orderRes = await createOrder.mutateAsync({
        user_id: userId,
        amount_cents: amount,
        idempotency_key: crypto.randomUUID(),
      });

      const orderData = orderRes.data;

      // Open Razorpay Checkout
      const options: RazorpayOptions = {
        key: orderData.key_id,
        amount: orderData.amount_cents,
        currency: orderData.currency ?? "INR",
        name: "Myslotmate",
        description: "Wallet Top-up",
        order_id: orderData.order_id,
        handler: (response: RazorpayResponse) => {
          // Verify payment
          void (async () => {
            try {
              await verifyPayment.mutateAsync({
                user_id: userId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              onClose();
            } catch {
              setError("Payment verification failed. Please contact support.");
            }
            setIsProcessing(false);
          })();
        },
        prefill: {
          name: userName,
          email: userEmail,
          contact: userPhone,
        },
        theme: {
          color: "#A020F0",
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
          },
        },
      };

      const razorpay = new window.Razorpay(options);
      razorpay.open();
    } catch {
      setError("Failed to create order. Please try again.");
      setIsProcessing(false);
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      className="msm-modal fixed inset-0 z-[9999] overflow-y-auto bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="flex min-h-full items-start justify-center p-4 pt-10 sm:pt-20">
        {/* Modal */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-50 w-full max-w-md transform overflow-hidden rounded-2xl bg-[#121426] p-5 text-left align-middle shadow-2xl transition-all sm:p-6"
        >
          {/* Header */}
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#241333]">
                <LuWallet className="h-5 w-5 text-[#D8B4FE]" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Add Money</h2>
                <p className="text-sm text-[#A5A8C3]">
                  Balance: {formatCurrency(currentBalance)}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-[#777B98] transition hover:bg-white/[0.06] hover:text-[#A5A8C3]"
            >
              <LuX className="h-5 w-5" />
            </button>
          </div>

          {/* Preset amounts */}
          <div className="mb-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-2">
              {PRESET_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  onClick={() => handlePresetSelect(preset)}
                  className={`rounded-lg border-2 py-2 text-sm font-semibold transition ${
                    !isCustom && amount === preset
                      ? "border-[#A020F0] bg-[#241333] text-[#D8B4FE]"
                      : "border-white/10 text-white/80 hover:border-white/15"
                  }`}
                >
                  {formatCurrency(preset)}
                </button>
              ))}
            </div>
          </div>

          {/* Custom amount */}
          <div className="mb-4">
            <div className="relative">
              <span className="absolute top-1/2 left-4 -translate-y-1/2 text-lg font-semibold text-[#A5A8C3]">
                ₹
              </span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Enter amount"
                value={customAmount}
                onChange={(e) => handleCustomAmountChange(e.target.value)}
                className={`w-full rounded-lg border-2 py-3 pr-4 pl-10 text-lg font-semibold transition outline-none ${
                  isCustom
                    ? "border-[#A020F0] ring-2 ring-[#A020F0]/20"
                    : "border-white/10 focus:border-[#A020F0]"
                }`}
              />
            </div>
            <p className="mt-1 text-xs text-[#A5A8C3]">
              Min ₹100 • Max ₹1,00,000
            </p>
          </div>

          {/* Error message */}
          {error && (
            <div className="mb-4 rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {/* Amount summary */}
          <div className="mb-4 rounded-lg bg-white/[0.04] px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-[#A5A8C3]">Amount to add</span>
              <span className="text-lg font-bold text-white">
                {formatCurrency(amount)}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-white/10 pt-2">
              <span className="text-sm text-[#A5A8C3]">New balance</span>
              <span className="text-sm font-semibold text-green-300">
                {formatCurrency(currentBalance + amount)}
              </span>
            </div>
          </div>

          {/* Add Money button */}
          <button
            onClick={handleTopUp}
            disabled={isProcessing || amount < 10000}
            className="w-full rounded-xl bg-[#A020F0] py-3.5 text-base font-bold text-white transition hover:bg-[#8A1AD0] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isProcessing ? (
              <span className="flex items-center justify-center gap-2">
                <LuLoader2 className="h-5 w-5 animate-spin" />
                Processing...
              </span>
            ) : (
              `Add ${formatCurrency(amount)}`
            )}
          </button>

          {/* Secure payment note */}
          <p className="mt-4 text-center text-xs text-[#777B98]">
            Secure payment via Razorpay • 100% Safe
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
