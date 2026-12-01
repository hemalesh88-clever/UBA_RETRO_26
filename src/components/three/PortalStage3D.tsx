import ArenaBackdrop3D from './ArenaBackdrop3D';

interface PortalStage3DProps {
  accent?: 'orange' | 'emerald' | 'amber';
  showCanvas?: boolean;
}

/**
 * Lightweight fixed 3D spatial arena backdrop shared across portal pages.
 * Renders a GPU-composited perspective floor grid + ambient volumetric glow
 * + subtle 3D orbital canvas with near-zero CPU overhead.
 */
export default function PortalStage3D({
  accent = 'orange',
  showCanvas = true,
}: PortalStage3DProps) {
  const glowStyle =
    accent === 'emerald'
      ? 'radial-gradient(circle at 82% 16%, rgba(34,197,94,0.14), transparent 44%), radial-gradient(circle at 12% 84%, rgba(255,107,26,0.1), transparent 44%)'
      : accent === 'amber'
      ? 'radial-gradient(circle at 82% 16%, rgba(255,176,0,0.14), transparent 44%), radial-gradient(circle at 12% 84%, rgba(255,107,26,0.1), transparent 44%)'
      : 'radial-gradient(circle at 82% 16%, rgba(255,107,26,0.14), transparent 44%), radial-gradient(circle at 12% 84%, rgba(255,176,0,0.09), transparent 44%)';

  return (
    <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      <div className="absolute inset-0" style={{ background: glowStyle }} />
      <div className="perspective-arena-floor opacity-40" />
      {showCanvas && <ArenaBackdrop3D variant="subtle" accent={accent} />}
    </div>
  );
}
