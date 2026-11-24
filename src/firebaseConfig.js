// Import the functions you need from the SDKs you need
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBrdvHDZyYma6qOjYQhlJzvYcAWUN4RjqQ",
  authDomain: "miinventario-94787.firebaseapp.com",
  projectId: "miinventario-94787",
  storageBucket: "miinventario-94787.firebasestorage.app",
  messagingSenderId: "856654088656",
  appId: "1:856654088656:web:db540c2283e5e2037b11d5",
  measurementId: "G-7DBF653NJ4"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);