"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}

export function Dialog({ open, onOpenChange, children }: DialogProps) {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) return null;

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => onOpenChange(false)}
          />
          <div className="relative z-10 w-full max-w-md mx-4 animate-in fade-in zoom-in-95 duration-200">
            {children}
          </div>
        </div>
      )}
    </>
  );
}

export function DialogContent({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-2xl ${className}`}
    >
      {children}
    </div>
  );
}

export function DialogHeader({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="mb-4">{children}</div>;
}

export function DialogTitle({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
      {children}
    </h2>
  );
}

export function DialogDescription({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <p className="text-sm text-[var(--text-secondary)] mt-1">{children}</p>
  );
}

export function DialogFooter({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2">
      {children}
    </div>
  );
}

interface DialogCloseProps {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

export function DialogClose({ children, onClick, className }: DialogCloseProps) {
  return (
    <button
      onClick={onClick}
      className={className}
    >
      {children}
    </button>
  );
}