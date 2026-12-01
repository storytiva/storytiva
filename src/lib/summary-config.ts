import "server-only";

export function summaryEnabled(userId: string) {
  return Boolean(process.env.OPENAI_API_KEY && process.env.STORYTIVA_SUMMARY_MODEL
    && process.env.STORYTIVA_SUMMARY_USER_ID === userId);
}
