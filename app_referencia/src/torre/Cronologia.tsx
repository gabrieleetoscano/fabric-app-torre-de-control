import { useId, useRef } from "react";
import { FIN, hora, type Dia } from "./datos";

export function Cronologia({ dia, normal, t, evento, onT }: { dia: Dia; normal?: Dia; t: number; evento: boolean; onT: (t: number) => void }) {
    const ref = useRef<SVGSVGElement>(null);
    const id = useId();
    const max = Math.max(...dia.enAire, ...(normal?.enAire ?? [0]), 1);
    const W = 1000, H = 64, x = (m: number) => (m / FIN) * W, y = (v: number) => H - (v / max) * (H - 6);
    const linea = (d: Dia) => d.enAire.map((v, i) => `${i ? "L" : "M"}${x(i * 10).toFixed(1)},${y(v).toFixed(1)}`).join("");
    const mover = (e: React.PointerEvent) => {
        const r = ref.current!.getBoundingClientRect();
        onT(Math.max(0, Math.min(FIN, ((e.clientX - r.left) / r.width) * FIN)));
    };
    return (
        <div className="relative min-w-0 flex-1 select-none">
            <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-16 w-full cursor-ew-resize touch-none"
                onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); mover(e); }} onPointerMove={e => { if (e.buttons) mover(e); }}>
                <clipPath id={id}><rect x={0} y={0} width={x(t)} height={H} /></clipPath>
                <path d={`${linea(dia)}L${W},${H}L0,${H}Z`} fill="var(--color-vuelo)" opacity={0.14} />
                <path d={`${linea(dia)}L${W},${H}L0,${H}Z`} fill="var(--color-vuelo)" opacity={0.55} clipPath={`url(#${id})`} />
                {normal && <path d={linea(normal)} fill="none" stroke="var(--color-foreground)" strokeWidth={1.2} strokeDasharray="3 4" opacity={0.6} vectorEffect="non-scaling-stroke" />}
                {evento && [9, 87].map(m => <line key={m} x1={x(m)} x2={x(m)} y1={0} y2={H} stroke="var(--color-cancelado)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />)}
                <line x1={x(t)} x2={x(t)} y1={0} y2={H} stroke="var(--color-foreground)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="relative h-5 font-monospace text-100 text-muted-foreground">
                {[360, 720, 1080, 1440].map(m => <span key={m} className="absolute -translate-x-1/2" style={{ left: `${(m / FIN) * 100}%` }}>{hora(m)}</span>)}
                {evento ? <span className="absolute left-0 text-cancelado">00:09 fallo · 01:27 corregido</span> : <span className="absolute left-0">00:00</span>}
            </div>
        </div>
    );
}
