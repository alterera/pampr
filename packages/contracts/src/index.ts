export type Role = 'USER' | 'ADMIN';

export interface Me {
  id: string;
  email: string;
  role: Role;
  ageConfirmed: boolean;
  /** Set while the user has Premium (active, or cancelled with time left). */
  premium: { planCode: PlanCode; until: string } | null;
  messages: MessageAllowance;
  /** null until the user picks on the first visit. */
  interestedIn: InterestedIn | null;
  /** Companions may write first. */
  allowPings: boolean;
  /** Unread messages across all chats. */
  unread: number;
  /** Can be spent only while they have Premium. */
  tokens: number;
  /** Shown in live rooms. null until they pick one. */
  nickname: string | null;
  /** Notifications they haven't seen. */
  notifications: number;
}

export type InterestedIn = 'WOMEN' | 'MEN' | 'EVERYONE';

/** Messages sent today (India time) out of what the user may send today. */
export interface MessageAllowance {
  limit: number;
  used: number;
  remaining: number;
  resetsAt: string;
  /** What is left of the messages in this Premium, once it gets low. 0 when they are used up and the free number a day applies. */
  includedLeft: number | null;
}

export interface CompanionCard {
  id: string;
  name: string;
  age: number;
  gender: string;
  city: string;
  languages: string[];
  tags: string[];
  bio: string;
  /** One line: what is going on between them and the user right now. May be empty. */
  situation: string;
  profilePhotoUrl: string | null;
  coverPhotoUrl: string | null;
  isOnline: boolean;
  categories: CategoryRef[];
  /** What else there is of them right now: the id of the newest one, or null. */
  offers: { series: string | null; pack: string | null; live: string | null };
}

export interface CategoryRef {
  slug: string;
  name: string;
}

export interface Category extends CategoryRef {
  id: string;
  description: string | null;
  sortOrder: number;
  companionCount: number;
}

export interface AdminCategory extends Category {
  isActive: boolean;
}

export interface CompanionProfile extends CompanionCard {
  welcomeMessage: string;
  icebreakers: string[];
  /** How they met, written to the user. */
  story: string;
  /** Who they are to the user. */
  relationship: string;
}

/** GET /companions/:id/photos */
export interface ProfilePhotos {
  photos: { id: string; type: MediaKind; caption: string; url: string; previewUrl: string | null }[];
  /** How many more they send only in chat. */
  inChat: number;
}

/** The little a chat list or a photo needs to show who it is. */
export interface CompanionMini {
  id: string;
  name: string;
  profilePhotoUrl: string;
}

export type ReportReason = 'UNDERAGE' | 'ILLEGAL' | 'REAL_PERSON' | 'HARMFUL' | 'OTHER';

export interface AdminReport {
  id: string;
  reason: string;
  details: string;
  createdAt: string;
  userEmail: string;
  companionName: string;
  /** The photo or video it is about, if any. */
  media: { type: MediaKind; url: string | null } | null;
  text: string | null;
  /** Set when it is about a message in a live room, so it can be taken down. */
  liveMessageId: string | null;
}

/** What they call the user in Hindi: the closeness of "you". */
export type AddressForm = 'tum' | 'aap' | 'tu';

/** A companion's character, field by field. The API turns it into the prompt (apps/api/src/chat/persona.ts). */
export interface Persona {
  core: string;
  hidden: string;
  wants: string;
  life: string;
  loves: string;
  hates: string;
  speech: string;
  comfort: string;
  intimacy: string;
  never: string;
  address: AddressForm;
  /** Words in an everyday reply. Emotional and intimate moments get more. */
  replyWords: number;
  /** Teases once before the first photo in a chat. */
  teasePhotos: boolean;
  /** How their day is going. One is picked each day, the same for everyone. */
  dayMoods: string[];
  /** Each line of `reply` is its own bubble. */
  examples: { user: string; reply: string }[];
}

/** Admin view of a companion (includes private fields). */
export interface AdminCompanion extends CompanionProfile {
  /** null: the companion still runs on the plain `systemPrompt`. */
  persona: Persona | null;
  systemPrompt: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  /** NanoGPT chat model override; null = admin default. */
  llmModel: string | null;
  /** Character sheet NanoGPT uses to keep generated media on-model. */
  referenceSheetUrl: string | null;
  isActive: boolean;
  /** Place on Home, lowest first. null = after the picked ones. */
  featuredRank: number | null;
  categoryIds: string[];
  /** Library items that are live. */
  _count?: { media: number };
}

export type MediaKind = 'IMAGE' | 'VIDEO';

