import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { ChatClient } from './chat-client';

export default function ChatPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <ChatClient />
    </Suspense>
  );
}
