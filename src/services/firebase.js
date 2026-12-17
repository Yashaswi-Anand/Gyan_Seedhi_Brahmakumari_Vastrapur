/* Firebase connection (project: gyan-seedhi, Firestore in asia-south1 / Mumbai).
   These web config values are public identifiers, not secrets: Firebase expects them
   to ship in the app. Access is controlled by the rules in /firestore.rules. */
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig.js';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

// Local testing only: `VITE_FIRESTORE_EMULATOR=127.0.0.1:8085 npm run dev` talks to the Firestore emulator.
const emu = import.meta.env.DEV && import.meta.env.VITE_FIRESTORE_EMULATOR;
if (emu) {
  const [host, port] = String(emu).split(':');
  connectFirestoreEmulator(db, host, Number(port));
}
