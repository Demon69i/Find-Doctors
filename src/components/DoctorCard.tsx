import React from 'react';
import type { Doctor, Facility } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import {
  resolveBestDoctorChamber,
  formatDistanceWithLabel,
  getDirectionsUrl
} from '../utils/geoUtils.ts';
import {
  BadgeCheck,
  Clock,
  Building2,
  MapPin,
  Calendar,
  ArrowRight,
  Navigation,
  Phone,
  AlertCircle,
  ExternalLink,
  Star
} from 'lucide-react';
import { DoctorAvatar } from './DoctorAvatar.tsx';

interface DoctorCardProps {
  doctor: Doctor;
  facilities?: Facility[];
  onSelect: (doctor: Doctor) => void;
  onBook: (doctor: Doctor, chamberId?: string) => void;
}

export const DoctorCard: React.FC<DoctorCardProps> = ({
  doctor,
  facilities = [],
  onSelect,
  onBook
}) => {
  const {
    language,
    t,
    geo,
    selectedDivision,
    selectedDistrict,
    selectedFacility
  } = useApp();

  // Consistent chamber & distance resolution respecting active filters
  const userCoords: { lat: number; lng: number } | null =
    geo.status === 'success' && typeof geo.lat === 'number' && typeof geo.lng === 'number'
      ? { lat: geo.lat, lng: geo.lng }
      : null;
  const hasUserLocation = userCoords !== null;

  const bestChamberInfo = resolveBestDoctorChamber(doctor, facilities, userCoords, {
    division: selectedDivision,
    district: selectedDistrict,
    facility: selectedFacility
  });

  const displayedChamber = bestChamberInfo.chamber;
  const hasCoords = bestChamberInfo.hasValidCoords;
  const distanceKm = bestChamberInfo.distanceKm;

  const isVerified = Boolean(doctor.bmdcVerified || doctor.verifiedStatus === 'verified');

  return (
    <div
      onClick={() => onSelect(doctor)}
      className="group bg-white rounded-2xl border border-slate-200/90 hover:border-teal-400/80 hover:shadow-lg transition-all duration-200 p-5 cursor-pointer flex flex-col justify-between relative overflow-hidden"
    >
      {/* On Leave Notice */}
      {doctor.onLeave && (
        <div className="mb-3 px-3 py-1 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs font-medium flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="truncate">
            {language === 'bn'
              ? `ছুটিতে আছেন: ${doctor.onLeave}`
              : `Doctor on leave: ${doctor.onLeave}`}
          </span>
        </div>
      )}

      <div>
        {/* Doctor Header: Avatar + Verification Badges + Name/Title/Degrees */}
        <div className="flex items-start gap-4">
          <div className="relative shrink-0">
            <DoctorAvatar
              gender={doctor.gender}
              doctorName={language === 'bn' ? doctor.nameBn : doctor.nameEn}
              size="md"
            />
            {isVerified && (
              <span
                className="absolute -bottom-1 -right-1 bg-teal-600 text-white rounded-full p-0.5 shadow-sm"
                title={t.bmdcVerifiedBadge}
              >
                <BadgeCheck className="w-4 h-4" />
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            {/* Verification Status Badges */}
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              {isVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full border border-teal-200/60">
                  <BadgeCheck className="w-3 h-3" />
                  {language === 'bn' ? '✓ বিএমডিসি ভেরিফাইড' : '✓ BMDC Verified'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                  <Clock className="w-3 h-3" />
                  {t.unverifiedBadge}
                </span>
              )}

              {doctor.scheduleVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200/60">
                  <Clock className="w-3 h-3" />
                  {language === 'bn' ? 'সময়সূচি যাচাইকৃত' : 'Schedule Verified'}
                </span>
              )}

              {typeof doctor.averageRating === 'number' && (doctor.reviewCount || 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200/70">
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                  <span>{doctor.averageRating.toFixed(1)}</span>
                  <span className="font-normal text-amber-700">({doctor.reviewCount})</span>
                </span>
              )}
            </div>

            {/* Doctor Name (Dual-language subtitle when Bengali active) */}
            <h3 className="font-bold text-slate-900 text-base leading-tight group-hover:text-teal-700 transition">
              {language === 'bn' ? doctor.nameBn : doctor.nameEn}
            </h3>
            {language === 'bn' && doctor.nameEn && doctor.nameEn !== doctor.nameBn && (
              <div className="text-xs text-slate-500 font-normal truncate">{doctor.nameEn}</div>
            )}

            {/* Title & Degrees */}
            {(doctor.titleBn || doctor.titleEn) && (
              <div className="text-xs text-teal-800 font-semibold mt-0.5 truncate">
                {language === 'bn' ? doctor.titleBn || doctor.titleEn : doctor.titleEn || doctor.titleBn}
              </div>
            )}
            {(doctor.degreesBn || doctor.degreesEn) && (
              <div className="text-xs text-slate-500 truncate mt-0.5">
                {language === 'bn' ? doctor.degreesBn || doctor.degreesEn : doctor.degreesEn || doctor.degreesBn}
              </div>
            )}
          </div>
        </div>

        {/* Current Primary Workplace */}
        {(doctor.currentWorkplaceEn || doctor.currentWorkplaceBn) && (
          <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 flex items-start gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span className="line-clamp-1">
              {language === 'bn'
                ? doctor.currentWorkplaceBn || doctor.currentWorkplaceEn
                : doctor.currentWorkplaceEn || doctor.currentWorkplaceBn}
            </span>
          </div>
        )}

        {/* Department, Official Profile & Experience Tags */}
        <div className="mt-2 flex flex-wrap gap-1">
          {doctor.department && (
            <span className="text-[11px] bg-slate-100 text-slate-700 font-medium px-2 py-0.5 rounded-md">
              {doctor.department}
            </span>
          )}
          {doctor.profileUrl && (
            <a
              href={doctor.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-[11px] bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium px-2 py-0.5 rounded-md flex items-center gap-1 transition"
            >
              <span>{language === 'bn' ? 'মূল প্রোফাইল' : 'Official Profile'}</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
            </a>
          )}
          {doctor.experienceYears > 0 && (
            <span className="text-[11px] bg-teal-50/80 text-teal-800 font-medium px-2 py-0.5 rounded-md">
              {doctor.experienceYears}+ {language === 'bn' ? 'বছরের অভিজ্ঞতা' : 'yrs exp'}
            </span>
          )}
        </div>

        {/* Chamber Details Box */}
        {displayedChamber ? (
          <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700">
            <div className="flex items-start justify-between gap-2 mb-1">
              <div className="font-semibold text-slate-900 flex items-center gap-1 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span className="truncate">
                  {language === 'bn'
                    ? displayedChamber.chamberNameBn || displayedChamber.chamberNameEn
                    : displayedChamber.chamberNameEn || displayedChamber.chamberNameBn}
                </span>
              </div>
              {displayedChamber.consultationFee && (
                <div className="shrink-0 font-bold text-teal-700 text-xs">
                  ৳{displayedChamber.consultationFee}
                </div>
              )}
            </div>

            {(displayedChamber.addressBn || displayedChamber.addressEn || displayedChamber.area) && (
              <div className="text-slate-500 text-[11px] pl-4 truncate">
                {language === 'bn'
                  ? displayedChamber.addressBn || displayedChamber.addressEn || displayedChamber.area
                  : displayedChamber.addressEn || displayedChamber.addressBn || displayedChamber.area}
              </div>
            )}

            {displayedChamber.sittingTimeText && (
              <div className="mt-1 pl-4 text-[11px] text-slate-600 flex items-center gap-1 truncate">
                <Clock className="w-3 h-3 text-teal-600 shrink-0" />
                <span className="truncate">{displayedChamber.sittingTimeText}</span>
              </div>
            )}

            {/* Distance from User Starting Location */}
            {hasUserLocation && (
              <div className="mt-1 pl-4 text-[11px]">
                {hasCoords && distanceKm !== null ? (
                  <span className="text-teal-700 font-medium inline-flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-teal-600 shrink-0" />
                    <span>{formatDistanceWithLabel(distanceKm, language)}</span>
                  </span>
                ) : (
                  <span className="text-slate-400 italic">{t.mapLocationUnavailable}</span>
                )}
              </div>
            )}

            {/* Additional Chambers Indicator */}
            {bestChamberInfo.totalChambers > 1 && (
              <div className="mt-2 pt-1.5 border-t border-slate-200/60 text-[11px] text-teal-700 font-medium flex items-center justify-between">
                <span>
                  {language === 'bn'
                    ? `+ আরো ${bestChamberInfo.totalChambers - 1} টি চেম্বার রয়েছে`
                    : `+ ${bestChamberInfo.totalChambers - 1} more chamber available`}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-500">
            <div className="font-medium text-slate-600">
              {language === 'bn'
                ? 'চেম্বারের তথ্য যাচাই প্রক্রিয়াধীন'
                : 'Chamber details pending verification'}
            </div>
          </div>
        )}

        {/* BMDC & Last Verified Metadata */}
        <div className="mt-2 text-[10px] text-slate-400 flex items-center justify-between gap-2">
          <span className="truncate">
            BMDC: {doctor.bmdcRegNo || (language === 'bn' ? 'অপেক্ষমান' : 'Pending')}
          </span>
          {doctor.lastVerifiedDate && (
            <span className="shrink-0">
              {t.lastVerified}: {doctor.lastVerifiedDate}
            </span>
          )}
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
        {hasCoords ? (
          <a
            href={getDirectionsUrl(bestChamberInfo.lat!, bestChamberInfo.lng!, userCoords)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="p-2 border border-slate-200 hover:border-teal-500 hover:bg-teal-50 text-slate-600 hover:text-teal-700 rounded-xl text-xs transition inline-flex items-center justify-center shrink-0"
            title={t.getDirections}
            aria-label={t.getDirections}
          >
            <Navigation className="w-4 h-4" />
          </a>
        ) : (
          <span
            className="text-[10px] text-slate-400 italic px-1 truncate max-w-[90px]"
            title={t.locationUnavailable}
          >
            {t.locationUnavailable}
          </span>
        )}

        {displayedChamber?.bookingPhone && (
          <a
            href={`tel:${displayedChamber.bookingPhone.split(',')[0].trim().replace(/\s+/g, '')}`}
            onClick={(e) => e.stopPropagation()}
            className="p-2 border border-slate-200 hover:border-teal-500 hover:bg-teal-50 text-slate-600 hover:text-teal-700 rounded-xl text-xs transition inline-flex items-center justify-center shrink-0"
            title={language === 'bn' ? 'চেম্বারে ফোন করুন' : 'Call chamber'}
            aria-label={language === 'bn' ? 'চেম্বারে ফোন করুন' : 'Call chamber'}
          >
            <Phone className="w-4 h-4" />
          </a>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onBook(doctor, displayedChamber?.id);
          }}
          className="flex-1 flex items-center justify-center gap-1.5 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-semibold text-xs py-2 px-3 rounded-xl transition shadow-xs cursor-pointer"
        >
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t.requestAppointment}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(doctor);
          }}
          className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition shrink-0 cursor-pointer"
          aria-label={t.viewProfile}
          title={t.viewProfile}
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
