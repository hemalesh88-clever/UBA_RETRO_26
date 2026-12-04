import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldAlert, Home, ArrowLeft } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import PortalStage3D from '../components/three/PortalStage3D';

export default function AccessDenied() {
  return (
    <div className="min-h-screen bg-cream flex flex-col relative overflow-hidden">
      <PortalStage3D accent="amber" />
      <Navbar />
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-24">
        <div className="max-w-md w-full rounded-2xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="card w-full text-center border-[#EF4444]/35 shadow-theme-lg"
          >
            <div className="w-16 h-16 bg-[#EF4444]/12 border border-[#EF4444]/30 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-theme-sm">
              <ShieldAlert className="w-8 h-8 text-[#EF4444]" />
            </div>
            <h1 className="font-display text-3xl font-bold text-charcoal uppercase mb-2">
              Access Denied
            </h1>
            <p className="text-charcoal-muted text-sm mb-6">
              You do not have permission to view this page. Only authorized administrators can access it.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link to="/dashboard" className="btn-secondary flex-1 justify-center text-sm">
                <ArrowLeft className="w-4 h-4" /> Student Dashboard
              </Link>
              <Link to="/" className="btn-primary flex-1 justify-center text-sm">
                <Home className="w-4 h-4" /> Home
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
