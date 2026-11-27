export type Role = 'USER' | 'ADMIN';
export type Visibility = 'FREE' | 'SOFT_LOCKED' | 'HARD_LOCKED';

export interface Me {
  id: string;
  email: string;
  role: Role;
  creditBalance: number;
  ageConfirmed: boolean;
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
