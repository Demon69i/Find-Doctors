import React, { useState, useMemo } from 'react';
import type { Facility, Doctor } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { BANGLADESH_DIVISIONS, BANGLADESH_DISTRICTS } from '../i18n/translations.ts';
import { 
  parseCoordinate, 
  isValidCoordinate, 
  calculateStraightLineDistanceKm, 
  formatDistanceWithLabel,
  getDirectionsUrl 
} from '../utils/geoUtils.ts';
import { 
  Building2, MapPin, Phone, Users, Navigation, 
  ArrowLeft, ExternalLink, Calendar, Search, CheckCircle2 
} from 'lucide-react';
import { DoctorAvatar } from '../components/DoctorAvatar.tsx';

interface FacilitiesPageProps {
  facilities: Facility[];
  doctors: Doctor[];
  onSelectDoctor: (doc: Doctor) => void;
  onBookDoctor: (doc: Doctor, chamberId?: string) => void;
}

export const FacilitiesPage: React.FC<FacilitiesPageProps> = ({
  facilities,
  doctors,
  onSelectDoctor,
  onBookDoctor
}) => {
  const { language, t, geo } = useApp();
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);
  const [divisionFilter, setDivisionFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const userCoords = (geo.status === 'success' && geo.lat !== null && geo.lng !== null) 
    ? { lat: geo.lat, lng: geo.lng } 
    : null;

  // Flat list of all 64 districts grouped by division for direct selection
  const allDistrictsGrouped = useMemo(() => {
    return BANGLADESH_DIVISIONS.map(div => ({
      division: div,
      districts: BANGLADESH_DISTRICTS[div.id] || []
    }));
  }, []);

  const filteredFacilities = facilities.filter(f => {
    if (divisionFilter && f.division.toLowerCase() !== divisionFilter.toLowerCase()) return false;
    if (districtFilter && f.district.toLowerCase() !== districtFilter.toLowerCase()) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = f.nameEn.toLowerCase().includes(q) || f.nameBn.includes(q);
      const matchArea = f.area.toLowerCase().includes(q) || f.addressEn.toLowerCase().includes(q);
      if (!matchName && !matchArea) return false;
    }
    return true;
  });

  // Doctors practicing in selected facility
  const doctorsInFacility = selectedFacility
    ? doctors.filter(d => d.chambers.some(c => c.facilityId === selectedFacility.id || c.chamberNameEn.includes(selectedFacility.nameEn)))
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {selectedFacility ? (
        /* Facility Detail View */
        <div className="space-y-6">
          <button
            onClick={() => setSelectedFacility(null)}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-teal-700 bg-white border border-slate-200 px-3.5 py-2 rounded-xl transition shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{language === 'bn' ? 'সকল সেন্টারের তালিকায় ফিরুন' : 'Back to Facilities Directory'}</span>
          </button>

          {/* Facility Banner & Map */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              {selectedFacility.locationVerified && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-teal-50 text-teal-700 rounded-full text-xs font-bold border border-teal-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                  <span>{language === 'bn' ? 'যাচাইকৃত মেডিকেল হাব' : 'Verified Medical Facility'}</span>
                </div>
              )}

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                {language === 'bn' ? selectedFacility.nameBn : selectedFacility.nameEn}
              </h1>

              {(selectedFacility.addressBn || selectedFacility.addressEn) && (
                <p className="text-xs text-slate-600 flex items-start gap-1.5">
                  <MapPin className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <span>{language === 'bn' ? (selectedFacility.addressBn || selectedFacility.addressEn) : (selectedFacility.addressEn || selectedFacility.addressBn)}</span>
                </p>
              )}

              <div className="flex flex-wrap gap-4 text-xs text-slate-700 pt-2">
                {selectedFacility.phone && (
                  <div className="flex items-center gap-1.5 font-bold">
                    <Phone className="w-4 h-4 text-teal-600" />
                    <a
                      href={`tel:${selectedFacility.phone.split(',')[0].trim().replace(/\s+/g, '')}`}
                      className="hover:underline text-teal-700"
                    >
                      {selectedFacility.phone}
                    </a>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-teal-600" />
                  <span>
                    <strong>{doctorsInFacility.length}</strong> {language === 'bn' ? 'জন কর্মরত ডাক্তার' : 'Doctors Available'}
                  </span>
                </div>
              </div>

              {/* Distance from user starting point */}
              {userCoords && selectedFacility.latitude && selectedFacility.longitude && (
                <div className="pt-2">
                  <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200/60 text-xs font-semibold text-teal-800 inline-flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>
                      {formatDistanceWithLabel(
                        calculateStraightLineDistanceKm(
                          userCoords.lat, 
                          userCoords.lng, 
                          selectedFacility.latitude, 
                          selectedFacility.longitude
                        ), 
                        language
                      )}
                    </span>
                  </div>
                </div>
              )}

              {/* Directions Button */}
              {selectedFacility.latitude && selectedFacility.longitude && (
                <div className="pt-2">
                  <a
                    href={getDirectionsUrl(selectedFacility.latitude, selectedFacility.longitude, userCoords)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-xs transition"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>{t.getDirections} (Google Maps)</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>
                </div>
              )}
            </div>

            {/* Map Preview */}
            <div className="lg:col-span-5 h-64 lg:h-auto min-h-[220px]">
              {selectedFacility.latitude && selectedFacility.longitude ? (
                <LeafletMap
                  doctors={doctorsInFacility}
                  height="100%"
                  initialCenter={[selectedFacility.latitude, selectedFacility.longitude]}
                  initialZoom={15}
                />
              ) : (
                <div className="w-full h-full bg-slate-100 rounded-2xl flex items-center justify-center text-xs text-slate-400">
                  {t.locationUnavailable}
                </div>
              )}
            </div>
          </div>

          {/* List of Doctors in Facility */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center justify-between">
              <span>{t.doctorsPracticing}</span>
              <span className="text-xs font-semibold bg-teal-50 text-teal-700 px-3 py-1 rounded-full">
                {doctorsInFacility.length} {language === 'bn' ? 'জন' : 'specialists'}
              </span>
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {doctorsInFacility.map(doc => {
                const chamberAtThisFacility = doc.chambers.find(
                  c => c.facilityId === selectedFacility.id || c.chamberNameEn.includes(selectedFacility.nameEn)
                );
                return (
                  <div
                    key={doc.id}
                    className="p-4 bg-white rounded-2xl border border-slate-200 hover:border-teal-300 transition shadow-2xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start gap-3 mb-2">
                        <DoctorAvatar
                          gender={doc.gender}
                          doctorName={language === 'bn' ? doc.nameBn : doc.nameEn}
                          size="md"
                        />
                        <div>
                          <h4 className="font-bold text-xs text-slate-900 hover:text-teal-700 transition">
                            {language === 'bn' ? doc.nameBn : doc.nameEn}
                          </h4>
                          <span className="text-[11px] text-teal-700 font-semibold block">
                            {doc.department}
                          </span>
                          <span className="text-[10px] text-slate-400 block truncate">
                            {language === 'bn' ? doc.titleBn : doc.titleEn}
                          </span>
                        </div>
                      </div>

                      {chamberAtThisFacility && (chamberAtThisFacility.roomNumber || chamberAtThisFacility.consultationFee || chamberAtThisFacility.sittingTimeText) && (
                        <div className="bg-slate-50 p-2 rounded-xl text-[11px] text-slate-600 mb-3 space-y-1">
                          {chamberAtThisFacility.roomNumber && (
                            <div className="flex justify-between">
                              <span>{t.roomNo}:</span>
                              <span className="font-bold text-slate-800">{chamberAtThisFacility.roomNumber}</span>
                            </div>
                          )}
                          {chamberAtThisFacility.consultationFee && (
                            <div className="flex justify-between">
                              <span>{t.consultationFee}:</span>
                              <span className="font-bold text-teal-700">৳{chamberAtThisFacility.consultationFee}</span>
                            </div>
                          )}
                          {chamberAtThisFacility.sittingTimeText && (
                            <div className="text-[11px] text-teal-800 font-medium truncate">
                              {chamberAtThisFacility.sittingTimeText}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => onSelectDoctor(doc)}
                        className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] rounded-lg transition"
                      >
                        {t.viewProfile}
                      </button>
                      <button
                        onClick={() => onBookDoctor(doc, chamberAtThisFacility?.id)}
                        className="flex-1 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] rounded-lg transition"
                      >
                        {t.requestAppointment}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Facilities Directory List */
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {t.hospitalsTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {t.facilitiesSubtitle}
            </p>
          </div>

          {/* Filters Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={language === 'bn' ? 'সেন্টারের নাম বা এলাকা দিয়ে খুঁজুন...' : 'Search facility name or location...'}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <select
                value={divisionFilter}
                onChange={(e) => {
                  setDivisionFilter(e.target.value);
                  setDistrictFilter('');
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs bg-white"
              >
                <option value="">{t.allDivisions}</option>
                {BANGLADESH_DIVISIONS.map(div => (
                  <option key={div.id} value={div.id}>
                    {language === 'bn' ? div.nameBn : div.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={districtFilter}
                onChange={(e) => {
                  const distId = e.target.value;
                  setDistrictFilter(distId);
                  if (distId) {
                    for (const group of allDistrictsGrouped) {
                      if (group.districts.some(d => d.id === distId)) {
                        setDivisionFilter(group.division.id);
                        break;
                      }
                    }
                  }
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs bg-white"
              >
                <option value="">{language === 'bn' ? 'সকল জেলা' : 'All Districts'}</option>
                {allDistrictsGrouped.map(group => (
                  <optgroup 
                    key={group.division.id} 
                    label={language === 'bn' ? `${group.division.nameBn} বিভাগ` : `${group.division.nameEn} Division`}
                  >
                    {group.districts.map(dist => (
                      <option key={dist.id} value={dist.id}>
                        {language === 'bn' ? dist.nameBn : dist.nameEn}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          {/* Facilities Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredFacilities.map(fac => {
              const fLat = parseCoordinate(fac.latitude);
              const fLng = parseCoordinate(fac.longitude);
              const hasFCoords = isValidCoordinate(fLat, fLng);
              let fDist: number | null = null;
              if (userCoords && hasFCoords) {
                fDist = calculateStraightLineDistanceKm(userCoords.lat, userCoords.lng, fLat!, fLng!);
              }

              return (
                <div
                  key={fac.id}
                  onClick={() => setSelectedFacility(fac)}
                  className="group bg-white rounded-3xl border border-slate-200 hover:border-teal-400 hover:shadow-lg transition p-5 cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[11px] font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200/60">
                        {fac.type}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-teal-600" />
                        {fac.doctorCount || 0} {language === 'bn' ? 'জন ডাক্তার' : 'Doctors'}
                      </span>
                    </div>

                    <h3 className="font-extrabold text-slate-900 text-base group-hover:text-teal-700 transition leading-snug">
                      {language === 'bn' ? fac.nameBn : fac.nameEn}
                    </h3>

                    {(fac.addressBn || fac.addressEn) && (
                      <p className="text-xs text-slate-500 mt-2 flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">
                          {language === 'bn' ? (fac.addressBn || fac.addressEn) : (fac.addressEn || fac.addressBn)}
                        </span>
                      </p>
                    )}

                    {/* Distance from user starting point */}
                    {userCoords && hasFCoords && fDist !== null && (
                      <div className="mt-2 text-xs font-semibold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200/60 flex items-center gap-1.5">
                        <Navigation className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>{formatDistanceWithLabel(fDist, language)}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-teal-700 font-bold group-hover:underline">
                      {t.viewFacilityDetail} →
                    </span>
                    {hasFCoords && (
                      <a
                        href={getDirectionsUrl(fLat!, fLng!, userCoords)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1.5 text-slate-400 hover:text-teal-700 rounded-lg hover:bg-slate-100 inline-flex items-center justify-center"
                        title={t.getDirections}
                      >
                        <Navigation className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
