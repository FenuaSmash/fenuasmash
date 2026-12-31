import type { ParseKeys } from 'i18next';

export type TranslationKey = ParseKeys;

export const key = (k: TranslationKey) => k;