/** A photo/video a companion sent in chat. */
export interface ChatMediaView {
  id: string;
  type: MediaKind;
  caption: string;
  previewUrl: string | null;
  unlocked: boolean;
  /** Set once it is open. Short-lived: GET /chat/media/:id/url gives a fresh one. */
  url: string | null;
}

export interface ChatMessageView {
  id: string;
  role: 'USER' | 'COMPANION';
  content: string;
  createdAt: string;
  media: ChatMediaView | null;
}

/** GET /chat/photos: everything companions have sent this user, newest first. */
export interface MyPhotos {
  items: { id: string; companion: CompanionMini; media: ChatMediaView; sentAt: string }[];
  /** Pass as ?before= for the next page. */
  nextCursor: string | null;
  freeMediaLeft: number;
}

export interface InboxItem {
  companion: CompanionMini;
  unread: number;
  lastMessage: { fromMe: boolean; content: string; mediaType: MediaKind | null; createdAt: string };
}

/** A stretch of a conversation, oldest first. */
export interface ChatHistory {
  messages: ChatMessageView[];
  /** There are older ones: GET /chat/:companionId/earlier?before=<id of the first message here>. */
  hasMore: boolean;
}

export interface ChatView extends ChatHistory {
  companion: CompanionProfile;
  allowance: MessageAllowance;
  /** Photos/videos a free user can still open. Premium opens all of them. */
  freeMediaLeft: number;
}

export interface ChatMediaUnlockResult {
  media: ChatMediaView;
  url: string;
  expiresIn: number;
  freeMediaLeft: number;
}

// ---------- Admin: overview and test chat ----------

export interface AdminOverview {
  users: { total: number; new7d: number; active7d: number };
  messages: { today: number; last7d: number };
  premium: { active: number; sales30d: number; revenue30dInr: number; payingUsers: number };
  /** Waiting for the admin. */
  todo: { reports: number; mediaDrafts: number };
  /** AI used by all free users today, and the most they may use. */
  freeBudget: { spentInr: number; budgetInr: number };
}

export type ReplyMood = 'CRISIS' | 'SAD' | 'INTIMATE' | 'STORY' | 'GOODBYE' | 'CASUAL';
export type Closeness = 'NEW' | 'FAMILIAR' | 'CLOSE' | 'ATTACHED';

/** One reply from the test chat. Nothing is saved. */
export interface TestChatReply {
  reply: string;
  media: { id: string; type: MediaKind; caption: string; url: string | null } | null;
  /** What the engine decided before the model wrote anything. */
  mood: ReplyMood;
  photo: 'NONE' | 'OFFERED' | 'SENT' | 'TEASED' | 'EMPTY';
  words: number;
  ms: number;
  model: string | null;
}

// ---------- AI models + media library (admin) ----------

export type ModelKind = 'text' | 'image' | 'video';

export interface CatalogModel {
  id: string;
  name: string;
  priceLabel: string | null;
  nsfw: boolean;
  referenceInput: boolean;
  category: string | null;
  resolutions: string[];
  durations: number[];
}

export interface AiSettings {
  chatModel: string | null;
  crisisModel: string | null;
  summaryModel: string | null;
  imageModel: string;
  videoModel: string;
  envChatModel: string | null;
  envSummaryModel: string | null;
}

export interface AdminMedia {
  id: string;
  companionId: string;
  type: MediaKind;
  source: 'UPLOAD' | 'GENERATED';
  status: 'GENERATING' | 'READY' | 'FAILED';
  caption: string;
  tags: string[];
  previewUrl: string | null;
  /** Signed URL of the original (15 min), for review. */
  mediaUrl: string | null;
  prompt: string | null;
  model: string | null;
  sourceMediaId: string | null;
  error: string | null;
  isLive: boolean;
  /** Shown to everyone on the profile. */
  onProfile: boolean;
  sentCount: number;
  unlockCount: number;
  createdAt: string;
}

// ---------- Premium subscriptions ----------

export type PlanCode = 'd7' | 'm1' | 'm3';

/** The discount is measured against buying the 1-month plan for the same number of days. */
export interface SubscriptionPlan {
  code: PlanCode;
  label: string;
  durationDays: number;
  /** Included in one purchase, to use on any day. */
  messages: number;
  /** Come with one purchase. */
  tokens: number;
  priceInr: number;
  listPriceInr: number;
  perDayInr: number;
  discountPct: number;
  badge: string | null;
  isActive: boolean;
}

/** Edited in Admin: daily message limits and free media tries. */
export interface LimitSettings {
  freeFirstDayMessages: number;
  freeDailyMessages: number;
  /** Only stops bots. Each plan has its own total. */
  premiumDailyMessages: number;
  freeMediaTrial: number;
  companionsWriteFirst: boolean;
}

