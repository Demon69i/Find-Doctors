import React, { useMemo } from 'react';
import { useApp } from '../context/AppContext.tsx';
import type { Doctor, Specialty, Facility } from '../types/index.ts';
import { DoctorCard } from '../components/DoctorCard.tsx';
import { SearchBarWithAutocomplete } from '../components/SearchBarWithAutocomplete.tsx';
import { BANGLADESH_DIVISIONS, BANGLADESH_DISTRICTS } from '../i18n/translations.ts';
import {
  Search,
  Navigation,
  ArrowRight,
  Stethoscope,
  ShieldCheck,
  BadgeCheck,
  AlertCircle,
  MapPin
} from 'lucide-react';

interface HomePageProps {
  doctors: Doctor[];
  specialties: Specialty[];
  facilities?: Facility[];
  onNavigate: (page: string) => void;
  onSelectDoctor: (doctor: Doctor) => void;
  onBookDoctor: (doctor: Doctor, chamberId?: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  doctors,
  specialties,
  facilities = [],
  onNavigate,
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
    geo,
    requestNearMe,
    clearNearMe
  } = useApp();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate('doctors');
  };

  // All districts grouped by division so district can be chosen directly OR filtered by division
  const allDistrictsGrouped = useMemo(() => {
    return BANGLADESH_DIVISIONS.map((div) => ({
      division: div,
      districts: BANGLADESH_DISTRICTS[div.id] || []
    }));
  }, []);

  const divisionDistricts = selectedDivision ? BANGLADESH_DISTRICTS[selectedDivision] || [] : [];

  // Compute real doctor count per specialty from live dataset (never fabricated)
  const specialtyDoctorCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const spec of specialties) {
      const slug = (spec.id || '').toLowerCase();
      const nameEn = (spec.nameEn || '').toLowerCase();
      let count = 0;
      for (const doc of doctors) {
        const matches =
          (doc.specialties || []).some((s) => s.toLowerCase() === slug) ||
          (doc.specialtyIds || []).some((s) => s.toLowerCase() === slug) ||
          (doc.department || '').toLowerCase().includes(slug) ||
          (nameEn && (doc.department || '').toLowerCase().includes(nameEn));
        if (matches) count++;
      }
      counts[spec.id] = count > 0 ? count : spec.doctorCount || 0;
    }
    return counts;
  }, [doctors, specialties]);

  // Featured doctors: prioritize verified doctors with chambers, up to 6
  const featuredDoctors = useMemo(() => {
    const verifiedWithChambers = doctors.filter(
      (d) => (d.bmdcVerified || d.verifiedStatus === 'verified') && d.chambers && d.chambers.length > 0
    );
    const verifiedOthers = doctors.filter(
      (d) => (d.bmdcVerified || d.verifiedStatus === 'verified') && (!d.chambers || d.chambers.length === 0)
    );
    const remaining = doctors.filter((d) => !d.bmdcVerified && d.verifiedStatus !== 'verified');
    return [...verifiedWithChambers, ...verifiedOthers, ...remaining].slice(0, 6);
  }, [doctors]);

  // Bengali numeral helper
  const toBn = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

  const formatStatNumber = (n: number) => (language === 'bn' ? toBn(n) : String(n));

  return (
    <div className="space-y-12 pb-8">
      {/* 1. Hero & Elevated Search Card */}
      <section className="relative overflow-hidden bg-gradient-to-b from-teal-50/70 via-slate-50 to-white pt-10 pb-16 border-b border-slate-200/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Hero Heading */}
          <div className="text-center max-w-3xl mx-auto mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-100/70 text-teal-800 text-xs font-bold mb-4 border border-teal-200">
              <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                {language === 'bn'
                  ? 'বাংলাদেশ মেডিকেল অ্যান্ড ডেন্টাল কাউন্সিল (বিএমডিসি) যাচাইকরণ'
                  : 'BMDC Verified Healthcare Directory'}
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {t.heroTitle}
            </h1>

            <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
              {t.heroSubtitle}
            </p>
          </div>

          {/* Floating Search Box Card */}
          <div className="max-w-4xl mx-auto bg-white rounded-3xl shadow-xl border border-slate-200/90 p-4 sm:p-6 transition">
            <form onSubmit={handleSearchSubmit} className="space-y-4">
              {/* Autocomplete Search Input */}
              <SearchBarWithAutocomplete
                value={searchTerm}
                onChange={setSearchTerm}
                onSearchSubmit={() => onNavigate('doctors')}
                onSelectDoctor={onSelectDoctor}
                allDoctors={doctors}
                size="lg"
                placeholder={t.searchPlaceholder}
              />

              {/* 3-Column Filters: Specialty, Division, District */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Medical Specialty */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'bn' ? 'বিশেষজ্ঞতা / বিভাগ' : 'Medical Specialty'}
                  </label>
                  <select
                    value={selectedSpecialty}
                    onChange={(e) => setSelectedSpecialty(e.target.value)}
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

                {/* Division */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'bn' ? 'বিভাগ নির্বাচন' : 'Division'}
                  </label>
                  <select
                    value={selectedDivision}
                    onChange={(e) => {
                      setSelectedDivision(e.target.value);
                      setSelectedDistrict('');
                    }}
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
                  >
                    <option value="">{t.allDivisions}</option>
                    {BANGLADESH_DIVISIONS.map((div) => (
                      <option key={div.id} value={div.id}>
                        {language === 'bn' ? div.nameBn : div.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                {/* District (Directly usable even without picking division first) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'bn' ? 'জেলা নির্বাচন' : 'District'}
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
                    }}
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none cursor-pointer"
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
              </div>

              {/* Action Row: My Location + Search CTA */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  {geo.status === 'success' && geo.lat !== null && geo.lng !== null ? (
                    <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 px-3 py-2 rounded-xl text-xs text-blue-800">
                      <Navigation className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="font-semibold">
                        {geo.source === 'gps'
                          ? language === 'bn'
                            ? 'আমার অবস্থান সক্রিয় (GPS)'
                            : 'My Location Active (GPS)'
                          : language === 'bn'
                          ? 'শুরুর স্থান নির্ধারিত (ম্যানুয়াল)'
                          : 'Starting Point Set (Manual)'}
                      </span>
                      <button
                        type="button"
                        onClick={clearNearMe}
                        className="text-blue-500 hover:text-blue-800 text-xs font-bold ml-1 cursor-pointer"
                        title={t.clearStartingPoint}
                        aria-label={t.clearStartingPoint}
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={requestNearMe}
                      disabled={geo.status === 'loading'}
                      className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-xs font-bold rounded-xl transition w-full sm:w-auto cursor-pointer"
                    >
                      <Navigation className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>
                        {geo.status === 'loading'
                          ? language === 'bn'
                            ? 'অবস্থান খোঁজা হচ্ছে...'
                            : 'Locating...'
                          : t.nearMeButton}
                      </span>
                    </button>
                  )}

                  <span className="text-[11px] text-slate-400 hidden lg:inline">
                    {language === 'bn'
                      ? '(জিপিএস ছাড়াই এলাকা নির্বাচন সম্ভব)'
                      : '(Manual location selection supported)'}
                  </span>
                </div>

                <button
                  type="submit"
                  className="w-full sm:w-auto px-8 py-3 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-extrabold text-sm rounded-xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{t.searchButton}</span>
                </button>
              </div>

              {/* Non-obstructive Geolocation Feedback if GPS Failed */}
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
                    <button
                      type="button"
                      onClick={() => onNavigate('doctors')}
                      className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg text-[11px] transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>{language === 'bn' ? 'ম্যাপে বেছে নিন' : 'Pick on Map'}</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>

          {/* 4-Card Dynamic Real-Data Stats Strip */}
          <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
            <div className="bg-white/80 backdrop-blur p-3.5 rounded-2xl border border-slate-200/80 text-center shadow-2xs">
              <div className="text-xl font-extrabold text-teal-700">
                {formatStatNumber(doctors.length)}
              </div>
              <div className="text-xs text-slate-600 mt-0.5 font-medium">
                {language === 'bn' ? 'নিবন্ধিত বিশেষজ্ঞ ডাক্তার' : 'Listed Specialists'}
              </div>
            </div>

            <div className="bg-white/80 backdrop-blur p-3.5 rounded-2xl border border-slate-200/80 text-center shadow-2xs">
              <div className="text-xl font-extrabold text-teal-700">
                {formatStatNumber(facilities.length)}
              </div>
              <div className="text-xs text-slate-600 mt-0.5 font-medium">
                {language === 'bn' ? 'হাসপাতাল ও সেন্টার' : 'Hospitals & Centers'}
              </div>
            </div>

            <div className="bg-white/80 backdrop-blur p-3.5 rounded-2xl border border-slate-200/80 text-center shadow-2xs">
              <div className="text-xl font-extrabold text-teal-700">
                {language === 'bn' ? '১০০%' : '100%'}
              </div>
              <div className="text-xs text-slate-600 mt-0.5 font-medium">{t.openAccess}</div>
            </div>

            <div className="bg-white/80 backdrop-blur p-3.5 rounded-2xl border border-slate-200/80 text-center shadow-2xs">
              <div className="text-xl font-extrabold text-teal-700 font-bn">বাংলা/EN</div>
              <div className="text-xs text-slate-600 mt-0.5 font-medium">
                {language === 'bn' ? 'দ্বিভাষিক সেবা' : 'Bilingual Support'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Medical Specialties Grid (12 cards) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {language === 'bn' ? 'জনপ্রিয় চিকিৎসা বিভাগসমূহ' : 'Medical Specialties'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {language === 'bn'
                ? 'আপনার প্রয়োজনীয় বিভাগ বেছে নিয়ে ডাক্তার তালিকা দেখুন'
                : 'Explore doctors categorized by specialized fields'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedSpecialty('');
              onNavigate('doctors');
            }}
            className="text-xs font-bold text-teal-700 hover:text-teal-800 flex items-center gap-1 cursor-pointer"
          >
            <span>{language === 'bn' ? 'সব দেখুন' : 'View All'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {specialties.slice(0, 12).map((spec) => {
            const count = specialtyDoctorCounts[spec.id] || 0;
            return (
              <button
                key={spec.id}
                type="button"
                onClick={() => {
                  setSelectedSpecialty(spec.id);
                  onNavigate('doctors');
                }}
                className="bg-white hover:bg-teal-50/50 p-4 rounded-2xl border border-slate-200 hover:border-teal-300 text-left transition group shadow-xs cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-teal-50 group-hover:bg-teal-600 group-hover:text-white text-teal-700 flex items-center justify-center mb-3 transition">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div className="font-bold text-xs text-slate-900 group-hover:text-teal-800 transition line-clamp-1">
                  {language === 'bn' ? spec.nameBn : spec.nameEn}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {formatStatNumber(count)} {language === 'bn' ? 'জন ডাক্তার' : 'Doctors'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Featured Doctors & Chambers */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-teal-700 font-bold mb-1">
              <BadgeCheck className="w-4 h-4" />
              <span>
                {language === 'bn' ? 'যাচাইকৃত বিশেষজ্ঞগণ' : 'BMDC Verified Specialists'}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {language === 'bn'
                ? 'শীর্ষস্থানীয় ডাক্তার ও চেম্বার'
                : 'Featured Doctors & Chambers'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('doctors')}
            className="text-xs font-bold text-teal-700 hover:text-teal-800 flex items-center gap-1 cursor-pointer"
          >
            <span>{language === 'bn' ? 'সকল ডাক্তার' : 'All Doctors'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featuredDoctors.map((doctor) => (
            <DoctorCard
              key={doctor.id}
              doctor={doctor}
              facilities={facilities}
              onSelect={onSelectDoctor}
              onBook={onBookDoctor}
            />
          ))}
        </div>
      </section>

      {/* 4. Trust & Transparency Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-3xl p-6 sm:p-10 text-white shadow-xl">
          <div className="max-w-3xl">
            <span className="text-teal-400 text-xs font-bold uppercase tracking-wider block mb-2">
              {language === 'bn' ? 'বিশ্বাস ও তথ্যের স্বচ্ছতা' : 'Trust & Reliability First'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-snug">
              {language === 'bn'
                ? 'আমরা কোনো ডাক্তারকে "সেরা" বলে র‍্যাঙ্কিং করি না'
                : 'We do not label doctors "best" or invent subjective rankings'}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {language === 'bn'
                ? 'আমাদের লক্ষ্য হলো রোগীদের জন্য বিএমডিসি সনদ, বর্তমান কর্মস্থল, চেম্বারের সঠিক সময়সূচি ও নির্ধারিত পরামর্শ ফি সম্পূর্ণ স্বচ্ছ ও যাচাইকৃত উপায়ে প্রদর্শন করা।'
                : 'Our objective is to deliver objective professional qualifications, authentic BMDC licensing numbers, verified chamber schedules, and real consultation fee ranges.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() => onNavigate('doctors')}
                className="px-6 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-xs rounded-xl transition cursor-pointer"
              >
                {t.directoryTitle}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('facilities')}
                className="px-6 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition border border-white/20 cursor-pointer"
              >
                {t.hospitalsTitle}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
