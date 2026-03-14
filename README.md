# ExpoVehiculos – React Native con Expo

Proyecto React Native con **Expo** listo para conectar con Firebase.

## Cómo ejecutar la app

```bash
cd ExpoVehiculos
npm start
```

Luego:
- Escanea el código QR con **Expo Go** en tu móvil (Android/iOS).
- O pulsa `a` para Android o `i` para iOS en el emulador (si lo tienes abierto).
- O `w` para abrir en el navegador (web).

## Agregar Firebase

En la raíz del repo (carpeta `Vehiculos`) está la guía **FIREBASE-REACT-NATIVE.md**. Para Expo se recomienda:

1. **Firebase JS SDK** (más simple, funciona en Expo Go):
   ```bash
   npm install firebase
   ```
   Luego en tu app usas `initializeApp()` con la config que te da la consola de Firebase (web app).

2. **React Native Firebase** (más funciones nativas, requiere *development build*):
   - Crear un *development build* con EAS o `expo prebuild`.
   - Seguir la guía de React Native Firebase para Expo en la documentación oficial.

Para empezar, la opción 1 suele ser la más rápida.
