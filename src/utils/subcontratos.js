// Formatos compartidos por las pantallas de subcontratos.

export const monto = (n) =>
  "$" + Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const num = (n, dec = 2) =>
  Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: dec });

export const pct = (n) =>
  `${Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

// Las fechas llegan como AAAA-MM-DD: se formatean como texto para no pasar por
// la zona horaria, que en Argentina corre el día para atrás.
export const fecha = (f) => {
  if (!f) return "—";
  const [a, m, d] = String(f).slice(0, 10).split("-");
  return a && m && d ? `${d}/${m}/${a}` : String(f);
};

export const periodo = (desde, hasta) => `${fecha(desde)} al ${fecha(hasta)}`;

export const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
export const r4 = (n) => Math.round(Number(n || 0) * 10000) / 10000;

export function sumarDias(f, dias) {
  const [a, m, d] = String(f).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

// Clase de cada renglón de la OC. Los adicionales son de dos clases: más
// cantidad de un rubro que ya estaba, o un rubro que no existía.
export const CLASES = {
  contrato: "Contrato",
  // "Mayor cantidad" y no "cargado de más": eso sonaba a un error del técnico
  // que cargó, y es trabajo que se hizo por encima de lo contratado.
  de_mas: "Adicional · mayor cantidad",
  nuevo: "Adicional · ítem nuevo",
};

/**
 * Desdobla un renglón en lo contratado y la mayor cantidad, con las cantidades
 * totales anterior y actual. Es el mismo cálculo que hace el servidor
 * (utils/subcontratos.js → desglosar), para recalcular mientras se escribe.
 */
export function desglosar({ contratado, precioVigente, ant, act }) {
  const c = Number(contratado || 0);
  const qAnt = Number(ant.cantidad || 0), qAct = Number(act.cantidad || 0);
  const qAcum = qAnt + qAct;
  const pAnt = qAnt ? Number(ant.importe || 0) / qAnt : Number(precioVigente || 0);
  const pAct = Number(act.precio ?? precioVigente ?? 0);
  const capAnt = Math.min(qAnt, c), capAcum = Math.min(qAcum, c);
  const capAct = capAcum - capAnt;
  const excAnt = qAnt - capAnt, excAcum = qAcum - capAcum;
  const excAct = excAcum - excAnt;
  const tramo = (a, b, pend) => ({
    cantidad: { anterior: r4(a), actual: r4(b), acumulado: r4(a + b), pendiente: r4(pend) },
    importe: { anterior: r2(a * pAnt), actual: r2(b * pAct), acumulado: r2(a * pAnt + b * pAct), pendiente: r2(pend * Number(precioVigente || 0)) },
  });
  return {
    principal: tramo(capAnt, capAct, Math.max(0, c - qAcum)),
    deMas: excAcum > 0.00005 ? { ...tramo(excAnt, excAct, 0), total: r2(excAcum * Number(precioVigente || 0)) } : null,
  };
}

/**
 * El precio de un ítem a una fecha, a partir de su historia de precios (la que
 * manda el servidor: el de la OC y uno por cada actualización que lo tocó).
 * Es el mismo criterio que el servidor (utils/subcontratos.js → precioEn): rige
 * la última actualización vigente ese día. `excluir` deja afuera una
 * actualización (la que se está corrigiendo).
 */
export function precioAl(precios, fecha, excluir = null) {
  let precio = 0;
  for (const h of precios || []) {
    if (h.numero && h.numero === excluir) continue;
    if (h.desde && fecha && h.desde > fecha) continue;
    precio = h.precio;
  }
  return precio;
}

export const ESTADOS ={ vigente: "Vigente", finalizado: "Finalizado", anulado: "Anulado" };
export const TIPOS_DESCUENTO = { adelanto: "Adelanto de dinero", herramientas: "Herramientas", otro: "Otro" };

export const FORMAS_PAGO = { transferencia: "Transferencia", cheque: "Cheque", echeq: "Echeq", efectivo: "Efectivo", otro: "Otra" };
export const esCheque = (forma) => forma === "cheque" || forma === "echeq";

/**
 * Los datos de un pago en una línea, como se leen en la pantalla y en el PDF:
 * "Cheque N° 123 · Banco Nación · vence 10/01/2027 · retiró Carlos Loza".
 */
export function detallePago(p) {
  const partes = [];
  const forma = FORMAS_PAGO[p.forma] || p.forma;
  if (esCheque(p.forma)) partes.push(p.numero ? `${forma} N° ${p.numero}` : forma);
  else if (p.forma === "transferencia") partes.push(p.numero ? `${forma} (operación ${p.numero})` : forma);
  else partes.push(p.numero ? `${forma} N° ${p.numero}` : forma);
  if (p.banco) partes.push(p.forma === "transferencia" ? `desde ${p.banco}` : p.banco);
  if (esCheque(p.forma) && p.vencimiento) partes.push(`vence ${fecha(p.vencimiento)}`);
  if (p.cuenta_destino) partes.push(`a la cuenta ${p.cuenta_destino}`);
  if (p.recibio) partes.push(`${p.forma === "efectivo" ? "recibió" : "retiró"} ${p.recibio}`);
  if (p.observaciones) partes.push(p.observaciones);
  return partes.join(" · ");
}
