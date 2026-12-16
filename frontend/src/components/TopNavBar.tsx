import React, { useState } from 'react';
import {
  Search,
  Bell,
  HelpCircle,
  X,
  ChevronDown,
  LogOut,
  Menu,
  BookOpen,
  AlertTriangle,
  Users,
  Check
} from 'lucide-react';
import { ActivityEvent, UserRole, UserProfile } from '../types';

interface TopNavBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  activities: ActivityEvent[];
  urgentCount: number;
  userRole: UserRole;
  onOpenReportDrawer: () => void;
  currentProfile?: UserProfile;
  onSignOut?: () => void;
  backendOnline?: boolean;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
  isAuthenticated?: boolean;
  onNavigateToLanding?: () => void;
  onSwitchRole?: (role: 'student' | 'bvg_worker' | 'management') => void;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  searchQuery,
  onSearchChange,
  activities,
  urgentCount,
  userRole,
  onOpenReportDrawer,
  currentProfile,
  onSignOut,
  backendOnline,
  isMobileMenuOpen,
  onToggleMobileMenu,
  isAuthenticated = true,
  onNavigateToLanding,
  onSwitchRole
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);

  const userName = isAuthenticated
    ? (currentProfile?.name || 'User')
    : 'Guest';
  const userInitials = userName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <>
    <header className="fixed top-0 left-0 right-0 w-full z-40 h-16 bg-black flex items-center justify-between px-3 sm:px-4 lg:px-6">

      {/* Left: Hamburger + Brand */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={onToggleMobileMenu}
          aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
          className="p-1.5 rounded text-gray-300 hover:text-white lg:hidden cursor-pointer shrink-0"
        >
          {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <button
          onClick={onNavigateToLanding}
          className="flex items-center gap-2 cursor-pointer shrink-0"
        >
          <div className="w-7 h-7 rounded bg-white flex items-center justify-center">
            <BookOpen className="w-4 h-4 text-black" />
          </div>
          <span className="text-white text-base font-bold tracking-tight">Campusr</span>
        </button>

        {/* Top-level nav links – desktop only */}
        <nav className="hidden lg:flex items-center gap-1 ml-4">
          <span className="px-3 py-1.5 text-sm font-medium text-white bg-gray-800 rounded-md cursor-default">
            {userRole === 'developer' ? 'Developer Hub' : userRole === 'student' ? 'Student Portal' : userRole === 'bvg_worker' || userRole === 'operator' ? 'BVG Beat Ops' : userRole === 'management' ? 'Estate Admin' : 'Registrar Admin'}
          </span>
        </nav>
      </div>

      {/* Center: Search */}
      <div className="flex-1 max-w-md mx-4 hidden md:block">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search reports, wards, work orders…"
            className="w-full pl-9 pr-8 py-2 rounded-full bg-gray-800 border-none text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-600 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {/* Mobile Search Toggle */}
        <button
          type="button"
          onClick={() => setShowMobileSearch((prev) => !prev)}
          aria-label={showMobileSearch ? 'Close search' : 'Search reports'}
          className={`p-2 rounded-full transition-colors cursor-pointer md:hidden ${
            showMobileSearch || searchQuery ? 'text-white bg-gray-800' : 'text-gray-300 hover:text-white hover:bg-gray-800'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            aria-label="Notifications"
            className="p-2 rounded-full text-gray-300 hover:text-white hover:bg-gray-800 transition-colors cursor-pointer relative"
          >
            <Bell className="w-5 h-5" />
            {urgentCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-black" />
            )}
          </button>

          {showNotifications && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)} />
              <div className="fixed left-3 right-3 top-[4.25rem] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-white border border-gray-200 rounded-lg shadow-xl z-50 p-4">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <span className="font-semibold text-sm text-gray-900">Alerts</span>
                  {urgentCount > 0 && (
                    <span className="text-xs bg-red-50 text-red-700 font-semibold px-2 py-0.5 rounded">
                      {urgentCount} urgent
                    </span>
                  )}
                </div>
                <div className="py-2 max-h-72 overflow-y-auto divide-y divide-gray-50">
                  {activities.length === 0 ? (
                    <p className="text-xs text-gray-400 py-4 text-center">No recent alerts</p>
                  ) : (
                    activities.slice(0, 8).map((act) => (
                      <div key={act.id} className="py-2.5 flex items-start gap-3 hover:bg-gray-50 px-2 rounded transition-colors">
                        <div className="p-1.5 bg-gray-100 rounded mt-0.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-gray-500" />
                        </div>
                        <div className="flex-1 text-xs">
                          <p className="font-medium text-gray-900 leading-tight">{act.title}</p>
                          <span className="text-[10px] text-gray-400 mt-1 block">{act.timestamp}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Help */}
        <button
          aria-label="Help"
          className="p-2 rounded-full text-gray-300 hover:text-white hover:bg-gray-800 transition-colors cursor-pointer hidden sm:flex"
          onClick={() => window.open('mailto:support@campusr.io?subject=Help', '_blank')}
        >
          <HelpCircle className="w-5 h-5" />
        </button>

        {/* User dropdown */}
        <div className="relative ml-1">
          <button
            onClick={() => setShowAccountMenu(!showAccountMenu)}
            aria-label="Account"
            className="flex items-center gap-2 px-2 py-1.5 rounded-full hover:bg-gray-800 transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-gray-700 text-white flex items-center justify-center font-semibold text-xs">
              {currentProfile?.avatar || userInitials}
            </div>
            <span className="hidden xl:inline text-sm font-medium text-white">{userName.split(' ')[0]}</span>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 hidden xl:block" />
          </button>

          {showAccountMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowAccountMenu(false)} />
              <div className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-1.5rem))] bg-white border border-gray-200 rounded-lg shadow-xl z-50 py-2">
                {/* User info */}
                <div className="px-4 py-3 border-b border-gray-100">
                  <p className="text-sm font-semibold text-gray-900">{userName}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{currentProfile?.roleTitle || 'User'}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{currentProfile?.email}</p>
                </div>

                {/* Switch Role Section (Evaluator Journey Toggle — Developer intentionally excluded) */}
                {onSwitchRole && userRole !== 'developer' && (
                  <div className="px-3 py-2.5 border-b border-gray-100 space-y-1.5">
                    <div className="px-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                      <Users className="w-3 h-3" />
                      <span>Switch User</span>
                    </div>
                    {[
                      { role: 'student' as const, label: 'Sunny Bharti (Student)', active: userRole === 'student' },
                      { role: 'bvg_worker' as const, label: 'Ramesh Kumar (BVG Beat Lead)', active: userRole === 'bvg_worker' || userRole === 'operator' },
                      { role: 'management' as const, label: 'Estate Engineer (Admin)', active: userRole === 'management' }
                    ].map((opt) => (
                      <button
                        key={opt.role}
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          onSwitchRole(opt.role);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between transition-colors cursor-pointer ${
                          opt.active ? 'bg-zinc-900 text-white font-semibold' : 'text-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {opt.active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}

                {/* Actions */}
                <div className="py-1">
                  {onNavigateToLanding && (
                    <button
                      onClick={() => { setShowAccountMenu(false); onNavigateToLanding(); }}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2.5 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-gray-400" />
                      Home page
                    </button>
                  )}

                  <button
                    onClick={() => { setShowAccountMenu(false); if (onSignOut) onSignOut(); }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-gray-400" />
                    Sign out
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>

    {/* Expandable Mobile Search Bar */}
    {showMobileSearch && (
      <div className="fixed top-16 left-0 right-0 z-30 bg-zinc-950 border-b border-zinc-800 px-3 py-2.5 md:hidden animate-in fade-in duration-150">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute left-3 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search reports, wards, work orders…"
            autoFocus
            className="w-full pl-9 pr-8 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-zinc-600"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 text-gray-400 hover:text-white cursor-pointer p-1"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowMobileSearch(false)}
              className="ml-2 text-xs text-gray-400 hover:text-white px-2 py-1 cursor-pointer shrink-0"
            >
              Done
            </button>
          )}
        </div>
      </div>
    )}
    </>
  );
};
