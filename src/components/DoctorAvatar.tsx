import React from 'react';
import { useApp } from '../context/AppContext.tsx';

export type DoctorAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type NormalizedDoctorGender = 'male' | 'female' | 'unknown';

/**
 * Normalizes explicit gender values in English and Bengali.
 * Does not guess gender from names, photos, titles, or specialties.
 * Returns 'unknown' if not explicitly provided or recognized.
 */
export function normalizeDoctorGender(rawGender?: string | null): NormalizedDoctorGender {
  if (!rawGender || typeof rawGender !== 'string') {
    return 'unknown';
  }
  const trimmed = rawGender.trim().toLowerCase();

  // Explicit male values (English & Bengali)
  if (
    trimmed === 'male' ||
    trimmed === 'm' ||
    trimmed === 'man' ||
    trimmed === 'boy' ||
    trimmed === 'পুরুষ' ||
    trimmed === 'মেইল' ||
    trimmed === 'ছেলে'
  ) {
    return 'male';
  }

  // Explicit female values (English & Bengali)
  if (
    trimmed === 'female' ||
    trimmed === 'f' ||
    trimmed === 'woman' ||
    trimmed === 'girl' ||
    trimmed === 'মহিলা' ||
    trimmed === 'নারী' ||
    trimmed === 'ফিমেল' ||
    trimmed === 'মেয়ে' ||
    trimmed === 'মেয়ে'
  ) {
    return 'female';
  }

  return 'unknown';
}

export interface DoctorAvatarProps {
  gender?: string | null;
  doctorName?: string;
  size?: DoctorAvatarSize;
  className?: string;
  ariaLabel?: string;
  language?: 'bn' | 'en';
}

const sizeClasses: Record<DoctorAvatarSize, { container: string; emoji: string }> = {
  xs: {
    container: 'w-7 h-7 min-w-[1.75rem]',
    emoji: 'text-xs sm:text-sm'
  },
  sm: {
    container: 'w-10 h-10 min-w-[2.5rem]',
    emoji: 'text-base sm:text-lg'
  },
  md: {
    container: 'w-14 h-14 min-w-[3.5rem]',
    emoji: 'text-2xl'
  },
  lg: {
    container: 'w-16 h-16 sm:w-20 sm:h-20 min-w-[4rem]',
    emoji: 'text-3xl sm:text-4xl'
  },
  xl: {
    container: 'w-24 h-24 sm:w-32 sm:h-32 min-w-[6rem]',
    emoji: 'text-5xl sm:text-6xl'
  }
};

export const DoctorAvatar: React.FC<DoctorAvatarProps> = ({
  gender,
  doctorName,
  size = 'md',
  className = '',
  ariaLabel,
  language: propLanguage
}) => {
  let contextLang: 'bn' | 'en' = 'bn';
  try {
    const appContext = useApp();
    if (appContext?.language) {
      contextLang = appContext.language;
    }
  } catch {
    // Fallback if rendered outside AppProvider
  }

  const lang = propLanguage || contextLang;
  const normalizedGender = normalizeDoctorGender(gender);

  // Emojis:
  // Male doctor: 👨‍⚕️
  // Female doctor: 👩‍⚕️
  // Unknown or missing gender: 🩺
  const emoji =
    normalizedGender === 'male'
      ? '👨‍⚕️'
      : normalizedGender === 'female'
      ? '👩‍⚕️'
      : '🩺';

  let defaultLabel: string;
  if (normalizedGender === 'male') {
    defaultLabel =
      lang === 'bn'
        ? doctorName
          ? `${doctorName} (পুরুষ চিকিৎসক)`
          : 'পুরুষ চিকিৎসক'
        : doctorName
        ? `Dr. ${doctorName} (Male doctor)`
        : 'Male doctor';
  } else if (normalizedGender === 'female') {
    defaultLabel =
      lang === 'bn'
        ? doctorName
          ? `${doctorName} (নারী চিকিৎসক)`
          : 'নারী চিকিৎসক'
        : doctorName
        ? `Dr. ${doctorName} (Female doctor)`
        : 'Female doctor';
  } else {
    defaultLabel =
      lang === 'bn'
        ? doctorName
          ? `${doctorName} (চিকিৎসক)`
          : 'চিকিৎসক'
        : doctorName
        ? `Dr. ${doctorName} (Doctor)`
        : 'Doctor';
  }

  const finalAriaLabel = ariaLabel || defaultLabel;
  const currentSize = sizeClasses[size] || sizeClasses.md;

  return (
    <div
      role="img"
      aria-label={finalAriaLabel}
      className={`rounded-full bg-teal-50 border border-teal-200/80 flex items-center justify-center shrink-0 select-none shadow-2xs transition ${currentSize.container} ${className}`}
    >
      <span className={`leading-none flex items-center justify-center ${currentSize.emoji}`} aria-hidden="true">
        {emoji}
      </span>
    </div>
  );
};

export default DoctorAvatar;
