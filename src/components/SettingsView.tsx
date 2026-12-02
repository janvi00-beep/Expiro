import React, { useState } from 'react';
import { deleteUser, signOut, type User } from 'firebase/auth';
import {
  Bell,
  Check,
  Download,
  Loader2,
  LogOut,
  Moon,
  Shield,
  Sun,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { deleteAllUserData, updateUserProfile } from '../services/firestoreService';
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendTestNotification,
} from '../services/notifications';
import type { CurrencyCode, Product, UserProfile } from '../types';

interface SettingsViewProps {
  user: User;
  profile: UserProfile;
  products: Product[];
  onProfileChange: (next: UserProfile) => void;
  onLoadDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
  demoBusy: boolean;
}

const INTERVAL_OPTIONS = [
  { days: 30, label: '30 days before expiry' },
  { days: 15, label: '15 days before expiry' },
  { days: 7, label: '7 days before expiry' },
  { days: 3, label: '3 days before expiry' },
  { days: 1, label: '1 day before expiry' },
  { days: 0, label: 'On the expiry date' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  products,
  onProfileChange,
  onLoadDemo,
  onClearDemo,
  demoBusy,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);

  const [displayName, setDisplayName] = useState(profile.displayName || user.displayName || '');
  const [savingName, setSavingName] = useState(false);
  const [notifPerm, setNotifPerm] = useState(getNotificationPermission());
  const [testSent, setTestSent] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [error, setError] = useState('');

  const hasDemo = products.some((p) => p.isDemo);

  const handleSaveProfileField = async (patch: Partial<UserProfile>) => {
    setError('');
    const next = { ...profile, ...patch };
    onProfileChange(next);
    try {
      await updateUserProfile(user.uid, patch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save setting.');
    }
  };

  const handleToggleInterval = (days: number) => {
    const exists = profile.reminderIntervals.includes(days);
    const next = exists
      ? profile.reminderIntervals.filter((d) => d !== days)
      : [...profile.reminderIntervals, days].sort((a, b) => b - a);
    handleSaveProfileField({ reminderIntervals: next });
  };

  const handleEnableBrowserNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      await handleSaveProfileField({ remindersEnabled: true });
    }
  };

  const handleTestNotification = async () => {
    setError('');
    let perm = getNotificationPermission();
    if (perm === 'default') {
      perm = await requestNotificationPermission();
      setNotifPerm(perm);
    }
    if (perm !== 'granted') {
      setError(
        'Browser notifications are blocked or unsupported in this view. Enable notifications in your browser site settings or export .ics calendar reminders from any product.'
      );
      return;
    }
    const ok = await sendTestNotification();
    if (ok) {
      setTestSent(true);
      setTimeout(() => setTestSent(false), 3000);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    setError('');
    try {
      await deleteAllUserData(user.uid);
      if (auth.currentUser) {
        await deleteUser(auth.currentUser);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'For security, please sign out and sign back in right before deleting your account.'
      );
      setDeletingAccount(false);
      setShowDeleteAccount(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white tracking-tight">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage your profile, reminder preferences, currency, and account privacy.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* User Profile */}
      <section className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={displayName || 'User avatar'}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white flex items-center justify-center">
              <UserIcon className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-base font-bold text-[#0F1E3D] dark:text-white truncate">
              {profile.displayName || user.displayName || 'DueWise User'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your display name"
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
          />
          <button
            type="button"
            disabled={savingName}
            onClick={async () => {
              setSavingName(true);
              await handleSaveProfileField({ displayName: displayName.trim() || 'DueWise User' });
              setSavingName(false);
            }}
            className="min-h-[44px] px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60"
          >
            {savingName ? 'Saving...' : 'Update Name'}
          </button>
        </div>
      </section>

      {/* Install App on Android / iOS */}
      {!isInstalled && (isInstallable || isIOS) && (
        <section className="rounded-2xl bg-[#0F1E3D] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold">Install DueWise on Your Device</h2>
            <p className="mt-1 text-xs text-slate-300">
              Add DueWise to your Android or iPhone home screen for instant camera scanning and standalone app access.
            </p>
          </div>
          {isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="min-h-[44px] px-4 rounded-xl bg-[#6C5CE7] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 hover:opacity-95"
            >
              <Download className="w-4 h-4" />
              Install App
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="min-h-[44px] px-4 rounded-xl bg-white/15 text-white text-xs font-semibold shrink-0 hover:bg-white/20"
            >
              Install on iOS
            </button>
          )}
        </section>
      )}

      {/* Notification & Reminder Settings */}
      <section className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#6C5CE7]" />
            <div>
              <h2 className="text-base font-bold text-[#0F1E3D] dark:text-white">
                Warranty Reminders
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Receive alerts before your warranties expire.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={profile.remindersEnabled}
            onClick={() => handleSaveProfileField({ remindersEnabled: !profile.remindersEnabled })}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              profile.remindersEnabled ? 'bg-[#6C5CE7]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                profile.remindersEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
            <button
              type="button"
              onClick={handleEnableBrowserNotifications}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-xs font-semibold"
            >
              Allow Device Notifications
            </button>
          )}
          <button
            type="button"
            onClick={handleTestNotification}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {testSent && <Check className="w-3.5 h-3.5 text-emerald-600" />}
            {testSent ? 'Notification Sent' : 'Send Test Notification'}
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Permission: <strong className="font-medium">{notifPerm}</strong>
          </span>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
            Default Reminder Intervals
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {INTERVAL_OPTIONS.map((opt) => {
              const checked = profile.reminderIntervals.includes(opt.days);
              return (
                <label
                  key={opt.days}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleInterval(opt.days)}
                    className="rounded border-slate-300 text-[#6C5CE7] focus:ring-[#6C5CE7]"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* Currency & Appearance */}
      <section className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-base font-bold text-[#0F1E3D] dark:text-white">Display & Currency</h2>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Default Currency</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Used for manual product entries and fallback invoice scans.
            </p>
          </div>
          <select
            value={profile.currency}
            onChange={(e) => handleSaveProfileField({ currency: e.target.value as CurrencyCode })}
            className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-semibold text-slate-900 dark:text-white"
          >
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {profile.darkMode ? (
              <Moon className="w-4 h-4 text-[#7C6AF2]" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Dark Mode</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch between bright daylight and dark navy theme.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={profile.darkMode}
            onClick={() => handleSaveProfileField({ darkMode: !profile.darkMode })}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              profile.darkMode ? 'bg-[#6C5CE7]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                profile.darkMode ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Demo Data & Account */}
      <section className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <h2 className="text-base font-bold text-[#0F1E3D] dark:text-white">Data & Privacy</h2>

        <div className="flex flex-wrap gap-2.5">
          {!hasDemo ? (
            <button
              type="button"
              disabled={demoBusy}
              onClick={onLoadDemo}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              {demoBusy ? 'Loading...' : 'Load Sample Demo Products'}
            </button>
          ) : (
            <button
              type="button"
              disabled={demoBusy}
              onClick={onClearDemo}
              className="min-h-[44px] px-4 rounded-xl border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-60"
            >
              {demoBusy ? 'Clearing...' : 'Delete Sample Demo Products'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPrivacy(true)}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Shield className="w-4 h-4 text-[#6C5CE7]" />
            Privacy Policy
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <LogOut className="w-4 h-4" />
            Log Out
          </button>

          <button
            type="button"
            onClick={() => setShowDeleteAccount(true)}
            className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <Trash2 className="w-4 h-4" />
            Delete Account
          </button>
        </div>
      </section>

      {/* iOS Install Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-lg font-bold text-[#0F1E3D] dark:text-white">Install on iPhone / iPad</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Privacy Policy Modal */}
      {showPrivacy && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F1E3D] dark:text-white">DueWise Privacy Policy</h3>
              <button
                type="button"
                onClick={() => setShowPrivacy(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-2.5 leading-relaxed">
              <p>
                <strong>Private Storage:</strong> Every purchase bill, warranty card, and product record is stored privately under your authenticated Firebase user ID and protected by strict owner-only Firestore security rules.
              </p>
              <p>
                <strong>Document Extraction:</strong> When you scan a bill or warranty card, the image or PDF is transmitted over HTTPS to our server to extract structured fields using Google Gemini AI and is never sold or shared with third parties.
              </p>
              <p>
                <strong>Deletion Rights:</strong> You can delete individual products, attached documents, or your entire account and associated data at any time from Settings.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation */}
      {showDeleteAccount && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-lg font-bold text-red-600 dark:text-red-400">Delete Account?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This will permanently erase all your saved products, receipts, warranty cards, and preferences. This cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteAccount(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={handleDeleteAccount}
                className="min-h-[44px] px-4 rounded-xl bg-red-600 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-red-700 disabled:opacity-60"
              >
                {deletingAccount && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete Forever
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
