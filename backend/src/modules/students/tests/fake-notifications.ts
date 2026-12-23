/** In-memory stand-in for the parts of NotificationsService that StudentsService uses. */
export function createFakeNotifications() {
  const sent: { recipientId: string; title: string; actionUrl: string | null }[] = [];
  return {
    sent,
    createPersonalNotification: async (recipientId: string, title: string, _message: string, actionUrl?: string) => {
      sent.push({ recipientId, title, actionUrl: actionUrl ?? null });
    },
    findPersonalNotification: async (recipientId: string, actionUrl: string) =>
      sent.find((n) => n.recipientId === recipientId && n.actionUrl === actionUrl) ?? null,
    hasPendingAction: async (actionUrl: string) => sent.some((n) => n.actionUrl === actionUrl),
    consumeAction: async (recipientId: string, actionUrl: string) => {
      sent.forEach((n) => { if (n.recipientId === recipientId && n.actionUrl === actionUrl) n.actionUrl = null; });
    },
    cancelAction: async (actionUrl: string) => {
      sent.forEach((n) => { if (n.actionUrl === actionUrl) n.actionUrl = null; });
    },
  };
}
