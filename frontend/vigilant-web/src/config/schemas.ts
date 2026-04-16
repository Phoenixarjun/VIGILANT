import { z } from "zod";
import type { UserRole } from "@/types/auth";

export const loginSchema = z.object({
  email: z.string().email("Invalid email format"),
  password: z.string().min(1, "Password is required"),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    email: z.string().email("Invalid email format"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
    role: z.enum(["ADMIN", "INVESTIGATOR", "MLE", "OPS"]),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type RegisterFormData = z.infer<typeof registerSchema>;

export const roleOptions: { label: string; value: UserRole }[] = [
  { label: "Administrator", value: "ADMIN" },
  { label: "Investigator", value: "INVESTIGATOR" },
  { label: "ML Engineer", value: "MLE" },
  { label: "Operations", value: "OPS" },
];