import { useState } from "react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { toast } from "sonner";

export type FeedbackStatus = "CONFIRM_FRAUD" | "MARK_SAFE";

export const useTransactionActions = (transactionId: string) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user } = useAuthStore();

  const submitFeedback = async (status: FeedbackStatus) => {
    if (!user) {
      toast.error("Session expired. Please log in again.");
      return;
    }

    try {
      setIsSubmitting(true);
      
      await api.post(`/api/v1/audits/${transactionId}/feedback`, {
        status,
        investigatorId: user.email || user.id,
      });

      toast.success(
        status === "CONFIRM_FRAUD" 
          ? "Decision committed: Fraud Confirmed" 
          : "Decision committed: Marked Safe"
      );
      
      return true;
    } catch (err: any) {
      console.error("Feedback Submission Error:", err);
      toast.error(err.message || "Failed to commit decision to the ML feedback loop.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    submitFeedback,
    isSubmitting,
  };
};
