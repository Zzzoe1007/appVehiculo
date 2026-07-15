import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { listenAlertas, ALERTA_META } from '../services/alertas';
import { colors, radius, shadow, spacing, typography } from '../theme';

function tiempoRelativo(ts) {
  if (!ts) return '—';
  const fecha = ts?.toDate?.() ?? new Date(ts);
  const diff  = Date.now() - fecha.getTime();
  const min   = Math.floor(diff / 60000);
  if (min < 1)   return 'Hace un momento';
  if (min < 60)  return `Hace ${min} min`;
  const hr = Math.floor(min / 60);
  if (hr < 24)   return `Hace ${hr} h`;
  const dias = Math.floor(hr / 24);
  if (dias === 1) return 'Ayer';
  if (dias < 7)  return `Hace ${dias} días`;
  return fecha.toLocaleDateString('es-VE', { day: 'numeric', month: 'short' });
}

function horaExacta(ts) {
  if (!ts) return '';
  const fecha = ts?.toDate?.() ?? new Date(ts);
  return fecha.toLocaleString('es-VE', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function AlertCard({ item }) {
  const meta    = ALERTA_META[item.tipo] ?? { emoji: '🔔', label: item.tipo, color: colors.muted, esError: false };
  const esError = meta.esError === true;
  return (
    <View style={[styles.card, { borderLeftColor: meta.color }, esError && styles.cardError]}>
      <View style={[styles.iconCircle, { backgroundColor: meta.color + '22' }]}>
        <Text style={styles.iconTxt}>{meta.emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.cardTop}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, flexWrap: 'wrap' }}>
            <Text style={[styles.cardType, { color: meta.color }]}>{meta.label}</Text>
            {esError && (
              <View style={styles.errorBadge}>
                <Text style={styles.errorBadgeTxt}>ERROR</Text>
              </View>
            )}
          </View>
          <Text style={styles.cardTime}>{tiempoRelativo(item.timestamp)}</Text>
        </View>
        <Text style={[styles.cardMsg, esError && styles.cardMsgError]}>{item.mensaje}</Text>
        <Text style={styles.cardDate}>{horaExacta(item.timestamp)}</Text>
      </View>
    </View>
  );
}

export function AlertHistoryScreen({ route }) {
  const vehiculoId = route?.params?.vehiculoId ?? 'vehiculo_yalal_01';
  const [alertas, setAlertas] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = listenAlertas(vehiculoId, (data) => {
      setAlertas(data);
      setLoading(false);
    });
    return () => unsub?.();
  }, [vehiculoId]);

  // Agrupar por tipo para el resumen
  const resumen = alertas.reduce((acc, a) => {
    acc[a.tipo] = (acc[a.tipo] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <SafeAreaView style={styles.safe}>
      {/* Resumen de eventos */}
      {!loading && alertas.length > 0 && (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>Resumen de eventos</Text>
          <View style={styles.summaryRow}>
            {Object.entries(resumen).slice(0, 4).map(([tipo, count]) => {
              const meta = ALERTA_META[tipo] ?? { emoji: '🔔', color: colors.muted };
              return (
                <View key={tipo} style={[styles.summaryChip, { borderColor: meta.color + '50', backgroundColor: meta.color + '12' }]}>
                  <Text style={styles.summaryEmoji}>{meta.emoji}</Text>
                  <Text style={[styles.summaryCount, { color: meta.color }]}>{count}</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {loading ? (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>⏳</Text>
          <Text style={styles.emptyTxt}>Cargando historial…</Text>
        </View>
      ) : alertas.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>✅</Text>
          <Text style={styles.emptyTitle}>Sin alertas registradas</Text>
          <Text style={styles.emptyTxt}>El sistema no ha detectado eventos de alerta. Todo funciona correctamente.</Text>
        </View>
      ) : (
        <FlatList
          data={alertas}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <AlertCard item={item} />}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },

  summary: {
    backgroundColor: colors.card,
    paddingHorizontal: spacing.lg, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  summaryTitle: { ...typography.label, color: colors.muted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  summaryRow:   { flexDirection: 'row', gap: 10 },
  summaryChip:  { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
  summaryEmoji: { fontSize: 16 },
  summaryCount: { fontSize: 16, fontWeight: '800' },

  list: { padding: spacing.lg },

  card: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    backgroundColor: colors.card, borderRadius: radius.lg,
    padding: 14, borderLeftWidth: 3,
    ...shadow.sm,
  },
  cardError:     { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' },
  iconCircle:    { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  iconTxt:       { fontSize: 20 },
  cardTop:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4, gap: 8 },
  cardType:      { fontSize: 13, fontWeight: '700' },
  cardTime:      { fontSize: 11, color: colors.subtle },
  cardMsg:       { fontSize: 13, color: colors.text, lineHeight: 19, marginBottom: 4 },
  cardMsgError:  { color: '#9F1239', fontWeight: '500' },
  cardDate:      { fontSize: 11, color: colors.subtle },
  errorBadge:    { backgroundColor: '#DC2626', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  errorBadgeTxt: { color: '#fff', fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyEmoji: { fontSize: 52, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  emptyTxt:   { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 21 },
});
