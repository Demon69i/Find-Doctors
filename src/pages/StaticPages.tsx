import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { ShieldCheck, Mail, Phone, MapPin, CheckCircle, Send, HeartHandshake } from 'lucide-react';

export const AboutPage: React.FC = () => {
  const { language } = useApp();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="text-center space-y-3">
        <span className="text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full uppercase tracking-wider">
          {language === 'bn' ? 'আমাদের লক্ষ্য ও নীতিমালা' : 'Mission & Methodology'}
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          Find Doctor Bangladesh (ডাক্তার খুঁজুন)
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-2xl mx-auto leading-relaxed">
          {language === 'bn'
            ? 'বাংলাদেশের সাধারণ রোগীদের জন্য সঠিক বিশেষজ্ঞ ডাক্তার ও চেম্বারের সময়সূচি খুঁজে পাওয়ার একটি নির্ভরযোগ্য, স্বচ্ছ ও উন্মুক্ত প্ল্যাটফর্ম।'
            : 'A transparent, patient-centric directory providing reliable doctor credentials, verified chamber schedules, and appointment request workflows.'}
        </p>
      </div>

      {/* Verification Pillar Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">
            {language === 'bn' ? 'পেশাগত পরিচয় যাচাইকরণ (BMDC)' : 'Professional Identity Verification'}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {language === 'bn'
              ? 'আমরা বাংলাদেশ মেডিকেল অ্যান্ড ডেন্টাল কাউন্সিল (বিএমডিসি) রেজিস্ট্রেশন নম্বর এবং চিকিৎসকের অর্জিত পোস্ট-গ্র্যাজুয়েট ডিগ্রি (এফসিপিএস, এমডি, এমএস) ক্রস-চেক করি।'
              : 'Every specialist doctor profile undergoes systematic validation against Bangladesh Medical and Dental Council (BMDC) records.'}
          </p>
        </div>

        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <CheckCircle className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">
            {language === 'bn' ? 'চেম্বার ও সময়সূচি অডিট' : 'Chamber Schedule Verification'}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {language === 'bn'
              ? 'চেম্বারের বসার দিন, সময় এবং পরামর্শ ফি নিয়মিত হাসপাতাল ও ডায়াগনস্টিক কর্তৃপক্ষের সাথে সমন্বয় করে হালনাগাদ করা হয়।'
              : 'Sitting days, room numbers, consult fees, and emergency closures are routinely synced with partner diagnostic facilities.'}
          </p>
        </div>
      </div>

      {/* Strict Anti-Ranking Policy */}
      <div className="p-6 rounded-3xl bg-slate-900 text-white space-y-2">
        <h4 className="font-extrabold text-sm text-teal-400">
          {language === 'bn' ? 'কোনো কৃত্রিম র‍্যাঙ্কিং বা "সেরা" ট্যাগ নয়' : 'No Subjective Rankings or "Best Doctor" Labels'}
        </h4>
        <p className="text-xs text-slate-300 leading-relaxed">
          {language === 'bn'
            ? 'আমরা কোনো ডাক্তারকে অর্থ দিয়ে সার্চের শীর্ষে আনি না বা "সেরা ডাক্তার" হিসেবে রেটিং দিই না। রোগীর সুবিধা ও চিকিৎসকের যোগ্যতাই আমাদের একমাত্র ভিত্তি।'
            : 'Find Doctor never sells top-ranking spots or invents subjective stars. Results are strictly filtered by verified location, department, and schedule availability.'}
        </p>
      </div>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { language, t, notify } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSent(true);
    notify(language === 'bn' ? 'বার্তাটি পাঠানো হয়েছে' : 'Message sent successfully', 'success');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-extrabold text-slate-900">
          {language === 'bn' ? 'যোগাযোগ ও সহায়তা' : 'Contact Platform Support'}
        </h1>
        <p className="text-xs text-slate-500">
          {language === 'bn'
            ? 'চেম্বার তালিকাভুক্তি, তথ্য সংশোধন বা যেকোনো সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন'
            : 'For doctor chamber listings, hospital verification, or general queries'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Contact info cards */}
        <div className="md:col-span-5 space-y-4">
          <div className="p-4 bg-white rounded-2xl border border-slate-200 flex items-center gap-3">
            <div className="p-2.5 bg-teal-50 text-teal-700 rounded-xl">
              <Phone className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-semibold uppercase">{language === 'bn' ? 'সাপোর্ট ফোন' : 'Support Hotline'}</div>
              <div className="font-bold text-slate-800 text-xs">+880 9613-787800</div>
            </div>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200 flex items-center gap-3">
            <div className="p-2.5 bg-teal-50 text-teal-700 rounded-xl">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-semibold uppercase">{language === 'bn' ? 'ইমেইল' : 'Email Address'}</div>
              <div className="font-bold text-slate-800 text-xs">support@finddoctor.bd</div>
            </div>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200 flex items-center gap-3">
            <div className="p-2.5 bg-teal-50 text-teal-700 rounded-xl">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-semibold uppercase">{language === 'bn' ? 'অফিস' : 'Head Office'}</div>
              <div className="font-bold text-slate-800 text-xs">Dhanmondi, Dhaka-1205, Bangladesh</div>
            </div>
          </div>
        </div>

        {/* Message form */}
        <div className="md:col-span-7 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
          {sent ? (
            <div className="p-8 text-center space-y-3">
              <CheckCircle className="w-12 h-12 text-teal-600 mx-auto" />
              <h4 className="font-bold text-slate-900 text-sm">
                {language === 'bn' ? 'ধন্যবাদ! আপনার বার্তা গৃহীত হয়েছে।' : 'Message Received!'}
              </h4>
              <p className="text-xs text-slate-500">
                {language === 'bn' ? 'আমাদের প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।' : 'Our support desk will respond shortly.'}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'bn' ? 'আপনার নাম' : 'Full Name'} *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'bn' ? 'ইমেইল বা মোবাইল নম্বর' : 'Email or Phone'} *
                </label>
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'bn' ? 'বার্তা' : 'Message'} *
                </label>
                <textarea
                  value={msg}
                  onChange={(e) => setMsg(e.target.value)}
                  rows={4}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl transition shadow-xs flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'বার্তা পাঠান' : 'Send Inquiry'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
