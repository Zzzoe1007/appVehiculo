/**
 * seedFirebase.js
 * ─────────────────────────────────────────────────────────────────
 * Script de seed para Firebase Firestore.
 * Puebla datos simulados para el usuario 30390785 (Yalal) en Maracaibo.
 *
 * INSTRUCCIONES:
 *  1. En la consola de Firebase > Configuración del proyecto > Cuentas de servicio
 *     → Generar nueva clave privada → guarda como serviceAccountKey.json en esta carpeta
 *  2. npm install firebase-admin   (en esta carpeta o globalmente)
 *  3. node scripts/seedFirebase.js
 * ─────────────────────────────────────────────────────────────────
 */

const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

// ═══════════════════════════════════════════════════════════════
// CONSTANTES
// ═══════════════════════════════════════════════════════════════
const VEHICULO_ID = 'vehiculo_yalal_01';   // ID del documento en vehiculos/
const CEDULA = '30390785';

// ═══════════════════════════════════════════════════════════════
// HELPER: Timestamp desde Date
// ═══════════════════════════════════════════════════════════════
const ts = (d) => admin.firestore.Timestamp.fromDate(d);

function date(year, month, day, h = 12, m = 0, s = 0) {
  return new Date(year, month - 1, day, h, m, s);
}

// ═══════════════════════════════════════════════════════════════
// 1. USUARIO
// ═══════════════════════════════════════════════════════════════
async function seedUsuario() {
  console.log('📋 Creando usuario...');
  const snap = await db.collection('Usuarios').where('cedula', '==', CEDULA).limit(1).get();

  const data = {
    cedula: CEDULA,
    password: '1',
    nombre: 'Yalal',
    apellido: 'Estudiante',
    vehiculo_id: VEHICULO_ID,
  };

  if (snap.empty) {
    await db.collection('Usuarios').add(data);
    console.log('   ✅ Usuario creado');
  } else {
    await snap.docs[0].ref.update(data);
    console.log('   ✅ Usuario actualizado');
  }
}

// ═══════════════════════════════════════════════════════════════
// 2. VEHÍCULO
//    Toyota Corolla 2019 · Placa AB123CD
//    km total: 49 650 → próximo cambio aceite a los 50 000 km
//    (faltarán 350 km → dispara la alerta amarilla)
// ═══════════════════════════════════════════════════════════════
async function seedVehiculo() {
  console.log('🚗 Creando vehículo...');
  await db.collection('vehiculos').doc(VEHICULO_ID).set({
    marca: 'Toyota',
    modelo: 'Corolla',
    anio: 2019,
    placa: 'AB123CD',
    color: 'Blanco',
    kilometraje_total: 49650,
    ultimo_cambio_aceite_km: 45000,
    intervalo_mantenimiento: 5000,
    motorEncendido: true,
  });
  console.log('   ✅ Vehículo registrado');
}

// ═══════════════════════════════════════════════════════════════
// 3. TELEMETRÍA EN VIVO
//    Vehículo parqueado en Bella Vista, Maracaibo
// ═══════════════════════════════════════════════════════════════
async function seedTelemetriaLive() {
  console.log('📡 Creando telemetría en vivo...');

  // Eliminar docs previos del vehículo sin timestamp (para no duplicar)
  const existing = await db.collection('telemetria')
    .where('vehiculo_id', '==', VEHICULO_ID)
    .limit(5)
    .get();
  const batch = db.batch();
  existing.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();

  await db.collection('telemetria').add({
    vehiculo_id: VEHICULO_ID,
    ubicacion: '10.6720,-71.6200',   // Bella Vista, Maracaibo
    velocidad: 0,
    motorEncendido: true,
    timestamp: ts(new Date()),
    bateria: 92,
    temperatura_motor: 90,
  });
  console.log('   ✅ Telemetría en vivo creada (Bella Vista, Maracaibo)');
}

