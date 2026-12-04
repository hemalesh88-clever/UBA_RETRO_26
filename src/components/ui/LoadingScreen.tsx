import RetroLogo, { RetroWordmark } from './RetroLogo';

interface LoadingScreenProps {
  message?: string;
}

/**
 * Clean circular-seal route/auth loading screen matching the RETRO medallion aesthetic.
 */
export default function LoadingScreen({ message = 'Loading RETRO' }: LoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className="fixed inset-0 w-full viewport-dynamic safe-area-top safe-area-bottom bg-[#1F1F1F] dark:bg-[#0B0F14] flex flex-col items-center justify-center z-50 px-4 py-6"
    >
      <div className="relative flex items-center justify-center mb-5">
        <div className="absolute -inset-3 rounded-full bg-[#FF6A00]/20 blur-xl pointer-events-none" />
        <div className="relative rounded-full border-2 border-[#FF6A00] overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.45),0_0_20px_rgba(255,106,0,0.28)]">
          <RetroLogo size={112} decorative className="w-24 h-24 sm:w-28 sm:h-28 rounded-full" />
        </div>
      </div>
      <RetroWordmark tone="light" className="text-3xl tracking-[0.14em] mb-2.5" alt="RETRO" />
      <p className="text-xs text-[#FFF4E8]/80 font-medium tracking-wide">{message}</p>
    </div>
  );
}
