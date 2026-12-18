/**
 * Compile-time only: the API must send what @pampr/contracts promises the web app.
 * If a response shape drifts from the shared type, `pnpm build` / `pnpm typecheck` fails here.
 */
import type {
  AdminCoupon,
  AdminMedia,
  AdminSubscription,
  CatalogModel,
  Category,
  ChatMediaUnlockResult,
  ChatMediaView,
  ChatMessageView,
  ChatView,
  CompanionCard,
  CompanionProfile,
  CouponRedemption,
  CreditPackage,
  Me,
  MediaAllowance,
  MySubscription,
  PostView,
  Quote,
  SubscriptionPlan,
  UnlockResult,
} from '@pampr/contracts';
import type { CatalogModel as ApiCatalogModel } from '../ai/nanogpt-catalog.service.js';
import type { ChatMediaService } from '../chat/chat-media.service.js';
import type { ChatService, toMessageView } from '../chat/chat.service.js';
import type { toCategoryView, toCompanionCard, toCompanionProfile, toPackageView, toPostView } from '../content/dto.js';
import type { ContentService } from '../content/content.service.js';
import type { toAdminMediaView, toChatMediaView } from '../media/media.dto.js';
import type { CouponsService } from '../subscriptions/coupons.service.js';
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
  Sends<MediaAllowance | null, Out<SubscriptionsService['mediaAllowance']>>,
  Sends<AdminCoupon[], Out<CouponsService['list']>>,
  Sends<CouponRedemption[], Out<CouponsService['redemptions']>>,
  Sends<CreditPackage, Out<typeof toPackageView>>,
  // Chat + media
  Sends<ChatView, Out<ChatService['getChat']>>,
  Sends<ChatMessageView, Out<typeof toMessageView>>,
  Sends<ChatMediaView, Out<typeof toChatMediaView>>,
  Sends<ChatMediaUnlockResult, Out<ChatMediaService['unlock']>>,
  Sends<AdminMedia, Out<typeof toAdminMediaView>>,
  Sends<CatalogModel, Json<ApiCatalogModel>>,
  // Content + account
  Sends<Category, Out<typeof toCategoryView>>,
  Sends<CompanionCard, Out<typeof toCompanionCard>>,
  Sends<CompanionProfile, Out<typeof toCompanionProfile>>,
  Sends<PostView, Out<typeof toPostView>>,
  Sends<UnlockResult, Out<ContentService['unlock']>>,
  Sends<Me, Out<MeController['me']>>,
];
