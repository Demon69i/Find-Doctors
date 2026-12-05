import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import type { Specialty } from '../types/index.ts';
import { 
  AlertTriangle, Stethoscope, ArrowRight, Search
} from 'lucide-react';

interface SymptomGuidePageProps {
  specialties: Specialty[];
  onSelectSpecialty: (specId: string) => void;
}

interface SymptomMapping {
  id: string;
  nameEn: string;
  nameBn: string;
  recommendedSpecialties: string[]; // specialty IDs
  explanationEn: string;
  explanationBn: string;
}

const COMMON_SYMPTOMS: SymptomMapping[] = [
  {
    id: 'chest-pain',
    nameEn: 'Chest discomfort, palpitations, or shortness of breath on exertion',
    nameBn: 'বুকে চাপ বা ব্যথা, বুক ধড়ফড় করা, বা অল্প পরিশ্রমে শ্বাসকষ্ট',
    recommendedSpecialties: ['cardiology', 'chest-medicine'],
    explanationEn: 'Typically evaluated by Cardiologists to check heart function and blood pressure, or Chest Medicine specialists for airway conditions.',
    explanationBn: 'হৃৎপিণ্ডের কার্যক্ষমতা এবং রক্তচাপ পরীক্ষার জন্য হৃদরোগ বিশেষজ্ঞ বা ফুসফুসের জটিলতার জন্য বক্ষব্যাধি বিশেষজ্ঞের পরামর্শ নেওয়া হয়।'
  },
  {
    id: 'cough-fever',
    nameEn: 'Persistent cough, phlegm, wheezing, or fever',
    nameBn: 'দীর্ঘস্থায়ী কাশি, কফ, শ্বাসটান বা জ্বর',
    recommendedSpecialties: ['chest-medicine', 'medicine'],
    explanationEn: 'Commonly assessed by Pulmonologists or General Medicine physicians for respiratory tract infections, asthma, or bronchitis.',
    explanationBn: 'শ্বাসতন্ত্রের ইনফেকশন, অ্যাজমা বা ব্রঙ্কাইটিসের জন্য বক্ষব্যাধি বা মেডিসিন বিশেষজ্ঞের পরামর্শ প্রয়োজন।'
  },
  {
    id: 'joint-back-pain',
    nameEn: 'Joint stiffness, bone fractures, knee pain, or chronic back pain',
    nameBn: 'হাড় বা জয়েন্টে ব্যথা, হাঁটু ব্যথা, বা দীর্ঘদিনের কোমর ও পিঠের ব্যথা',
    recommendedSpecialties: ['orthopaedics', 'physical-medicine'],
    explanationEn: 'Diagnosed and treated by Orthopaedic surgeons for skeletal structures, or Physical Medicine specialists for rehabilitation.',
    explanationBn: 'হাড় ও জয়েন্টের সমস্যার জন্য অর্থোপেডিক সার্জন অথবা দীর্ঘমেয়াদী ব্যথা নিরাময়ের জন্য ফিজিক্যাল মেডিসিন বিশেষজ্ঞ উপযোগী।'
  },
  {
    id: 'headache-numbness',
    nameEn: 'Severe migraines, tremors, numbness, dizziness, or weakness in limbs',
    nameBn: 'তীব্র মাথাব্যথা, হাত-পা অবশ ভাব, কাঁপুনি বা ভারসাম্যহীনতা',
    recommendedSpecialties: ['neurology', 'neurosurgery'],
    explanationEn: 'Evaluated by Neurologists to assess central and peripheral nerve pathways, stroke risk, or brain health.',
    explanationBn: 'মস্তিষ্ক ও স্নায়ুতন্ত্রের জটিলতা, স্ট্রোকের ঝুঁকি বা মাইগ্রেন নির্ণয়ের জন্য নিউরোলজি বিশেষজ্ঞের পরামর্শ প্রয়োজন।'
  },
  {
    id: 'stomach-acidity',
    nameEn: 'Severe heartburn, abdominal cramps, indigestion, jaundice, or liver issues',
    nameBn: 'পেটে তীব্র গ্যাস বা জ্বালাপোড়া, বদহজম, পেটে ব্যথা, বা জন্ডিস',
    recommendedSpecialties: ['gastroenterology', 'general-surgery'],
    explanationEn: 'Handled by Gastroenterologists and Hepatologists for gut, stomach, gallbladder, and liver care.',
    explanationBn: 'পরিপাকতন্ত্র, আলসার, পিত্তথলি ও লিভারের সমস্যার জন্য গ্যাস্ট্রোএন্টারোলজি বিশেষজ্ঞের পরামর্শ উপযুক্ত।'
  },
  {
    id: 'skin-rash',
    nameEn: 'Skin itching, rashes, acne, hair thinning, or fungal infections',
    nameBn: 'ত্বকে চুলকানি, লাল চাকা বা অ্যালার্জি, ব্রন বা অস্বাভাবিক চুল পড়া',
    recommendedSpecialties: ['dermatology'],
    explanationEn: 'Carefully evaluated by Dermatologists specializing in cutaneous and hair conditions.',
    explanationBn: 'চর্ম ও যৌন রোগ বিশেষজ্ঞ ত্বকের অ্যালার্জি, ছত্রাক ও চুলকানি রোগের সঠিক যত্ন দিয়ে থাকেন।'
  },
  {
    id: 'urinary-kidney',
    nameEn: 'Burning sensation during urination, kidney stone pain, or blood in urine',
    nameBn: 'প্রস্রাবে জ্বালাপোড়া, কোমরের পেছনে তীব্র ব্যথা (কিডনি পাথর) বা প্রস্রাবে রক্ত',
    recommendedSpecialties: ['nephrology', 'urology'],
    explanationEn: 'Assessed by Nephrologists for kidney filtering and blood chemistry, or Urologists for urinary tract surgery.',
    explanationBn: 'কিডনির কার্যকারিতার জন্য নেফ্রোলজি বিশেষজ্ঞ এবং মূত্রনালীর পাথর বা প্রোস্টেটের জন্য ইউরোলজি সার্জন উপযুক্ত।'
  },
  {
    id: 'child-fever-growth',
    nameEn: 'Infant feeding issues, pediatric fever, coughing, or delayed milestones',
    nameBn: 'শিশুদের সর্দি-কাশি, জ্বর, খাবারে অনীহা বা স্বাভাবিক শারীরিক বৃদ্ধির সমস্যা',
    recommendedSpecialties: ['pediatrics'],
    explanationEn: 'Specially treated by Pediatricians who understand children’s delicate developmental needs.',
    explanationBn: 'নবজাতক, শিশু ও কিশোরদের রোগ ও সঠিক শারীরিক বৃদ্ধির জন্য শিশু বিশেষজ্ঞই একমাত্র উপযুক্ত চিকিৎসক।'
  },
  {
    id: 'eye-vision',
    nameEn: 'Blurred vision, eye pain, redness, watering, or cataracts',
    nameBn: 'চোখে ঝাপসা দেখা, চোখ লাল হওয়া, ব্যথা, পানি পড়া বা ছানি পড়া',
    recommendedSpecialties: ['ophthalmology'],
    explanationEn: 'Assessed by Ophthalmologists (Eye Specialists) for vision correction, eye infections, glaucoma, and retinal care.',
    explanationBn: 'চোখের দৃষ্টি সমস্যা, ছানি, গ্লুকোমা বা ইনফেকশনের জন্য চক্ষু বিশেষজ্ঞের পরামর্শ নেওয়া উচিত।'
  },
  {
    id: 'ent-ear-throat',
    nameEn: 'Ear pain, sinus pressure, tonsillitis, nasal blockage, or hoarse voice',
    nameBn: 'কান ব্যথা, সাইনাস, টনসিল, নাক বন্ধ থাকা বা গলা ভেঙে যাওয়া',
    recommendedSpecialties: ['ent'],
    explanationEn: 'Managed by ENT (Ear, Nose & Throat) specialists who treat ear infections, sinusitis, throat, and head-neck concerns.',
    explanationBn: 'নাক, কান, গলা ও সাইনাসের সমস্যার জন্য ইএনটি (ENT) বিশেষজ্ঞ সঠিক পরামর্শ দিয়ে থাকেন।'
  },
  {
    id: 'diabetes-thyroid',
    nameEn: 'High blood sugar, thyroid imbalance, sudden weight change, or hormone issues',
    nameBn: 'ডায়াবেটিস, থাইরয়েড সমস্যা, হঠাৎ ওজন পরিবর্তন বা হরমোনজনিত জটিলতা',
    recommendedSpecialties: ['endocrinology', 'medicine'],
    explanationEn: 'Evaluated by Endocrinologists and Diabetologists for blood glucose management, thyroid health, and metabolic care.',
    explanationBn: 'রক্তে শর্করা নিয়ন্ত্রণ, থাইরয়েড এবং হরমোনজনিত সমস্যার জন্য এন্ডোক্রাইনোলজি ও ডায়াবেটিস বিশেষজ্ঞ উপযুক্ত।'
  },
  {
    id: 'womens-health',
    nameEn: 'Pregnancy care, irregular periods, pelvic pain, or maternal health',
    nameBn: 'গর্ভাবস্থার যত্ন, অনিয়মিত মাসিক, তলপেটে ব্যথা বা স্ত্রীরোগজনিত সমস্যা',
    recommendedSpecialties: ['gynecology'],
    explanationEn: 'Supported by Gynaecology & Obstetrics specialists for prenatal care, menstrual health, and reproductive wellness.',
    explanationBn: 'গর্ভকালীন পরিচর্যা এবং স্ত্রীরোগজনিত যেকোনো সমস্যার জন্য গাইনি ও প্রসূতি বিশেষজ্ঞের পরামর্শ নেওয়া প্রয়োজন।'
  },
  {
    id: 'mental-health',
    nameEn: 'Persistent anxiety, sleep disturbance, low mood, or severe stress',
    nameBn: 'দীর্ঘদিনের দুশ্চিন্তা, ঘুমের সমস্যা, বিষণ্ণতা বা অতিরিক্ত মানসিক চাপ',
    recommendedSpecialties: ['psychiatry'],
    explanationEn: 'Confidentially evaluated by Psychiatrists specializing in emotional wellbeing, sleep disorders, and stress management.',
    explanationBn: 'মানসিক চাপ, ঘুমের সমস্যা ও বিষণ্ণতার জন্য মনোরোগ বিশেষজ্ঞের কাছ থেকে গোপনীয় ও যত্নশীল পরামর্শ পাওয়া যায়।'
  }
];

