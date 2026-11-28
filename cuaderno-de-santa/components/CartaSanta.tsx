'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { type Carta, cartas, ERRORES } from '@/lib/data';
import { campanitas } from '@/lib/sonido';
import { EnvioEpico } from './EnvioEpico';
import { SantaVoz } from './SantaVoz';

type Fase = 'confirmar' | 'epico' | 'error';

function leido(clave: string): boolean {
  try {
    return window.localStorage.getItem(clave) === '1';
  } catch {
    return false;
  }
}
function marcarLeido(clave: string) {
  try {
    window.localStorage.setItem(clave, '1');
  } catch {
    /* ignorar */
  }
}

/** Carta a Santa: se escribe en papel, se sella, vuela al Polo Norte y, cuando los papás responden, llega una carta de vuelta. */
export function CartaSanta({ slug, nombre, noLee, onCarta }: { slug: string; nombre: string; noLee: boolean; onCarta?: (c: Carta | null) => void }) {
  const [carta, setCarta] = useState<Carta | null>(null);
  const [cargada, setCargada] = useState(false);
  const [deseo, setDeseo] = useState('');
  const [promesa, setPromesa] = useState('');
  const [texto, setTexto] = useState('');
  const [fase, setFase] = useState<Fase | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [ayuda, setAyuda] = useState(false); // papá o mamá escriben con el niño que aún no lee
  const tocado = useRef(false);
  const usaForm = !noLee || ayuda;

  const cargar = useCallback(async () => {
    const c = await cartas.mia(slug);
    setCarta(c);
    onCarta?.(c);
    setCargada(true);
    if (c && !tocado.current) {
      setDeseo(c.deseo);
      setPromesa(c.promesa);
      setTexto(c.texto);
    }
  }, [slug, onCarta]);

  useEffect(() => {
    void cargar();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible' && !fase) void cargar();
    }, 45_000);
    return () => clearInterval(t);
  }, [cargar, fase]);

  const editar = (f: (v: string) => void) => (e: { target: { value: string } }) => {
    tocado.current = true;
    f(e.target.value);
  };

  async function borrador() {
    const r = await cartas.guardar(slug, deseo, promesa, texto, false);
    setMsg(r.ok ? '✏️ Guardado. Puedes seguir luego.' : (ERRORES[r.error ?? 'red'] ?? ERRORES.red));
  }

  // Los pequeños no escriben: papá o mamá dejan la carta guardada y ellos la envían con su botón.
  const enviarCarta = () => (usaForm ? cartas.guardar(slug, deseo, promesa, texto, true) : cartas.guardar(slug, carta?.deseo ?? '', carta?.promesa ?? '', carta?.texto ?? '', true));

  if (!cargada) return null;

  const enviada = !!carta?.enviada_at;
  const claveResp = `santa-resp-${slug}-${carta?.respondida_at ?? ''}`;
  const sinAbrir = !!carta?.respondida && !leido(claveResp);

  return (
    <>
      {/* Carta de vuelta del Polo Norte */}
      {carta?.respondida && (
        <section className={`card p-4 text-center ${sinAbrir ? 'sobre-llega' : ''}`} style={{ borderColor: 'rgba(255,200,87,0.5)' }} aria-label="Carta del Polo Norte">
          <p className="text-5xl" aria-hidden>{sinAbrir ? '📬' : '✉️'}</p>
          <h2 className="mt-1 text-lg font-semibold">{sinAbrir ? '¡Te llegó una carta del Polo Norte!' : 'Tu carta del Polo Norte'}</h2>
          <button
            onClick={() => {
              setAbierta(true);
              marcarLeido(claveResp);
              campanitas(false);
            }}
            className="mt-3 min-h-12 w-full rounded-2xl bg-gold px-5 text-lg font-semibold text-night-900 active:scale-95"
          >
            {sinAbrir ? 'Abrir mi carta' : 'Volver a leerla'}
          </button>
        </section>
      )}

      {/* La carta que escribió */}
      <section className="card p-4" aria-label="Tu carta a Santa">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold">
          <span aria-hidden>✉️</span> Tu carta a Santa
        </h2>

        {enviada ? (
          <div className="text-sm">
            <p className="text-gold-soft">
              🛷 Tu carta viajó al Polo Norte el {new Date(carta!.enviada_at!).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}. Los duendes la están leyendo.
            </p>
            <p className="mt-2 text-muted">Santa guarda lo que pediste, pero también mira cómo te portas cada día.</p>
          </div>
        ) : !usaForm ? (
          carta?.deseo ? (
            <div className="text-center">
              <p className="text-lg">¡Tu carta está lista! Mamá y papá escribieron lo que les dijiste. 🎅</p>
              <SantaVoz texto={`Querido Santa. Lo que más quiero es ${carta.deseo}. ${carta.promesa ? `Prometo ${carta.promesa}.` : ''} ${carta.texto}. Con cariño, ${nombre}.`} grande />
              <button onClick={() => setFase('confirmar')} className="mt-3 min-h-14 w-full rounded-2xl bg-gold text-xl font-semibold text-night-900 active:scale-95">
                ✉️ ¡Enviar mi carta!
              </button>
              <button onClick={() => setAyuda(true)} className="mt-2 min-h-11 w-full rounded-2xl bg-white/10 text-sm active:scale-95">✍️ Cambiar algo con mamá o papá</button>
            </div>
          ) : (
            <div className="text-center">
              <p className="text-lg">Cuéntales a mamá o a papá qué le quieres pedir a Santa y ellos escriben tu carta. 🎅</p>
              <button onClick={() => setAyuda(true)} className="mt-3 min-h-14 w-full rounded-2xl bg-gold text-xl font-semibold text-night-900 active:scale-95">
                ✍️ Escribir mi carta con mamá o papá
              </button>
            </div>
          )
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              {noLee ? `Mamá o papá: escriban lo que ${nombre} les vaya diciendo. ` : ''}Los duendes leen la carta y se la cuentan a Santa. Una vez enviada, ya no se puede cambiar.
            </p>
            <div className="carta-papel flex flex-col gap-3 rounded-2xl p-4">
              <label className="text-sm font-semibold">
                Querido Santa, lo que más quiero es…
                <input value={deseo} onChange={editar(setDeseo)} maxLength={80} placeholder="un regalo, una cosa que sueñas" className="carta-campo mt-1 min-h-12 w-full rounded-xl px-3 text-base font-normal" />
              </label>
              <label className="text-sm font-semibold">
                Este mes prometo…
                <input value={promesa} onChange={editar(setPromesa)} maxLength={100} placeholder="algo en lo que vas a mejorar" className="carta-campo mt-1 min-h-12 w-full rounded-xl px-3 text-base font-normal" />
              </label>
              <label className="text-sm font-semibold">
                Quiero contarte que…
                <textarea value={texto} onChange={editar(setTexto)} maxLength={900} rows={4} placeholder="lo que quieras decirle a Santa" className="carta-campo mt-1 w-full rounded-xl px-3 py-2 text-base font-normal" />
              </label>
              <p className="text-right text-xs opacity-70">Con cariño, {nombre}</p>
            </div>
            {msg && <p className="text-sm text-gold" role="status">{msg}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => void borrador()} disabled={!deseo && !promesa && !texto} className="min-h-12 rounded-2xl bg-white/10 font-medium active:scale-95 disabled:opacity-40">
                Guardar para después
              </button>
              <button onClick={() => setFase('confirmar')} disabled={!deseo.trim()} className="min-h-12 rounded-2xl bg-gold font-semibold text-night-900 active:scale-95 disabled:opacity-40">
                Sellar y enviar
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Ceremonia de envío */}
      {fase === 'confirmar' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-night-950/95 px-6 text-center" role="dialog" aria-modal="true" aria-label="Enviar la carta al Polo Norte">
          <div className="max-w-sm">
            <p className="text-6xl" aria-hidden>📜</p>
            <h2 className="mt-3 text-2xl font-semibold">¿Lista para enviarla?</h2>
            <p className="mt-2 text-muted">Cuando la selles, viaja al Polo Norte y ya no se puede cambiar.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button onClick={() => setFase(null)} className="min-h-12 rounded-2xl bg-white/10 font-medium active:scale-95">Revisar otra vez</button>
              <button onClick={() => setFase('epico')} className="min-h-12 rounded-2xl bg-gold font-semibold text-night-900 active:scale-95">¡Sí, enviar!</button>
            </div>
          </div>
        </div>
      )}
      {fase === 'epico' && (
        <EnvioEpico
          nombre={nombre}
          enviar={enviarCarta}
          alFallar={(m) => {
            setMsg(m);
            setFase('error');
          }}
          alTerminar={() => {
            setFase(null);
            void cargar();
          }}
        />
      )}
      {fase === 'error' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-night-950/95 px-6 text-center" role="alertdialog" aria-modal="true">
          <div className="max-w-sm">
            <p className="text-5xl" aria-hidden>🪨</p>
            <p className="mt-3 text-lg">{msg}</p>
            <button onClick={() => setFase(null)} className="mt-5 min-h-12 w-full rounded-2xl bg-white/10 font-medium active:scale-95">Volver a mi carta</button>
          </div>
        </div>
      )}

      {/* Apertura de la carta del Polo Norte */}
      {abierta && carta?.respuesta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-night-950/95 p-5" role="dialog" aria-modal="true" aria-label="Carta del Polo Norte">
          <div className="carta-papel abrir-carta w-full max-w-md rounded-3xl p-6">
            <p className="text-center text-4xl" aria-hidden>🎅</p>
            <h2 className="mt-1 text-center text-xl font-semibold">Desde el Polo Norte</h2>
            <p className="mt-3 whitespace-pre-wrap text-lg leading-relaxed">{carta.respuesta}</p>
            <p className="mt-4 text-right text-sm opacity-70">Tus amigos los duendes de Santa 🧝</p>
            <div className="mt-4 text-night-900">
              <SantaVoz texto={carta.respuesta} grande={noLee} />
            </div>
            <button
              onClick={() => setAbierta(false)}
              className="mt-3 min-h-12 w-full rounded-2xl bg-night-900/90 font-semibold text-gold-soft active:scale-95"
            >
              Guardar mi carta
            </button>
          </div>
        </div>
      )}
    </>
  );
}