// ═══════════════════════════════════════════════════════════════
// 4. TELEMETRÍA HISTÓRICA — RUTAS EN MARACAIBO
// ═══════════════════════════════════════════════════════════════
const ROUTES = [
  // ── Ruta 1: 28 May 2026 · Bella Vista → URBE University (~7.8 km) ──
  {
    date: [2026, 5, 28],
    label: 'Bella Vista → URBE University',
    startHour: 7,
    points: [
      '10.6720,-71.6200',
      '10.6738,-71.6185',
      '10.6755,-71.6160',
      '10.6770,-71.6140',
      '10.6790,-71.6120',
      '10.6812,-71.6098',
      '10.6836,-71.6080',
      '10.6858,-71.6063',
      '10.6882,-71.6048',
      '10.6905,-71.6025',
      '10.6922,-71.5998',
      '10.6942,-71.5975',
      '10.6962,-71.5958',
      '10.6980,-71.5938',
      '10.7000,-71.5918',
      '10.7018,-71.5895',
      '10.7032,-71.5870',
      '10.7042,-71.5832',
      '10.7048,-71.5795',
      '10.7050,-71.5766',
    ],
  },

  // ── Ruta 2: 01 Jun 2026 · Bella Vista → Centro Maracaibo (~5.2 km) ──
  {
    date: [2026, 6, 1],
    label: 'Bella Vista → Centro Maracaibo',
    startHour: 9,
    points: [
      '10.6720,-71.6200',
      '10.6700,-71.6220',
      '10.6680,-71.6240',
      '10.6660,-71.6260',
      '10.6638,-71.6275',
      '10.6615,-71.6292',
      '10.6595,-71.6312',
      '10.6572,-71.6332',
      '10.6550,-71.6352',
      '10.6530,-71.6365',
      '10.6510,-71.6375',
      '10.6490,-71.6378',
      '10.6470,-71.6378',
      '10.6450,-71.6378',
      '10.6430,-71.6378',
      '10.6412,-71.6378',
      '10.6395,-71.6378',
      '10.6390,-71.6377',
    ],
  },

  // ── Ruta 3: 03 Jun 2026 · Bella Vista → Lago Mall área (~6.5 km) ──
  {
    date: [2026, 6, 3],
    label: 'Bella Vista → Lago Mall (Circunvalación)',
    startHour: 14,
    points: [
      '10.6720,-71.6200',
      '10.6750,-71.6180',
      '10.6780,-71.6155',
      '10.6812,-71.6130',
      '10.6842,-71.6110',
      '10.6870,-71.6090',
      '10.6902,-71.6070',
      '10.6930,-71.6050',
      '10.6960,-71.6028',
      '10.6990,-71.6010',
      '10.7020,-71.5995',
      '10.7050,-71.5980',
      '10.7070,-71.5970',
      '10.7062,-71.6010',
      '10.7050,-71.6052',
      '10.7038,-71.6092',
      '10.7028,-71.6135',
      '10.7018,-71.6175',
      '10.7008,-71.6215',
      '10.6998,-71.6252',
    ],
  },
];

async function seedHistoricRoutes() {
  console.log('🗺️  Creando rutas históricas en Maracaibo...');

  for (const route of ROUTES) {
    const [year, month, day] = route.date;
    const baseDate = date(year, month, day, route.startHour, 0, 0);
    const batch = db.batch();

    route.points.forEach((ubicacion, i) => {
      const pointDate = new Date(baseDate.getTime() + i * 2 * 60 * 1000); // cada 2 min
      const ref = db.collection('telemetria').doc();
      batch.set(ref, {
        vehiculo_id: VEHICULO_ID,
        ubicacion,
        velocidad: i === 0 || i === route.points.length - 1 ? 0 : Math.floor(25 + Math.random() * 30),
        motorEncendido: true,
        timestamp: ts(pointDate),
        bateria: 90 - Math.floor(i * 0.2),
        temperatura_motor: 88 + Math.floor(Math.random() * 6),
      });
    });

    await batch.commit();
    console.log(`   ✅ Ruta ${route.label}: ${route.points.length} puntos GPS`);
  }
}

