export interface TelegramBot {
  id: string;
  user_id: string;
  name: string;
  /** The end of the saved token ("…AbCd"); the API never returns the token itself. */
  bot_token_hint?: string;
  // TODO: drop once every deployed API has stopped returning the token.
  bot_token?: string;
  chat_id: string;
  created_at: string;
  updated_at: string;
}

export interface CreateTelegramBotInput {
  name: string;
  /** Required to create a bot; when editing, empty or absent keeps the saved token. */
  bot_token?: string;
  chat_id: string;
}
