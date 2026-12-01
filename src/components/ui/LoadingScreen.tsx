import { motion } from 'framer-motion';

export default function LoadingScreen() {
  return (
    <div className="fixed inset-0 bg-navy flex items-center justify-center z-50 px-4 overflow-hidden">
      <div className="perspective-arena-floor opacity-35" />
      <div className="relative z-10 text-center flex flex-col items-center">
        <div className="relative flex items-center justify-center mb-6">
          <div
            aria-hidden="true"
            className="orbit-ring-3d absolute w-36 h-36 rounded-full border border-orange/40 pointer-events-none"
          />
          <div className="relative flex items-center gap-3 px-4 py-2 rounded-2xl bg-midnight/90 border border-white/10 shadow-xl">
            <img
              src="/logos/uba-logo.png"
              alt="Unnat Bharat Abhiyan"
              className="w-11 h-11 rounded-full object-cover border border-amber/40"
            />
            <span className="h-7 w-px bg-white/15" />
            <img
              src="/logos/rit-logo.png"
              alt="Rajalakshmi Institute of Technology"
              className="h-8 w-auto object-contain"
            />
          </div>
        </div>
        <motion.div
          className="w-10 h-10 border-4 border-orange/30 border-t-orange rounded-full mb-3"
          animate={{ rotate: 360 }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
        />
        <div className="font-display text-orange text-sm tracking-[0.25em] uppercase">
          Loading UBA Event
        </div>
      </div>
    </div>
  );
}
