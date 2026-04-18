"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { userService } from "@/features/users/api/user.service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { profileSchema, type ProfileFormData, changePasswordSchema, type ChangePasswordFormData } from "@/config/schemas";
import { toast } from "sonner";
import { AlertCircle, Lock, User as UserIcon } from "lucide-react";

export default function ProfilePage() {
  const { user, initializeAuth } = useAuthStore();
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const {
    register: registerProfile,
    handleSubmit: handleProfileSubmit,
    reset: resetProfile,
    formState: { errors: profileErrors },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      phoneNumber: "",
      avatarUrl: "",
    },
  });

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPassword,
    formState: { errors: passwordErrors },
  } = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
  });

  useEffect(() => {
    if (user) {
      resetProfile({
        firstName: user.firstName,
        lastName: user.lastName,
        phoneNumber: user.phoneNumber || "",
        avatarUrl: user.avatarUrl || "",
      });
    }
  }, [user, resetProfile]);

  const onProfileSubmit = async (data: ProfileFormData) => {
    setIsUpdatingProfile(true);
    try {
      await userService.updateMe(data);
      toast.success("Profile updated successfully");
      await initializeAuth(); // Re-fetch the authenticated user into Zustand
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const onPasswordSubmit = async (data: ChangePasswordFormData) => {
    setIsUpdatingPassword(true);
    try {
      await userService.updateMyPassword({ newPassword: data.newPassword });
      toast.success("Password updated successfully");
      resetPassword();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          My Profile
        </h1>
        <p className="text-[var(--text-secondary)] mt-1">
          Manage your personal information and security settings.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Personal Info Card */}
        <Card className="w-full border border-[var(--border)] bg-[var(--bg-surface)]">
          <CardHeader>
            <div className="flex items-center gap-2 mb-1">
              <UserIcon className="h-5 w-5 text-[var(--color-brand-accent)]" />
              <CardTitle className="text-lg font-semibold text-[var(--text-primary)]">Personal Information</CardTitle>
            </div>
            <CardDescription className="text-[var(--text-secondary)]">
              Update your basic profile details linked to your Employee ID: {user.employeeId}
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleProfileSubmit(onProfileSubmit)}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="firstName" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">First Name</Label>
                <Input
                  id="firstName"
                  {...registerProfile("firstName")}
                  className="bg-[var(--bg-main)] focus-visible:ring-[var(--color-brand-accent)]"
                />
                {profileErrors.firstName && <p className="text-sm font-medium text-[var(--color-status-error)]">{profileErrors.firstName.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="lastName" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Last Name</Label>
                <Input
                  id="lastName"
                  {...registerProfile("lastName")}
                  className="bg-[var(--bg-main)] focus-visible:ring-[var(--color-brand-accent)]"
                />
                {profileErrors.lastName && <p className="text-sm font-medium text-[var(--color-status-error)]">{profileErrors.lastName.message}</p>}
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Email (Read-only)</Label>
                <Input
                  id="email"
                  value={user.email}
                  disabled
                  className="bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phoneNumber" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Phone Number</Label>
                <Input
                  id="phoneNumber"
                  {...registerProfile("phoneNumber")}
                  className="bg-[var(--bg-main)] focus-visible:ring-[var(--color-brand-accent)]"
                />
                {profileErrors.phoneNumber && <p className="text-sm font-medium text-[var(--color-status-error)]">{profileErrors.phoneNumber.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="avatarUrl" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Avatar URL (Optional)</Label>
                <Input
                  id="avatarUrl"
                  placeholder="https://example.com/avatar.png"
                  {...registerProfile("avatarUrl")}
                  className="bg-[var(--bg-main)] focus-visible:ring-[var(--color-brand-accent)]"
                />
                {profileErrors.avatarUrl && <p className="text-sm font-medium text-[var(--color-status-error)]">{profileErrors.avatarUrl.message}</p>}
              </div>
            </CardContent>
            <CardFooter>
              <Button type="submit" disabled={isUpdatingProfile} className="bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90 text-white w-full">
                {isUpdatingProfile ? "Saving..." : "Save Changes"}
              </Button>
            </CardFooter>
          </form>
        </Card>

        {/* Security / Password Card */}
        <Card className="w-full border border-[var(--border)] bg-[var(--bg-surface)]">
          <CardHeader>
            <div className="flex items-center gap-2 mb-1">
              <Lock className="h-5 w-5 text-[var(--color-brand-accent)]" />
              <CardTitle className="text-lg font-semibold text-[var(--text-primary)]">Security</CardTitle>
            </div>
            <CardDescription className="text-[var(--text-secondary)]">
              Update your password to keep your account secure.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handlePasswordSubmit(onPasswordSubmit)}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newPassword" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">New Password</Label>
                <Input
                  id="newPassword"
                  type="password"
                  {...registerPassword("newPassword")}
                  className="bg-[var(--bg-main)] font-mono focus-visible:ring-[var(--color-brand-accent)]"
                />
                {passwordErrors.newPassword && <p className="text-sm font-medium text-[var(--color-status-error)]">{passwordErrors.newPassword.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Confirm Password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  {...registerPassword("confirmPassword")}
                  className="bg-[var(--bg-main)] font-mono focus-visible:ring-[var(--color-brand-accent)]"
                />
                {passwordErrors.confirmPassword && <p className="text-sm font-medium text-[var(--color-status-error)]">{passwordErrors.confirmPassword.message}</p>}
              </div>
            </CardContent>
            <CardFooter>
              <Button type="submit" variant="outline" disabled={isUpdatingPassword} className="border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] w-full">
                {isUpdatingPassword ? "Updating..." : "Update Password"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
