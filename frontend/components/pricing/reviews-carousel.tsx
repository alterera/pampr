'use client';

import { Star } from 'lucide-react';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { REVIEWS } from '@/lib/plans';

export function ReviewsCarousel() {
  return (
    <Carousel opts={{ align: 'start', loop: true }} className="sm:px-12">
      <CarouselContent>
        {REVIEWS.map((r, i) => (
          <CarouselItem key={i} className="basis-[85%] sm:basis-1/2 lg:basis-1/3">
            <figure className="flex h-full flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-5">
              <span className="flex gap-0.5 text-amber-400" aria-label={`${r.rating} out of 5 stars`}>
                {Array.from({ length: 5 }, (_, s) => (
                  <Star key={s} className={`size-4 ${s < r.rating ? 'fill-current' : 'text-zinc-600'}`} />
                ))}
              </span>
              <blockquote className="flex-1 text-sm text-zinc-200">“{r.text}”</blockquote>
              <figcaption className="text-sm font-semibold text-white">{r.name}</figcaption>
            </figure>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious className="left-0 hidden sm:flex" />
      <CarouselNext className="right-0 hidden sm:flex" />
    </Carousel>
  );
}
