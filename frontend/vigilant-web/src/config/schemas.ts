import { z } from "zod";
import type { UserRole } from "@/types/auth";

export const loginSchema = z.object({
  email: z.string().email("Invalid email format"),
  password: z.string().min(1, "Password is required"),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    newPassword: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;

export const provisionUserSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  emailPrefix: z.string().min(1, "Email prefix is required").regex(/^[a-zA-Z0-9.-]+$/, "Invalid email prefix"),
  role: z.enum(["ADMIN", "INVESTIGATOR", "MLE", "OPS"]),
  tenant_scope: z.enum(["global", "cc", "ieee", "vigilant_ecommerce"]),
});

export type ProvisionUserFormData = z.infer<typeof provisionUserSchema>;

export const roleOptions: { label: string; value: UserRole }[] = [
  { label: "Administrator", value: "ADMIN" },
  { label: "Investigator", value: "INVESTIGATOR" },
  { label: "ML Engineer", value: "MLE" },
  { label: "Operations", value: "OPS" },
];

export const tenantOptions = [
  { label: "Global Scope", value: "global" },
  { label: "Credit Card (cc)", value: "cc" },
  { label: "IEEE CIS (ieee)", value: "ieee" },
  { label: "Vigilant E-commerce", value: "vigilant_ecommerce" },
];

export const editUserSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  role: z.enum(["ADMIN", "INVESTIGATOR", "MLE", "OPS"]),
  accountStatus: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]),
  tenant_scope: z.enum(["global", "cc", "ieee", "vigilant_ecommerce"]),
  avatarUrl: z.string().url("Must be a valid URL").optional().or(z.literal('')),
});

export type EditUserFormData = z.infer<typeof editUserSchema>;

export const profileSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  phoneNumber: z.string().optional(),
  avatarUrl: z.string().url("Must be a valid URL").optional().or(z.literal('')),
});

export type ProfileFormData = z.infer<typeof profileSchema>;