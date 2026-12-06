import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';

export const COMMUNITY_RULES_COLOR = 0x2b2d31;

export const COMMUNITY_RULES = [
  { number: 1, emoji: '1_', emojiId: '1579126791748980756', title: 'Respect Everyone', detail: 'Treat members and staff with respect. Harassment, hate speech, threats, discrimination, and personal attacks are not allowed, including in direct messages that stem from this server.' },
  { number: 2, emoji: '2_', emojiId: '1579126793904853135', title: 'No Spam', detail: 'Do not flood channels or direct messages with repeated posts, mass mentions, chain messages, or other disruptive content.' },
  { number: 3, emoji: '3_', emojiId: '1579126796006203574', title: 'Use the Right Channels', detail: 'Post in the channel that fits your topic. Open a support ticket for help, use the suggestions channel for ideas, and keep general conversation in the appropriate public channels.' },
  { number: 4, emoji: '4_', emojiId: '1579126798019592332', title: 'Keep Content Safe', detail: 'Do not share explicit, excessively violent, illegal, or harmful content, including malware, malicious links, or unsafe files.' },
  { number: 5, emoji: '5_', emojiId: '1579126800154370118', title: 'Protect Privacy', detail: 'Never share someone else’s personal information, credentials, private conversations, or payment details. Remove sensitive information from screenshots before asking for help.' },
  { number: 6, emoji: '6_', emojiId: '1579126802054385674', title: 'No Impersonation', detail: 'Do not pretend to be staff, another member, or an official service. Your name, avatar, and messages must not mislead other people.' },
  { number: 7, emoji: '7_', emojiId: '1579126803916660909', title: 'Respect the Support Process', detail: 'Explain your issue clearly and provide relevant details. Give staff time to respond, and do not open duplicate tickets or repeatedly ping people for attention.' },
  { number: 8, emoji: '8_', emojiId: '1579126785067589765', title: 'No Scams or Unapproved Promotion', detail: 'Scams, phishing links, fake giveaways, unauthorized sales, advertisements, and invites to other servers are prohibited.' },
  { number: 9, emoji: '9_', emojiId: '1579126787181510758', title: 'Follow Discord’s Rules', detail: 'Follow Discord’s Terms of Service and Community Guidelines. Do not use this server to bypass restrictions imposed by the platform.' },
  { number: 10, emoji: '10', emojiId: '1579126789677260870', title: 'Follow Moderator Instructions', detail: 'Cooperate with the moderation team. If you disagree with a decision, discuss it privately through a support ticket instead of starting a public argument.' },
] as const;

export function buildCommunityRulesPanel() {
  const welcome = new EmbedBuilder()
    .setTitle('Welcome to the W1ngCore community!')
    .setDescription('**We’re glad you’re here.** This server is a place to connect, share ideas, and get help with W1ngCore products.\n\nPlease read the community rules below before joining the conversation. Select a numbered button to view the full explanation of any rule.')
    .setColor(COMMUNITY_RULES_COLOR);

  const rules = new EmbedBuilder()
    .setTitle('W1ngCore Community Rules')
    .setDescription(COMMUNITY_RULES.map(rule => `<:${rule.emoji}:${rule.emojiId}> **${rule.title}**`).join('\n\n'))
    .addFields({ name: 'Website', value: '[w1ngcore.com](https://w1ngcore.com)', inline: false })
    .setColor(COMMUNITY_RULES_COLOR);

  const rows = [0, 5].map(start => new ActionRowBuilder<ButtonBuilder>().addComponents(
    COMMUNITY_RULES.slice(start, start + 5).map(rule => new ButtonBuilder()
      .setCustomId(`community-rule:${rule.number}`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji({ name: rule.emoji, id: rule.emojiId })),
  ));

  return { embeds: [welcome, rules], components: rows };
}

export function buildCommunityRuleDetail(number: number) {
  const rule = COMMUNITY_RULES.find(item => item.number === number);
  if (!rule) return null;
  return new EmbedBuilder()
    .setTitle(`Rule ${rule.number}: ${rule.title}`)
    .setDescription(`<:${rule.emoji}:${rule.emojiId}> ${rule.detail}`)
    .setColor(COMMUNITY_RULES_COLOR);
}
