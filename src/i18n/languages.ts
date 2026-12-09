export type LanguageCode = 'vi' | 'en' | 'de' | 'zh' | 'ja' | 'ko';

export interface LanguageMeta {
  code: LanguageCode;
  shortCode: string;
  flag: string;
  nativeName: string;
  viName: string;
  dateLocale: string;
  ttsLocale: string;
  aiInstructionName: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  {
    code: 'vi',
    shortCode: 'VI',
    flag: '🇻🇳',
    nativeName: 'Tiếng Việt',
    viName: 'Tiếng Việt',
    dateLocale: 'vi-VN',
    ttsLocale: 'vi-VN',
    aiInstructionName: 'Vietnamese (Tiếng Việt)',
  },
  {
    code: 'en',
    shortCode: 'EN',
    flag: '🇬🇧',
    nativeName: 'English',
    viName: 'Tiếng Anh',
    dateLocale: 'en-US',
    ttsLocale: 'en-US',
    aiInstructionName: 'English',
  },
  {
    code: 'de',
    shortCode: 'DE',
    flag: '🇩🇪',
    nativeName: 'Deutsch',
    viName: 'Tiếng Đức',
    dateLocale: 'de-DE',
    ttsLocale: 'de-DE',
    aiInstructionName: 'German (Deutsch)',
  },
  {
    code: 'zh',
    shortCode: 'ZH',
    flag: '🇨🇳',
    nativeName: '中文',
    viName: 'Tiếng Trung',
    dateLocale: 'zh-CN',
    ttsLocale: 'zh-CN',
    aiInstructionName: 'Simplified Chinese (简体中文)',
  },
  {
    code: 'ja',
    shortCode: 'JA',
    flag: '🇯🇵',
    nativeName: '日本語',
    viName: 'Tiếng Nhật',
    dateLocale: 'ja-JP',
    ttsLocale: 'ja-JP',
    aiInstructionName: 'Japanese (日本語)',
  },
  {
    code: 'ko',
    shortCode: 'KO',
    flag: '🇰🇷',
    nativeName: '한국어',
    viName: 'Tiếng Hàn',
    dateLocale: 'ko-KR',
    ttsLocale: 'ko-KR',
    aiInstructionName: 'Korean (한국어)',
  },
];

export const LANGUAGE_STORAGE_KEY = 'sw_lang';

export function getLanguageMeta(code: LanguageCode): LanguageMeta {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];
}

export function isValidLanguageCode(val: string | null | undefined): val is LanguageCode {
  return val === 'vi' || val === 'en' || val === 'de' || val === 'zh' || val === 'ja' || val === 'ko';
}
