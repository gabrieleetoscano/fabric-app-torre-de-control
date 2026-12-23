/** Proyección cónica de Albers para EE. UU. contiguo. */
const R = Math.PI / 180;
const n = (Math.sin(29.5 * R) + Math.sin(45.5 * R)) / 2;
const C = Math.cos(29.5 * R) ** 2 + 2 * n * Math.sin(29.5 * R);
const rho0 = Math.sqrt(C - 2 * n * Math.sin(37.5 * R)) / n;

export type Punto = [number, number];

export function albers(lon: number, lat: number): Punto {
    if (lon > 0) lon -= 360; // Guam y Saipán quedan al oeste
    const rho = Math.sqrt(C - 2 * n * Math.sin(lat * R)) / n;
    const th = n * (lon + 96) * R;
    return [rho * Math.sin(th), -(rho0 - rho * Math.cos(th))];
}

/** Puntos proyectados sobre el círculo máximo entre dos aeropuertos. */
export function ruta(a: Punto, b: Punto, pasos = 20): Float32Array {
    const v = ([lon, lat]: Punto) => [
        Math.cos(lat * R) * Math.cos(lon * R),
        Math.cos(lat * R) * Math.sin(lon * R),
        Math.sin(lat * R),
    ];
    const p = v(a), q = v(b);
    const d = Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) || 1e-9;
    const out = new Float32Array((pasos + 1) * 2);
    for (let i = 0; i <= pasos; i++) {
        const t = i / pasos;
        const A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
        const x = A * p[0] + B * q[0], y = A * p[1] + B * q[1], z = A * p[2] + B * q[2];
        const [X, Y] = albers(Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R);
        out[i * 2] = X;
        out[i * 2 + 1] = Y;
    }
    return out;
}