export const SymptomGuidePage: React.FC<SymptomGuidePageProps> = ({
  specialties,
  onSelectSpecialty
}) => {
  const { language, t } = useApp();
  const [selectedSymptomId, setSelectedSymptomId] = useState<string>(COMMON_SYMPTOMS[0].id);
  const [symptomQuery, setSymptomQuery] = useState('');

  const filteredSymptoms = COMMON_SYMPTOMS.filter(s => {
    if (!symptomQuery.trim()) return true;
    const q = symptomQuery.toLowerCase();
    return s.nameEn.toLowerCase().includes(q) || s.nameBn.includes(symptomQuery.trim()) || s.explanationEn.toLowerCase().includes(q);
  });

  const activeSymptom = filteredSymptoms.find(s => s.id === selectedSymptomId) || filteredSymptoms[0] || COMMON_SYMPTOMS[0];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Mandatory Informational Disclaimer Banner */}
      <div className="p-5 rounded-3xl bg-amber-50 border-2 border-amber-300 text-amber-950 space-y-2 shadow-xs">
        <div className="flex items-center gap-2 text-amber-900 font-extrabold text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>{t.symptomDisclaimerTitle}</span>
        </div>
        <p className="text-xs font-bold text-amber-950">
          {language === 'bn'
            ? 'এই গাইডটি শুধুমাত্র তথ্যমূলক উদ্দেশ্যে তৈরি এবং এটি কোনো চিকিৎসা নির্ণয় (Medical Diagnosis) প্রদান করে না।'
            : 'This guide is for informational purposes and does not provide a medical diagnosis.'}
        </p>
        <p className="text-xs text-amber-900/90 leading-relaxed">
          {t.symptomDisclaimerText}
        </p>
      </div>

      <div className="text-center max-w-2xl mx-auto">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          {t.symptomGuideTitle}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          {language === 'bn'
            ? 'আপনার শারীরিক লক্ষণ অনুযায়ী সম্ভাব্য বিশেষজ্ঞ বিভাগের তথ্য জেনে নিন'
            : 'Orient yourself on which medical department typically handles common ailments'}
        </p>
      </div>

      {/* Main interactive grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left: Symptoms list with search */}
        <div className="md:col-span-6 space-y-2.5">
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            {t.selectSymptom}
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={symptomQuery}
              onChange={(e) => setSymptomQuery(e.target.value)}
              placeholder={language === 'bn' ? 'লক্ষণ খুঁজুন (যেমন: জ্বর, চোখ, বুক ব্যথা)...' : 'Search symptoms (e.g. fever, eye, chest pain)...'}
              className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
            />
          </div>
          {filteredSymptoms.map(item => {
            const isSelected = item.id === activeSymptom.id;
            return (
              <button
                key={item.id}
                onClick={() => setSelectedSymptomId(item.id)}
                className={`w-full text-left p-3.5 rounded-2xl border text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                  isSelected
                    ? 'border-teal-500 bg-teal-50/80 text-teal-900 shadow-xs'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <span>{language === 'bn' ? item.nameBn : item.nameEn}</span>
                <ArrowRight className={`w-4 h-4 shrink-0 transition ${isSelected ? 'text-teal-700 translate-x-1' : 'text-slate-300'}`} />
              </button>
            );
          })}
        </div>

        {/* Right: Recommendation details card */}
        <div className="md:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
          <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider block">
            {t.recommendedSpecialties}
          </span>

          <h3 className="font-extrabold text-slate-900 text-base">
            {language === 'bn' ? activeSymptom.nameBn : activeSymptom.nameEn}
          </h3>

          <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
            {language === 'bn' ? activeSymptom.explanationBn : activeSymptom.explanationEn}
          </p>

          <div className="space-y-2 pt-2">
            <span className="text-xs font-bold text-slate-800 block">
              {language === 'bn' ? 'সুপারিশকৃত বিশেষজ্ঞ ডাক্তারদের তালিকা দেখুন:' : 'Browse Verified Doctors in this Department:'}
            </span>

            {activeSymptom.recommendedSpecialties.map(specId => {
              const spec = specialties.find(s => s.id === specId);
              if (!spec) return null;
              return (
                <button
                  key={spec.id}
                  onClick={() => onSelectSpecialty(spec.id)}
                  className="w-full flex items-center justify-between p-3 bg-teal-50/60 hover:bg-teal-100/70 border border-teal-200/80 rounded-2xl text-xs font-bold text-teal-900 transition"
                >
                  <div className="flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-teal-600" />
                    <span>{language === 'bn' ? spec.nameBn : spec.nameEn}</span>
                  </div>
                  <span className="text-[11px] bg-white px-2.5 py-1 rounded-lg border border-teal-200 shadow-2xs">
                    {language === 'bn' ? 'ডাক্তার তালিকা →' : 'View Doctors →'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 text-[11px] text-slate-400">
            Disclaimer: Not a clinical diagnosis. Always consult a certified physician for prescription and definitive assessment.
          </div>
        </div>
      </div>
    </div>
  );
};
