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
import { loginSchema, type LoginFormData } from "@/config/schemas";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { Eye, EyeOff, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading, error, clearError } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (error) {
      setErrorMessage(error);
    }
  }, [error]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormData) => {
    setErrorMessage("");
    clearError();
    try {
      const requiresPasswordChange = await login(data);
      if (requiresPasswordChange) {
        router.push('/change-password');
      } else {
        const user = useAuthStore.getState().user;
        if (user?.role === 'ADMIN') {
          router.push('/admin');
        } else if (user?.role === 'INVESTIGATOR') {
          router.push('/investigator');
        } else if (user?.role === 'MLE') {
          router.push('/mle');
        } else if (user?.role === 'OPS') {
          router.push('/platform');
        } else {
          router.push('/');
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid email or password. Please try again.";
      setErrorMessage(message);
    }
  };

  const logoSrc = theme === "light" ? "/LogoWhite.png" : "/LogoDark.png";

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
          <CardTitle className="text-3xl font-semibold tracking-tight text-[var(--text-primary)]">Sign in</CardTitle>
          <CardDescription className="text-[var(--text-secondary)] text-base">
            Enter your credentials to access your account.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit(onSubmit)}>
          <CardContent className="space-y-5 px-8">
            {errorMessage && (
              <div className="flex items-center gap-3 rounded-lg border border-[var(--color-status-error)]/20 bg-[var(--color-status-error)]/10 p-4 text-sm text-[var(--color-status-error)] animate-in fade-in slide-in-from-top-2">
                <AlertCircle className="h-5 w-5 flex-shrink-0" />
                <span className="font-medium">{errorMessage}</span>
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
          </CardContent>
          <CardFooter className="flex flex-col space-y-4 px-8 pb-8 pt-4">
            <Button 
              type="submit" 
              className="w-full h-11 bg-gradient-to-r from-[var(--btn-primary-bg)] to-[#7C6CF0] hover:from-[#7C6CF0] hover:to-[#9183F5] text-white shadow-md transition-all font-medium text-sm rounded-lg" 
              disabled={isLoading}
            >
              {isLoading ? "Authenticating..." : "Sign in"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </>
  );
}