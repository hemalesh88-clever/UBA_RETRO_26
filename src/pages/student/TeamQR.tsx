import { motion } from 'framer-motion';
import StudentLayout from '../../components/layout/StudentLayout';
import QrAndGoodsContent from '../../components/student/QrAndGoodsContent';

export default function TeamQRPage() {
  return (
    <StudentLayout>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-6xl mx-auto space-y-6"
      >
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-ink">
            Official Event Credentials
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
            QR &amp; Goods Pass
          </h1>
          <p className="text-charcoal-muted text-sm mt-0.5">
            Generate your permanent goods pickup QR pass and access your squad check-in pass.
          </p>
        </div>

        <QrAndGoodsContent />
      </motion.div>
    </StudentLayout>
  );
}
