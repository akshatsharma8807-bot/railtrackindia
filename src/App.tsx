import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  CircleDot,
  Route,
  Bell,
  Users,
  ShieldCheck,
  TrainFront,
  ShieldAlert,
  Globe,
  Sun,
  Moon,
  ChevronDown,
  LogOut,
  LogIn,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import { TRANSLATIONS } from './i18n/translations';
import {
  createGeofenceZone,
  deleteGeofenceZone,
  fetchTrackingState,
  getTrackingWsUrl,
  patchTrackingDevice,
  triggerSosAlert,
} from './services/trackingApi';
import {
  generateTrainLiveAlerts,
  loadAcknowledgedAlertIds,
  loadTrainAlertRules,
  saveAcknowledgedAlertIds,
  saveTrainAlertRules,
  type TrainAlertRule,
} from './utils/trainAlerts';
import { syncUserProfileOnLogin, writeAuditLogFirestore } from './services/firestoreSync';
import type {
  AppUserProfile,
  AuditEntry,
  GeofenceZone,
  LangCode,
  TrackingAlert,
  TrackingDevice,
  TrackingNavTab,
  TrackingSnapshot,
} from './types/tracking';
import type { TrainSchedule } from './types/rail';
import { AdminDashboardView } from './components/AdminDashboardView';
import { GeofencesView } from './components/GeofencesView';
import { RoutePlaybackView } from './components/RoutePlaybackView';
import { AlertsView } from './components/AlertsView';
import { UsersAndRolesView } from './components/UsersAndRolesView';
import { PrivacyAndAuditView } from './components/PrivacyAndAuditView';
import { RailSection } from './components/RailSection';
import { GlobalSearchBar } from './components/GlobalSearchBar';
import { IndiaExploreBadgeSvg, RailTrackLogoMark } from './components/IndianRailwaysVisuals';

