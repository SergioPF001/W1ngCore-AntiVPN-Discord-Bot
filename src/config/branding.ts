// Public copy of the W1ngCore logo. Discord attachment links are signed and expire.
export const BRAND_IMAGE_URL = 'https://w1ngcore.com/brand/logo-ave-bot.webp';
export const PANEL_BACKGROUND_URL = 'https://w1ngcore.com/brand/ticket-panel-bg-810x240.webp';

export const SUPPORT_PANEL_EMOJI = '<:W1ngCore:1577133737550807211>';
export const CATEGORIES_EMOJI = '<:CategoriesIcon:1579109747976704020>';

export const TICKET_CATEGORY_EMOJIS: Record<string, { mention: string; id: string }> = {
  support: { mention: '<:SupportIcon:1579109749977251840>', id: '1579109749977251840' },
  bugs: { mention: '<:BugsIcon:1579112347207733298>', id: '1579112347207733298' },
  'custom-products': { mention: '<:CustomProducts:1579112666511708180>', id: '1579112666511708180' },
};
