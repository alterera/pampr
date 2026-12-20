export type Role = 'USER' | 'ADMIN';
export type Visibility = 'FREE' | 'PREMIUM';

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
  /** Ids of followed companions. */
  following: string[];
  /** Unread messages across all chats. */
  unread: number;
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
  profilePhotoUrl: string | null;
  coverPhotoUrl: string | null;
  isOnline: boolean;
  categories: CategoryRef[];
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
  postCount?: number;
  /** null while there are too few to show. */
  followerCount: number | null;
}

export interface PostView {
  id: string;
  companionId: string;
  mediaType: 'IMAGE' | 'VIDEO';
  caption: string;
  visibility: Visibility;
  locked: boolean;
  previewUrl: string | null;
  mediaUrl: string | null;
  /** What the photo shows; empty while locked. */
  alt: string;
  liked: boolean;
  /** null while there are too few to show. */
  likeCount: number | null;
  publishedAt: string;
}

/** The little a feed, story or chat list needs to show who it is. */
export interface CompanionMini {
  id: string;
  name: string;
  profilePhotoUrl: string;
}

export interface FeedPost extends PostView {
  companion: CompanionMini;
}

export interface FeedPage {
  items: FeedPost[];
  nextCursor: string | null;
}

export interface StoryGroup {
  companion: CompanionMini;
  stories: PostView[];
}

export type PostKind = 'POST' | 'STORY';

export interface AdminPost {
  id: string;
  companionId: string;
  kind: PostKind;
  mediaType: MediaKind;
  caption: string;
  visibility: Visibility;
  previewUrl: string | null;
  mediaUrl: string | null;
  publishAt: string;
  isApproved: boolean;
  likeCount: number;
}

export type ReportReason = 'UNDERAGE' | 'ILLEGAL' | 'REAL_PERSON' | 'HARMFUL' | 'OTHER';

export interface AdminReport {
  id: string;
  reason: string;
  details: string;
  createdAt: string;
  userEmail: string;
  companionName: string;
  postId: string | null;
  postPreviewUrl: string | null;
  text: string | null;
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
export interface AdminCompanion extends Omit<CompanionProfile, 'followerCount'> {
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
  categoryIds: string[];
  /** Posts, and library items that are live in chat. */
  _count?: { posts: number; media: number };
}

export type MediaKind = 'IMAGE' | 'VIDEO';

/** A photo/video a companion sent in chat (never includes the private URL). */
export interface ChatMediaView {
  id: string;
  type: MediaKind;
  caption: string;
  previewUrl: string | null;
  unlocked: boolean;
}

export interface ChatMessageView {
  id: string;
  role: 'USER' | 'COMPANION';
  content: string;
  createdAt: string;
  media: ChatMediaView | null;
  /** The post or story this message answers. */
  replyTo: { id: string; kind: PostKind; caption: string; previewUrl: string | null } | null;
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
  todo: { reports: number; postsToApprove: number; mediaDrafts: number };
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
  kinds: { kind: 'REPLY' | 'MEMORY' | 'FIRST_MESSAGE' | 'IMAGE' | 'VIDEO' | 'CAPTION' | 'TEST'; paidBy: 'PREMIUM' | 'FREE' | 'ADMIN'; costInr: number; count: number }[];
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
