import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, AlertTriangle } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import PortalStage3D from '../components/three/PortalStage3D';
import Tilt3DCard from '../components/ui/Tilt3DCard';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-navy flex flex-col relative overflow-hidden">
      <PortalStage3D accent="orange" />
      <Navbar />
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-24">
        <Tilt3DCard maxTilt={8} glowColor="rgba(255, 107, 26, 0.24)" className="max-w-md w-full rounded-xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="card w-full text-center border-orange/30"
          >
            <div
              style={{ transform: 'translateZ(26px)' }}
              className="w-16 h-16 bg-orange/15 border border-orange/35 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-lg shadow-orange/15"
            >
              <AlertTriangle className="w-8 h-8 text-orange" />
            </div>
            <div style={{ transform: 'translateZ(22px)' }} className="font-display text-6xl font-bold gradient-text mb-2">
              404
            </div>
            <h1 className="font-display text-2xl font-bold text-white uppercase mb-2">
              Page Not Found
            </h1>
            <p className="text-gray-cool text-sm mb-6">
              The route you requested does not exist or has been moved.
            </p>
            <Link to="/" className="btn-primary w-full justify-center">
              <Home className="w-4 h-4" /> Return to Home
            </Link>
          </motion.div>
        </Tilt3DCard>
      </div>
    </div>
  );
}
