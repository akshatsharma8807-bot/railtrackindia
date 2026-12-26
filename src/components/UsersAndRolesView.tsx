import { useEffect, useState } from 'react';
import { LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { listManagedUsers, updateUserRoleBySuperAdmin } from '../services/firestoreSync';
import type { AppUserProfile, LangCode, UserRole } from '../types/tracking';

interface UsersAndRolesViewProps {
  profile: AppUserProfile | null;
  authReady: boolean;
  lang: LangCode;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  user: 'User',
};

export function UsersAndRolesView({
  profile,
  authReady,
  lang,
  onSignInGoogle,
  onSignOut,
}: UsersAndRolesViewProps) {
  const t = TRANSLATIONS[lang];
  const [users, setUsers] = useState<AppUserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSuperAdmin = profile?.role === 'super_admin';
  const isAdmin = profile?.role === 'admin' || isSuperAdmin;

  const refreshUsers = async () => {
    if (!profile) {
      setUsers([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await listManagedUsers(profile.uid, isAdmin);
      setUsers(list);
    } catch {
      setError('Unable to load user directory. Verify Firestore permissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUsers();
  }, [profile?.uid, profile?.role]);

  const handleRoleChange = async (targetUid: string, nextRole: UserRole) => {
    if (!isSuperAdmin) return;
    setError(null);
    try {
      await updateUserRoleBySuperAdmin(targetUid, nextRole);
      setUsers((prev) => prev.map((u) => (u.uid === targetUid ? { ...u, role: nextRole } : u)));
    } catch {
      setError('Failed to update role. Only Super Admin may modify RBAC roles.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Users &amp; Role-Based Access Control
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Secure Firebase Google Sign-In with Super Admin, Admin, and User permissions enforced by Firestore rules.
          </p>
        </div>

        {authReady && (
          profile ? (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              {t.signOut}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              {t.signInGoogle}
            </button>
          )
        )}
      </div>

      {/* Role Permissions Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            role: 'Super Admin',
            desc: 'Full system control: assign Admin/User roles, view all audit logs, manage devices, geofences, and alerts.',
          },
          {
            role: 'Admin',
            desc: 'Register and manage tracking devices, configure geofences, acknowledge/resolve alerts, and inspect fleet audit history.',
          },
          {
            role: 'User',
            desc: 'View authorized live tracking units, share own mobile GPS with consent, pause sharing anytime, and trigger SOS.',
          },
        ].map((r) => (
          <div
            key={r.role}
            className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5"
          >
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              {r.role}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">{r.desc}</p>
          </div>
        ))}
      </div>

      {/* Active Account */}
      {profile ? (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Signed-In Account
          </h2>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Name</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{profile.displayName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Email</span>
              <span className="font-mono text-xs text-slate-800 dark:text-slate-200">{profile.email}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Assigned Role</span>
              <span className="font-semibold text-blue-700 dark:text-blue-400">{ROLE_LABELS[profile.role]}</span>
            </div>
          </div>
        </section>
      ) : (
        <div className="p-6 rounded-2xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Preview mode active
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
            Sign in with Google to persist your RBAC role and access protected Firestore records. Email/Password registration and password reset can also be enabled directly inside the Firebase Console under Authentication → Sign-in method.
          </p>
        </div>
      )}

      {/* User Directory */}
      {profile && (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Authorized Accounts ({users.length})
            </h2>
            {loading && <span className="text-xs text-slate-400">Refreshing...</span>}
          </div>
          {error && <p className="px-5 py-3 text-xs text-red-600 dark:text-red-400">{error}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-500 dark:text-slate-400 text-left">
                <tr>
                  <th className="py-2.5 px-4 font-medium">User</th>
                  <th className="py-2.5 px-3 font-medium">Email</th>
                  <th className="py-2.5 px-3 font-medium">Consent</th>
                  <th className="py-2.5 px-4 font-medium text-right">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{u.displayName}</td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-300">{u.email}</td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                      {u.consentSharing ? 'Sharing Enabled' : 'Private'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isSuperAdmin && u.uid !== profile.uid ? (
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        >
                          <option value="user">User</option>
                          <option value="admin">Admin</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      ) : (
                        <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                          {ROLE_LABELS[u.role]}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
