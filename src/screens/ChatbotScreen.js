import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { GeminiErrorType, sendMessageToGemini } from '../services/gemini';
import { listenVehiculoConfig, getKilometrajeTotal } from '../services/vehiculo';
import { fetchRepostajesByVehiculo } from '../services/repostajes';
import { colors, radius, shadow, spacing, typography } from '../theme';

const VEHICULO_ID = 'vehiculo_yalal_01';

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'model',
  text: '¡Hola! Soy VehiBot 🤖. Tengo acceso a los datos en tiempo real de tu Toyota Corolla 2019. Puedo ayudarte con mantenimiento, consumo, rutas, alertas y más. ¿En qué te ayudo?',
  ts: Date.now(),
  isError: false,
  action: null,
};

const SUGGESTIONS = [
  '¿Cuándo debo cambiar el aceite?',
  '¿Cuál es mi consumo actual de combustible?',
  '¿Qué es una geocerca y cómo funciona?',
  '¿Cómo registro un repostaje?',
];

// Pantallas a las que VehiBot puede navegar
const SCREEN_MAP = {
  Dashboard:        { label: 'Dashboard',             emoji: '📊' },
  RouteHistory:     { label: 'Historial de rutas',    emoji: '🗺️' },
  Repostajes:       { label: 'Combustible y gastos',  emoji: '⛽' },
  EmergencyContact: { label: 'Contacto de emergencia',emoji: '🚨' },
};

// Extrae [IR:ScreenName] del texto del bot y devuelve { cleanText, action }
function parseAction(text) {
  const match = text.match(/\[IR:([A-Za-z]+)\]/);
  if (!match) return { cleanText: text, action: null };
  const screen = match[1];
  const cleanText = text.replace(/\s*\[IR:[A-Za-z]+\]/, '').trim();
  return { cleanText, action: SCREEN_MAP[screen] ? { screen, ...SCREEN_MAP[screen] } : null };
}

function timeStr(ts) {
  return new Date(ts).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
}

