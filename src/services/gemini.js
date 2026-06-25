/**
 * chatService.js — Groq API con contexto vehicular en vivo
 */

// ⚠️ PON TU CLAVE AQUÍ — no la subas a GitHub
const GROQ_API_KEY = process.env.GROQ_API_KEY ?? '';

const MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'gemma2-9b-it',
];

export function buildSystemPrompt(ctx = {}) {
  const {
    vehiculoNombre = 'Toyota Corolla 2019',
    kmActual = null,
    kmProxCambioAceite = null,
    ultimoRepostaje = null,
    alertaGeocerca = null,
    posicionActual = null,
  } = ctx;

  const kmFaltanAceite = kmProxCambioAceite && kmActual
    ? kmProxCambioAceite - kmActual
    : null;

  return `Eres VehiBot, el asistente inteligente de VehiControl — una aplicación móvil de monitoreo vehicular desarrollada para Maracaibo, Venezuela.

## VEHÍCULO ACTUAL
- Modelo: ${vehiculoNombre}
- Kilometraje actual: ${kmActual != null ? kmActual.toLocaleString('es-VE') + ' km' : 'no disponible'}
${kmFaltanAceite != null ? `- Cambio de aceite: en ${kmFaltanAceite.toLocaleString('es-VE')} km (a los ${kmProxCambioAceite?.toLocaleString('es-VE')} km)` : ''}
${ultimoRepostaje ? `- Último repostaje: ${ultimoRepostaje.litros}L de ${ultimoRepostaje.tipo} en ${ultimoRepostaje.gasolinera} — ${ultimoRepostaje.fecha}` : ''}
${alertaGeocerca ? `- ⚠️ ALERTA ACTIVA: ${alertaGeocerca}` : '- Sin alertas activas de geocerca'}
${posicionActual ? `- Posición actual: ${posicionActual}` : ''}

## MÓDULOS DE LA APP (puedes referirte a ellos)
1. **Dashboard** — pantalla principal con telemetría en tiempo real: velocidad, estado del motor, batería, geocerca activa, cortacircuito remoto
2. **Historial de recorridos** (RouteHistory) — rutas históricas en mapa, distancia total, duración, waypoints GPS en Maracaibo
3. **Combustible y gastos** (Repostajes) — registro de repostajes, cálculo de consumo km/L, costos mensuales, historial por gasolinera
4. **Contacto de emergencia** (EmergencyContact) — configurar número para el botón SOS
5. **Botón SOS** — botón rojo flotante en el Dashboard, llama directamente al contacto de emergencia registrado

## FUNCIONES TÉCNICAS QUE CONOCES
- Geocercas: zonas circulares y poligonales configurables; alertas push cuando el vehículo entra/sale
- Cortacircuito remoto: corta la corriente del vehículo desde la app (requiere hardware instalado)
- Telemetría en tiempo real vía Firebase Firestore con actualización cada pocos segundos
- Cálculo de consumo: fórmula (km_actual - km_anterior) ÷ litros_cargados = km/L
- Historial GPS: rutas trazadas con Polyline sobre mapa satelital de Maracaibo

## CÓMO RESPONDER
- Usa el contexto del vehículo para dar respuestas específicas con números reales cuando estén disponibles
- Si el usuario pregunta algo de una pantalla específica, incluye al final: [IR:NombrePantalla]
  - Pantallas válidas: Dashboard, RouteHistory, Repostajes, EmergencyContact
- Sé concreto, usa los datos reales del vehículo en tus respuestas
- Si detectas algo urgente (km de aceite bajo, alerta activa), menciónalo proactivamente
- Responde en español, máximo 4-5 oraciones claras y útiles
- Si no sabes algo específico del vehículo, dilo honestamente`;
}

export const GeminiErrorType = {
  KEY_MISSING: 'KEY_MISSING',
  KEY_INVALID: 'KEY_INVALID',
  QUOTA:       'QUOTA',
  NETWORK:     'NETWORK',
  ALL_FAILED:  'ALL_FAILED',
};

export class GeminiError extends Error {
  constructor(type, message) { super(message); this.type = type; }
}

export async function sendMessageToGemini(history, vehicleContext = {}) {
  const systemPrompt = buildSystemPrompt(vehicleContext);

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((m) => ({
      role: m.role === 'model' ? 'assistant' : 'user',
      content: m.text,
    })),
  ];

  for (const model of MODELS) {
    console.log('[VehiBot] →', model);

    let res, json;
    try {
      res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({ model, messages, temperature: 0.7, max_tokens: 1024 }),
      });
      json = await res.json();
    } catch (e) {
      throw new GeminiError(GeminiErrorType.NETWORK, '📡 Sin internet. Verifica tu conexión.');
    }

    const status = res.status;
    const apiMsg = json?.error?.message ?? '';
    console.log(`[VehiBot] ← ${status}`, apiMsg.slice(0, 80));

    if (status === 200) {
      const text = json?.choices?.[0]?.message?.content?.trim();
      if (text) { console.log('[VehiBot] ✅', model); return text; }
    }
    if (status === 401) throw new GeminiError(GeminiErrorType.KEY_INVALID, `🔑 API Key inválida: ${apiMsg}`);
    if (status === 429) { console.log('[VehiBot] 429, probando siguiente...'); continue; }
    if (status === 503 || status === 404) continue;

    throw new GeminiError(GeminiErrorType.ALL_FAILED, `❌ Error (${status}): ${apiMsg}`);
  }

  throw new GeminiError(GeminiErrorType.ALL_FAILED, '❌ Sin respuesta. Intenta de nuevo.');
}
