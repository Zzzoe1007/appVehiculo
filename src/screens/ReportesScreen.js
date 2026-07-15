import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { LoadingSpinner } from '../components/LoadingSpinner';
import { listenAlertas, ALERTA_META } from '../services/alertas';
import { fetchRepostajesByVehiculo, consumoKmPorLitroFromLastTwo, fetchRepostajesLastTwo } from '../services/repostajes';
import { listenVehiculoConfig, getKilometrajeTotal, getMantenimientoAviso } from '../services/vehiculo';
import { colors, radius, shadow, spacing, typography } from '../theme';

// ── Grupos de tipos para el filtro ───────────────────────────────────────────
const GRUPOS = [
  { key: null,         label: 'Todos',      emoji: '📋', tipos: null,       esRepostaje: false },
  { key: 'senal',      label: 'Señal',      emoji: '📡', tipos: ['senal_perdida', 'senal_recuperada'], esRepostaje: false },
  { key: 'motor',      label: 'Motor',      emoji: '⚡', tipos: ['corte_motor', 'motor_restaurado'],   esRepostaje: false },
  { key: 'geocerca',   label: 'Geocerca',   emoji: '📍', tipos: ['geocerca_salida'],                   esRepostaje: false },
  { key: 'bateria',    label: 'Batería',    emoji: '🪫', tipos: ['bateria_critica'],                   esRepostaje: false },
  { key: 'errores',    label: 'Errores',    emoji: '🔴', tipos: ['fallo_rele', 'error_ia', 'error_sistema'], esRepostaje: false },
  { key: 'repostajes', label: 'Repostajes', emoji: '⛽', tipos: null,       esRepostaje: true  },
];

