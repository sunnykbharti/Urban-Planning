import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  Camera,
  ArrowRight,
  Wrench,
  Activity,
  Clock,
  Check,
  AlertCircle,
  ChevronDown,
  Droplets,
  LayoutGrid,
  Upload,
  CheckCircle2,
  Radar,
  Menu,
  X
} from 'lucide-react';
import { Footer } from './Footer';
import { UserProfile } from '../types';
import { CameraCaptureModal } from './CameraCaptureModal';

interface LandingPageViewProps {
  onNavigateToLogin: () => void;
  onNavigateToApp: () => void;
  onSwitchRole?: (role: 'student' | 'bvg_worker' | 'management') => void;
  isAuthenticated?: boolean;
  currentProfile?: UserProfile;
}

type NavSectionId = 'overview' | 'operations' | 'planning' | 'services' | 'governance';

const NAV_ITEMS: { id: NavSectionId; label: string; href: string; targetId: string }[] = [
  { id: 'overview', label: 'Overview', href: '#overview', targetId: 'overview' },
  { id: 'operations', label: 'Operations', href: '#explore', targetId: 'explore' },
  { id: 'planning', label: 'Planning', href: '#plan', targetId: 'plan' },
  { id: 'services', label: 'Services', href: '#features', targetId: 'features' },
  { id: 'governance', label: 'Governance', href: '#terms', targetId: 'terms' }
];

const LOCATION_PRESETS = [
  'UIET Block 1 • Pedestrian Quad',
  'Central Library • Rear Lawn',
  'Workshop Gate • North Drain',
  'Hostel Complex • Dorm 4 Plaza'
];

const ISSUE_PRESETS = [
  'Overflowing recycling bin',
  'Blocked storm drain & silt buildup',
  'Uncontained litter pile on walkway'
];

const EXPLORE_CARDS = [
  {
    title: 'Incidents',
    description: 'Report overflowing bins, broken paving, or water hazards with live status and photo evidence.',
    icon: AlertCircle
  },
  {
    title: 'Work orders',
    description: 'Direct dispatch to BVG beat leads with single-click assignment and SLA countdowns.',
    icon: Wrench
  },
  {
    title: 'Campus map',
    description: 'Interactive GIS map with exact building footprints, waste markers, and pedestrian paths.',
    icon: MapPin
  },
  {
    title: 'CCTV sweeps',
    description: 'Fixed camera feeds monitor high-traffic quads and automatically flag overflow spots.',
    icon: Camera
  },
  {
    title: 'Drainage & Waterlogging',
    description: 'Rapid detection and de-silting dispatch for choked storm drains and standing surface water.',
    icon: Droplets
  },
  {
    title: 'Planning board',
    description: 'Track ₹ budgets, contractor assignees, and target dates across 5 clear lifecycle stages.',
    icon: LayoutGrid
  }
];

