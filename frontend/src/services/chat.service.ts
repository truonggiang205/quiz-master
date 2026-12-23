import { apiClient } from './api';

export interface ChatUser {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: string;
}

export interface Conversation {
  id: string;
  participants: string[];
  lastMessageAt: string;
  createdAt: string;
  otherUser?: ChatUser | null;
  lastMessage?: Message | null;
  unreadCount?: number;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  isRead: boolean;
  createdAt: string;
  sender?: ChatUser;
}

/** Must match MESSAGE_PAGE_SIZE in the backend chat service. */
export const MESSAGE_PAGE_SIZE = 50;

export const chatService = {
  async getConversations(): Promise<Conversation[]> {
    const res = await apiClient.get('/chat/conversations');
    return res.data?.data || [];
  },

  /** Newest messages, or the page just before message `before`. */
  async getMessages(conversationId: string, before?: string): Promise<Message[]> {
    const res = await apiClient.get(`/chat/conversations/${conversationId}/messages`, { params: { before } });
    return res.data?.data || [];
  },

  async searchUsers(query: string): Promise<ChatUser[]> {
    const res = await apiClient.get(`/chat/search-users?q=${encodeURIComponent(query)}`);
    return res.data?.data || [];
  }
};
