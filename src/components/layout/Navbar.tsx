import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, LogIn, UserPlus, LayoutDashboard, LogOut, Shield } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { useAppStore } from '../../store/appStore';
import BrandLogos from '../ui/BrandLogos';
import toast from 'react-hot-toast';

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, isAdmin } = useAppStore();
  const navigate = useNavigate();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast.success('Signed out successfully');
      navigate('/');
    } catch {
      toast.error('Sign out failed');
    }
  };

  return (
    <motion.nav
      className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-200 ${
        scrolled || menuOpen
          ? 'bg-[#050C17]/95 backdrop-blur-xl border-b border-white/10 shadow-xl shadow-black/50'
          : 'bg-gradient-to-b from-navy/90 to-transparent'
      }`}
      initial={{ y: -80 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.45 }}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 md:h-[72px] gap-2">
          <Link to="/" className="flex items-center min-w-0">
            <BrandLogos variant="navbar" showEventTitle />
          </Link>

          <div className="hidden md:flex items-center gap-3 lg:gap-5 flex-shrink-0">
            <a
              href="/#about"
              className="relative py-1 text-gray-cool hover:text-white transition-colors text-xs lg:text-sm font-medium whitespace-nowrap after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-orange after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left"
            >
              Overview
            </a>
            <a
              href="/#sports"
              className="relative py-1 text-gray-cool hover:text-white transition-colors text-xs lg:text-sm font-medium whitespace-nowrap after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-orange after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left"
            >
              Sports
            </a>
            <a
              href="/#rewards"
              className="relative py-1 text-gray-cool hover:text-white transition-colors text-xs lg:text-sm font-medium whitespace-nowrap after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-orange after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left"
            >
              Equipments & Meals
            </a>

            {user ? (
              <div className="flex items-center gap-2 lg:gap-3 pl-2 border-l border-white/10">
                <Link
                  to={isAdmin ? '/admin' : '/dashboard'}
                  className="btn-secondary text-xs lg:text-sm py-2 px-3 lg:px-4 whitespace-nowrap"
                >
                  {isAdmin ? <Shield className="w-4 h-4" /> : <LayoutDashboard className="w-4 h-4" />}
                  {isAdmin ? 'Admin Console' : 'Dashboard'}
                </Link>
                <button onClick={handleLogout} className="btn-ghost text-xs lg:text-sm py-2 px-2.5 lg:px-3 whitespace-nowrap">
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 lg:gap-3 pl-2 border-l border-white/10">
                <Link to="/login" className="btn-ghost text-xs lg:text-sm py-2 px-3 lg:px-4 whitespace-nowrap">
                  <LogIn className="w-4 h-4" />
                  Login
                </Link>
                <Link to="/register" className="btn-primary text-xs lg:text-sm py-2 px-4 lg:px-5 whitespace-nowrap">
                  <UserPlus className="w-4 h-4" />
                  Register
                </Link>
              </div>
            )}
          </div>

          <button
            className="md:hidden p-2.5 rounded-lg text-gray-cool hover:text-white hover:bg-white/10 flex-shrink-0"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation menu"
          >
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
              className="md:hidden fixed inset-x-0 top-16 bottom-0 bg-[#030710]/85 backdrop-blur-md z-40"
              aria-hidden="true"
            />
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden relative z-50 bg-[#050C17] border-b border-white/15 shadow-2xl shadow-black/80"
            >
              <div className="px-4 py-4 flex flex-col gap-1.5">
                <a href="/#about" className="text-white/85 hover:text-white hover:bg-white/5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors" onClick={() => setMenuOpen(false)}>
                  Overview
                </a>
                <a href="/#sports" className="text-white/85 hover:text-white hover:bg-white/5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors" onClick={() => setMenuOpen(false)}>
                  Sports
                </a>
                <a href="/#rewards" className="text-white/85 hover:text-white hover:bg-white/5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors" onClick={() => setMenuOpen(false)}>
                  Equipments & Meals
                </a>
                <div className="border-t border-white/10 pt-3 mt-1 flex flex-col gap-2.5">
                  {user ? (
                    <>
                      <Link
                        to={isAdmin ? '/admin' : '/dashboard'}
                        className="btn-secondary text-sm w-full"
                        onClick={() => setMenuOpen(false)}
                      >
                        <LayoutDashboard className="w-4 h-4" />
                        {isAdmin ? 'Admin Console' : 'Student Dashboard'}
                      </Link>
                      <button
                        onClick={() => {
                          handleLogout();
                          setMenuOpen(false);
                        }}
                        className="btn-ghost text-sm w-full"
                      >
                        <LogOut className="w-4 h-4" /> Sign Out
                      </button>
                    </>
                  ) : (
                    <>
                      <Link to="/login" className="btn-secondary text-sm w-full" onClick={() => setMenuOpen(false)}>
                        <LogIn className="w-4 h-4" /> Student Login
                      </Link>
                      <Link to="/register" className="btn-primary text-sm w-full" onClick={() => setMenuOpen(false)}>
                        <UserPlus className="w-4 h-4" /> Register Now
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.nav>
  );
}
