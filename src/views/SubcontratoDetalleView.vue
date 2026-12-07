<template>
  <div class="sc-vista">
    <div v-if="cargando" class="sc-estado">Cargando…</div>
    <div v-else-if="error" class="sc-error">{{ error }}</div>

    <template v-else>
      <header class="sc-cabecera">
        <div>
          <p class="sc-eyebrow">Subcontratista · {{ obraNombre }}</p>
          <h2 class="sc-titulo">
            {{ sub.subcontratista }}
            <span class="sc-chip" :class="`sc-chip-${sub.estado}`">{{ ESTADOS[sub.estado] }}</span>
          </h2>
          <p class="sc-bajada">
            <span v-if="sub.numero_oc">OC N° {{ sub.numero_oc }} · </span>
            <span v-if="sub.cuit">CUIT {{ sub.cuit }} · </span>
            certificación {{ sub.periodicidad }}
            <span v-if="sub.fecha_inicio"> · trabaja desde el {{ fecha(sub.fecha_inicio) }}</span>
          </p>
        </div>
        <div class="sc-acciones">
          <button class="sc-btn sc-btn-sec" @click="$router.push({ name: 'SubcontratosObra', params: { obraId } })">← Subcontratistas</button>
          <template v-if="authStore.canModify">
            <button class="sc-btn sc-btn-sec" @click="ir('EditarSubcontrato')">Orden de compra</button>
            <button v-if="sub.estado !== 'anulado'" class="sc-btn sc-btn-primario" @click="ir('NuevoCertificadoSub')">➕ Nuevo certificado</button>
          </template>
        </div>
      </header>

      <!-- Un anticipo sin descontar: se descuenta en un certificado, como adelanto. -->
      <p v-if="t.anticipos_sin_descontar > 0.005" class="sc-aviso">
        <strong>Tiene {{ monto(t.anticipos_sin_descontar) }} de anticipo sin descontar</strong>
        (de {{ monto(t.anticipos) }} que se le dieron). Descontalo como «Adelanto de dinero» en el próximo certificado:
        la planilla lo propone.
      </p>

      <!-- Estadísticas: sin plan de trabajo, el avance se mide contra lo acordado -->
      <section class="sc-tiles">
        <div class="sc-tile">
          <span class="sc-tile-label">Acordado</span>
          <span class="sc-tile-valor">{{ monto(t.contrato) }}</span>
          <span class="sc-tile-sub" v-if="t.de_mas || t.nuevo">{{ monto(t.original) }} de la OC + {{ monto(t.de_mas + t.nuevo) }} de adicionales</span>
          <span class="sc-tile-sub" v-else>{{ items.length }} ítems de la OC</span>
          <span class="sc-tile-sub" v-if="t.original_oc && Math.abs(t.original_oc - t.original) > 0.005">
            a precios actualizados (la OC original era {{ monto(t.original_oc) }})
          </span>
        </div>
        <div class="sc-tile">
          <span class="sc-tile-label">Avanzado</span>
          <span class="sc-tile-valor">{{ pct(t.avance) }}</span>
          <span class="sc-tile-sub">{{ monto(t.certificado) }} certificado</span>
        </div>
        <div class="sc-tile">
          <span class="sc-tile-label">Queda por hacer</span>
          <span class="sc-tile-valor">{{ monto(t.pendiente) }}</span>
          <span class="sc-tile-sub">{{ pct(Math.max(0, 100 - t.avance)) }} de lo acordado</span>
        </div>
        <div class="sc-tile" :class="{ 'sc-tile-alerta': t.de_mas > 0 }">
          <span class="sc-tile-label">Adicional · mayor cantidad</span>
          <span class="sc-tile-valor">{{ monto(t.de_mas) }}</span>
          <span class="sc-tile-sub">{{ t.renglones_de_mas }} rubro(s) por encima de la OC</span>
        </div>
        <div class="sc-tile" :class="{ 'sc-tile-alerta': t.nuevo > 0 }">
          <span class="sc-tile-label">Adicional · ítem nuevo</span>
          <span class="sc-tile-valor">{{ monto(t.nuevo) }}</span>
          <span class="sc-tile-sub">{{ t.renglones_nuevos }} rubro(s) que no estaban</span>
        </div>
        <!-- "Neto pagado" era lo certificado menos los descuentos, no lo que
             se pagó: ahora lo pagado sale de los pagos registrados. -->
        <div class="sc-tile">
          <span class="sc-tile-label">Neto a pagar</span>
          <span class="sc-tile-valor">{{ monto(t.neto_pagado) }}</span>
          <span class="sc-tile-sub">{{ monto(t.descuentos) }} en descuentos</span>
        </div>
        <div class="sc-tile" :class="{ 'sc-tile-alerta': t.falta_pagar > 0.005 }">
          <span class="sc-tile-label">Pagado</span>
          <span class="sc-tile-valor">{{ monto(t.pagado) }}</span>
          <span class="sc-tile-sub">{{ t.falta_pagar > 0.005 ? `falta pagar ${monto(t.falta_pagar)}` : "sin nada pendiente" }}</span>
        </div>
        <div v-if="t.anticipos > 0" class="sc-tile" :class="{ 'sc-tile-alerta': t.anticipos_sin_descontar > 0.005 }">
          <span class="sc-tile-label">Anticipos</span>
          <span class="sc-tile-valor">{{ monto(t.anticipos) }}</span>
          <span class="sc-tile-sub">{{ t.anticipos_sin_descontar > 0.005 ? `${monto(t.anticipos_sin_descontar)} sin descontar` : "descontados" }}</span>
        </div>
      </section>

      <!-- Avance por certificado -->
      <section class="sc-panel" v-if="resumen.curva.length">
        <h3 class="sc-panel-titulo">Avance por certificado</h3>
        <div class="grafico"><canvas ref="grafico"></canvas></div>
      </section>

      <!-- Por ítem -->
      <section class="sc-panel">
        <h3 class="sc-panel-titulo">Por ítem</h3>
        <div class="sc-tabla-wrap">
          <table class="sc-tabla">
            <thead>
              <tr>
                <th>Ítem</th><th>Descripción</th><th>Un.</th>
                <th class="num">Acordado</th><th class="num">Certificado</th><th class="num">Queda</th>
                <th class="num">Importe acordado</th><th>Avance</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="seccion in secciones" :key="seccion.nombre">
                <tr v-if="seccion.items.length" class="fila-seccion"><td :colspan="8">{{ seccion.nombre }}</td></tr>
                <tr v-for="it in seccion.items" :key="it.id" :class="{ 'fila-exced': it.clase === 'de_mas', 'fila-nuevo': it.clase === 'nuevo' }">
                  <td>{{ it.numero }}</td>
                  <td class="desc">
                    {{ it.descripcion }}
                    <span v-if="it.clase !== 'contrato'" class="sc-chip" :class="`sc-chip-${it.clase}`">{{ it.etiqueta }}</span>
                    <span v-if="it.clase === 'de_mas' && it.rubro_origen" class="sc-origen">
                      {{ it.virtual ? "certificado por encima de lo contratado en" : "amplía" }} «{{ it.rubro_origen }}»
                    </span>
                  </td>
                  <td>{{ it.unidad }}</td>
                  <td class="num">{{ num(it.contratado, 4) }}</td>
                  <td class="num">{{ num(it.certificado, 4) }}</td>
                  <td class="num">{{ num(it.pendiente, 4) }}</td>
                  <td class="num">{{ monto(it.total) }}</td>
                  <td>
                    <div class="barra-celda">
                      <div class="sc-barra"><div class="sc-barra-relleno" :style="{ width: it.avance + '%' }"></div></div>
                      <span>{{ pct(it.avance) }}</span>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Actualizaciones de precio del contrato -->
      <section class="sc-panel">
        <h3 class="sc-panel-titulo">
          Actualizaciones de precio
          <button v-if="authStore.canModify && sub.estado !== 'anulado'" class="sc-btn sc-btn-sec sc-btn-mini" @click="ir('NuevaActualizacionSub')">
            + Actualización de precios
          </button>
        </h3>
        <div v-if="!actualizaciones.length" class="sc-vacio">
          Los certificados van con los precios de la OC. Cuando cambien, cargá una actualización: rige desde
          una fecha y no toca lo ya certificado.
        </div>
        <div v-else class="sc-tabla-wrap">
          <table class="sc-tabla">
            <thead><tr><th>N°</th><th>Rigen desde</th><th>Motivo</th><th>Qué cambia</th><th></th></tr></thead>
            <tbody>
              <tr v-for="a in actualizaciones" :key="a.id" class="clickable" @click="verActualizacion(a)">
                <td>{{ a.numero }}</td>
                <td>{{ fecha(a.fecha_vigencia) }}</td>
                <td class="desc">{{ a.motivo || "—" }}</td>
                <td class="desc">{{ queCambia(a) }}</td>
                <td>
                  <span v-if="!a.editable" class="sc-chip sc-chip-finalizado">en uso desde el certificado N° {{ a.usada_por_certificado }}</span>
                  <span v-else class="sc-chip sc-chip-vigente">se puede corregir</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Certificados -->
      <section class="sc-panel">
        <h3 class="sc-panel-titulo">Certificados</h3>
        <div v-if="!certificados.length" class="sc-vacio">Todavía no hay certificados.</div>
        <div v-else class="sc-tabla-wrap">
          <table class="sc-tabla">
            <thead>
              <tr><th>N°</th><th>Período</th><th class="num">Certificado</th><th class="num">Descuentos</th><th class="num">A pagar</th><th class="num">Pagado</th><th class="num">Avance acum.</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="c in [...certificados].reverse()" :key="c.id" class="clickable" :class="{ 'fila-anulada': c.anulado }" @click="verCert(c)">
                <td>{{ c.numero }}</td>
                <td>{{ periodo(c.desde, c.hasta) }}</td>
                <td class="num">{{ c.anulado ? "anulado" : monto(c.importe) }}</td>
                <td class="num">{{ c.anulado ? "" : monto(c.descuentos) }}</td>
                <td class="num">{{ c.anulado ? "" : monto(c.a_pagar) }}</td>
                <td class="num">
                  <template v-if="!c.anulado">
                    {{ monto(c.pagado) }}
                    <span v-if="c.a_pagar > 0.005 && c.pagado < c.a_pagar - 0.005" class="sc-chip sc-chip-de_mas">falta {{ monto(c.a_pagar - c.pagado) }}</span>
                  </template>
                </td>
                <td class="num">{{ c.anulado ? "" : pct(c.avance_acumulado) }}</td>
                <td><span v-if="c.id === ultimoId" class="sc-chip sc-chip-vigente">último</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Todo lo que se le pagó: los pagos de cada certificado y los anticipos. -->
      <section class="sc-panel">
        <h3 class="sc-panel-titulo">
          Pagos y anticipos
          <button v-if="puedePagar && !formPago" class="sc-btn sc-btn-sec sc-btn-mini" @click="abrirPago(null)">+ Anticipo</button>
        </h3>
        <PagoSubForm
          v-if="formPago" :key="pagoEditando ? pagoEditando.id : 'anticipo'" class="form-pago"
          :obra-id="obraId" :sub-id="subId" :certificado-id="pagoEditando ? pagoEditando.certificado_id : null" :pago="pagoEditando"
          @guardado="pagoGuardado" @cancelar="cerrarPago"
        />
        <div v-if="!pagos.length" class="sc-vacio">
          Sin pagos registrados. El pago de cada certificado se carga en el certificado; acá, un anticipo.
        </div>
        <div v-else class="sc-tabla-wrap">
          <table class="sc-tabla">
            <thead><tr><th>Fecha</th><th>Qué es</th><th>Forma y datos</th><th class="num">Importe</th><th></th></tr></thead>
            <tbody>
              <tr v-for="p in pagos" :key="p.id">
                <td>{{ fecha(p.fecha) }}</td>
                <td>
                  <span v-if="p.tipo === 'anticipo'" class="sc-chip sc-chip-de_mas">anticipo</span>
                  <span v-else>Certificado N° {{ p.certificado_numero }}</span>
                </td>
                <td class="desc">{{ detallePago(p) }}</td>
                <td class="num">{{ monto(p.importe) }}</td>
                <td class="acciones-pago">
                  <template v-if="puedePagar">
                    <button class="sc-btn sc-btn-sec sc-btn-mini" title="Corregir" @click="abrirPago(p)">✏️</button>
                    <button class="sc-btn sc-btn-peligro sc-btn-mini" title="Borrar" @click="borrarPago(p)">🗑</button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div v-if="authStore.canModify && !certificados.some((c) => !c.anulado)" class="sc-acciones borrar">
        <button class="sc-btn sc-btn-peligro" @click="borrar">Borrar este subcontrato</button>
      </div>
    </template>
  </div>
