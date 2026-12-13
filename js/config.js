// Öffentliche Konfiguration. Diese Werte dürfen im öffentlichen Repo stehen:
// Firebase-Web-Keys identifizieren nur das Projekt. Geschützt werden die Daten
// durch Firebase Auth + die Firestore-Regeln (firestore.rules).
// Das Passwort steht NIE im Code — es existiert nur in Firebase Auth.

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDpaQpFItDCQ3_k4DSECVG_KjddpgOZWIw",
  authDomain: "life-os-a69de.firebaseapp.com",
  projectId: "life-os-a69de",
  storageBucket: "life-os-a69de.firebasestorage.app",
  messagingSenderId: "288050190440",
  appId: "1:288050190440:web:b21c450d532595c16cc3dd"
};

// Öffentlicher VAPID-Key für Web-Push (der private Key liegt nur in den GitHub Secrets).
// Erzeugen mit: npx web-push generate-vapid-keys
export const VAPID_PUBLIC_KEY = 'BHdY-jSy3dDey0t8I4i645AN8t2GFJxKWJiEIa4jOe8vzgHZj0HBt-0Y-NVyd8c4XGXfdWrzSi4d0jf5TtBuNXY';
