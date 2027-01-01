// A small client for the Mastodon API, plus the Boyeodon additions
// (see https://github.com/boyeojulgae/boyeodon/blob/boyeodon/docs/boyeodon/API.md).

import { File as FSFile } from 'expo-file-system';

import { t } from './i18n';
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
  // Only on your own account (verify_credentials): the text as typed, for editing
  source?: { note: string; fields: { name: string; value: string }[]; privacy?: string; sensitive?: boolean; language?: string | null; follow_requests_count?: number };
  discoverable?: boolean | null;
};

export type Announcement = { id: string; content: string; published_at: string; read?: boolean; emojis: Emoji[] };
export type Conversation = { id: string; unread: boolean; accounts: Account[]; last_status: Status | null };
export type StatusEdit = { content: string; spoiler_text: string; sensitive: boolean; created_at: string; account: Account; media_attachments: MediaAttachment[]; poll?: { options: { title: string }[] } | null };
export type TrendLink = { url: string; title: string; description: string; provider_name: string; image: string | null; author_name?: string };

export type Relationship = { id: string; following: boolean; followed_by: boolean; requested: boolean; blocking: boolean; muting: boolean; domain_blocking: boolean; note: string };

export type MediaAttachment = {
  id: string;
  type: 'image' | 'video' | 'gifv' | 'audio' | 'unknown';
  url: string;
  remote_url?: string | null;
  preview_url: string | null;
  description: string | null;
  meta?: { small?: { width: number; height: number; aspect?: number } };
};

export type Poll = {
  id: string;
  expires_at: string | null;
  expired: boolean;
  multiple: boolean;
  votes_count: number;
  voters_count: number | null;
  voted?: boolean;
  own_votes?: number[];
  options: { title: string; votes_count: number | null }[];
  emojis: Emoji[];
};

export type CustomEmoji = Emoji & { visible_in_picker: boolean; category?: string | null };

export type PostOptions = {
  spoiler_text?: string;
  visibility?: Status['visibility'];
  in_reply_to_id?: string;
  quoted_status_id?: string;
  media_ids?: string[];
  sensitive?: boolean;
  poll?: { options: string[]; expires_in: number; multiple: boolean };
  // ISO time at least 5 minutes ahead: the post is held by the server and goes out then
  scheduled_at?: string;
  language?: string;
};

export type EditOptions = Omit<PostOptions, 'in_reply_to_id' | 'quoted_status_id' | 'visibility' | 'scheduled_at'> & { media_attributes?: { id: string; description: string }[] };

export type ScheduledStatus = {
  id: string;
  scheduled_at: string;
  params: { text: string; spoiler_text?: string | null; visibility?: Status['visibility']; in_reply_to_id?: string | null; poll?: { options: string[] } | null; media_ids?: string[] | null };
  media_attachments: MediaAttachment[];
};

export type Translation = { content: string; spoiler_text: string; detected_source_language: string; provider: string };

export type MastoList = { id: string; title: string; replies_policy?: string; exclusive?: boolean };

export type FilterContext = 'home' | 'notifications' | 'public' | 'thread' | 'account';
export type Filter = {
  id: string;
  title: string;
  context: FilterContext[];
  expires_at: string | null;
  filter_action: 'warn' | 'hide' | 'blur';
  keywords: { id: string; keyword: string; whole_word: boolean }[];
};

export type FollowedTag = Tag & { following?: boolean };

/** One page of a list that pages with the Link header (bookmarks, favourites, mutes...) */
export type Page<T> = { items: T[]; next: string | null };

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
  mentions?: { id: string; username: string; acct: string; url: string }[];
  tags?: { name: string; url: string }[];
  card?: { url: string; title: string; description: string; image: string | null; provider_name?: string } | null;
  poll?: Poll | null;
  in_reply_to_id?: string | null;
  // Mastodon 4.5+: quote posts
  quote?: { state: string; quoted_status?: Status | null } | null;
  quote_approval?: { automatic: string[]; manual: string[]; current_user: 'automatic' | 'manual' | 'denied' | 'unknown' } | null;
  quotes_count?: number;
  edited_at?: string | null;
  pinned?: boolean;
  muted?: boolean;
  // Server-side keyword filters that matched this post (Mastodon 4.0+)
  filtered?: { filter: { id: string; title: string; filter_action: 'warn' | 'hide' | 'blur' }; keyword_matches?: string[] | null }[];
  // Set by the app when the post was deleted while on screen
  _deleted?: boolean;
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

