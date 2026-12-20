/**
 * Compile-time only: the API must send what @pampr/contracts promises the web app.
 * If a response shape drifts from the shared type, `pnpm build` / `pnpm typecheck` fails here.
 */
import type {
  AdminCompanion,
  AdminCosts,
  AdminCoupon,
  AdminMedia,
  AdminPost,
  AdminReport,
  AdminSubscription,
  CatalogModel,
  Category,
  ChatMediaUnlockResult,
  ChatMediaView,
  ChatMessageView,
  ChatHistory,
  ChatView,
  CompanionCard,
  CompanionProfile,
  CouponRedemption,
  FeedPage,
  InboxItem,
  Me,
  LimitSettings,
  MessageAllowance,
  MySubscription,
  PostView,
  Quote,
  StoryGroup,
  SubscriptionPlan,
} from '@pampr/contracts';
import type { CostsService } from '../admin/costs.service.js';
import type { AdminService } from '../admin/admin.service.js';
import type { toAdminPostView } from '../admin/posts.service.js';
import type { CatalogModel as ApiCatalogModel } from '../ai/nanogpt-catalog.service.js';
import type { ChatMediaService } from '../chat/chat-media.service.js';
import type { ChatService, toMessageView } from '../chat/chat.service.js';
import type { toCategoryView, toCompanionCard, toCompanionProfile, toPostView } from '../content/dto.js';
import type { FeedService } from '../content/feed.service.js';
import type { toAdminMediaView, toChatMediaView } from '../media/media.dto.js';
import type { ReportsController } from '../reports/reports.module.js';
import type { CouponsService } from '../subscriptions/coupons.service.js';
import type { EntitlementsService } from '../subscriptions/entitlements.service.js';
import type { toPlanView } from '../subscriptions/pricing.js';
import type { SubscriptionsService, toSubscriptionView } from '../subscriptions/subscriptions.service.js';
import type { MeController } from '../users/me.controller.js';

/** What a value looks like after JSON.stringify (dates become ISO strings). */
type Json<T> = T extends Date ? string : T extends (infer U)[] ? Json<U>[] : T extends object ? { [K in keyof T]: Json<T[K]> } : T;
/** Errors unless the JSON form of `Actual` is assignable to `Contract`. */
type Sends<Contract, Actual extends Contract> = Actual;
/** JSON form of what a function or service method returns. */
type Out<F extends (...args: any[]) => unknown> = Json<Awaited<ReturnType<F>>>;

export type ContractChecks = [
  // Billing
  Sends<SubscriptionPlan, Out<typeof toPlanView>>,
  Sends<Quote, Out<SubscriptionsService['quote']>>,
  Sends<MySubscription, Out<typeof toSubscriptionView>>,
  Sends<AdminSubscription[], Out<SubscriptionsService['listForAdmin']>>,
  Sends<MessageAllowance, Out<EntitlementsService['messageAllowance']>>,
  Sends<LimitSettings, Out<EntitlementsService['settings']>>,
  Sends<AdminCoupon[], Out<CouponsService['list']>>,
  Sends<CouponRedemption[], Out<CouponsService['redemptions']>>,
  Sends<AdminCosts, Out<CostsService['report']>>,
  // Chat + media
  Sends<ChatView, Out<ChatService['getChat']>>,
  Sends<ChatHistory, Out<ChatService['getEarlier']>>,
  Sends<ChatMessageView, Out<typeof toMessageView>>,
  Sends<ChatMediaView, Out<typeof toChatMediaView>>,
  Sends<ChatMediaUnlockResult, Out<ChatMediaService['unlock']>>,
  Sends<AdminMedia, Out<typeof toAdminMediaView>>,
  Sends<CatalogModel, Json<ApiCatalogModel>>,
  // Content + account
  Sends<Pick<AdminCompanion, 'persona' | 'systemPrompt' | 'llmModel' | 'categoryIds' | '_count'>, Out<AdminService['getCompanion']>>,
  Sends<Category, Out<typeof toCategoryView>>,
  Sends<CompanionCard, Out<typeof toCompanionCard>>,
  Sends<CompanionProfile, Out<typeof toCompanionProfile>>,
  Sends<PostView, Out<typeof toPostView>>,
  Sends<FeedPage, Out<FeedService['feed']>>,
  Sends<StoryGroup[], Out<FeedService['stories']>>,
  Sends<AdminPost, Out<typeof toAdminPostView>>,
  Sends<AdminReport[], Out<ReportsController['list']>>,
  Sends<InboxItem[], Out<ChatService['inbox']>>,
  Sends<Me, Out<MeController['me']>>,
];
