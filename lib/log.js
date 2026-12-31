import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';

let me = {};
export const setMe = (p) => { me = p || {}; };
export const canExport = () => me.role !== 'data'; // عضو البيانات لا يصدّر
export const logAction = (action, detail = '', siteId = me.siteId || '') =>
  addDoc(collection(db, 'auditLog'), { uid: auth.currentUser?.uid || '', email: auth.currentUser?.email || '', role: me.role || '', siteId, action, detail, at: serverTimestamp() }).catch(() => {});