/** Numbers behind the limits. Admin only. Rupees, except where the name says otherwise. */
export interface CostSettings {
  /** AI all free users together may use in a day. */
  freeDailyBudgetInr: number;
  /** AI all live rooms together may use in a day. */
  liveDailyBudgetInr: number;
  /** What one message is expected to cost, memory included. */
  messageCostInr: number;
  usdInr: number;
  gstPct: number;
  feePct: number;
}

/** GET /admin/costs: money in, AI cost and what is left. "Received" is after tax and fees. */
export interface AdminCosts {
  settings: CostSettings;
  /** Measured over the last 7 days. Null until there are enough messages. */
  messageCostInr: number | null;
  freeToday: { spentInr: number; budgetInr: number };
  total: { paidInr: number; receivedInr: number; costInr: number; profitInr: number; sales: number };
  days: { day: string; receivedInr: number; costInr: number }[];
  kinds: { kind: 'REPLY' | 'MEMORY' | 'FIRST_MESSAGE' | 'IMAGE' | 'VIDEO' | 'CAPTION' | 'TEST' | 'LIVE'; paidBy: 'PREMIUM' | 'FREE' | 'ADMIN' | 'LIVE'; costInr: number; count: number }[];
  /** `allMessagesInr`: what it costs when someone uses every message. */
  plans: { code: PlanCode; label: string; priceInr: number; receivedInr: number; aiBudgetInr: number; allMessagesInr: number }[];
  /** The ten people who cost the most. */
  users: { email: string; costInr: number; receivedInr: number }[];
}

export interface PromoError {
  code: string;
  message: string;
}

export interface Quote {
  plan: SubscriptionPlan;
  promo: { code: string; description: string; discountInr: number } | null;
  promoError: PromoError | null;
  dueTodayInr: number;
  durationDays: number;
  /** Messages this purchase includes. Fewer than the plan's when a code lowers the price a lot. */
  includedMessages: number;
  /** Tokens this purchase includes. A code lowers them in step with the price. */
  includedTokens: number;
}

/** CANCELLED only appears on legacy rows from the old recurring design. */
export type SubscriptionStatus = 'PENDING' | 'ACTIVE' | 'CANCELLED' | 'EXPIRED';

export interface MySubscription {
  id: string;
  status: SubscriptionStatus;
  plan: SubscriptionPlan;
  provider: string;
  firstChargeInr: number;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  createdAt: string;
}

export interface AdminSubscription extends MySubscription {
  userEmail: string;
  /** What they have left right now. */
  userTokens: number;
  couponCode: string | null;
}

export type CouponType = 'PERCENT' | 'FLAT';

export interface AdminCoupon {
  id: string;
  code: string;
  description: string;
  type: CouponType;
  value: number;
  maxDiscountInr: number | null;
  planCodes: PlanCode[];
  startsAt: string | null;
  expiresAt: string | null;
  maxRedemptions: number | null;
  perUserLimit: number;
  newSubscribersOnly: boolean;
  isActive: boolean;
  createdAt: string;
  redeemedCount: number;
  reservedCount: number;
}

export interface CouponRedemption {
  id: string;
  userEmail: string;
  planCode: PlanCode;
  discountInr: number;
  status: 'RESERVED' | 'REDEEMED' | 'RELEASED';
  createdAt: string;
}

// ---------- Tokens ----------

/** Extra tokens Premium members can buy. */
export interface TokenPack {
  id: string;
  tokens: number;
  priceInr: number;
  isActive: boolean;
}

export type TokenReason = 'PREMIUM' | 'RECHARGE' | 'PACK' | 'ADMIN';

/** GET /tokens */
export interface MyTokens {
  balance: number;
  packs: TokenPack[];
  /** The latest 50 changes, newest first. `amount` is negative when they were spent. */
  history: { id: string; amount: number; reason: TokenReason; note: string; createdAt: string }[];
}

// ---------- Private content, series, Discover and live rooms ----------
// Links to photos and videos are signed and stop working after a few hours. Ask again for fresh ones.

export interface PackCard {
  id: string;
  title: string;
  companion: CompanionMini;
  /** Blurred until they own it. */
  coverUrl: string | null;
  photos: number;
  videos: number;
  priceTokens: number;
  owned: boolean;
}

/** GET /packs/:id */
export interface PackPage extends PackCard {
  description: string;
  items: {
    id: string;
    fileId: string;
    type: MediaKind;
    caption: string;
    seconds: number | null;
    /** Blurred until they own it. */
    previewUrl: string | null;
    url: string | null;
  }[];
}

export interface PackUnlockResult {
  pack: PackPage;
  /** Tokens left. */
  tokens: number;
}

