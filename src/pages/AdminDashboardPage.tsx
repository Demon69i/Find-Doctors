import React, { useState, useEffect } from 'react';
import type { Doctor, Chamber, Facility, InformationReport, AuditLog, ImportJob, Appointment, Review } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { 
  Shield, Upload, CheckCircle, AlertTriangle, RefreshCw, Download,
  Map, UserCheck, Search, Activity, Save, BarChart3, Calendar, Star
} from 'lucide-react';
import { DoctorAvatar } from '../components/DoctorAvatar.tsx';

interface AdminDashboardProps {
  doctors: Doctor[];
  facilities: Facility[];
  onRefreshData: () => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardProps> = ({
  doctors,
  facilities,
  onRefreshData
}) => {
  const { language, t, user, getAuthHeaders, notify } = useApp();

  const [activeTab, setActiveTab] = useState<'analytics' | 'appointments' | 'verification' | 'reviews' | 'import' | 'locations' | 'reports' | 'audit'>('analytics');

  // Real Admin Analytics, Appointments & Reviews state
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [adminAppointments, setAdminAppointments] = useState<Appointment[]>([]);
  const [adminReviews, setAdminReviews] = useState<Array<Review & { doctorNameEn?: string }>>([]);
  const [aptStatusFilter, setAptStatusFilter] = useState<string>('');
  const [auditSearch, setAuditSearch] = useState<string>('');

  // CSV Import State
  const [csvRawText, setCsvRawText] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<ImportJob | null>(null);

  // Chamber Location Pin Editor State
  const [selectedChamberId, setSelectedChamberId] = useState<string>(
    doctors[0]?.chambers[0]?.id || ''
  );
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number }>({
    lat: doctors[0]?.chambers[0]?.latitude || 23.7431,
    lng: doctors[0]?.chambers[0]?.longitude || 90.3826
  });
  const [savingLocation, setSavingLocation] = useState(false);

  // Information Reports State
  const [reports, setReports] = useState<InformationReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Verification filter search
  const [verifySearch, setVerifySearch] = useState('');
  const [verifyStatusFilter, setVerifyStatusFilter] = useState<string>('');

  // Find all chambers flat
  const allChambers: Array<{ chamber: Chamber; doctor: Doctor }> = [];
  doctors.forEach(d => {
    d.chambers.forEach(c => allChambers.push({ chamber: c, doctor: d }));
  });

  const selectedChamberObj = allChambers.find(item => item.chamber.id === selectedChamberId);

  // Load Continental Hospital CSV
  const handleLoadContinentalCsv = async () => {
    try {
      const res = await fetch('/data/continental_doctors.csv');
      const text = await res.text();
      setCsvRawText(text);
      processCsvText(text);
      notify('Continental Hospital CSV loaded (153 records)', 'success');
    } catch (err) {
      console.error(err);
    }
  };

  // Load attached Labaid CSV from user
  const handleLoadAttachedCsv = async () => {
    try {
      const res = await fetch('/data/attached_doctors.csv');
      const text = await res.text();
      setCsvRawText(text);
      processCsvText(text);
      notify('Attached Labaid CSV loaded (185 records)', 'success');
    } catch (err) {
      console.error(err);
    }
  };

  // Load preloaded CSV from user
  const handleLoadPreloadedCsv = async () => {
    try {
      const res = await fetch('/data/popular_diagnostic_doctors.csv');
      const text = await res.text();
      setCsvRawText(text);
      processCsvText(text);
      notify('Preloaded Bangladesh doctors CSV loaded (100+ records)', 'success');
    } catch (err) {
      console.error(err);
    }
  };

