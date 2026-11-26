/**
 * Utilidades de idioma. Español en la raíz (/calendario) e inglés con prefijo (/en/calendario).
 */
import { ui, type UIKey } from './ui';

export const LANGS = ['es', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'es';

/** Texto disponible en todos los idiomas. */
export type Localized<T = string> = Record<Lang, T>;

/** Idioma a partir de Astro.currentLocale. */
export function getLang(locale: string | undefined): Lang {
  return locale === 'en' ? 'en' : 'es';
}

/** Función de traducción de la interfaz: t('clave', { variable: valor }). */
export function useTranslations(lang: Lang) {
  return (key: UIKey, vars?: Record<string, string | number>) => {
    let text: string = ui[lang][key];
    if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
    return text;
  };
}

/**
 * Devuelve el texto en el idioma pedido. Si falta la traducción, lanza un error:
 * así la build falla en vez de publicar una página a medio traducir.
 */
export function tr<T>(value: Localized<T>, lang: Lang, context = 'contenido'): T {
  const v = value?.[lang];
  if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) {
    throw new Error(`[i18n] Falta la traducción "${lang}" de ${context}`);
  }
  return v;
}

/** Ruta en el idioma indicado: localizePath('/calendario', 'en') → '/en/calendario'. */
export function localizePath(path: string, lang: Lang): string {
  if (lang === DEFAULT_LANG) return path;
  if (path === '/' || path === '') return '/en/';
  if (path.startsWith('#')) return path;
  return `/en${path}`;
}

/** Quita el prefijo de idioma: '/en/calendario' → '/calendario'. */
export function stripLang(path: string): string {
  return path.replace(/^\/en(?=\/|$)/, '') || '/';
}

/** Misma página en otro idioma. */
export function switchLangPath(path: string, to: Lang): string {
  return localizePath(stripLang(path), to);
}

/** Etiqueta de configuración regional para Intl / toLocaleDateString. */
export const LOCALE_TAG: Record<Lang, string> = { es: 'es-ES', en: 'en-GB' };
