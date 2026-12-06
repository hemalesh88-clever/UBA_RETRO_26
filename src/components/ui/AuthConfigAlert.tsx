import { WarningCircle } from '@phosphor-icons/react';

interface AuthConfigAlertProps {
  message: string | null;
}

export default function AuthConfigAlert({ message }: AuthConfigAlertProps) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mt-3 p-3.5 rounded-xl bg-terracotta/10 border border-terracotta/35 text-xs text-terracotta-dark flex items-start gap-2.5 leading-relaxed"
    >
      <WarningCircle weight="duotone" className="w-4 h-4 text-terracotta flex-shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}
