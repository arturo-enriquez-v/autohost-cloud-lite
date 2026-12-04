// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

const ENTITIES: Record<string, string> = {
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&amp;": "&",
};

/**
 * Plain text of an alert message. Alerts are written as Telegram HTML (`<b>`, `<code>`, escaped
 * `&lt;`...), and the panel shows them as text: tags are dropped and entities decoded in one pass,
 * so a decoded `&lt;b&gt;` is not taken for a tag.
 */
export function telegramHtmlToText(message: string): string {
  return message.replace(/<[^>]*>|&(?:lt|gt|quot|#39|amp);/g, (m) => ENTITIES[m] ?? "");
}