export type Instance = { domain: string; title: string; version: string; configuration?: { urls?: { streaming?: string }; translation?: { enabled: boolean } } };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type Feed = 'home' | 'local' | 'federated';

// Turn a plain notification list into the grouped shape: favourites and boosts of the same
// post share one row, everything else gets its own
export function groupNotifications(list: Notification[]): GroupedNotifications {
  const accounts = new Map<string, Account>();
  const statuses = new Map<string, Status>();
  const groups: NotificationGroup[] = [];
  const byKey = new Map<string, NotificationGroup>();
  for (const n of list) {
    accounts.set(n.account.id, n.account);
    if (n.status) statuses.set(n.status.id, n.status);
    const groupable = (n.type === 'favourite' || n.type === 'reblog') && n.status;
    const key = groupable ? `${n.type}-${n.status!.id}` : `ungrouped-${n.id}`;
    const g = byKey.get(key);
    if (g) {
      g.notifications_count += 1;
      if (!g.sample_account_ids.includes(n.account.id) && g.sample_account_ids.length < 8) g.sample_account_ids.push(n.account.id);
      if (n.reaction) g.reactions = [...(g.reactions ?? []), n.reaction];
      continue;
    }
    const ng: NotificationGroup = {
      group_key: key,
      notifications_count: 1,
      type: n.type,
      most_recent_notification_id: n.id,
      latest_page_notification_at: n.created_at,
      sample_account_ids: [n.account.id],
      status_id: n.status?.id,
      reactions: n.reaction ? [n.reaction] : undefined,
    };
    byKey.set(key, ng);
    groups.push(ng);
  }
  return { accounts: [...accounts.values()], statuses: [...statuses.values()], notification_groups: groups };
}