// ═══════════════════════════════════════════════════════════════
// 5. REPOSTAJES
//    Datos diseñados para mostrar el cálculo exacto de rendimiento
//
//    Historial:
//    ┌──────────────┬────────────┬──────┬────────┬──────────────────────────┐
//    │ Fecha        │ km tablero │ L    │ $      │ Gasolinera               │
//    ├──────────────┼────────────┼──────┼────────┼──────────────────────────┤
//    │ 05 May 2026  │ 47 200     │ 42   │ $4.20  │ Terpel Bella Vista       │
//    │ 20 May 2026  │ 47 650     │ 35   │ $3.50  │ Shell Las Mercedes       │
//    │ 01 Jun 2026  │ 48 100     │ 38   │ $3.80  │ PDV Centro Maracaibo     │
//    │ 03 Jun 2026  │ 48 520     │ 40   │ $4.00  │ Terpel Oeste             │
//    └──────────────┴────────────┴──────┴────────┴──────────────────────────┘
//
//    CÁLCULOS:
//    Repostaje 2: (47650 - 47200) / 35 = 450 / 35 = 12.86 km/L
//    Repostaje 3: (48100 - 47650) / 38 = 450 / 38 = 11.84 km/L
//    Repostaje 4: (48520 - 48100) / 40 = 420 / 40 = 10.50 km/L ← último
//
//    Gasto del mes (junio 2026):
//    $3.80 + $4.00 = $7.80 · 2 repostajes · promedio $3.90
// ═══════════════════════════════════════════════════════════════
const REPOSTAJES = [
  {
    fecha: date(2026, 5, 5, 16, 30),
    kilometraje_actual: 47200,
    litros_introducidos: 42,
    costo_total: 4.20,
    gasolinera: 'Terpel Bella Vista',
  },
  {
    fecha: date(2026, 5, 20, 10, 15),
    kilometraje_actual: 47650,
    litros_introducidos: 35,
    costo_total: 3.50,
    gasolinera: 'Shell Las Mercedes',
    // Rendimiento: (47650 - 47200) / 35 = 12.86 km/L
  },
  {
    fecha: date(2026, 6, 1, 18, 45),
    kilometraje_actual: 48100,
    litros_introducidos: 38,
    costo_total: 3.80,
    gasolinera: 'PDV Centro Maracaibo',
    // Rendimiento: (48100 - 47650) / 38 = 11.84 km/L
  },
  {
    fecha: date(2026, 6, 3, 12, 0),
    kilometraje_actual: 48520,
    litros_introducidos: 40,
    costo_total: 4.00,
    gasolinera: 'Terpel Oeste',
    // Rendimiento: (48520 - 48100) / 40 = 10.50 km/L  ← ÚLTIMO (mostrado en app)
  },
];

async function seedRepostajes() {
  console.log('⛽ Creando repostajes...');

  // Limpiar repostajes previos del vehículo
  const existing = await db.collection('repostajes')
    .where('vehiculo_id', '==', VEHICULO_ID)
    .get();
  const batch = db.batch();
  existing.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();

  for (const r of REPOSTAJES) {
    await db.collection('repostajes').add({
      vehiculo_id: VEHICULO_ID,
      fecha: ts(r.fecha),
      kilometraje_actual: r.kilometraje_actual,
      litros_introducidos: r.litros_introducidos,
      costo_total: r.costo_total,
      gasolinera: r.gasolinera,
      createdAt: ts(r.fecha),
    });
    console.log(`   ✅ Repostaje ${r.fecha.toLocaleDateString('es-VE')} — ${r.kilometraje_actual} km · ${r.litros_introducidos} L · $${r.costo_total}`);
  }

  console.log('\n   📊 RESUMEN DE CÁLCULOS:');
  console.log('   Repostaje 2: (47650 − 47200) / 35 = 450 / 35 = 12.86 km/L');
  console.log('   Repostaje 3: (48100 − 47650) / 38 = 450 / 38 = 11.84 km/L');
  console.log('   Repostaje 4: (48520 − 48100) / 40 = 420 / 40 = 10.50 km/L ← visible en app');
  console.log('   Gasto junio 2026: $3.80 + $4.00 = $7.80 (2 repostajes)');
}

// ═══════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════
async function main() {
  console.log('🚀 Iniciando seed de Firebase para VehiControl...\n');
  console.log(`   Proyecto: asistente-para-vehiculos`);
  console.log(`   Usuario:  ${CEDULA} (Yalal)`);
  console.log(`   Vehículo: ${VEHICULO_ID}\n`);

  try {
    await seedUsuario();
    await seedVehiculo();
    await seedTelemetriaLive();
    await seedHistoricRoutes();
    await seedRepostajes();

    console.log('\n✅ Seed completado exitosamente!');
    console.log('\n📱 Para probar la app:');
    console.log('   Cédula:    30390785');
    console.log('   Password:  1');
    console.log('\n📅 Fechas con ruta disponible:');
    console.log('   28/05/2026 — Bella Vista → URBE University (~7.8 km, 20 puntos)');
    console.log('   01/06/2026 — Bella Vista → Centro Maracaibo (~5.2 km, 18 puntos)');
    console.log('   03/06/2026 — Bella Vista → Lago Mall (~6.5 km, 20 puntos)');
    console.log('\n⚠️  ÍNDICES REQUERIDOS en Firebase Console:');
    console.log('   Colección: telemetria');
    console.log('   Campos: vehiculo_id (Asc) + timestamp (Asc)');
    console.log('   → Ve a Firebase > Firestore > Índices > Agregar índice compuesto');
  } catch (e) {
    console.error('\n❌ Error en seed:', e);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

main();
