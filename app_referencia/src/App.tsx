import { useEffect, useMemo, useRef, useState } from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { Columns2, Pause, Play, X } from "lucide-react";
import { FIN, hora, resumen, useBase, useDia, type Base, type Dia } from "@/torre/datos";
import { MapaVuelos } from "@/torre/MapaVuelos";
import { Cronologia } from "@/torre/Cronologia";

const DIAS = [
    { d: 12, nombre: "Viernes 12", sub: "Una semana antes" },
    { d: 19, nombre: "Viernes 19", sub: "El día del apagón" },
    { d: 26, nombre: "Viernes 26", sub: "Una semana después" },
];
const VEL = [10, 30, 60]; // minutos de simulación por segundo
// Estado inicial; la versión local lo cambia para las capturas.
const INI = { t: 0, play: true, comparar: false, cia: null as string | null, aero: null as string | null, ...(globalThis as { __ini?: object }).__ini };
const nf = new Intl.NumberFormat("es-ES", { useGrouping: "always" as unknown as boolean });

function Cifra({ v }: { v: number }) {
    const mv = useMotionValue(v);
    const txt = useTransform(mv, x => nf.format(Math.round(x)));
    useEffect(() => animate(mv, v, { duration: 0.25 }).stop, [v, mv]);
    return <motion.span>{txt}</motion.span>;
}

function Dato({ nombre, v, color, otro }: { nombre: string; v: number; color?: string; otro?: number }) {
    return (
        <div className="border-t border-border py-2">
            <p className="text-200 text-muted-foreground">{nombre}</p>
            <div className="flex items-baseline justify-between gap-3">
                <p className="font-numeric text-hero-900 font-semibold leading-hero-900 tabular-nums" style={{ color }}><Cifra v={v} /></p>
                {otro !== undefined && <p className="font-numeric text-400 tabular-nums text-muted-foreground">{nf.format(otro)} el 26</p>}
            </div>
        </div>
    );
}

const Aviso = ({ texto }: { texto: string }) => <div className="grid h-full place-items-center bg-background text-400 text-muted-foreground">{texto}</div>;

export default function App() {
    const { base, error } = useBase();
    const [dia, setDia] = useState(19);
    const sel = useDia(dia, base), normal = useDia(26, base), apagon = useDia(19, base);
    const fallo = error ?? sel.error ?? normal.error ?? apagon.error;
    if (fallo) return <Aviso texto={`No se pudo leer el modelo: ${fallo.message}`} />;
    if (!base || !sel.datos || !normal.datos || !apagon.datos) return <Aviso texto="Cargando los vuelos del modelo semántico…" />;
    return <Torre base={base} dia={dia} setDia={setDia} sel={sel.datos} normal={normal.datos} apagon={apagon.datos} />;
}

interface TorreProps { base: Base; dia: number; setDia: (d: number) => void; sel: Dia; normal: Dia; apagon: Dia }

