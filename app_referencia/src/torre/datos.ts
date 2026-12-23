import { useMemo } from "react";
import { useSemanticModelQuery } from "@/hooks/use-semantic-model-query";
import { CONEXION, aeropuertosDax, companiasDax, consultaVuelos, mapaDax } from "@/queries/torre";
import { albers, ruta, type Punto } from "./geo";

export const ESTADOS = ["A tiempo", "Con retraso", "Cancelado", "Desviado"] as const;
export const FIN = 1740; // 05:00 del día siguiente, hora de Nueva York

export interface Aeropuerto { id: string; ciudad: string; estado: string; lonlat: Punto; xy: Punto }
export interface Vuelo { id: string; cia: string; o: string; d: string; estado: number; prog: number; desp: number; ater: number; retraso: number; pts: Float32Array }
export interface Dia {
    vuelos: Vuelo[];
    enAire: number[]; // cada 10 minutos
    trafico: Map<string, number>;
    cancelados: number;
}
export interface Base { aeropuertos: Map<string, Aeropuerto>; companias: Map<string, string>; contornos: Punto[][] }

type Fila = readonly unknown[];
const rutas = new Map<string, Float32Array>();

export function useBase() {
    const a = useSemanticModelQuery({ connection: CONEXION, query: aeropuertosDax });
    const c = useSemanticModelQuery({ connection: CONEXION, query: companiasDax });
    const m = useSemanticModelQuery({ connection: CONEXION, query: mapaDax });
    const base = useMemo<Base | undefined>(() => {
        if (a.data?.status !== "success" || c.data?.status !== "success" || m.data?.status !== "success") return;
        const aeropuertos = new Map<string, Aeropuerto>();
        for (const f of a.data.table.rows as unknown as Fila[]) {
            const lonlat: Punto = [Number(f[4]), Number(f[3])];
            aeropuertos.set(String(f[0]), { id: String(f[0]), ciudad: String(f[1]), estado: String(f[2]), lonlat, xy: albers(...lonlat) });
        }
        const contornos = new Map<string, Punto[]>();
        for (const f of m.data.table.rows as unknown as Fila[]) {
            const k = `${f[0]}|${f[1]}`;
            if (!contornos.has(k)) contornos.set(k, []);
            contornos.get(k)!.push(albers(Number(f[3]), Number(f[4])));
        }
        return {
            aeropuertos,
            companias: new Map((c.data.table.rows as unknown as Fila[]).map(f => [String(f[0]), String(f[1])])),
            contornos: [...contornos.values()],
        };
    }, [a.data, c.data, m.data]);
    return { base, error: a.error ?? c.error ?? m.error };
}

export function useDia(dia: number, base: Base | undefined) {
    const q = useSemanticModelQuery({ connection: base ? CONEXION : "", query: base ? consultaVuelos(dia) : "" });
    const datos = useMemo<Dia | undefined>(() => {
        if (q.data?.status !== "success" || !base) return;
        const vuelos: Vuelo[] = [];
        const enAire: number[] = new Array(FIN / 10 + 1).fill(0);
        const trafico = new Map<string, number>();
        let cancelados = 0;
        for (const f of q.data.table.rows as unknown as Fila[]) {
            const o = String(f[2]), d = String(f[3]);
            const A = base.aeropuertos.get(o), B = base.aeropuertos.get(d);
            if (!A || !B) continue;
            const k = o + d;
            let pts = rutas.get(k);
            if (!pts) rutas.set(k, (pts = ruta(A.lonlat, B.lonlat)));
            const estado = ESTADOS.indexOf(String(f[4]) as (typeof ESTADOS)[number]);
            const desp = Number(f[6]), ater = Number(f[7]);
            vuelos.push({ id: String(f[0]), cia: String(f[1]), o, d, estado, prog: Number(f[5]), desp, ater, retraso: Number(f[8]), pts });
            trafico.set(o, (trafico.get(o) ?? 0) + 1);
            if (estado === 2) cancelados++;
            else for (let t = Math.max(0, Math.ceil(desp / 10)); t < ater / 10 && t < enAire.length; t++) enAire[t]++;
        }
        return { vuelos, enAire, trafico, cancelados };
    }, [q.data, base]);
    return { datos, error: q.error };
}

/** Cifras del día hasta el minuto t, con filtro opcional de aerolínea y aeropuerto. */
export function resumen(dia: Dia, t: number, cia: string | null, aero: string | null) {
    let aire = 0, desp = 0, canc = 0, ater = 0, tarde = 0;
    const porCia = new Map<string, { c: number; p: number }>();
    for (const v of dia.vuelos) {
        if (aero && v.o !== aero && v.d !== aero) continue;
        const pc = porCia.get(v.cia) ?? { c: 0, p: 0 };
        const esCanc = v.estado === 2 && v.prog <= t;
        if (v.prog <= t) pc.p++;
        if (esCanc) pc.c++;
        porCia.set(v.cia, pc);
        if (cia && v.cia !== cia) continue;
        if (v.estado === 2) { if (esCanc) canc++; continue; }
        if (v.desp <= t) desp++;
        if (v.desp <= t && v.ater > t) aire++;
        if (v.ater <= t) { ater++; if (v.estado === 1) tarde++; }
    }
    return { aire, desp, canc, pctTarde: ater ? tarde / ater : 0, porCia };
}

export const hora = (t: number) => {
    const m = ((Math.floor(t) % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
