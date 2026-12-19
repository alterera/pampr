'use client';

import { useEffect, useRef } from 'react';

// Picked from the bouquet in the hero photo.
const COLORS = ['#e2365f', '#c8102e', '#ee7fa0', '#f3b09c', '#b9a8e6'];
const MAX = 70;

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  turn: number;
  spin: number;
  flip: number;
  flipSpeed: number;
  age: number;
  life: number;
  color: string;
}

const between = (a: number, b: number) => a + Math.random() * (b - a);

function petalAt(x: number, y: number, burst = false): Petal {
  return {
    x,
    y,
    vx: burst ? between(-150, 150) : between(-34, -12),
    vy: burst ? between(-190, -30) : between(-14, 10),
    size: between(5, 13),
    turn: between(0, Math.PI * 2),
    spin: between(-0.7, 0.7),
    flip: between(0, Math.PI * 2),
    flipSpeed: between(0.6, 1.7),
    age: burst ? 0.8 : 0, // a scattered petal is already in view; a drifting one fades in
    life: burst ? between(3, 6) : between(11, 20),
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  };
}

/**
 * Petals drift off the bouquet, get carried by the pointer like a breeze, and scatter where the visitor taps.
 * Fills its parent. `from` is a CSS selector, inside that parent, for the picture they come from.
 * Decorative only: it never takes clicks, stops when off screen, and doesn't run under reduced motion.
 */
export function Petals({ from }: { from: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const parent = canvas?.parentElement;
    const source = parent?.querySelector(from);
    const ctx = canvas?.getContext('2d');
    if (!canvas || !parent || !source || !ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let petals: Petal[] = [];
    let width = 0;
    let height = 0;
    let origin = { x: 0, y: 0, w: 0, h: 0 };
    let frame = 0;
    let last = 0;
    let nextPetal = 0;
    const pointer = { x: -999, y: -999, vx: 0, vy: 0, time: 0 };
    const lean = { x: 0, y: 0, toX: 0, toY: 0 };

    const measure = () => {
      const box = parent.getBoundingClientRect();
      const pic = source.getBoundingClientRect();
      const dpr = Math.min(2, devicePixelRatio);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      origin = { x: pic.left - box.left, y: pic.top - box.top, w: pic.width, h: pic.height };
    };

    const drawPetal = (p: Petal) => {
      const s = p.size;
      const fade = Math.min(1, p.age / 1.2, (p.life - p.age) / 2);
      // Fainter behind the copy, so the words stay easy to read.
      const beside = origin.x > 0 ? Math.min(1, Math.max(0.3, (p.x - origin.x * 0.7) / (origin.x * 0.4))) : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade) * beside * 0.9;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.turn);
      ctx.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(p.flip)));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.bezierCurveTo(-s * 0.5, -s * 0.95, s * 0.7, -s * 0.85, s, -s * 0.12);
      ctx.quadraticCurveTo(s * 0.82, 0, s, s * 0.14);
      ctx.bezierCurveTo(s * 0.7, s * 0.85, -s * 0.5, s * 0.95, -s, 0);
      ctx.fill();
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      nextPetal -= dt;
      if (nextPetal <= 0 && petals.length < MAX) {
        petals.push(petalAt(origin.x + origin.w * between(0.6, 0.95), origin.y + origin.h * between(0.35, 0.62)));
        nextPetal = between(0.45, 1.1);
      }
      const calm = Math.exp(-dt * 5);
      pointer.vx *= calm;
      pointer.vy *= calm;

      ctx.clearRect(0, 0, width, height);
      petals = petals.filter((p) => p.age < p.life && p.x > -30 && p.y < height + 30);
      for (const p of petals) {
        p.age += dt;
        const near = Math.exp(-((p.x - pointer.x) ** 2 + (p.y - pointer.y) ** 2) / (2 * 130 ** 2));
        p.vx += (pointer.vx * near * 2.2 + (-24 - p.vx) * 0.9 + Math.sin(p.flip) * 22) * dt;
        p.vy += (pointer.vy * near * 2.2 + (19 - p.vy) * 0.9 + Math.cos(p.flip * 0.7) * 16) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.turn += p.spin * dt;
        p.flip += p.flipSpeed * dt;
        drawPetal(p);
      }

      // She leans a few pixels towards the visitor. Read by .lean in the hero.
      lean.x += (lean.toX - lean.x) * (1 - Math.exp(-dt * 3));
      lean.y += (lean.toY - lean.y) * (1 - Math.exp(-dt * 3));
      parent.style.setProperty('--lean-x', lean.x.toFixed(3));
      parent.style.setProperty('--lean-y', lean.y.toFixed(3));
      frame = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      const box = parent.getBoundingClientRect();
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      const dt = (e.timeStamp - pointer.time) / 1000;
      if (dt > 0 && dt < 0.12) {
        pointer.vx = Math.max(-900, Math.min(900, (x - pointer.x) / dt));
        pointer.vy = Math.max(-900, Math.min(900, (y - pointer.y) / dt));
      }
      Object.assign(pointer, { x, y, time: e.timeStamp });
      if (e.pointerType === 'mouse') {
        lean.toX = (x / width) * 2 - 1;
        lean.toY = (y / height) * 2 - 1;
      }
    };
    // A click covers a mouse press and a tap, but not a scroll that starts with a finger on the page.
    const onClick = (e: MouseEvent) => {
      if (!e.detail) return; // pressed with the keyboard: there is no place to scatter from
      const box = parent.getBoundingClientRect();
      pointer.vx = pointer.vy = 0; // or the movement that led to the click would blow them straight away
      for (let i = 0; i < 12 && petals.length < MAX; i++) petals.push(petalAt(e.clientX - box.left, e.clientY - box.top, true));
    };

    const resize = new ResizeObserver(measure);
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry.isIntersecting) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    });
    measure();
    // Start mid-breeze instead of with an empty stage.
    petals = Array.from({ length: 12 }, () => petalAt(origin.x + origin.w * between(0.05, 0.95), origin.y + origin.h * between(0.1, 0.8)));
    resize.observe(parent);
    seen.observe(parent);
    parent.addEventListener('pointermove', onMove, { passive: true });
    parent.addEventListener('click', onClick);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      parent.removeEventListener('pointermove', onMove);
      parent.removeEventListener('click', onClick);
    };
  }, [from]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />;
}
