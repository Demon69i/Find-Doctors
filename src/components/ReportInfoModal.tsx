import React, { useState } from 'react';
import type { Doctor } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import { X, AlertTriangle, CheckCircle } from 'lucide-react';

interface ReportInfoModalProps {
  doctor: Doctor;
  onClose: () => void;
}

export const ReportInfoModal: React.FC<ReportInfoModalProps> = ({ doctor, onClose }) => {
  const { language, t, notify } = useApp();
  const [issueType, setIssueType] = useState('wrong_schedule');
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctorId: doctor.id,
          doctorName: doctor.nameEn,
          issueType,
          description: description.trim(),
          reporterName: reporterName.trim() || 'Anonymous User',
          reporterContact: reporterContact.trim() || 'Not provided'
        })
      });

      if (res.ok) {
        setDone(true);
        notify(
          language === 'bn' 
            ? 'রিপোর্ট সফলভাবে জমা হয়েছে। পর্যালোচনার জন্য ধন্যবাদ।' 
            : 'Report submitted. Thank you for helping keep data accurate.',
          'success'
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-amber-600 text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-200" />
            <h3 className="font-bold text-sm">
              {language === 'bn' ? 'ভুল তথ্য রিপোর্ট করুন' : 'Report Incorrect Information'}
            </h3>
          </div>
          <button onClick={onClose} className="text-white/80 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {done ? (
          <div className="p-6 text-center space-y-3">
            <CheckCircle className="w-12 h-12 text-teal-600 mx-auto" />
            <h4 className="font-bold text-base text-slate-900">
              {language === 'bn' ? 'রিপোর্ট সফলভাবে গৃহীত হয়েছে' : 'Report Received'}
            </h4>
            <p className="text-xs text-slate-500">
              {language === 'bn'
                ? 'আমাদের এডমিন দল তথ্যটি যাচাই করে দ্রুত সংশোধন করবেন।'
                : 'Our administration team will audit the reported data and make corrections.'}
            </p>
            <button
              onClick={onClose}
              className="mt-2 w-full py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl"
            >
              {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
            <div className="text-xs text-slate-600 pb-2 border-b border-slate-100">
              <strong>{language === 'bn' ? 'ডাক্তার:' : 'Doctor:'}</strong> {doctor.nameEn} (
              {language === 'bn' ? doctor.nameBn : ''})
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {language === 'bn' ? 'সমস্যার ধরণ' : 'Type of Issue'}
              </label>
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                <option value="wrong_schedule">{language === 'bn' ? 'ভুল বসার সময়সূচি' : 'Incorrect Sitting Schedule'}</option>
                <option value="wrong_fee">{language === 'bn' ? 'ভুল ভিজিট বা ফি' : 'Incorrect Consultation Fee'}</option>
                <option value="wrong_location">{language === 'bn' ? 'ভুল চেম্বার ঠিকানা / ম্যাপ অবস্থান' : 'Incorrect Address / Map Location'}</option>
                <option value="left_facility">{language === 'bn' ? 'ডাক্তার এই হাসপাতালে আর বসেন না' : 'Doctor no longer practices here'}</option>
                <option value="other">{language === 'bn' ? 'অন্যান্য তথ্য ভুল' : 'Other Inaccuracy'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {language === 'bn' ? 'সঠিক তথ্যের বিবরণ' : 'Description / Correct Information'} *
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder={
                  language === 'bn'
                    ? 'যেমন: ডাক্তার এখন বিকাল ৫টার বদলে সন্ধ্যা ৭টায় বসেন অথবা ফি ১২০০ টাকা...'
                    : 'e.g. Doctor now starts at 7:00 PM or the fee has changed to 1200 BDT...'
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'bn' ? 'আপনার নাম (ঐচ্ছিক)' : 'Your Name (Optional)'}
                </label>
                <input
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'bn' ? 'মোবাইল / ইমেইল (ঐচ্ছিক)' : 'Contact (Optional)'}
                </label>
                <input
                  type="text"
                  value={reporterContact}
                  onChange={(e) => setReporterContact(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl"
              >
                {submitting ? t.loading : (language === 'bn' ? 'রিপোর্ট পাঠান' : 'Submit Report')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