function fmt(ts) {
  if (!ts) return '—';
  const d = ts?.toDate?.() ?? new Date(ts);
  return d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtHora(ts) {
  if (!ts) return '—';
  const d = ts?.toDate?.() ?? new Date(ts);
  return d.toLocaleString('es-VE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function fmtDateBtn(d) {
  return d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ── Tarjeta de stat ───────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, color }) {
  return (
    <View style={[sc.card, color && { borderLeftColor: color, borderLeftWidth: 3 }]}>
      <Text style={sc.icon}>{icon}</Text>
      <Text style={sc.label}>{label}</Text>
      <Text style={[sc.value, color && { color }]}>{value}</Text>
      {sub ? <Text style={sc.sub}>{sub}</Text> : null}
    </View>
  );
}
const sc = StyleSheet.create({
  card:  { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, alignItems: 'center', ...shadow.sm },
  icon:  { fontSize: 24, marginBottom: 6 },
  label: { fontSize: 10, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center' },
  value: { fontSize: 17, fontWeight: '800', color: colors.text, marginTop: 4, textAlign: 'center' },
  sub:   { fontSize: 10, color: colors.subtle, marginTop: 2, textAlign: 'center' },
});

// ── HTML del PDF general ──────────────────────────────────────────────────────
function buildPdfHtml({ vehiculo, repostajes, alertas, consumo, kmTotal, proximo, faltan }) {
  const now     = new Date().toLocaleString('es-VE', { dateStyle: 'full', timeStyle: 'short' });
  const nombre  = vehiculo ? `${vehiculo.marca ?? ''} ${vehiculo.modelo ?? ''} ${vehiculo.año ?? ''}`.trim() : 'Vehículo';
  const placa   = vehiculo?.placa ?? '—';
  const color   = vehiculo?.color ?? '—';
  const kmStr   = kmTotal != null ? kmTotal.toLocaleString('es-VE') + ' km' : '—';
  const consumoStr = consumo ? `${consumo.resultado.toFixed(2)} km/L` : '—';
  const mantEstado = faltan == null ? 'Sin datos'
    : faltan <= 0   ? `⚠ VENCIDO hace ${Math.abs(faltan).toLocaleString()} km`
    : faltan <= 500 ? `⚠ Próximo en ${faltan.toLocaleString()} km`
    : `✔ Al día — próximo en ${faltan.toLocaleString()} km`;
  const gastoMes = repostajes
    .filter(r => { const d = r.fecha?.toDate?.() ?? new Date(r.fecha); return d.getMonth() === new Date().getMonth() && d.getFullYear() === new Date().getFullYear(); })
    .reduce((s, r) => s + Number(r.costo_total ?? 0), 0);

  const tablaRepostajes = repostajes.slice(0, 10).map(r => `
    <tr><td>${fmt(r.fecha)}</td><td>${Number(r.kilometraje_actual).toLocaleString('es-VE')} km</td>
    <td>${r.litros_introducidos} L</td><td>$${Number(r.costo_total).toFixed(2)}</td>
    <td>${r.gasolinera || '—'}</td></tr>`).join('');

  const tablaAlertas = alertas.map(a => {
    const meta = ALERTA_META[a.tipo] ?? { emoji: '🔔', label: a.tipo, color: '#6B7280', esError: false };
    const bg   = meta.esError ? '#FEF2F2' : '#F9FAFB';
    const col  = meta.esError ? '#DC2626' : '#111827';
    return `<tr style="background:${bg}">
      <td>${fmtHora(a.timestamp)}</td>
      <td style="color:${col};font-weight:600">${meta.emoji} ${meta.label}</td>
      <td style="color:${col}">${a.mensaje}</td></tr>`;
  }).join('');

  const resumenAlertas = Object.entries(
    alertas.reduce((acc, a) => { acc[a.tipo] = (acc[a.tipo] ?? 0) + 1; return acc; }, {})
  ).map(([tipo, count]) => {
    const meta = ALERTA_META[tipo] ?? { emoji: '🔔', label: tipo };
    return `<span style="display:inline-block;background:#F3F4F6;border-radius:6px;padding:4px 10px;margin:3px;font-size:12px">${meta.emoji} ${meta.label}: <b>${count}</b></span>`;
  }).join('');

  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"/>
<style>
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family: -apple-system,'Helvetica Neue',Arial,sans-serif; color:#111827; background:#fff; padding:32px; font-size:13px; }
.cover { text-align:center; padding:40px 0 32px; border-bottom:2px solid #1A56DB; margin-bottom:28px; }
.cover-logo { font-size:48px; margin-bottom:12px; }
.cover-title { font-size:28px; font-weight:800; color:#1A56DB; letter-spacing:-0.5px; }
.cover-sub { font-size:14px; color:#6B7280; margin-top:6px; }
.cover-date { font-size:12px; color:#9CA3AF; margin-top:10px; }
.section { margin-bottom:28px; }
.section-title { font-size:15px; font-weight:700; color:#1A56DB; text-transform:uppercase; letter-spacing:0.5px; border-bottom:1px solid #DBEAFE; padding-bottom:6px; margin-bottom:14px; }
.grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:14px; }
.grid-3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; margin-bottom:14px; }
.info-card { background:#F9FAFB; border-radius:10px; padding:14px; border-left:3px solid #1A56DB; }
.info-label { font-size:10px; color:#9CA3AF; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px; }
.info-value { font-size:16px; font-weight:700; color:#111827; }
.info-sub { font-size:11px; color:#6B7280; margin-top:2px; }
.stat-card { background:#EFF6FF; border-radius:10px; padding:14px; text-align:center; }
.stat-value { font-size:22px; font-weight:800; color:#1A56DB; }
.stat-label { font-size:10px; color:#6B7280; text-transform:uppercase; margin-top:4px; }
table { width:100%; border-collapse:collapse; font-size:12px; }
th { background:#1A56DB; color:#fff; padding:8px 10px; text-align:left; font-weight:600; }
td { padding:7px 10px; border-bottom:1px solid #F3F4F6; }
.conclusion { background:linear-gradient(135deg,#1A56DB,#1239A3); color:#fff; border-radius:12px; padding:20px 24px; margin-top:24px; }
.conclusion h3 { font-size:16px; font-weight:700; margin-bottom:10px; }
.conclusion p { font-size:13px; line-height:1.6; opacity:0.9; }
.footer { text-align:center; font-size:11px; color:#9CA3AF; margin-top:32px; border-top:1px solid #F3F4F6; padding-top:16px; }
</style></head><body>
<div class="cover">
  <div class="cover-logo">🚗</div>
  <div class="cover-title">VehiControl</div>
  <div class="cover-sub">Reporte General de Monitoreo Vehicular</div>
  <div class="cover-date">Generado el ${now}</div>
</div>
<div class="section">
  <div class="section-title">📋 Datos del vehículo</div>
  <div class="grid">
    <div class="info-card"><div class="info-label">Vehículo</div><div class="info-value">${nombre}</div><div class="info-sub">Placa: ${placa} · Color: ${color}</div></div>
    <div class="info-card"><div class="info-label">Kilometraje total</div><div class="info-value">${kmStr}</div></div>
  </div>
</div>
<div class="section">
  <div class="section-title">⛽ Estadísticas de combustible</div>
  <div class="grid-3">
    <div class="stat-card"><div class="stat-value">${repostajes.length}</div><div class="stat-label">Repostajes</div></div>
    <div class="stat-card"><div class="stat-value">$${gastoMes.toFixed(2)}</div><div class="stat-label">Gasto este mes</div></div>
    <div class="stat-card"><div class="stat-value">${consumoStr}</div><div class="stat-label">Rendimiento</div></div>
  </div>
  ${consumo ? `<div class="info-card"><div class="info-label">Cálculo del rendimiento</div><div class="info-value" style="font-size:13px;font-weight:400;color:#374151">(${consumo.km2.toLocaleString('es-VE')} km − ${consumo.km1.toLocaleString('es-VE')} km) ÷ ${consumo.litros} L = <b style="color:#1A56DB">${consumo.resultado.toFixed(2)} km/L</b></div></div>` : ''}
</div>
${repostajes.length > 0 ? `
<div class="section">
  <div class="section-title">📋 Historial de repostajes (últimos 10)</div>
  <table><thead><tr><th>Fecha</th><th>Kilometraje</th><th>Litros</th><th>Costo</th><th>Gasolinera</th></tr></thead>
  <tbody>${tablaRepostajes}</tbody></table>
</div>` : ''}
<div class="section">
  <div class="section-title">🔧 Estado de mantenimiento</div>
  <div class="grid">
    <div class="info-card"><div class="info-label">Último cambio aceite</div><div class="info-value">${vehiculo?.ultimo_cambio_aceite_km != null ? Number(vehiculo.ultimo_cambio_aceite_km).toLocaleString('es-VE') + ' km' : '—'}</div></div>
    <div class="info-card"><div class="info-label">Intervalo</div><div class="info-value">${vehiculo?.intervalo_mantenimiento != null ? Number(vehiculo.intervalo_mantenimiento).toLocaleString('es-VE') + ' km' : '—'}</div></div>
  </div>
  <div class="info-card"><div class="info-label">Estado actual</div><div class="info-value" style="font-size:14px">${mantEstado}</div>${proximo != null ? `<div class="info-sub">Próximo a los ${proximo.toLocaleString('es-VE')} km</div>` : ''}</div>
</div>
${alertas.length > 0 ? `
<div class="section">
  <div class="section-title">🔔 Historial de alertas y eventos del sistema</div>
  <div style="margin-bottom:12px">${resumenAlertas}</div>
  <table><thead><tr><th>Fecha y hora</th><th>Tipo de evento</th><th>Descripción</th></tr></thead>
  <tbody>${tablaAlertas}</tbody></table>
</div>` : ''}
<div class="conclusion">
  <h3>📊 Evaluación automática del sistema</h3>
  <p>${nombre !== 'Vehículo' ? `El vehículo <b>${nombre}</b> (Placa: ${placa}) ` : 'El vehículo '}cuenta con <b>${repostajes.length} repostajes</b> registrados.${consumo ? ` Rendimiento promedio: <b>${consumo.resultado.toFixed(2)} km/L</b>.` : ''}${faltan != null && faltan <= 0 ? ' El mantenimiento está <b>vencido</b>.' : faltan != null && faltan <= 500 ? ` Mantenimiento próximo en <b>${faltan} km</b>.` : faltan != null ? ` Mantenimiento al día (próximo en <b>${faltan.toLocaleString()} km</b>).` : ''}${alertas.length > 0 ? ` Se registraron <b>${alertas.length} eventos</b> en el historial.` : ' Sin eventos de alerta.'} Reporte generado por VehiControl.</p>
</div>
<div class="footer">VehiControl · Sistema de Asistencia Vehicular · URBE · Ingeniería en Computación · 2026<br/>Generado el ${now}</div>
</body></html>`;
}

// ── HTML del PDF filtrado ─────────────────────────────────────────────────────
function buildPdfFiltradoHtml({ vehiculo, alertasFiltradas, grupo, desde, hasta }) {
  const now    = new Date().toLocaleString('es-VE', { dateStyle: 'full', timeStyle: 'short' });
  const nombre = vehiculo ? `${vehiculo.marca ?? ''} ${vehiculo.modelo ?? ''} ${vehiculo.año ?? ''}`.trim() : 'Vehículo';
  const placa  = vehiculo?.placa ?? '—';
  const grupoLabel = grupo ? `${grupo.emoji} ${grupo.label}` : '📋 Todos los eventos';
  const rangoStr = desde || hasta
    ? `${desde ? fmtDateBtn(desde) : 'Inicio'} → ${hasta ? fmtDateBtn(hasta) : 'Hoy'}`
    : 'Sin filtro de fecha';

  const resumen = Object.entries(
    alertasFiltradas.reduce((acc, a) => { acc[a.tipo] = (acc[a.tipo] ?? 0) + 1; return acc; }, {})
  ).map(([tipo, count]) => {
    const meta = ALERTA_META[tipo] ?? { emoji: '🔔', label: tipo };
    return `<span style="display:inline-block;background:#F3F4F6;border-radius:6px;padding:4px 10px;margin:3px;font-size:12px">${meta.emoji} ${meta.label}: <b>${count}</b></span>`;
  }).join('');

  const filas = alertasFiltradas.map(a => {
    const meta = ALERTA_META[a.tipo] ?? { emoji: '🔔', label: a.tipo, color: '#6B7280', esError: false };
    const bg   = meta.esError ? '#FEF2F2' : '#F9FAFB';
    const col  = meta.esError ? '#DC2626' : '#111827';
    return `<tr style="background:${bg}">
      <td>${fmtHora(a.timestamp)}</td>
      <td style="color:${col};font-weight:600">${meta.emoji} ${meta.label}</td>
      <td style="color:${col}">${a.mensaje}</td></tr>`;
  }).join('');

  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"/>
<style>
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family:-apple-system,'Helvetica Neue',Arial,sans-serif; color:#111827; background:#fff; padding:32px; font-size:13px; }
.cover { text-align:center; padding:40px 0 32px; border-bottom:2px solid #1A56DB; margin-bottom:28px; }
.cover-logo { font-size:48px; margin-bottom:12px; }
.cover-title { font-size:28px; font-weight:800; color:#1A56DB; }
.cover-sub { font-size:14px; color:#6B7280; margin-top:6px; }
.cover-date { font-size:12px; color:#9CA3AF; margin-top:10px; }
.filter-badge { display:inline-block; background:#EFF6FF; border:1px solid #BFDBFE; border-radius:20px; padding:6px 16px; margin:8px 4px; font-size:13px; color:#1A56DB; font-weight:600; }
.section { margin-bottom:28px; }
.section-title { font-size:15px; font-weight:700; color:#1A56DB; text-transform:uppercase; border-bottom:1px solid #DBEAFE; padding-bottom:6px; margin-bottom:14px; }
.info-card { background:#F9FAFB; border-radius:10px; padding:14px; border-left:3px solid #1A56DB; margin-bottom:12px; }
.info-label { font-size:10px; color:#9CA3AF; text-transform:uppercase; margin-bottom:4px; }
.info-value { font-size:16px; font-weight:700; }
.stat-row { display:flex; gap:12px; margin-bottom:16px; }
.stat-card { flex:1; background:#EFF6FF; border-radius:10px; padding:14px; text-align:center; }
.stat-value { font-size:26px; font-weight:800; color:#1A56DB; }
.stat-label { font-size:10px; color:#6B7280; text-transform:uppercase; margin-top:4px; }
table { width:100%; border-collapse:collapse; font-size:12px; }
th { background:#1A56DB; color:#fff; padding:8px 10px; text-align:left; font-weight:600; }
td { padding:7px 10px; border-bottom:1px solid #F3F4F6; }
.conclusion { background:linear-gradient(135deg,#1A56DB,#1239A3); color:#fff; border-radius:12px; padding:20px 24px; margin-top:24px; }
.conclusion h3 { font-size:16px; font-weight:700; margin-bottom:10px; }
.conclusion p { font-size:13px; line-height:1.6; opacity:0.9; }
.footer { text-align:center; font-size:11px; color:#9CA3AF; margin-top:32px; border-top:1px solid #F3F4F6; padding-top:16px; }
.empty { text-align:center; color:#9CA3AF; padding:32px; font-size:14px; }
</style></head><body>
<div class="cover">
  <div class="cover-logo">🔍</div>
  <div class="cover-title">VehiControl</div>
  <div class="cover-sub">Reporte Filtrado de Eventos</div>
  <div style="margin-top:10px">
    <span class="filter-badge">${grupoLabel}</span>
    <span class="filter-badge">📅 ${rangoStr}</span>
  </div>
  <div class="cover-date">Generado el ${now}</div>
</div>
<div class="section">
  <div class="section-title">📋 Vehículo</div>
  <div class="info-card"><div class="info-label">Nombre</div><div class="info-value">${nombre}</div><div style="font-size:11px;color:#6B7280;margin-top:4px">Placa: ${placa}</div></div>
</div>
<div class="section">
  <div class="section-title">📊 Resumen del filtro</div>
  <div class="stat-row">
    <div class="stat-card"><div class="stat-value">${alertasFiltradas.length}</div><div class="stat-label">Eventos encontrados</div></div>
    <div class="stat-card"><div class="stat-value">${alertasFiltradas.filter(a => ALERTA_META[a.tipo]?.esError).length}</div><div class="stat-label">Errores del sistema</div></div>
  </div>
  ${resumen ? `<div style="margin-bottom:12px">${resumen}</div>` : ''}
</div>
${alertasFiltradas.length > 0 ? `
<div class="section">
  <div class="section-title">🔔 Detalle de eventos</div>
  <table><thead><tr><th>Fecha y hora</th><th>Tipo de evento</th><th>Descripción</th></tr></thead>
  <tbody>${filas}</tbody></table>
</div>` : '<div class="empty">⚠️ No se encontraron eventos con los filtros seleccionados.</div>'}
<div class="conclusion">
  <h3>📋 Conclusión del reporte filtrado</h3>
  <p>Para el vehículo <b>${nombre}</b> (${placa}), con el filtro <b>${grupoLabel}</b> y rango de fecha <b>${rangoStr}</b>, se encontraron <b>${alertasFiltradas.length} eventos</b>.${alertasFiltradas.filter(a => ALERTA_META[a.tipo]?.esError).length > 0 ? ` De estos, <b>${alertasFiltradas.filter(a => ALERTA_META[a.tipo]?.esError).length} corresponden a errores del sistema</b> que requieren atención.` : ' No se detectaron errores críticos en el período consultado.'} Reporte generado automáticamente por VehiControl.</p>
</div>
<div class="footer">VehiControl · Sistema de Asistencia Vehicular · URBE · Ingeniería en Computación · 2026<br/>Generado el ${now}</div>
</body></html>`;
}

// ── HTML del PDF de repostajes filtrados ─────────────────────────────────────
function buildPdfRepostajесHtml({ vehiculo, repostajesFiltrados, desde, hasta }) {
  const now    = new Date().toLocaleString('es-VE', { dateStyle: 'full', timeStyle: 'short' });
  const nombre = vehiculo ? `${vehiculo.marca ?? ''} ${vehiculo.modelo ?? ''} ${vehiculo.año ?? ''}`.trim() : 'Vehículo';
  const placa  = vehiculo?.placa ?? '—';
  const rangoStr = desde || hasta
    ? `${desde ? fmtDateBtn(desde) : 'Inicio'} → ${hasta ? fmtDateBtn(hasta) : 'Hoy'}`
    : 'Historial completo';

  const totalLitros = repostajesFiltrados.reduce((s, r) => s + Number(r.litros_introducidos ?? 0), 0);
  const totalCosto  = repostajesFiltrados.reduce((s, r) => s + Number(r.costo_total ?? 0), 0);
  const filas = repostajesFiltrados.map((r, i) => `
    <tr style="background:${i % 2 === 0 ? '#F9FAFB' : '#fff'}">
      <td>${fmt(r.fecha)}</td>
      <td>${Number(r.kilometraje_actual).toLocaleString('es-VE')} km</td>
      <td>${Number(r.litros_introducidos).toFixed(2)} L</td>
      <td><b>$${Number(r.costo_total).toFixed(2)}</b></td>
      <td>${r.gasolinera || '—'}</td>
      <td>${r.notas || '—'}</td>
    </tr>`).join('');

  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"/>
<style>
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family:-apple-system,'Helvetica Neue',Arial,sans-serif; color:#111827; background:#fff; padding:32px; font-size:13px; }
.cover { text-align:center; padding:40px 0 32px; border-bottom:2px solid #059669; margin-bottom:28px; }
.cover-logo { font-size:48px; margin-bottom:12px; }
.cover-title { font-size:28px; font-weight:800; color:#059669; }
.cover-sub { font-size:14px; color:#6B7280; margin-top:6px; }
.cover-date { font-size:12px; color:#9CA3AF; margin-top:10px; }
.filter-badge { display:inline-block; background:#ECFDF5; border:1px solid #6EE7B7; border-radius:20px; padding:6px 16px; margin:8px 4px; font-size:13px; color:#059669; font-weight:600; }
.section { margin-bottom:28px; }
.section-title { font-size:15px; font-weight:700; color:#059669; text-transform:uppercase; border-bottom:1px solid #D1FAE5; padding-bottom:6px; margin-bottom:14px; }
.stat-row { display:flex; gap:12px; margin-bottom:20px; }
.stat-card { flex:1; background:#ECFDF5; border-radius:10px; padding:16px; text-align:center; border-left:3px solid #059669; }
.stat-value { font-size:26px; font-weight:800; color:#059669; }
.stat-label { font-size:10px; color:#6B7280; text-transform:uppercase; margin-top:4px; }
.info-card { background:#F9FAFB; border-radius:10px; padding:14px; border-left:3px solid #059669; margin-bottom:12px; }
.info-label { font-size:10px; color:#9CA3AF; text-transform:uppercase; margin-bottom:4px; }
.info-value { font-size:16px; font-weight:700; }
table { width:100%; border-collapse:collapse; font-size:12px; }
th { background:#059669; color:#fff; padding:8px 10px; text-align:left; font-weight:600; }
td { padding:8px 10px; border-bottom:1px solid #F3F4F6; }
tfoot td { font-weight:700; background:#ECFDF5; color:#065F46; border-top:2px solid #059669; }
.conclusion { background:linear-gradient(135deg,#059669,#065F46); color:#fff; border-radius:12px; padding:20px 24px; margin-top:24px; }
.conclusion h3 { font-size:16px; font-weight:700; margin-bottom:10px; }
.conclusion p { font-size:13px; line-height:1.6; opacity:0.9; }
.footer { text-align:center; font-size:11px; color:#9CA3AF; margin-top:32px; border-top:1px solid #F3F4F6; padding-top:16px; }
.empty { text-align:center; color:#9CA3AF; padding:32px; font-size:14px; }
</style></head><body>
<div class="cover">
  <div class="cover-logo">⛽</div>
  <div class="cover-title">VehiControl</div>
  <div class="cover-sub">Reporte de Repostajes y Combustible</div>
  <div style="margin-top:10px">
    <span class="filter-badge">📅 ${rangoStr}</span>
  </div>
  <div class="cover-date">Generado el ${now}</div>
</div>
<div class="section">
  <div class="section-title">🚗 Vehículo</div>
  <div class="info-card"><div class="info-label">Nombre</div><div class="info-value">${nombre}</div><div style="font-size:11px;color:#6B7280;margin-top:4px">Placa: ${placa}</div></div>
</div>
<div class="section">
  <div class="section-title">📊 Resumen</div>
  <div class="stat-row">
    <div class="stat-card"><div class="stat-value">${repostajesFiltrados.length}</div><div class="stat-label">Repostajes</div></div>
    <div class="stat-card"><div class="stat-value">${totalLitros.toFixed(1)} L</div><div class="stat-label">Total litros</div></div>
    <div class="stat-card"><div class="stat-value">$${totalCosto.toFixed(2)}</div><div class="stat-label">Gasto total</div></div>
  </div>
  ${repostajesFiltrados.length > 1 ? `<div class="info-card"><div class="info-label">Costo promedio por repostaje</div><div class="info-value" style="color:#059669">$${(totalCosto / repostajesFiltrados.length).toFixed(2)}</div></div>` : ''}
</div>
${repostajesFiltrados.length > 0 ? `
<div class="section">
  <div class="section-title">📋 Detalle de repostajes</div>
  <table>
    <thead><tr><th>Fecha</th><th>Kilometraje</th><th>Litros</th><th>Costo</th><th>Gasolinera</th><th>Notas</th></tr></thead>
    <tbody>${filas}</tbody>
    <tfoot><tr>
      <td colspan="2">TOTAL (${repostajesFiltrados.length} repostajes)</td>
      <td>${totalLitros.toFixed(2)} L</td>
      <td>$${totalCosto.toFixed(2)}</td>
      <td colspan="2"></td>
    </tr></tfoot>
  </table>
</div>` : '<div class="empty">⚠️ No se encontraron repostajes en el período seleccionado.</div>'}
<div class="conclusion">
  <h3>⛽ Conclusión del reporte de combustible</h3>
  <p>El vehículo <b>${nombre}</b> (${placa}) registró <b>${repostajesFiltrados.length} repostajes</b> en el período <b>${rangoStr}</b>, con un consumo total de <b>${totalLitros.toFixed(2)} litros</b> y un gasto total de <b>$${totalCosto.toFixed(2)}</b>.${repostajesFiltrados.length > 1 ? ` El costo promedio por repostaje fue de <b>$${(totalCosto / repostajesFiltrados.length).toFixed(2)}</b>.` : ''} Reporte generado automáticamente por VehiControl.</p>
</div>
<div class="footer">VehiControl · Sistema de Asistencia Vehicular · URBE · Ingeniería en Computación · 2026<br/>Generado el ${now}</div>
</body></html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
export function ReportesScreen({ route }) {
  const vehiculoId = route?.params?.vehiculoId ?? 'vehiculo_yalal_01';

  const [loading,     setLoading]     = useState(true);
  const [generating,  setGenerating]  = useState(false);
  const [vehiculo,    setVehiculo]    = useState(null);
  const [repostajes,  setRepostajes]  = useState([]);
  const [lastTwo,     setLastTwo]     = useState([]);
  const [alertas,     setAlertas]     = useState([]);

  // ── Filtros ──────────────────────────────────────────────────────────────
  const [grupoKey,       setGrupoKey]       = useState(null);  // null = todos
  const [filtroDesde,    setFiltroDesde]    = useState(null);
  const [filtroHasta,    setFiltroHasta]    = useState(null);
  const [showPickerD,    setShowPickerD]    = useState(false);
  const [showPickerH,    setShowPickerH]    = useState(false);

  const consumo  = useMemo(() => consumoKmPorLitroFromLastTwo(lastTwo), [lastTwo]);
  const kmTotal  = useMemo(() => getKilometrajeTotal(vehiculo), [vehiculo]);
  const aviso    = useMemo(() => getMantenimientoAviso(vehiculo), [vehiculo]);
  const proximo  = vehiculo ? Number(vehiculo.ultimo_cambio_aceite_km) + Number(vehiculo.intervalo_mantenimiento) : null;
  const faltan   = proximo != null && kmTotal != null ? proximo - kmTotal : null;

  const gastoMes = useMemo(() => repostajes
    .filter(r => {
      const d = r.fecha?.toDate?.() ?? new Date(r.fecha);
      return d.getMonth() === new Date().getMonth() && d.getFullYear() === new Date().getFullYear();
    })
    .reduce((s, r) => s + Number(r.costo_total ?? 0), 0), [repostajes]);

  // ── Alertas filtradas ────────────────────────────────────────────────────
  const grupoActivo  = GRUPOS.find(g => g.key === grupoKey) ?? GRUPOS[0];
  const alertasFiltradas = useMemo(() => {
    let lista = [...alertas];
    if (grupoActivo.tipos) {
      lista = lista.filter(a => grupoActivo.tipos.includes(a.tipo));
    }
    if (filtroDesde) {
      const desde = new Date(filtroDesde); desde.setHours(0, 0, 0, 0);
      lista = lista.filter(a => { const d = a.timestamp?.toDate?.() ?? new Date(a.timestamp); return d >= desde; });
    }
    if (filtroHasta) {
      const hasta = new Date(filtroHasta); hasta.setHours(23, 59, 59, 999);
      lista = lista.filter(a => { const d = a.timestamp?.toDate?.() ?? new Date(a.timestamp); return d <= hasta; });
    }
    return lista;
  }, [alertas, grupoActivo, filtroDesde, filtroHasta]);

  // ── Repostajes filtrados por fecha ──────────────────────────────────────
  const repostajesFiltrados = useMemo(() => {
    let lista = [...repostajes];
    if (filtroDesde) {
      const desde = new Date(filtroDesde); desde.setHours(0, 0, 0, 0);
      lista = lista.filter(r => { const d = r.fecha?.toDate?.() ?? new Date(r.fecha); return d >= desde; });
    }
    if (filtroHasta) {
      const hasta = new Date(filtroHasta); hasta.setHours(23, 59, 59, 999);
      lista = lista.filter(r => { const d = r.fecha?.toDate?.() ?? new Date(r.fecha); return d <= hasta; });
    }
    return lista;
  }, [repostajes, filtroDesde, filtroHasta]);

  const hayFiltros = grupoKey !== null || filtroDesde !== null || filtroHasta !== null;
  const esRepostajeMode = grupoActivo.esRepostaje;

  useEffect(() => {
    if (!vehiculoId) return;
    const unsubVehiculo = listenVehiculoConfig(vehiculoId, setVehiculo, console.error);
    const unsubAlertas  = listenAlertas(vehiculoId, setAlertas, 200);
    Promise.all([
      fetchRepostajesByVehiculo(vehiculoId),
      fetchRepostajesLastTwo(vehiculoId),
    ]).then(([repos, two]) => {
      setRepostajes(repos);
      setLastTwo(two);
      setLoading(false);
    }).catch(e => { console.error(e); setLoading(false); });
    return () => { unsubVehiculo?.(); unsubAlertas?.(); };
  }, [vehiculoId]);

  const handleGenerarPDFFiltrado = async () => {
    setGenerating(true);
    try {
      let html;
      if (esRepostajeMode) {
        html = buildPdfRepostajесHtml({ vehiculo, repostajesFiltrados, desde: filtroDesde, hasta: filtroHasta });
      } else {
        html = buildPdfFiltradoHtml({ vehiculo, alertasFiltradas, grupo: grupoActivo.key ? grupoActivo : null, desde: filtroDesde, hasta: filtroHasta });
      }
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Compartir reporte filtrado', UTI: 'com.adobe.pdf' });
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudo generar el PDF.');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerarPDFGeneral = async () => {
    setGenerating(true);
    try {
      const html = buildPdfHtml({ vehiculo, repostajes, alertas, consumo, kmTotal, proximo, faltan });
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Reporte general VehiControl', UTI: 'com.adobe.pdf' });
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudo generar el PDF.');
    } finally {
      setGenerating(false);
    }
  };

  if (loading) return <LoadingSpinner message="Preparando datos del reporte…" />;

  const nombre = vehiculo ? `${vehiculo.marca ?? ''} ${vehiculo.modelo ?? ''} ${vehiculo.año ?? ''}`.trim() : 'Vehículo';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>📊 Reportes</Text>
          <Text style={styles.headerSub}>{nombre} · {vehiculo?.placa ?? '—'}</Text>
        </View>

        {aviso && (
          <View style={styles.warnBanner}>
            <Text style={styles.warnTxt}>⚠️ {aviso}</Text>
          </View>
        )}

        {/* ── Stats generales ── */}
        <View style={styles.statsGrid}>
          <StatCard icon="🛣️" label="Kilometraje" value={kmTotal != null ? `${kmTotal.toLocaleString('es-VE')} km` : '—'} color={colors.primary} />
          <StatCard icon="⛽" label="Repostajes" value={String(repostajes.length)} sub="total registrados" />
        </View>
        <View style={styles.statsGrid}>
          <StatCard icon="💰" label="Gasto este mes" value={`$${gastoMes.toFixed(2)}`} color="#059669" />
          <StatCard icon="🔔" label="Total eventos" value={String(alertas.length)} sub="en el historial" color={alertas.some(a => ALERTA_META[a.tipo]?.esError) ? colors.danger : colors.muted} />
        </View>

        {/* ════════════════════════════════════════════════
            SECCIÓN DE FILTROS
        ════════════════════════════════════════════════ */}
        <View style={styles.filterCard}>
          <Text style={styles.filterCardTitle}>🔍 Filtrar reporte de eventos</Text>

          {/* Chips de tipo */}
          <Text style={styles.filterLabel}>Tipo de evento</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {GRUPOS.map(g => {
              const active = grupoKey === g.key;
              const count  = g.esRepostaje
                ? repostajes.length
                : g.tipos
                  ? alertas.filter(a => g.tipos.includes(a.tipo)).length
                  : alertas.length;
              return (
                <Pressable
                  key={String(g.key)}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setGrupoKey(active ? null : g.key)}
                >
                  <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>
                    {g.emoji} {g.label}
                  </Text>
                  <View style={[styles.chipBadge, active && styles.chipBadgeActive]}>
                    <Text style={[styles.chipBadgeTxt, active && { color: colors.primary }]}>{count}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Rango de fechas */}
          <Text style={styles.filterLabel}>Rango de fechas</Text>
          <View style={styles.dateRow}>
            <Pressable style={styles.dateBtn} onPress={() => setShowPickerD(true)}>
              <Text style={styles.dateBtnLabel}>Desde</Text>
              <Text style={styles.dateBtnVal}>{filtroDesde ? fmtDateBtn(filtroDesde) : 'Sin límite'}</Text>
            </Pressable>
            <Text style={styles.dateArrow}>→</Text>
            <Pressable style={styles.dateBtn} onPress={() => setShowPickerH(true)}>
              <Text style={styles.dateBtnLabel}>Hasta</Text>
              <Text style={styles.dateBtnVal}>{filtroHasta ? fmtDateBtn(filtroHasta) : 'Hoy'}</Text>
            </Pressable>
            {(filtroDesde || filtroHasta) && (
              <Pressable style={styles.dateClearBtn} onPress={() => { setFiltroDesde(null); setFiltroHasta(null); }}>
                <Text style={styles.dateClearTxt}>✕</Text>
              </Pressable>
            )}
          </View>

          {showPickerD && (
            <DateTimePicker value={filtroDesde ?? new Date()} mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              maximumDate={filtroHasta ?? new Date()}
              onChange={(_, date) => { setShowPickerD(Platform.OS === 'ios'); if (date) setFiltroDesde(date); }} />
          )}
          {showPickerH && (
            <DateTimePicker value={filtroHasta ?? new Date()} mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              minimumDate={filtroDesde ?? undefined} maximumDate={new Date()}
              onChange={(_, date) => { setShowPickerH(Platform.OS === 'ios'); if (date) setFiltroHasta(date); }} />
          )}

          {/* Resultado del filtro */}
          {(() => {
            const count  = esRepostajeMode ? repostajesFiltrados.length : alertasFiltradas.length;
            const label  = esRepostajeMode ? 'repostaje' : 'evento';
            return (
              <View style={[styles.filterResult, { backgroundColor: count === 0 ? colors.dangerLight : colors.successLight }]}>
                <Text style={[styles.filterResultTxt, { color: count === 0 ? colors.danger : colors.success }]}>
                  {count === 0
                    ? '⚠️ Sin resultados para los filtros aplicados'
                    : `✅ ${count} ${label}${count !== 1 ? 's' : ''} encontrado${count !== 1 ? 's' : ''}`}
                </Text>
              </View>
            );
          })()}
        </View>

        {/* ── Preview alertas filtradas ── */}
        {!esRepostajeMode && alertasFiltradas.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {grupoActivo.key ? `${grupoActivo.emoji} Eventos — ${grupoActivo.label}` : '📋 Todos los eventos'}
              {(filtroDesde || filtroHasta) ? `  ·  ${filtroDesde ? fmtDateBtn(filtroDesde) : '∞'} → ${filtroHasta ? fmtDateBtn(filtroHasta) : 'hoy'}` : ''}
            </Text>
            {alertasFiltradas.slice(0, 8).map(a => {
              const meta = ALERTA_META[a.tipo] ?? { emoji: '🔔', label: a.tipo, color: colors.muted, esError: false };
              return (
                <View key={a.id} style={[styles.alertRow, meta.esError && styles.alertRowError]}>
                  <Text style={styles.alertEmoji}>{meta.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.alertLabel, { color: meta.color }]}>{meta.label}</Text>
                    <Text style={styles.alertMsg} numberOfLines={2}>{a.mensaje}</Text>
                  </View>
                  <Text style={styles.alertTime}>{fmt(a.timestamp)}</Text>
                </View>
              );
            })}
            {alertasFiltradas.length > 8 && (
              <Text style={styles.moreNote}>+{alertasFiltradas.length - 8} eventos más incluidos en el PDF</Text>
            )}
          </View>
        )}

        {/* ── Preview repostajes filtrados ── */}
        {esRepostajeMode && repostajesFiltrados.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              ⛽ Repostajes{(filtroDesde || filtroHasta) ? `  ·  ${filtroDesde ? fmtDateBtn(filtroDesde) : '∞'} → ${filtroHasta ? fmtDateBtn(filtroHasta) : 'hoy'}` : ''}
            </Text>
            {repostajesFiltrados.slice(0, 6).map((r, i) => (
              <View key={r.id ?? i} style={styles.repoRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.repoDate}>{fmt(r.fecha)}</Text>
                  <Text style={styles.repoStation}>{r.gasolinera || 'Gasolinera no especificada'} · {Number(r.kilometraje_actual).toLocaleString()} km</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.repoCosto}>${Number(r.costo_total).toFixed(2)}</Text>
                  <Text style={styles.repoLitros}>{Number(r.litros_introducidos).toFixed(2)} L</Text>
                </View>
              </View>
            ))}
            {repostajesFiltrados.length > 6 && (
              <Text style={styles.moreNote}>+{repostajesFiltrados.length - 6} repostajes más incluidos en el PDF</Text>
            )}
            <View style={[styles.repoTotales]}>
              <Text style={styles.repoTotalLabel}>Total del período</Text>
              <Text style={styles.repoTotalVal}>
                {repostajesFiltrados.reduce((s, r) => s + Number(r.litros_introducidos ?? 0), 0).toFixed(2)} L · ${repostajesFiltrados.reduce((s, r) => s + Number(r.costo_total ?? 0), 0).toFixed(2)}
              </Text>
            </View>
          </View>
        )}

        {/* ════════════════════════════════════════════════
            BOTONES DE EXPORTACIÓN
        ════════════════════════════════════════════════ */}
        <View style={styles.actionsSection}>
          <Text style={styles.actionsTitle}>Generar PDF</Text>

          {/* Reporte filtrado */}
          <Pressable
            style={({ pressed }) => [styles.pdfBtnFiltrado, (!hayFiltros || generating || pressed) && { opacity: 0.7 }]}
            onPress={handleGenerarPDFFiltrado}
            disabled={generating}
          >
            <Text style={styles.pdfBtnIcon}>🔍</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.pdfBtnTitle}>
                {generating ? 'Generando…' : 'Exportar reporte filtrado'}
              </Text>
              <Text style={styles.pdfBtnSub}>
                {hayFiltros
                  ? esRepostajeMode
                    ? `⛽ Repostajes · ${repostajesFiltrados.length} registros · ${filtroDesde || filtroHasta ? 'Con rango de fecha' : 'Sin filtro de fecha'}`
                    : `${grupoActivo.key ? grupoActivo.label : 'Todos'} · ${alertasFiltradas.length} eventos · ${filtroDesde || filtroHasta ? 'Con rango de fecha' : 'Sin filtro de fecha'}`
                  : 'Selecciona un tipo o rango de fecha arriba'}
              </Text>
            </View>
          </Pressable>

          {/* Reporte general */}
          <Pressable
            style={({ pressed }) => [styles.pdfBtnGeneral, (generating || pressed) && { opacity: 0.85 }]}
            onPress={handleGenerarPDFGeneral}
            disabled={generating}
          >
            <Text style={styles.pdfBtnIcon}>📄</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.pdfBtnTitleGeneral}>{generating ? 'Generando…' : 'Reporte general completo'}</Text>
              <Text style={styles.pdfBtnSubGeneral}>Todo el historial · Combustible · Mantenimiento · Alertas</Text>
            </View>
          </Pressable>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg },

  header:      { marginBottom: spacing.md },
  headerTitle: { ...typography.h2, color: colors.text },
  headerSub:   { ...typography.body, color: colors.muted, marginTop: 2 },

  warnBanner: { backgroundColor: '#FEF3C7', borderRadius: radius.lg, padding: 12, marginBottom: spacing.md, borderWidth: 1, borderColor: '#FDE68A' },
  warnTxt:    { fontSize: 13, color: '#92400E', fontWeight: '600' },

  statsGrid: { flexDirection: 'row', gap: 10, marginBottom: 10 },

  // ── Filtros ──
  filterCard: {
    backgroundColor: colors.card, borderRadius: radius.xl,
    padding: spacing.lg, marginBottom: spacing.md,
    borderWidth: 1.5, borderColor: colors.border, ...shadow.sm,
  },
  filterCardTitle: { fontSize: 14, fontWeight: '800', color: colors.text, marginBottom: 16 },
  filterLabel:     { fontSize: 11, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },

  chipsRow: { flexDirection: 'row', gap: 8, paddingBottom: 4, marginBottom: 16 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.bg, borderRadius: radius.pill,
    paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1.5, borderColor: colors.border,
  },
  chipActive:       { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  chipTxt:          { fontSize: 12, fontWeight: '600', color: colors.muted },
  chipTxtActive:    { color: colors.primary },
  chipBadge:        { backgroundColor: colors.border, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
  chipBadgeActive:  { backgroundColor: colors.primary + '25' },
  chipBadgeTxt:     { fontSize: 10, fontWeight: '800', color: colors.muted },

  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  dateBtn: {
    flex: 1, backgroundColor: colors.bg, borderRadius: radius.md,
    padding: 12, borderWidth: 1.5, borderColor: colors.border,
  },
  dateBtnLabel: { fontSize: 10, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 2 },
  dateBtnVal:   { fontSize: 13, fontWeight: '700', color: colors.text },
  dateArrow:    { fontSize: 16, color: colors.muted },
  dateClearBtn: { backgroundColor: colors.dangerLight, borderRadius: radius.pill, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  dateClearTxt: { fontSize: 14, color: colors.danger, fontWeight: '800' },

  filterResult:    { borderRadius: radius.md, padding: 10, alignItems: 'center' },
  filterResultTxt: { fontSize: 13, fontWeight: '700' },

  // ── Preview ──
  section:      { backgroundColor: colors.card, borderRadius: radius.xl, padding: spacing.lg, marginBottom: spacing.md, ...shadow.sm },
  sectionTitle: { fontSize: 11, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
  alertRow:     { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.divider },
  alertRowError:{ backgroundColor: '#FFF1F2', marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  alertEmoji:   { fontSize: 20, marginTop: 1 },
  alertLabel:   { fontSize: 12, fontWeight: '700' },
  alertMsg:     { fontSize: 12, color: colors.muted, marginTop: 1, lineHeight: 17 },
  alertTime:    { fontSize: 11, color: colors.subtle, marginTop: 2 },
  moreNote:     { textAlign: 'center', fontSize: 12, color: colors.muted, paddingTop: 10, fontStyle: 'italic' },

  repoRow:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.divider },
  repoDate:      { fontSize: 13, fontWeight: '600', color: colors.text },
  repoStation:   { fontSize: 11, color: colors.muted, marginTop: 1 },
  repoCosto:     { fontSize: 15, fontWeight: '800', color: '#059669' },
  repoLitros:    { fontSize: 11, color: colors.muted, marginTop: 1 },
  repoTotales:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, marginTop: 4 },
  repoTotalLabel:{ fontSize: 12, fontWeight: '700', color: colors.muted },
  repoTotalVal:  { fontSize: 14, fontWeight: '800', color: '#059669' },

  // ── Botones ──
  actionsSection: { marginBottom: spacing.md },
  actionsTitle:   { fontSize: 11, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },

  pdfBtnFiltrado: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#0F766E', borderRadius: radius.xl,
    padding: 18, marginBottom: 10, ...shadow.md,
  },
  pdfBtnGeneral: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.primary, borderRadius: radius.xl,
    padding: 18, marginBottom: 10, ...shadow.md,
  },
  pdfBtnIcon:         { fontSize: 32 },
  pdfBtnTitle:        { color: '#fff', fontSize: 15, fontWeight: '800' },
  pdfBtnSub:          { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
  pdfBtnTitleGeneral: { color: '#fff', fontSize: 15, fontWeight: '800' },
  pdfBtnSubGeneral:   { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
});
