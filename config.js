/**
 * SETTEH™ - Configurazione
 *
 * ENV:
 * - 'LOCAL': nessun database, le schede dello stesso browser giocano tra loro (per provare)
 * - 'TEST':  Firebase di test
 * - 'PROD':  Firebase di produzione
 *
 * I valori di Firebase non sono segreti (finiscono comunque nel browser): chi può leggere e
 * scrivere lo decidono le regole in firebase/database.rules.json.
 */
export const APP_CONFIG = {
  ENV: 'TEST',

  databases: {
    // Incolla qui il blocco "firebaseConfig" della console Firebase (deve contenere databaseURL).
    TEST: {
      apiKey: 'AIzaSyAItSBgcMn-L7uVYddt1IRQ8UWx9FV1oXg',
      authDomain: 'setteh-4feef.firebaseapp.com',
      databaseURL: 'https://setteh-4feef-default-rtdb.europe-west1.firebasedatabase.app',
      projectId: 'setteh-4feef',
      storageBucket: 'setteh-4feef.firebasestorage.app',
      messagingSenderId: '647129663323',
      appId: '1:647129663323:web:605227eaafef0c69d97c7e',
    },
    PROD: null,
  },
};
