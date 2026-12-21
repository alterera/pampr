/**
 * Compile-time only: the API must send what @pampr/contracts promises the web app.
 * If a response shape drifts from the shared type, `pnpm build` / `pnpm typecheck` fails here.
 */
import type {
  AdminBanner,
  AdminClip,
  AdminCompanion,
  AdminCosts,
  AdminCoupon,
  AdminFile,
  AdminLiveMessage,
  AdminLiveRoom,
  AdminMedia,
  AdminPack,
  AdminReport,
  AdminSeries,
  AdminSubscription,
  CatalogModel,
  Category,
  ChatMediaUnlockResult,
  ChatMediaView,
  ChatMessageView,
  ChatHistory,
  ChatView,
  ClipView,
  CompanionCard,
  CompanionProfile,
  CouponRedemption,
  HomeView,
  InboxItem,
  Me,
  LimitSettings,
  LiveCard,
  LiveRoomView,
  MessageAllowance,
  MyPhotos,
  MySubscription,
  MyTokens,
  NotificationView,
  PackCard,
  PackPage,
  PackUnlockResult,
  ProfilePhotos,
  Quote,
  SearchResults,
  SeriesCard,
  SeriesPage,
  SubscriptionPlan,
  TokenPack,
  UploadTicket,
} from '@pampr/contracts';
import type { CostsService } from '../admin/costs.service.js';
import type { AdminService } from '../admin/admin.service.js';
import type { CatalogModel as ApiCatalogModel } from '../ai/nanogpt-catalog.service.js';
import type { ChatMediaService } from '../chat/chat-media.service.js';
import type { ChatService, toMessageView } from '../chat/chat.service.js';
import type { toCategoryView, toCompanionCard, toCompanionProfile } from '../content/dto.js';
import type { ContentService } from '../content/content.service.js';
import type { FilesService } from '../files/files.service.js';
import type { AdminLiveService } from '../live/admin-live.service.js';
import type { LiveService } from '../live/live.service.js';
import type { toAdminMediaView, toChatMediaView } from '../media/media.dto.js';
import type { AdminProductsService } from '../products/admin-products.service.js';
import type { HomeService } from '../products/home.service.js';
import type { NotificationsService } from '../products/notifications.service.js';
import type { PacksService } from '../products/packs.service.js';
import type { SeriesService } from '../products/series.service.js';
import type { ReportsController } from '../reports/reports.module.js';
import type { CouponsService } from '../subscriptions/coupons.service.js';
import type { EntitlementsService } from '../subscriptions/entitlements.service.js';
import type { toPlanView } from '../subscriptions/pricing.js';
import type { SubscriptionsService, toSubscriptionView } from '../subscriptions/subscriptions.service.js';
import type { TokensService } from '../tokens/tokens.service.js';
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
  Sends<MyPhotos, Out<ChatMediaService['mine']>>,
  Sends<AdminMedia, Out<typeof toAdminMediaView>>,
  Sends<CatalogModel, Json<ApiCatalogModel>>,
  // Content + account
  Sends<Pick<AdminCompanion, 'persona' | 'systemPrompt' | 'llmModel' | 'categoryIds' | '_count'>, Out<AdminService['getCompanion']>>,
  Sends<Category, Out<typeof toCategoryView>>,
  Sends<CompanionCard, Out<typeof toCompanionCard>>,
  Sends<CompanionProfile, Out<typeof toCompanionProfile>>,
  Sends<ProfilePhotos, Out<ContentService['photos']>>,
  Sends<AdminReport[], Out<ReportsController['list']>>,
  Sends<InboxItem[], Out<ChatService['inbox']>>,
  Sends<Me, Out<MeController['me']>>,
  // Tokens, private content, series, Discover, live rooms
  Sends<MyTokens, Out<TokensService['mine']>>,
  Sends<TokenPack[], Out<TokensService['packs']>>,
  Sends<HomeView, Out<HomeService['home']>>,
  Sends<ClipView[], Out<HomeService['clips']>>,
  Sends<SearchResults, Out<HomeService['search']>>,
  Sends<PackCard[], Out<PacksService['list']>>,
  Sends<PackPage, Out<PacksService['page']>>,
  Sends<PackUnlockResult, Out<PacksService['unlock']>>,
  Sends<SeriesCard[], Out<SeriesService['list']>>,
  Sends<SeriesPage, Out<SeriesService['page']>>,
  Sends<NotificationView[], Out<NotificationsService['list']>>,
  Sends<LiveCard[], Out<LiveService['list']>>,
  Sends<LiveRoomView, Out<LiveService['room']>>,
  // Admin
  Sends<AdminFile, Out<FilesService['addImage']>>,
  Sends<UploadTicket, Out<FilesService['startVideo']>>,
  Sends<AdminBanner[], Out<AdminProductsService['banners']>>,
  Sends<AdminPack[], Out<AdminProductsService['packs']>>,
  Sends<AdminSeries[], Out<AdminProductsService['series']>>,
  Sends<AdminClip[], Out<AdminProductsService['clips']>>,
  Sends<AdminLiveRoom[], Out<AdminLiveService['rooms']>>,
  Sends<AdminLiveMessage[], Out<AdminLiveService['messages']>>,
];
