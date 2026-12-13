/**
 * Production dependency adapters for audience tools.
 *
 * Kept out of `tools-audience.ts` so unit tests can inject fakes without
 * loading the Next-only module graph (telegram.ts imports the db adapter
 * with extensionless paths that Node's test loader cannot resolve).
 */
import {
  getBotToken,
  isTelegramConfigured,
  sendTelegramMessage,
  setBotToken,
  verifyBotToken,
} from "../telegram.ts";
import {
  deleteImage,
  isSupabaseConfigured,
  listImages,
  uploadDataUri,
} from "../supabase-storage.ts";
import { db } from "../db.ts";

export function createProductionAudienceDeps(enroll: {
  enrollContact: (id: string, trigger: string, ctx?: Record<string, unknown>) => Promise<number>;
  processDueEnrollments: (limit?: number) => Promise<number>;
}) {
  return {
    enrollContact: enroll.enrollContact as never,
    processDueEnrollments: enroll.processDueEnrollments as never,
    media: {
      isConfigured: () => isSupabaseConfigured(),
      listImages: () => listImages(),
      uploadDataUri: (dataUri: string) => uploadDataUri(dataUri),
      deleteImage: (path: string) => deleteImage(path),
    },
    telegram: {
      isConfigured: () => isTelegramConfigured(),
      getStatus: async () => {
        const token = await getBotToken();
        if (!token) return { configured: false };
        const info = await verifyBotToken(token);
        if (info.ok) return { configured: true, botUsername: info.username, botFirstName: info.firstName };
        return { configured: true, error: info.error || "token invalid" };
      },
      configure: async (token: string) => {
        const info = await verifyBotToken(token);
        if (!info.ok) return { ok: false, error: info.error || "Telegram rejected this token" };
        await setBotToken(token);
        return { ok: true, botUsername: info.username };
      },
      disconnect: async () => { await setBotToken(""); },
      sendMessage: (chatId: string | null | undefined, text: string) => sendTelegramMessage(chatId, text),
      stats: async () => {
        const [withTelegram, connected, empties] = await Promise.all([
          db.contact.count({ where: { telegram: { not: null } } }),
          db.contact.count({ where: { telegramChatId: { not: null } } }),
          db.contact.count({ where: { telegram: "" } }),
        ]);
        return {
          contactsWithTelegram: Math.max(0, withTelegram - empties),
          contactsConnected: connected,
        };
      },
    },
  };
}
