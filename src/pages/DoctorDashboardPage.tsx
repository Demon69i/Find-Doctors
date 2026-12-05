import React, { useState, useEffect } from 'react';
import type { Doctor, Appointment, Chamber, Schedule } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import { 
  Stethoscope, Calendar, Clock, Check, X, 
  AlertCircle, Edit, MapPin, User, Phone, CheckCircle2 
} from 'lucide-react';
import { DoctorAvatar } from '../components/DoctorAvatar.tsx';

interface DoctorDashboardProps {
  doctors: Doctor[];
  onDoctorUpdated?: () => void;
}

export const DoctorDashboardPage: React.FC<DoctorDashboardProps> = ({ doctors, onDoctorUpdated }) => {
  const { language, t, user, getAuthHeaders, notify } = useApp();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  // Selected doctor: user's assigned doctor or first doctor in directory
  const assignedDoctor = doctors.find(d => d.id === user?.assignedDoctorId) || doctors[0];

  // Modals for reschedule / cancel / leave
  const [rescheduleApt, setRescheduleApt] = useState<Appointment | null>(null);
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newSlotTime, setNewSlotTime] = useState('19:00');

  const [cancelApt, setCancelApt] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveText, setLeaveText] = useState(assignedDoctor?.onLeave || '');
  const [savingLeave, setSavingLeave] = useState(false);

  const fetchDoctorAppointments = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/doctor/dashboard', {
        credentials: 'include',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (Array.isArray(data?.appointments)) {
        setAppointments(data.appointments);
      } else if (Array.isArray(data?.data)) {
        setAppointments(data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'doctor') {
      fetchDoctorAppointments();
    }
  }, [user]);

  const updateStatus = async (
    id: string,
    status: Appointment['status'],
    reason?: string,
    extra?: { newDate?: string; newSlotTime?: string }
  ) => {
    try {
      const res = await fetch(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ status, reason, ...extra })
      });

      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(
          language === 'bn' 
            ? `অনুরোধের স্ট্যাটাস ${status} এ পরিবর্তন করা হয়েছে` 
            : `Appointment marked as ${status}`,
          'success'
        );
        fetchDoctorAppointments();
        setRescheduleApt(null);
        setRescheduleReason('');
        setCancelApt(null);
        setCancelReason('');
      } else {
        notify(json.error || 'Failed to update appointment status', 'error');
      }
    } catch (err) {
      console.error(err);
      notify('Network error while updating appointment', 'error');
    }
  };

  const persistLeave = async (nextLeave: string | null) => {
    if (!assignedDoctor) return;
    setSavingLeave(true);
    try {
      const res = await fetch(`/api/doctors/${encodeURIComponent(assignedDoctor.id)}/leave`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ onLeave: nextLeave })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(json.error || 'Failed to update leave status', 'error');
        return;
      }
      notify(
        nextLeave
          ? (language === 'bn' ? 'ছুটি / বন্ধের নোটিশ সফলভাবে সংরক্ষিত হয়েছে' : 'Leave status saved to server')
          : (language === 'bn' ? 'ছুটির নোটিশ প্রত্যাহার করা হয়েছে' : 'Leave status cleared'),
        'success'
      );
      setLeaveModalOpen(false);
      onDoctorUpdated?.();
    } catch {
      notify('Failed to update leave status', 'error');
    } finally {
      setSavingLeave(false);
    }
  };

  const handleSaveLeave = () => {
    persistLeave(leaveText.trim() ? leaveText.trim() : null);
  };

  if (!assignedDoctor) {
    return <div className="p-8 text-center text-xs text-slate-500">No doctor record found.</div>;
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Doctor & Chamber Overview Header */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <DoctorAvatar
            gender={assignedDoctor.gender}
            doctorName={language === 'bn' ? assignedDoctor.nameBn : assignedDoctor.nameEn}
            size="lg"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider">
                {t.doctorDashboardTitle}
              </span>
              {assignedDoctor.bmdcVerified && (
                <span className="bg-teal-50 text-teal-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-teal-200">
                  BMDC Verified
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {language === 'bn' ? assignedDoctor.nameBn : assignedDoctor.nameEn}
            </h1>
            <p className="text-xs text-slate-500">
              {assignedDoctor.department} • BMDC: {assignedDoctor.bmdcRegNo}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            onClick={() => setLeaveModalOpen(true)}
            className="flex-1 md:flex-none px-4 py-2 border border-amber-300 hover:bg-amber-50 text-amber-800 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{assignedDoctor.onLeave ? (language === 'bn' ? 'ছুটি পরিবর্তন' : 'Edit Leave') : t.closureLeave}</span>
          </button>
        </div>
      </div>

      {/* On Leave Notice Banner */}
      {assignedDoctor.onLeave && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              <strong>{language === 'bn' ? 'বর্তমান ছুটির নোটিশ:' : 'Active Leave Status:'}</strong> {assignedDoctor.onLeave}
            </span>
          </div>
          <button
            onClick={() => {
              setLeaveText('');
              persistLeave(null);
            }}
            disabled={savingLeave}
            className="text-xs text-amber-800 font-bold hover:underline shrink-0 cursor-pointer"
          >
            {language === 'bn' ? 'ছুটি প্রত্যাহার করুন' : 'Clear Leave'}
          </button>
        </div>
      )}

      {/* Chamber Schedules Overview */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          {t.manageSchedule}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assignedDoctor.chambers.map(ch => (
            <div key={ch.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    {language === 'bn' ? ch.chamberNameBn : ch.chamberNameEn}
                  </h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 text-teal-600" />
                    <span>{language === 'bn' ? ch.addressBn : ch.addressEn}</span>
                  </p>
                </div>
                <span className="font-extrabold text-teal-700 text-xs">
                  ৳{ch.consultationFee}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  {t.sittingSchedule}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ch.schedules.map(sch => (
                    <span
                      key={sch.id}
                      className="text-[11px] bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg text-slate-700 font-medium"
                    >
                      {language === 'bn' ? sch.dayOfWeekBn : sch.dayOfWeek}: {sch.startTime}-{sch.endTime}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Patient Appointment Requests */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {t.upcomingRequests}
          </h2>
          <span className="text-xs font-semibold text-slate-500">
            {appointments.length} {language === 'bn' ? 'টি অনুরোধ' : 'total'}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">{t.loading}</div>
        ) : appointments.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-500 text-xs">
            No patient appointment requests found.
          </div>
        ) : (
          <div className="space-y-3">
            {appointments.map(apt => (
              <div
                key={apt.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                      #{apt.appointmentNumber}
                    </span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                      apt.status === 'Confirmed' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                      apt.status === 'Pending' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                      'bg-slate-100 text-slate-700 border-slate-200'
                    }`}>
                      {t[apt.status] || apt.status}
                    </span>
                  </div>

                  <h4 className="font-bold text-slate-900 text-sm">
                    {apt.patientName} ({apt.patientAge}y, {apt.patientGender})
                  </h4>
                  <div className="text-xs text-slate-600 flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-teal-600" />
                    <span>{apt.patientPhone}</span>
                    {apt.patientEmail && <span>• {apt.patientEmail}</span>}
                  </div>

                  <div className="text-xs text-slate-600 flex items-center gap-3 pt-1">
                    <span><strong>Date:</strong> {apt.appointmentDate} at {apt.slotTime}</span>
                    <span><strong>Chamber:</strong> {apt.chamberNameEn}</span>
                  </div>

                  {apt.notes && (
                    <div className="text-xs text-slate-500 italic pt-1">
                      Reason: "{apt.notes}"
                    </div>
                  )}
                </div>

                {/* Status action buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
                  {apt.status === 'Pending' && (
                    <button
                      onClick={() => updateStatus(apt.id, 'Confirmed')}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.actionConfirm}</span>
                    </button>
                  )}

                  {apt.status !== 'Completed' && apt.status !== 'Cancelled' && apt.status !== 'No-show' && (
                    <>
                      <button
                        onClick={() => {
                          setRescheduleApt(apt);
                          setNewDate(apt.appointmentDate);
                          setNewSlotTime(apt.slotTime);
                          setRescheduleReason('');
                        }}
                        className="px-3 py-1.5 border border-blue-300 hover:bg-blue-50 text-blue-700 font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        {t.actionReschedule}
                      </button>
                      <button
                        onClick={() => updateStatus(apt.id, 'Completed')}
                        className="px-3 py-1.5 border border-purple-300 hover:bg-purple-50 text-purple-700 font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        {t.actionComplete}
                      </button>
                      <button
                        onClick={() => updateStatus(apt.id, 'No-show', 'Patient did not arrive')}
                        className="px-3 py-1.5 border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        {language === 'bn' ? 'অনুপস্থিত' : 'No-show'}
                      </button>
                      <button
                        onClick={() => {
                          setCancelApt(apt);
                          setCancelReason('');
                        }}
                        className="px-3 py-1.5 border border-rose-300 hover:bg-rose-50 text-rose-700 font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        {t.actionCancel}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reschedule Modal */}
      {rescheduleApt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">{t.actionReschedule}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'bn' ? 'নতুন তারিখ' : 'New Date'}
                </label>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'bn' ? 'নতুন সময়' : 'New Time Slot'}
                </label>
                <select
                  value={newSlotTime}
                  onChange={(e) => setNewSlotTime(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-xl text-xs bg-white"
                >
                  <option value="17:00">5:00 PM</option>
                  <option value="17:30">5:30 PM</option>
                  <option value="18:00">6:00 PM</option>
                  <option value="18:30">6:30 PM</option>
                  <option value="19:00">7:00 PM</option>
                  <option value="19:30">7:30 PM</option>
                  <option value="20:00">8:00 PM</option>
                  <option value="20:30">8:30 PM</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {language === 'bn' ? 'সময় পরিবর্তনের কারণ' : 'Reason for Rescheduling'}
              </label>
              <input
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="e.g. Doctor attending an emergency OT"
                className="w-full p-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setRescheduleApt(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => updateStatus(rescheduleApt.id, 'Rescheduled', rescheduleReason, { newDate, newSlotTime })}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {cancelApt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">
              {language === 'bn' ? 'অ্যাপয়েন্টমেন্ট বাতিল করুন' : 'Cancel Appointment'}
            </h3>
            <p className="text-xs text-slate-500">
              #{cancelApt.appointmentNumber} — {cancelApt.patientName} ({cancelApt.appointmentDate} {cancelApt.slotTime})
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {language === 'bn' ? 'বাতিলের কারণ' : 'Cancellation Reason'}
              </label>
              <textarea
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={language === 'bn' ? 'যেমন: চেম্বার সময়সূচি পরিবর্তন' : 'e.g. Chamber session unavailable'}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setCancelApt(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => updateStatus(cancelApt.id, 'Cancelled', cancelReason || 'Cancelled by doctor')}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                {t.confirmCancelBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leave Modal */}
      {leaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">{t.closureLeave}</h3>
            <p className="text-xs text-slate-500">
              Specify your leave schedule so patients know when you will be unavailable.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Leave Description / Date</label>
              <input
                type="text"
                value={leaveText}
                onChange={(e) => setLeaveText(e.target.value)}
                placeholder="e.g. Yes - until 15 Oct 2026 or On Leave"
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setLeaveModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                {t.cancel}
              </button>
              <button
                onClick={handleSaveLeave}
                className="px-4 py-2 bg-teal-600 text-white font-bold text-xs rounded-xl"
              >
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
