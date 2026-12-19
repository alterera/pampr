'use client';

import type { PointerEvent, ReactNode } from 'react';

/** Leans its content a few degrees towards the mouse. Does nothing on touch screens or with reduced motion. */
export function Tilt({ className = '', children }: { className?: string; children: ReactNode }) {
  function move(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    e.currentTarget.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 7).toFixed(2)}deg)`;
  }
  return (
    <div onPointerMove={move} onPointerLeave={(e) => (e.currentTarget.style.transform = '')} className={`transition-transform duration-300 ease-out ${className}`}>
      {children}
    </div>
  );
}
