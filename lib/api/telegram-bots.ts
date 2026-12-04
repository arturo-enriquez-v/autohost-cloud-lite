import type { TelegramBot, CreateTelegramBotInput } from "@/lib/features/telegram-bots/types";

export async function fetchTelegramBots(): Promise<TelegramBot[]> {
  const res = await fetch("/api/telegram-bots");
  if (!res.ok) throw new Error("Failed to fetch Telegram bots");
  return res.json();
}

export async function createTelegramBot(data: CreateTelegramBotInput): Promise<TelegramBot> {
  const res = await fetch("/api/telegram-bots", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Failed to create bot" }));
    throw new Error(err.error || "Failed to create bot");
  }
  return res.json();
}

export async function updateTelegramBot(id: string, data: CreateTelegramBotInput): Promise<TelegramBot> {
  const res = await fetch(`/api/telegram-bots/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Failed to update bot" }));
    throw new Error(err.error || "Failed to update bot");
  }
  return res.json();
}

export async function deleteTelegramBot(id: string): Promise<void> {
  const res = await fetch(`/api/telegram-bots/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Failed to delete bot" }));
    throw new Error(err.error || "Failed to delete bot");
  }
}

/**
 * Sends a test message with a saved bot, on the server. Returns "unsupported" when the API has no such
 * endpoint yet (older APIs).
 */
export async function testSavedTelegramBot(id: string): Promise<"ok" | "unsupported"> {
  const res = await fetch(`/api/telegram-bots/${id}/test`, { method: "POST" });
  if (res.status === 404 || res.status === 405) {
    const err = await res.json().catch(() => ({}));
    // A 404 from an API with the route means the bot is gone; an older API answers "404 page not found".
    if (!err.error || /page not found|method not allowed/i.test(err.error)) return "unsupported";
    throw new Error(err.error);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to send test message");
  }
  return "ok";
}

export async function testTelegramBot(data: { bot_token: string; chat_id: string }): Promise<void> {
  const res = await fetch("/api/telegram-bots/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Failed to send test message" }));
    throw new Error(err.error || "Failed to send test message");
  }
}