/** A series: a bundle of shorts, one per episode. */
export interface SeriesCard {
  id: string;
  title: string;
  coverUrl: string | null;
  cast: CompanionMini[];
  episodeCount: number;
}

export interface Episode {
  id: string;
  fileId: string;
  number: number;
  title: string;
  seconds: number | null;
  posterUrl: string | null;
  /** null = needs Premium. The first episode is open to everyone. */
  url: string | null;
  watched: boolean;
}

/** GET /series/:id */
export interface SeriesPage extends SeriesCard {
  description: string;
  episodes: Episode[];
}

/** A short video on Discover, with one button. */
export interface ClipView {
  id: string;
  fileId: string;
  companion: CompanionMini;
  caption: string;
  url: string;
  posterUrl: string | null;
  opens: { kind: 'CHAT' | 'SERIES' | 'PACK'; id: string };
}

export interface LiveCard {
  id: string;
  title: string;
  companion: CompanionMini;
  posterUrl: string | null;
  /** People in the room right now. */
  viewers: number;
}

export interface LiveMessageView {
  id: string;
  /** The companion's name, or the nickname of whoever wrote it. */
  name: string;
  fromCompanion: boolean;
  mine: boolean;
  content: string;
  createdAt: string;
}

/** GET /live/:id */
export interface LiveRoomView extends LiveCard {
  fileId: string;
  videoUrl: string;
  /** The latest ones, oldest first. */
  messages: LiveMessageView[];
}

export type LiveReaction = '❤️' | '🔥' | '😍' | '😂' | '👏';

/** Events on GET /live/:id/events, by name. */
export interface LiveEvents {
  message: LiveMessageView;
  /** An admin took a message down. */
  gone: { id: string };
  react: { emoji: LiveReaction };
  viewers: { viewers: number };
  /** The room is over. */
  closed: Record<string, never>;
}

export interface BannerView {
  id: string;
  title: string;
  text: string;
  button: string;
  href: string;
  imageUrl: string;
}

/** GET /home. Empty lists mean the section is hidden. */
export interface HomeView {
  banners: BannerView[];
  packs: PackCard[];
  /** `ranked`: ordered by real views. Until there are enough, the admin's order. */
  shorts: { ranked: boolean; series: SeriesCard[] };
}

/** GET /search?q= */
export interface SearchResults {
  companions: (CompanionMini & { age: number; city: string })[];
  series: SeriesCard[];
  packs: PackCard[];
}

export interface NotificationView {
  id: string;
  kind: 'MESSAGE' | 'PREMIUM_ENDING' | 'EPISODE' | 'PACK';
  title: string;
  text: string;
  href: string;
  imageUrl: string | null;
  at: string;
  isNew: boolean;
}

// ---------- Admin: Home, private content, series, Discover and live rooms ----------

export interface AdminFile {
  id: string;
  type: MediaKind;
  url: string;
  posterUrl: string | null;
  seconds: number | null;
}

/** POST /admin/files/start: where the browser sends a big video. */
export interface UploadTicket {
  id: string;
  url: string;
}

export interface AdminBanner {
  id: string;
  file: AdminFile;
  title: string;
  text: string;
  button: string;
  href: string;
  isLive: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export interface AdminPack {
  id: string;
  companion: CompanionMini;
  title: string;
  description: string;
  priceTokens: number;
  isLive: boolean;
  /** People who bought it. It can't be deleted once there are any. */
  soldCount: number;
  tokensEarned: number;
  items: { id: string; caption: string; file: AdminFile }[];
}

export interface AdminSeries {
  id: string;
  title: string;
  description: string;
  cover: AdminFile;
  cast: CompanionMini[];
  isLive: boolean;
  episodes: { id: string; title: string; isLive: boolean; views: number; file: AdminFile }[];
}

export interface AdminClip {
  id: string;
  companion: CompanionMini;
  caption: string;
  seriesId: string | null;
  packId: string | null;
  isLive: boolean;
  file: AdminFile;
}

export interface AdminLiveRoom {
  id: string;
  companion: CompanionMini;
  title: string;
  file: AdminFile;
  isOn: boolean;
  /** Minutes after midnight, India time. */
  fromMinute: number | null;
  toMinute: number | null;
  /** On right now, by the switch or by the hours. */
  liveNow: boolean;
  viewers: number;
}

export interface AdminLiveMessage {
  id: string;
  name: string;
  userEmail: string | null;
  content: string;
  deleted: boolean;
  /** This person can't write until then. */
  mutedUntil: string | null;
  createdAt: string;
}

/** What POST /admin/order can put in order. "featured" is the companions on Home. */
export type OrderKind = 'banners' | 'packs' | 'items' | 'series' | 'episodes' | 'clips' | 'featured';
