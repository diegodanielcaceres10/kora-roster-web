import { Dictionary, en } from './en';
import { es } from './es';
import { Lang } from '../languages';
import { pt } from './pt';

export type { Dictionary } from './en';

export const DICTIONARIES: Record<Lang, Dictionary> = { en, es, pt };
