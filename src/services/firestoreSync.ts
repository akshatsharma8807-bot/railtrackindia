import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { AppUserProfile, LangCode, UserRole } from '../types/tracking';

const SUPER_ADMIN_EMAIL = 'akshatsharma8807@gmail.com';

export async function syncUserProfileOnLogin(user: User, preferredLang: LangCode): Promise<AppUserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        phone: data.phone ?? '',
        role: (data.role as UserRole) ?? 'user',
        state: data.state ?? 'Delhi',
        preferredLang: (data.preferredLang as LangCode) ?? preferredLang,
        consentSharing: Boolean(data.consentSharing),
      };
    }

    const initialRole: UserRole =
      user.emailVerified && user.email?.toLowerCase() === SUPER_ADMIN_EMAIL
        ? 'super_admin'
        : 'user';

    const profile: AppUserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 80),
      phone: '',
      role: initialRole,
      state: 'Delhi',
      preferredLang,
      consentSharing: false,
    };

    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserConsentOrPrefs(
  uid: string,
  updates: Partial<Pick<AppUserProfile, 'displayName' | 'phone' | 'state' | 'preferredLang' | 'consentSharing'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserRoleBySuperAdmin(targetUid: string, role: UserRole): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listManagedUsers(currentUid: string, canListAll: boolean): Promise<AppUserProfile[]> {
  const path = 'users';
  try {
    const q = canListAll
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('uid', '==', currentUid), limit(5));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        phone: data.phone ?? '',
        role: (data.role as UserRole) ?? 'user',
        state: data.state ?? '',
        preferredLang: (data.preferredLang as LangCode) ?? 'en',
        consentSharing: Boolean(data.consentSharing),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function writeAuditLogFirestore(entry: {
  actorUid: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId?: string;
  details: string;
}): Promise<void> {
  const id = `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: entry.actorUid,
      actorName: entry.actorName.slice(0, 80),
      action: entry.action.slice(0, 64),
      targetType: entry.targetType.slice(0, 40),
      ...(entry.targetId ? { targetId: entry.targetId.slice(0, 128) } : {}),
      details: entry.details.slice(0, 240),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
