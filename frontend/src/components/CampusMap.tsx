import React, { useState } from 'react';
import { 
  Building, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  FileText, 
  Plus, 
  Compass, 
  Layers, 
  Flame, 
  ShieldCheck, 
  Search,
  Filter,
  Info
} from 'lucide-react';
import { MaintenanceReport, CampusBlock, UserRole } from '../types';
import { LeafletCampusMap } from './LeafletCampusMap';
import { getReportSeverityColor } from '../data/csjmuGeoData';

interface CampusMapProps {
  reports: MaintenanceReport[];
  blocks: CampusBlock[];
  onSelectReport: (report: MaintenanceReport) => void;
  onOpenReportDrawerWithLocation?: (locationName: string, coords: { x: number; y: number }, gps?: { latitude: number; longitude: number }) => void;
  userRole?: UserRole;
}

export const CampusMap: React.FC<CampusMapProps> = ({
  reports,
  blocks,
  onSelectReport,
  onOpenReportDrawerWithLocation,
  userRole = 'student'
}) => {
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  // Statistics calculation
  const totalCount = reports.length;
  const redCount = reports.filter(r => getReportSeverityColor(r) === 'red').length;
  const yellowCount = reports.filter(r => getReportSeverityColor(r) === 'yellow').length;
  const greenCount = reports.filter(r => getReportSeverityColor(r) === 'green').length;
  const resolvedCount = reports.filter(r => r.status === 'resolved').length;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-medium text-slate-500">
              Chhatrapati Shahu Ji Maharaj University (UIET campus area)
            </span>
          </div>
          <h1 className="text-base sm:text-lg font-semibold text-slate-900">
            Campus map
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Map of campus zones, waste hotspots, and active work orders.
          </p>
        </div>
      </div>

      {/* Main Interactive Leaflet Map */}
      <LeafletCampusMap
        reports={reports}
        blocks={blocks}
        onSelectReport={onSelectReport}
        onOpenReportDrawerWithLocation={onOpenReportDrawerWithLocation}
        userRole={userRole}
        compact={false}
        heightClass="h-[340px] sm:h-[480px] lg:h-[640px]"
        title="Campus map"
        subtitle="Open incidents and cameras"
      />

      {/* Campus Blocks Quick Summary Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Building className="w-4 h-4 text-blue-700 shrink-0" />
            <h3 className="text-sm font-bold text-slate-800">
              CSJMU Key Faculty Blocks &amp; Condition Overview
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            {blocks.length} monitored facilities
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-stretch">
          {blocks.slice(0, 10).map(block => {
            const isRequiresAttention = block.condition === 'Requires Attention' || block.urgentCount > 0;
            const isFair = !isRequiresAttention && block.condition === 'Fair';
            const cardStyle = isRequiresAttention
              ? 'border-rose-200 border-l-rose-500 bg-rose-50/40'
              : isFair
              ? 'border-amber-200 border-l-amber-500 bg-amber-50/40'
              : 'border-emerald-200 border-l-emerald-500 bg-emerald-50/40';
            const condTextColor = isRequiresAttention
              ? 'text-rose-700'
              : isFair
              ? 'text-amber-700'
              : 'text-emerald-700';

            return (
              <div 
                key={block.id}
                className={`p-3 rounded-lg border border-l-[3px] text-xs h-full min-h-[84px] flex flex-col justify-between transition-colors ${cardStyle}`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="font-bold text-slate-900 leading-snug line-clamp-1" title={block.name}>
                    {block.shortCode || block.name}
                  </span>
                  {isRequiresAttention && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 mt-1" />
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] pt-2 mt-auto border-t border-slate-200/50">
                  <span className="text-slate-600 tabular-nums whitespace-nowrap">{block.activeReportsCount} issues</span>
                  <span className={`font-semibold whitespace-nowrap ${condTextColor}`}>
                    {block.condition}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
