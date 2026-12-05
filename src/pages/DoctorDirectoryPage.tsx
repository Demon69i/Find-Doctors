import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext.tsx';
import type { Doctor, Specialty, Facility } from '../types/index.ts';
import { DoctorCard } from '../components/DoctorCard.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { SearchBarWithAutocomplete } from '../components/SearchBarWithAutocomplete.tsx';
import { BANGLADESH_DIVISIONS, BANGLADESH_DISTRICTS } from '../i18n/translations.ts';
import { resolveBestDoctorChamber } from '../utils/geoUtils.ts';
import {
  Map,
  List,
  Columns2,
  Search,
  RotateCcw,
  Navigation,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  MapPin,
  ArrowUpDown
} from 'lucide-react';

interface DoctorDirectoryPageProps {
  doctors: Doctor[];
  specialties: Specialty[];
  facilities: Facility[];
  onSelectDoctor: (doctor: Doctor) => void;
  onBookDoctor: (doctor: Doctor, chamberId?: string) => void;
}

export const DoctorDirectoryPage: React.FC<DoctorDirectoryPageProps> = ({
  doctors,
  specialties,
  facilities,
  onSelectDoctor,
  onBookDoctor
}) => {
  const {
    language,
    t,
    searchTerm,
    setSearchTerm,
    selectedSpecialty,
    setSelectedSpecialty,
    selectedDivision,
    setSelectedDivision,
    selectedDistrict,
    setSelectedDistrict,
    selectedFacility,
    setSelectedFacility,
    feeRange,
    setFeeRange,
    verifiedOnly,
    setVerifiedOnly,
    resetAllFilters,
    geo,
    requestNearMe,
    clearNearMe
  } = useApp();

  const [viewMode, setViewMode] = useState<'list' | 'map' | 'split'>('list');
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<'relevance' | 'nearest' | 'fee_asc' | 'rating_desc' | 'experience_desc' | 'earliest_available'>('relevance');
  const [availabilityFilter, setAvailabilityFilter] = useState<'' | 'today' | 'tomorrow'>('');
  const [genderFilter, setGenderFilter] = useState<'' | 'male' | 'female'>('');
  const [minExperience, setMinExperience] = useState<number>(0);
  const pageSize = 12;

  // Automatically prefer nearest sort when user enables location
  useEffect(() => {
    if (geo.status === 'success' && geo.lat !== null && geo.lng !== null && sortBy === 'relevance') {
      setSortBy('nearest');
    }
  }, [geo.status, geo.lat, geo.lng]);

  // Reset pagination whenever filters or location change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    selectedSpecialty,
    selectedDivision,
    selectedDistrict,
    selectedFacility,
    feeRange[0],
    feeRange[1],
    verifiedOnly,
    sortBy,
    availabilityFilter,
    genderFilter,
    minExperience,
    geo.status,
    geo.lat,
    geo.lng
  ]);

  const handleResetAll = () => {
    resetAllFilters();
    setSortBy(geo.status === 'success' && geo.lat !== null ? 'nearest' : 'relevance');
    setAvailabilityFilter('');
    setGenderFilter('');
    setMinExperience(0);
  };

  // All districts grouped by division for direct selection without locking behind division
  const allDistrictsGrouped = useMemo(() => {
    return BANGLADESH_DIVISIONS.map((div) => ({
      division: div,
      districts: BANGLADESH_DISTRICTS[div.id] || []
    }));
  }, []);

  const divisionDistricts = selectedDivision ? BANGLADESH_DISTRICTS[selectedDivision] || [] : [];

  // Unique workplaces for facility/workplace dropdown (matches reference site capability)
  const uniqueWorkplaces = useMemo(() => {
    const facilityNames = new Set(facilities.map((f) => f.nameEn.toLowerCase()));
    const workplaces = new Set<string>();
    for (const d of doctors) {
      const wp = (d.currentWorkplaceEn || '').trim();
      if (wp && !facilityNames.has(wp.toLowerCase())) {
        workplaces.add(wp);
      }
    }
    return Array.from(workplaces).sort().slice(0, 40);
  }, [doctors, facilities]);

  // Filter & sort doctors using consistent chamber resolver
  const filteredDoctors = useMemo(() => {
    const results = doctors.filter((doc) => {
      // Search term matching
      if (searchTerm && searchTerm.trim()) {
        const normQ = searchTerm.toLowerCase().trim().replace(/\s+/g, ' ');
        const terms = normQ.split(' ').filter((term) => term.length > 0);

        const chamberText = (doc.chambers || [])
          .map((c) =>
            [
              c.chamberNameEn,
              c.chamberNameBn,
              c.facilityNameEn,
              c.facilityNameBn,
              c.addressEn,
              c.addressBn,
              c.area,
              c.district,
              c.division,
              c.sittingTimeText,
              c.offDayText,
              c.appointmentInfo
            ]
              .filter(Boolean)
              .join(' ')
          )
          .join(' ');

        const searchableTokens = [
          doc.nameEn,
          doc.nameBn,
          doc.titleEn,
          doc.titleBn,
          doc.degreesEn,
          doc.degreesBn,
          doc.department,
          (doc.specialties || []).join(' '),
          (doc.specialtyIds || []).join(' '),
          doc.currentWorkplaceEn,
          doc.currentWorkplaceBn,
          doc.bmdcRegNo,
          chamberText
        ]
          .join(' ')
          .toLowerCase();

        if (!terms.every((term) => searchableTokens.includes(term))) {
          return false;
        }
      }

      // Specialty filter
      if (selectedSpecialty) {
        const spec = selectedSpecialty.toLowerCase();
        const matchesSpec =
          (doc.specialties || []).some((s) => s.toLowerCase() === spec) ||
          (doc.specialtyIds || []).some((s) => s.toLowerCase() === spec) ||
          (doc.department || '').toLowerCase().includes(spec);
        if (!matchesSpec) return false;
      }

      // Division filter
      if (selectedDivision) {
        const div = selectedDivision.toLowerCase();
        const matchesDiv =
          (doc.chambers || []).some((c) => (c.division || '').toLowerCase() === div) ||
          (doc.currentWorkplaceEn || '').toLowerCase().includes(div);
        if (!matchesDiv) return false;
      }

      // District filter
      if (selectedDistrict) {
        const dist = selectedDistrict.toLowerCase();
        const matchesDist =
          (doc.chambers || []).some((c) => (c.district || '').toLowerCase() === dist) ||
          (doc.currentWorkplaceEn || '').toLowerCase().includes(dist);
        if (!matchesDist) return false;
      }

      // Facility or Workplace filter
      if (selectedFacility) {
        if (selectedFacility.startsWith('work:')) {
          const workName = selectedFacility.slice(5).toLowerCase();
          const matchesWork =
            (doc.currentWorkplaceEn || '').toLowerCase().includes(workName) ||
            (doc.chambers || []).some((c) =>
              (c.chamberNameEn || '').toLowerCase().includes(workName)
            );
          if (!matchesWork) return false;
        } else {
          const fac = selectedFacility.toLowerCase();
          const matchesFac =
            (doc.chambers || []).some(
              (c) =>
                c.facilityId === selectedFacility ||
                (c.chamberNameEn || '').toLowerCase().includes(fac) ||
                (c.facilityNameEn || '').toLowerCase().includes(fac)
            ) || (doc.currentWorkplaceEn || '').toLowerCase().includes(fac);
          if (!matchesFac) return false;
        }
      }

      // Consultation Fee Range filter
      const isCustomFee = feeRange[0] > 0 || feeRange[1] < 3000;
      if (isCustomFee) {
        const matchesFee =
          !doc.chambers ||
          doc.chambers.length === 0 ||
          doc.chambers.some((c) => {
            if (c.consultationFee === null || c.consultationFee === undefined) return true;
            return c.consultationFee >= feeRange[0] && c.consultationFee <= feeRange[1];
          });
        if (!matchesFee) return false;
      }

      // Verified Only filter
      if (verifiedOnly) {
        if (!doc.bmdcVerified && doc.verifiedStatus !== 'verified') {
          return false;
        }
      }

      // Gender filter (explicit recorded gender only)
      if (genderFilter) {
        if ((doc.gender || '').toLowerCase() !== genderFilter) {
          return false;
        }
      }

      // Minimum experience filter
      if (minExperience > 0) {
        if ((doc.experienceYears || 0) < minExperience) {
          return false;
        }
      }

      // Availability Today / Tomorrow filter (Asia/Dhaka weekday)
      if (availabilityFilter === 'today' || availabilityFilter === 'tomorrow') {
        if (doc.onLeave || !doc.chambers || doc.chambers.length === 0) return false;
        const offset = availabilityFilter === 'tomorrow' ? 1 : 0;
        const targetDow = new Date(Date.now() + (6 * 3600 * 1000) + offset * 86400000).getUTCDay();
        const dayTokens: Record<number, string[]> = {
          0: ['sun', 'sunday', 'রবি'],
          1: ['mon', 'monday', 'সোম'],
          2: ['tue', 'tuesday', 'মঙ্গল'],
          3: ['wed', 'wednesday', 'বুধ'],
          4: ['thu', 'thursday', 'বৃহ'],
          5: ['fri', 'friday', 'শুক্র'],
          6: ['sat', 'saturday', 'শনি']
        };
        const matchesDow = (scheduleDay: string | number | undefined, dow: number) => {
          if (scheduleDay === undefined || scheduleDay === null) return false;
          if (typeof scheduleDay === 'number') return scheduleDay === dow;
          const lower = String(scheduleDay).trim().toLowerCase();
          if (/^[0-6]$/.test(lower)) return Number(lower) === dow;
          return (dayTokens[dow] || []).some(tok => lower === tok || lower.startsWith(tok));
        };
        const isOpen = doc.chambers.some((c) => {
          const offText = (c.offDayText || '').toLowerCase();
          if (offText && (dayTokens[targetDow] || []).some(tok => offText.includes(tok))) {
            return false;
          }
          const activeSchedules = (c.schedules || []).filter(s => s.active !== false);
          if (activeSchedules.length > 0) {
            return activeSchedules.some(s => matchesDow(s.dayOfWeek, targetDow));
          }
          return true;
        });
        if (!isOpen) return false;
      }

      return true;
    });

    // Apply selected sort order
    const hasUserLoc = geo.status === 'success' && geo.lat !== null && geo.lng !== null;
    const effectiveSort = sortBy === 'nearest' && !hasUserLoc ? 'relevance' : sortBy;

    if (effectiveSort === 'nearest' && hasUserLoc) {
      const userCoords = { lat: geo.lat!, lng: geo.lng! };
      const docsWithDist = results.map((doc) => {
        const best = resolveBestDoctorChamber(doc, facilities, userCoords, {
          division: selectedDivision,
          district: selectedDistrict,
          facility: selectedFacility.startsWith('work:') ? '' : selectedFacility
        });
        return {
          doc,
          dist: best.distanceKm !== null ? best.distanceKm : Infinity
        };
      });
      docsWithDist.sort((a, b) => a.dist - b.dist);
      return docsWithDist.map((item) => item.doc);
    }

    const sorted = [...results];
    if (effectiveSort === 'fee_asc') {
      const minFee = (d: Doctor) => {
        const fees = (d.chambers || []).map(c => c.consultationFee).filter((f): f is number => typeof f === 'number' && f > 0);
        return fees.length > 0 ? Math.min(...fees) : Number.MAX_SAFE_INTEGER;
      };
      sorted.sort((a, b) => minFee(a) - minFee(b));
    } else if (effectiveSort === 'rating_desc') {
      sorted.sort((a, b) => {
        const diff = (b.averageRating || 0) - (a.averageRating || 0);
        if (diff !== 0) return diff;
        const cDiff = (b.reviewCount || 0) - (a.reviewCount || 0);
        if (cDiff !== 0) return cDiff;
        return (b.bmdcVerified ? 1 : 0) - (a.bmdcVerified ? 1 : 0);
      });
    } else if (effectiveSort === 'experience_desc') {
      sorted.sort((a, b) => (b.experienceYears || 0) - (a.experienceYears || 0));
    } else if (effectiveSort === 'earliest_available') {
      const todayDow = new Date(Date.now() + 6 * 3600 * 1000).getUTCDay();
      const weekdayTokens: Record<number, string[]> = {
        0: ['sun', 'sunday', 'রবি'],
        1: ['mon', 'monday', 'সোম'],
        2: ['tue', 'tuesday', 'মঙ্গল'],
        3: ['wed', 'wednesday', 'বুধ'],
        4: ['thu', 'thursday', 'বৃহ'],
        5: ['fri', 'friday', 'শুক্র'],
        6: ['sat', 'saturday', 'শনি']
      };
      const matchesDow = (scheduleDay: string | number | undefined, dow: number) => {
        if (scheduleDay === undefined || scheduleDay === null) return false;
        if (typeof scheduleDay === 'number') return scheduleDay === dow;
        const lower = String(scheduleDay).trim().toLowerCase();
        if (/^[0-6]$/.test(lower)) return Number(lower) === dow;
        return (weekdayTokens[dow] || []).some(tok => lower === tok || lower.startsWith(tok));
      };
      const scoreAvailability = (d: Doctor) => {
        if (d.onLeave || !d.chambers || d.chambers.length === 0) return 99;
        for (let offset = 0; offset < 7; offset++) {
          const dow = (todayDow + offset) % 7;
          const ok = d.chambers.some(c => {
            const active = (c.schedules || []).filter(s => s.active !== false);
            return active.length > 0 ? active.some(s => matchesDow(s.dayOfWeek, dow)) : true;
          });
          if (ok) return offset;
        }
        return 99;
      };
      sorted.sort((a, b) => scoreAvailability(a) - scoreAvailability(b));
    }

    return sorted;
  }, [
    doctors,
    facilities,
    searchTerm,
    selectedSpecialty,
    selectedDivision,
    selectedDistrict,
    selectedFacility,
    feeRange,
    verifiedOnly,
    genderFilter,
    minExperience,
    availabilityFilter,
    sortBy,
    geo.status,
    geo.lat,
    geo.lng
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredDoctors.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedDoctors = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredDoctors.slice(start, start + pageSize);
  }, [filteredDoctors, safePage, pageSize]);

  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredDoctors.length);

  const toBn = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

  const hasAnyFilterActive = Boolean(
    searchTerm ||
      selectedSpecialty ||
      selectedDistrict ||
      selectedDivision ||
      selectedFacility ||
      feeRange[0] > 0 ||
      feeRange[1] < 3000 ||
      verifiedOnly ||
      availabilityFilter ||
      genderFilter ||
      minExperience > 0
  );

  const activeMapFilters = {
    division: selectedDivision,
    district: selectedDistrict,
    facility: selectedFacility.startsWith('work:') ? '' : selectedFacility
  };

  const renderEmptyState = () => (
    <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 shadow-xs space-y-3">
      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-400">
        <Search className="w-8 h-8" />
      </div>
      <h3 className="text-base font-bold text-slate-800">{t.noResultsTitle}</h3>
      <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
        {t.noResultsDesc}
      </p>
      <button
        type="button"
        onClick={handleResetAll}
        className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
      >
        {t.clearFilters}
      </button>
    </div>
  );

  const renderPagination = () =>
    totalPages > 1 ? (
      <div className="flex items-center justify-center gap-2 pt-4">
        <button
          type="button"
          onClick={() => {
            setCurrentPage((prev) => Math.max(1, prev - 1));
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          disabled={safePage === 1}
          className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 transition cursor-pointer"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-bold text-slate-700 px-3">
          {language === 'bn'
            ? `পৃষ্ঠা ${toBn(safePage)} / ${toBn(totalPages)}`
            : `Page ${safePage} of ${totalPages}`}
        </span>
        <button
          type="button"
          onClick={() => {
            setCurrentPage((prev) => Math.min(totalPages, prev + 1));
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          disabled={safePage === totalPages}
          className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 transition cursor-pointer"
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    ) : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header & View Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {t.directoryTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {filteredDoctors.length > 0 ? (
              <span>
                <strong className="text-slate-800">
                  {language === 'bn' ? toBn(filteredDoctors.length) : filteredDoctors.length}
                </strong>{' '}
                {t.resultsFound}{' '}
                <span className="text-slate-400">
                  (
                  {language === 'bn'
                    ? `${toBn(startIndex + 1)}–${toBn(endIndex)}`
                    : `${startIndex + 1}–${endIndex}`}
                  )
                </span>
                {geo.status === 'success' && geo.lat !== null && geo.lng !== null && (
                  <span className="ml-2 text-teal-700 font-semibold">
                    • {language === 'bn' ? 'নিকটবর্তী ক্রমানুসারে' : 'Sorted by nearest'}
                  </span>
                )}
              </span>
            ) : (
              <span>{t.noResultsTitle}</span>
            )}
          </p>
        </div>

        {/* Segmented List / Map / Split Switcher */}
        <div className="inline-flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              viewMode === 'list'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-4 h-4" />
            <span>{t.listView}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              viewMode === 'map'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Map className="w-4 h-4" />
            <span>{t.mapView}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              viewMode === 'split'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns2 className="w-4 h-4" />
            <span>{t.splitView}</span>
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs space-y-4">
        {/* Top Row: Autocomplete Search + Specialty */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <SearchBarWithAutocomplete
              value={searchTerm}
              onChange={setSearchTerm}
              onSearchSubmit={setSearchTerm}
              onSelectDoctor={onSelectDoctor}
              allDoctors={doctors}
              placeholder={t.searchPlaceholder}
              size="sm"
            />
          </div>

          <div>
            <select
              value={selectedSpecialty}
              onChange={(e) => {
                setSelectedSpecialty(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
            >
              <option value="">{t.allSpecialties}</option>
              {specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {language === 'bn' ? s.nameBn : s.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4-Column Filters: Division, District, Facility/Branch, Consultation Fee */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          {/* Division */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              {language === 'bn' ? 'বিভাগ' : 'Division'}
            </label>
            <select
              value={selectedDivision}
              onChange={(e) => {
                setSelectedDivision(e.target.value);
                setSelectedDistrict('');
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
            >
              <option value="">{t.allDivisions}</option>
              {BANGLADESH_DIVISIONS.map((div) => (
                <option key={div.id} value={div.id}>
                  {language === 'bn' ? div.nameBn : div.nameEn}
                </option>
              ))}
            </select>
          </div>

          {/* District (Usable directly without requiring division first) */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              {language === 'bn' ? 'জেলা' : 'District'}
            </label>
            <select
              value={selectedDistrict}
              onChange={(e) => {
                const distId = e.target.value;
                setSelectedDistrict(distId);
                if (distId) {
                  for (const group of allDistrictsGrouped) {
                    if (group.districts.some((d) => d.id === distId)) {
                      setSelectedDivision(group.division.id);
                      break;
                    }
                  }
                }
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
            >
              <option value="">{t.allDistricts}</option>
              {selectedDivision
                ? divisionDistricts.map((dist) => (
                    <option key={dist.id} value={dist.id}>
                      {language === 'bn' ? dist.nameBn : dist.nameEn}
                    </option>
                  ))
                : allDistrictsGrouped.map((group) => (
                    <optgroup
                      key={group.division.id}
                      label={
                        language === 'bn'
                          ? `${group.division.nameBn} বিভাগ`
                          : `${group.division.nameEn} Division`
                      }
                    >
                      {group.districts.map((dist) => (
                        <option key={dist.id} value={dist.id}>
                          {language === 'bn' ? dist.nameBn : dist.nameEn}
                        </option>
                      ))}
                    </optgroup>
                  ))}
            </select>
          </div>

          {/* Facility / Branch */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              {language === 'bn' ? 'হাসপাতাল / শাখা' : 'Facility / Branch'}
            </label>
            <select
              value={selectedFacility}
              onChange={(e) => {
                setSelectedFacility(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
            >
              <option value="">{t.allHospitals}</option>
              {facilities.length > 0 && (
                <optgroup label={language === 'bn' ? 'হাসপাতাল ও সেন্টার' : 'Hospitals & Centers'}>
                  {facilities.map((fac) => (
                    <option key={fac.id} value={fac.id}>
                      {language === 'bn' ? fac.nameBn : fac.nameEn}
                    </option>
                  ))}
                </optgroup>
              )}
              {uniqueWorkplaces.length > 0 && (
                <optgroup label={language === 'bn' ? 'কর্মস্থল' : 'Workplaces'}>
                  {uniqueWorkplaces.map((wp) => (
                    <option key={`work:${wp}`} value={`work:${wp}`}>
                      {wp}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {/* Fee Range */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              {t.feeRange}
            </label>
            <select
              value={
                feeRange[1] === 1000
                  ? 'under1000'
                  : feeRange[0] === 1000 && feeRange[1] === 1500
                  ? '1000to1500'
                  : feeRange[0] === 1500
                  ? 'above1500'
                  : 'any'
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'under1000') setFeeRange([0, 1000]);
                else if (val === '1000to1500') setFeeRange([1000, 1500]);
                else if (val === 'above1500') setFeeRange([1500, 5000]);
                else setFeeRange([0, 3000]);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
            >
              <option value="any">{t.anyFee}</option>
              <option value="under1000">{t.under1000}</option>
              <option value="1000to1500">{t.fee1000to1500}</option>
              <option value="above1500">{t.above1500}</option>
            </select>
          </div>
        </div>

        {/* Advanced Row: Availability, Gender, Experience & Sort By */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Availability Today / Tomorrow */}
            <button
              type="button"
              onClick={() => setAvailabilityFilter(prev => prev === 'today' ? '' : 'today')}
              className={`px-3 py-1.5 rounded-xl font-semibold border transition cursor-pointer ${
                availabilityFilter === 'today'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
              }`}
            >
              {language === 'bn' ? 'আজ উপলব্ধ' : 'Available Today'}
            </button>
            <button
              type="button"
              onClick={() => setAvailabilityFilter(prev => prev === 'tomorrow' ? '' : 'tomorrow')}
              className={`px-3 py-1.5 rounded-xl font-semibold border transition cursor-pointer ${
                availabilityFilter === 'tomorrow'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
              }`}
            >
              {language === 'bn' ? 'আগামীকাল উপলব্ধ' : 'Available Tomorrow'}
            </button>

            {/* Gender filter (recorded values only) */}
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value as '' | 'male' | 'female')}
              aria-label={language === 'bn' ? 'লিঙ্গ ফিল্টার' : 'Filter by gender'}
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
            >
              <option value="">{language === 'bn' ? 'সব ডাক্তার (লিঙ্গ)' : 'Any Gender'}</option>
              <option value="male">{language === 'bn' ? 'পুরুষ ডাক্তার' : 'Male Doctor'}</option>
              <option value="female">{language === 'bn' ? 'মহিলা ডাক্তার' : 'Female Doctor'}</option>
            </select>

            {/* Min Experience filter */}
            <select
              value={minExperience}
              onChange={(e) => setMinExperience(Number(e.target.value))}
              aria-label={language === 'bn' ? 'ন্যূনতম অভিজ্ঞতা' : 'Minimum experience'}
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
            >
              <option value={0}>{language === 'bn' ? 'যেকোনো অভিজ্ঞতা' : 'Any Experience'}</option>
              <option value={5}>{language === 'bn' ? '৫+ বছর অভিজ্ঞতা' : '5+ Years Exp'}</option>
              <option value={10}>{language === 'bn' ? '১০+ বছর অভিজ্ঞতা' : '10+ Years Exp'}</option>
              <option value={15}>{language === 'bn' ? '১৫+ বছর অভিজ্ঞতা' : '15+ Years Exp'}</option>
            </select>
          </div>

          {/* Sort By selector */}
          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <label htmlFor="doctor-sort-select" className="text-[11px] font-semibold text-slate-500">
              {language === 'bn' ? 'সাজান:' : 'Sort:'}
            </label>
            <select
              id="doctor-sort-select"
              value={sortBy}
              onChange={(e) => {
                const val = e.target.value as typeof sortBy;
                setSortBy(val);
                if (val === 'nearest' && geo.status !== 'success') {
                  requestNearMe();
                }
              }}
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
            >
              <option value="relevance">{language === 'bn' ? 'প্রাসঙ্গিকতা' : 'Relevance'}</option>
              <option value="nearest">{language === 'bn' ? 'নিকটবর্তী ডাক্তার' : 'Nearest First'}</option>
              <option value="fee_asc">{language === 'bn' ? 'সর্বনিম্ন ফি' : 'Lowest Fee'}</option>
              <option value="rating_desc">{language === 'bn' ? 'সর্বোচ্চ রেটিং' : 'Highest Rated'}</option>
              <option value="experience_desc">{language === 'bn' ? 'সর্বাধিক অভিজ্ঞতা' : 'Most Experienced'}</option>
              <option value="earliest_available">{language === 'bn' ? 'দ্রুততম উপলব্ধ' : 'Earliest Available'}</option>
            </select>
          </div>
        </div>

        {/* Bottom Controls: Verified Only, Near Me, Reset Filters */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => {
                  setVerifiedOnly(e.target.checked);
                  setCurrentPage(1);
                }}
                className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500 cursor-pointer"
              />
              <span>{t.verifiedOnly}</span>
            </label>

            {geo.status === 'success' && geo.lat !== null && geo.lng !== null ? (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl text-xs font-semibold">
                <Navigation className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {geo.source === 'gps'
                    ? language === 'bn'
                      ? 'আমার অবস্থান (GPS)'
                      : 'Doctors Near Me (GPS)'
                    : language === 'bn'
                    ? 'শুরুর স্থান (ম্যানুয়াল)'
                    : 'Starting Point (Manual)'}
                </span>
                <button
                  type="button"
                  onClick={clearNearMe}
                  className="text-blue-500 hover:text-blue-800 font-bold ml-1 cursor-pointer"
                  title={t.clearStartingPoint}
                  aria-label={t.clearStartingPoint}
                >
                  ✕
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSortBy('nearest');
                  requestNearMe();
                }}
                disabled={geo.status === 'loading'}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 rounded-xl transition font-medium cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {geo.status === 'loading'
                    ? language === 'bn'
                      ? 'অবস্থান খোঁজা হচ্ছে...'
                      : 'Locating...'
                    : t.nearMeButton}
                </span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleResetAll}
            className="flex items-center gap-1 text-slate-500 hover:text-teal-700 font-medium transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.resetFilters}</span>
          </button>
        </div>

        {/* Non-obstructive Geolocation Error Banner with Retry & Manual Map Selection */}
        {geo.errorMessage && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{geo.errorMessage}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={requestNearMe}
                className="px-2.5 py-1 bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-bold rounded-lg text-[11px] transition cursor-pointer"
              >
                {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
              </button>
              {viewMode === 'list' && (
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg text-[11px] transition inline-flex items-center gap-1 cursor-pointer"
                >
                  <MapPin className="w-3 h-3" />
                  <span>{language === 'bn' ? 'ম্যাপে বেছে নিন' : 'Pick on Map'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active Filter Chips */}
        {hasAnyFilterActive && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 text-[11px] font-medium mr-1">
              {language === 'bn' ? 'সক্রিয় ফিল্টার:' : 'Active filters:'}
            </span>

            {searchTerm && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-medium">
                <span>"{searchTerm}"</span>
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}

            {selectedSpecialty && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 font-medium">
                <span>
                  {specialties.find((s) => s.id === selectedSpecialty)?.[
                    language === 'bn' ? 'nameBn' : 'nameEn'
                  ] || selectedSpecialty}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSpecialty('')}
                  className="text-teal-600 hover:text-teal-900 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}

            {selectedDistrict && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 font-medium">
                <span>
                  {allDistrictsGrouped
                    .flatMap((g) => g.districts)
                    .find((d) => d.id === selectedDistrict)?.[
                    language === 'bn' ? 'nameBn' : 'nameEn'
                  ] || selectedDistrict}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDistrict('')}
                  className="text-teal-600 hover:text-teal-900 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}

            {selectedDivision && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                <span>
                  {BANGLADESH_DIVISIONS.find((d) => d.id === selectedDivision)?.[
                    language === 'bn' ? 'nameBn' : 'nameEn'
                  ] || selectedDivision}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDivision('')}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}

            {selectedFacility && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                <span className="truncate max-w-[160px]">
                  {selectedFacility.startsWith('work:')
                    ? selectedFacility.slice(5)
                    : facilities.find((f) => f.id === selectedFacility)?.[
                        language === 'bn' ? 'nameBn' : 'nameEn'
                      ] || selectedFacility}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedFacility('')}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}

            {(feeRange[0] > 0 || feeRange[1] < 3000) && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                <span>
                  ৳{feeRange[0]} - ৳{feeRange[1]}
                </span>
                <button
                  type="button"
                  onClick={() => setFeeRange([0, 3000])}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}

            {verifiedOnly && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 font-medium">
                <span>{language === 'bn' ? 'যাচাইকৃত' : 'Verified'}</span>
                <button
                  type="button"
                  onClick={() => setVerifiedOnly(false)}
                  className="text-teal-600 hover:text-teal-900 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Directory Content: Map / Split / List */}
      {viewMode === 'map' ? (
        <div className="space-y-4">
          <LeafletMap
            doctors={filteredDoctors}
            facilities={facilities}
            onDoctorSelect={onSelectDoctor}
            onRequestAppointment={onBookDoctor}
            activeFilters={activeMapFilters}
            height="620px"
          />
        </div>
      ) : viewMode === 'split' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            {paginatedDoctors.length === 0 ? (
              renderEmptyState()
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {paginatedDoctors.map((doc) => (
                    <DoctorCard
                      key={doc.id}
                      doctor={doc}
                      facilities={facilities}
                      onSelect={onSelectDoctor}
                      onBook={onBookDoctor}
                    />
                  ))}
                </div>
                {renderPagination()}
              </>
            )}
          </div>
          <div className="lg:col-span-5 sticky top-20">
            <LeafletMap
              doctors={filteredDoctors}
              facilities={facilities}
              onDoctorSelect={onSelectDoctor}
              onRequestAppointment={onBookDoctor}
              activeFilters={activeMapFilters}
              height="650px"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {paginatedDoctors.length === 0 ? (
            renderEmptyState()
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {paginatedDoctors.map((doc) => (
                  <DoctorCard
                    key={doc.id}
                    doctor={doc}
                    facilities={facilities}
                    onSelect={onSelectDoctor}
                    onBook={onBookDoctor}
                  />
                ))}
              </div>
              {renderPagination()}
            </>
          )}
        </div>
      )}
    </div>
  );
};
