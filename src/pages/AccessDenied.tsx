import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldWarning, House, ArrowLeft } from '@phosphor-icons/react';
import Navbar from '../components/layout/Navbar';

export default function AccessDenied() {
  return (
    <div className="viewport-stable bg-cream flex flex-col relative overflow-x-clip safe-area-bottom-flush">
      <Navbar />
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-24">
        <div className="max-w-md w-full rounded-2xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="card w-full text-center border-[#EF4444]/35 shadow-theme-lg"
          >
            <div className="w-16 h-16 bg-[#EF4444]/12 border border-[#EF4444]/30 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-theme-sm">
              <ShieldWarning weight="duotone" className="w-8 h-8 text-[#EF4444]" />
            </div>
            <h1 className="font-display text-3xl font-bold text-charcoal uppercase mb-2">
              Access Denied
            </h1>
            <p className="text-charcoal-muted text-sm mb-6">
              You do not have permission to view this page. Only authorized administrators can access it.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link to="/dashboard" className="btn-secondary flex-1 justify-center text-sm">
                <ArrowLeft className="w-4 h-4" /> Participant Portal
              </Link>
              <Link to="/" className="btn-primary flex-1 justify-center text-sm">
                <House weight="duotone" className="w-4 h-4" /> Home
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
