// The real Librus backend, or sample data for the browser preview used
// during development (EXPO_PUBLIC_DEMO=1). The phone build never sets that
// variable, so it always talks to Librus.
import * as demo from './demo';
import * as api from './librus/api';
import { login, logout, setCredentials } from './librus/http';

export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

const real = {
  login,
  logout,
  setCredentials,
  loadSnapshot: api.loadSnapshot,
  loadMessages: api.loadMessages,
  messagesIssue: api.messagesIssue,
  listMessages: api.listMessages,
  openMessage: api.openMessage,
  loadRecipientGroups: api.loadRecipientGroups,
  loadRecipients: api.loadRecipients,
  sendMessage: api.sendMessage,
  downloadAttachment: api.downloadAttachment,
  withdrawMessage: api.withdrawMessage,
  markNoticeRead: api.markNoticeRead,
};

export const backend: typeof real = DEMO ? demo.backend : real;