const CCTV_NODES = Array.from({ length: 18 }, (_, i) => ({
  id: `CAM-${String(i + 1).padStart(2, '0')}`,
  flagged: i === 2 || i === 11
}));

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  onNavigateToLogin,
  onNavigateToApp,
  onSwitchRole,
  isAuthenticated = false,
  currentProfile
}) => {
  const [activeNav, setActiveNav] = useState<NavSectionId>('overview');
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [showSwitchMenu, setShowSwitchMenu] = useState(false);
  const [dispatchMode, setDispatchMode] = useState<'now' | 'later'>('now');
  const [locationInput, setLocationInput] = useState('UIET Block 1 • Pedestrian Quad');
  const [issueInput, setIssueInput] = useState('Overflowing recycling bin');
  const [showLocationMenu, setShowLocationMenu] = useState(false);
  const [showIssueMenu, setShowIssueMenu] = useState(false);
  const [attachedEvidenceName, setAttachedEvidenceName] = useState<string | null>(null);
  const [isHeroCameraOpen, setIsHeroCameraOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState('Today');
  const [selectedTime, setSelectedTime] = useState('Immediate dispatch');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => ({
      id: item.id,
      el: document.getElementById(item.targetId)
    })).filter((s): s is { id: NavSectionId; el: HTMLElement } => Boolean(s.el));

    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          const matched = sections.find((s) => s.el === visible[0].target);
          if (matched) setActiveNav(matched.id);
        }
      },
      { rootMargin: '-80px 0px -55% 0px', threshold: [0.15, 0.4] }
    );

    sections.forEach((s) => observer.observe(s.el));
    return () => observer.disconnect();
  }, []);

  const handleAppEntry = () => {
    if (isAuthenticated) {
      onNavigateToApp();
    } else {
      onNavigateToLogin();
    }
  };

  const handleNavClick = (item: (typeof NAV_ITEMS)[number]) => {
    setActiveNav(item.id);
    const target = document.getElementById(item.targetId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeZoneShort = locationInput.split('•')[0].trim() || 'UIET Block 1';

  return (
    <div className="min-h-[100dvh] flex flex-col bg-white text-black font-sans selection:bg-gray-100 selection:text-black">
      {/* 1. UBER-STYLE BLACK TOP NAVBAR */}
      <header className="w-full bg-black text-white h-16 sticky top-0 z-40 border-b border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-2">
          {/* Left: Brand & Nav Links */}
          <div className="flex items-center gap-2.5 sm:gap-8 h-full min-w-0">
            <button
              type="button"
              onClick={() => setShowMobileNav((prev) => !prev)}
              aria-label={showMobileNav ? 'Close navigation menu' : 'Open navigation menu'}
              className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-900 lg:hidden cursor-pointer shrink-0"
            >
              {showMobileNav ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              onClick={() => {
                setActiveNav('overview');
                setShowMobileNav(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-xl sm:text-2xl font-bold tracking-tight text-white hover:text-gray-200 transition-colors cursor-pointer shrink-0"
            >
              Campusr
            </button>

            <nav aria-label="Primary" className="hidden lg:flex items-center gap-6 h-full text-sm font-medium">
              {NAV_ITEMS.map((item) => {
                const isActive = activeNav === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavClick(item);
                    }}
                    className={`h-full inline-flex items-center border-b-2 transition-colors ${
                      isActive
                        ? 'border-white text-white font-semibold'
                        : 'border-transparent text-gray-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </nav>
          </div>

          {/* Right: Campus Tag, Help, Auth Action */}
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="hidden sm:inline-flex text-xs font-medium text-gray-300 px-2.5 py-1 rounded-full border border-gray-700">
              CSJMU Kanpur
            </span>

            <a
              href="mailto:support@campusr.io"
              className="text-sm font-medium text-gray-300 hover:text-white transition-colors hidden sm:inline"
            >
              Help
            </a>

            {!isAuthenticated ? (
              <>
                <button
                  onClick={onNavigateToLogin}
                  className="text-xs sm:text-sm font-medium text-white hover:text-gray-300 px-2 sm:px-3 py-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Log in
                </button>
                <button
                  onClick={onNavigateToLogin}
                  className="px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-black bg-white hover:bg-gray-200 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  Sign in
                </button>
              </>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                {onSwitchRole && currentProfile?.role !== 'developer' ? (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowSwitchMenu((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-gray-300 hover:text-white px-2 sm:px-2.5 py-1.5 rounded-md hover:bg-zinc-900 transition-colors cursor-pointer whitespace-nowrap"
                      title="Switch active portal view"
                    >
                      <span>Switch User</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>

                    {showSwitchMenu && (
                      <>
                        <div className="fixed inset-0 z-30" onClick={() => setShowSwitchMenu(false)} />
                        <div className="fixed left-3 right-3 top-[4.25rem] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-64 bg-white border border-zinc-200 rounded-xl shadow-lg z-40 p-2 text-left text-xs text-zinc-800 space-y-1">
                          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            Switch Portal Role
                          </div>
                          {[
                            { role: 'student' as const, label: 'Sunny Bharti (Student)' },
                            { role: 'bvg_worker' as const, label: 'Ramesh Kumar (BVG Beat Lead)' },
                            { role: 'management' as const, label: 'Estate Engineer (Admin)' }
                          ].map((item) => {
                            const isCur = currentProfile?.role === item.role || (item.role === 'bvg_worker' && currentProfile?.role === 'operator');
                            return (
                              <button
                                key={item.role}
                                type="button"
                                onClick={() => {
                                  setShowSwitchMenu(false);
                                  onSwitchRole(item.role);
                                }}
                                className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  isCur ? 'bg-black text-white font-semibold' : 'hover:bg-zinc-100 text-zinc-800'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                                {isCur && <Check className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                          <div className="border-t border-zinc-100 pt-1 mt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setShowSwitchMenu(false);
                                onNavigateToLogin();
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] text-zinc-500 hover:text-black hover:bg-zinc-50 transition-colors cursor-pointer"
                            >
                              Sign in with another ID...
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={onNavigateToLogin}
                    className="text-xs text-gray-300 hover:text-white px-2 py-1 transition-colors cursor-pointer"
                    title="Switch or log in with different role"
                  >
                    Switch User
                  </button>
                )}
                <button
                  onClick={onNavigateToApp}
                  className="px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-black bg-white hover:bg-gray-200 rounded-full transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Go to App</span>
                  {currentProfile?.name && (
                    <span className="text-[11px] font-normal text-gray-600 border-l border-gray-300 pl-1.5 hidden sm:inline">
                      {currentProfile.name.split(' ')[0]}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
        {/* Mobile & Tablet Slide-down Section Nav */}
        {showMobileNav && (
          <div className="lg:hidden bg-zinc-950 border-t border-zinc-800 px-4 py-3 space-y-1">
            <div className="flex items-center justify-between pb-2 mb-1 border-b border-zinc-800 text-[11px] text-zinc-400">
              <span>CSJMU Kanpur Precinct</span>
              <a href="mailto:support@campusr.io" className="text-zinc-300 hover:text-white">
                Help
              </a>
            </div>
            <nav aria-label="Mobile sections" className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {NAV_ITEMS.map((item) => {
                const isActive = activeNav === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      setShowMobileNav(false);
                      handleNavClick(item);
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-medium text-center transition-colors ${
                      isActive
                        ? 'bg-white text-black font-semibold'
                        : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 2. HERO SECTION */}
        <section id="overview" className="py-10 sm:py-16 lg:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              {/* Left: Dispatch Request Box */}
              <div className="lg:col-span-6 xl:col-span-5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-600 mb-2.5">
                  <MapPin className="w-3.5 h-3.5 text-black" />
                  <span>
                    CSJMU Precinct, Kanpur &bull;{' '}
                    <button
                      type="button"
                      onClick={handleAppEntry}
                      className="underline hover:text-black transition-colors cursor-pointer"
                    >
                      Live Operations
                    </button>
                  </span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-black leading-[1.08] mb-6">
                  Request civic action
                </h1>

                {/* Minimalist Interactive Dispatch Form */}
                <div className="space-y-3">
                  {/* Mode Selector Pill */}
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = dispatchMode === 'now' ? 'later' : 'now';
                      setDispatchMode(nextMode);
                      setSelectedTime(nextMode === 'now' ? 'Immediate dispatch' : 'Scheduled beat • 14:00');
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 rounded-full text-xs font-semibold text-black cursor-pointer transition-colors mb-1"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{dispatchMode === 'now' ? 'Report now' : 'Scheduled sweep'}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                  </button>

                  {/* Input 1: Location with interactive state & quick-pick chevron */}
                  <div className="relative">
                    <div className="flex items-center gap-2.5 bg-zinc-50 hover:bg-white border border-zinc-200 hover:border-zinc-400 focus-within:bg-white focus-within:border-black rounded-lg px-3.5 py-3 transition">
                      <span className="w-2.5 h-2.5 rounded-full bg-black shrink-0" />
                      <input
                        type="text"
                        aria-label="Campus location"
                        value={locationInput}
                        onChange={(e) => setLocationInput(e.target.value)}
                        onFocus={() => setShowIssueMenu(false)}
                        placeholder="Campus location (e.g. UIET Block 1)"
                        className="w-full bg-transparent text-sm font-medium text-black placeholder-zinc-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Choose preset campus location"
                        onClick={() => {
                          setShowLocationMenu((prev) => !prev);
                          setShowIssueMenu(false);
                        }}
                        className="p-1 -mr-1 rounded-md text-zinc-400 hover:text-black hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform ${showLocationMenu ? 'rotate-180' : ''}`} />
                      </button>
                    </div>

                    {showLocationMenu && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-white border border-zinc-200 rounded-lg shadow-lg py-1 z-20">
                        {LOCATION_PRESETS.map((loc) => (
                          <button
                            key={loc}
                            type="button"
                            onClick={() => {
                              setLocationInput(loc);
                              setShowLocationMenu(false);
                            }}
                            className={`w-full text-left px-3.5 py-2 text-xs font-medium flex items-center justify-between hover:bg-zinc-50 transition-colors cursor-pointer ${
                              locationInput === loc ? 'text-black font-semibold bg-zinc-50' : 'text-zinc-600'
                            }`}
                          >
                            <span>{loc}</span>
                            {locationInput === loc && <Check className="w-3.5 h-3.5 text-black" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Input 2: Issue description with chevron affordance & camera upload button */}
                  <div className="relative">
                    <div className="flex items-center gap-2.5 bg-zinc-50 hover:bg-white border border-zinc-200 hover:border-zinc-400 focus-within:bg-white focus-within:border-black rounded-lg px-3.5 py-2.5 transition">
                      <span className="w-2.5 h-2.5 bg-black shrink-0" />
                      <input
                        type="text"
                        aria-label="Issue description"
                        value={issueInput}
                        onChange={(e) => setIssueInput(e.target.value)}
                        onFocus={() => setShowLocationMenu(false)}
                        placeholder="Problem type (e.g. Overflow, Blocked drain)"
                        className="w-full bg-transparent text-sm font-medium text-black placeholder-zinc-400 focus:outline-none py-0.5"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) setAttachedEvidenceName(f.name);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setIsHeroCameraOpen(true)}
                          title="Capture field photo evidence with camera"
                          aria-label="Capture field photo evidence with camera"
                          className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                            attachedEvidenceName
                              ? 'bg-zinc-900 border-zinc-900 text-white'
                              : 'bg-white border-zinc-200 text-zinc-600 hover:text-black hover:border-zinc-400'
                          }`}
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Choose common issue type"
                          onClick={() => {
                            setShowIssueMenu((prev) => !prev);
                            setShowLocationMenu(false);
                          }}
                          className="p-1 -mr-1 rounded-md text-zinc-400 hover:text-black hover:bg-zinc-100 transition-colors cursor-pointer"
                        >
                          <ChevronDown className={`w-4 h-4 transition-transform ${showIssueMenu ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {showIssueMenu && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-white border border-zinc-200 rounded-lg shadow-lg py-1 z-20">
                        {ISSUE_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setIssueInput(preset);
                              setShowIssueMenu(false);
                            }}
                            className={`w-full text-left px-3.5 py-2 text-xs font-medium flex items-center justify-between hover:bg-zinc-50 transition-colors cursor-pointer ${
                              issueInput === preset ? 'text-black font-semibold bg-zinc-50' : 'text-zinc-600'
                            }`}
                          >
                            <span>{preset}</span>
                            {issueInput === preset && <Check className="w-3.5 h-3.5 text-black" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {attachedEvidenceName && (
                    <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-100 border border-zinc-200 text-[11px] font-medium text-zinc-700">
                      <Upload className="w-3 h-3 text-zinc-500" />
                      <span className="truncate max-w-[220px]">{attachedEvidenceName}</span>
                      <button
                        type="button"
                        onClick={() => setAttachedEvidenceName(null)}
                        className="text-zinc-400 hover:text-black ml-1 cursor-pointer"
                      >
                        &times;
                      </button>
                    </div>
                  )}

                  {/* Primary Action Button */}
                  <div className="pt-2">
                    <button
                      onClick={handleAppEntry}
                      className="w-full sm:w-auto px-7 py-3.5 bg-black hover:bg-zinc-800 text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer text-center"
                    >
                      {isAuthenticated ? 'Dispatch to Field Crew' : 'Sign in to file report'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Data-Rich Live Campus Preview Card */}
              <div className="lg:col-span-6 xl:col-span-7">
                <div className="rounded-2xl bg-[#F8FAFC] border border-zinc-200 p-4 sm:p-6">
                  <div className="w-full bg-white rounded-xl shadow-sm border border-zinc-200 overflow-hidden">
                    {/* Subtle Vector Campus Grid / Map Header */}
                    <div className="relative h-36 sm:h-44 bg-[#F8FAFC] border-b border-zinc-200 overflow-hidden">
                      <svg
                        className="absolute inset-0 w-full h-full"
                        viewBox="0 0 600 200"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <defs>
                          <pattern id="campus-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E4E4E7" strokeWidth="0.8" />
                          </pattern>
                        </defs>
                        <rect width="600" height="200" fill="url(#campus-grid)" />
                        {/* Arterial Campus Walkways */}
                        <path d="M 0 112 L 600 92" stroke="#D4D4D8" strokeWidth="5" fill="none" />
                        <path d="M 235 0 L 260 200" stroke="#D4D4D8" strokeWidth="4" fill="none" />
                        <path d="M 430 0 L 415 200" stroke="#E4E4E7" strokeWidth="3" fill="none" />
                        {/* Architectural Footprint Blocks */}
                        <rect x="64" y="34" width="110" height="52" rx="6" fill="#FFFFFF" stroke="#D4D4D8" strokeWidth="1.2" />
                        <rect x="200" y="38" width="136" height="58" rx="6" fill="#F4F4F5" stroke="#18181B" strokeWidth="1.4" />
                        <rect x="392" y="28" width="128" height="48" rx="6" fill="#FFFFFF" stroke="#D4D4D8" strokeWidth="1.2" />
                        <rect x="304" y="122" width="108" height="46" rx="6" fill="#FFFFFF" stroke="#D4D4D8" strokeWidth="1.2" />
                      </svg>

                      {/* Block Labels */}
                      <div className="absolute top-3 left-3 flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md bg-white/95 border border-zinc-200 text-[10px] font-semibold text-zinc-700 tracking-wide uppercase shadow-xs">
                          CSJMU GIS &bull; Sector 04
                        </span>
                        <span className="hidden sm:inline-flex px-2 py-1 rounded-md bg-white/95 border border-zinc-200 text-[10px] font-mono text-zinc-500">
                          26.4952° N, 80.2921° E
                        </span>
                      </div>

                      {/* Active Pin at Selected Campus Zone */}
                      <div className="absolute left-[42%] top-[36%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                        <div className="px-2.5 py-1 rounded-md bg-black text-white text-[11px] font-semibold shadow-md whitespace-nowrap flex items-center gap-1.5 mb-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F97316] animate-pulse" />
                          <span>{activeZoneShort}</span>
                        </div>
                        <div className="relative flex items-center justify-center">
                          <span className="w-6 h-6 rounded-full bg-[#F97316]/25 animate-ping absolute" />
                          <span className="w-3.5 h-3.5 rounded-full bg-black border-2 border-white shadow-sm relative z-10" />
                        </div>
                      </div>

                      <div className="absolute bottom-2.5 right-3 px-2 py-0.5 rounded bg-white/90 border border-zinc-200 text-[10px] font-medium text-zinc-600">
                        Pedestrian Quad &bull; Active Beat
                      </div>
                    </div>

                    {/* Live Beat Status & Telemetry Body */}
                    <div className="p-4 sm:p-5 space-y-3.5">
                      <div className="flex items-center justify-between pb-3 border-b border-zinc-100 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                          <span className="font-semibold text-black">Beat 01 Active Sweep</span>
                        </div>
                        <span className="text-zinc-500 font-mono text-[11px] tabular-nums">
                          {selectedTime === 'Immediate dispatch' ? 'SLA: 1h 42m remaining' : selectedTime}
                        </span>
                      </div>

                      <div className="flex items-start gap-3.5 p-3 bg-zinc-50 rounded-lg border border-zinc-200/80">
                        <div className="w-8 h-8 rounded-full bg-black text-white flex items-center justify-center text-xs font-bold shrink-0">
                          RK
                        </div>
                        <div className="flex-1 text-xs min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-black truncate">Ramesh Kumar (BVG Beat Lead)</span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 shrink-0">
                              Assigned
                            </span>
                          </div>
                          <p className="text-zinc-600 mt-0.5 truncate">
                            En route to {locationInput} &bull; {issueInput}
                          </p>
                        </div>
                      </div>

                      {/* Live Telemetry Pills */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-100 border border-zinc-200 font-semibold text-zinc-900">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                          18 Active cameras
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-100 border border-zinc-200 font-mono font-medium text-zinc-800 tabular-nums">
                          SLA: 1h 42m
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 font-mono font-semibold text-amber-950">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />
                          overflow
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-50 border border-rose-200 font-mono font-semibold text-rose-900">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          blocked_drain
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. RESTRAINED HIGH-CONTRAST SLA STATUS BAR */}
        <div className="w-full bg-amber-50 border-y border-amber-200 text-amber-950 py-3 px-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between text-xs sm:text-sm font-medium">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-[#F97316] animate-pulse shrink-0" />
              <span>Civic SLA Promise: Urgent hazards resolved within 2.0 hours. Transparent institutional accountability.</span>
            </div>
            <a
              href="#terms"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick(NAV_ITEMS[4]);
              }}
              className="underline font-semibold text-amber-950 hover:text-amber-800 shrink-0 ml-4 hidden sm:inline"
            >
              View SLA terms
            </a>
          </div>
        </div>

        {/* 4. EXPLORE GRID */}
        <section id="explore" className="py-12 sm:py-16 lg:py-20 border-b border-gray-100 bg-white">
          <div id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-8">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-black mb-7 sm:mb-10">
              Explore what you can do with Campusr
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {EXPLORE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="bg-[#f6f6f6] hover:bg-[#efefef] border border-zinc-200/70 rounded-2xl p-6 flex flex-col transition-colors"
                  >
                    <div className="w-9 h-9 rounded-lg bg-zinc-200/70 flex items-center justify-center text-zinc-900 mb-4 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-lg font-bold text-black">{card.title}</h3>
                    <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed line-clamp-2">
                      {card.description}
                    </p>
                    <div className="mt-auto pt-4">
                      <button
                        type="button"
                        onClick={handleAppEntry}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-black hover:text-zinc-700 transition-all group cursor-pointer"
                      >
                        <span>Details</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. SCHEDULE CAMPUS OPERATIONS SECTION */}
        <section id="plan" className="py-12 sm:py-16 lg:py-20 border-b border-gray-100 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-8">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-black mb-7 sm:mb-10">
              Schedule campus operations
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
              {/* Left: Crisp Neutral Surface Card */}
              <div className="lg:col-span-7 bg-[#F8FAFC] border border-[#E4E4E7] rounded-2xl p-5 sm:p-8 lg:p-10 flex flex-col justify-between min-h-0 sm:min-h-[360px]">
                <div>
                  <h3 className="text-xl sm:text-3xl font-bold text-black mb-3">
                    Set recurring cleaning sweeps &amp; beat schedules
                  </h3>
                  <p className="text-sm text-zinc-600 max-w-md leading-relaxed">
                    Choose specific quad dates and times to deploy automated CCTV sweeps or contractor crews in advance.
                  </p>
                </div>

                <div className="mt-6 sm:mt-8 space-y-4 max-w-md">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="bg-white rounded-lg p-3 border border-zinc-200 hover:border-zinc-400 focus-within:border-black transition cursor-pointer">
                      <span className="text-zinc-500 block text-[10px] uppercase tracking-wider font-medium">Date</span>
                      <select
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-full font-semibold text-black mt-0.5 bg-transparent focus:outline-none cursor-pointer"
                      >
                        <option value="Today">Today</option>
                        <option value="Tomorrow">Tomorrow</option>
                        <option value="Every Weekday">Every Weekday</option>
                      </select>
                    </label>
                    <label className="bg-white rounded-lg p-3 border border-zinc-200 hover:border-zinc-400 focus-within:border-black transition cursor-pointer">
                      <span className="text-zinc-500 block text-[10px] uppercase tracking-wider font-medium">Window</span>
                      <select
                        value={selectedTime}
                        onChange={(e) => setSelectedTime(e.target.value)}
                        className="w-full font-semibold text-black mt-0.5 bg-transparent focus:outline-none cursor-pointer"
                      >
                        <option value="Immediate dispatch">Immediate dispatch</option>
                        <option value="07:00 Morning Beat">07:00 Morning Beat</option>
                        <option value="14:00 Afternoon Sweep">14:00 Afternoon Sweep</option>
                      </select>
                    </label>
                  </div>

                  <button
                    onClick={handleAppEntry}
                    className="w-full py-3 bg-black hover:bg-zinc-800 text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer"
                  >
                    Open Operations Schedule
                  </button>
                </div>
              </div>

              {/* Right: Benefits checklist */}
              <div className="lg:col-span-5 space-y-6 lg:pl-6">
                <h4 className="text-xl font-bold text-black">Operational standards</h4>

                <div className="space-y-4 text-sm text-zinc-700">
                  <div className="flex items-start gap-3">
                    <div className="w-5 h-5 rounded-full bg-black text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </div>
                    <div>
                      <strong className="text-black">2-Hour SLA for urgent tasks</strong>
                      <p className="text-zinc-600 text-xs mt-0.5">Automated timer alerts estate engineers before deadlines breach.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-5 h-5 rounded-full bg-black text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </div>
                    <div>
                      <strong className="text-black">Verified closure documentation</strong>
                      <p className="text-zinc-600 text-xs mt-0.5">Before and after visual audit records for sanitation contractor review.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-5 h-5 rounded-full bg-black text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </div>
                    <div>
                      <strong className="text-black">Strict role-based governance</strong>
                      <p className="text-zinc-600 text-xs mt-0.5">Distinct access tiers for students, beat staff, engineering, and administration.</p>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <a
                    href="#terms"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavClick(NAV_ITEMS[4]);
                    }}
                    className="text-xs font-semibold text-black underline hover:text-zinc-700"
                  >
                    See service terms
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. THREE-COLUMN CIVIC TOOLS WITH REALISTIC MICRO-PREVIEWS */}
        <section id="features" className="py-12 sm:py-16 lg:py-20 border-b border-gray-100 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-8">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-black mb-7 sm:mb-10">
              Civic tools built for campus scale
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
              {/* Card 1: Mini Work-Order Assignment Row */}
              <div className="flex flex-col space-y-4">
                <div className="rounded-2xl bg-[#F8FAFC] border border-zinc-200 p-4 min-h-[12rem] sm:h-48 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
                    <span className="font-mono text-zinc-700 font-semibold">WO-1041</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />
                      In Progress
                    </span>
                  </div>

                  <div className="bg-white rounded-xl border border-zinc-200 p-3 space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-black text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                          RK
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-black truncate">UIET Canteen Overflow</div>
                          <div className="text-[10px] text-zinc-500 truncate">Ramesh Kumar &bull; Beat 01</div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-zinc-100 text-[10px] font-mono text-zinc-700 shrink-0 tabular-nums">
                        42m left
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                      <div className="h-full w-2/3 bg-black rounded-full" />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>BVG Facility Queue</span>
                    <span className="font-semibold text-black">60m SLA</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-bold text-black">Work order routing</h3>
                  <p className="text-sm text-zinc-600 leading-relaxed mt-1.5">
                    Assign beats with two clicks, track in-progress jobs, and review lead technicians across all blocks.
                  </p>
                </div>
                <div className="pt-1">
                  <button
                    onClick={handleAppEntry}
                    className="px-5 py-2.5 bg-black hover:bg-zinc-800 text-white font-semibold text-xs rounded-full transition-colors cursor-pointer"
                  >
                    Explore work orders
                  </button>
                </div>
              </div>

              {/* Card 2: Stylized CCTV Sector Status Grid for 18 Nodes */}
              <div className="flex flex-col space-y-4">
                <div className="rounded-2xl bg-[#F8FAFC] border border-zinc-200 p-4 min-h-[12rem] sm:h-48 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-600">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-black">
                      <Radar className="w-3.5 h-3.5 text-zinc-700" />
                      CCTV Sector Grid
                    </span>
                    <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                      18/18 Online
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {CCTV_NODES.map((node) => (
                      <div
                        key={node.id}
                        className={`rounded-md px-1 py-1.5 border text-center font-mono text-[9px] font-semibold leading-none ${
                          node.flagged
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : 'bg-white border-zinc-200 text-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              node.flagged ? 'bg-[#F97316]' : 'bg-emerald-500'
                            }`}
                          />
                          <span>{node.id.replace('CAM-', '')}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>4 Daily Stratified Sweeps</span>
                    <span className="font-mono text-zinc-800 font-medium">Next: 14:00</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-bold text-black">18 Camera sweep nodes</h3>
                  <p className="text-sm text-zinc-600 leading-relaxed mt-1.5">
                    Automated sweep schedules scan library approaches, student hostels, and quads for paver and waste issues.
                  </p>
                </div>
                <div className="pt-1">
                  <button
                    onClick={handleAppEntry}
                    className="px-5 py-2.5 bg-black hover:bg-zinc-800 text-white font-semibold text-xs rounded-full transition-colors cursor-pointer"
                  >
                    Explore CCTV sweeps
                  </button>
                </div>
              </div>

              {/* Card 3: WasteML Detection Confidence Pill Preview */}
              <div className="flex flex-col space-y-4">
                <div className="rounded-2xl bg-[#F8FAFC] border border-zinc-200 p-4 min-h-[12rem] sm:h-48 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-600">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-black">
                      <Activity className="w-3.5 h-3.5 text-zinc-700" />
                      WasteML Triage Engine
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500">3-Class CV</span>
                  </div>

                  <div className="space-y-2">
                    <div className="bg-white rounded-lg border border-zinc-200 px-3 py-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#F97316]" />
                        <span className="font-mono text-[11px] font-semibold text-black">overflow</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                          <div className="h-full w-[94%] bg-[#F97316] rounded-full" />
                        </div>
                        <span className="font-mono text-[10px] font-semibold text-zinc-800 tabular-nums">94%</span>
                      </div>
                    </div>

                    <div className="bg-white rounded-lg border border-zinc-200 px-3 py-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span className="font-mono text-[11px] font-semibold text-black">blocked_drain</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                          <div className="h-full w-[91%] bg-rose-500 rounded-full" />
                        </div>
                        <span className="font-mono text-[10px] font-semibold text-zinc-800 tabular-nums">91%</span>
                      </div>
                    </div>

                    <div className="bg-white rounded-lg border border-zinc-200 px-3 py-1.5 flex items-center justify-between text-[10px]">
                      <span className="inline-flex items-center gap-1.5 font-mono font-medium text-emerald-800">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        bin_empty (Clean)
                      </span>
                      <span className="font-mono text-zinc-500">0.0 kg baseline</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-bold text-black">Drainage &amp; waste triage</h3>
                  <p className="text-sm text-zinc-600 leading-relaxed mt-1.5">
                    AI classification across garbage overflows, blocked drains, and verified clean sectors drives instant SLA dispatch.
                  </p>
                </div>
                <div className="pt-1">
                  <button
                    onClick={handleAppEntry}
                    className="px-5 py-2.5 bg-black hover:bg-zinc-800 text-white font-semibold text-xs rounded-full transition-colors cursor-pointer"
                  >
                    Explore live feed
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. TERMS & LEGAL SECTION */}
        <section id="terms" className="py-12 sm:py-16 lg:py-20 bg-gray-50 border-b border-gray-200">
          <div className="max-w-4xl mx-auto px-4 sm:px-8">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-black">Institutional Governance &amp; Terms</h2>
              <p className="text-xs text-zinc-500 mt-1">CSJMU Urban Planning &amp; Facility Operations Platform</p>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-6 sm:p-8 space-y-6 text-xs sm:text-sm text-zinc-700 leading-relaxed">
              <div>
                <h3 className="font-bold text-black mb-1">1. Scope of Operations</h3>
                <p>
                  Campusr delivers centralized civic issue lodging, CCTV visual sweeps, and campus drainage &amp; solid-waste operations for Chhatrapati Shahu Ji Maharaj University (CSJMU) precinct.
                </p>
              </div>
              <div className="pt-4 border-t border-gray-100">
                <h3 className="font-bold text-black mb-1">2. Single Sign-On &amp; Role Integrity</h3>
                <p>
                  Access to operational queues requires verified university credentials. Switching privileges is strictly monitored with audit records.
                </p>
              </div>
              <div className="pt-4 border-t border-gray-100">
                <h3 className="font-bold text-black mb-1">3. Privacy &amp; Imagery</h3>
                <p>
                  All camera feeds and citizen report photos are processed solely for civic infrastructure maintenance without personal identification profiling.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 8. UNIFIED UBER FOOTER */}
      <Footer
        onNavigateToLanding={() => {
          setActiveNav('overview');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onNavigateToLogin={onNavigateToLogin}
      />

      <CameraCaptureModal
        isOpen={isHeroCameraOpen}
        onClose={() => setIsHeroCameraOpen(false)}
        onCapture={(file) => setAttachedEvidenceName(file.name)}
        title="Capture Field Issue Photo"
      />
    </div>
  );
};