function Torre({ base, dia, setDia, sel, normal, apagon }: TorreProps) {
    const reloj = useRef(INI.t);
    const [t, setT] = useState(INI.t);
    const [play, setPlay] = useState(INI.play);
    const [vel, setVel] = useState(1);
    const [comparar, setComparar] = useState(INI.comparar);
    const [cia, setCia] = useState<string | null>(INI.cia);
    const [aero, setAero] = useState<string | null>(INI.aero);

    useEffect(() => {
        if (!play) return;
        let raf = 0, antes = performance.now(), ult = 0;
        const paso = (a: number) => {
            reloj.current = Math.min(FIN, reloj.current + (Math.min(100, a - antes) / 1000) * VEL[vel]);
            antes = a;
            if (a - ult > 100) { ult = a; setT(reloj.current); }
            if (reloj.current >= FIN) { setPlay(false); setT(FIN); } else raf = requestAnimationFrame(paso);
        };
        raf = requestAnimationFrame(paso);
        return () => cancelAnimationFrame(raf);
    }, [play, vel]);

    const ir = (m: number) => { reloj.current = m; setT(m); };
    const activo = comparar ? apagon : sel;
    const r = useMemo(() => resumen(activo, t, cia, aero), [activo, t, cia, aero]);
    const rn = useMemo(() => resumen(normal, t, cia, aero), [normal, t, cia, aero]);
    const ranking = useMemo(() => [...r.porCia].sort((a, b) => b[1].c - a[1].c || b[1].p - a[1].p).slice(0, 7), [r]);
    const tope = Math.max(1, ...ranking.map(x => x[1].c));
    const A = aero ? base.aeropuertos.get(aero) : undefined;
    const verNormal = comparar || dia !== 26;

    return (
        <div className="flex h-full flex-col bg-background text-foreground">
            <header className="flex items-center gap-8 px-6 pt-4">
                <div className="shrink-0">
                    <h1 className="font-page-title text-hero-800 font-semibold uppercase leading-hero-800 text-emphasis-foreground">Torre de control</h1>
                    <p className="text-200 text-muted-foreground">Vuelos nacionales de EE. UU., julio de 2024</p>
                </div>
                <div className="flex items-baseline gap-3">
                    <p className="font-monospace text-hero-1000 font-medium leading-hero-900 tracking-tight tabular-nums">{hora(t)}</p>
                    <p className="w-28 text-200 leading-200 text-muted-foreground">{t >= 1440 ? "del sábado, " : ""}hora de Nueva York</p>
                </div>
                <nav className="ml-auto flex items-center gap-2">
                    {DIAS.map(x => (
                        <button key={x.d} disabled={comparar} onClick={() => setDia(x.d)} aria-pressed={!comparar && dia === x.d}
                            className={`rounded-md px-4 py-2 text-left transition-colors disabled:opacity-40 ${!comparar && dia === x.d ? "bg-foreground text-background" : "bg-muted hover:bg-accent"}`}>
                            <span className="block text-300 font-semibold leading-300">{x.nombre}</span>
                            <span className="block text-100 opacity-80">{x.sub}</span>
                        </button>
                    ))}
                    <button onClick={() => setComparar(c => !c)} aria-pressed={comparar}
                        className={`ml-2 flex items-center gap-2 rounded-md px-4 py-3.5 text-300 font-semibold leading-300 ${comparar ? "bg-tarde text-background" : "bg-muted hover:bg-accent"}`}>
                        <Columns2 className="icon-size-300" />Comparar 19 y 26
                    </button>
                </nav>
            </header>

            <main className="flex min-h-0 flex-1">
                <div className="flex min-w-0 flex-1">
                    {comparar ? (
                        <>
                            <MapaVuelos base={base} dia={apagon} reloj={reloj} cia={cia} aero={aero} onAero={setAero} titulo="Viernes 19" sub="El día del apagón" />
                            <div className="my-6 w-px bg-border" />
                            <MapaVuelos base={base} dia={normal} reloj={reloj} cia={cia} aero={aero} onAero={setAero} titulo="Viernes 26" sub="Una semana después" />
                        </>
                    ) : <MapaVuelos base={base} dia={sel} reloj={reloj} cia={cia} aero={aero} onAero={setAero} />}
                </div>
                <aside className="flex w-[320px] shrink-0 flex-col overflow-y-auto px-6 pt-4">
                    {(A || cia) && (
                        <button onClick={() => { setAero(null); setCia(null); }} className="mb-2 flex items-center justify-between rounded-md bg-muted px-3 py-2 text-left text-300">
                            <span>{[A && `${A.ciudad} (${A.id})`, cia && base.companias.get(cia)].filter(Boolean).join(" · ")}</span>
                            <X className="icon-size-200 shrink-0" />
                        </button>
                    )}
                    <Dato nombre="En el aire ahora" v={r.aire} otro={verNormal ? rn.aire : undefined} color="var(--color-vuelo)" />
                    <Dato nombre="Cancelados hasta ahora" v={r.canc} otro={verNormal ? rn.canc : undefined} color="var(--color-cancelado)" />
                    <Dato nombre="Llegadas con retraso, %" v={r.pctTarde * 100} otro={verNormal ? Math.round(rn.pctTarde * 100) : undefined} color="var(--color-tarde)" />
                    <p className="border-t border-border pt-3 text-200 text-muted-foreground">Cancelados por aerolínea (clic para filtrar)</p>
                    <ul className="mt-1">
                        {ranking.map(([id, x]) => (
                            <motion.li key={id} layout transition={{ type: "spring", stiffness: 260, damping: 32 }}>
                                <button onClick={() => setCia(c => (c === id ? null : id))} aria-pressed={cia === id} className={`block w-full py-1 text-left ${cia && cia !== id ? "opacity-40" : ""}`}>
                                    <span className="flex justify-between text-300 leading-300">
                                        <span>{base.companias.get(id)}</span>
                                        <span className="tabular-nums">{nf.format(x.c)}<span className="ml-2 inline-block w-10 text-right text-200 text-muted-foreground">{x.p ? Math.round((x.c / x.p) * 100) : 0} %</span></span>
                                    </span>
                                    <span className="mt-1 block h-1.5 bg-muted"><span className="block h-full bg-cancelado" style={{ width: `${(x.c / tope) * 100}%` }} /></span>
                                </button>
                            </motion.li>
                        ))}
                    </ul>
                </aside>
            </main>

            <footer className="flex items-center gap-5 px-6 pb-3 pt-2">
                <button onClick={() => { if (t >= FIN) ir(0); setPlay(p => !p); }} aria-label={play ? "Pausa" : "Reproducir"} className="grid size-14 shrink-0 place-items-center rounded-full bg-foreground text-background">
                    {play ? <Pause className="icon-size-400" /> : <Play className="icon-size-400" />}
                </button>
                <button onClick={() => setVel(v => (v + 1) % VEL.length)} className="w-14 shrink-0 rounded-md bg-muted py-2 text-300 font-semibold" aria-label="Velocidad">{["1×", "3×", "6×"][vel]}</button>
                <Cronologia dia={activo} normal={verNormal ? normal : undefined} t={t} evento={comparar || dia === 19} onT={ir} />
                <p className="w-64 shrink-0 text-100 leading-100 text-muted-foreground">
                    <span className="text-vuelo">●</span> a tiempo<span className="ml-2 text-tarde">●</span> con retraso<span className="ml-2 text-cancelado">●</span> cancelado<br />
                    Línea discontinua: viernes 26. Fuente: BTS, On-Time Performance.
                </p>
            </footer>
        </div>
    );
}
