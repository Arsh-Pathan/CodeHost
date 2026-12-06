'use client';

import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Play } from 'lucide-react';

interface PacketItem {
  x: number;
  y: number;
  vy: number;
  kind: 'ok' | 'bug';
  label: string;
}

interface PacketCatchGameProps {
  mode?: '404' | '500';
}

export default function PacketCatchGame({ mode = '404' }: PacketCatchGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paddleXRef = useRef(210);
  const stateRef = useRef<{
    running: boolean;
    score: number;
    lives: number;
    packets: PacketItem[];
    lastSpawn: number;
  }>({
    running: true,
    score: 0,
    lives: 3,
    packets: [],
    lastSpawn: 0,
  });

  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [highScore, setHighScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  const resetGame = () => {
    stateRef.current = {
      running: true,
      score: 0,
      lives: 3,
      packets: [],
      lastSpawn: 0,
    };
    setScore(0);
    setLives(3);
    setGameOver(false);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 420;
    const height = 270;
    const paddleW = 78;
    const paddleH = 14;
    const paddleY = height - 26;

    const keys = { left: false, right: false };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;

      if (st.running) {
        if (keys.left) paddleXRef.current -= 320 * dt;
        if (keys.right) paddleXRef.current += 320 * dt;
        paddleXRef.current = Math.max(paddleW / 2 + 8, Math.min(width - paddleW / 2 - 8, paddleXRef.current));

        st.lastSpawn += dt;
        const spawnInterval = Math.max(0.45, 0.92 - Math.min(0.4, st.score * 0.002));
        if (st.lastSpawn >= spawnInterval) {
          st.lastSpawn = 0;
          const isBug = Math.random() < 0.34;
          st.packets.push({
            x: 24 + Math.random() * (width - 48),
            y: -16,
            vy: 120 + Math.random() * 65 + Math.min(110, st.score * 0.45),
            kind: isBug ? 'bug' : 'ok',
            label: isBug ? mode : '200',
          });
        }

        const remaining: PacketItem[] = [];
        for (const p of st.packets) {
          p.y += p.vy * dt;
          const hitPaddle =
            p.y + 10 >= paddleY &&
            p.y - 10 <= paddleY + paddleH &&
            Math.abs(p.x - paddleXRef.current) <= paddleW / 2 + 12;

          if (hitPaddle) {
            if (p.kind === 'ok') {
              st.score += 10;
              setScore(st.score);
              setHighScore((prev) => Math.max(prev, st.score));
            } else {
              st.lives -= 1;
              setLives(st.lives);
              if (st.lives <= 0) {
                st.running = false;
                setGameOver(true);
              }
            }
            continue;
          }

          if (p.y < height + 24) {
            remaining.push(p);
          }
        }
        st.packets = remaining;
      }

      // Draw crisp light CodeHost canvas
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#F8F9FB';
      ctx.fillRect(0, 0, width, height);

      // Subtle horizon line
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height - 10);
      ctx.lineTo(width, height - 10);
      ctx.stroke();

      // Draw falling packets
      for (const p of st.packets) {
        const rx = p.x - 20;
        const ry = p.y - 11;
        ctx.fillStyle = p.kind === 'ok' ? '#ECFDF5' : '#FFF1F2';
        ctx.strokeStyle = p.kind === 'ok' ? '#10B981' : '#F43F5E';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(rx, ry, 40, 22, 7);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = p.kind === 'ok' ? '#047857' : '#BE123C';
        ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label, p.x, p.y);
      }

      // Draw CodeHost Server Rack Paddle
      const px = paddleXRef.current - paddleW / 2;
      ctx.fillStyle = '#0A0B0F';
      ctx.beginPath();
      ctx.roundRect(px, paddleY, paddleW, paddleH, 7);
      ctx.fill();

      ctx.fillStyle = '#0052FF';
      ctx.beginPath();
      ctx.roundRect(px + 4, paddleY + 3, paddleW - 8, 4, 2);
      ctx.fill();

      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(px + paddleW - 10, paddleY + 10, 2, 0, Math.PI * 2);
      ctx.fill();

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [mode]);

  const movePaddleToClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * 420;
    paddleXRef.current = Math.max(46, Math.min(374, relX));
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center space-x-2">
          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold">
            Score: {score}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono font-semibold">
            Best: {highScore}
          </span>
        </div>
        <div className="flex items-center space-x-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <span
              key={i}
              className={`w-2.5 h-2.5 rounded-full ${
                i < lives ? 'bg-[#0052FF]' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
        <canvas
          ref={canvasRef}
          width={420}
          height={270}
          onMouseMove={(e) => movePaddleToClientX(e.clientX)}
          onTouchMove={(e) => {
            if (e.touches[0]) movePaddleToClientX(e.touches[0].clientX);
          }}
          className="w-full h-auto block touch-none cursor-ew-resize"
        />
        {gameOver && (
          <div className="absolute inset-0 bg-white/90 backdrop-blur-xs flex flex-col items-center justify-center p-4 text-center space-y-2.5">
            <p className="text-xs font-mono font-bold uppercase tracking-wider text-rose-600">
              Connection Dropped
            </p>
            <p className="text-lg font-black text-[#0A0B0F]">Final Score: {score}</p>
            <button
              type="button"
              onClick={resetGame}
              className="px-4 py-2 rounded-xl bg-[#0052FF] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Play Again</span>
            </button>
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-500 flex items-center justify-between">
        <span>Catch green <strong className="text-emerald-700 font-mono">200</strong> packets, dodge <strong className="text-rose-600 font-mono">{mode}</strong> bugs</span>
        <span className="inline-flex items-center space-x-1 text-slate-400">
          <Play size={10} />
          <span>Mouse / Arrows</span>
        </span>
      </p>
    </div>
  );
}
