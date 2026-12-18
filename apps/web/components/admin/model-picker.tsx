'use client';

import { useEffect, useId, useState } from 'react';
import { useApp } from '@/components/providers';
import type { CatalogModel, ModelKind } from '@pampr/contracts';
import { input } from './ui';

/** One request per kind per page load: the lists are large (hundreds of models). */
const cache = new Map<ModelKind, Promise<CatalogModel[]>>();

export function useCatalog(kind: ModelKind) {
  const { call } = useApp();
  const [models, setModels] = useState<CatalogModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let p = cache.get(kind);
    if (!p) {
      p = call<CatalogModel[]>(`/admin/ai/models?kind=${kind}`);
      cache.set(kind, p);
      p.catch(() => cache.delete(kind));
    }
    let live = true;
    p.then((m) => live && setModels(m)).catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [call, kind]);
  return { models, error };
}

/**
 * Searchable model field: type to filter NanoGPT's live list, or paste any model id.
 * Empty = "use default" where the caller allows it.
 */
export function ModelPicker({
  kind,
  value,
  onChange,
  placeholder,
  onlyReference,
}: {
  kind: ModelKind;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** Image: only models that accept reference images. Video: only image-to-video. */
  onlyReference?: boolean;
}) {
  const listId = useId();
  const { models, error } = useCatalog(kind);
  const options = (models ?? []).filter((m) => !onlyReference || m.referenceInput);
  const current = models?.find((m) => m.id === value);

  return (
    <div className="flex flex-col gap-1">
      <input className={input} list={listId} value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder={placeholder ?? 'Search models…'} spellCheck={false} />
      <datalist id={listId}>
        {options.map((m) => (
          <option key={m.id} value={m.id}>
            {[m.name, m.nsfw ? '18+' : null, m.priceLabel].filter(Boolean).join(' · ')}
          </option>
        ))}
      </datalist>
      <span className="text-[11px] text-zinc-500">
        {error
          ? `Couldn’t load the model list (${error}). You can still type a model id.`
          : !models
            ? 'Loading NanoGPT models…'
            : current
              ? [current.name, current.nsfw ? '18+ allowed' : 'SFW only', current.priceLabel].filter(Boolean).join(' · ')
              : value
                ? 'Not in NanoGPT’s list: check the id.'
                : `${options.length} models available`}
      </span>
    </div>
  );
}
