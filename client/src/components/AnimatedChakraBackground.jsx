import { useEffect, useRef } from 'react';

const CHAKRA_IMG_SRC = '/icons/bg-chakra.jpg?v=2';
// Rotated 90 deg CCW from original 640x1136 (cx=342, cy=566, r=101) -> 1136x640
const CHAKRA_CX = 566;
const CHAKRA_CY = 298;
const CHAKRA_R = 101;
const BIRD_COUNT = 18;
const MOTE_COUNT = 28;
const CLOUD_COUNT = 7;
const ROTATION_SPEED = 1.0;

export default function AnimatedChakraBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let isDisposed = false;
    const img = new Image();

    let vw = window.innerWidth || 1280;
    let vh = window.innerHeight || 720;

    const resize = () => {
      vw = window.innerWidth || 1280;
      vh = window.innerHeight || 720;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(vw * dpr));
      canvas.height = Math.max(1, Math.floor(vh * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const birds = Array.from({ length: BIRD_COUNT }, (_, i) => ({
      x: (i / BIRD_COUNT + Math.random() * 0.08) % 1,
      y: 0.08 + Math.random() * 0.68,
      h: -0.32 + Math.random() * 0.28,
      sp: 42 + Math.random() * 48,
      sz: 9 + Math.random() * 10,
      ph: Math.random() * Math.PI * 2,
      fr: 5.5 + Math.random() * 3.5,
    }));

    const motes = Array.from({ length: MOTE_COUNT }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: -6 + Math.random() * 12,
      vy: -(10 + Math.random() * 18),
      r: 1.4 + Math.random() * 2.6,
      ph: Math.random() * Math.PI * 2,
      color:
        i % 3 === 0
          ? '251, 146, 60'
          : i % 3 === 1
            ? '255, 255, 255'
            : '52, 211, 153',
    }));

    const clouds = Array.from({ length: CLOUD_COUNT }, (_, i) => ({
      x: i / CLOUD_COUNT,
      y: 0.14 + (i % 3) * 0.14 + Math.random() * 0.06,
      rx: 150 + Math.random() * 180,
      ry: 34 + Math.random() * 32,
      sp: 10 + Math.random() * 14,
      alpha: 0.045 + Math.random() * 0.04,
    }));

    let angle = 0;
    let lastTime = performance.now();

    const drawClouds = (tSec, k) => {
      for (const c of clouds) {
        const span = vw + c.rx * 2.4 * k;
        const px = (((c.x * vw + c.sp * tSec) % span) + span) % span - c.rx * 1.2 * k;
        const py = c.y * vh + Math.sin(tSec * 0.4 + c.x * 8) * 10;
        const rx = c.rx * k;
        const ry = c.ry * k;

        const g = ctx.createRadialGradient(px, py, ry * 0.15, px, py, rx);
        g.addColorStop(0, `rgba(255, 247, 237, ${c.alpha})`);
        g.addColorStop(0.55, `rgba(253, 186, 116, ${c.alpha * 0.45})`);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const drawMotes = (tSec) => {
      const margin = 20;
      const spanW = vw + margin * 2;
      const spanH = vh + margin * 2;

      for (const m of motes) {
        const px =
          ((((m.x * vw + m.vx * tSec + Math.sin(tSec * 0.9 + m.ph) * 14) % spanW) + spanW) %
            spanW) -
          margin;
        const py =
          ((((m.y * vh + m.vy * tSec) % spanH) + spanH) % spanH) - margin;
        const pulse = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(tSec * 1.8 + m.ph));

        ctx.fillStyle = `rgba(${m.color}, ${pulse.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawBirds = (tSec, k) => {
      const margin = 70 * k;
      const spanW = vw + 2 * margin;
      const spanH = vh + 2 * margin;

      for (const b of birds) {
        const px =
          ((((b.x * vw + Math.cos(b.h) * b.sp * k * tSec) % spanW) + spanW) % spanW) -
          margin;
        const py =
          ((((b.y * vh + Math.sin(b.h) * b.sp * k * tSec) % spanH) + spanH) % spanH) -
          margin;
        const flap = Math.sin(tSec * b.fr + b.ph);
        const z = b.sz * k;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(b.h);
        ctx.strokeStyle = 'rgba(10, 18, 36, 0.92)';
        ctx.fillStyle = 'rgba(10, 18, 36, 0.95)';
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.5, z * 0.17);
        ctx.beginPath();
        for (const d of [-1, 1]) {
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(
            -z * 0.12,
            d * z * (0.38 + 0.32 * flap),
            -z * 0.78,
            d * z * (0.54 + 0.42 * flap)
          );
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, z * 0.13, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const renderFrame = (now) => {
      if (isDisposed) return;

      const tSec = now / 1000;
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      angle += dt * (Math.PI / 3) * ROTATION_SPEED;

      if (img.complete && img.naturalWidth > 0) {
        // Gentle breathing Ken Burns zoom & drift synced cleanly with Chakra center
        const breath = 1.03 + 0.03 * Math.sin(tSec * 0.25);
        const panX = Math.sin(tSec * 0.18) * (vw * 0.016);
        const panY = Math.cos(tSec * 0.14) * (vh * 0.012);

        const baseScale = Math.max(vw / img.naturalWidth, vh / img.naturalHeight);
        const scale = baseScale * breath;
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        const offsetX = (vw - drawW) / 2 + panX;
        const offsetY = (vh - drawH) / 2 + panY;

        const dcx = offsetX + CHAKRA_CX * scale;
        const dcy = offsetY + CHAKRA_CY * scale;
        const dr = CHAKRA_R * scale;

        ctx.clearRect(0, 0, vw, vh);
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

        // Soft pulsing sunlight halo behind the Ashoka Chakra
        const haloR = dr * (2.2 + 0.25 * Math.sin(tSec * 1.1));
        const halo = ctx.createRadialGradient(dcx, dcy, dr * 0.75, dcx, dcy, haloR);
        halo.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
        halo.addColorStop(0.5, 'rgba(251, 146, 60, 0.08)');
        halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(dcx, dcy, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Clip the Ashoka Chakra region and rotate smoothly around its exact center
        ctx.save();
        ctx.beginPath();
        ctx.arc(dcx, dcy, dr, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(dcx, dcy);
        ctx.rotate(angle);
        ctx.drawImage(img, -CHAKRA_CX * scale, -CHAKRA_CY * scale, drawW, drawH);
        ctx.restore();

        const k = Math.max(0.8, Math.min(vw / 1136, 1.5));
        drawClouds(tSec, k);
        drawMotes(tSec);
        drawBirds(tSec, k);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    const startLoop = () => {
      if (isDisposed || rafId) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    img.onload = startLoop;
    img.src = CHAKRA_IMG_SRC;
    if (img.complete && img.naturalWidth > 0) {
      startLoop();
    }

    return () => {
      isDisposed = true;
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-slate-950">
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/20 via-slate-950/10 to-slate-950/30" />
    </div>
  );
}
