"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { cn } from "@/lib/utils";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

const resetSchema = z
  .object({
    newPassword: z.string().min(8, "Password must be at least 8 characters."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type ResetFormData = z.infer<typeof resetSchema>;

function ResetForm() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const token = searchParams.get("token") ?? "";
  const email = searchParams.get("email") ?? "";

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetFormData>({
    resolver: zodResolver(resetSchema),
  });

  useEffect(() => {
    if (!token || !email) {
      setServerError("Invalid or missing reset link. Please request a new one.");
    }
  }, [token, email]);

  async function onSubmit(data: ResetFormData) {
    setIsSubmitting(true);
    setServerError(null);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, email, newPassword: data.newPassword }),
      });

      const body = await res.json().catch(() => ({}));

      if (!res.ok) {
        setServerError(body?.error?.message ?? "Could not reset password. The link may have expired.");
        return;
      }

      setIsSuccess(true);
      setTimeout(() => router.push("/dashboard"), 2000);
    } catch {
      setServerError("Network error. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-white">Set new password</h1>
        <p className="mt-2 text-sm text-ocean-200/60">Choose a password at least 8 characters long.</p>
      </div>

      <AnimatePresence mode="wait">
        {isSuccess ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center"
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="mb-2 text-lg font-medium text-white">Password updated</h3>
            <p className="text-sm text-emerald-200/70">Redirecting you to the dashboard&hellip;</p>
          </motion.div>
        ) : (
          <motion.form
            key="form"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="space-y-5"
          >
            {serverError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                {serverError}
              </div>
            )}

            <div>
              <div className="relative">
                <input
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  {...register("newPassword")}
                  placeholder=" "
                  disabled={!token || !email}
                  className={cn(
                    "peer w-full rounded-xl border bg-white/5 px-4 pb-2.5 pt-6 text-sm text-white outline-none transition-all focus:ring-1 disabled:opacity-50",
                    errors.newPassword
                      ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500"
                      : "border-white/10 focus:border-sky-400 focus:ring-sky-400"
                  )}
                />
                <label htmlFor="newPassword" className="pointer-events-none absolute left-4 top-4 z-10 origin-[0] -translate-y-2.5 scale-75 text-white/40 transition-all duration-200 peer-placeholder-shown:translate-y-0 peer-placeholder-shown:scale-100 peer-focus:-translate-y-2.5 peer-focus:scale-75 peer-focus:text-sky-400">
                  New password
                </label>
                {errors.newPassword && <AlertCircle className="absolute right-3 top-4 h-5 w-5 text-rose-400" />}
              </div>
              {errors.newPassword && <p className="mt-1.5 text-xs text-rose-400">{errors.newPassword.message}</p>}
            </div>

            <div>
              <div className="relative">
                <input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  {...register("confirmPassword")}
                  placeholder=" "
                  disabled={!token || !email}
                  className={cn(
                    "peer w-full rounded-xl border bg-white/5 px-4 pb-2.5 pt-6 text-sm text-white outline-none transition-all focus:ring-1 disabled:opacity-50",
                    errors.confirmPassword
                      ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500"
                      : "border-white/10 focus:border-sky-400 focus:ring-sky-400"
                  )}
                />
                <label htmlFor="confirmPassword" className="pointer-events-none absolute left-4 top-4 z-10 origin-[0] -translate-y-2.5 scale-75 text-white/40 transition-all duration-200 peer-placeholder-shown:translate-y-0 peer-placeholder-shown:scale-100 peer-focus:-translate-y-2.5 peer-focus:scale-75 peer-focus:text-sky-400">
                  Confirm password
                </label>
                {errors.confirmPassword && <AlertCircle className="absolute right-3 top-4 h-5 w-5 text-rose-400" />}
              </div>
              {errors.confirmPassword && <p className="mt-1.5 text-xs text-rose-400">{errors.confirmPassword.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !token || !email}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-gray-900 transition hover:bg-sky-50 disabled:opacity-70"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Updating&hellip;
                </>
              ) : (
                "Set new password"
              )}
            </button>

            <p className="mt-6 text-center text-sm text-white/40">
              <Link href="/login" className="font-semibold text-white hover:text-sky-300">
                Back to sign in
              </Link>
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell>
      {/* `useSearchParams()` opts the subtree into client-side rendering. During
          `next build` the page is prerendered, and without a Suspense boundary
          Next.js aborts the build with "Error occurred prerendering page
          /reset-password". The boundary is what makes prerendering legal; the
          form itself is unchanged. */}
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-16 text-sm text-white/50">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
          </div>
        }
      >
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
