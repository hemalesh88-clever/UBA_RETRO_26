import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, AlertTriangle } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import PortalStage3D from '../components/three/PortalStage3D';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-cream flex flex-col relative overflow-hidden">
      <PortalStage3D accent="orange" />
      <Navbar />
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-24">
        <div className="max-w-md w-full rounded-2xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="card w-full text-center border-stone shadow-theme-lg"
          >
            <div className="w-16 h-16 bg-brand-highlight border border-brand/35 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-theme-sm">
              <AlertTriangle className="w-8 h-8 text-brand" />
            </div>
            <div className="font-display text-6xl font-bold text-brand uppercase mb-2">
              404
            </div>
            <h1 className="font-display text-2xl font-bold text-charcoal uppercase mb-2">
              Page Not Found
            </h1>
            <p className="text-charcoal-muted text-sm mb-6">
              The route you requested does not exist or has been moved.
            </p>
            <Link to="/" className="btn-primary w-full justify-center">
              <Home className="w-4 h-4" /> Return to Home
            </Link>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
