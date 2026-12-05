import React, { useState, useEffect, useCallback } from 'react';
import type { Doctor, Facility, Review, DoctorRatingSummary } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { 
  resolveChamberCoordinates, 
  formatDistanceWithLabel, 
  formatConciseDistance,
  calculateStraightLineDistanceKm,
  getDirectionsUrl 
} from '../utils/geoUtils.ts';
import { 
  ArrowLeft, BadgeCheck, Clock, MapPin, Calendar, Building, 
  AlertTriangle, Navigation, ExternalLink, AlertCircle, Star, MessageSquare, ShieldCheck
} from 'lucide-react';
import { DoctorAvatar } from '../components/DoctorAvatar.tsx';

interface DoctorDetailPageProps {
  doctor: Doctor;
  facilities?: Facility[];
  onBack: () => void;
  onBook: (doctor: Doctor, chamberId?: string) => void;
  onReport: (doctor: Doctor) => void;
}

export const DoctorDetailPage: React.FC<DoctorDetailPageProps> = ({
  doctor,
  facilities = [],
  onBack,
  onBook,
  onReport
}) => {
  const { language, t, geo, user, getAuthHeaders, notify } = useApp();
  const [selectedChamberTab, setSelectedChamberTab] = useState<string>(
    doctor.chambers[0]?.id || ''
  );

  // Verified Patient Reviews state
  const [reviews, setReviews] = useState<Review[]>([]);
  const [ratingSummary, setRatingSummary] = useState<DoctorRatingSummary>({
    averageRating: doctor.averageRating ?? null,
    reviewCount: doctor.reviewCount ?? 0,
    behaviorAverage: null,
    waitingTimeAverage: null
  });
  const [eligibleApts, setEligibleApts] = useState<Array<{ id: string; appointmentNumber: string; appointmentDate: string; chamberNameEn: string; chamberNameBn: string }>>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  // Review submission form
  const [selectedReviewAptId, setSelectedReviewAptId] = useState('');
  const [overallRating, setOverallRating] = useState(5);
  const [behaviorRating, setBehaviorRating] = useState(5);
  const [waitingTimeRating, setWaitingTimeRating] = useState(4);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const res = await fetch(`/api/doctors/${encodeURIComponent(doctor.id)}/reviews`, {
        credentials: 'include',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const json = await res.json();
        setReviews(json.data || []);
        if (json.summary) setRatingSummary(json.summary);
        const eligible = json.eligibleAppointments || [];
        setEligibleApts(eligible);
        if (eligible.length > 0 && !selectedReviewAptId) {
          setSelectedReviewAptId(eligible[0].id);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setReviewsLoading(false);
    }
  }, [doctor.id, user?.id]);

  useEffect(() => {
    setSelectedChamberTab(doctor.chambers[0]?.id || '');
    loadReviews();
  }, [doctor.id, loadReviews]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReviewAptId) return;
    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/doctors/${encodeURIComponent(doctor.id)}/reviews`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          appointmentId: selectedReviewAptId,
          overallRating,
          behaviorRating,
          waitingTimeRating,
          comment: reviewComment.trim()
        })
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error || 'Could not submit review', 'error');
        return;
      }
      setReviewComment('');
      setSelectedReviewAptId('');
      notify(language === 'bn' ? 'আপনার যাচাইকৃত রিভিউ প্রকাশিত হয়েছে।' : 'Your verified patient review has been published.', 'success');
      loadReviews();
    } catch {
      notify(language === 'bn' ? 'রিভিউ জমা দিতে সমস্যা হয়েছে।' : 'Failed to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const activeChamber = doctor.chambers.find(c => c.id === selectedChamberTab) || doctor.chambers[0];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      {/* Back Button */}
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-teal-700 bg-white border border-slate-200 px-3.5 py-2 rounded-xl transition shadow-2xs"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{language === 'bn' ? 'ডাক্তার তালিকায় ফিরুন' : 'Back to Doctors Directory'}</span>
      </button>

      {/* Main Doctor Bio Card */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <div className="flex flex-col md:flex-row items-start gap-6">
          {/* Avatar & Badges */}
          <div className="relative shrink-0 mx-auto md:mx-0">
            <DoctorAvatar
              gender={doctor.gender}
              doctorName={language === 'bn' ? doctor.nameBn : doctor.nameEn}
              size="xl"
            />
            {doctor.bmdcVerified && (
              <span className="absolute -bottom-1 -right-1 bg-teal-600 text-white p-1 rounded-full shadow-md">
                <BadgeCheck className="w-5 h-5 sm:w-6 sm:h-6" />
              </span>
            )}
          </div>

          {/* Core Info */}
          <div className="flex-1 text-center md:text-left space-y-2">
            {/* On Leave alert if present */}
            {doctor.onLeave && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs font-medium mb-1">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>{language === 'bn' ? `ছুটিতে আছেন: ${doctor.onLeave}` : `Doctor on Leave: ${doctor.onLeave}`}</span>
              </div>
            )}

            {/* Verification badges */}
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              {doctor.bmdcVerified || doctor.verifiedStatus === 'verified' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-teal-50 text-teal-700 px-3 py-1 rounded-full border border-teal-200">
                  <BadgeCheck className="w-4 h-4 text-teal-600" />
                  {language === 'bn' ? '✓ বিএমডিসি ভেরিফাইড' : '✓ BMDC Verified'}
                </span>
              ) : doctor.verifiedStatus === 'suspended' || doctor.verifiedStatus === 'rejected' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-rose-50 text-rose-700 px-3 py-1 rounded-full border border-rose-200">
                  <AlertCircle className="w-4 h-4" />
                  {doctor.verifiedStatus === 'suspended'
                    ? (language === 'bn' ? 'স্থগিত' : 'Suspended')
                    : (language === 'bn' ? 'যাচাইকরণ প্রত্যাখ্যাত' : 'Verification Rejected')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 text-slate-600 px-3 py-1 rounded-full">
                  <Clock className="w-4 h-4" />
                  {doctor.verifiedStatus === 'pending_review'
                    ? (language === 'bn' ? 'যাচাই পর্যালোচনাধীন' : 'Pending Review')
                    : t.unverifiedBadge}
                </span>
              )}

              {doctor.scheduleVerified && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-blue-50 text-blue-700 px-3 py-1 rounded-full border border-blue-200">
                  <Clock className="w-4 h-4 text-blue-600" />
                  {t.scheduleVerifiedBadge}
                </span>
              )}

              {ratingSummary.reviewCount > 0 && ratingSummary.averageRating !== null && (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-amber-50 text-amber-800 px-3 py-1 rounded-full border border-amber-200">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span>{ratingSummary.averageRating.toFixed(1)}</span>
                  <span className="font-normal text-amber-700">
                    ({ratingSummary.reviewCount} {language === 'bn' ? 'রিভিউ' : 'reviews'})
                  </span>
                </span>
              )}

              <span className="text-xs text-slate-400 bg-slate-50 px-2.5 py-1 rounded-full border border-slate-200">
                BMDC: <strong className="text-slate-700">{doctor.bmdcRegNo || (language === 'bn' ? 'অপেক্ষমান' : 'Pending')}</strong>
              </span>
            </div>

            {/* Names in dual language */}
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {language === 'bn' ? doctor.nameBn : doctor.nameEn}
            </h1>
            {language === 'bn' && (
              <div className="text-sm font-semibold text-slate-500">
                {doctor.nameEn}
              </div>
            )}

            {/* Title & Degrees */}
            <p className="text-sm font-bold text-teal-700">
              {language === 'bn' ? doctor.titleBn : doctor.titleEn}
            </p>
            {(doctor.degreesBn || doctor.degreesEn) && (
              <p className="text-xs text-slate-600">
                {language === 'bn' ? doctor.degreesBn : doctor.degreesEn}
              </p>
            )}

            {/* Current Workplace */}
            {(doctor.currentWorkplaceBn || doctor.currentWorkplaceEn) && (
              <div className="pt-2 text-xs text-slate-700 flex items-center justify-center md:justify-start gap-1.5">
                <Building className="w-4 h-4 text-teal-600 shrink-0" />
                <span className="font-medium">
                  {language === 'bn' ? doctor.currentWorkplaceBn : doctor.currentWorkplaceEn}
                </span>
              </div>
            )}

            {/* Department tags & experience */}
            <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-2">
              {doctor.department && (
                <span className="text-xs font-semibold bg-slate-100 text-slate-800 px-3 py-1 rounded-lg">
                  {doctor.department}
                </span>
              )}
              {doctor.experienceYears > 0 && (
                <span className="text-xs font-semibold bg-teal-50 text-teal-800 px-3 py-1 rounded-lg">
                  {doctor.experienceYears}+ {t.experience}
                </span>
              )}
              <span className="text-xs text-slate-400">
                {t.lastVerified}: {doctor.lastVerifiedDate}
              </span>
            </div>
          </div>

          {/* Quick Action Box */}
          <div className="w-full md:w-64 bg-slate-50 rounded-2xl p-4 border border-slate-200 text-center space-y-3 shrink-0">
            <div className="text-xs text-slate-500 uppercase tracking-wider font-bold">
              {language === 'bn' ? 'সিরিয়াল অনুরোধ' : 'Serial Booking'}
            </div>
            {activeChamber?.consultationFee && (
              <div>
                <div className="text-2xl font-extrabold text-teal-700">
                  ৳{activeChamber.consultationFee}
                </div>
                <div className="text-[11px] text-slate-500">
                  {t.consultationFee}
                  {activeChamber.followUpFee ? ` (${t.followUpFee}: ৳${activeChamber.followUpFee})` : ''}
                </div>
              </div>
            )}
            <button
              onClick={() => onBook(doctor, activeChamber?.id)}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              <span>{t.requestAppointment}</span>
            </button>
            <button
              onClick={() => onReport(doctor)}
              className="text-[11px] text-amber-700 hover:text-amber-800 font-semibold flex items-center justify-center gap-1 mx-auto"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{t.reportIncorrect}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Multiple Chambers & Schedules Section */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            {t.chamberLocations}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.chamberDesc}
          </p>
        </div>

        {/* Chamber selection tabs (if multiple) */}
        {doctor.chambers.length > 1 && (
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
            {doctor.chambers.map((ch) => {
              const chCoords = resolveChamberCoordinates(ch, facilities);
              const userOrigin = (geo.status === 'success' && geo.lat !== null && geo.lng !== null) 
                ? { lat: geo.lat, lng: geo.lng } 
                : null;
              let dist: number | null = null;
              if (userOrigin && chCoords.hasValidCoords) {
                dist = calculateStraightLineDistanceKm(userOrigin.lat, userOrigin.lng, chCoords.lat!, chCoords.lng!);
              }

              return (
                <button
                  key={ch.id}
                  onClick={() => setSelectedChamberTab(ch.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                    selectedChamberTab === ch.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    {language === 'bn' ? ch.chamberNameBn : ch.chamberNameEn}
                  </span>
                  {dist !== null && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                      selectedChamberTab === ch.id ? 'bg-teal-700 text-white' : 'bg-teal-50 text-teal-800'
                    }`}>
                      ~{formatConciseDistance(dist, language)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Chamber Detail Card */}
        {!activeChamber ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-slate-500 text-xs">
            <p className="font-semibold text-slate-700 text-sm">
              {language === 'bn' ? 'চেম্বারের বিস্তারিত সময়সূচি এখনও আপডেট করা হয়নি।' : 'Chamber schedule details not yet listed.'}
            </p>
            <p className="text-slate-400 mt-1">
              {language === 'bn' ? 'তথ্য যাচাইকরণের কাজ চলমান রয়েছে।' : 'Verification of chamber schedules is in progress.'}
            </p>
            {doctor.profileUrl && (
              <div className="mt-4">
                <a
                  href={doctor.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-xl text-xs transition"
                >
                  <span>{language === 'bn' ? 'অফিসিয়াল প্রোফাইল পেজ দেখুন' : 'View Official Profile'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        ) : (() => {
          const coords = resolveChamberCoordinates(activeChamber, facilities);
          const userOrigin = (geo.status === 'success' && geo.lat !== null && geo.lng !== null)
            ? { lat: geo.lat, lng: geo.lng }
            : null;
          let activeDistKm: number | null = null;
          if (userOrigin && coords.hasValidCoords) {
            activeDistKm = calculateStraightLineDistanceKm(userOrigin.lat, userOrigin.lng, coords.lat!, coords.lng!);
          }

          return (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
              {/* Left: Address, schedule & fees */}
              <div className="lg:col-span-6 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider block mb-1">
                    {language === 'bn' ? 'চেম্বার ও যোগাযোগ' : 'Chamber & Contacts'}
                  </span>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    {language === 'bn' ? activeChamber.chamberNameBn : activeChamber.chamberNameEn}
                  </h3>
                  {(activeChamber.addressBn || activeChamber.addressEn) && (
                    <p className="text-xs text-slate-600 mt-1 flex items-start gap-1.5">
                      <MapPin className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                      <span>{language === 'bn' ? (activeChamber.addressBn || activeChamber.addressEn) : (activeChamber.addressEn || activeChamber.addressBn)}</span>
                    </p>
                  )}
                  {(activeChamber.roomNumber || activeChamber.bookingPhone || activeChamber.appointmentInfo) && (
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-700">
                      {activeChamber.roomNumber && (
                        <span><strong>{t.roomNo}:</strong> {activeChamber.roomNumber}</span>
                      )}
                      {(activeChamber.appointmentInfo || activeChamber.bookingPhone) && (
                        <span className="flex flex-wrap items-center gap-1.5">
                          <strong>{t.serialBooking}:</strong>
                          {(activeChamber.appointmentInfo || activeChamber.bookingPhone)
                            .split(',')
                            .map((num) => num.trim())
                            .filter(Boolean)
                            .map((num, idx, arr) => (
                              <React.Fragment key={num}>
                                <a href={`tel:${num.replace(/\s+/g, '')}`} className="text-teal-700 font-bold hover:underline">
                                  {num}
                                </a>
                                {idx < arr.length - 1 && <span className="text-slate-400">•</span>}
                              </React.Fragment>
                            ))}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Distance from user starting point */}
                  <div className="mt-2.5">
                    {userOrigin ? (
                      <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200/60 text-xs font-semibold text-teal-800 flex items-center gap-1.5">
                        <Navigation className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>{formatDistanceWithLabel(activeDistKm, language)}</span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">
                        {language === 'bn' ? 'দূরত্ব হিসাব করতে উপরের মেনু থেকে আপনার অবস্থান সনাক্ত করুন।' : 'Set your location from the directory or map to view straight-line distance.'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Consultation Fees */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block mb-0.5">{t.consultationFee}</span>
                    <span className="font-extrabold text-teal-700 text-base">
                      {activeChamber.consultationFee ? `৳${activeChamber.consultationFee}` : (language === 'bn' ? 'তথ্য পাওয়া যায়নি' : 'N/A')}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">{t.followUpFee}</span>
                    <span className="font-extrabold text-slate-800 text-base">
                      {activeChamber.followUpFee ? `৳${activeChamber.followUpFee}` : (language === 'bn' ? 'তথ্য পাওয়া যায়নি' : 'N/A')}
                    </span>
                  </div>
                </div>

                {/* Sitting Days and Schedule List */}
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-teal-600" />
                    <span>{t.sittingSchedule}</span>
                  </h4>

                  <div className="space-y-2">
                    {/* Text-based sitting time / days / off-day summary when present */}
                    {(activeChamber.sittingTimeText || activeChamber.daysAvailableText || activeChamber.offDayText) && (
                      <div className="p-3 rounded-xl bg-teal-50/60 border border-teal-100 text-xs space-y-1.5">
                        {activeChamber.sittingTimeText && (
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-slate-600 font-medium shrink-0">
                              {language === 'bn' ? 'রোগী দেখার সময়:' : 'Sitting Time:'}
                            </span>
                            <span className="font-bold text-teal-900 text-right">
                              {activeChamber.sittingTimeText}
                            </span>
                          </div>
                        )}
                        {activeChamber.daysAvailableText && (
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-slate-600 font-medium shrink-0">
                              {language === 'bn' ? 'উপলব্ধ দিন:' : 'Days Available:'}
                            </span>
                            <span className="font-semibold text-slate-800 text-right">
                              {activeChamber.daysAvailableText}
                            </span>
                          </div>
                        )}
                        {activeChamber.offDayText && (
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-slate-600 font-medium shrink-0">
                              {language === 'bn' ? 'সাপ্তাহিক বন্ধ:' : 'Off Day:'}
                            </span>
                            <span className="font-semibold text-amber-800 text-right">
                              {activeChamber.offDayText}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {activeChamber.schedules && activeChamber.schedules.length > 0 ? (
                      <div className="space-y-1.5">
                        {activeChamber.schedules.map(sch => (
                          <div
                            key={sch.id}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                          >
                            <span className="font-bold text-slate-800">
                              {language === 'bn' ? sch.dayOfWeekBn : sch.dayOfWeek}
                            </span>
                            <span className="font-semibold text-teal-800 bg-teal-50 px-2.5 py-0.5 rounded-lg border border-teal-200/60">
                              {sch.startTime} - {sch.endTime}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : !activeChamber.sittingTimeText && !activeChamber.daysAvailableText && !activeChamber.offDayText ? (
                      <p className="text-xs text-slate-400 italic">
                        {language === 'bn' ? 'সময়সূচি বিস্তারিত পাওয়া যায়নি' : 'Schedule not specified'}
                      </p>
                    ) : null}

                    {activeChamber.scheduleNotice && (
                      <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl p-2.5 leading-relaxed">
                        {activeChamber.scheduleNotice}
                      </p>
                    )}
                  </div>
                </div>

                {/* Directions Button */}
                {coords.hasValidCoords && (
                  <div className="pt-2">
                    <a
                      href={getDirectionsUrl(coords.lat!, coords.lng!, userOrigin)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs py-3 px-4 rounded-xl shadow-xs transition"
                    >
                      <Navigation className="w-4 h-4" />
                      <span>{t.getDirections} (Google Maps)</span>
                      <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                    </a>
                  </div>
                )}
              </div>

              {/* Right: Map view of this chamber location */}
              <div className="lg:col-span-6">
                {coords.hasValidCoords ? (
                  <div className="h-full min-h-[350px]">
                    <LeafletMap
                      doctors={[doctor]}
                      facilities={facilities}
                      selectedDoctor={doctor}
                      height="100%"
                      initialCenter={[coords.lat!, coords.lng!]}
                      initialZoom={14}
                    />
                  </div>
                ) : (
                  <div className="h-full min-h-[250px] bg-slate-50 rounded-2xl border border-slate-200 flex flex-col items-center justify-center p-6 text-center text-slate-400">
                    <MapPin className="w-8 h-8 mb-2 opacity-50" />
                    <p className="text-xs">{t.locationUnavailable}</p>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Verified Patient Reviews & Ratings Section */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-teal-600" />
              <span>{language === 'bn' ? 'যাচাইকৃত রোগীর রিভিউ ও রেটিং' : 'Verified Patient Reviews & Ratings'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {language === 'bn'
                ? 'শুধুমাত্র সম্পন্ন হওয়া অ্যাপয়েন্টমেন্ট থাকা রোগীরাই রিভিউ দিতে পারেন।'
                : 'Only patients with a completed appointment with this doctor can post a verified review.'}
            </p>
          </div>

          {ratingSummary.reviewCount > 0 && ratingSummary.averageRating !== null && (
            <div className="flex items-center gap-4 bg-amber-50/70 border border-amber-200/80 px-4 py-2.5 rounded-2xl">
              <div className="text-center">
                <div className="text-2xl font-extrabold text-slate-900 flex items-center gap-1">
                  <Star className="w-5 h-5 fill-amber-500 text-amber-500" />
                  <span>{ratingSummary.averageRating.toFixed(1)}</span>
                </div>
                <div className="text-[11px] text-slate-600">
                  {ratingSummary.reviewCount} {language === 'bn' ? 'টি যাচাইকৃত রিভিউ' : 'verified reviews'}
                </div>
              </div>
              {(ratingSummary.behaviorAverage !== null || ratingSummary.waitingTimeAverage !== null) && (
                <div className="text-[11px] text-slate-700 space-y-1 border-l border-amber-200 pl-3">
                  {ratingSummary.behaviorAverage !== null && (
                    <div>
                      {language === 'bn' ? 'ডাক্তারের আচরণ:' : 'Behavior:'}{' '}
                      <strong>{ratingSummary.behaviorAverage.toFixed(1)}/5</strong>
                    </div>
                  )}
                  {ratingSummary.waitingTimeAverage !== null && (
                    <div>
                      {language === 'bn' ? 'অপেক্ষার সময়:' : 'Waiting Time:'}{' '}
                      <strong>{ratingSummary.waitingTimeAverage.toFixed(1)}/5</strong>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Eligible Patient Review Submission Form */}
        {user?.role === 'patient' && eligibleApts.length > 0 && (
          <form onSubmit={handleSubmitReview} className="p-5 bg-teal-50/50 border border-teal-200/80 rounded-2xl space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-teal-900">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <span>{language === 'bn' ? 'আপনার সম্পন্ন হওয়া ভিজিটের রিভিউ দিন' : 'Share Your Verified Patient Review'}</span>
            </div>

            {eligibleApts.length > 1 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {language === 'bn' ? 'সম্পন্ন অ্যাপয়েন্টমেন্ট নির্বাচন করুন' : 'Select Completed Appointment'}
                </label>
                <select
                  value={selectedReviewAptId}
                  onChange={(e) => setSelectedReviewAptId(e.target.value)}
                  className="w-full sm:w-auto px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                >
                  {eligibleApts.map(a => (
                    <option key={a.id} value={a.id}>
                      #{a.appointmentNumber} — {a.appointmentDate} ({language === 'bn' ? a.chamberNameBn : a.chamberNameEn})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'bn' ? 'সামগ্রিক রেটিং *' : 'Overall Rating *'}
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setOverallRating(val)}
                      className="p-1 cursor-pointer"
                      aria-label={`Rate ${val} stars`}
                    >
                      <Star className={`w-5 h-5 ${val <= overallRating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'}`} />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'bn' ? 'ডাক্তারের আচরণ' : 'Doctor Behavior'}
                </label>
                <select
                  value={behaviorRating}
                  onChange={(e) => setBehaviorRating(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
                >
                  {[5, 4, 3, 2, 1].map(v => (
                    <option key={v} value={v}>{v} / 5</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'bn' ? 'অপেক্ষার সময় অভিজ্ঞতা' : 'Waiting Time Experience'}
                </label>
                <select
                  value={waitingTimeRating}
                  onChange={(e) => setWaitingTimeRating(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
                >
                  {[5, 4, 3, 2, 1].map(v => (
                    <option key={v} value={v}>{v} / 5</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {language === 'bn' ? 'আপনার অভিজ্ঞতা (ঐচ্ছিক)' : 'Your Experience (Optional)'}
              </label>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={language === 'bn' ? 'ডাক্তারের পরামর্শ, সময় ও চেম্বারের অভিজ্ঞতা লিখুন...' : 'Share helpful feedback about the consultation, explanation, and waiting experience...'}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingReview}
                className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                {submittingReview
                  ? (language === 'bn' ? 'জমা দেওয়া হচ্ছে...' : 'Submitting...')
                  : (language === 'bn' ? 'যাচাইকৃত রিভিউ প্রকাশ করুন' : 'Publish Verified Review')}
              </button>
            </div>
          </form>
        )}

        {/* Reviews List */}
        {reviewsLoading ? (
          <div className="text-xs text-slate-400 py-6 text-center">{t.loading}</div>
        ) : reviews.length === 0 ? (
          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 text-center text-xs text-slate-500">
            {language === 'bn'
              ? 'এই ডাক্তারের জন্য এখনো কোনো যাচাইকৃত রোগীর রিভিউ জমা পড়েনি।'
              : 'No verified patient reviews yet for this doctor.'}
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map(rev => (
              <div key={rev.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-xs">{rev.patientName}</span>
                    {rev.verifiedPatient && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full border border-teal-200/70">
                        <BadgeCheck className="w-3 h-3" />
                        {language === 'bn' ? 'যাচাইকৃত রোগী' : 'Verified Patient'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map(s => (
                        <Star key={s} className={`w-3.5 h-3.5 ${s <= rev.overallRating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'}`} />
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                {rev.comment && (
                  <p className="text-xs text-slate-700 leading-relaxed">{rev.comment}</p>
                )}

                {(rev.behaviorRating || rev.waitingTimeRating) && (
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 pt-1">
                    {rev.behaviorRating && (
                      <span>{language === 'bn' ? 'আচরণ:' : 'Behavior:'} <strong>{rev.behaviorRating}/5</strong></span>
                    )}
                    {rev.waitingTimeRating && (
                      <span>{language === 'bn' ? 'অপেক্ষার সময়:' : 'Waiting Time:'} <strong>{rev.waitingTimeRating}/5</strong></span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
