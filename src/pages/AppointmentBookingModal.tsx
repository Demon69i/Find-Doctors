import React, { useState, useEffect, useCallback } from 'react';
import type { Doctor, AppointmentSlotOption } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import { 
  X, Calendar, Clock, User, CheckCircle, 
  AlertCircle, Building, Loader2 
} from 'lucide-react';
import { DoctorAvatar } from '../components/DoctorAvatar.tsx';

interface AppointmentBookingModalProps {
  doctor: Doctor;
  initialChamberId?: string;
  onClose: () => void;
  onOpenLogin?: () => void;
  onSuccess: (appointment: any) => void;
}

export const AppointmentBookingModal: React.FC<AppointmentBookingModalProps> = ({
  doctor,
  initialChamberId,
  onClose,
  onOpenLogin,
  onSuccess
}) => {
  const { language, t, user, getAuthHeaders, notify } = useApp();

  const [selectedChamberId, setSelectedChamberId] = useState<string>(
    initialChamberId || doctor.chambers[0]?.id || ''
  );

  // Default to tomorrow or next date
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const [appointmentDate, setAppointmentDate] = useState<string>(tomorrowStr);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [slots, setSlots] = useState<AppointmentSlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState<boolean>(false);
  const [slotsOffDay, setSlotsOffDay] = useState<boolean>(false);
  const [slotsOnLeave, setSlotsOnLeave] = useState<string | null>(null);

  // Patient info (pre-filled if logged in)
  const [patientName, setPatientName] = useState(user?.name || '');
  const [patientPhone, setPatientPhone] = useState(user?.phone || '');
  const [patientEmail, setPatientEmail] = useState(user?.email || '');
  const [patientGender, setPatientGender] = useState<'male' | 'female' | 'other'>('male');
  const [patientAge, setPatientAge] = useState<number>(32);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role === 'patient') {
      if (user.name && !patientName) setPatientName(user.name);
      if (user.phone && !patientPhone) setPatientPhone(user.phone);
      if (user.email && !patientEmail) setPatientEmail(user.email);
    }
  }, [user]);

  const selectedChamber = doctor.chambers.find(c => c.id === selectedChamberId) || doctor.chambers[0];

  const loadAvailableSlots = useCallback(async () => {
    if (!selectedChamber || !appointmentDate) {
      setSlots([]);
      setSelectedSlot('');
      return;
    }
    setSlotsLoading(true);
    setSlotsOffDay(false);
    setSlotsOnLeave(null);
    try {
      const params = new URLSearchParams({
        chamberId: selectedChamber.id,
        date: appointmentDate
      });
      const res = await fetch(`/api/doctors/${encodeURIComponent(doctor.id)}/slots?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        const data = json.data;
        const list: AppointmentSlotOption[] = data?.slots || [];
        setSlots(list);
        setSlotsOffDay(Boolean(data?.isOffDay));
        setSlotsOnLeave(data?.onLeave || null);
        const firstOpen = list.find(s => !s.booked);
        setSelectedSlot(prev => {
          if (prev && list.some(s => s.time === prev && !s.booked)) return prev;
          return firstOpen ? firstOpen.time : '';
        });
      }
    } catch {
      // Fallback to standard evening slots if offline
      const fallback: AppointmentSlotOption[] = [
        { time: '17:00', label: '5:00 PM', available: true, booked: false },
        { time: '17:30', label: '5:30 PM', available: true, booked: false },
        { time: '18:00', label: '6:00 PM', available: true, booked: false },
        { time: '18:30', label: '6:30 PM', available: true, booked: false },
        { time: '19:00', label: '7:00 PM', available: true, booked: false },
        { time: '19:30', label: '7:30 PM', available: true, booked: false }
      ];
      setSlots(fallback);
      setSelectedSlot('18:00');
    } finally {
      setSlotsLoading(false);
    }
  }, [doctor.id, selectedChamber?.id, appointmentDate]);

  useEffect(() => {
    loadAvailableSlots();
  }, [loadAvailableSlots]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Validate phone number (Bangladesh mobile format: 11 digits starting with 01)
    const phoneRegex = /^01[3-9]\d{8}$/;
    const cleanPhone = patientPhone.replace(/[\s-]/g, '');
    if (!phoneRegex.test(cleanPhone)) {
      setErrorMsg(
        language === 'bn' 
          ? 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)' 
          : 'Please enter a valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX)'
      );
      return;
    }

    if (!patientName.trim()) {
      setErrorMsg(language === 'bn' ? 'রোগীর নাম পূরণ করুন' : 'Please provide patient full name');
      return;
    }

    if (!appointmentDate) {
      setErrorMsg(language === 'bn' ? 'তারিখ নির্বাচন করুন' : 'Please select a date');
      return;
    }

    if (!selectedChamber) {
      setErrorMsg(
        language === 'bn'
          ? 'এই ডাক্তারের কোনো সক্রিয় চেম্বার এখনও যুক্ত হয়নি। অনুগ্রহ করে পরে চেষ্টা করুন।'
          : 'No active chamber is listed for this doctor yet. Please check back later.'
      );
      return;
    }

    if (!selectedSlot) {
      setErrorMsg(
        language === 'bn'
          ? 'অনুগ্রহ করে একটি উপলব্ধ সময় স্লট নির্বাচন করুন।'
          : 'Please select an available time slot.'
      );
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          doctorId: doctor.id,
          chamberId: selectedChamber.id,
          patientUserId: user?.id || 'usr-patient-guest',
          patientName: patientName.trim(),
          patientPhone: cleanPhone,
          patientEmail: patientEmail.trim() || undefined,
          patientGender,
          patientAge,
          appointmentDate,
          slotTime: selectedSlot,
          notes: notes.trim() || undefined
        })
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 409 && data?.code === 'SLOT_UNAVAILABLE') {
          loadAvailableSlots();
        }
        throw new Error(data.error || 'Failed to submit appointment request');
      }

      setBookingSuccess({ ...data.data, sms: data.sms });
      onSuccess(data.data);
      notify(
        language === 'bn'
          ? `সিরিয়াল অনুরোধ গ্রহণ করা হয়েছে (নম্বর: ${data.data.appointmentNumber})`
          : `Appointment request submitted (Serial: ${data.data.appointmentNumber})`,
        'success'
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Error creating appointment request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden relative my-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-700 to-teal-800 text-white p-5 flex items-start justify-between">
          <div className="flex items-center gap-3.5">
            <DoctorAvatar
              gender={doctor.gender}
              doctorName={language === 'bn' ? doctor.nameBn : doctor.nameEn}
              size="md"
              className="bg-teal-50 border-white/20 shrink-0"
            />
            <div>
              <span className="text-teal-200 text-xs font-semibold uppercase tracking-wider block mb-0.5">
                {t.bookTitle}
              </span>
              <h3 className="text-lg font-bold leading-tight">
                {language === 'bn' ? doctor.nameBn : doctor.nameEn}
              </h3>
              <p className="text-teal-100 text-xs mt-0.5">
                {doctor.department} • {doctor.currentWorkplaceEn}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/80 hover:text-white p-1 rounded-xl hover:bg-white/10 transition shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success screen */}
        {bookingSuccess ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-16 h-16 bg-teal-100 text-teal-700 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle className="w-10 h-10" />
            </div>

            <div>
              <h4 className="text-xl font-extrabold text-slate-900">
                {t.requestSuccessTitle}
              </h4>
              <p className="text-xs text-slate-600 mt-1">
                {t.requestSuccessDesc}
              </p>
              <div className="my-3 inline-block bg-teal-50 border border-teal-200 px-4 py-2 rounded-xl text-teal-800 font-mono text-base font-bold tracking-wider">
                {bookingSuccess.appointmentNumber}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-left text-xs space-y-2 text-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-500">{language === 'bn' ? 'স্ট্যাটাস:' : 'Status:'}</span>
                <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                  {t.appointmentPendingBadge}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{language === 'bn' ? 'তারিখ ও সময়:' : 'Date & Time:'}</span>
                <span className="font-semibold">{bookingSuccess.appointmentDate} at {bookingSuccess.slotTime}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{language === 'bn' ? 'চেম্বার:' : 'Chamber:'}</span>
                <span className="font-semibold">{bookingSuccess.chamberNameEn}</span>
              </div>
              {bookingSuccess.consultationFee && (
                <div className="flex justify-between">
                  <span className="text-slate-500">{t.consultationFee}:</span>
                  <span className="font-bold text-teal-700">৳{bookingSuccess.consultationFee}</span>
                </div>
              )}
              <div className="flex justify-between items-center text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                <span>{language === 'bn' ? 'বিজ্ঞপ্তি:' : 'Notification:'}</span>
                <span className="font-semibold text-slate-600">
                  {bookingSuccess.sms?.sent
                    ? 'SMS notification dispatched'
                    : (language === 'bn' ? 'ইন-অ্যাপ সিরিয়াল সক্রিয় (এসএমএস অনির্ধারিত)' : 'In-app tracking active (SMS unconfigured)')}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              {t.appointmentNotice}
            </p>

            <button
              onClick={onClose}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-3 rounded-2xl text-sm transition shadow-sm"
            >
              {language === 'bn' ? 'ঠিক আছে' : 'Done'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Authentication notice if guest */}
            {!user && onOpenLogin && (
              <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-teal-900 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>
                    {language === 'bn' 
                      ? 'আপনার সিরিয়াল ইতিহাস সংরক্ষণ করতে মোবাইল নম্বর দিয়ে লগইন করুন' 
                      : 'Log in with your mobile number to track your appointment history'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="bg-teal-600 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg hover:bg-teal-700 shrink-0 cursor-pointer"
                >
                  {language === 'bn' ? 'রোগী লগইন' : 'Patient Login'}
                </button>
              </div>
            )}

            {/* 1. Chamber Selection */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                <Building className="w-4 h-4 text-teal-600" />
                <span>{t.stepChamber}</span>
              </label>

              <div className="space-y-2">
                {doctor.chambers.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                    {language === 'bn'
                      ? 'এই ডাক্তারের চেম্বারের সময়সূচি এখনও যুক্ত হয়নি। বিস্তারিত প্রোফাইল থেকে অফিসিয়াল যোগাযোগের তথ্য দেখুন।'
                      : 'No chamber schedule is listed for this doctor yet. Please check the doctor profile for official contact information.'}
                  </div>
                ) : (
                  doctor.chambers.map(ch => (
                    <label
                      key={ch.id}
                      className={`block p-3 rounded-xl border text-xs cursor-pointer transition ${
                        selectedChamberId === ch.id
                          ? 'border-teal-500 bg-teal-50/60 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <input
                            type="radio"
                            name="chamber"
                            value={ch.id}
                            checked={selectedChamberId === ch.id}
                            onChange={() => setSelectedChamberId(ch.id)}
                            className="mt-0.5 text-teal-600 focus:ring-teal-500"
                          />
                          <div>
                            <div className="font-bold text-slate-900">
                              {language === 'bn' ? ch.chamberNameBn : ch.chamberNameEn}
                            </div>
                            <div className="text-slate-500 text-[11px] mt-0.5">
                              {language === 'bn' ? ch.addressBn : ch.addressEn}
                            </div>
                            {(ch.roomNumber || ch.bookingPhone) && (
                              <div className="text-teal-700 text-[11px] font-medium mt-1">
                                {ch.roomNumber ? `${t.roomNo}: ${ch.roomNumber}` : ''}
                                {ch.roomNumber && ch.bookingPhone ? ' • ' : ''}
                                {ch.bookingPhone ? `${t.serialBooking}: ${ch.bookingPhone}` : ''}
                              </div>
                            )}
                          </div>
                        </div>

                        {ch.consultationFee && (
                          <div className="text-right shrink-0">
                            <span className="font-extrabold text-teal-700 text-sm">
                              ৳{ch.consultationFee}
                            </span>
                            <span className="block text-[10px] text-slate-500">{t.consultationFee}</span>
                          </div>
                        )}
                      </div>
                    </label>
                  ))
                )}
              </div>
            </div>

            {/* 2. Date & Live Available Time Slots */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-teal-600" />
                  <span>{t.selectDatePrompt}</span>
                </label>
                <input
                  type="date"
                  value={appointmentDate}
                  min={tomorrowStr}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-teal-600" />
                    <span>{t.availableSlots}</span>
                  </span>
                  {!slotsLoading && slots.length > 0 && (
                    <span className="text-[11px] font-medium text-slate-500">
                      {slots.filter(s => !s.booked).length} / {slots.length}{' '}
                      {language === 'bn' ? 'স্লট খালি' : 'available'}
                    </span>
                  )}
                </label>

                {slotsLoading ? (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                    <span>{language === 'bn' ? 'সময় স্লট লোড হচ্ছে...' : 'Checking live slot availability...'}</span>
                  </div>
                ) : slotsOnLeave ? (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    {language === 'bn' ? `ডাক্তার বর্তমানে ছুটিতে আছেন: ${slotsOnLeave}` : `Doctor is currently on leave: ${slotsOnLeave}`}
                  </div>
                ) : slotsOffDay || slots.length === 0 ? (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    {language === 'bn'
                      ? 'নির্বাচিত তারিখে এই চেম্বারে কোনো স্লট নেই। অনুগ্রহ করে অন্য তারিখ নির্বাচন করুন।'
                      : 'No consultation slots available on the selected date. Please pick another day.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {slots.map(slot => {
                      const isSelected = selectedSlot === slot.time && !slot.booked;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={slot.booked}
                          onClick={() => setSelectedSlot(slot.time)}
                          className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition text-center ${
                            slot.booked
                              ? 'bg-slate-100 border-slate-200 text-slate-400 line-through cursor-not-allowed'
                              : isSelected
                              ? 'bg-teal-600 border-teal-600 text-white shadow-xs cursor-pointer'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-teal-400 hover:bg-teal-50/40 cursor-pointer'
                          }`}
                        >
                          <div>{slot.label}</div>
                          {slot.booked && (
                            <span className="block text-[9px] font-semibold no-underline text-rose-500">
                              {language === 'bn' ? 'বুকড' : 'Booked'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 3. Patient Details */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                {t.stepPatient}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.patientFullName} *
                </label>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder={language === 'bn' ? 'যেমন: মোহাম্মদ রহিম' : 'e.g. Mohammad Rahim'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.patientPhoneLabel} *
                  </label>
                  <input
                    type="tel"
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.patientGenderLabel}
                    </label>
                    <select
                      value={patientGender}
                      onChange={(e: any) => setPatientGender(e.target.value)}
                      className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none bg-white"
                    >
                      <option value="male">{t.male}</option>
                      <option value="female">{t.female}</option>
                      <option value="other">{t.other}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.patientAgeLabel}
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="110"
                      value={patientAge}
                      onChange={(e) => setPatientAge(parseInt(e.target.value, 10) || 30)}
                      className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.reasonForVisit}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={language === 'bn' ? 'যেমন: নিয়মিত চেকআপ, প্রেসার বা বুক ধড়ফড়' : 'e.g. Routine checkup, chronic back pain'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Disclaimer notice */}
            <div className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-xl text-[11px] text-amber-800 leading-relaxed">
              {t.appointmentNotice}
            </div>

            {/* Submit button */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 sm:flex-none px-6 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition shadow-sm"
              >
                {submitting ? t.loading : t.submitRequest}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
