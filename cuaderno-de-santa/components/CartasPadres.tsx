'use client';

import { useCallback, useEffect, useState } from 'react';
import { type CartaPadres, cartas, ERRORES } from '@/lib/data';

function borrador(c: CartaPadres): string {
  const l = [`¡Hola, ${c.nombre}! Los duendes del Polo Norte leyeron tu carta con muchísima atención.`];
  if (c.deseo) l.push(`Vimos que sueñas con ${c.deseo}. Santa lo anotó en su libreta.`);
  if (c.promesa) l.push(`También leímos tu promesa: ${c.promesa}. Los duendes estarán mirando cómo la cumples, día a día.`);
  l.push('Santa decide el 24 de diciembre, y para eso mira todo el cuaderno. Sigue brillando.');
  return l.join('\n\n');
}

function Editor({ c, token, alCambiar, fallo }: { c: CartaPadres; token: string; alCambiar: () => Promise<void>; fallo: (e?: string) => void }) {
  const enviada = !!c.enviada_at;
  const [deseo, setDeseo] = useState(c.deseo ?? '');
  const [promesa, setPromesa] = useState(c.promesa ?? '');
  const [texto, setTexto] = useState(c.texto ?? '');
  const [resp, setResp] = useState(c.respuesta ?? '');
  const [ocupado, setOcupado] = useState(false);
  const [ok, setOk] = useState<string | null>(null);

  async function guardarPorEl(enviar: boolean) {
    setOcupado(true);
    const r = await cartas.guardarPadres(token, c.slug, deseo, promesa, texto, enviar);
    setOcupado(false);
    if (!r.ok) return fallo(r.error);
    setOk(enviar ? 'Carta enviada al Polo Norte ✉️' : 'Guardada');
    await alCambiar();
  }

  async function responder() {
    setOcupado(true);
    const r = await cartas.responder(token, c.slug, resp);
    setOcupado(false);
    if (!r.ok) return fallo(r.error);
    setOk(resp.trim() ? `Respuesta entregada: ${c.nombre} verá el sobre 📬` : 'Respuesta retirada');
    await alCambiar();
  }

  return (
    <div className="border-b border-white/10 pb-4 last:border-0 last:pb-0">
      <p className="mb-2 flex items-center gap-2 font-semibold">
        <span aria-hidden className="text-2xl">{c.emoji}</span> {c.nombre}
        <span className="pill ml-auto" style={{ background: enviada ? 'rgba(124,240,192,0.15)' : 'rgba(255,255,255,0.08)', color: enviada ? '#7cf0c0' : '#a8b3e2' }}>
          {!enviada ? 'sin enviar' : c.respondida_at ? 'respondida' : 'esperando respuesta'}
        </span>
      </p>

      {enviada ? (
        <>
          <dl className="rounded-2xl bg-white/5 p-3 text-sm">
            <dt className="text-xs text-muted">Lo que más quiere</dt>
            <dd className="mb-2">{c.deseo || '—'}</dd>
            <dt className="text-xs text-muted">Promete</dt>
            <dd className="mb-2">{c.promesa || '—'}</dd>
            {c.texto && (
              <>
                <dt className="text-xs text-muted">Le cuenta a Santa</dt>
                <dd className="whitespace-pre-wrap">{c.texto}</dd>
              </>
            )}
          </dl>
          <label className="mt-3 block text-xs text-muted">
            Respuesta del Polo Norte (llega como un sobre que {c.nombre} abre)
            <textarea value={resp} onChange={(e) => { setResp(e.target.value); setOk(null); }} rows={6} maxLength={1200} className="mt-1 w-full rounded-xl bg-white/10 px-3 py-2 text-base text-ink" />
          </label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={() => { setResp(borrador(c)); setOk(null); }} className="min-h-12 rounded-2xl bg-white/10 text-sm font-medium active:scale-95">✨ Sugerir borrador</button>
            <button onClick={() => void responder()} disabled={ocupado || (!resp.trim() && !c.respuesta)} className="min-h-12 rounded-2xl bg-gold text-sm font-semibold text-night-900 active:scale-95 disabled:opacity-40">
              {resp.trim() ? '📬 Entregar' : 'Retirar'}
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted">Aún no la envía. Si es Anthony, escríbela tú con lo que te dicte y toca «Guardar»: en su pantalla le aparecerá el botón para enviarla él mismo, con toda la animación.</p>
          <input value={deseo} onChange={(e) => setDeseo(e.target.value)} maxLength={80} placeholder="Lo que más quiere…" className="min-h-12 rounded-xl bg-white/10 px-3 text-ink" />
          <input value={promesa} onChange={(e) => setPromesa(e.target.value)} maxLength={100} placeholder="Promete…" className="min-h-12 rounded-xl bg-white/10 px-3 text-ink" />
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={900} rows={3} placeholder="Le cuenta a Santa…" className="rounded-xl bg-white/10 px-3 py-2 text-ink" />
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => void guardarPorEl(false)} disabled={ocupado} className="min-h-12 rounded-2xl bg-white/10 text-sm font-medium active:scale-95 disabled:opacity-40">Guardar</button>
            <button onClick={() => void guardarPorEl(true)} disabled={ocupado || !deseo.trim()} className="min-h-12 rounded-2xl bg-gold text-sm font-semibold text-night-900 active:scale-95 disabled:opacity-40">Enviar por {c.nombre}</button>
          </div>
        </div>
      )}
      {ok && <p className="mt-2 text-sm text-gold" role="status">{ok}</p>}
    </div>
  );
}

export function CartasPadres({ token, onBloquear }: { token: string; onBloquear: (m?: string) => void }) {
  const [lista, setLista] = useState<CartaPadres[]>([]);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const r = await cartas.padres(token);
    if (r.error === 'sesion') return onBloquear(ERRORES.sesion);
    if (!r.ok) return setError(ERRORES[r.error ?? 'red'] ?? ERRORES.red);
    setError(null);
    setLista(r.cartas);
  }, [token, onBloquear]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const fallo = (e?: string) => {
    if (e === 'sesion') return onBloquear(ERRORES.sesion);
    setError(ERRORES[e ?? 'red'] ?? ERRORES.red);
  };
  const sinResponder = lista.filter((c) => c.enviada_at && !c.respondida_at).length;

  return (
    <details className="card p-4" open={sinResponder > 0}>
      <summary className="cursor-pointer text-sm font-semibold uppercase tracking-wider text-muted">
        ✉️ Cartas a Santa{sinResponder > 0 ? ` · ${sinResponder} por responder` : ''}
      </summary>
      <div className="mt-3 flex flex-col gap-4">
        {error && <p className="text-sm text-coal" role="alert">{error}</p>}
        {lista.map((c) => (
          <Editor key={`${c.slug}${c.enviada_at ?? ''}${c.respondida_at ?? ''}`} c={c} token={token} alCambiar={cargar} fallo={fallo} />
        ))}
      </div>
    </details>
  );
}
