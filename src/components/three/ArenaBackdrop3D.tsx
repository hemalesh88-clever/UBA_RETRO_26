import { useEffect, useRef } from 'react';

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  hue: 'primary' | 'secondary' | 'slate';
}

interface ArenaBackdrop3DProps {
  variant?: 'hero' | 'panel' | 'subtle';
  accent?: 'orange' | 'emerald' | 'amber';
  className?: string;
}

const ACCENT_PALETTES = {
  orange: {
    ring1: 'rgba(198, 154, 69, 0.24)',
    ring2: 'rgba(245, 235, 213, 0.16)',
    core: 'rgba(198, 154, 69, 0.26)',
    grid: 'rgba(23, 63, 50, 0.12)',
    node1: '198, 154, 69',
    node2: '245, 235, 213',
  },
  emerald: {
    ring1: 'rgba(31, 107, 67, 0.22)',
    ring2: 'rgba(198, 154, 69, 0.16)',
    core: 'rgba(23, 63, 50, 0.26)',
    grid: 'rgba(23, 63, 50, 0.10)',
    node1: '31, 107, 67',
    node2: '198, 154, 69',
  },
  amber: {
    ring1: 'rgba(198, 154, 69, 0.24)',
    ring2: 'rgba(166, 75, 53, 0.14)',
    core: 'rgba(198, 154, 69, 0.26)',
    grid: 'rgba(198, 154, 69, 0.10)',
    node1: '198, 154, 69',
    node2: '166, 75, 53',
  },
} as const;

// 3D Octahedron + outer prism vertices for lightweight vector wireframe trophy core
const OCTA_VERTS: Array<[number, number, number]> = [
  [0, -1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, 0, -1],
  [0, 1, 0],
];

const OCTA_EDGES: Array<[number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [5, 1], [5, 2], [5, 3], [5, 4],
  [1, 2], [2, 3], [3, 4], [4, 1],
];

/**
 * Ultra-low-latency 3D perspective arena visualizer:
 * renders depth-projected wireframe polyhedron, dual tilted gyroscopic orbital rings,
 * perspective floor grid (in hero/panel), and depth particle constellation.
 * Auto-pauses when offscreen, tab-hidden, or when prefers-reduced-motion is enabled.
 */
