// A small client for the Mastodon API, plus the Boyeodon additions
// (see https://github.com/boyeojulgae/boyeodon/blob/boyeodon/docs/boyeodon/API.md).

export type Emoji = { shortcode: string; url: string; static_url: string };

export type Account = {
  id: string;
  username: string;
  acct: string;
  display_name: string;
  avatar: string;
  avatar_static: string;
  header?: string;
  header_static?: string;
  note?: string;
  url: string;
  emojis: Emoji[];
  bot?: boolean;
  locked?: boolean;
  followers_count?: number;
  following_count?: number;
  statuses_count?: number;
  fields?: { name: string; value: string; verified_at: string | null }[];
};

export type Relationship = { id: string; following: boolean; followed_by: boolean; requested: boolean; blocking: boolean; muting: boolean; domain_blocking: boolean; note: string };

export type MediaAttachment = {
  id: string;
  type: 'image' | 'video' | 'gifv' | 'audio' | 'unknown';
  url: string;
  preview_url: string | null;
  description: string | null;
  meta?: { small?: { width: number; height: number; aspect?: number } };
};

export type Reaction = { name: string; count: number; url?: string; static_url?: string };

export type Status = {
  id: string;
  uri: string;
  url: string | null;
  created_at: string;
  account: Account;
  content: string;
  spoiler_text: string;
  sensitive: boolean;
  visibility: 'public' | 'unlisted' | 'private' | 'direct';
  language: string | null;
  replies_count: number;
  reblogs_count: number;
  favourites_count: number;
  favourited?: boolean;
  reblogged?: boolean;
  bookmarked?: boolean;
  reblog: Status | null;
  media_attachments: MediaAttachment[];
  emojis: Emoji[];
  // Boyeodon
  reactions?: Reaction[];
  my_reaction?: { name: string; url?: string; static_url?: string } | null;
};

export type NotificationGroup = {
  group_key: string;
  notifications_count: number;
  type: 'mention' | 'status' | 'reblog' | 'follow' | 'follow_request' | 'favourite' | 'poll' | 'update' | string;
  most_recent_notification_id: string;
  latest_page_notification_at?: string;
  sample_account_ids: string[];
  status_id?: string;
  // Boyeodon
  reactions?: { account_id: string; name: string; url?: string; static_url?: string }[];
};

export type GroupedNotifications = {
  accounts: Account[];
  statuses: Status[];
  notification_groups: NotificationGroup[];
};

export type Notification = {
  id: string;
  type: string;
  created_at: string;
  account: Account;
  status?: Status | null;
  // Boyeodon: the emoji attached to a favourite
  reaction?: { account_id: string; name: string; url?: string; static_url?: string };
};

export type Tag = { name: string; url: string; history?: { day: string; uses: string; accounts: string }[] };
export type SearchResults = { accounts: Account[]; statuses: Status[]; hashtags: Tag[] };

export type ServerStats = {
  sampled_at: string;
  cpu: { cores: number; usage_percent: number } | null;
  memory: { total_bytes: number; used_bytes: number; used_percent: number } | null;
  disk: { total_bytes: number; used_bytes: number; used_percent: number } | null;
  database_bytes: number | null;
  redis_bytes: number | null;
  load_average: number[] | null;
  sidekiq: {
    enqueued: number;
    retries: number;
    dead: number;
    busy: number;
    default_latency_seconds: number;
    processed_per_minute?: number | null;
  } | null;
};

export type Instance = { domain: string; title: string; version: string; configuration?: { urls?: { streaming?: string } } };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type Feed = 'home' | 'local' | 'federated';

export class Client {
  constructor(public readonly domain: string, private readonly token: string) {}