export type NotificationRequest = { id: string; created_at: string; updated_at: string; account: Account; notifications_count: string | number; last_status?: Status | null };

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

  // Like request, but for lists that page with the Link header: returns the next page's path too
  private async page<T>(path: string): Promise<Page<T>> {
    const res = await fetch(path.startsWith('https://') ? path : `https://${this.domain}${path}`, {
      headers: { ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}), Accept: 'application/json' },
    });
    if (!res.ok) throw new ApiError(res.status, `HTTP ${res.status}`);
    const link = res.headers.get('link') ?? '';
    const next = link.match(/<([^>]+)>;\s*rel="next"/)?.[1] ?? null;
    // Only follow links to this server
    const safeNext = next && next.startsWith(`https://${this.domain}/`) ? next : null;
    return { items: (await res.json()) as T[], next: safeNext };
  }

  bookmarks(next?: string | null) {
    return this.page<Status>(next ?? '/api/v1/bookmarks?limit=30');
  }

  favourites(next?: string | null) {
    return this.page<Status>(next ?? '/api/v1/favourites?limit=30');
  }

  mutes(next?: string | null) {
    return this.page<Account>(next ?? '/api/v1/mutes?limit=40');
  }

  blocks(next?: string | null) {
    return this.page<Account>(next ?? '/api/v1/blocks?limit=40');
  }

  domainBlocks(next?: string | null) {
    return this.page<string>(next ?? '/api/v1/domain_blocks?limit=40');
  }

  followedTags(next?: string | null) {
    return this.page<FollowedTag>(next ?? '/api/v1/followed_tags?limit=40');
  }

  tag(name: string) {
    return this.request<FollowedTag>('GET', `/api/v1/tags/${encodeURIComponent(name)}`);
  }

  followTag(name: string, on: boolean) {
    return this.request<FollowedTag>('POST', `/api/v1/tags/${encodeURIComponent(name)}/${on ? 'follow' : 'unfollow'}`);
  }

  lists() {
    return this.request<MastoList[]>('GET', '/api/v1/lists');
  }

  createList(title: string) {
    return this.request<MastoList>('POST', '/api/v1/lists', { title });
  }

  deleteList(id: string) {
    return this.request<unknown>('DELETE', `/api/v1/lists/${id}`);
  }

  /** The lists of yours that this account is in */
  accountLists(accountId: string) {
    return this.request<MastoList[]>('GET', `/api/v1/accounts/${accountId}/lists`);
  }

  setInList(listId: string, accountId: string, on: boolean) {
    return this.request<unknown>(on ? 'POST' : 'DELETE', `/api/v1/lists/${listId}/accounts`, { account_ids: [accountId] });
  }

  listTimeline(id: string, params: { max_id?: string; min_id?: string } = {}) {
    const q = new URLSearchParams({ limit: '30' });
    if (params.max_id) q.set('max_id', params.max_id);
    if (params.min_id) q.set('min_id', params.min_id);
    return this.request<Status[]>('GET', `/api/v1/timelines/list/${id}?${q}`);
  }

  scheduledStatuses() {
    return this.request<ScheduledStatus[]>('GET', '/api/v1/scheduled_statuses?limit=40');
  }

  cancelScheduled(id: string) {
    return this.request<unknown>('DELETE', `/api/v1/scheduled_statuses/${id}`);
  }

  reschedule(id: string, scheduledAt: string) {
    return this.request<ScheduledStatus>('PUT', `/api/v1/scheduled_statuses/${id}`, { scheduled_at: scheduledAt });
  }

  filters() {
    return this.request<Filter[]>('GET', '/api/v2/filters');
  }

  createFilter(f: { title: string; context: FilterContext[]; filter_action: 'warn' | 'hide'; expires_in?: number; keywords: { keyword: string; whole_word: boolean }[] }) {
    return this.request<Filter>('POST', '/api/v2/filters', {
      title: f.title,
      context: f.context,
      filter_action: f.filter_action,
      ...(f.expires_in ? { expires_in: f.expires_in } : {}),
      keywords_attributes: f.keywords,
    });
  }

  deleteFilter(id: string) {
    return this.request<unknown>('DELETE', `/api/v2/filters/${id}`);
  }

  /** The posting and reading defaults set in the web interface */
  preferences() {
    return this.request<Record<string, string | boolean | null>>('GET', '/api/v1/preferences');
  }

  announcements() {
    return this.request<Announcement[]>('GET', '/api/v1/announcements');
  }

  dismissAnnouncement(id: string) {
    return this.request<unknown>('POST', `/api/v1/announcements/${id}/dismiss`);
  }

  pin(id: string, on: boolean) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/${on ? 'pin' : 'unpin'}`);
  }

  /** Stop (or start again) notifications for replies in this conversation */
  muteConversation(id: string, on: boolean) {
    return this.request<Status>('POST', `/api/v1/statuses/${id}/${on ? 'mute' : 'unmute'}`);
  }

  statusHistory(id: string) {
    return this.request<StatusEdit[]>('GET', `/api/v1/statuses/${id}/history`);
  }

  favouritedBy(id: string, next?: string | null) {
    return this.page<Account>(next ?? `/api/v1/statuses/${id}/favourited_by?limit=40`);
  }

  rebloggedBy(id: string, next?: string | null) {
    return this.page<Account>(next ?? `/api/v1/statuses/${id}/reblogged_by?limit=40`);
  }

  followers(id: string, next?: string | null) {
    return this.page<Account>(next ?? `/api/v1/accounts/${id}/followers?limit=40`);
  }

  following(id: string, next?: string | null) {
    return this.page<Account>(next ?? `/api/v1/accounts/${id}/following?limit=40`);
  }

  followRequests(next?: string | null) {
    return this.page<Account>(next ?? '/api/v1/follow_requests?limit=40');
  }

  answerFollowRequest(accountId: string, accept: boolean) {
    return this.request<Relationship>('POST', `/api/v1/follow_requests/${accountId}/${accept ? 'authorize' : 'reject'}`);
  }

  pinnedStatuses(accountId: string) {
    return this.request<Status[]>('GET', `/api/v1/accounts/${accountId}/statuses?pinned=true`);
  }

  conversations(next?: string | null) {
    return this.page<Conversation>(next ?? '/api/v1/conversations?limit=30');
  }

  readConversation(id: string) {
    return this.request<Conversation>('POST', `/api/v1/conversations/${id}/read`);
  }

  deleteConversation(id: string) {
    return this.request<unknown>('DELETE', `/api/v1/conversations/${id}`);
  }

  trendingTags() {
    return this.request<(Tag & { history?: { day: string; uses: string; accounts: string }[] })[]>('GET', '/api/v1/trends/tags?limit=10');
  }

  trendingStatuses(offset = 0) {
    return this.request<Status[]>('GET', `/api/v1/trends/statuses?limit=20&offset=${offset}`);
  }

  trendingLinks() {
    return this.request<TrendLink[]>('GET', '/api/v1/trends/links?limit=10');
  }

  /** Change your own profile. Pictures are sent as files; leave anything out to keep it. */
  async updateProfile(p: { display_name?: string; note?: string; locked?: boolean; fields?: { name: string; value: string }[]; avatar?: { uri: string; name: string; type: string }; header?: { uri: string; name: string; type: string } }) {
    const form = new FormData();
    if (p.display_name !== undefined) form.append('display_name', p.display_name);
    if (p.note !== undefined) form.append('note', p.note);
    if (p.locked !== undefined) form.append('locked', p.locked ? 'true' : 'false');
    if (p.fields) {
      // Send every slot, so a field that was cleared is removed on the server
      for (let i = 0; i < 4; i++) {
        form.append(`fields_attributes[${i}][name]`, p.fields[i]?.name ?? '');
        form.append(`fields_attributes[${i}][value]`, p.fields[i]?.value ?? '');
      }
    }
    for (const key of ['avatar', 'header'] as const) {
      const f = p[key];
      if (f) form.append(key, new FSFile(f.uri) as unknown as Blob, f.name);
    }
    const res = await fetch(`https://${this.domain}/api/v1/accounts/update_credentials`, { method: 'PATCH', headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' }, body: form });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const json = await res.json();
        if (json?.error) message = String(json.error);
      } catch {}
      throw new ApiError(res.status, message);
    }
    return (await res.json()) as Account;
  }

  deleteStatus(id: string) {
    return this.request<Status>('DELETE', `/api/v1/statuses/${id}`);
  }

  /** The text as it was typed (for editing): plain text, not HTML */
  statusSource(id: string) {
    return this.request<{ id: string; text: string; spoiler_text: string }>('GET', `/api/v1/statuses/${id}/source`);
  }

  editStatus(id: string, status: string, options: EditOptions = {}) {
    return this.request<Status>('PUT', `/api/v1/statuses/${id}`, { status, ...options });
  }

  translate(id: string, lang: string) {
    return this.request<Translation>('POST', `/api/v1/statuses/${id}/translate`, { lang });
  }

  async homeMarker(): Promise<string | null> {
    const m = await this.request<{ home?: { last_read_id: string } }>('GET', '/api/v1/markers?timeline[]=home');
    return m.home?.last_read_id ?? null;
  }

  setHomeMarker(lastReadId: string) {
    return this.request<unknown>('POST', '/api/v1/markers', { home: { last_read_id: lastReadId } });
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

  // Grouped notifications came in Mastodon 4.3. Older servers (fedibird.com runs 4.2) answer 404,
  // so after that we read the plain list and group it here the same way.
  private noGroupedNotifications = false;

  async notifications(params: { max_id?: string; types?: string[] } = {}): Promise<GroupedNotifications> {
    const q = new URLSearchParams({ limit: '30', expand_accounts: 'full' });
    if (params.max_id) q.set('max_id', params.max_id);
    for (const type of params.types ?? []) q.append('types[]', type);
    if (!this.noGroupedNotifications) {
      try {
        return await this.request<GroupedNotifications>('GET', `/api/v2/notifications?${q}`);
      } catch (e) {
        if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 410)) throw e;
        this.noGroupedNotifications = true;
      }
    }
    q.delete('expand_accounts');
    return groupNotifications(await this.request<Notification[]>('GET', `/api/v1/notifications?${q}`));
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

  report(accountId: string, comment: string, statusIds?: string[]) {
    return this.request<unknown>('POST', '/api/v1/reports', { account_id: accountId, comment, category: 'other', forward: true, ...(statusIds?.length ? { status_ids: statusIds } : {}) });
  }

  blockDomain(domain: string, on: boolean) {
    return this.request<unknown>(on ? 'POST' : 'DELETE', '/api/v1/domain_blocks', { domain });
  }

  // Mastodon 4.3+ holds some notifications back (e.g. private mentions from people you don't
  // follow) as "requests". Older servers answer 404: then there is nothing filtered.
  async filteredCount(): Promise<number> {
    try {
      const p = await this.request<{ summary?: { pending_requests_count?: number } }>('GET', '/api/v2/notifications/policy');
      return p.summary?.pending_requests_count ?? 0;
    } catch {
      return 0;
    }
  }

  notificationRequests() {
    return this.request<NotificationRequest[]>('GET', '/api/v1/notifications/requests?limit=40');
  }

  acceptRequest(id: string) {
    return this.request<unknown>('POST', `/api/v1/notifications/requests/${id}/accept`);
  }

  dismissRequest(id: string) {
    return this.request<unknown>('POST', `/api/v1/notifications/requests/${id}/dismiss`);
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

  post(status: string, options: PostOptions = {}) {
    return this.request<Status>('POST', '/api/v1/statuses', { status, ...options });
  }

  schedule(status: string, options: PostOptions & { scheduled_at: string }) {
    return this.request<ScheduledStatus>('POST', '/api/v1/statuses', { status, ...options });
  }

  status(id: string) {
    return this.request<Status>('GET', `/api/v1/statuses/${id}`);
  }

  context(id: string) {
    return this.request<{ ancestors: Status[]; descendants: Status[] }>('GET', `/api/v1/statuses/${id}/context`);
  }

  vote(pollId: string, choices: number[]) {
    return this.request<Poll>('POST', `/api/v1/polls/${pollId}/votes`, { choices });
  }

  customEmojis() {
    return this.request<CustomEmoji[]>('GET', '/api/v1/custom_emojis');
  }

  // Uploads an image; the server may still be processing it when this returns
  async uploadMedia(file: { uri: string; name: string; type: string }, description?: string) {
    const form = new FormData();
    // Expo's fetch can't send React Native's { uri, name, type } parts; it needs the file's bytes,
    // which expo-file-system's File gives (it implements Blob)
    const f = new FSFile(file.uri);
    form.append('file', f as unknown as Blob, file.name);
    if (description) form.append('description', description);
    const res = await fetch(`https://${this.domain}/api/v2/media`, { method: 'POST', headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' }, body: form });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const json = await res.json();
        if (json?.error) message = String(json.error);
      } catch {}
      throw new ApiError(res.status, message);
    }
    return (await res.json()) as MediaAttachment;
  }

  updateMedia(id: string, description: string) {
    return this.request<MediaAttachment>('PUT', `/api/v1/media/${id}`, { description });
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
  if (seconds < 60) return t('{v0}秒', { v0: seconds });
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t('{v0}分', { v0: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t('{v0}時間', { v0: hours });
  const days = Math.round(hours / 24);
  if (days < 30) return t('{v0}日', { v0: days });
  const d = new Date(iso);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}