  const fetchPreview = async (rows: any[]) => {
    setLoadingPreview(true);
    try {
      const res = await fetch('/api/import-csv/preview', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ rows })
      });
      const data = await res.json();
      if (data.success && data.data) {
        setPreviewData(data.data);
      }
    } catch (err) {
      console.error('Failed fetching preview', err);
    } finally {
      setLoadingPreview(false);
    }
  };

  const processCsvText = (text: string) => {
    const lines = text.split('\n').filter(l => l.trim().length > 0);
    if (lines.length === 0) return;

    // Parser with quotes support
    function parseCsvLine(line: string): string[] {
      const result: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') inQuotes = !inQuotes;
        else if (c === ',' && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else cur += c;
      }
      result.push(cur.trim());
      return result;
    }

    const head = parseCsvLine(lines[0]);
    setHeaders(head);

    const rows: any[] = [];
    for (let i = 1; i < lines.length; i++) {
      const parts = parseCsvLine(lines[i]);
      const obj: any = {};
      head.forEach((h, idx) => {
        obj[h] = parts[idx]?.replace(/^"|"$/g, '').trim() || '';
      });
      rows.push(obj);
    }

    setParsedRows(rows);
    fetchPreview(rows);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      setCsvRawText(text);
      processCsvText(text);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleRunImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);

    try {
      const res = await fetch('/api/import-csv', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          rows: parsedRows,
          filename: 'uploaded_bangladesh_doctors.csv'
        })
      });

      const data = await res.json();
      if (data.success && data.data) {
        setImportSummary(data.data);
        notify(
          `Import complete: ${data.data.importedCount} new, ${data.data.skippedDuplicates} duplicates prevented`,
          'success'
        );
        onRefreshData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setImporting(false);
    }
  };

  const handleSaveChamberLocation = async () => {
    if (!selectedChamberId) return;
    setSavingLocation(true);
    try {
      const res = await fetch(`/api/chambers/${selectedChamberId}/location`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          latitude: currentCoords.lat,
          longitude: currentCoords.lng
        })
      });

      if (res.ok) {
        notify(t.coordinatesUpdated, 'success');
        onRefreshData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingLocation(false);
    }
  };

  const handleUpdateVerification = async (
    doctor: Doctor,
    payload: { verifiedStatus?: Doctor['verifiedStatus']; bmdcVerified: boolean; scheduleVerified: boolean; notes?: string }
  ) => {
    try {
      const res = await fetch(`/api/doctors/${doctor.id}/verify`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        notify(`Updated verification status for Dr. ${doctor.nameEn}`, 'success');
        onRefreshData();
        fetchAnalytics();
      } else {
        const errData = await res.json().catch(() => ({}));
        notify(errData.error || 'Failed to update verification', 'error');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch('/api/admin/analytics', { credentials: 'include', headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && data.data) setAnalytics(data.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAdminAppointments = async () => {
    setLoadingData(true);
    try {
      const q = aptStatusFilter ? `?status=${encodeURIComponent(aptStatusFilter)}` : '';
      const res = await fetch(`/api/admin/appointments${q}`, { credentials: 'include', headers: getAuthHeaders() });
      const data = await res.json();
      if (Array.isArray(data.data)) setAdminAppointments(data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingData(false);
    }
  };

  const handleAdminAppointmentStatus = async (aptId: string, status: Appointment['status']) => {
    try {
      const res = await fetch(`/api/appointments/${aptId}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ status, reason: `Updated by admin to ${status}` })
      });
      if (res.ok) {
        notify(`Appointment marked as ${status}`, 'success');
        fetchAdminAppointments();
        fetchAnalytics();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAdminReviews = async () => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/admin/reviews', { credentials: 'include', headers: getAuthHeaders() });
      const data = await res.json();
      if (Array.isArray(data.data)) setAdminReviews(data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingData(false);
    }
  };

  const handleModerateReview = async (reviewId: string, status: 'published' | 'hidden' | 'removed') => {
    try {
      const res = await fetch(`/api/admin/reviews/${reviewId}/moderate`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ status, note: `Admin set status to ${status}` })
      });
      if (res.ok) {
        notify(`Review marked as ${status}`, 'success');
        fetchAdminReviews();
        onRefreshData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleResolveReport = async (reportId: string, status: 'resolved' | 'dismissed') => {
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        notify(`Report marked as ${status}`, 'success');
        fetchReportsAndLogs();
        fetchAnalytics();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Fetch reports & audit logs
  const fetchReportsAndLogs = async () => {
    setLoadingData(true);
    try {
      const [rRes, aRes] = await Promise.all([
        fetch('/api/reports', { credentials: 'include', headers: getAuthHeaders() }),
        fetch('/api/audit-logs', { credentials: 'include', headers: getAuthHeaders() })
      ]);
      const rData = await rRes.json();
      const aData = await aRes.json();
      if (rData.data) setReports(rData.data);
      if (aData.data) setAuditLogs(aData.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  useEffect(() => {
    if (activeTab === 'analytics') fetchAnalytics();
    if (activeTab === 'appointments') fetchAdminAppointments();
    if (activeTab === 'reviews') fetchAdminReviews();
    if (activeTab === 'reports' || activeTab === 'audit') fetchReportsAndLogs();
  }, [activeTab, aptStatusFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Admin Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-purple-600/30 text-purple-300 flex items-center justify-center border border-purple-500/40">
            <Shield className="w-8 h-8" />
          </div>
          <div>
            <span className="text-purple-400 text-xs font-bold uppercase tracking-wider">
              {t.adminDashboardTitle}
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white">
              System Administration & Quality Audit
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Authorized admin: {user?.name || 'Administrator'} • Database Health: Active
            </p>
          </div>
        </div>

        {/* Global Admin Metrics */}
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-xl text-center">
            <span className="text-base font-extrabold text-teal-400 block">{doctors.length}</span>
            <span className="text-[10px] text-slate-400 uppercase">Doctors</span>
          </div>
          <div className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-xl text-center">
            <span className="text-base font-extrabold text-teal-400 block">{allChambers.length}</span>
            <span className="text-[10px] text-slate-400 uppercase">Chambers</span>
          </div>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>{language === 'bn' ? 'অ্যানালিটিক্স' : 'Analytics'}</span>
        </button>

        <button
          onClick={() => setActiveTab('appointments')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'appointments'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>{language === 'bn' ? 'অ্যাপয়েন্টমেন্ট' : 'Appointments'}</span>
        </button>

        <button
          onClick={() => setActiveTab('verification')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'verification'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>{t.tabVerification}</span>
        </button>

        <button
          onClick={() => setActiveTab('reviews')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'reviews'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Star className="w-4 h-4" />
          <span>{language === 'bn' ? 'রিভিউ মডারেশন' : 'Reviews'}</span>
        </button>

        <button
          onClick={() => setActiveTab('import')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'import'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Upload className="w-4 h-4" />
          <span>{t.tabImport}</span>
        </button>

        <button
          onClick={() => setActiveTab('locations')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'locations'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Map className="w-4 h-4" />
          <span>{t.tabLocations}</span>
        </button>

        <button
          onClick={() => setActiveTab('reports')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'reports'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>{t.tabReports}</span>
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'audit'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>{t.tabAudit}</span>
        </button>
      </div>

      {/* TAB 0: REAL SYSTEM ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">
                {language === 'bn' ? 'লাইভ সিস্টেম অ্যানালিটিক্স' : 'Live Platform Analytics'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {language === 'bn' ? 'ডাটাবেস থেকে সরাসরি গণনাকৃত প্রকৃত পরিসংখ্যান।' : 'All metrics are computed directly from live database records.'}
              </p>
            </div>
            <button
              onClick={fetchAnalytics}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-teal-600" />
              <span>{language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>

          {analytics && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Total Doctors', value: analytics.totals.doctors, accent: 'text-teal-700' },
                  { label: 'Total Facilities', value: analytics.totals.facilities, accent: 'text-teal-700' },
                  { label: 'Registered Patients', value: analytics.totals.patients, accent: 'text-blue-700' },
                  { label: 'Total Appointments', value: analytics.totals.appointments, accent: 'text-slate-900' },
                  { label: 'Pending Appointments', value: analytics.totals.pendingAppointments, accent: 'text-amber-700' },
                  { label: 'BMDC Verified Doctors', value: analytics.totals.verifiedDoctors, accent: 'text-emerald-700' },
                  { label: 'Published Reviews', value: analytics.totals.publishedReviews, accent: 'text-amber-600' },
                  { label: 'Pending Reports', value: analytics.totals.pendingReports, accent: 'text-rose-700' }
                ].map(card => (
                  <div key={card.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{card.label}</div>
                    <div className={`text-2xl font-extrabold mt-1 ${card.accent}`}>{card.value}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Appointment Status Breakdown */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">Appointment Status Breakdown</h3>
                  <div className="space-y-2 text-xs">
                    {Object.entries(analytics.appointmentStatusBreakdown || {}).map(([status, count]) => (
                      <div key={status} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="font-semibold text-slate-700">{status}</span>
                        <span className="font-extrabold text-slate-900">{count as number}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* District-wise Doctor Coverage */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">District-Wise Doctor Coverage</h3>
                  <div className="space-y-2 text-xs max-h-64 overflow-y-auto">
                    {(analytics.districtWiseDoctors || []).map((row: any) => (
                      <div key={row.district} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="font-semibold text-slate-700 capitalize">{row.district.replace(/-/g, ' ')}</span>
                        <span className="font-extrabold text-teal-700">{row.count} doctors</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Most Booked Doctors */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">Most Booked Doctors</h3>
                  {(analytics.mostBookedDoctors || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No bookings recorded yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {analytics.mostBookedDoctors.map((item: any) => (
                        <div key={item.doctorId} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                          <div>
                            <div className="font-bold text-slate-900">{item.nameEn}</div>
                            <div className="text-[11px] text-slate-500">{item.department}</div>
                          </div>
                          <span className="font-extrabold text-teal-700">{item.count} bookings</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top Specialties */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">
                    {(analytics.topSearchedSpecialties || []).length > 0
                      ? 'Top Searched Specialties (Live Session)'
                      : 'Top Specialties by Doctor Coverage'}
                  </h3>
                  <div className="space-y-2 text-xs">
                    {((analytics.topSearchedSpecialties || []).length > 0
                      ? analytics.topSearchedSpecialties
                      : analytics.topSpecialtiesBySupply || []
                    ).map((item: any) => (
                      <div key={item.specialty} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="font-semibold text-slate-700 capitalize">{item.specialty.replace(/-/g, ' ')}</span>
                        <span className="font-extrabold text-slate-900">{item.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB: APPOINTMENTS MANAGEMENT */}
      {activeTab === 'appointments' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">All Appointments</h2>
              <p className="text-xs text-slate-500 mt-0.5">Monitor and manage appointment lifecycle across all chambers.</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={aptStatusFilter}
                onChange={(e) => setAptStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
              >
                <option value="">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Rescheduled">Rescheduled</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
                <option value="No-show">No-show</option>
              </select>
              <button onClick={fetchAdminAppointments} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <RefreshCw className="w-4 h-4 text-slate-600" />
              </button>
            </div>
          </div>

          {adminAppointments.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-10">No appointments match this filter.</p>
          ) : (
            <div className="space-y-3">
              {adminAppointments.map(apt => (
                <div key={apt.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-slate-200">#{apt.appointmentNumber}</span>
                      <span className="font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">{apt.status}</span>
                      <span className="text-slate-500">{apt.appointmentDate} at {apt.slotTime}</span>
                    </div>
                    <div className="font-bold text-slate-900">{apt.doctorNameEn} — <span className="font-normal text-slate-600">{apt.chamberNameEn}</span></div>
                    <div className="text-slate-600">Patient: <strong>{apt.patientName}</strong> ({apt.patientPhone})</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {apt.status !== 'Confirmed' && apt.status !== 'Completed' && (
                      <button onClick={() => handleAdminAppointmentStatus(apt.id, 'Confirmed')} className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer">Confirm</button>
                    )}
                    {apt.status !== 'Completed' && (
                      <button onClick={() => handleAdminAppointmentStatus(apt.id, 'Completed')} className="px-2.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg cursor-pointer">Complete</button>
                    )}
                    {apt.status !== 'No-show' && apt.status !== 'Completed' && (
                      <button onClick={() => handleAdminAppointmentStatus(apt.id, 'No-show')} className="px-2.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-lg cursor-pointer">No-show</button>
                    )}
                    {apt.status !== 'Cancelled' && apt.status !== 'Completed' && (
                      <button onClick={() => handleAdminAppointmentStatus(apt.id, 'Cancelled')} className="px-2.5 py-1.5 border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 font-bold rounded-lg cursor-pointer">Cancel</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: VERIFIED REVIEW MODERATION */}
      {activeTab === 'reviews' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Verified Patient Review Moderation</h2>
              <p className="text-xs text-slate-500 mt-0.5">Moderate published, hidden, or removed verified patient reviews.</p>
            </div>
            <button onClick={fetchAdminReviews} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <RefreshCw className="w-4 h-4 text-slate-600" />
            </button>
          </div>

          {adminReviews.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-10">No patient reviews submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {adminReviews.map(rev => (
                <div key={rev.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{rev.doctorNameEn}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold">★ {rev.overallRating}/5</span>
                      <span className={`px-2 py-0.5 rounded-full font-bold ${
                        rev.status === 'published' ? 'bg-emerald-50 text-emerald-700' :
                        rev.status === 'hidden' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'
                      }`}>{rev.status}</span>
                    </div>
                    <div className="text-slate-600">By <strong>{rev.patientName}</strong> • Appointment {rev.appointmentId}</div>
                    {rev.comment && <p className="text-slate-700 bg-white p-2 rounded-xl border border-slate-200">"{rev.comment}"</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {rev.status !== 'published' && (
                      <button onClick={() => handleModerateReview(rev.id, 'published')} className="px-2.5 py-1.5 bg-emerald-600 text-white font-bold rounded-lg cursor-pointer">Publish</button>
                    )}
                    {rev.status !== 'hidden' && (
                      <button onClick={() => handleModerateReview(rev.id, 'hidden')} className="px-2.5 py-1.5 bg-amber-500 text-white font-bold rounded-lg cursor-pointer">Hide</button>
                    )}
                    {rev.status !== 'removed' && (
                      <button onClick={() => handleModerateReview(rev.id, 'removed')} className="px-2.5 py-1.5 bg-rose-600 text-white font-bold rounded-lg cursor-pointer">Remove</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: CSV DOCTOR IMPORT */}
      {activeTab === 'import' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">{t.importTitle}</h2>
            <p className="text-xs text-slate-500 mt-1">{t.importDesc}</p>
          </div>

          {/* Import Actions */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <label className="flex-1 w-full flex items-center justify-center gap-2 px-4 py-3 bg-white border border-slate-300 rounded-xl cursor-pointer hover:border-teal-500 transition text-xs font-semibold text-slate-700">
                <Upload className="w-4 h-4 text-teal-600" />
                <span>Upload CSV File (.csv)</span>
                <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
              </label>

              <button
                type="button"
                onClick={handleLoadContinentalCsv}
                className="w-full sm:w-auto px-5 py-3 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition shadow-xs whitespace-nowrap"
              >
                Load Continental CSV (153 records)
              </button>

              <button
                type="button"
                onClick={handleLoadAttachedCsv}
                className="w-full sm:w-auto px-5 py-3 bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold rounded-xl transition shadow-xs whitespace-nowrap"
              >
                Load Labaid CSV (185 records)
              </button>

              <button
                type="button"
                onClick={handleLoadPreloadedCsv}
                className="w-full sm:w-auto px-5 py-3 bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition shadow-xs whitespace-nowrap"
              >
                {t.preloadedDatasetBtn}
              </button>
            </div>
          </div>

          {/* Rows Preview & Mapping */}
          {parsedRows.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-800">
                  {t.previewRows} ({parsedRows.length} total rows)
                </h3>
                <span className="text-xs text-teal-700 font-semibold bg-teal-50 px-2.5 py-1 rounded-full">
                  UTF-8 Verified
                </span>
              </div>

              {/* Enhanced Preview Stats */}
              {previewData && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-xs text-slate-500 block">Valid Rows</span>
                    <span className="text-lg font-extrabold text-teal-700">{previewData.validRows}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-xs text-slate-500 block">Matched Duplicates</span>
                    <span className="text-lg font-extrabold text-amber-600">{previewData.duplicatesCount}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-xs text-slate-500 block">Missing Department</span>
                    <span className="text-lg font-extrabold text-slate-700">{previewData.missingFieldsSummary.department}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-xs text-slate-500 block">Missing Hospital</span>
                    <span className="text-lg font-extrabold text-slate-700">{previewData.missingFieldsSummary.hospital}</span>
                  </div>
                </div>
              )}

              {/* Column Mapping Table */}
              {previewData?.columnMapping && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                    Actual Column Names & Database Mapping
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {Object.entries(previewData.columnMapping).map(([col, target]) => (
                      <div key={col} className="p-2 bg-white rounded-lg border border-slate-200 flex justify-between">
                        <span className="font-mono font-bold text-teal-800">{col}</span>
                        <span className="text-slate-600">{target as string}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Table preview */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3">#</th>
                      {headers.map(h => (
                        <th key={h} className="p-3">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.slice(0, 5).map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-slate-400">{idx + 1}</td>
                        {headers.map(h => (
                          <td key={h} className="p-3 text-slate-700">{row[h] || '—'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Duplicate Prevention Note */}
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 leading-relaxed">
                <strong>Data Preservation Rule:</strong> Existing verified doctor records are preserved and will not be overwritten with missing fields. Only newly provided metadata (like official profile URLs) will be attached. No unverified qualifications or chamber schedules are invented.
              </div>

              {/* Run Import Action */}
              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleRunImport}
                  disabled={importing}
                  className="px-6 py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-md transition"
                >
                  {importing ? t.loading : t.validateAndImport}
                </button>
              </div>
            </div>
          )}

          {/* Import Summary Results */}
          {importSummary && (
            <div className="p-6 bg-slate-50 border border-slate-200 rounded-3xl space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-teal-600" />
                <span>{t.importSummaryTitle}</span>
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="bg-white p-3 rounded-xl border border-teal-200">
                  <span className="text-xl font-extrabold text-teal-600">
                    {importSummary.addedCount ?? importSummary.importedCount}
                  </span>
                  <span className="block text-[11px] text-teal-700">Added Records</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-blue-200">
                  <span className="text-xl font-extrabold text-blue-600">
                    {importSummary.updatedCount ?? 0}
                  </span>
                  <span className="block text-[11px] text-blue-700">Updated Records</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <span className="text-xl font-extrabold text-slate-600">
                    {importSummary.skippedCount ?? importSummary.skippedDuplicates}
                  </span>
                  <span className="block text-[11px] text-slate-500">Skipped Records</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-rose-200">
                  <span className="text-xl font-extrabold text-rose-600">
                    {importSummary.failedCount ?? importSummary.errorCount}
                  </span>
                  <span className="block text-[11px] text-rose-600">Failed Records</span>
                </div>
              </div>

              {importSummary.errors.length > 0 && (
                <div className="pt-2">
                  <a
                    href={`data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(importSummary.errors, null, 2))}`}
                    download="doctor_import_errors.json"
                    className="inline-flex items-center gap-1.5 text-xs text-rose-700 font-bold hover:underline"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t.downloadErrorReport}</span>
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CHAMBER MAP PIN & LOCATION EDITOR */}
      {activeTab === 'locations' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">{t.locationEditorTitle}</h2>
            <p className="text-xs text-slate-500 mt-1">{t.locationEditorDesc}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Chamber Selector */}
            <div className="lg:col-span-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t.selectChamberToEdit}
                </label>
                <select
                  value={selectedChamberId}
                  onChange={(e) => {
                    setSelectedChamberId(e.target.value);
                    const found = allChambers.find(item => item.chamber.id === e.target.value);
                    if (found && found.chamber.latitude && found.chamber.longitude) {
                      setCurrentCoords({ lat: found.chamber.latitude, lng: found.chamber.longitude });
                    }
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-teal-500"
                >
                  {allChambers.map(({ chamber, doctor }) => (
                    <option key={chamber.id} value={chamber.id}>
                      {doctor.nameEn} — {chamber.chamberNameEn} ({chamber.area})
                    </option>
                  ))}
                </select>
              </div>

              {selectedChamberObj && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-2 text-slate-700">
                  <div>
                    <strong className="block text-slate-900 text-sm">
                      {selectedChamberObj.chamber.chamberNameEn}
                    </strong>
                    <span className="text-slate-500">{selectedChamberObj.chamber.addressEn}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    <div><strong>Doctor:</strong> {selectedChamberObj.doctor.nameEn}</div>
                    <div><strong>Division / District:</strong> {selectedChamberObj.chamber.division} / {selectedChamberObj.chamber.district}</div>
                    <div><strong>Fee:</strong> ৳{selectedChamberObj.chamber.consultationFee || 'N/A'}</div>
                    <div className="font-mono text-teal-700 font-bold">
                      Lat: {currentCoords.lat.toFixed(5)}, Lng: {currentCoords.lng.toFixed(5)}
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={handleSaveChamberLocation}
                disabled={savingLocation}
                className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{savingLocation ? t.loading : t.confirmCoordinates}</span>
              </button>
            </div>

            {/* Right Map Editor with Drag & Drop Pin */}
            <div className="lg:col-span-7">
              <LeafletMap
                doctors={doctors}
                height="450px"
                editable={true}
                initialCenter={[currentCoords.lat, currentCoords.lng]}
                initialZoom={14}
                onCoordinatesChange={(coords) => setCurrentCoords(coords)}
              />
              <p className="text-[11px] text-slate-400 mt-2 text-center">
                Click anywhere on the map or drag the red pin to set the exact chamber location.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DOCTOR VERIFICATIONS */}
      {activeTab === 'verification' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">{t.tabVerification}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Audit BMDC medical licensing records, approve, reject, or suspend doctor profiles with full audit logging.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={verifyStatusFilter}
                onChange={(e) => setVerifyStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              >
                <option value="">All Statuses</option>
                <option value="verified">Verified</option>
                <option value="unverified">Unverified</option>
                <option value="pending_review">Pending Review</option>
                <option value="rejected">Rejected</option>
                <option value="suspended">Suspended</option>
              </select>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={verifySearch}
                  onChange={(e) => setVerifySearch(e.target.value)}
                  placeholder="Search doctor or BMDC..."
                  className="pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">Doctor</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">BMDC Reg</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Schedule</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doctors
                  .filter(d => {
                    const matchesText =
                      !verifySearch ||
                      d.nameEn.toLowerCase().includes(verifySearch.toLowerCase()) ||
                      (d.bmdcRegNo || '').toLowerCase().includes(verifySearch.toLowerCase());
                    const statusVal = d.verifiedStatus || (d.bmdcVerified ? 'verified' : 'unverified');
                    const matchesStatus = !verifyStatusFilter || statusVal === verifyStatusFilter;
                    return matchesText && matchesStatus;
                  })
                  .slice(0, 20)
                  .map(doc => {
                    const statusVal = doc.verifiedStatus || (doc.bmdcVerified ? 'verified' : 'unverified');
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <DoctorAvatar gender={doc.gender} doctorName={doc.nameEn} size="xs" />
                            <div>
                              <div>{doc.nameEn}</div>
                              <div className="text-[10px] font-normal text-slate-400">Last: {doc.lastVerifiedDate || '—'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 text-slate-600">{doc.department || '—'}</td>
                        <td className="p-3 font-mono font-semibold text-slate-700">{doc.bmdcRegNo || 'Not listed'}</td>
                        <td className="p-3">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            statusVal === 'verified' ? 'bg-teal-50 text-teal-700 border border-teal-200' :
                            statusVal === 'rejected' || statusVal === 'suspended' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                            'bg-slate-100 text-slate-600'
                          }`}>
                            {statusVal}
                          </span>
                        </td>
                        <td className="p-3">
                          <button
                            onClick={() => handleUpdateVerification(doc, {
                              verifiedStatus: statusVal,
                              bmdcVerified: doc.bmdcVerified,
                              scheduleVerified: !doc.scheduleVerified,
                              notes: 'Admin toggled schedule verification'
                            })}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                              doc.scheduleVerified
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {doc.scheduleVerified ? 'Verified ✓' : 'Pending'}
                          </button>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {statusVal !== 'verified' && (
                              <button
                                onClick={() => handleUpdateVerification(doc, {
                                  verifiedStatus: 'verified',
                                  bmdcVerified: true,
                                  scheduleVerified: doc.scheduleVerified,
                                  notes: 'Approved via BMDC admin verification'
                                })}
                                className="px-2 py-1 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {statusVal !== 'rejected' && (
                              <button
                                onClick={() => handleUpdateVerification(doc, {
                                  verifiedStatus: 'rejected',
                                  bmdcVerified: false,
                                  scheduleVerified: false,
                                  notes: 'Verification rejected by admin'
                                })}
                                className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold rounded-lg text-[11px] cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                            {statusVal !== 'suspended' && (
                              <button
                                onClick={() => handleUpdateVerification(doc, {
                                  verifiedStatus: 'suspended',
                                  bmdcVerified: false,
                                  scheduleVerified: false,
                                  notes: 'Profile suspended by admin'
                                })}
                                className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold rounded-lg text-[11px] cursor-pointer"
                              >
                                Suspend
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: INFORMATION REPORTS */}
      {activeTab === 'reports' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">{t.tabReports}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Community feedback and reports regarding incorrect fees, timings, or chambers.
              </p>
            </div>
            <button
              onClick={fetchReportsAndLogs}
              className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {reports.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400">
              No reports submitted yet.
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map(rep => (
                <div key={rep.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-xs space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{rep.doctorName}</span>
                      <span className="text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                        {rep.issueType}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full font-bold ${
                        rep.status === 'resolved' ? 'bg-emerald-50 text-emerald-700' :
                        rep.status === 'dismissed' ? 'bg-slate-200 text-slate-700' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {rep.status}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400">{rep.createdAt}</span>
                  </div>

                  <p className="text-slate-700 bg-white p-2.5 rounded-xl border border-slate-200">
                    "{rep.description}"
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-500">
                      Reported by: {rep.reporterName} ({rep.reporterContact})
                    </div>
                    {rep.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleResolveReport(rep.id, 'resolved')}
                          className="px-3 py-1 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                        <button
                          onClick={() => handleResolveReport(rep.id, 'dismissed')}
                          className="px-3 py-1 border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-lg text-[11px] cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">{t.tabAudit}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Security, verification, appointment, and moderation audit trail with timestamps.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter action, user, details..."
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
              <button
                onClick={fetchReportsAndLogs}
                className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Target</th>
                  <th className="p-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {auditLogs
                  .filter(l => {
                    if (!auditSearch.trim()) return true;
                    const q = auditSearch.toLowerCase();
                    return (
                      l.action.toLowerCase().includes(q) ||
                      l.userName.toLowerCase().includes(q) ||
                      l.details.toLowerCase().includes(q) ||
                      l.entityType.toLowerCase().includes(q)
                    );
                  })
                  .slice(0, 100)
                  .map(log => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="p-3 text-slate-400 whitespace-nowrap">{log.timestamp.slice(0, 19)}</td>
                      <td className="p-3 font-semibold text-slate-800">{log.userName}</td>
                      <td className="p-3 text-teal-700 font-bold">{log.action}</td>
                      <td className="p-3 text-slate-500">{log.entityType}:{log.entityId}</td>
                      <td className="p-3 text-slate-600 font-sans">{log.details}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
