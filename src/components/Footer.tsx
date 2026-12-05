import React from 'react';
import { useApp } from '../context/AppContext.tsx';
import { PhoneCall, ShieldCheck } from 'lucide-react';

interface FooterProps {
  onNavigate: (page: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { language, t } = useApp();

  return (
    <footer className="bg-slate-900 text-slate-300 mt-16 pt-12 pb-8 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Emergency Helpline Banner */}
        <div className="mb-10 p-4 rounded-2xl bg-rose-950/40 border border-rose-800/60 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-600/30 text-rose-400 flex items-center justify-center shrink-0">
              <PhoneCall className="w-5 h-5 text-rose-300" />
            </div>
            <div>
              <h4 className="text-white text-sm font-bold">
                {language === 'bn'
                  ? 'জরুরি চিকিৎসা সেবা: ৯৯৯ এ কল করুন'
                  : 'Medical Emergency: Call 999 Immediately'}
              </h4>
              <p className="text-xs text-rose-200/80">
                {language === 'bn'
                  ? 'তীব্র শ্বাসকষ্ট, বুকে ব্যথা বা মারাত্মক অসুস্থতায় অবিলম্বে নিকটস্থ হাসপাতালের জরুরি বিভাগে যান।'
                  : 'For acute emergencies, severe chest pain, or breathing distress, contact emergency medical response immediately.'}
              </p>
            </div>
          </div>
          <a
            href="tel:999"
            className="shrink-0 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition"
          >
            999 National Helpline
          </a>
        </div>

        {/* 4-Column Footer Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-10">
          {/* Column 1: Brand & BMDC */}
          <div className="md:col-span-1">
            <h3 className="text-white font-extrabold text-lg flex items-center gap-2 mb-3">
              Find Doctor <span className="text-teal-400 font-bn">ডাক্তার</span>
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {language === 'bn'
                ? 'বাংলাদেশের বিভিন্ন জেলা ও বিভাগের নির্ভরযোগ্য বিশেষজ্ঞ ডাক্তার, চেম্বার সময়সূচি ও অ্যাপয়েন্টমেন্ট রিকুয়েস্টের উন্মুক্ত প্ল্যাটফর্ম।'
                : 'A transparent, bilingual directory and appointment request platform for finding medical specialists across Bangladesh.'}
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs text-teal-400 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {language === 'bn'
                  ? 'বিএমডিসি ভেরিফিকেশন ট্র্যাকিং'
                  : 'BMDC Verification Tracking'}
              </span>
            </div>
          </div>

          {/* Column 2: Platform Links */}
          <div>
            <h4 className="text-white text-xs font-bold uppercase tracking-wider mb-3">
              {language === 'bn' ? 'গুরুত্বপূর্ণ লিঙ্ক' : 'Platform Links'}
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('doctors')}
                  className="hover:text-teal-400 transition cursor-pointer"
                >
                  {t.directoryTitle}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('facilities')}
                  className="hover:text-teal-400 transition cursor-pointer"
                >
                  {t.hospitalsTitle}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('symptom-guide')}
                  className="hover:text-teal-400 transition cursor-pointer"
                >
                  {t.symptomGuideTitle}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('patient-dashboard')}
                  className="hover:text-teal-400 transition cursor-pointer"
                >
                  {t.patientPortal}
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Standards & Privacy */}
          <div>
            <h4 className="text-white text-xs font-bold uppercase tracking-wider mb-3">
              {language === 'bn' ? 'নীতিমালা ও যাচাই' : 'Standards & Privacy'}
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="hover:text-teal-400 transition cursor-pointer"
                >
                  {language === 'bn'
                    ? 'আমাদের যাচাইকরণ প্রক্রিয়া'
                    : 'Verification Methodology'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="hover:text-teal-400 transition cursor-pointer"
                >
                  {language === 'bn' ? 'যোগাযোগ ও সাপোর্ট' : 'Contact Support'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="hover:text-teal-400 transition cursor-pointer"
                >
                  {language === 'bn'
                    ? 'গোপনীয়তা ও ডেটা সুরক্ষা'
                    : 'Privacy Protection'}
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: Map & Geodata */}
          <div>
            <h4 className="text-white text-xs font-bold uppercase tracking-wider mb-3">
              {language === 'bn' ? 'ম্যাপ ও তথ্যসূত্র' : 'Map & Geodata'}
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed mb-3">
              {language === 'bn'
                ? 'ম্যাপের জন্য ওপেনস্ট্রিটম্যাপ ও লিফলেট প্রযুক্তি ব্যবহৃত হয়েছে। জিপিএস সমন্বয় ও রুট নির্দেশনা গুগল ম্যাপের মাধ্যমে প্রদত্ত।'
                : 'Mapping powered by OpenStreetMap contributors & Leaflet. Directions provided via safe Google Maps endpoints.'}
            </p>
            <div className="text-[11px] text-slate-400">{t.osmAttribution}</div>
          </div>
        </div>

        {/* Bottom Copyright & Disclaimer */}
        <div className="pt-8 border-t border-slate-800 text-center text-xs text-slate-400 space-y-2">
          <p>
            {language === 'bn'
              ? '© ২০২৬ Find Doctor Bangladesh | ডাক্তার খুঁজুন। সর্বস্বত্ব সংরক্ষিত।'
              : '© 2026 Find Doctor Bangladesh. All rights reserved.'}
          </p>
          <p className="text-[11px] text-slate-400">
            {language === 'bn'
              ? 'প্ল্যাটফর্মে প্রদর্শিত ডাক্তারদের তথ্য কেবল রোগীদের সহজে সেবা পাওয়ার জন্য। কোনো প্রকার চিকিৎসাগত অবহেলার জন্য প্ল্যাটফর্ম দায়বদ্ধ নয়।'
              : 'Doctor records and chamber schedules are provided for patient informational access and appointment booking.'}
          </p>
        </div>
      </div>
    </footer>
  );
};