</template>

<script>
import api from "../config/axios.Config.js";
import Chart from "chart.js/auto";
import { useAuthStore } from "../stores/authStore";
import { useToast } from "vue-toastification";
import { monto, num, pct, fecha, periodo, detallePago, ESTADOS, CLASES } from "../utils/subcontratos.js";
import PagoSubForm from "../components/PagoSubForm.vue";

export default {
  name: "SubcontratoDetalleView",
  components: { PagoSubForm },
  props: ["obraId", "subId"],
  setup() { return { authStore: useAuthStore(), toast: useToast() }; },
  data() {
    return {
      cargando: true, error: "", obraNombre: "",
      sub: {}, items: [], resumen: { totales: {}, items: [], curva: [] },
      certificados: [], actualizaciones: [], ultimoId: null, grafico: null, ESTADOS,
      pagos: [], formPago: false, pagoEditando: null,
    };
  },
  computed: {
    t() { return this.resumen.totales || {}; },
    puedePagar() { return this.authStore.canModify && this.sub.estado !== "anulado"; },
    secciones() {
      // Lo de más calculado (renglón virtual) va junto a los adicionales, no
      // debajo de su rubro: así se ve todo lo extra en un solo lugar.
      const del = this.resumen.items;
      return [
        { nombre: "Contrato", items: del.filter((i) => i.clase === "contrato") },
        { nombre: CLASES.de_mas, items: del.filter((i) => i.clase === "de_mas") },
        { nombre: CLASES.nuevo, items: del.filter((i) => i.clase === "nuevo") },
      ].filter((s) => s.items.length);
    },
  },
  async mounted() { await this.cargar(); },
  beforeUnmount() { if (this.grafico) this.grafico.destroy(); },
  methods: {
    monto, num, pct, fecha, periodo, detallePago,
    abrirPago(p) { this.pagoEditando = p; this.formPago = true; },
    cerrarPago() { this.formPago = false; this.pagoEditando = null; },
    async pagoGuardado(mensaje) {
      this.toast.success(mensaje || "Pago guardado");
      this.cerrarPago();
      await this.cargar();
    },
    async borrarPago(p) {
      const que = p.tipo === "anticipo" ? "el anticipo" : `el pago del certificado N° ${p.certificado_numero}`;
      if (!window.confirm(`¿Borrar ${que} del ${fecha(p.fecha)} por ${monto(p.importe)}?\n\n${detallePago(p)}`)) return;
      try {
        const { data } = await api.delete(`/obras/${this.obraId}/subcontratos/${this.subId}/pagos/${p.id}`);
        this.toast.success(data.message || "Pago borrado");
        await this.cargar();
      } catch (e) {
        this.toast.error(e.response?.data?.message || "No se pudo borrar el pago.");
      }
    },
    async cargar() {
      this.cargando = true;
      try {
        const [obra, det] = await Promise.all([
          api.get(`/obras/${this.obraId}`),
          api.get(`/obras/${this.obraId}/subcontratos/${this.subId}`),
        ]);
        this.obraNombre = obra.data?.nombre || "";
        Object.assign(this, {
          sub: det.data.subcontrato, items: det.data.items, resumen: det.data.resumen,
          certificados: det.data.certificados, ultimoId: det.data.ultimo_certificado_id,
          actualizaciones: det.data.actualizaciones || [], pagos: det.data.pagos || [],
        });
      } catch (e) {
        this.error = e.response?.data?.message || "No se pudo cargar el subcontrato.";
      } finally {
        this.cargando = false;
      }
      await this.$nextTick();
      this.dibujar();
    },
    dibujar() {
      if (!this.$refs.grafico || !this.resumen.curva.length) return;
      if (this.grafico) this.grafico.destroy();
      const c = this.resumen.curva;
      this.grafico = new Chart(this.$refs.grafico, {
        type: "line",
        data: {
          labels: c.map((p) => `N° ${p.numero} · ${fecha(p.hasta).slice(0, 5)}`),
          datasets: [
            // Avance acumulado sobre lo acordado a la fecha, después de cada certificado.
            { label: "Avance acumulado", data: c.map((p) => p.avance), borderColor: "rgba(34, 197, 94, 1)", backgroundColor: "rgba(34, 197, 94, 0.12)", fill: true, borderWidth: 3, pointRadius: 4, tension: 0.2 },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          scales: { y: { min: 0, max: 100, ticks: { callback: (v) => v + "%", color: "#94a3b8" }, grid: { color: "#1f2a44" } }, x: { ticks: { color: "#94a3b8" }, grid: { color: "#1f2a44" } } },
          plugins: { legend: { labels: { color: "#cbd5e1" } }, tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${pct(ctx.parsed.y)}` } } },
        },
      });
    },
    ir(nombre) { this.$router.push({ name: nombre, params: { obraId: this.obraId, subId: this.subId } }); },
    verActualizacion(a) {
      this.$router.push({ name: "ActualizacionSub", params: { obraId: this.obraId, subId: this.subId, actId: a.id } });
    },
    // "Revoque: $1.000 → $1.200" si son pocos; si no, cuántos y cuánto suben.
    queCambia(a) {
      if (a.items.length <= 2) {
        return a.items.map((i) => `${i.descripcion}: ${monto(i.precio_anterior)} → ${monto(i.precio)}`).join(" · ");
      }
      const vars = a.items.filter((i) => i.precio_anterior).map((i) => ((i.precio - i.precio_anterior) / i.precio_anterior) * 100);
      const min = Math.min(...vars), max = Math.max(...vars);
      const signo = (v) => (v > 0 ? "+" : "") + pct(v);
      if (!vars.length) return `${a.items.length} ítems`;
      return Math.abs(max - min) < 0.01
        ? `${a.items.length} ítems, ${signo(min)}`
        : `${a.items.length} ítems, entre ${signo(min)} y ${signo(max)}`;
    },
    verCert(c) { this.$router.push({ name: "CertificadoSub", params: { obraId: this.obraId, subId: this.subId, certId: c.id } }); },
    async borrar() {
      if (!window.confirm(`¿Borrar el subcontrato de ${this.sub.subcontratista}? No tiene certificados, así que no se pierde nada pagado.`)) return;
      try {
        await api.delete(`/obras/${this.obraId}/subcontratos/${this.subId}`);
        this.toast.success("Subcontrato borrado");
        this.$router.push({ name: "SubcontratosObra", params: { obraId: this.obraId } });
      } catch (e) {
        this.toast.error(e.response?.data?.message || "No se pudo borrar.");
      }
    },
  },
};
</script>

<style src="../assets/css/subcontratos.css"></style>
<style scoped>
.grafico { height: 300px; }
.barra-celda { display: flex; align-items: center; gap: 8px; }
.form-pago { margin-bottom: 14px; padding-bottom: 14px; border-bottom: 1px solid #1f2a44; }
.acciones-pago { display: flex; gap: 6px; justify-content: flex-end; }
.borrar { justify-content: flex-end; }
</style>
