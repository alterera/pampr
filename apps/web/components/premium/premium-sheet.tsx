'use client';

import { useState } from 'react';
import { Modal } from '../modal';
import { Checkout } from './checkout';

/** Opens wherever a limit is reached, so people can carry on from where they were. */
export function PremiumSheet({ reason, onClose }: { reason?: string; onClose: () => void }) {
  // Cashfree's window is part of the page, and an open dialog blocks the page. So the sheet hides while they pay.
  const [paying, setPaying] = useState(false);
  return (
    <Modal title="Pampr Premium" onClose={onClose} hidden={paying}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2 pr-10">
          <h2 className="display-light text-[1.75rem]">{reason ?? 'Get everything'}</h2>
          <p>Unlimited chat*, every photo and video they send you, every episode, and tokens for their private content.</p>
        </header>
        <Checkout onPaid={onClose} onPaying={setPaying} />
      </div>
    </Modal>
  );
}
