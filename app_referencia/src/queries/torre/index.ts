import vuelosBase from "./vuelos.dax?raw";
import aeropuertosDax from "./aeropuertos.dax?raw";
import companiasDax from "./companias.dax?raw";
import mapaDax from "./mapa.dax?raw";

export const CONEXION = "torre";
export const consultaVuelos = (dia: number) => vuelosBase.replace("/*DIA*/19", String(dia));
export { aeropuertosDax, companiasDax, mapaDax };
