"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FiArrowRight, FiLock, FiMail, FiPhone } from "react-icons/fi";
import { sendAddContactOTP, verifyAddContactOTP } from "~/lib/api";
import { getStoredUserId } from "~/lib/auth-storage";
import { queryKeys } from "~/hooks/useApi";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Adds a second way to log in to the signed-in account — an email to a phone
 * account, or a phone to an email/Google one — saved only once the code sent
 * to it is entered. Used after login (optional, skippable) and on the profile.
 * An email or phone already on another account is refused by the server with
 * a message to log in with it instead; nothing is merged.
 */
export default function AddContactForm({
  kind,
  onDone,
  onSkip,
  skipLabel = "Skip for now",
}: {
  kind: "email" | "phone";
  /** Called once the email/phone is saved on the account. */
  onDone?: () => void;
  /** Shows a skip link when given. */
  onSkip?: () => void;
  skipLabel?: string;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const isEmail = kind === "email";
  const clean = isEmail
    ? value.trim().toLowerCase()
    : `+91${value.replace(/\D/g, "")}`;
  const valid = isEmail
    ? EMAIL_RE.test(clean)
    : value.replace(/\D/g, "").length === 10;

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!valid) return;
    setLoading(true);
    setError(null);
    try {
      const res = await sendAddContactOTP(kind, clean);
      setSessionId(res.data.session_id);
      setOtp("");
      setCountdown(60);
      toast.success(
        isEmail ? "We emailed you a 6-digit code" : "We texted you a code",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the code");
    } finally {
      setLoading(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId || otp.length < 4) return;
    setLoading(true);
    setError(null);
    try {
      await verifyAddContactOTP(kind, clean, sessionId, otp);
      const uid = getStoredUserId();
      if (uid) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.userProfile(uid),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.myProfile(uid),
        });
      }
      toast.success(
        isEmail
          ? "Email added. You can log in with it too."
          : "Phone added. You can log in with it too.",
      );
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Incorrect code");
    } finally {
      setLoading(false);
    }
  };

  const INPUT =
    "w-full rounded-xl border border-white/10 bg-[#080914] py-3 pr-4 text-sm text-white placeholder-[#777B98] transition outline-none focus:border-[#A020F0] focus:ring-2 focus:ring-[#A020F0]/25";
  const PRIMARY =
    "flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#7B2FFF] to-[#A020F0] py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-none disabled:bg-white/10 disabled:text-white/40";
  const Icon = isEmail ? FiMail : FiPhone;

  return (
    <div className="space-y-3">
      {!sessionId ? (
        <form onSubmit={send} className="space-y-3">
          <div className="relative">
            <div className="pointer-events-none absolute top-1/2 left-3.5 flex -translate-y-1/2 items-center gap-1.5">
              <Icon className="h-4 w-4 text-[#777B98]" />
              {!isEmail && (
                <>
                  <span className="text-sm font-semibold text-[#A5A8C3]">
                    +91
                  </span>
                  <div className="h-4 w-px bg-white/15" />
                </>
              )}
            </div>
            <input
              type={isEmail ? "email" : "tel"}
              autoComplete={isEmail ? "email" : "tel-national"}
              aria-label={isEmail ? "Email" : "Phone number"}
              value={value}
              onChange={(e) =>
                setValue(
                  isEmail
                    ? e.target.value
                    : e.target.value.replace(/\D/g, "").slice(0, 10),
                )
              }
              placeholder={isEmail ? "you@example.com" : "98765 43210"}
              className={`${INPUT} ${isEmail ? "pl-10" : "pl-[78px]"}`}
            />
          </div>
          <button
            type="submit"
            disabled={!valid || loading}
            className={PRIMARY}
          >
            {loading ? "Sending code..." : "Send code"}
            {!loading && <FiArrowRight className="h-4 w-4" />}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-3">
          <p className="text-xs text-[#A5A8C3]">
            Code sent to{" "}
            <span className="text-white">
              {isEmail ? clean : `+91 ${value}`}
            </span>{" "}
            <button
              type="button"
              onClick={() => {
                setSessionId(null);
                setError(null);
              }}
              className="font-semibold text-[#D8B4FE] hover:underline"
            >
              Change
            </button>
          </p>
          <div className="relative">
            <FiLock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#777B98]" />
            <input
              inputMode="numeric"
              aria-label="Verification code"
              value={otp}
              onChange={(e) =>
                setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder={isEmail ? "000000" : "0000 or 000000"}
              className={`${INPUT} pl-10 text-center font-semibold tracking-[0.5em]`}
            />
          </div>
          <div className="text-xs text-[#777B98]">
            {countdown > 0 ? (
              <span>Resend code in {countdown}s</span>
            ) : (
              <button
                type="button"
                onClick={() => void send()}
                className="font-semibold text-[#D8B4FE] hover:underline"
              >
                Resend code
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={otp.length < 4 || loading}
            className={PRIMARY}
          >
            {loading ? "Verifying..." : "Verify and add"}
          </button>
        </form>
      )}
      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}
      {onSkip && (
        <button
          type="button"
          onClick={onSkip}
          className="w-full text-center text-xs font-semibold text-[#A5A8C3] hover:text-white"
        >
          {skipLabel}
        </button>
      )}
    </div>
  );
}