  private async request<T>(method: string, path: string, body?: Record<string, unknown>): Promise<T> {
    const res = await fetch(`https://${this.domain}${path}`, {
      method,
      headers: {
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const json = await res.json();
        if (json?.error) message = String(json.error);
      } catch {
        // not JSON
      }
      throw new ApiError(res.status, message);
    }
    return (await res.json()) as T;
  }

  verifyCredentials() {
    return this.request<Account>('GET', '/api/v1/accounts/verify_credentials');
  }

  timeline(feed: Feed, params: { max_id?: string; since_id?: string; min_id?: string; limit?: number } = {}) {
    const q = new URLSearchParams({ limit: String(params.limit ?? 30) });
    if (params.max_id) q.set('max_id', params.max_id);
    if (params.since_id) q.set('since_id', params.since_id);
    if (params.min_id) q.set('min_id', params.min_id);
    if (feed === 'local') q.set('local', 'true');
    const path = feed === 'home' ? '/api/v1/timelines/home' : '/api/v1/timelines/public';
    return this.request<Status[]>('GET', `${path}?${q}`);
  }

  notifications(params: { max_id?: string } = {}) {
    const q = new URLSearchParams({ limit: '30', expand_accounts: 'full' });
    if (params.max_id) q.set('max_id', params.max_id);
    return this.request<GroupedNotifications>('GET', `/api/v2/notifications?${q}`);
  }

  account(id: string) {
    return this.request<Account>('GET', `/api/v1/accounts/${id}`);
  }

  lookupAccount(acct: string) {
    return this.request<Account>('GET', `/api/v1/accounts/lookup?acct=${encodeURIComponent(acct)}`);
  }

  accountStatuses(id: string, params: { max_id?: string; exclude_replies?: boolean; only_media?: boolean } = {}) {
    const q = new URLSearchParams({ limit: '30' });
    if (params.max_id) q.set('max_id', params.max_id);
    if (params.exclude_replies) q.set('exclude_replies', 'true');
    if (params.only_media) q.set('only_media', 'true');
    return this.request<Status[]>('GET', `/api/v1/accounts/${id}/statuses?${q}`);
  }

  async relationship(id: string) {
    const list = await this.request<Relationship[]>('GET', `/api/v1/accounts/relationships?id[]=${id}`);
    return list[0] ?? null;
  }

  follow(id: string) {
    return this.request<Relationship>('POST', `/api/v1/accounts/${id}/follow`);
  }

  unfollow(id: string) {
    return this.request<Relationship>('POST', `/api/v1/accounts/${id}/unfollow`);
  }

  setNote(id: string, comment: string) {
    return this.request<Relationship>('POST', `/api/v1/accounts/${id}/note`, { comment });
  }

  mute(id: string, on: boolean) {
    return this.request<Relationship>('POST', `/api/v1/accounts/${id}/${on ? 'mute' : 'unmute'}`);
  }

  block(id: string, on: boolean) {
    return this.request<Relationship>('POST', `/api/v1/accounts/${id}/${on ? 'block' : 'unblock'}`);
  }

  report(accountId: string, comment: string) {
    return this.request<unknown>('POST', '/api/v1/reports', { account_id: accountId, comment, category: 'other', forward: true });
  }

  blockDomain(domain: string, on: boolean) {
    return this.request<unknown>(on ? 'POST' : 'DELETE', '/api/v1/domain_blocks', { domain });
  }

  latestNotifications(limit = 10) {
    return this.request<Notification[]>('GET', `/api/v1/notifications?limit=${limit}`);
  }

  // Where the user stopped reading (shared with the web UI and other apps)
  async notificationMarker(): Promise<string | null> {
    const res = await this.request<{ notifications?: { last_read_id: string } }>('GET', '/api/v1/markers?timeline[]=notifications');
    return res.notifications?.last_read_id ?? null;
  }

  setNotificationMarker(lastReadId: string) {
    return this.request<unknown>('POST', '/api/v1/markers', { notifications: { last_read_id: lastReadId } });
  }

  search(q: string, type?: 'accounts' | 'statuses' | 'hashtags') {
    const params = new URLSearchParams({ q, resolve: 'true', limit: '20' });
    if (type) params.set('type', type);
    return this.request<SearchResults>('GET', `/api/v2/search?${params}`);
  }

  tagTimeline(tag: string, params: { max_id?: string } = {}) {
    const q = new URLSearchParams({ limit: '30' });
    if (params.max_id) q.set('max_id', params.max_id);
    return this.request<Status[]>('GET', `/api/v1/timelines/tag/${encodeURIComponent(tag)}?${q}`);
  }

  post(status: string, options: { spoiler_text?: string; visibility?: Status['visibility']; in_reply_to_id?: string } = {}) {
    return this.request<Status>('POST', '/api/v1/statuses', { status, ...options });
  }

  favourite(id: string) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/favourite`);
  }

  unfavourite(id: string) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/unfavourite`);
  }

  reblog(id: string) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/reblog`);
  }

  unreblog(id: string) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/unreblog`);
  }

  bookmark(id: string) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/bookmark`);
  }

  unbookmark(id: string) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/unbookmark`);
  }

  // Boyeodon 1.0.1+
  react(id: string, name: string) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/react`, { name });
  }

  // Boyeodon: admins only (403 otherwise)
  serverStats() {
    return this.request<ServerStats>('GET', '/api/v1/admin/boyeodon/server_stats');
  }

  instance() {
    return this.request<Instance>('GET', '/api/v2/instance');
  }

  // Opens the streaming API (the same live connection the web UI uses).
  // The token goes in the WebSocket protocol header rather than the URL.
  async openStream(): Promise<WebSocket> {
    let base = `wss://${this.domain}`;
    try {
      const streaming = (await this.instance()).configuration?.urls?.streaming;
      if (streaming) base = streaming.replace(/\/$/, '');
    } catch {
      // fall back to the server's own address
    }
    return new WebSocket(`${base}/api/v1/streaming`, this.token);
  }
}

export function isBoyeodon(version: string | undefined) {
  return !!version && version.includes('+boyeodon.');
}

export function boyeodonVersion(version: string | undefined) {
  const match = version?.match(/\+boyeodon\.(\d+\.\d+\.\d+)/);
  return match?.[1] ?? null;
}

// Boyeodon 1.0.1 added POST /api/v1/statuses/:id/react
export function canSendReactions(version: string | undefined) {
  const v = boyeodonVersion(version);
  if (!v) return false;
  const [major, minor, patch] = v.split('.').map(Number);
  return major > 1 || (major === 1 && (minor > 0 || patch >= 1));
}

// Newer Mastodon ids sort as longer, then larger strings
export function compareIds(a: string, b: string) {
  return a.length - b.length || (a > b ? 1 : a < b ? -1 : 0);
}

// Mastodon sends HTML; turn it into plain text for display
export function htmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();
}

export function relativeTime(iso: string, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${seconds}秒`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}分`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}時間`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}日`;
  const d = new Date(iso);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}
