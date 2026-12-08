/** Typy zestawu danych (src/dataset.json, generowany z data/*.json przez scripts/build-dataset.py). */
import raw from './dataset.json';

export type Category = 'food' | 'cosmetic' | 'household';
export type Tier = 'red' | 'amber';

export interface Basis {
  t: string;
  ref: string;
  url: string;
}
export interface Ctx {
  tier: Tier;
  eu: string;
  basis: Basis[];
  reason: { pl: string; en: string };
  /** poziom wynika wyłącznie z klasyfikacji IARC (dopuszczone, ale sklasyfikowane jako niebezpieczne) */
  iarcOnly: boolean;
}
export interface Term {
  t: string;
  /** s = termin główny (terms_strong), y = synonim (etykieta), a = alias (niższa waga) */
  w: 's' | 'y' | 'a';
  /** skrót niejednoznaczny: tylko jako samodzielny element listy składników */
  a: boolean;
}
export interface Entry {
  id: string;
  cat: Category;
  name: { en: string; pl: string };
  cas: string[];
  e: string[];
  ci: string[];
  ctx: Partial<Record<Category, Ctx>>;
  terms: Term[];
  flags: string[];
}
export interface WaterLimit {
  name: string;
  unit: string;
  part?: string;
  src: string;
  srcNote: string;
  value?: number;
  note?: string;
  value2036?: number;
}
export interface WaterEntry {
  id: string;
  name: { en: string; pl: string };
  names: string[];
  symbols: string[];
  cas: string[];
  reference: { ref: string; url: string }[];
}
export interface WaterData {
  dw: Record<string, WaterLimit>;
  nmw: Record<string, WaterLimit>;
  ozone: Record<string, { name: string; unit: string; value: number; src: string }>;
  labelling: { id: string; text_en: string; threshold_mg_l?: number; source: string }[];
  entries: Record<string, WaterEntry>;
  sources: Record<string, string>;
}
export interface Dataset {
  verified: string;
  sources: Record<string, string>;
  entries: Entry[];
  water: WaterData;
  drinks: { caffeine: { terms: string[]; thresholdMgL: number; rule: { en: string; pl: string }; url: string } };
}

export const DATA = raw as unknown as Dataset;
export const VERIFIED = DATA.verified;
