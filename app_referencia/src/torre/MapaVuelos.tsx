import { useEffect, useMemo, useRef } from "react";
import type { Base, Dia } from "./datos";
import type { Punto } from "./geo";

interface Props {
    base: Base; dia: Dia; reloj: React.RefObject<number>;
    cia: string | null; aero: string | null; onAero: (id: string | null) => void;
    titulo?: string; sub?: string;
}
const VISTA = { x0: -0.415, x1: 0.405, y0: -0.245, y1: 0.262 };
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export function MapaVuelos({ base, dia, reloj, cia, aero, onAero, titulo, sub }: Props) {
    const caja = useRef<HTMLDivElement>(null);
    const fondo = useRef<HTMLCanvasElement>(null);
    const capa = useRef<HTMLCanvasElement>(null);
    const esc = useRef({ k: 1, ox: 0, oy: 0, w: 0, h: 0 });

    const hubs = useMemo(() => [...dia.trafico].sort((a, b) => b[1] - a[1]), [dia]);
    const cancelaciones = useMemo(() => dia.vuelos.filter(v => v.estado === 2), [dia]);
    const volados = useMemo(() => dia.vuelos.filter(v => v.estado !== 2).sort((a, b) => a.desp - b.desp), [dia]);

    useEffect(() => {
        const el = caja.current!, cf = fondo.current!, cc = capa.current!;
        const P = (p: Punto): Punto => [esc.current.ox + p[0] * esc.current.k, esc.current.oy + p[1] * esc.current.k];
        const C = { fondo: css("--color-background"), tierra: css("--color-mapa"), borde: css("--color-mapa-borde"), ok: css("--color-vuelo"), tarde: css("--color-tarde"), canc: css("--color-cancelado"), claro: css("--color-foreground") };
        const fuente = css("--font-heading");

        const pintarFondo = () => {
            const dpr = Math.min(2, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight;
            for (const c of [cf, cc]) { c.width = w * dpr; c.height = h * dpr; c.style.width = `${w}px`; c.style.height = `${h}px`; }
            const k = Math.min(w / (VISTA.x1 - VISTA.x0), h / (VISTA.y1 - VISTA.y0));
            esc.current = { k, ox: w / 2 - ((VISTA.x0 + VISTA.x1) / 2) * k, oy: h / 2 - ((VISTA.y0 + VISTA.y1) / 2) * k, w, h };
            const g = cf.getContext("2d")!;
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, w, h);
            g.beginPath();
            for (const c of base.contornos) {
                c.forEach((p, i) => { const [x, y] = P(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
                g.closePath();
            }
            g.fillStyle = C.tierra; g.fill();
            g.strokeStyle = C.borde; g.lineWidth = 0.8; g.stroke();
        };
        const obs = new ResizeObserver(pintarFondo);
        obs.observe(el);
        pintarFondo();

        const pos = (pts: Float32Array, t: number): Punto => {
            const n = pts.length / 2 - 1, f = Math.max(0, Math.min(1, t)) * n, i = Math.min(n - 1, Math.floor(f)), r = f - i;
            return P([pts[i * 2] + (pts[i * 2 + 2] - pts[i * 2]) * r, pts[i * 2 + 1] + (pts[i * 2 + 3] - pts[i * 2 + 1]) * r]);
        };
        let raf = 0;
        const cuadro = () => {
            const dpr = Math.min(2, window.devicePixelRatio || 1), g = cc.getContext("2d")!, t = reloj.current;
            const { w, h, k } = esc.current, u = k / 1000;
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, w, h);

            // Cancelaciones acumuladas: halo rojo por aeropuerto y un anillo al producirse
            const acum = new Map<string, number>(), anillos: [Punto, number][] = [];
            for (const v of cancelaciones) {
                if (v.prog > t) break;
                if ((cia && v.cia !== cia) || (aero && v.o !== aero && v.d !== aero)) continue;
                acum.set(v.o, (acum.get(v.o) ?? 0) + 1);
                if (t - v.prog < 25) anillos.push([base.aeropuertos.get(v.o)!.xy, (t - v.prog) / 25]);
            }
            for (const [id, n] of acum) {
                const [x, y] = P(base.aeropuertos.get(id)!.xy), r = (3 + Math.sqrt(n) * 1.9) * u;
                const gr = g.createRadialGradient(x, y, 0, x, y, r * 1.7);
                gr.addColorStop(0, `${C.canc}8c`); gr.addColorStop(0.45, `${C.canc}38`); gr.addColorStop(1, `${C.canc}00`);
                g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 1.7, 0, 7); g.fill();
            }
            g.strokeStyle = C.canc; g.lineWidth = 1.1;
            for (const [p, f] of anillos) { const [x, y] = P(p); g.globalAlpha = (1 - f) * 0.5; g.beginPath(); g.arc(x, y, (2 + f * 26) * u, 0, 7); g.stroke(); }

            // Aeropuertos
            g.fillStyle = C.claro; g.globalAlpha = 0.28;
            for (const [id, n] of hubs) { const [x, y] = P(base.aeropuertos.get(id)!.xy); g.beginPath(); g.arc(x, y, Math.max(0.6, Math.sqrt(n) * 0.11) * u, 0, 7); g.fill(); }

            // Aviones: estela en tres tramos que se desvanecen y punto en cabeza
            const tramos = [0, 1].map(() => [new Path2D(), new Path2D(), new Path2D()]), cab: Punto[][] = [[], []], tenue = new Path2D();
            for (const v of volados) {
                if (v.desp > t) break;
                if (v.ater <= t) continue;
                const fuera = (cia && v.cia !== cia) || (aero && v.o !== aero && v.d !== aero);
                const dur = v.ater - v.desp, f = (t - v.desp) / dur, [x, y] = pos(v.pts, f);
                if (fuera) { tenue.rect(x - 0.5, y - 0.5, 1, 1); continue; }
                const c = v.estado === 1 ? 1 : 0;
                cab[c].push([x, y]);
                let px = x, py = y;
                for (let s = 0; s < 3; s++) {
                    const [qx, qy] = pos(v.pts, f - ((s + 1) * 5) / dur);
                    tramos[c][s].moveTo(px, py); tramos[c][s].lineTo(qx, qy);
                    px = qx; py = qy;
                }
            }
            g.globalAlpha = 0.16; g.fill(tenue);
            g.globalCompositeOperation = "lighter"; g.lineCap = "round";
            [C.ok, C.tarde].forEach((col, c) => {
                g.strokeStyle = col;
                [0.5, 0.24, 0.1].forEach((al, s) => { g.globalAlpha = al; g.lineWidth = (1.7 - s * 0.45) * Math.max(0.75, u); g.stroke(tramos[c][s]); });
                g.globalAlpha = 0.95; g.fillStyle = col; g.beginPath();
                for (const [x, y] of cab[c]) { const r = 1.35 * Math.max(0.75, u); g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }
                g.fill();
            });
            g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;

            // Etiquetas de los aeropuertos con más tráfico
            g.font = `600 ${Math.max(10, 11 * u)}px ${fuente}`; g.textBaseline = "middle"; g.strokeStyle = C.fondo; g.lineWidth = 3; g.fillStyle = C.claro;
            for (const [id] of hubs.slice(0, u > 0.9 ? 14 : 8)) {
                const A = base.aeropuertos.get(id)!;
                if (A.xy[0] < VISTA.x0 || A.xy[1] > VISTA.y1) continue;
                const [x, y] = P(A.xy);
                g.strokeText(id, x + 7 * u, y - 6 * u); g.fillText(id, x + 7 * u, y - 6 * u);
            }
            const S = aero ? base.aeropuertos.get(aero) : undefined;
            if (S) { const [x, y] = P(S.xy); g.strokeStyle = C.claro; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 9 * u, 0, 7); g.stroke(); }
            raf = requestAnimationFrame(cuadro);
        };
        raf = requestAnimationFrame(cuadro);
        return () => { cancelAnimationFrame(raf); obs.disconnect(); };
    }, [base, dia, reloj, cia, aero, hubs, cancelaciones, volados]);

    const elegir = (e: React.MouseEvent) => {
        const r = caja.current!.getBoundingClientRect(), { k, ox, oy } = esc.current;
        let mejor: string | null = null, dm = 18;
        for (const [id, n] of hubs) {
            const A = base.aeropuertos.get(id)!;
            const d = Math.hypot(ox + A.xy[0] * k - (e.clientX - r.left), oy + A.xy[1] * k - (e.clientY - r.top)) - Math.sqrt(n) * 0.2;
            if (d < dm) { dm = d; mejor = id; }
        }
        onAero(mejor === aero ? null : mejor);
    };

    return (
        <div ref={caja} onClick={elegir} className="relative min-h-0 min-w-0 flex-1 cursor-crosshair overflow-hidden" role="img" aria-label={`Mapa de vuelos ${titulo ?? ""}`}>
            <canvas ref={fondo} className="absolute inset-0" />
            <canvas ref={capa} className="absolute inset-0" />
            {titulo && (
                <div className="pointer-events-none absolute left-6 top-4">
                    <p className="font-heading text-600 font-semibold uppercase leading-600 text-foreground">{titulo}</p>
                    <p className="text-300 text-muted-foreground">{sub}</p>
                </div>
            )}
        </div>
    );
}
