export type Role = 'USER' | 'ADMIN';
export type Visibility = 'FREE' | 'SOFT_LOCKED' | 'HARD_LOCKED';

export interface Me {
  id: string;
  email: string;
  role: Role;
  creditBalance: number;
  ageConfirmed: boolean;
  /** Set while the user has Premium (active, or cancelled with time left). */
  premium: { planCode: PlanCode; until: string; cancelAtPeriodEnd: boolean } | null;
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
  messageCost: number;
  postCount?: number;
}

export interface PostView {
  id: string;
  companionId: string;
  mediaType: 'IMAGE' | 'VIDEO';
  caption: string;
  visibility: Visibility;
  unlockPrice: number;
  locked: boolean;
  unlocked: boolean;
  previewUrl: string | null;
  mediaUrl: string | null;
  createdAt: string;
  unlockCount?: number;
}

export interface CreditPackage {
  id: string;
  name: string;
  priceInr: number;
  baseCredits: number;
  bonusCredits: number;
  totalCredits: number;
}

export interface UnlockResult {
  post: PostView;
  alreadyUnlocked: boolean;
  charged: number;
  balance: number;
}

/** Admin view of a companion (includes private fields). */
export interface AdminCompanion extends CompanionProfile {
  systemPrompt: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  isActive: boolean;
  categoryIds: string[];
  _count?: { posts: number };
}

export interface ChatMessageView {
  id: string;
  role: 'USER' | 'COMPANION';
  content: string;
  createdAt: string;
}

export interface ChatView {
  companion: CompanionProfile;
  messages: ChatMessageView[];
  balance: number;
}

// ---------- Premium subscriptions ----------

export type PlanCode = 'm1' | 'm3' | 'm6' | 'm12';

/** Discount and per-month price are derived by the server from the base price. */
export interface SubscriptionPlan {
  code: PlanCode;
  label: string;
  intervalMonths: number;
  priceInr: number;
  listPriceInr: number;
  perMonthInr: number;
  discountPct: number;
  badge: string | null;
  monthlyCredits: number;
  isActive: boolean;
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
  renewalPriceInr: number;
  intervalMonths: number;
}

export type SubscriptionStatus = 'PENDING' | 'ACTIVE' | 'CANCELLED' | 'EXPIRED';

export interface MySubscription {
  id: string;
  status: SubscriptionStatus;
  plan: SubscriptionPlan;
  provider: string;
  firstChargeInr: number;
  renewalPriceInr: number;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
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
