import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';

export const COMMUNITY_RULES_COLOR = 0x2b2d31;

export const COMMUNITY_RULES = [
  { number: 1, emoji: '1_', emojiId: '1579126791748980756', title: 'Respeta a todos', summary: 'Trata a los demás con cortesía.', detail: 'Habla con respeto a los miembros y al equipo. No se permiten insultos, acoso, discriminación, amenazas ni ataques personales, tampoco por mensaje privado a raíz de una conversación del servidor.' },
  { number: 2, emoji: '2_', emojiId: '1579126793904853135', title: 'Evita el spam', summary: 'Mantén los canales legibles.', detail: 'No envíes mensajes repetidos, menciones masivas, cadenas, publicidad no autorizada ni contenido diseñado para saturar los canales o los mensajes privados de otros miembros.' },
  { number: 3, emoji: '3_', emojiId: '1579126796006203574', title: 'Usa el canal adecuado', summary: 'Publica cada tema donde corresponde.', detail: 'Consulta el propósito de cada canal antes de publicar. Usa el panel de tickets para soporte, los canales de sugerencias para ideas y los canales públicos para conversaciones generales.' },
  { number: 4, emoji: '4_', emojiId: '1579126798019592332', title: 'Comparte contenido seguro', summary: 'Evita material inapropiado o peligroso.', detail: 'No compartas contenido sexual explícito, violento, ilegal, malware, enlaces maliciosos ni archivos que puedan poner en riesgo a otros miembros.' },
  { number: 5, emoji: '5_', emojiId: '1579126800154370118', title: 'Protege la privacidad', summary: 'No reveles datos personales.', detail: 'No publiques datos privados, credenciales, conversaciones privadas ni información de pago de otras personas. Oculta los datos sensibles de tus capturas antes de pedir ayuda.' },
  { number: 6, emoji: '6_', emojiId: '1579126802054385674', title: 'Sin suplantación', summary: 'Identifícate con honestidad.', detail: 'No te hagas pasar por miembros del equipo, otros usuarios o servicios oficiales. No uses nombres, avatares o mensajes para engañar a la comunidad.' },
  { number: 7, emoji: '7_', emojiId: '1579126803916660909', title: 'Respeta el soporte', summary: 'Abre tickets con información útil.', detail: 'Describe el problema con claridad, aporta detalles relevantes y espera la respuesta del equipo. No abras tickets duplicados ni abuses de los botones o menciones para exigir atención inmediata.' },
  { number: 8, emoji: '8_', emojiId: '1579126785067589765', title: 'Sin estafas ni promoción', summary: 'No engañes ni vendas sin permiso.', detail: 'Se prohíben las estafas, enlaces de phishing, sorteos falsos, ventas ajenas y publicidad o invitaciones a otros servidores sin autorización del equipo.' },
  { number: 9, emoji: '9_', emojiId: '1579126787181510758', title: 'Sigue las normas de Discord', summary: 'Cumple sus condiciones y políticas.', detail: 'Tu actividad debe cumplir los Términos de Servicio y las Normas de la Comunidad de Discord. No uses el servidor para eludir restricciones de la plataforma.' },
  { number: 10, emoji: '10', emojiId: '1579126789677260870', title: 'Sigue al equipo de moderación', summary: 'Colabora con sus indicaciones.', detail: 'Respeta las indicaciones del equipo cuando modera el servidor. Si no estás de acuerdo con una decisión, explícalo de forma privada mediante un ticket, sin iniciar discusiones públicas.' },
] as const;

export function buildCommunityRulesPanel() {
  const embed = new EmbedBuilder()
    .setTitle('Reglas de la comunidad | W1ngCore')
    .setDescription([
      'Bienvenido a W1ngCore. Lee estas reglas antes de participar. Pulsa un número para ver una explicación detallada.',
      '',
      ...COMMUNITY_RULES.map(rule => `<:${rule.emoji}:${rule.emojiId}> **${rule.title}** — ${rule.summary}`),
    ].join('\n'))
    .setColor(COMMUNITY_RULES_COLOR)
    .setFooter({ text: 'Selecciona un número para consultar esa regla.' });

  const rows = [0, 5].map(start => new ActionRowBuilder<ButtonBuilder>().addComponents(
    COMMUNITY_RULES.slice(start, start + 5).map(rule => new ButtonBuilder()
      .setCustomId(`community-rule:${rule.number}`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji({ name: rule.emoji, id: rule.emojiId })),
  ));

  return { embeds: [embed], components: rows };
}

export function buildCommunityRuleDetail(number: number) {
  const rule = COMMUNITY_RULES.find(item => item.number === number);
  if (!rule) return null;
  return new EmbedBuilder()
    .setTitle(`Regla ${rule.number}: ${rule.title}`)
    .setDescription(`<:${rule.emoji}:${rule.emojiId}> ${rule.detail}`)
    .setColor(COMMUNITY_RULES_COLOR);
}
