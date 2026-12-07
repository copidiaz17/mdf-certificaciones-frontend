<template>
  <form class="pago-form" @submit.prevent="guardar">
    <p v-if="!certificadoId" class="sc-muted ayuda">
      Un <strong>anticipo</strong> es plata que se le da antes de certificar. Después se descuenta en un
      certificado, como «Adelanto de dinero»; mientras no se descuente, la planilla lo avisa.
    </p>
    <div class="grilla">
      <div class="sc-campo">
        <label>Fecha del pago *</label>
        <input type="date" v-model="f.fecha" :max="hoy" class="sc-input" required />
      </div>
      <div class="sc-campo">
        <label>Importe *</label>
        <input type="number" min="0" step="0.01" v-model.number="f.importe" class="sc-input" required />
      </div>
      <div class="sc-campo">
        <label>Forma de pago *</label>
        <select v-model="f.forma" class="sc-input">
          <option v-for="(etq, clave) in FORMAS_PAGO" :key="clave" :value="clave">{{ etq }}</option>
        </select>
      </div>

      <!-- Lo que hace falta para encontrar el pago después: depende de cómo se pagó. -->
      <template v-if="esCheque(f.forma)">
        <div class="sc-campo">
          <label>N° de {{ f.forma === "echeq" ? "echeq" : "cheque" }} *</label>
          <input v-model="f.numero" class="sc-input" required />
        </div>
        <div class="sc-campo">
          <label>Banco *</label>
          <input v-model="f.banco" class="sc-input" placeholder="Ej. Nación" required />
        </div>
        <div class="sc-campo">
          <label>Vence / se cobra el</label>
          <input type="date" v-model="f.vencimiento" :min="f.fecha" class="sc-input" />
        </div>
        <div class="sc-campo">
          <label>Lo retiró</label>
          <input v-model="f.recibio" class="sc-input" placeholder="Nombre de quien lo retiró" />
        </div>
      </template>
      <template v-else-if="f.forma === 'transferencia'">
        <div class="sc-campo">
          <label>N° de operación</label>
          <input v-model="f.numero" class="sc-input" />
        </div>
        <div class="sc-campo">
          <label>Desde el banco</label>
          <input v-model="f.banco" class="sc-input" placeholder="Cuenta de la empresa" />
        </div>
        <div class="sc-campo ancho">
          <label>A la cuenta del subcontratista</label>
          <input v-model="f.cuenta_destino" class="sc-input" placeholder="CBU, alias o número de cuenta" />
        </div>
      </template>
      <template v-else-if="f.forma === 'efectivo'">
        <div class="sc-campo">
          <label>Lo recibió</label>
          <input v-model="f.recibio" class="sc-input" placeholder="Nombre de quien lo recibió" />
        </div>
        <div class="sc-campo">
          <label>N° de recibo</label>
          <input v-model="f.numero" class="sc-input" />
        </div>
      </template>

      <div class="sc-campo ancho">
        <label>Observaciones{{ f.forma === "otro" ? " * (cómo se pagó)" : "" }}</label>
        <input v-model="f.observaciones" class="sc-input" :required="f.forma === 'otro'" />
      </div>
    </div>

    <p v-if="error" class="sc-error">{{ error }}</p>
    <div class="botones">
      <button type="button" class="sc-btn sc-btn-sec" :disabled="guardando" @click="$emit('cancelar')">Cancelar</button>
      <button type="submit" class="sc-btn sc-btn-ok" :disabled="guardando">
        {{ guardando ? "Guardando…" : pago ? "Guardar corrección" : certificadoId ? "Registrar pago" : "Registrar anticipo" }}
      </button>
    </div>
  </form>
</template>

<script>
import api from "../config/axios.Config.js";
import { FORMAS_PAGO, esCheque } from "../utils/subcontratos.js";

const hoyISO = () => {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`;
};

// El pago de un certificado (con `certificadoId`) o un anticipo (sin él).
// El servidor valida lo mismo: que un pago no pase lo que el certificado manda
// pagar, y que un cheque traiga número y banco.
export default {
  name: "PagoSubForm",
  props: {
    obraId: { type: [String, Number], required: true },
    subId: { type: [String, Number], required: true },
    certificadoId: { type: Number, default: null },
    pago: { type: Object, default: null },
    sugerido: { type: Number, default: null },
  },
  emits: ["guardado", "cancelar"],
  data() {
    const p = this.pago || {};
    return {
      hoy: hoyISO(),
      guardando: false,
      error: "",
      FORMAS_PAGO,
      f: {
        fecha: p.fecha || hoyISO(),
        importe: p.importe ?? (this.sugerido > 0 ? this.sugerido : null),
        forma: p.forma || "transferencia",
        banco: p.banco || "", numero: p.numero || "", vencimiento: p.vencimiento || "",
        cuenta_destino: p.cuenta_destino || "", recibio: p.recibio || "", observaciones: p.observaciones || "",
      },
    };
  },
  methods: {
    esCheque,
    async guardar() {
      this.error = "";
      this.guardando = true;
      // Solo los datos que corresponden a la forma elegida: si se cambió de
      // cheque a transferencia, el vencimiento del cheque no viaja.
      const f = this.f;
      const cuerpo = {
        certificado_id: this.certificadoId, fecha: f.fecha, importe: Number(f.importe), forma: f.forma,
        numero: f.numero, banco: esCheque(f.forma) || f.forma === "transferencia" ? f.banco : "",
        vencimiento: esCheque(f.forma) ? f.vencimiento || null : null,
        cuenta_destino: f.forma === "transferencia" ? f.cuenta_destino : "",
        recibio: esCheque(f.forma) || f.forma === "efectivo" ? f.recibio : "",
        observaciones: f.observaciones,
      };
      const base = `/obras/${this.obraId}/subcontratos/${this.subId}/pagos`;
      try {
        const { data } = this.pago ? await api.put(`${base}/${this.pago.id}`, cuerpo) : await api.post(base, cuerpo);
        this.$emit("guardado", data.message);
      } catch (e) {
        this.error = e.response?.data?.message || "No se pudo guardar el pago.";
      } finally {
        this.guardando = false;
      }
    },
  },
};
</script>

<style scoped>
.pago-form { display: flex; flex-direction: column; gap: 10px; }
.ayuda { margin: 0; font-size: 0.84rem; line-height: 1.5; }
.grilla { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
.ancho { grid-column: span 2; }
.botones { display: flex; justify-content: flex-end; gap: 8px; }
@media (max-width: 600px) { .ancho { grid-column: auto; } }
</style>
