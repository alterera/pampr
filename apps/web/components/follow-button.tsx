'use client';

import { useApp } from './providers';
import { btn } from './ui';

export function FollowButton({ id, name, className = '' }: { id: string; name: string; className?: string }) {
  const { me, toggleFollow } = useApp();
  const on = !!me?.following.includes(id);
  return (
    <button type="button" onClick={() => void toggleFollow(id)} className={btn(on ? 'plain' : 'white', className)}>
      {on ? 'Following' : 'Follow'}
      <span className="sr-only"> {name}</span>
    </button>
  );
}