export default function ArenaBackdrop3D({
  variant = 'hero',
  accent = 'orange',
  className = '',
}: ArenaBackdrop3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = ACCENT_PALETTES[accent];
    let animId = 0;
    let inView = true;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const isMobile = window.innerWidth < 768;
    const count =
      variant === 'subtle'
        ? isMobile
          ? 14
          : 22
        : variant === 'panel'
        ? isMobile
          ? 16
          : 28
        : isMobile
        ? 22
        : 40;

    const fov = 440;
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

    const particles: Particle3D[] = Array.from({ length: count }, (_, i) => ({
      x: (Math.random() - 0.5) * 920,
      y: (Math.random() - 0.5) * 620,
      z: 90 + Math.random() * 720,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.24,
      vz: variant === 'subtle' ? -0.22 - Math.random() * 0.25 : -0.38 - Math.random() * 0.42,
      size: 1.3 + Math.random() * 2.0,
      hue: i % 5 === 0 ? 'secondary' : i % 3 === 0 ? 'slate' : 'primary',
    }));

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      width = rect?.width || window.innerWidth;
      height = rect?.height || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const onPointerMove = (e: PointerEvent) => {
      if (isMobile || e.pointerType === 'touch') return;
      pointer.targetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 85;
      pointer.targetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 55;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.03 }
    );
    observer.observe(canvas);

    window.addEventListener('resize', resize, { passive: true });
    if (!isMobile) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    let angle = 0;
    const projected: Array<{ sx: number; sy: number; scale: number; alpha: number; hue: Particle3D['hue']; size: number }> = [];

    const drawRing3D = (
      cx: number,
      cy: number,
      radius: number,
      tiltX: number,
      tiltY: number,
      rotZ: number,
      stroke: string,
      dashed = false
    ) => {
      const segments = isMobile ? 32 : 48;
      ctx.beginPath();
      ctx.setLineDash(dashed ? [5, 6] : []);
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * Math.PI * 2 + rotZ;
        const rx = Math.cos(theta) * radius;
        const ry = Math.sin(theta) * radius;
        const rz = 0;

        const y1 = ry * Math.cos(tiltX) - rz * Math.sin(tiltX);
        const z1 = ry * Math.sin(tiltX) + rz * Math.cos(tiltX);
        const x2 = rx * Math.cos(tiltY) + z1 * Math.sin(tiltY);
        const z2 = -rx * Math.sin(tiltY) + z1 * Math.cos(tiltY) + 340;

        const scale = fov / Math.max(60, fov + z2);
        const sx = cx + (x2 - pointer.x * 0.55) * scale;
        const sy = cy + (y1 - pointer.y * 0.55) * scale;

        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.setLineDash([]);
    };

    const drawWireCore = (cx: number, cy: number, radius: number, rotY: number, rotX: number) => {
      const projVerts = OCTA_VERTS.map(([vx, vy, vz]) => {
        const x = vx * radius;
        const y = vy * radius;
        const z = vz * radius;

        const x1 = x * Math.cos(rotY) + z * Math.sin(rotY);
        const z1 = -x * Math.sin(rotY) + z * Math.cos(rotY);
        const y2 = y * Math.cos(rotX) - z1 * Math.sin(rotX);
        const z2 = y * Math.sin(rotX) + z1 * Math.cos(rotX) + 320;

        const scale = fov / Math.max(60, fov + z2);
        return {
          sx: cx + (x1 - pointer.x * 0.45) * scale,
          sy: cy + (y2 - pointer.y * 0.45) * scale,
        };
      });

      ctx.strokeStyle = palette.core;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const [a, b] of OCTA_EDGES) {
        const pa = projVerts[a];
        const pb = projVerts[b];
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
      }
      ctx.stroke();
    };

    const drawPerspectiveFloor = () => {
      if (variant === 'subtle') return;
      const horizonY = height * 0.66;
      const centerX = width * 0.5 - pointer.x * 0.35;
      const cols = isMobile ? 6 : 10;
      const rows = isMobile ? 4 : 6;

      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 0.8;
      ctx.beginPath();

      // Radiating perspective lanes
      for (let i = -cols; i <= cols; i++) {
        const topX = centerX + i * 26;
        const bottomX = centerX + i * (isMobile ? 110 : 145);
        ctx.moveTo(topX, horizonY);
        ctx.lineTo(bottomX, height + 20);
      }

      // Exponential depth crossbars
      for (let r = 1; r <= rows; r++) {
        const t = (r / rows) ** 1.85;
        const y = horizonY + t * (height - horizonY);
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    };

    const tick = () => {
      animId = window.requestAnimationFrame(tick);
      if (!inView || document.hidden || width === 0 || height === 0) return;

      pointer.x += (pointer.targetX - pointer.x) * 0.06;
      pointer.y += (pointer.targetY - pointer.y) * 0.06;
      angle += 0.0055;

      ctx.clearRect(0, 0, width, height);

      drawPerspectiveFloor();

      const coreCenterX = variant === 'panel' ? width * 0.62 : width * 0.5;
      const coreCenterY = variant === 'panel' ? height * 0.36 : height * 0.46;

      if (variant !== 'subtle') {
        const baseRadius = isMobile ? 145 : variant === 'panel' ? 195 : 285;
        drawRing3D(
          coreCenterX,
          coreCenterY,
          baseRadius,
          1.12 + pointer.y * 0.0022,
          0.22 + pointer.x * 0.0022,
          angle,
          palette.ring1
        );
        drawRing3D(
          coreCenterX,
          coreCenterY,
          baseRadius * 1.28,
          0.88 - pointer.y * 0.0018,
          -0.36 + pointer.x * 0.002,
          -angle * 0.72,
          palette.ring2,
          true
        );
        drawWireCore(
          coreCenterX,
          coreCenterY,
          isMobile ? 64 : variant === 'panel' ? 88 : 118,
          angle * 1.35 + pointer.x * 0.004,
          0.42 + pointer.y * 0.004
        );
      } else {
        drawRing3D(
          width * 0.82,
          height * 0.25,
          isMobile ? 120 : 190,
          1.08,
          0.25,
          angle * 0.8,
          palette.ring2,
          true
        );
      }

      projected.length = 0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;

        if (p.z < 50) {
          p.z = 780;
          p.x = (Math.random() - 0.5) * 920;
          p.y = (Math.random() - 0.5) * 620;
        }
        if (p.x > 520) p.x = -520;
        if (p.x < -520) p.x = 520;
        if (p.y > 380) p.y = -380;
        if (p.y < -380) p.y = 380;

        const scale = fov / (fov + p.z);
        const sx = width / 2 + (p.x - pointer.x) * scale;
        const sy = height / 2 + (p.y - pointer.y) * scale;

        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;

        const alpha = Math.min(0.82, Math.max(0.08, 1 - p.z / 820));
        projected.push({ sx, sy, scale, alpha, hue: p.hue, size: p.size });
      }

      // Wireframe constellation links between nearby projected points
      const maxLinkDist = variant === 'subtle' ? 90 : isMobile ? 92 : 122;
      ctx.lineWidth = 0.7;
      for (let i = 0; i < projected.length; i++) {
        const a = projected[i];
        for (let j = i + 1; j < projected.length; j++) {
          const b = projected[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxLinkDist * maxLinkDist) {
            const lineAlpha = (1 - Math.sqrt(distSq) / maxLinkDist) * (variant === 'subtle' ? 0.11 : 0.17);
            ctx.strokeStyle = `rgba(${palette.node1}, ${lineAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }

      // Draw glowing depth nodes
      for (let i = 0; i < projected.length; i++) {
        const pt = projected[i];
        const r = Math.max(1, pt.size * pt.scale * 1.45);
        ctx.fillStyle =
          pt.hue === 'secondary'
            ? `rgba(${palette.node2}, ${(pt.alpha * 0.85).toFixed(2)})`
            : pt.hue === 'slate'
            ? `rgba(170, 182, 197, ${(pt.alpha * 0.5).toFixed(2)})`
            : `rgba(${palette.node1}, ${(pt.alpha * 0.9).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    animId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(animId);
      observer.disconnect();
      window.removeEventListener('resize', resize);
      if (!isMobile) window.removeEventListener('pointermove', onPointerMove);
    };
  }, [variant, accent]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`absolute inset-0 z-[1] w-full h-full pointer-events-none ${className}`}
    />
  );
}
