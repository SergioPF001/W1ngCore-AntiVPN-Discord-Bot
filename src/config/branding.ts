// Public copy of the W1ngCore logo. Discord attachment links are signed and expire.
export const BRAND_IMAGE_URL = 'https://w1ngcore.com/brand/logo-ave-bot.webp';
export const PANEL_BACKGROUND_URL = 'https://w1ngcore.com/brand/ticket-panel-bg-810x240.webp';

export const SUPPORT_PANEL_EMOJI = '<:W1ngCore:1577133737550807211>';
export const CATEGORIES_EMOJI = '<:CategoriesIcon:1579126808148844615>';

export const TICKET_CATEGORY_EMOJIS: Record<string, { mention: string; id: string }> = {
  support: { mention: '<:SupportIcon:1579126812695330836>', id: '1579126812695330836' },
  bugs: { mention: '<:BugsIcon:1579126805967675574>', id: '1579126805967675574' },
  'custom-products': { mention: '<:CustomProductsIcon:1579126809771900939>', id: '1579126809771900939' },
};
