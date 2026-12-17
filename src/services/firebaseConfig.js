/* Firebase web config (project gyan-seedhi). These are public identifiers, not secrets: Firebase expects
   them to ship in the app, and access is controlled by /firestore.rules. Shared by the app and
   scripts/daily-questions.mjs (which runs in Node, outside Vite). */
export const firebaseConfig = {
  apiKey: 'AIzaSyChta4H7IJciIQw-ZeiLSZFTuwAz6zykKo',
  authDomain: 'gyan-seedhi.firebaseapp.com',
  projectId: 'gyan-seedhi',
  storageBucket: 'gyan-seedhi.firebasestorage.app',
  messagingSenderId: '934408970922',
  appId: '1:934408970922:web:42c79cd9f9589c0931a6d3',
};
