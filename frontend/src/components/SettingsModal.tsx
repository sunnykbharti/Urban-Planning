import React, { useState, useEffect } from 'react';
import { 
  X, 
  Settings, 
  Bell, 
  Shield, 
  Database, 
  Check, 
  RefreshCw, 
  CheckCircle2,
  Lock,
  Sparkles,
  Key,
  ExternalLink,
  EyeOff
} from 'lucide-react';
import { UserRole, UserProfile } from '../types';
import { checkBackendHealth } from '../api/client';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole: UserRole;
  currentProfile?: UserProfile;
  onResetData: () => void;
  onNavigateTab?: (tab: any) => void;
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, ariaLabel }) => (
  <label className="relative inline-flex items-center cursor-pointer shrink-0">
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      aria-label={ariaLabel}
      className="sr-only peer"
    />
    <span className="w-9 h-5 bg-zinc-200 rounded-full transition-colors peer-checked:bg-black peer-focus-visible:ring-2 peer-focus-visible:ring-black peer-focus-visible:ring-offset-1 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border after:border-zinc-300 after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:after:translate-x-4 peer-checked:after:border-white" />
  </label>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  userRole,
  currentProfile,
  onResetData,
  onNavigateTab
}) => {
  const [urgentAlerts, setUrgentAlerts] = useState<boolean>(() => {
    try {
      return localStorage.getItem('csjmu_pref_urgent_alerts') !== 'false';
    } catch {
      return true;
    }
  });
  const [statusUpdates, setStatusUpdates] = useState<boolean>(() => {
    try {
      return localStorage.getItem('csjmu_pref_status_updates') !== 'false';
    } catch {
      return true;
    }
  });
  const [autoLocate, setAutoLocate] = useState<boolean>(() => {
    try {
      return localStorage.getItem('csjmu_pref_auto_locate') !== 'false';
    } catch {
      return true;
    }
  });
  const [anonymousAttribution, setAnonymousAttribution] = useState<boolean>(() => {
    try {
      return localStorage.getItem('csjmu_anonymous_attribution') === 'true';
    } catch {
      return false;
    }
  });

  const [dbInfo, setDbInfo] = useState<{ type: string; host: string; incidentCount: number; status: string } | null>(null);
  const [geminiKey, setGeminiKey] = useState<string>('');
  const [keySaved, setKeySaved] = useState<boolean>(false);

  const isStudent = userRole === 'student';
  const isBvg = userRole === 'bvg_worker' || userRole === 'operator';
  const isManagement = userRole === 'management';
  const isSuperAdmin = userRole === 'super_admin' || userRole === 'admin';
  const isDeveloper = userRole === 'developer';
  const isAdminOrDev = isManagement || isSuperAdmin || isDeveloper;

  useEffect(() => {
    try {
      localStorage.setItem('csjmu_pref_urgent_alerts', String(urgentAlerts));
      localStorage.setItem('csjmu_pref_status_updates', String(statusUpdates));
      localStorage.setItem('csjmu_pref_auto_locate', String(autoLocate));
      localStorage.setItem('csjmu_anonymous_attribution', String(anonymousAttribution));
    } catch {}
  }, [urgentAlerts, statusUpdates, autoLocate, anonymousAttribution]);

  useEffect(() => {
    if (isOpen && isAdminOrDev) {
      checkBackendHealth().then((res) => {
        if (res.online && res.database) {
          setDbInfo(res.database);
        }
      });
      const storedKey =
        localStorage.getItem('GEMINI_API_KEY') ||
        (import.meta as any).env?.VITE_GEMINI_API_KEY ||
        '';
      setGeminiKey(storedKey);
      setKeySaved(false);
    }
  }, [isOpen, isAdminOrDev]);

  const handleSaveGeminiKey = () => {
    const trimmed = geminiKey.trim();
    if (trimmed) {
      localStorage.setItem('GEMINI_API_KEY', trimmed);
    } else {
      localStorage.removeItem('GEMINI_API_KEY');
    }
    setKeySaved(true);
    setTimeout(() => setKeySaved(false), 2500);
  };

  if (!isOpen) return null;

  const roleLabel = isStudent
    ? 'CSJMU Student'
    : isBvg
    ? 'BVG Beat Lead'
    : isManagement
    ? 'Estate Engineer (Admin)'
    : isDeveloper
    ? 'Systems Developer'
    : 'Super Admin (Registrar)';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-xs">
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 cursor-pointer"
      />

      <div className="relative z-10 bg-white rounded-2xl max-w-lg w-full max-h-[88vh] border border-zinc-200 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header Bar */}
        <header className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-900">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-900 leading-tight">
                {isAdminOrDev ? 'Settings & System Config' : 'Settings'}
              </h3>
              <p className="text-[11px] text-zinc-500">
                {isStudent
                  ? 'Notification preferences, privacy & campus profile'
                  : isBvg
                  ? 'Field alerts & beat preferences'
                  : 'Estate Admin portal & AI infrastructure controls'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="text-zinc-400 hover:text-zinc-900 p-1.5 rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5 space-y-5">
          {/* 1. Profile Summary */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-zinc-700" />
                <span>{isStudent ? 'Institutional Profile' : 'Active Session'}</span>
              </span>
              <span className="text-[10px] text-zinc-400 font-medium normal-case flex items-center gap-1">
                <Lock className="w-3 h-3 text-zinc-400" />
                <span>{isStudent ? 'Read-only directory' : 'Directory Enforced'}</span>
              </span>
            </div>

            <div className="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-black text-white font-bold flex items-center justify-center text-xs shrink-0">
                    {currentProfile?.avatar || 'SB'}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-zinc-900 truncate">
                      {currentProfile?.name || 'Sunny Bharti'}
                    </h4>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {isStudent
                        ? `${currentProfile?.badgeNumber || 'CSJMU/UIET/2023/104'} • Hostel Resident`
                        : currentProfile?.roleTitle || roleLabel}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md border border-zinc-200 bg-white text-zinc-700 shrink-0">
                  {roleLabel}
                </span>
              </div>

              {!isStudent && (
                <div className="pt-2 border-t border-zinc-200/80 flex items-center justify-between text-[11px] text-zinc-500">
                  <span>
                    <strong>ID:</strong>{' '}
                    <span className="font-mono text-zinc-700">{currentProfile?.badgeNumber || 'CSJMU-EST-019'}</span>
                  </span>
                  <span className="truncate ml-2">
                    <strong>Dept:</strong> {currentProfile?.department || 'CSJMU'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 2. Notifications & Alerts */}
          <div className="space-y-3 pt-4 border-t border-zinc-100">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-zinc-700" />
              <span>Notifications &amp; Alerts</span>
            </div>

            <div className="flex items-center justify-between gap-4 py-1">
              <div>
                <span className="text-xs font-semibold text-zinc-900 block">Urgent Hazard Push Alerts</span>
                <p className="text-[11px] text-zinc-500">
                  Notify when urgent waste or drainage hazards are reported nearby
                </p>
              </div>
              <ToggleSwitch
                checked={urgentAlerts}
                onChange={setUrgentAlerts}
                ariaLabel="Toggle Urgent Hazard Push Alerts"
              />
            </div>

            {isStudent && (
              <div className="flex items-center justify-between gap-4 py-1">
                <div>
                  <span className="text-xs font-semibold text-zinc-900 block">My Report Status Updates</span>
                  <p className="text-[11px] text-zinc-500">
                    Alert when a cleanup crew is assigned or an issue is resolved
                  </p>
                </div>
                <ToggleSwitch
                  checked={statusUpdates}
                  onChange={setStatusUpdates}
                  ariaLabel="Toggle My Report Status Updates"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-4 py-1">
              <div>
                <span className="text-xs font-semibold text-zinc-900 block">Auto-Detect Map Location</span>
                <p className="text-[11px] text-zinc-500">
                  Pre-fill the closest CSJMU campus block when reporting
                </p>
              </div>
              <ToggleSwitch
                checked={autoLocate}
                onChange={setAutoLocate}
                ariaLabel="Toggle Auto-Detect Map Location"
              />
            </div>
          </div>

          {/* 3. Student Privacy & Identity */}
          {isStudent && (
            <div className="space-y-3 pt-4 border-t border-zinc-100">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5 text-zinc-700" />
                <span>Privacy &amp; Identity</span>
              </div>

              <div className="flex items-center justify-between gap-4 py-1">
                <div>
                  <span className="text-xs font-semibold text-zinc-900 block">Anonymous Public Attribution</span>
                  <p className="text-[11px] text-zinc-500">
                    Hide your name and roll number on the public Campus Feed while keeping them visible to estate admins
                  </p>
                </div>
                <ToggleSwitch
                  checked={anonymousAttribution}
                  onChange={setAnonymousAttribution}
                  ariaLabel="Toggle Anonymous Public Attribution"
                />
              </div>
            </div>
          )}

          {/* 4. ESTATE ADMIN & SYSTEM CONFIG ONLY (Hidden from Student & Field Beat Lead) */}
          {isAdminOrDev && (
            <>
              {/* Vision AI & Gemini Fallback API */}
              <div className="pt-4 border-t border-zinc-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Vision AI &amp; Gemini Fallback API</span>
                  </label>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                      geminiKey ? 'bg-amber-100 text-amber-900' : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {geminiKey ? 'Gemini Vision Active' : 'Local Edge CV Engine'}
                  </span>
                </div>

                <div className="bg-amber-50/50 border border-amber-200/80 rounded-xl p-3.5 text-xs space-y-2">
                  <p className="text-[11px] text-zinc-600 leading-relaxed">
                    Optional multimodal fallback API key for zero-shot inspection alongside the local WasteML classifier.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      value={geminiKey}
                      onChange={(e) => setGeminiKey(e.target.value)}
                      placeholder="Paste Gemini API key (AIzaSy...)"
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-amber-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-black"
                    />
                    <button
                      type="button"
                      onClick={handleSaveGeminiKey}
                      className="px-3 py-1.5 bg-black hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
                    >
                      {keySaved ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Key className="w-3.5 h-3.5 text-amber-300" />}
                      <span>{keySaved ? 'Saved!' : 'Save Key'}</span>
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-500 pt-1 border-t border-amber-200/50">
                    <span>Stored in browser session for admin testing</span>
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-zinc-900 font-semibold hover:underline inline-flex items-center gap-0.5"
                    >
                      <span>Get API Key</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Storage Engine */}
              <div className="pt-4 border-t border-zinc-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-zinc-800" />
                    <span>Storage Engine</span>
                  </label>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    {dbInfo ? (dbInfo.type === 'postgresql' ? 'PostgreSQL' : 'SQLite Persistent File') : 'Checking...'}
                  </span>
                </div>

                <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-500 font-medium">Active Database:</span>
                    <span className="font-mono font-semibold text-zinc-900 uppercase">
                      {dbInfo?.type || 'Auto-Detecting'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-500 font-medium">Stored Incidents:</span>
                    <span className="font-semibold text-zinc-900 font-mono tabular-nums">
                      {dbInfo?.incidentCount ?? 0} records
                    </span>
                  </div>
                  <div className="pt-1.5 border-t border-zinc-200/80 text-[10px] text-zinc-500">
                    <span className="font-semibold text-zinc-700">Tip:</span> Configure{' '}
                    <code className="bg-white px-1 py-0.5 rounded border border-zinc-200 font-mono">DATABASE_URL</code>{' '}
                    in backend <code className="font-mono">.env</code> to switch to cloud PostgreSQL.
                  </div>
                </div>
              </div>

              {/* Reload Seed Demo Data */}
              <div className="pt-4 border-t border-zinc-200 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-rose-700 block">Reload Seed Demo Data</span>
                  <p className="text-[11px] text-zinc-500">
                    Reset reports, leave requests &amp; credentials to default seeded values
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onResetData();
                    onClose();
                  }}
                  className="px-3 py-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Re-Seed Data</span>
                </button>
              </div>
            </>
          )}

          {/* 5. Campus Governance & Privacy */}
          <div className="pt-4 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-zinc-900 block">Campus Governance &amp; Privacy</span>
              <p className="text-[11px] text-zinc-500">
                University civic charter and DPDP Act 2023 compliance
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onNavigateTab) onNavigateTab('terms');
                }}
                className="px-3 py-1.5 border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-[11px] font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Terms &amp; Charter
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onNavigateTab) onNavigateTab('privacy');
                }}
                className="px-3 py-1.5 border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800 text-[11px] font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Privacy Policy
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="px-6 py-3.5 border-t border-zinc-200 bg-zinc-50 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-black hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
};

