import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  signInAnonymously,
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyA45IbratINnm77qEqtgg_oIKeH7TELt9I",
  authDomain: "columbia-state-survivor.firebaseapp.com",
  projectId: "columbia-state-survivor",
  storageBucket: "columbia-state-survivor.firebasestorage.app",
  messagingSenderId: "833813082189",
  appId: "1:833813082189:web:f7dd779c0e25ba78a5ec04",
  measurementId: "G-EQEMMC1DEW"
};

const app = initializeApp(firebaseConfig);
const studentApp = initializeApp(firebaseConfig, "student");

const db = getFirestore(app);
const studentDb = getFirestore(studentApp);
const auth = getAuth(app);
const studentAuth = getAuth(studentApp);

export {
  db,
  studentDb,
  auth,
  studentAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  signInAnonymously,
  signInWithPopup,
  signOut,
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where
};