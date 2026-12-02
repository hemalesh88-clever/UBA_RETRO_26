interface PortalStage3DProps {
  accent?: 'orange' | 'emerald' | 'amber';
  showCanvas?: boolean;
}

/**
 * Lightweight fixed spatial arena backdrop shared across portal pages.
 * Renders an ambient volumetric glow without distracting wireframe geometry.
 */
export default function PortalStage3D({
  accent = 'orange',
}: PortalStage3DProps) {
  const glowStyle =
    accent === 'emerald'
      ? 'radial-gradient(circle at 82% 16%, rgba(31,107,67,0.08), transparent 44%), radial-gradient(circle at 12% 84%, rgba(198,154,69,0.09), transparent 44%)'
      : accent === 'amber'
      ? 'radial-gradient(circle at 82% 16%, rgba(198,154,69,0.10), transparent 44%), radial-gradient(circle at 12% 84%, rgba(23,63,50,0.07), transparent 44%)'
      : 'radial-gradient(circle at 82% 16%, rgba(23,63,50,0.08), transparent 44%), radial-gradient(circle at 12% 84%, rgba(198,154,69,0.09), transparent 44%)';

  return (
    <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      <div className="absolute inset-0" style={{ background: glowStyle }} />
      <div className="perspective-arena-floor opacity-20" />
    </div>
  );
}
