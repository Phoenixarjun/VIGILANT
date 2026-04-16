"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import { useTheme } from "next-themes";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerSchema, roleOptions, type RegisterFormData } from "@/config/schemas";
import { useAuthStore } from "@/store/useAuthStore";
import { Eye, EyeOff, AlertCircle, CheckCircle2 } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const { register: registerUser, isLoading, clearError } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterFormData) => {
    setAuthError(null);
    clearError();
    try {
      await registerUser({
        email: data.email,
        password: data.password,
        role: data.role,
      });
      setSuccess(true);
      setTimeout(() => {
        router.push("/login");
      }, 2000);
    } catch {
      setAuthError("Registration failed. Please try again.");
    }
  };

  const logoSrc = theme === "light" ? "/LogoWhite.png" : "/LogoDark.png";

  if (success) {
    return (
      <Card className="w-full max-w-md border border-[var(--border)] bg-[var(--bg-card)]/80 backdrop-blur-xl shadow-2xl shadow-indigo-500/5 dark:shadow-black/40">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <CheckCircle2 className="h-16 w-16 text-[var(--color-status-success)] mb-6 animate-in zoom-in duration-300" />
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">Account verified.</h2>
          <p className="mt-3 text-center text-sm text-[var(--text-tertiary)]">
            Initiating secure session redirect...
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {mounted && (
        <div className="flex justify-center mb-6 lg:hidden">
          <div className="relative h-10 w-40">
            <Image
              src={logoSrc}
              alt="VIGILANT"
              fill
              className="object-contain"
              priority
            />
          </div>
        </div>
      )}
      <Card className="w-full border border-[var(--border)] bg-[var(--bg-surface)] backdrop-blur-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.2)]">
        <CardHeader className="space-y-2 pb-6 pt-8 px-8 flex flex-col items-center text-center">
          {mounted && (
            <div className="relative h-8 w-32 mb-4 hidden lg:block mx-auto">
              <Image
                src={logoSrc}
                alt="VIGILANT"
                fill
                className="object-contain object-center"
                priority
              />
            </div>
          )}
          <CardTitle className="text-3xl font-semibold tracking-tight text-[var(--text-primary)]">Provision Internal User</CardTitle>
          <CardDescription className="text-[var(--text-secondary)] text-base">
            Create a new role-based access account for VIGILANT staff.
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
              <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Corporate Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="name@company.com"
                className="h-11 bg-[var(--bg-main)] border-[var(--border)] focus-visible:ring-[var(--color-brand-accent)] transition-all"
                {...register("email")}
              />
              {errors.email && (
                <p className="text-sm font-medium text-[var(--color-status-error)] animate-in fade-in">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-2.5 text-left">
              <Label htmlFor="role" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Authorization Role</Label>
              <select
                id="role"
                className="flex h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg-main)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)] transition-all"
                {...register("role")}
              >
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.role && (
                <p className="text-sm font-medium text-[var(--color-status-error)] animate-in fade-in">
                  {errors.role.message}
                </p>
              )}
            </div>

            <div className="space-y-2.5 text-left">
              <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Secure Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  className="h-11 bg-[var(--bg-main)] border-[var(--border)] focus-visible:ring-[var(--color-brand-accent)] pr-10 transition-all font-mono"
                  {...register("password")}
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
              {errors.password && (
                <p className="text-sm font-medium text-[var(--color-status-error)] animate-in fade-in">
                  {errors.password.message}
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
              {isLoading ? "Provisioning..." : "Provision Account"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </>
  );
}