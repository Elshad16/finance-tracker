import type { IconName } from '../components/Icon';

/** Полный набор иконок, доступных для выбора. */
export const CATEGORY_ICONS: IconName[] = [
  'food',
  'cart',
  'coffee',
  'car',
  'taxi',
  'plane',
  'home',
  'bolt',
  'phone',
  'heart',
  'shirt',
  'film',
  'gift',
  'book',
  'briefcase',
  'cash',
  'card',
  'piggy',
  'target',
  'wallet',
  'handshake',
  'package',
  'paw',
  'percent',
  'bank',
  'fuel',
  'tools',
  'repeat',
  'bell',
  'tag',
  'user',
  'star',
];

/** Стандартные категории — иконки заданы вручную. */
export const DEFAULT_CATEGORY_ICONS: Record<string, IconName> = {
  exp_food: 'cart',
  exp_cafe: 'coffee',
  exp_transport: 'car',
  exp_housing: 'home',
  exp_utilities: 'bolt',
  exp_telecom: 'phone',
  exp_health: 'heart',
  exp_clothes: 'shirt',
  exp_fun: 'film',
  exp_family: 'user',
  exp_education: 'book',
  exp_gifts: 'gift',
  exp_travel: 'plane',
  exp_beauty: 'star',
  exp_subs: 'repeat',
  exp_other_expense: 'tag',
  exp_debt: 'handshake',
  inc_salary: 'cash',
  inc_freelance: 'briefcase',
  inc_gift_in: 'gift',
  inc_sale: 'tag',
  inc_interest: 'percent',
  inc_other_income: 'tag',
  inc_debt: 'handshake',
  inc_work: 'briefcase',
};

/** Стандартные счета. */
export const DEFAULT_ACCOUNT_ICONS: Record<string, IconName> = {
  main: 'card',
  cash: 'cash',
};

const EMOJI_TO_ICON: Record<string, IconName> = {
  '🛒': 'cart',
  '🛍': 'cart',
  '🧺': 'cart',
  '🍔': 'food',
  '🍕': 'food',
  '🍜': 'food',
  '🍱': 'food',
  '🍽': 'food',
  '🍴': 'food',
  '🥟': 'food',
  '🍎': 'food',
  '🥦': 'food',
  '🍞': 'food',
  '☕': 'coffee',
  '🍵': 'coffee',
  '🍺': 'coffee',
  '🍷': 'coffee',
  '🚌': 'car',
  '🚗': 'car',
  '🚙': 'car',
  '🚇': 'car',
  '🛵': 'car',
  '🚕': 'taxi',
  '🚖': 'taxi',
  '⛽': 'fuel',
  '🛢': 'fuel',
  '✈️': 'plane',
  '🛫': 'plane',
  '🧳': 'plane',
  '🏠': 'home',
  '🏡': 'home',
  '🏢': 'home',
  '💡': 'bolt',
  '🔌': 'bolt',
  '⚡': 'bolt',
  '💧': 'bolt',
  '🔥': 'bolt',
  '📱': 'phone',
  '📞': 'phone',
  '☎️': 'phone',
  '📶': 'phone',
  '💊': 'heart',
  '🏥': 'heart',
  '🩺': 'heart',
  '🏋️': 'heart',
  '🦷': 'heart',
  '👕': 'shirt',
  '👖': 'shirt',
  '👟': 'shirt',
  '🧥': 'shirt',
  '👗': 'shirt',
  '💄': 'star',
  '💅': 'star',
  '🎬': 'film',
  '🎮': 'film',
  '🎟': 'film',
  '🎉': 'film',
  '🎵': 'film',
  '🎁': 'gift',
  '💐': 'gift',
  '📚': 'book',
  '🎓': 'book',
  '✏️': 'book',
  '📝': 'book',
  '💻': 'briefcase',
  '🖥': 'briefcase',
  '💼': 'briefcase',
  '🔧': 'tools',
  '🛠': 'tools',
  '⚙️': 'tools',
  '💰': 'cash',
  '💵': 'cash',
  '💸': 'cash',
  '🪙': 'cash',
  '💳': 'card',
  '🐷': 'piggy',
  '🏦': 'bank',
  '🎯': 'target',
  '🤝': 'handshake',
  '📉': 'handshake',
  '📦': 'package',
  '📬': 'package',
  '🐾': 'paw',
  '🐶': 'paw',
  '🐱': 'paw',
  '%': 'percent',
  '➕': 'tag',
  '🔄': 'repeat',
  '🏷': 'tag',
  '🏷️': 'tag',
  '👤': 'user',
  '🧑': 'user',
  '⭐': 'star',
  '✨': 'star',
  '🔍': 'search',
  '🧾': 'tag',
  '🗂': 'tag',
  '📅': 'calendar',
  '🗓': 'calendar',
  '🔁': 'repeat',
  '📊': 'chart',
  '★': 'star',
};

const KEY_SET = new Set<string>(CATEGORY_ICONS);

export function isValidIconKey(value?: string): value is IconName {
  return !!value && KEY_SET.has(value);
}

export function iconFromEmoji(emoji?: string): IconName | null {
  if (!emoji) return null;
  if (EMOJI_TO_ICON[emoji]) return EMOJI_TO_ICON[emoji];
  const base = emoji.replace(/\uFE0F/g, '');
  return EMOJI_TO_ICON[base] ?? null;
}

/** Ключ иконки из сохранённого поля или эмодзи; неизвестное → fallback. */
export function normalizeIcon(
  icon?: string,
  emoji?: string,
  fallback: IconName = 'tag',
): IconName {
  if (isValidIconKey(icon)) return icon;
  if (isValidIconKey(emoji)) return emoji;
  return iconFromEmoji(icon) ?? iconFromEmoji(emoji) ?? fallback;
}

export function iconForCategoryId(id?: string, emoji?: string): IconName {
  if (id && DEFAULT_CATEGORY_ICONS[id]) return DEFAULT_CATEGORY_ICONS[id];
  return normalizeIcon(undefined, emoji);
}

export function iconForAccount(id?: string, emoji?: string): IconName {
  if (id && DEFAULT_ACCOUNT_ICONS[id]) return DEFAULT_ACCOUNT_ICONS[id];
  return normalizeIcon(undefined, emoji, 'card');
}