// ─── Burbuja de mensaje ───────────────────────────────────────────────────────
function MessageBubble({ item, onNavigate }) {
  const isUser = item.role === 'user';
  return (
    <View style={[styles.bubbleRow, isUser ? styles.rowUser : styles.rowBot]}>
      {!isUser && (
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>🤖</Text>
        </View>
      )}
      <View style={{ maxWidth: '80%' }}>
        <View style={[
          styles.bubble,
          isUser  ? styles.bubbleUser  : styles.bubbleBot,
          item.isError && styles.bubbleError,
        ]}>
          <Text style={[
            styles.bubbleTxt,
            isUser ? styles.bubbleTxtUser : styles.bubbleTxtBot,
            item.isError && styles.bubbleTxtError,
          ]}>
            {item.text}
          </Text>
          <Text style={[styles.bubbleTime, isUser ? styles.timeUser : styles.timeBot]}>
            {timeStr(item.ts)}
          </Text>
        </View>
        {/* Botón de navegación si el bot sugirió una pantalla */}
        {item.action && (
          <Pressable
            style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.75 }]}
            onPress={() => onNavigate(item.action.screen)}
          >
            <Text style={styles.actionBtnTxt}>
              {item.action.emoji} Ir a {item.action.label} →
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Typing() {
  return (
    <View style={[styles.bubbleRow, styles.rowBot]}>
      <View style={styles.avatar}><Text style={styles.avatarText}>🤖</Text></View>
      <View style={[styles.bubble, styles.bubbleBot, styles.typingBubble]}>
        <ActivityIndicator size="small" color={colors.muted} />
        <Text style={styles.typingTxt}>VehiBot está pensando…</Text>
      </View>
    </View>
  );
}

// ─── Pantalla ─────────────────────────────────────────────────────────────────
export function ChatbotScreen({ navigation }) {
  const [messages,  setMessages]  = useState([WELCOME_MESSAGE]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [vehicleCtx, setVehicleCtx] = useState({});
  const listRef = useRef(null);

  // Cargar contexto del vehículo al montar
  useEffect(() => {
    let unsub;
    try {
      unsub = listenVehiculoConfig(VEHICULO_ID, async (config) => {
        if (!config) return;
        let ultimoRepostaje = null;
        try {
          const repos = await fetchRepostajesByVehiculo(VEHICULO_ID);
          if (repos?.length > 0) {
            const last = repos[repos.length - 1];
            ultimoRepostaje = {
              litros:      last.litros,
              tipo:        last.tipo_combustible ?? 'combustible',
              gasolinera:  last.gasolinera ?? '',
              fecha:       last.fecha ? new Date(last.fecha.toDate?.() ?? last.fecha).toLocaleDateString('es-VE') : '',
            };
          }
        } catch (_) {}

        setVehicleCtx({
          vehiculoNombre:       `${config.marca ?? ''} ${config.modelo ?? ''} ${config.año ?? ''}`.trim(),
          kmActual:             config.kilometraje_total ?? null,
          kmProxCambioAceite:   config.proximo_cambio_aceite ?? null,
          ultimoRepostaje,
        });
      });
    } catch (_) {}
    return () => unsub?.();
  }, []);

  useEffect(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 120);
  }, [messages, isLoading]);

  const addMessage = (role, text, isError = false, action = null) =>
    setMessages((prev) => [
      ...prev,
      { id: `${role}_${Date.now()}`, role, text, ts: Date.now(), isError, action },
    ]);

  const handleSend = async (overrideText) => {
    const text = (overrideText ?? inputText).trim();
    if (!text || isLoading) return;

    setInputText('');
    setMessages((prev) => [
      ...prev,
      { id: `user_${Date.now()}`, role: 'user', text, ts: Date.now(), isError: false, action: null },
    ]);
    setIsLoading(true);

    try {
      const history = [...messages, { role: 'user', text }]
        .filter((m) => m.id !== 'welcome' && !m.isError)
        .map((m) => ({ role: m.role, text: m.text }));

      const raw = await sendMessageToGemini(history, vehicleCtx);
      const { cleanText, action } = parseAction(raw);
      addMessage('model', cleanText, false, action);

    } catch (err) {
      console.error('[VehiBot]', err.type, err.message);
      addMessage('model', err.message, true, null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNavigate = (screen) => navigation.navigate(screen);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {/* Cabecera */}
        <View style={styles.header}>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarTxt}>🤖</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerName}>VehiBot</Text>
            <View style={styles.headerStatus}>
              <View style={styles.onlineDot} />
              <Text style={styles.headerStatusTxt}>
                {vehicleCtx.vehiculoNombre
                  ? `${vehicleCtx.vehiculoNombre} · ${vehicleCtx.kmActual?.toLocaleString('es-VE')} km`
                  : 'Asistente vehicular · Groq AI'}
              </Text>
            </View>
          </View>
        </View>

        {/* Lista de mensajes */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <MessageBubble item={item} onNavigate={handleNavigate} />}
          contentContainerStyle={styles.messageList}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={isLoading ? <Typing /> : null}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        />

        {/* Sugerencias rápidas */}
        {messages.length <= 1 && (
          <View style={styles.suggestions}>
            <Text style={styles.suggestionsTitle}>Preguntas frecuentes</Text>
            <View style={styles.suggestionsRow}>
              {SUGGESTIONS.map((s) => (
                <Pressable
                  key={s}
                  style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}
                  onPress={() => handleSend(s)}
                >
                  <Text style={styles.chipTxt}>{s}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Barra de entrada */}
        <View style={styles.inputBar}>
          <TextInput
            style={styles.textInput}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Pregúntale a VehiBot…"
            placeholderTextColor={colors.subtle}
            multiline
            maxLength={500}
            returnKeyType="send"
            blurOnSubmit
            onSubmitEditing={() => handleSend()}
            editable={!isLoading}
          />
          <Pressable
            style={({ pressed }) => [
              styles.sendBtn,
              (!inputText.trim() || isLoading) && styles.sendBtnOff,
              pressed && { transform: [{ scale: 0.90 }] },
            ]}
            onPress={() => handleSend()}
            disabled={!inputText.trim() || isLoading}
          >
            {isLoading
              ? <ActivityIndicator size="small" color="#fff" />
              : <Text style={styles.sendIcon}>➤</Text>
            }
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ─── Estilos ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe:  { flex: 1, backgroundColor: '#F0F4FF' },
  flex:  { flex: 1 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card,
    paddingHorizontal: 16, paddingVertical: 12, gap: 12,
    borderBottomWidth: 1, borderBottomColor: colors.border,
    ...shadow.sm,
  },
  headerAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.primary,
  },
  headerAvatarTxt: { fontSize: 22 },
  headerName:      { fontSize: 16, fontWeight: '700', color: colors.text },
  headerStatus:    { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  onlineDot:       { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  headerStatusTxt: { fontSize: 11, color: colors.muted, flexShrink: 1 },

  messageList: { paddingHorizontal: 14, paddingTop: 16, paddingBottom: 8 },

  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 12, gap: 8 },
  rowUser:   { justifyContent: 'flex-end' },
  rowBot:    { justifyContent: 'flex-start' },

  avatar: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  avatarText: { fontSize: 16 },

  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14, paddingVertical: 10,
    ...shadow.sm,
  },
  bubbleUser:  { backgroundColor: colors.primary,  borderBottomRightRadius: 4 },
  bubbleBot:   { backgroundColor: colors.card, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.border },
  bubbleError: { backgroundColor: '#FFF1F2', borderColor: '#FECDD3', borderWidth: 1 },

  bubbleTxt:      { fontSize: 15, lineHeight: 22 },
  bubbleTxtUser:  { color: '#FFFFFF' },
  bubbleTxtBot:   { color: colors.text },
  bubbleTxtError: { color: '#9F1239' },

  bubbleTime: { fontSize: 10, marginTop: 4 },
  timeUser:   { color: 'rgba(255,255,255,0.60)', textAlign: 'right' },
  timeBot:    { color: colors.subtle },

  // Botón de navegación
  actionBtn: {
    marginTop: 6,
    backgroundColor: colors.primaryLight,
    borderRadius: radius.lg,
    paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: '#BFDBFE',
    alignSelf: 'flex-start',
  },
  actionBtnTxt: { color: colors.primary, fontSize: 13, fontWeight: '600' },

  typingBubble: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  typingTxt:    { fontSize: 13, color: colors.muted, fontStyle: 'italic' },

  suggestions:      { paddingHorizontal: 14, paddingBottom: 8 },
  suggestionsTitle: { ...typography.caption, color: colors.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  suggestionsRow:   { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.pill,
    paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: '#BFDBFE',
  },
  chipTxt: { color: colors.primary, fontSize: 12, fontWeight: '500' },

  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end',
    backgroundColor: colors.card,
    paddingHorizontal: 12, paddingVertical: 10, gap: 10,
    borderTopWidth: 1, borderTopColor: colors.border,
    ...shadow.sm,
  },
  textInput: {
    flex: 1, backgroundColor: colors.bg,
    borderWidth: 1.5, borderColor: colors.border,
    borderRadius: radius.xl,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    fontSize: 15, color: colors.text, maxHeight: 100,
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    ...shadow.md,
  },
  sendBtnOff: { backgroundColor: colors.border },
  sendIcon:   { color: '#fff', fontSize: 16, fontWeight: '700' },
});
