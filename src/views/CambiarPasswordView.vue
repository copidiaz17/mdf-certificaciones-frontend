<template>
  <div class="cambiar-password-view">
    <h2>🔑 Cambiar mi contraseña</h2>
    <p class="ayuda">
      Cada uno cambia la suya. El administrador no puede ponértela desde acá: si la eligiera él,
      la conocería, y dejaría de identificarte a vos.
    </p>

    <form @submit.prevent="cambiar" class="form-password">
      <div class="campo">
        <label>Contraseña actual</label>
        <input v-model="actual" type="password" autocomplete="current-password" required />
        <small>Se pide aunque ya hayas entrado: así nadie que encuentre tu sesión abierta se queda con la cuenta.</small>
      </div>

      <div class="campo">
        <label>Contraseña nueva</label>
        <input v-model="nueva" type="password" autocomplete="new-password" required />
        <!-- La fuerza se ve mientras se escribe: avisar al guardar es hacer escribir dos veces. -->
        <div v-if="nueva" class="fuerza">
          <div class="barra"><div :class="['barra-llena', fuerza.clase]" :style="{ width: fuerza.porcentaje + '%' }"></div></div>
          <span :class="fuerza.clase">{{ fuerza.texto }}</span>
        </div>
        <small v-else>Mínimo 8 caracteres.</small>
      </div>

      <div class="campo">
        <label>Repetir la nueva</label>
        <input v-model="repetir" type="password" autocomplete="new-password" required />
        <small v-if="repetir && repetir !== nueva" class="error">No coinciden.</small>
      </div>

      <p v-if="error" class="mensaje error">{{ error }}</p>

      <button type="submit" class="btn-primario" :disabled="cargando || !puedeGuardar">
        {{ cargando ? "Cambiando…" : "Cambiar la contraseña" }}
      </button>
    </form>

    <button class="btn-volver" @click="$router.back()">Volver</button>
  </div>
</template>

<script>
import api from "../config/axios.Config.js";
import { useToast } from "vue-toastification";

export default {
  name: "CambiarPasswordView",
  setup() { return { toast: useToast() }; },
  data() {
    return { actual: "", nueva: "", repetir: "", cargando: false, error: "" };
  },
  computed: {
    puedeGuardar() {
      return this.actual && this.nueva.length >= 8 && this.nueva === this.repetir && this.nueva !== this.actual;
    },
    // Una estimación simple: pesa el largo por encima de todo, que es lo que
    // más cuesta adivinar. Nombre y año es lo primero que se prueba.
    fuerza() {
      const p = this.nueva;
      let puntos = Math.min(p.length * 6, 60);
      if (/[a-z]/.test(p) && /[A-Z]/.test(p)) puntos += 12;
      if (/\d/.test(p)) puntos += 10;
      if (/[^a-zA-Z0-9]/.test(p)) puntos += 18;
      if (/^[A-Za-z]+\d{2,4}$/.test(p)) puntos = Math.min(puntos, 30);
      if (p.length < 8) puntos = Math.min(puntos, 25);
      const porcentaje = Math.min(puntos, 100);
      if (porcentaje < 40) return { porcentaje, clase: "debil", texto: "Débil" };
      if (porcentaje < 70) return { porcentaje, clase: "media", texto: "Aceptable" };
      return { porcentaje, clase: "fuerte", texto: "Fuerte" };
    },
  },
  methods: {
    async cambiar() {
      this.error = "";
      this.cargando = true;
      try {
        const { data } = await api.put("/usuarios/mi-password", { actual: this.actual, nueva: this.nueva });
        this.toast.success(data?.message || "Contraseña cambiada.", { timeout: 8000 });
        this.actual = this.nueva = this.repetir = "";
        this.$router.push({ name: "DashboardHome" });
      } catch (e) {
        this.error = e.response?.data?.message || "No se pudo cambiar la contraseña.";
      } finally {
        this.cargando = false;
      }
    },
  },
};
</script>

<style scoped>
.cambiar-password-view { max-width: 480px; margin: 0 auto; padding: 20px; }
h2 { font-size: 1.4rem; margin-bottom: 8px; }
.ayuda { margin: 0 0 16px; font-size: 0.88rem; color: var(--color-text-muted); line-height: 1.5; }
.form-password { display: flex; flex-direction: column; gap: 14px; margin-bottom: 15px; }
.campo { display: flex; flex-direction: column; }
.campo label { font-size: 0.9rem; font-weight: 600; margin-bottom: 4px; }
.campo input { padding: 7px 9px; border: 1px solid #9ca3af; border-radius: 4px; font-size: 0.9rem; }
.campo small { margin-top: 5px; font-size: 0.8rem; color: var(--color-text-muted); line-height: 1.45; }
.campo small.error { color: #dc2626; }
.fuerza { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
.barra { flex: 1; height: 6px; background: #e5e7eb; border-radius: 3px; overflow: hidden; }
.barra-llena { height: 100%; border-radius: 3px; transition: width 0.2s, background 0.2s; }
.barra-llena.debil { background: #dc2626; }
.barra-llena.media { background: #b45309; }
.barra-llena.fuerte { background: #15803d; }
.fuerza span { font-size: 0.8rem; font-weight: 600; }
.fuerza span.debil { color: #dc2626; }
.fuerza span.media { color: #b45309; }
.fuerza span.fuerte { color: #15803d; }
.btn-primario { padding: 9px 14px; border: none; border-radius: 6px; background: #0f766e; color: #ecfdf5; cursor: pointer; font-weight: 600; }
.btn-primario:hover:not(:disabled) { background: #0d9488; }
.btn-primario:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-volver { padding: 6px 12px; border-radius: 4px; border: none; background: #4b5563; color: #fff; cursor: pointer; font-size: 0.85rem; }
.btn-volver:hover { background: #374151; }
.mensaje.error { margin: 0; font-size: 0.9rem; padding: 6px 10px; border-radius: 4px; background: #fef2f2; border: 1px solid #dc2626; color: #7f1d1d; }
</style>
