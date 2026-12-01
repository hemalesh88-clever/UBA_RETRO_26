import { AlertCircle } from 'lucide-react';

interface AuthConfigAlertProps {
  message: string | null;
}

export default function AuthConfigAlert({ message }: AuthConfigAlertProps) {
  if (!message) return null;
  return (
    <div className="mt-3 p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-xs text-red-200 flex items-start gap-2.5 leading-relaxed">
      <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}
