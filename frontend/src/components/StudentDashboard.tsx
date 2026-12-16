import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  MaintenanceReport, 
  CampusBlock, 
  ActivityEvent
} from '../types';
import { 
  Clock, 
  Search,
  Camera,
  Info,
  AlertTriangle,
  CheckCircle2,
  ThumbsUp,
  Plus,
  Video
} from 'lucide-react';
import { LeafletCampusMap } from './LeafletCampusMap';
import { resolveMediaUrl } from '../api/client';
import { resolveCampusLandmark } from '../data/csjmuGeoData';

const IncidentThumbnail: React.FC<{ src?: string; isCctv?: boolean }> = ({ src, isCctv }) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveMediaUrl(src);

  if (!resolved || failed) {
    return (
      <div
        className="w-8 h-8 rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0"
        title={isCctv ? 'Campus camera snapshot' : 'Report photo'}
      >
        {isCctv ? <Video className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt=""
      onError={() => setFailed(true)}
      className="w-8 h-8 rounded object-cover border border-slate-200 shrink-0 bg-slate-100"
    />
  );
};

interface StudentDashboardProps {
  reports: MaintenanceReport[];
  blocks: CampusBlock[];
  activities: ActivityEvent[];
  onOpenReportDrawer: () => void;
  onSelectReport: (report: MaintenanceReport) => void;
  onNavigateToTab: (tab: any) => void;
  onOpenReportDrawerWithLocation?: (locationName: string, coords: { x: number; y: number }, gps?: { latitude: number; longitude: number }) => void;
  mode?: 'feed' | 'my_reports';
  currentUserName?: string;
}

/**
 * Returns 3px left-border color strictly determined by incident status:
 * Resolved = green, In progress / dispatched = yellow, Open / urgent = red.
 */
export function getSeverityBadge(severity?: string) {
  const s = (severity || '').toLowerCase();
  if (s === 'critical' || s === 'urgent') {
    return {
      Icon: AlertTriangle,
      label: 'Critical',
      className: 'bg-rose-50 text-rose-700 border-rose-200'
    };
  }
  if (s === 'high') {
    return {
      Icon: AlertTriangle,
      label: 'High',
      className: 'bg-amber-50 text-amber-700 border-amber-200'
    };
  }
  return {
    Icon: CheckCircle2,
    label: s === 'low' ? 'Low' : 'Normal',
    className: 'bg-slate-50 text-slate-700 border-slate-200'
  };
}

export function getIncidentStatusBorder(status: string): string {
  const s = (status || '').toLowerCase();
  if (s === 'resolved' || s === 'closed') {
    return 'border-l-emerald-600';
  }
  if (s === 'in_progress' || s === 'dispatched' || s === 'assigned') {
    return 'border-l-amber-500';
  }
  return 'border-l-rose-600';
}

/**
 * Formats real relative timestamps (e.g. "2h ago", "23 Nov, 9:40 AM")
 * instead of a blanket "yesterday".
 */
export function formatIncidentTime(createdAt?: string, timeAgo?: string): string {
  if (createdAt) {
    try {
      const date = new Date(createdAt);
      if (!isNaN(date.getTime())) {
        const now = Date.now();
        const diffMs = now - date.getTime();
        if (diffMs >= 0) {
          const diffMin = Math.floor(diffMs / 60000);
          if (diffMin < 1) return 'now';
          if (diffMin < 60) return `${diffMin}m ago`;
          const diffHours = Math.floor(diffMin / 60);
          if (diffHours < 24) return `${diffHours}h ago`;
          
          // For dates older than 24 hours, format as "23 Nov, 9:40 AM"
          const day = date.getDate();
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const month = months[date.getMonth()];
          let hours = date.getHours();
          const ampm = hours >= 12 ? 'PM' : 'AM';
          hours = hours % 12;
          hours = hours ? hours : 12;
          const minutes = date.getMinutes().toString().padStart(2, '0');
          return `${day} ${month}, ${hours}:${minutes} ${ampm}`;
        }
      }
    } catch {}
  }

  if (timeAgo) {
    const lower = timeAgo.toLowerCase();
    if (lower.includes('hr') || lower.includes('hour')) return lower.replace(/hrs?(\s*ago)?/, 'h ago').trim();
    if (lower.includes('min')) return lower.replace(/mins?(\s*ago)?/, 'm ago').trim();
    if (lower.includes('yesterday')) return '1d ago';
    if (lower.includes('day')) return '1d ago';
    return timeAgo;
  }

  return 'Recently';
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  reports,
  blocks,
  activities,
  onOpenReportDrawer,
  onSelectReport,
  onNavigateToTab,
  onOpenReportDrawerWithLocation,
  mode = 'feed',
  currentUserName = 'Sunny Bharti'
}) => {
  const [filterScope, setFilterScope] = useState<'all' | 'active' | 'resolved'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [mobileLayoutView, setMobileLayoutView] = useState<'split' | 'feed' | 'map'>('split');
  const [upvotedIds, setUpvotedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('csjmu_still_there_votes');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    try {
      localStorage.setItem('csjmu_still_there_votes', JSON.stringify(upvotedIds));
    } catch {}
  }, [upvotedIds]);

  const toggleStillThere = (e: React.MouseEvent, reportId: string) => {
    e.stopPropagation();
    setUpvotedIds((prev) =>
      prev.includes(reportId) ? prev.filter((id) => id !== reportId) : [...prev, reportId]
    );
  };

  // Identify student-submitted reports vs campus-wide citizen telemetry
  const isStudentAuthored = (r: MaintenanceReport) => {
    const author = (r.reportedBy?.name || '').toLowerCase();
    const role = (r.reportedBy?.role || '').toLowerCase();
    const first = currentUserName.toLowerCase().split(' ')[0];
    return (
      (first && author.includes(first)) ||
      role.includes('student') ||
      r.source?.type === 'CITIZEN_MOBILE'
    );
  };

  const myReportsList = useMemo(() => reports.filter(isStudentAuthored), [reports, currentUserName]);
  const myReportsCount = myReportsList.length;
  const activeNearYouCount = reports.filter(r => {
    const s = (r.status || '').toLowerCase();
    return s !== 'resolved' && s !== 'closed';
  }).length;
  const resolvedThisWeekCount = reports.filter(r => {
    const s = (r.status || '').toLowerCase();
    return s === 'resolved' || s === 'closed';
  }).length;

  // Base source depends on Campus Feed vs My Reports tab
  const scopedBaseReports = mode === 'my_reports' ? myReportsList : reports;

  // Filtered reports list (citizen-friendly search across titles & campus landmarks)
  const filteredReports = useMemo(() => {
    return scopedBaseReports.filter(report => {
      const status = (report.status || '').toLowerCase();
      const isCleaned = status === 'resolved' || status === 'closed';
      if (filterScope === 'active' && isCleaned) return false;
      if (filterScope === 'resolved' && !isCleaned) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = (report.title || '').toLowerCase().includes(q);
        const matchesLoc = (report.location || '').toLowerCase().includes(q);
        const landmarkName = (resolveCampusLandmark(report.location, report.blockId)?.shortName || '').toLowerCase();
        if (!matchesTitle && !matchesLoc && !landmarkName.includes(q)) return false;
      }

      return true;
    });
  }, [scopedBaseReports, filterScope, searchQuery]);

  // Sync scroll into view when an incident is selected (via map pin click or row click)
  useEffect(() => {
    if (selectedIncidentId && rowRefs.current[selectedIncidentId]) {
      rowRefs.current[selectedIncidentId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      });
    }
  }, [selectedIncidentId]);

  const handleSelectIncident = (report: MaintenanceReport) => {
    setSelectedIncidentId(report.id);
    onSelectReport(report);
  };

  return (
    <div className="space-y-3 font-sans">
      {/* 1. CITIZEN-FOCUSED KPI STRIP */}
      <section 
        aria-label="Student campus summary"
        className="bg-white border border-slate-200 rounded-md p-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
          <button
            type="button"
            onClick={() => onNavigateToTab('my_reports')}
            className="bg-slate-50/70 hover:bg-slate-100/70 border border-slate-200 rounded-md px-3 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-slate-900 shrink-0" />
              <span>My Reports</span>
            </span>
            <span className="font-semibold text-slate-900 font-mono tabular-nums">{myReportsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigateToTab('student_dashboard');
              setFilterScope('active');
            }}
            className="bg-slate-50/70 hover:bg-slate-100/70 border border-slate-200 rounded-md px-3 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
              <span>Active Near You</span>
            </span>
            <span className="font-semibold text-slate-900 font-mono tabular-nums">{activeNearYouCount}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigateToTab('student_dashboard');
              setFilterScope('resolved');
            }}
            className="bg-slate-50/70 hover:bg-slate-100/70 border border-slate-200 rounded-md px-3 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Resolved This Week</span>
            </span>
            <span className="font-semibold text-slate-900 font-mono tabular-nums">{resolvedThisWeekCount}</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-500 px-2 shrink-0 flex items-center justify-between sm:justify-end gap-2">
          <span>CSJMU Campus Community</span>
          <button
            type="button"
            onClick={onOpenReportDrawer}
            className="inline-flex items-center gap-1 text-xs font-semibold text-black hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New report</span>
          </button>
        </div>
      </section>

      {/* Mobile/Tablet View Switcher */}
      <div className="flex lg:hidden items-center justify-between gap-2 bg-white border border-slate-200 rounded-md p-1.5 text-xs">
        <span className="text-[11px] font-medium text-slate-500 pl-1.5">View mode</span>
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded">
          {([
            { id: 'split', label: 'List & Map' },
            { id: 'feed', label: 'List only' },
            { id: 'map', label: 'Map only' }
          ] as const).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setMobileLayoutView(v.id)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                mobileLayoutView === v.id
                  ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. MAIN SPLIT VIEW (Citizen Feed/My Reports on Left, Synced Map on Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        
        {/* LEFT COLUMN: Citizen-Friendly Incident Feed (6 cols on desktop) */}
        <section 
          aria-label={mode === 'my_reports' ? 'My submitted reports' : 'Campus feed'}
          className={`lg:col-span-6 bg-white border border-slate-200 rounded-md p-3 flex-col ${
            mobileLayoutView === 'map'
              ? 'hidden lg:flex lg:h-[660px]'
              : mobileLayoutView === 'feed'
              ? 'flex h-auto lg:h-[660px]'
              : 'flex max-h-[430px] sm:max-h-[480px] lg:max-h-none lg:h-[660px]'
          }`}
        >
          {/* Feed Header & Simple Scope Filter */}
          <div className="pb-2.5 border-b border-slate-200 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <span>{mode === 'my_reports' ? 'My Reports' : 'Campus Feed'}</span>
                <span className="text-xs font-normal text-slate-500 font-mono tabular-nums">
                  ({filteredReports.length})
                </span>
              </h2>

              {/* Citizen Scope Filters */}
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded text-[11px]">
                <button
                  onClick={() => setFilterScope('all')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                    filterScope === 'all' ? 'bg-white text-slate-900 font-semibold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setFilterScope('active')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                    filterScope === 'active' ? 'bg-white text-slate-900 font-semibold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ongoing
                </button>
                <button
                  onClick={() => setFilterScope('resolved')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                    filterScope === 'resolved' ? 'bg-white text-slate-900 font-semibold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cleaned
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by campus landmark or issue..."
                className="w-full pl-8 pr-3 py-1.5 rounded-md border border-slate-200 bg-slate-50/50 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-black focus:outline-hidden"
              />
            </div>
          </div>

          {/* Simplified Student Columns (Zero internal ticket IDs / CCTV codes / beat assignments) */}
          <div className="hidden sm:grid sm:grid-cols-[minmax(0,1.6fr)_105px_100px] gap-2 text-[10px] font-semibold text-slate-400 uppercase tracking-wider py-1.5 px-2.5 border-b border-slate-100 shrink-0">
            <span>Issue &amp; Landmark</span>
            <span>Status</span>
            <span className="text-right">Confirm</span>
          </div>

          {/* Incident Feed Body */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pr-0.5 mt-0.5 custom-scrollbar">
            {filteredReports.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                <Info className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                <p className="font-semibold text-slate-700">
                  {mode === 'my_reports' ? 'No reports filed yet' : 'No matching campus issues'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {mode === 'my_reports'
                    ? 'Submit a campus issue with a photo to track cleanup progress here.'
                    : filterScope === 'resolved'
                    ? 'Cleaned spots verified with after-photos will show here.'
                    : 'All nearby reporting points are clean.'}
                </p>
              </div>
            ) : (
              filteredReports.map((report) => {
                const status = (report.status || '').toLowerCase();
                const isCctv = report.source?.type === 'CCTV_FIXED' || report.reportedBy?.role?.includes('cctv') || report.reportedBy?.name?.includes('CCTV');
                const isCleaned = status === 'resolved' || status === 'closed';
                const isCrewAssigned = status === 'in_progress' || status === 'dispatched' || status === 'assigned';
                const isSelected = selectedIncidentId === report.id;

                const borderClass = getIncidentStatusBorder(report.status);
                const relTime = formatIncidentTime(report.createdAt, report.timeAgo);
                const landmarkLabel = resolveCampusLandmark(report.location, report.blockId)?.shortName;
                const displayLocation = landmarkLabel && report.location && !report.location.toLowerCase().includes(landmarkLabel.toLowerCase())
                  ? `${landmarkLabel} • ${report.location}`
                  : (report.location || landmarkLabel || 'CSJMU Campus');

                const isUpvoted = upvotedIds.includes(report.id);
                const baseVotes = (report.severity === 'critical' || report.severity === 'urgent') ? 4 : isCrewAssigned ? 2 : 1;
                const voteCount = baseVotes + (isUpvoted ? 1 : 0);

                return (
                  <div
                    key={report.id}
                    ref={(el) => (rowRefs.current[report.id] = el)}
                    onClick={() => handleSelectIncident(report)}
                    className={`py-2.5 px-2.5 rounded-sm border-l-[3px] ${borderClass} cursor-pointer transition-colors ${
                      isSelected 
                        ? 'bg-slate-100/80 ring-1 ring-slate-900/20' 
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.6fr)_105px_100px] gap-2 items-center">
                      {/* Column 1: Photo + Human-friendly Title + Landmark + Relative Time */}
                      <div className="min-w-0 flex items-center gap-2.5">
                        <IncidentThumbnail src={report.imageUrl || report.beforeImageUrl} isCctv={isCctv} />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 line-clamp-1 leading-snug" title={report.title}>
                            {report.title}
                          </p>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 min-w-0">
                            <span className="truncate" title={displayLocation}>{displayLocation}</span>
                            <span className="text-slate-300 shrink-0">&bull;</span>
                            <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">{relTime}</span>
                          </div>
                        </div>
                      </div>

                      {/* Column 2 & 3: Plain-English Status Badge + "Upvote / Still There" Toggle */}
                      <div className="flex items-center justify-between gap-2 sm:contents pt-1 sm:pt-0">
                        <div className="min-w-0">
                          {isCleaned ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                              <span>Cleaned</span>
                            </span>
                          ) : isCrewAssigned ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                              <span>Crew Assigned</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                              <span>Reported</span>
                            </span>
                          )}
                        </div>

                        <div className="sm:text-right shrink-0">
                          {isCleaned ? (
                            <span className="text-[10px] text-emerald-700 font-medium inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Verified</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => toggleStillThere(e, report.id)}
                              title={isUpvoted ? 'Confirmed still there' : 'Confirm this hazard is still there'}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                                isUpvoted
                                  ? 'bg-black text-white border-black'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400 hover:text-black'
                              }`}
                            >
                              <ThumbsUp className="w-3 h-3 shrink-0" />
                              <span>Still There</span>
                              <span className={`font-mono text-[10px] tabular-nums ml-0.5 ${isUpvoted ? 'text-zinc-300' : 'text-slate-400'}`}>
                                {voteCount}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Synced Campus Map (6 cols on desktop) */}
        <section 
          aria-label="Campus Incident Map"
          className={`lg:col-span-6 bg-white border border-slate-200 rounded-md p-2 sm:p-2.5 ${
            mobileLayoutView === 'feed' ? 'hidden lg:block' : 'block'
          }`}
        >
          <LeafletCampusMap
            reports={filteredReports}
            blocks={blocks}
            selectedReportId={selectedIncidentId}
            onSelectReport={(report) => {
              setSelectedIncidentId(report.id);
              onSelectReport(report);
            }}
            onOpenReportDrawerWithLocation={onOpenReportDrawerWithLocation}
            userRole="student"
            compact={false}
            heightClass="h-[340px] sm:h-[460px] lg:h-[620px]"
            title="Campus map"
            subtitle="Tap any status pin to view before & after photos"
          />
        </section>
      </div>
    </div>
  );
};
