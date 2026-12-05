import React, { useState, useEffect } from 'react';
import type { Appointment, Review } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import {
  Calendar, Clock, MapPin, AlertCircle,
  RefreshCw, Phone, LogOut, Star, BadgeCheck
} from 'lucide-react';
import { DoctorAvatar } from '../components/DoctorAvatar.tsx';

interface PatientDashboardPageProps {
  onLogoutRedirect?: () => void;
}

export const PatientDashboardPage: React.FC<PatientDashboardPageProps> = ({ onLogoutRedirect }) => {
  const { language, t, user, getAuthHeaders, logout, notify } = useApp();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [reviewedAptIds, setReviewedAptIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cancelModalApt, setCancelModalApt] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Verified Review Modal state
  const [reviewModalApt, setReviewModalApt] = useState<Appointment | null>(null);
  const [overallRating, setOverallRating] = useState(5);
  const [behaviorRating, setBehaviorRating] = useState(5);
  const [waitingTimeRating, setWaitingTimeRating] = useState(4);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const fetchAppointments = async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/patient/dashboard', {
        credentials: 'include',
        headers: getAuthHeaders()
      });
      if (res.status === 401 || res.status === 403) {
        setAuthError(
          language === 'bn'
            ? 'আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
            : 'Your session has expired or is unauthorized. Please log in again.'
        );
        setAppointments([]);
        return;
      }
      const data = await res.json();
      if (Array.isArray(data?.appointments)) {
        setAppointments(data.appointments);
      } else if (Array.isArray(data?.data)) {
        setAppointments(data.data);
      }
      if (Array.isArray(data?.reviews)) {
        setReviewedAptIds(new Set((data.reviews as Review[]).map(r => r.appointmentId)));
      }
    } catch (err) {
      console.error('Error fetching appointments', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalApt) return;
    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/doctors/${encodeURIComponent(reviewModalApt.doctorId)}/reviews`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          appointmentId: reviewModalApt.id,
          overallRating,
          behaviorRating,
          waitingTimeRating,
          comment: reviewComment.trim()
        })
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error || 'Unable to submit review', 'error');
        return;
      }
      notify(language === 'bn' ? 'আপনার যাচাইকৃত রিভিউ জমা হয়েছে' : 'Verified patient review submitted!', 'success');
      setReviewModalApt(null);
      setReviewComment('');
      fetchAppointments();
    } catch {
      notify(language === 'bn' ? 'রিভিউ জমা দিতে সমস্যা হয়েছে' : 'Failed to submit review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'patient') {
      fetchAppointments();
    }
  }, [user]);

  const handleCancel = async () => {
    if (!cancelModalApt) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/appointments/${cancelModalApt.id}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          status: 'Cancelled',
          reason: cancelReason || 'Cancelled by patient'
        })
      });

      if (res.ok) {
        notify(
          language === 'bn' ? 'অনুরোধটি সফলভাবে বাতিল করা হয়েছে' : 'Appointment request cancelled',
          'info'
        );
        setCancelModalApt(null);
        setCancelReason('');
        fetchAppointments();
      } else {
        const errData = await res.json().catch(() => ({}));
        notify(errData?.error || (language === 'bn' ? 'বাতিল করা যায়নি' : 'Failed to cancel appointment'), 'error');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setCancelling(false);
    }
  };

  const getStatusBadge = (status: Appointment['status']) => {
    switch (status) {
      case 'Confirmed':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Pending':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'Rescheduled':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Cancelled':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'Completed':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Patient Profile Header */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4 text-center sm:text-left">
          <div className="w-16 h-16 rounded-2xl bg-teal-600 text-white flex items-center justify-center font-bold text-2xl shadow-sm">
            {user?.name?.charAt(0) || 'P'}
          </div>
          <div>
            <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider">
              {t.patientPortal}
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {user?.name || 'Patient'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center justify-center sm:justify-start gap-1.5">
              <Phone className="w-3.5 h-3.5 text-teal-600" />
              <span className="font-mono font-semibold text-slate-700">{user?.phone}</span>
              {user?.email && <span className="text-slate-400">• {user.email}</span>}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchAppointments}
            className="flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-teal-600" />
            <span>{language === 'bn' ? 'রিফ্রেশ করুন' : 'Refresh List'}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onLogoutRedirect?.();
            }}
            className="flex items-center gap-2 px-4 py-2 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.logout}</span>
          </button>
        </div>
      </div>

      {authError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      {/* Appointments List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {t.myBookings}
          </h2>
          <span className="text-xs font-bold text-teal-700 bg-teal-50 px-3 py-1 rounded-full border border-teal-200/60">
            {appointments.length} {language === 'bn' ? 'টি সিরিয়াল' : 'Requests'}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">
            {t.loading}
          </div>
        ) : appointments.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 text-slate-500 space-y-2">
            <Calendar className="w-10 h-10 mx-auto text-slate-300" />
            <p className="text-sm font-semibold">{t.noBookingsYet}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {appointments.map(apt => (
              <div
                key={apt.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <DoctorAvatar
                    gender={apt.doctorGender}
                    doctorName={language === 'bn' ? apt.doctorNameBn : apt.doctorNameEn}
                    size="md"
                    className="mt-0.5"
                  />
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-md">
                        #{apt.appointmentNumber}
                      </span>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getStatusBadge(apt.status)}`}>
                        {t[apt.status] || apt.status}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Time Zone: {apt.timeZone}
                      </span>
                    </div>

                    <h3 className="font-bold text-slate-900 text-base">
                      {language === 'bn' ? apt.doctorNameBn : apt.doctorNameEn}
                    </h3>
                    <div className="text-xs text-teal-700 font-medium">
                      {apt.doctorDepartment}
                    </div>

                    <div className="flex flex-wrap gap-4 text-xs text-slate-600 pt-1">
                      <span className="flex items-center gap-1 font-semibold text-slate-800">
                        <Calendar className="w-3.5 h-3.5 text-teal-600" />
                        {apt.appointmentDate}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-teal-600" />
                        {apt.slotTime}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-teal-600" />
                        {language === 'bn' ? apt.chamberNameBn : apt.chamberNameEn}
                      </span>
                    </div>

                    {apt.rescheduleReason && (
                      <div className="p-2 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800 mt-2">
                        <strong>{language === 'bn' ? 'সময় পরিবর্তনের কারণ:' : 'Reschedule Note:'}</strong> {apt.rescheduleReason}
                      </div>
                    )}

                    {apt.cancelReason && (
                      <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 mt-2">
                        <strong>{language === 'bn' ? 'বাতিলের কারণ:' : 'Cancel Reason:'}</strong> {apt.cancelReason}
                      </div>
                    )}
                  </div>
                </div>

                {/* Cancel or Verified Review action */}
                <div className="shrink-0 flex items-center gap-2 w-full md:w-auto">
                  {(apt.status === 'Pending' || apt.status === 'Confirmed' || apt.status === 'Rescheduled') && (
                    <button
                      onClick={() => setCancelModalApt(apt)}
                      className="w-full md:w-auto px-4 py-2 border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-bold rounded-xl transition cursor-pointer"
                    >
                      {t.cancelAppointment}
                    </button>
                  )}
                  {apt.status === 'Completed' && (
                    reviewedAptIds.has(apt.id) ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 text-xs font-bold">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        {language === 'bn' ? 'রিভিউ দেওয়া হয়েছে' : 'Reviewed'}
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          setOverallRating(5);
                          setBehaviorRating(5);
                          setWaitingTimeRating(4);
                          setReviewComment('');
                          setReviewModalApt(apt);
                        }}
                        className="w-full md:w-auto px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'রিভিউ দিন' : 'Write Review'}</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cancellation confirmation modal */}
      {cancelModalApt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">
              {t.confirmCancelTitle}
            </h3>
            <p className="text-xs text-slate-600">
              {t.confirmCancelDesc}
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.cancelReasonPrompt}
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={language === 'bn' ? 'যেমন: অন্য জরুরি কাজ পড়ে গেছে...' : 'e.g. Schedule conflict or feeling better...'}
                rows={2}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalApt(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                {t.keepAppointment}
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancel}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs"
              >
                {cancelling ? t.loading : t.confirmCancelBtn}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Verified Patient Review Modal */}
      {reviewModalApt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSubmitReview}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl border border-slate-200"
          >
            <div>
              <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider">
                {language === 'bn' ? 'যাচাইকৃত রোগীর রিভিউ' : 'Verified Patient Review'}
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-0.5">
                {language === 'bn' ? reviewModalApt.doctorNameBn : reviewModalApt.doctorNameEn}
              </h3>
              <p className="text-xs text-slate-500">
                #{reviewModalApt.appointmentNumber} • {reviewModalApt.appointmentDate}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {language === 'bn' ? 'সামগ্রিক রেটিং *' : 'Overall Rating *'}
              </label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setOverallRating(val)}
                    className="p-1 cursor-pointer"
                  >
                    <Star className={`w-6 h-6 ${val <= overallRating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'bn' ? 'ডাক্তারের আচরণ' : 'Doctor Behavior'}
                </label>
                <select
                  value={behaviorRating}
                  onChange={(e) => setBehaviorRating(Number(e.target.value))}
                  className="w-full p-2 border border-slate-300 rounded-xl bg-white"
                >
                  {[5, 4, 3, 2, 1].map(v => <option key={v} value={v}>{v} / 5</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'bn' ? 'অপেক্ষার সময়' : 'Waiting Time'}
                </label>
                <select
                  value={waitingTimeRating}
                  onChange={(e) => setWaitingTimeRating(Number(e.target.value))}
                  className="w-full p-2 border border-slate-300 rounded-xl bg-white"
                >
                  {[5, 4, 3, 2, 1].map(v => <option key={v} value={v}>{v} / 5</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {language === 'bn' ? 'মতামত (ঐচ্ছিক)' : 'Review Comment (Optional)'}
              </label>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={language === 'bn' ? 'আপনার পরামর্শের অভিজ্ঞতা লিখুন...' : 'Share your consultation experience...'}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewModalApt(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={submittingReview}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                {submittingReview ? t.loading : (language === 'bn' ? 'রিভিউ জমা দিন' : 'Submit Review')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