export default function App() {
  const [navTab, setNavTab] = useState<TrackingNavTab>('rail');
  const [lang, setLang] = useState<LangCode>('en');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    try {
      const saved = localStorage.getItem('railtrack_theme_v2');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });
  const [isDark, setIsDark] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Cross-component search selection pushed into RailSection
  const [externalTrain, setExternalTrain] = useState<TrainSchedule | null>(null);
  const [externalStationCode, setExternalStationCode] = useState<string | null>(null);

  // Firebase Auth & RBAC State
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<AppUserProfile | null>(null);

  // Real-time Server-Authoritative Tracking State
  const [devices, setDevices] = useState<TrackingDevice[]>([]);
  const [geofences, setGeofences] = useState<GeofenceZone[]>([]);
  const [alerts, setAlerts] = useState<TrackingAlert[]>([]);
  const [trainAlertRules, setTrainAlertRules] = useState<TrainAlertRule[]>(() => loadTrainAlertRules());
  const [ackAlertIds, setAckAlertIds] = useState<string[]>(() => loadAcknowledgedAlertIds());
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [connectedClients, setConnectedClients] = useState(1);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [playbackDeviceId, setPlaybackDeviceId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'critical' } | null>(null);

  // Real Hardware GPS Sharing State
  const [gpsSharingActive, setGpsSharingActive] = useState(false);
  const gpsWatchRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const sectionMenuRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const myDeviceIdRef = useRef<string>(`gps_${Math.random().toString(36).slice(2, 9)}`);

  const t = TRANSLATIONS[lang];

  // Close dropdown menus on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (sectionMenuRef.current && !sectionMenuRef.current.contains(e.target as Node)) {
        setSectionMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Live IST clock
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Dual Theme sync to <html class="dark">
  useEffect(() => {
    try {
      localStorage.setItem('railtrack_theme_v2', theme);
    } catch {
      // ignore
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    if (theme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
  }, [theme]);

  // Brief toast helper
  const showToast = useCallback((text: string, tone: 'info' | 'critical' = 'info') => {
    setToast({ text, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  }, []);

  // Firebase Auth & connection check
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const synced = await syncUserProfileOnLogin(user, lang);
          setProfile(synced);
          setLang(synced.preferredLang);
        } catch {
          setProfile({
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || 'User',
            phone: '',
            role: 'user',
            state: 'Delhi',
            preferredLang: lang,
            consentSharing: false,
          });
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const applySnapshot = useCallback((snap: TrackingSnapshot) => {
    setDevices(snap.devices);
    setGeofences(snap.geofences);
    setAlerts(snap.alerts);
    setAuditLogs(snap.auditLogs);
    setConnectedClients(snap.connectedClients);
    setSelectedDeviceId((prev) => prev ?? snap.devices[0]?.id ?? null);
  }, []);

  // WebSocket Real-Time Tracking Connection with Auto-Reconnect
  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const ws = new WebSocket(getTrackingWsUrl());
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as { type: string; payload: any };
          switch (msg.type) {
            case 'tracking:init':
              applySnapshot(msg.payload as TrackingSnapshot);
              break;
            case 'device:updated': {
              const { device } = msg.payload as { device: TrackingDevice };
              setDevices((prev) => {
                const idx = prev.findIndex((d) => d.id === device.id);
                if (idx === -1) return [...prev, device];
                const next = [...prev];
                next[idx] = device;
                return next;
              });
              break;
            }
            case 'device:created': {
              const created = msg.payload as TrackingDevice;
              setDevices((prev) => (prev.some((d) => d.id === created.id) ? prev : [created, ...prev]));
              break;
            }
            case 'device:deleted': {
              const { id } = msg.payload as { id: string };
              setDevices((prev) => prev.filter((d) => d.id !== id));
              setSelectedDeviceId((curr) => (curr === id ? null : curr));
              break;
            }
            case 'geofence:created': {
              const gf = msg.payload as GeofenceZone;
              setGeofences((prev) => (prev.some((g) => g.id === gf.id) ? prev : [gf, ...prev]));
              break;
            }
            case 'geofence:deleted': {
              const { id } = msg.payload as { id: string };
              setGeofences((prev) => prev.filter((g) => g.id !== id));
              break;
            }
            case 'alert:created': {
              const alert = msg.payload as TrackingAlert;
              if (alert.type === 'sos') {
                setAlerts((prev) => (prev.some((a) => a.id === alert.id) ? prev : [alert, ...prev]));
                showToast(`SOS: ${alert.deviceName} — ${alert.message}`, 'critical');
              }
              break;
            }
            case 'alert:updated': {
              const updated = msg.payload as TrackingAlert;
              setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
              break;
            }
            case 'audit:created': {
              const entry = msg.payload as AuditEntry;
              setAuditLogs((prev) => (prev.some((a) => a.id === entry.id) ? prev : [entry, ...prev].slice(0, 80)));
              break;
            }
            case 'presence:count':
              setConnectedClients(Number(msg.payload?.connectedClients) || 1);
              break;
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    fetchTrackingState().then(applySnapshot).catch(() => {});
    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [applySnapshot, showToast]);

  // Real Browser / Mobile Hardware GPS Broadcast over WebSocket
  const stopMyGps = useCallback(() => {
    if (gpsWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
    }
    setGpsSharingActive(false);
    patchTrackingDevice(myDeviceIdRef.current, {
      sharingEnabled: false,
      status: 'offline',
      actorName: profile?.displayName || 'Authorized User',
      actorRole: profile?.role || 'user',
    }).catch(() => {});
    showToast('Live GPS sharing stopped.', 'info');
  }, [profile, showToast]);

  const startMyGps = useCallback(() => {
    if (!navigator.geolocation) {
      showToast('GPS geolocation is not supported on this device/browser.', 'critical');
      return;
    }
    setGpsSharingActive(true);
    showToast('Live GPS sharing enabled with consent.', 'info');
    gpsWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'client:gps_update',
              payload: {
                deviceId: myDeviceIdRef.current,
                name: profile ? `${profile.displayName} (Mobile GPS)` : 'My Live Mobile GPS',
                assignee: profile?.displayName || 'Authorized User',
                state: profile?.state || 'India',
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                speedKmh: pos.coords.speed ? Math.max(0, pos.coords.speed * 3.6) : 0,
                heading: pos.coords.heading ?? 0,
                accuracyMeters: pos.coords.accuracy ?? 10,
              },
            })
          );
        }
      },
      () => {
        setGpsSharingActive(false);
        showToast('GPS permission denied or unavailable.', 'critical');
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 12_000 }
    );
  }, [profile, showToast]);

  useEffect(() => {
    return () => {
      if (gpsWatchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchRef.current);
      }
    };
  }, []);

  // Auth Handlers
  const handleSignInGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      showToast('Google Sign-In was cancelled or blocked.', 'info');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Signed out.', 'info');
  };

  const logToFirestoreIfSignedIn = (action: string, targetType: string, details: string, targetId?: string) => {
    if (!profile) return;
    writeAuditLogFirestore({
      actorUid: profile.uid,
      actorName: profile.displayName,
      action,
      targetType,
      targetId,
      details,
    }).catch(() => {});
  };

  const canManage = !profile || profile.role === 'admin' || profile.role === 'super_admin';

  const handleTriggerSos = async (dev?: TrackingDevice) => {
    const alert = await triggerSosAlert({
      deviceId: dev?.id,
      lat: dev?.lat,
      lng: dev?.lng,
      state: dev?.state,
      actorName: profile?.displayName || dev?.assignee || 'Operator',
      actorRole: profile?.role || 'user',
    });
    logToFirestoreIfSignedIn('SOS_TRIGGERED', 'alert', `SOS triggered for ${alert.deviceName}`, alert.id);
  };

  const trainLiveAlerts = useMemo(
    () => generateTrainLiveAlerts(nowMs, trainAlertRules),
    [nowMs, trainAlertRules]
  );

  useEffect(() => {
    saveTrainAlertRules(trainAlertRules);
  }, [trainAlertRules]);

  useEffect(() => {
    saveAcknowledgedAlertIds(ackAlertIds);
  }, [ackAlertIds]);

  const handleAddTrainRule = (trainNumber: string, thresholdMinutes: number) => {
    const id = `${Date.now().toString(36)}_${trainNumber}`;
    setTrainAlertRules((prev) => [
      { id, trainNumber, thresholdMinutes, createdAtMs: Date.now() },
      ...prev.filter((r) => r.trainNumber !== trainNumber),
    ]);
    showToast(`Live train alert added for ${trainNumber}.`, 'info');
  };

  const handleDeleteTrainRule = (ruleId: string) => {
    setTrainAlertRules((prev) => prev.filter((r) => r.id !== ruleId));
    showToast('Train alert rule removed.', 'info');
  };

  const handleAckTrainAlert = (alertId: string) => {
    setAckAlertIds((prev) => (prev.includes(alertId) ? prev : [...prev, alertId]));
  };

  const activeAlertsCount = trainLiveAlerts.filter((a) => !ackAlertIds.includes(a.id)).length;

  const navItems: Array<{ id: TrackingNavTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'rail', label: t.navRail, icon: TrainFront },
    { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { id: 'geofences', label: t.navGeofences, icon: CircleDot },
    { id: 'history', label: t.navHistory, icon: Route },
    { id: 'alerts', label: t.navAlerts, icon: Bell, badge: activeAlertsCount },
    { id: 'users', label: t.navUsers, icon: Users },
    { id: 'privacy', label: t.navPrivacy, icon: ShieldCheck },
  ];

  const activeNavMeta = navItems.find((n) => n.id === navTab) ?? navItems[0];
  const mobileNavItems = navItems.slice(0, 5);

  const profileName = profile?.displayName || 'Akshat Sharma';
  const profileRoleLabel = profile
    ? profile.role === 'super_admin'
      ? 'Super Admin'
      : profile.role === 'admin'
        ? 'Admin'
        : 'User'
    : 'Admin';
  const profileInitial = profileName.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen flex rt-canvas text-slate-900 dark:text-slate-100 transition-colors">
      {/* Premium Deep Navy Desktop / Tablet Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex flex-col w-[86px] lg:w-[248px] shrink-0 sticky top-0 h-screen rt-sidebar text-white px-3 lg:px-4 py-5 justify-between z-30"
      >
        <div className="space-y-6 overflow-y-auto overflow-x-hidden pr-0.5">
          {/* RailTrack India Brand Lockup */}
          <button
            type="button"
            onClick={() => setNavTab('rail')}
            className="w-full flex items-center justify-center lg:justify-start gap-3 px-1 min-h-[44px] text-left group"
          >
            <RailTrackLogoMark className="w-10 h-10 transition-transform group-hover:scale-105" />
            <div className="hidden lg:block min-w-0">
              <div className="text-[17px] font-bold tracking-tight leading-none whitespace-nowrap">
                {lang === 'en' ? (
                  <>
                    <span className="text-white">RailTrack </span>
                    <span className="text-[#F97316]">India</span>
                  </>
                ) : (
                  <span className="text-white">{t.brandTitle}</span>
                )}
              </div>
              <div className="text-[10px] font-medium text-blue-200/80 mt-1 tracking-wide">
                {t.brandTagline || 'Track • Plan • Travel'}
              </div>
            </div>
          </button>

          {/* Navigation Links */}
          <nav className="space-y-1.5">
            {navItems.map(({ id, label, icon: Icon, badge }) => {
              const active = navTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setNavTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[44px] px-3 lg:px-3.5 rounded-2xl flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-1 lg:gap-2.5 transition-all ${
                    active
                      ? 'rt-nav-active text-white font-semibold'
                      : 'text-blue-100/85 hover:bg-white/10 hover:text-white font-medium'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row items-center gap-1 lg:gap-3 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span className="text-[10px] lg:text-[13px] whitespace-nowrap truncate">{label}</span>
                  </div>
                  {badge && badge > 0 ? (
                    <span className="hidden lg:inline-flex items-center justify-center min-w-[24px] h-[20px] px-1.5 rounded-full bg-[#EF4444] text-white font-mono text-[11px] font-bold tabular-nums shadow-sm">
                      {badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Highlight Card + Language + Admin Profile */}
        <div className="hidden lg:flex flex-col gap-3.5 pt-3">
          {/* Explore India by Rail Highlight Card */}
          <button
            type="button"
            onClick={() => setNavTab('rail')}
            className="w-full rounded-2xl bg-gradient-to-br from-[#0F317B]/90 to-[#0B2358]/90 border border-blue-400/25 hover:border-blue-300/50 p-3 flex items-center gap-2 text-left transition-all hover:shadow-[0_8px_24px_rgba(37,99,235,0.28)] group"
          >
            <IndiaExploreBadgeSvg />
            <div className="min-w-0">
              <div className="text-[12px] font-bold text-white leading-snug group-hover:text-blue-100">
                Explore India
                <br />
                by Rail
              </div>
            </div>
          </button>

          {/* Language Selector */}
          <div ref={langMenuRef} className="relative px-1">
            <button
              type="button"
              onClick={() => setLangMenuOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-xs font-medium text-blue-100/90 hover:text-white py-1.5 px-2 rounded-xl hover:bg-white/10 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Globe className="w-4 h-4 text-blue-300" />
                {lang === 'en' ? 'English' : 'हिन्दी'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-blue-300" />
            </button>
            {langMenuOpen && (
              <div className="absolute bottom-[calc(100%+6px)] left-0 right-0 rounded-xl bg-[#0B2256] border border-blue-400/30 shadow-xl overflow-hidden z-50">
                {(
                  [
                    ['en', 'English'],
                    ['hi', 'हिन्दी'],
                  ] as const
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      setLang(code);
                      setLangMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs font-medium transition-colors ${
                      lang === code
                        ? 'bg-blue-600 text-white'
                        : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Admin Profile Row */}
          <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => setNavTab('users')}
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity"
            >
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white font-bold text-sm flex items-center justify-center ring-2 ring-blue-300/35 shrink-0">
                {profileInitial}
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-white truncate">{profileName}</div>
                <div className="text-[11px] text-blue-200/75 truncate">{profileRoleLabel}</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => (profile ? void handleSignOut() : void handleSignInGoogle())}
              title={profile ? 'Sign out' : 'Sign in with Google'}
              aria-label={profile ? 'Sign out' : 'Sign in with Google'}
              className="w-8 h-8 rounded-lg hover:bg-white/10 text-blue-200 hover:text-white flex items-center justify-center shrink-0 transition-colors"
            >
              {profile ? <LogOut className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Floating Desktop / Tablet Top SaaS Header */}
        <header className="hidden md:flex sticky top-0 z-20 px-6 lg:px-8 pt-4 pb-3 items-center justify-between gap-4 bg-gradient-to-b from-[#DFECFF]/95 via-[#E8F2FF]/80 to-transparent dark:from-[#061026]/95 dark:via-[#061026]/75 backdrop-blur-md">
          <div className="flex-1 flex justify-center">
            <GlobalSearchBar
              onSelectTrain={(tr) => {
                setExternalTrain(tr);
                setNavTab('rail');
              }}
              onSelectStation={(code) => {
                setExternalStationCode(code);
                setNavTab('rail');
              }}
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Alerts Bell */}
            <button
              type="button"
              onClick={() => setNavTab('alerts')}
              aria-label="Open alerts"
              className="relative w-10 h-10 rounded-full bg-white/88 dark:bg-[#0D1930]/88 border border-white/90 dark:border-blue-400/20 shadow-[0_4px_14px_rgba(15,45,105,0.08)] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
            >
              <Bell className="w-[18px] h-[18px]" />
              {activeAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-[#EF4444] text-white font-mono text-[10px] font-bold flex items-center justify-center shadow-sm tabular-nums">
                  {activeAlertsCount}
                </span>
              )}
            </button>

            {/* Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle color theme"
              className="w-10 h-10 rounded-full bg-white/88 dark:bg-[#0D1930]/88 border border-white/90 dark:border-blue-400/20 shadow-[0_4px_14px_rgba(15,45,105,0.08)] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
            >
              {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            {/* Section Switcher Pill */}
            <div ref={sectionMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setSectionMenuOpen((v) => !v)}
                className="h-10 pl-1.5 pr-3 rounded-full bg-white/90 dark:bg-[#0D1930]/90 border border-white/90 dark:border-blue-400/20 shadow-[0_4px_14px_rgba(15,45,105,0.08)] flex items-center gap-2 text-xs font-bold text-[#0F2C6B] dark:text-slate-100 hover:border-blue-300 transition-colors"
              >
                <span className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                  <activeNavMeta.icon className="w-3.5 h-3.5" />
                </span>
                <span className="whitespace-nowrap">{activeNavMeta.label}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {sectionMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] w-52 rt-glass rounded-2xl py-1.5 z-50 rail-enter">
                  {navItems.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setNavTab(id);
                        setSectionMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-left transition-colors ${
                        navTab === id
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-blue-50/60 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Compact Mobile Top Header */}
        <header className="md:hidden sticky top-0 z-30 px-3.5 py-2.5 bg-[#082055] text-white shadow-md flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setNavTab('rail')}
            className="flex items-center gap-2 min-w-0"
          >
            <RailTrackLogoMark className="w-8 h-8" />
            <span className="text-sm font-bold tracking-tight whitespace-nowrap truncate">
              {lang === 'en' ? (
                <>
                  RailTrack <span className="text-[#F97316]">India</span>
                </>
              ) : (
                t.brandTitle
              )}
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setNavTab('alerts')}
              aria-label="Open alerts"
              className="relative w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center"
            >
              <Bell className="w-4 h-4" />
              {activeAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-[9px] font-bold flex items-center justify-center">
                  {activeAlertsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle theme"
              className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => handleTriggerSos()}
              aria-label="Trigger emergency SOS"
              className="px-2.5 h-8 rounded-lg bg-[#EF4444] text-white text-[11px] font-bold inline-flex items-center gap-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              SOS
            </button>
          </div>
        </header>

        {/* Live Toast Banner */}
        {toast && (
          <div
            className={`fixed top-16 md:top-20 right-4 z-[2000] max-w-sm px-4 py-3 rounded-2xl shadow-xl border text-xs font-medium rail-enter ${
              toast.tone === 'critical'
                ? 'bg-red-600 border-red-500 text-white'
                : 'bg-[#082055] border-blue-400/30 text-white'
            }`}
          >
            {toast.text}
          </div>
        )}

        <main className="flex-1 w-full max-w-[1460px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-3 md:pt-2 pb-24 md:pb-10">
          {navTab === 'dashboard' && (
            <AdminDashboardView
              devices={devices}
              alerts={alerts}
              auditLogs={auditLogs}
              connectedClients={connectedClients}
              lang={lang}
              isDark={isDark}
              onSelectDeviceOnMap={(id) => {
                setSelectedDeviceId(id);
                setPlaybackDeviceId(id);
                setNavTab('history');
              }}
              onOpenAlerts={() => setNavTab('alerts')}
            />
          )}

          {navTab === 'geofences' && (
            <GeofencesView
              geofences={geofences}
              devices={devices}
              lang={lang}
              canManage={canManage}
              onCreate={async (payload) => {
                const gf = await createGeofenceZone({
                  ...payload,
                  actorName: profile?.displayName || 'Admin User',
                  actorRole: profile?.role || 'admin',
                });
                logToFirestoreIfSignedIn('GEOFENCE_CREATED', 'geofence', `Created ${gf.name} (${gf.radiusKm} km)`, gf.id);
              }}
              onDelete={async (id) => {
                await deleteGeofenceZone(id);
                logToFirestoreIfSignedIn('GEOFENCE_DELETED', 'geofence', `Deleted geofence ${id}`, id);
              }}
            />
          )}

          {navTab === 'history' && (
            <RoutePlaybackView
              devices={devices}
              initialDeviceId={playbackDeviceId || selectedDeviceId}
              isDark={isDark}
            />
          )}

          {navTab === 'alerts' && (
            <AlertsView
              trainAlerts={trainLiveAlerts}
              rules={trainAlertRules}
              acknowledgedIds={ackAlertIds}
              onAddRule={handleAddTrainRule}
              onDeleteRule={handleDeleteTrainRule}
              onAcknowledge={handleAckTrainAlert}
              onRestoreAllAcknowledged={() => setAckAlertIds([])}
              onTrackTrain={(tr) => {
                setExternalTrain(tr);
                setNavTab('rail');
              }}
            />
          )}

          {navTab === 'users' && (
            <UsersAndRolesView
              profile={profile}
              authReady={authReady}
              lang={lang}
              onSignInGoogle={handleSignInGoogle}
              onSignOut={handleSignOut}
            />
          )}

          {navTab === 'privacy' && (
            <PrivacyAndAuditView
              auditLogs={auditLogs}
              lang={lang}
              onChangeLang={setLang}
              gpsSharingActive={gpsSharingActive}
              onStartMyGps={startMyGps}
              onStopMyGps={stopMyGps}
              theme={theme}
              onChangeTheme={setTheme}
            />
          )}

          {navTab === 'rail' && (
            <RailSection
              nowMs={nowMs}
              isDark={isDark}
              externalTrain={externalTrain}
              externalStationCode={externalStationCode}
              onClearExternal={() => {
                setExternalTrain(null);
                setExternalStationCode(null);
              }}
              onNavigateTab={setNavTab}
              activeAlertsCount={activeAlertsCount}
              lang={lang}
              onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
              onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            />
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Nav — hidden on Rail tab which renders the floating Spot/Coach/Station/More bar */}
      {navTab !== 'rail' && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[62px] pb-safe rt-glass rounded-t-2xl grid grid-cols-5 items-center"
        >
          {mobileNavItems.map(({ id, label, icon: Icon }) => {
            const active = navTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setNavTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                  active ? 'text-[#1D4ED8] dark:text-blue-400 font-bold' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-none truncate max-w-[68px]">{label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
