'use client';

import { useEffect, useRef, useState } from 'react';
import { ERRORES, type Resp } from '@/lib/data';
import { campanitas, cascabeles, estallido, santaHabla, whoosh } from '@/lib/sonido';

type Particula = { x: number; y: number; vx: number; vy: number; vida: number; max: number; r: number; color: string; g: number; rot: number; vr: number; tipo: 'chispa' | 'estrella' | 'linea' };
type Anillo = { x: number; y: number; r: number; vida: number; max: number };
type Hito = { t: number; hecho: boolean; id?: string; fn: () => void };

const COLORES = ['#ffe6a3', '#ffc857', '#ffffff', '#9be7ff', '#ffb3d9', '#b9f5d0'];
const DORADOS = ['#ffe6a3', '#ffc857', '#fff3c4', '#ffffff'];
const MAX_PARTICULAS = 650;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const bez = (a: number, b: number, c: number, d: number, u: number) => {
  const v = 1 - u;
  return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
};
const suave = (u: number) => u * u * (3 - 2 * u);

function dibujaEstrella(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 === 0 ? r : r * 0.32;
    const a = rot + (i * Math.PI) / 4;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * La carta se dobla en 3D, entra en un sobre, se sella con una estrella, vuela dejando una estela
 * de luz hasta encontrarse con el trineo y estalla en fuegos artificiales sobre una aurora.
 * `enviar` se llama al empezar; la escena se detiene justo antes del sello hasta que responda.
 */
export function EnvioEpico({ nombre, enviar, alTerminar, alFallar }: { nombre: string; enviar: () => Promise<Resp>; alTerminar: () => void; alFallar: (msg: string) => void }) {
  const raiz = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const vuelo = useRef<HTMLDivElement>(null);
  const trineo = useRef<HTMLDivElement>(null);
  const salto = useRef<() => void>(() => {});
  const props = useRef({ enviar, alFallar, nombre });
  props.current = { enviar, alFallar, nombre };

  const [leyenda, setLeyenda] = useState('');
  const [fin, setFin] = useState(false);
  const [listo, setListo] = useState(false);
  const [saltable, setSaltable] = useState(false);

  useEffect(() => {
    const el = raiz.current!;
    const cv = lienzo.current!;
    const ctx = cv.getContext('2d')!;
    const reducido = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let vivo = true;
    let raf = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let w = 0;
    let h = 0;

    const resultado: { listo: boolean; ok: boolean; msg: string } = { listo: false, ok: false, msg: ERRORES.red };
    void props.current
      .enviar()
      .then((r) => {
        resultado.listo = true;
        resultado.ok = r.ok;
        resultado.msg = ERRORES[r.error ?? 'red'] ?? ERRORES.red;
      })
      .catch(() => {
        resultado.listo = true;
      });

    const ajustar = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      el.style.setProperty('--s', String(Math.min(1.15, Math.max(0.6, Math.min(w / 390, h / 760)))));
    };
    ajustar();
    window.addEventListener('resize', ajustar);

    const poner = (...c: string[]) => el.classList.add(...c);
    const nombreNino = props.current.nombre;

    // Final sin animación para quien pidió menos movimiento
    if (reducido) {
      const esperar = setInterval(() => {
        if (!resultado.listo) return;
        clearInterval(esperar);
        if (!resultado.ok) return props.current.alFallar(resultado.msg);
        poner('f-final');
        setFin(true);
        setListo(true);
      }, 120);
      return () => {
        clearInterval(esperar);
        window.removeEventListener('resize', ajustar);
      };
    }

    const estrellas = Array.from({ length: 240 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.3, 1.7), ph: rnd(0, 6.28), sp: rnd(0.6, 2.6) }));
    const parts: Particula[] = [];
    const anillos: Anillo[] = [];

    const brote = (x: number, y: number, n: number, v0: number, v1: number, vida: number, r0: number, r1: number, g: number, pEstrella: number, cols = COLORES) => {
      for (let i = 0; i < n && parts.length < MAX_PARTICULAS; i++) {
        const a = rnd(0, Math.PI * 2);
        const v = rnd(v0, v1);
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: rnd(vida * 0.6, vida), max: vida, r: rnd(r0, r1), color: cols[Math.floor(Math.random() * cols.length)], g, rot: rnd(0, 6.28), vr: rnd(-5, 5), tipo: Math.random() < pEstrella ? 'estrella' : 'chispa' });
      }
    };
    const anillo = (x: number, y: number) => anillos.push({ x, y, r: 10, vida: 0.8, max: 0.8 });
    const sacudir = () => {
      el.classList.add('ep-shake');
      timers.push(setTimeout(() => el.classList.remove('ep-shake'), 460));
    };

    // Geometría del vuelo (en píxeles de pantalla; el sobre nace en el centro)
    const destino = () => ({ x: 0.3 * w - w / 2, y: 0.2 * h - h / 2 });
    const T_VUELO = 5400;
    const T_ENCUENTRO = 8200;
    const T_TRINEO = 5000;
    const u0 = (1.15 * w - 0.3 * w) / (1.4 * w);
    const DUR_TRINEO = (T_ENCUENTRO - T_TRINEO) / u0;

    let selloHecho = false;
    const hitos: Hito[] = [
      { t: 0, hecho: false, fn: () => { poner('f-entra'); setLeyenda('Tu carta está lista, ' + nombreNino + '…'); } },
      { t: 900, hecho: false, fn: () => { poner('f-pliega1'); setLeyenda('Doblando tu carta…'); } },
      { t: 1500, hecho: false, fn: () => { poner('f-pliega2'); setSaltable(true); } },
      { t: 2200, hecho: false, fn: () => { poner('f-sobre'); setLeyenda('Un sobre del Polo Norte…'); } },
      { t: 2800, hecho: false, fn: () => { poner('f-mete'); setLeyenda('La guardamos con cuidado…'); } },
      { t: 3500, hecho: false, fn: () => poner('f-cierra') },
      {
        t: 4400,
        hecho: false,
        id: 'sello',
        fn: () => {
          selloHecho = true;
          poner('f-sello');
          setLeyenda('¡Sellada con una estrella!');
          campanitas(false);
          navigator.vibrate?.(45);
          sacudir();
          brote(w / 2, h / 2 + 8, 95, 120, 420, 1.3, 1, 2.6, 220, 0.18, DORADOS);
          anillo(w / 2, h / 2 + 8);
        },
      },
      { t: T_VUELO, hecho: false, fn: () => { poner('f-vuela'); setLeyenda('Los duendes se la llevan…'); whoosh(); cascabeles(4); } },
      {
        t: T_ENCUENTRO,
        hecho: false,
        fn: () => {
          const d = destino();
          const x = w / 2 + d.x;
          const y = h / 2 + d.y;
          if (vuelo.current) vuelo.current.style.opacity = '0';
          estallido();
          campanitas(true);
          navigator.vibrate?.([40, 40, 80]);
          sacudir();
          brote(x, y, 170, 140, 560, 1.6, 1, 3, 120, 0.3);
          anillo(x, y);
          timers.push(setTimeout(() => anillo(x, y), 160));
          poner('f-final');
          setLeyenda('');
          setFin(true);
          santaHabla(`¡Carta recibida, ${nombreNino}! Los duendes la llevan al Polo Norte.`);
        },
      },
      { t: 8500, hecho: false, fn: () => brote(rnd(0.2, 0.8) * w, rnd(0.12, 0.4) * h, 80, 60, 320, 1.8, 1, 2.8, 140, 0.3) },
      { t: 9000, hecho: false, fn: () => { estallido(); brote(rnd(0.15, 0.85) * w, rnd(0.12, 0.45) * h, 90, 60, 340, 1.8, 1, 2.8, 140, 0.3); } },
      { t: 9500, hecho: false, fn: () => brote(rnd(0.15, 0.85) * w, rnd(0.1, 0.4) * h, 80, 60, 300, 1.8, 1, 2.8, 140, 0.35) },
      { t: 9800, hecho: false, fn: () => setListo(true) },
    ];

    let t = 0;
    let ultimo = performance.now();
    let desp = 0;
    let trineoEmitido = 0;
    salto.current = () => {
      if (t < T_ENCUENTRO - 1) t = T_ENCUENTRO - 1;
    };

    const frame = (now: number) => {
      if (!vivo) return;
      const dt = Math.min(0.05, (now - ultimo) / 1000);
      ultimo = now;
      t += dt * 1000;
      if (!selloHecho && t > 4400) {
        if (resultado.listo && !resultado.ok) {
          vivo = false;
          props.current.alFallar(resultado.msg);
          return;
        }
        if (!resultado.listo) t = 4400; // esperamos la respuesta antes de sellar
      }
      for (const hi of hitos) {
        if (!hi.hecho && t >= hi.t) {
          hi.hecho = true;
          hi.fn();
        }
      }

      ctx.clearRect(0, 0, w, h);

      // Estrellas que parpadean; al volar el cielo baja: sensación de ascenso
      const subida = t > T_VUELO ? Math.min(1, (t - T_VUELO) / 1400) : 0;
      desp += dt * (subida * 300 + 6);
      ctx.globalCompositeOperation = 'source-over';
      for (const s of estrellas) {
        const a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin((now / 1000) * s.sp + s.ph));
        const y = (s.y * h + desp * (0.4 + s.r * 0.5)) % h;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x * w, y, s.r, s.r + (subida > 0 ? subida * s.r * 5 : 0));
      }
      ctx.globalAlpha = 1;

      // Estrellas fugaces
      if (t > 500 && Math.random() < dt * 1.1 && parts.length < MAX_PARTICULAS) {
        parts.push({ x: rnd(0.3, 1.1) * w, y: rnd(-0.05, 0.4) * h, vx: -rnd(380, 620), vy: rnd(160, 300), vida: 0.7, max: 0.7, r: 1.6, color: '#ffffff', g: 0, rot: 0, vr: 0, tipo: 'linea' });
      }

      // Sobre en vuelo: curva con estela de luz
      if (t >= T_VUELO && t < T_ENCUENTRO && vuelo.current) {
        const u = (t - T_VUELO) / (T_ENCUENTRO - T_VUELO);
        const e = suave(u);
        const d = destino();
        const px = bez(0, 0.3 * w, -0.05 * w, d.x, e);
        const py = bez(0, -0.05 * h, -0.3 * h, d.y, e);
        const rot = 24 * Math.sin(e * Math.PI) - e * 12;
        vuelo.current.style.transform = `translate(${px}px, ${py}px) rotate(${rot}deg) scale(${1 - 0.82 * e})`;
        const sx = w / 2 + px;
        const sy = h / 2 + py;
        for (let i = 0; i < 4 && parts.length < MAX_PARTICULAS; i++) {
          parts.push({ x: sx + rnd(-8, 8), y: sy + rnd(-8, 8), vx: rnd(-45, 45), vy: rnd(-45, 45), vida: rnd(0.5, 1.1), max: 1.1, r: rnd(1, 2.8), color: DORADOS[Math.floor(Math.random() * DORADOS.length)], g: 30, rot: rnd(0, 6.28), vr: rnd(-4, 4), tipo: Math.random() < 0.22 ? 'estrella' : 'chispa' });
        }
      }

      // Trineo: cruza el cielo y se encuentra con la carta
      if (trineo.current) {
        const u = (t - T_TRINEO) / DUR_TRINEO;
        if (u >= 0 && u <= 1.05) {
          const x = 1.15 * w + (-0.25 * w - 1.15 * w) * u;
          const y = 0.2 * h + (u - u0) * 0.18 * h + Math.sin(u * 16) * 10;
          trineo.current.style.opacity = '1';
          trineo.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${-Math.atan(0.18 * h / (1.4 * w)) * 57.3}deg)`;
          if (t - trineoEmitido > 22 && parts.length < MAX_PARTICULAS) {
            trineoEmitido = t;
            parts.push({ x: x + 70, y: y + rnd(-6, 10), vx: rnd(20, 90), vy: rnd(-25, 25), vida: 0.9, max: 0.9, r: rnd(1.2, 3), color: DORADOS[Math.floor(Math.random() * DORADOS.length)], g: 18, rot: rnd(0, 6.28), vr: 3, tipo: Math.random() < 0.3 ? 'estrella' : 'chispa' });
          }
        } else if (u > 1.05) {
          trineo.current.style.opacity = '0';
        }
      }

      // Partículas (brillo aditivo)
      ctx.globalCompositeOperation = 'lighter';
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vida -= dt;
        if (p.vida <= 0) {
          parts[i] = parts[parts.length - 1];
          parts.pop();
          continue;
        }
        p.vy += p.g * dt;
        p.vx *= 1 - 1.1 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        const k = p.vida / p.max;
        ctx.globalAlpha = Math.min(1, k * 1.4);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;
        if (p.tipo === 'linea') {
          ctx.lineWidth = p.r;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.12, p.y - p.vy * 0.12);
          ctx.stroke();
        } else if (p.tipo === 'estrella') {
          dibujaEstrella(ctx, p.x, p.y, p.r * 2.6 * (0.4 + k), p.rot);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (0.5 + k), 0, 6.283);
          ctx.fill();
          ctx.globalAlpha *= 0.25;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (0.5 + k) * 2.6, 0, 6.283);
          ctx.fill();
        }
      }
      for (let i = anillos.length - 1; i >= 0; i--) {
        const a = anillos[i];
        a.vida -= dt;
        if (a.vida <= 0) {
          anillos.splice(i, 1);
          continue;
        }
        a.r += 520 * dt;
        ctx.globalAlpha = a.vida / a.max;
        ctx.strokeStyle = '#ffe6a3';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, 6.283);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      vivo = false;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', ajustar);
    };
  }, []);

  const Lineas = ({ n }: { n: number }) => (
    <>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className="ep-linea" style={{ width: `${62 + ((i * 37) % 34)}%` }} />
      ))}
    </>
  );

  return (
    <div ref={raiz} className="ep-raiz" role="dialog" aria-modal="true" aria-label="Enviando tu carta al Polo Norte">
      <div className="ep-aurora" aria-hidden />
      <div className="ep-luna" aria-hidden />
      <canvas ref={lienzo} aria-hidden className="ep-lienzo" />

      <div ref={vuelo} className="ep-vuelo" aria-hidden>
        <div className="ep-escena">
          <div className="ep-sp ep-fondo" />
          <div className="ep-carta">
            <div className="ep-mid">
              <div className="ep-cara ep-cara-mid"><Lineas n={4} /></div>
              <div className="ep-pan ep-top">
                <div className="ep-cara">
                  <b className="ep-saludo">Querido Santa:</b>
                  <Lineas n={3} />
                </div>
                <div className="ep-dorso" />
              </div>
              <div className="ep-pan ep-bot">
                <div className="ep-cara">
                  <Lineas n={2} />
                  <b className="ep-firma">Con cariño, {nombre} ⭐</b>
                </div>
                <div className="ep-dorso" />
              </div>
            </div>
          </div>
          <div className="ep-sp ep-frente" />
          <div className="ep-sp ep-solapa" />
          <div className="ep-sello">⭐</div>
        </div>
      </div>

      <div ref={trineo} className="ep-trineo" aria-hidden>🦌🦌🛷</div>

      {saltable && !fin && (
        <button onClick={() => salto.current()} className="ep-saltar">
          Saltar ⏭
        </button>
      )}
      <p className="ep-leyenda" aria-live="polite">{leyenda}</p>

      <div className={`ep-final ${fin ? 'ep-final-on' : ''}`}>
        <p className="ep-final-emoji" aria-hidden>🛷</p>
        <h2 className="text-4xl font-semibold text-gold">¡Carta enviada!</h2>
        <p className="mt-2 max-w-xs text-lg text-ink">Va camino al Polo Norte, {nombre}. Los duendes la leerán esta noche.</p>
        <p className="mt-2 max-w-xs text-sm text-muted">Quizás Santa te responda… ¡revisa por aquí!</p>
        {listo && (
          <button onClick={alTerminar} className="ep-listo mt-6 min-h-12 w-full max-w-xs rounded-2xl bg-gold px-6 text-lg font-semibold text-night-900 active:scale-95">
            Listo
          </button>
        )}
      </div>
    </div>
  );
}
