"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import { useTheme } from "next-themes";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePasswordSchema, type ChangePasswordFormData } from "@/config/schemas";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { Eye, EyeOff, AlertCircle, CheckCircle2, Lock } from "lucide-react";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { updatePassword, isLoading, error, clearError } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const { theme } = useTheme();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
  });

  const onSubmit = async (data: ChangePasswordFormData) => {
    setAuthError(null);
    clearError();
    try {
      await updatePassword(data.newPassword);
      setSuccess(true);
      setTimeout(() => {
        router.push('/');
      }, 1500);
    } catch {
      setAuthError("Failed to update password. Please try again.");
    }
  };

  const logoSrc = theme === "light" ? "/LogoWhite.png" : "/LogoDark.png";

  if (success) {
    return (
      <Card className="w-full max-w-md border border-[var(--border)] bg-[var(--bg-card)]/80 backdrop-blur-xl shadow-2xl shadow-indigo-500/5 dark:shadow-black/40">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <CheckCircle2 className="h-16 w-16 text-green-500 mb-6 animate-in zoom-in duration-300" />
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">Password Updated</h2>
          <p className="mt-3 text-center text-sm text-[var(--text-tertiary)]">
            Redirecting to dashboard...
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="flex justify-center mb-6 lg:hidden">
        <div className="relative h-10 w-40">
          <Image src={logoSrc || "/LogoDark.png"} alt="VIGILANT" fill className="object-contain" priority />
        </div>
      </div>
      <Card className="w-full border border-[var(--border)] bg-[var(--bg-surface)] backdrop-blur-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.2)]">
        <CardHeader className="space-y-2 pb-6 pt-8 px-8 flex flex-col items-center text-center">
          <div className="relative h-8 w-32 mb-4 hidden lg:block mx-auto">
            <Image src={logoSrc || "/LogoDark.png"} alt="VIGILANT" fill className="object-contain object-center" priority />
          </div>
          <CardTitle className="text-3xl font-semibold tracking-tight text-[var(--text-primary)]">Update Required</CardTitle>
          <CardDescription className="text-[var(--text-secondary)] text-base">
            For security purposes, you must change your default provisioning password before accessing VIGILANT.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit(onSubmit)}>
          <CardContent className="space-y-5 px-8">
            {authError && (
              <div className="flex items-center gap-3 rounded-lg border border-[var(--color-status-error)]/20 bg-[var(--color-status-error)]/10 p-4 text-sm text-[var(--color-status-error)] animate-in fade-in slide-in-from-top-2">
                <AlertCircle className="h-5 w-5 flex-shrink-0" />
                <span className="font-medium">{authError}</span>
              </div>
            )}
            
            <div className="space-y-2.5 text-left">
              <Label htmlFor="newPassword" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">New Password</Label>
              <div className="relative">
                <Input
                  id="newPassword"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  className="h-11 bg-[var(--bg-main)] border-[var(--border)] focus-visible:ring-[var(--color-brand-accent)] pr-10 transition-all font-mono"
                  {...register("newPassword")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.newPassword && (
                <p className="text-sm font-medium text-[var(--color-status-error)] animate-in fade-in">
                  {errors.newPassword.message}
                </p>
              )}
            </div>

            <div className="space-y-2.5 text-left">
              <Label htmlFor="confirmPassword" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Confirm Password</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="••••••••"
                  className="h-11 bg-[var(--bg-main)] border-[var(--border)] focus-visible:ring-[var(--color-brand-accent)] pr-10 transition-all font-mono"
                  {...register("confirmPassword")}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="text-sm font-medium text-[var(--color-status-error)] animate-in fade-in">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>
          </CardContent>

          <CardFooter className="flex flex-col space-y-4 px-8 pb-8 pt-4">
            <Button 
              type="submit" 
              className="w-full h-11 bg-gradient-to-r from-[var(--btn-primary-bg)] to-[#7C6CF0] hover:from-[#7C6CF0] hover:to-[#9183F5] text-white shadow-md transition-all font-medium text-sm rounded-lg" 
              disabled={isLoading}
            >
              {isLoading ? "Updating..." : "Update Password"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </>
  );
}