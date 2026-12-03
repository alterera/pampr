import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/errors.js';
import { AiService } from './ai.service.js';

export type ModelKind = 'text' | 'image' | 'video';

/** Trimmed model entry for admin pickers. */
export interface CatalogModel {
  id: string;
  name: string;
  priceLabel: string | null;
  nsfw: boolean;
  /** Image: accepts reference images. Video: image-to-video. */
  referenceInput: boolean;
  category: string | null;
  /** Image: allowed `size` values. Video: allowed resolutions. */
  resolutions: string[];
  /** Video only: allowed durations in seconds. */
  durations: number[];
}

const CACHE_MS = 10 * 60_000;
const PATHS: Record<ModelKind, string> = {
  text: '/api/v1/models?detailed=true',
  image: '/api/v1/image-models',
  video: '/api/v1/video-models',
};

type Raw = Record<string, unknown> & {
  id: string;
  name?: string;
  category?: string | null;
  available?: boolean | null;
  pricing?: Record<string, unknown>;
  capabilities?: Record<string, unknown>;
  supported_parameters?: Record<string, unknown>;
};

/** Live model lists from NanoGPT (public endpoints, cached 10 min). */
@Injectable()
export class NanoGptCatalogService {
  private readonly cache = new Map<ModelKind, { at: number; items: CatalogModel[] }>();

  constructor(private readonly ai: AiService) {}

  async list(kind: ModelKind): Promise<CatalogModel[]> {
    const hit = this.cache.get(kind);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.items;
    const origin = this.ai.providerOrigin || 'https://api.nano-gpt.com';
    let res: Response;
    try {
      res = await fetch(`${origin}${PATHS[kind]}`, { headers: this.ai.authHeaders(), signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      throw unavailable(e instanceof Error ? e.message : String(e));
    }
    if (!res.ok) throw unavailable(`HTTP ${res.status}`);
    const json = (await res.json()) as { data?: Raw[] };
    const items = (json.data ?? [])
      .filter((m) => m.available !== false)
      .map((m) => toCatalog(kind, m))
      .sort((a, b) => a.name.localeCompare(b.name));
    this.cache.set(kind, { at: Date.now(), items });
    return items;
  }
}

function toCatalog(kind: ModelKind, m: Raw): CatalogModel {
  const caps = m.capabilities ?? {};
  const params = m.supported_parameters ?? {};
  const base = { id: m.id, name: m.name ?? m.id, category: m.category ?? null };
  if (kind === 'text') {
    const p = m.pricing as { prompt?: number; completion?: number } | undefined;
    return {
      ...base,
      priceLabel: p?.prompt != null ? `$${p.prompt}/$${p.completion ?? '?'} per 1M tok` : null,
      nsfw: m.category === 'Uncensored',
      referenceInput: false,
      resolutions: [],
      durations: [],
    };
  }
  if (kind === 'image') {
    const per = (m.pricing as { per_image?: Record<string, number> } | undefined)?.per_image ?? {};
    const prices = Object.values(per).filter((v) => typeof v === 'number');
    return {
      ...base,
      priceLabel: prices.length ? `$${Math.min(...prices)}/image` : null,
      nsfw: caps.nsfw === true,
      referenceInput: caps.image_to_image === true,
      resolutions: Array.isArray(params.resolutions) ? (params.resolutions as string[]) : [],
      durations: [],
    };
  }
  const pricing = (m.pricing ?? {}) as Record<string, unknown>;
  const perSec = pricing.per_second_by_resolution as Record<string, number> | undefined;
  const p = (params.parameters ?? {}) as Record<string, { options?: { value: string }[]; min?: number; max?: number }>;
  const resolutions = p.resolution?.options?.map((o) => o.value).filter(Boolean) ?? (perSec ? Object.keys(perSec) : []);
  const d = p.duration;
  const durations = d?.options
    ? d.options.map((o) => Number(o.value)).filter((n) => Number.isFinite(n))
    : d?.min != null && d.max != null
      ? [...new Set([d.min, 5, 8, 10].filter((n) => n >= d.min! && n <= d.max!))]
      : Array.isArray(pricing.supported_durations)
        ? (pricing.supported_durations as number[])
        : [];
  return {
    ...base,
    priceLabel: perSec ? `$${Math.min(...Object.values(perSec))}/s` : typeof pricing.per_second === 'number' ? `$${pricing.per_second}/s` : null,
    nsfw: caps.nsfw === true,
    referenceInput: caps.image_to_video === true,
    resolutions,
    durations,
  };
}

function unavailable(detail: string) {
  return new AppError('PROVIDER_UNAVAILABLE', `Couldn’t load models from NanoGPT (${detail}).`, HttpStatus.BAD_GATEWAY);
}
