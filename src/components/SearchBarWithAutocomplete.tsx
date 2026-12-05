import React, { useState, useEffect, useRef } from 'react';
import type { Doctor, DoctorSuggestion } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import { Search, Loader2, MapPin, Stethoscope, BadgeCheck, X, AlertCircle } from 'lucide-react';
import { DoctorAvatar } from './DoctorAvatar.tsx';

interface SearchBarWithAutocompleteProps {
  value: string;
  onChange: (val: string) => void;
  onSearchSubmit: (val: string) => void;
  onSelectDoctor: (doctor: Doctor) => void;
  allDoctors?: Doctor[];
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const SearchBarWithAutocomplete: React.FC<SearchBarWithAutocompleteProps> = ({
  value,
  onChange,
  onSearchSubmit,
  onSelectDoctor,
  allDoctors,
  placeholder,
  className = '',
  inputClassName = '',
  size = 'md'
}) => {
  const { language, t } = useApp();
  const [suggestions, setSuggestions] = useState<DoctorSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  // Debounced fetch for suggestions
  useEffect(() => {
    const trimmed = value.trim();

    if (trimmed.length < 2) {
      setSuggestions([]);
      setLoading(false);
      setError(null);
      setIsOpen(false);
      return;
    }

    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    const timer = setTimeout(async () => {
      // Cancel previous in-flight request to prevent race conditions
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        let resultsList: DoctorSuggestion[] = [];
        let fetchedOk = false;

        try {
          const res = await fetch(`/api/doctors/suggestions?q=${encodeURIComponent(trimmed)}&limit=8`, {
            signal: controller.signal
          });
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            const data = await res.json();
            resultsList = data.data || [];
            fetchedOk = true;
          }
        } catch (fetchErr: any) {
          if (fetchErr.name === 'AbortError') return;
        }

        // If API wasn't available (e.g. Netlify static hosting), match using allDoctors catalog
        if (!fetchedOk && allDoctors && allDoctors.length > 0) {
          const normQ = trimmed.toLowerCase();
          const terms = normQ.split(' ').filter(t => t.length > 0);
          const matched = allDoctors.filter(d => {
            const chamberStr = (d.chambers || []).map(c => `${c.chamberNameEn} ${c.facilityNameEn} ${c.area}`).join(' ');
            const fullText = `${d.nameEn} ${d.nameBn} ${d.department} ${(d.specialties || []).join(' ')} ${d.currentWorkplaceEn} ${chamberStr}`.toLowerCase();
            return terms.every(t => fullText.includes(t));
          }).slice(0, 8);

          resultsList = matched.map(d => ({
            id: d.id,
            nameEn: d.nameEn,
            nameBn: d.nameBn,
            titleEn: d.titleEn,
            titleBn: d.titleBn,
            specialty: d.department || d.specialties?.[0] || 'Specialist',
            area: d.chambers?.[0]?.area || d.currentWorkplaceEn || 'Bangladesh',
            workplace: d.currentWorkplaceEn || (d.chambers?.[0]?.facilityNameEn || ''),
            avatarUrl: d.avatarUrl,
            gender: d.gender,
            bmdcVerified: Boolean(d.bmdcVerified),
            bmdcRegNo: d.bmdcRegNo || ''
          }));
          fetchedOk = true;
        }

        // Discard response if a newer request was dispatched
        if (currentRequestId === requestIdRef.current) {
          if (fetchedOk) {
            setSuggestions(resultsList);
            setIsOpen(true);
            setHighlightedIndex(-1);
            setLoading(false);
          } else {
            setError(
              language === 'bn' 
                ? 'পরামর্শ লোড করতে ব্যর্থ হয়েছে। এন্টার চেপে সরাসরি অনুসন্ধান করুন।' 
                : 'Failed to load suggestions. Press Enter to search directly.'
            );
            setIsOpen(true);
            setLoading(false);
          }
        }
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        if (currentRequestId === requestIdRef.current) {
          console.error('Suggestions error:', err);
          setError(
            language === 'bn' 
              ? 'পরামর্শ লোড করতে ব্যর্থ হয়েছে। এন্টার চেপে সরাসরি অনুসন্ধান করুন।' 
              : 'Failed to load suggestions. Press Enter to search directly.'
          );
          setIsOpen(true);
          setLoading(false);
        }
      }
    }, 200);

    return () => {
      clearTimeout(timer);
    };
  }, [value, language, allDoctors]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectSuggestion = async (s: DoctorSuggestion) => {
    setIsOpen(false);
    try {
      const res = await fetch(`/api/doctors/${s.id}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json();
        if (json.data) {
          onSelectDoctor(json.data);
          return;
        }
      }
    } catch (err) {
      console.error('Error fetching doctor details:', err);
    }

    // Static catalog fallback if detail fetch fails
    if (allDoctors && allDoctors.length > 0) {
      const found = allDoctors.find(d => d.id === s.id);
      if (found) {
        onSelectDoctor(found);
        return;
      }
    }

    onSearchSubmit(s.nameEn);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen && suggestions.length > 0) {
        setIsOpen(true);
        return;
      }
      setHighlightedIndex(prev => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen && highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
        handleSelectSuggestion(suggestions[highlightedIndex]);
      } else {
        setIsOpen(false);
        onSearchSubmit(value);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const clearInput = () => {
    onChange('');
    setSuggestions([]);
    setIsOpen(false);
  };

  const heightClasses = size === 'lg' ? 'py-4 text-base' : size === 'sm' ? 'py-2 text-xs' : 'py-3 text-sm';
  const iconPadding = size === 'lg' ? 'pl-12 pr-12' : size === 'sm' ? 'pl-9 pr-9' : 'pl-11 pr-11';

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div className="relative flex items-center">
        <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none ${
          size === 'lg' ? 'w-5 h-5 left-4' : 'w-4 h-4'
        }`} />

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => {
            if (value.trim().length >= 2) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder || t.searchPlaceholder}
          className={`w-full ${heightClasses} ${iconPadding} bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none transition shadow-2xs ${inputClassName}`}
        />

        <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {loading && (
            <Loader2 className="w-4 h-4 text-teal-600 animate-spin" />
          )}
          {value && !loading && (
            <button
              type="button"
              onClick={clearInput}
              className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition"
              title="Clear"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Autocomplete Suggestions Dropdown */}
      {isOpen && value.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-xl border border-slate-200/90 py-2 z-50 max-h-96 overflow-y-auto divide-y divide-slate-100 animate-in fade-in-50 duration-150">
          {error ? (
            <div className="p-4 text-center text-xs text-rose-600 flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : suggestions.length === 0 && !loading ? (
            <div className="p-6 text-center text-xs text-slate-500 space-y-1">
              <p className="font-semibold text-slate-700">
                {language === 'bn' 
                  ? `"${value}" এর সাথে কোনো মিল পাওয়া যায়নি` 
                  : `No doctors found matching "${value}"`}
              </p>
              <p className="text-[11px] text-slate-400">
                {language === 'bn' 
                  ? 'বানান পরীক্ষা করুন বা সম্পূর্ণ নাম / বিশেষজ্ঞতা দিয়ে সার্চ করুন।' 
                  : 'Check spelling or search by general specialty or hospital.'}
              </p>
            </div>
          ) : (
            <>
              <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex justify-between items-center">
                <span>{language === 'bn' ? 'ডাক্তারদের পরামর্শ' : 'Doctor Suggestions'}</span>
                <span>{suggestions.length} {language === 'bn' ? 'ফলাফল' : 'matches'}</span>
              </div>

              {suggestions.map((item, idx) => {
                const isHighlighted = idx === highlightedIndex;
                return (
                  <div
                    key={item.id}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelectSuggestion(item)}
                    className={`px-4 py-2.5 flex items-center gap-3 cursor-pointer transition ${
                      isHighlighted ? 'bg-teal-50/80 text-teal-950' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <DoctorAvatar
                      gender={item.gender}
                      doctorName={language === 'bn' ? item.nameBn : item.nameEn}
                      size="sm"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs sm:text-sm truncate">
                          {language === 'bn' ? item.nameBn : item.nameEn}
                        </span>
                        {item.bmdcVerified && (
                          <span title="BMDC Verified">
                            <BadgeCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                          <Stethoscope className="w-3 h-3 text-teal-600 shrink-0" />
                          <span className="truncate">{item.specialty}</span>
                        </span>

                        {item.area && (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <span>•</span>
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{item.area}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] font-semibold text-teal-600 shrink-0 pl-2">
                      {language === 'bn' ? 'প্রোফাইল' : 'View'} →
                    </div>
                  </div>
                );
              })}

              <div className="p-2.5 bg-slate-50 text-center border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onSearchSubmit(value);
                  }}
                  className="w-full text-xs font-bold text-teal-700 hover:text-teal-800 flex items-center justify-center gap-1.5 py-1"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>
                    {language === 'bn' 
                      ? `"${value}" এর সকল ফলাফল দেখুন (Enter)` 
                      : `See all matching results for "${value}" (Enter)`}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
