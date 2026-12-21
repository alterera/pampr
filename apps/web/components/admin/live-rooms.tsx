'use client';

import type { AdminCompanion, AdminLiveMessage, AdminLiveRoom } from '@pampr/contracts';
import { MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '@/components/modal';
import { useApp } from '@/components/providers';
import { Button, Empty, Notice, Toggle } from '@/components/ui';
import { clock } from '@/lib/time';
import { CompanionSelect, FileField, FormDialog, ItemRow, Thumb, useRows } from './product-ui';
import { Badge, ConfirmButton, Field, ghost, input } from './ui';

const toTime = (m: number | null) => (m === null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const toMinute = (t: string) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Admin → Live rooms: a looping recorded video with a public chat. */
export function LiveRooms({ companions }: { companions: AdminCompanion[] | null }) {
  const rooms = useRows<AdminLiveRoom>('/admin/live');
  const [editing, setEditing] = useState<AdminLiveRoom | 'new' | null>(null);
  const [reading, setReading] = useState<AdminLiveRoom | null>(null);
  return (
    <>
      <Button className="w-fit" disabled={!companions} onClick={() => setEditing('new')}>
        <Plus className="size-4" aria-hidden /> New room
      </Button>
      {rooms.error && <Notice>{rooms.error}</Notice>}
      {!rooms.rows && !rooms.error && <div className="wait h-64" />}
      {rooms.rows?.length === 0 && (
        <Empty title="No rooms yet">
          The room plays one recorded video in a loop. Everyone can watch, Premium members can write, and the character answers some of them. People are told it’s AI and recorded.
        </Empty>
      )}
      <ul>
        {rooms.rows?.map((r) => (
          <ItemRow
            key={r.id}
            picture={<Thumb file={r.file} />}
            title={`${r.companion.name}: ${r.title}`}
            sub={`${r.fromMinute !== null && r.toMinute !== null ? `Every day ${toTime(r.fromMinute)} to ${toTime(r.toMinute)}, India time. ` : ''}${r.liveNow ? `${r.viewers} watching now.` : ''}`}
            badge={<Badge tone={r.liveNow ? 'ok' : 'plain'}>{r.liveNow ? 'Live now' : 'Closed'}</Badge>}
          >
            <Toggle checked={r.isOn} onChange={(isOn) => void rooms.change(`/admin/live/${r.id}`, 'PATCH', { isOn })} label={`Keep ${r.companion.name}’s room open`} />
            <button type="button" className={ghost} onClick={() => setReading(r)}>
              <MessageCircle className="size-4" aria-hidden /> Chat
            </button>
            <button type="button" className="icon-btn text-muted" onClick={() => setEditing(r)} aria-label={`Edit ${r.companion.name}’s room`} title="Edit">
              <Pencil className="size-4" />
            </button>
            <ConfirmButton label={`Delete ${r.companion.name}’s room`} ask="The room and its chat go." confirm="Delete" onConfirm={() => void rooms.change(`/admin/live/${r.id}`, 'DELETE')}>
              <Trash2 className="size-4" />
            </ConfirmButton>
          </ItemRow>
        ))}
      </ul>
      {editing && companions && <RoomForm room={editing === 'new' ? null : editing} companions={companions} onClose={() => setEditing(null)} onSaved={rooms.reload} />}
      {reading && <RoomChat room={reading} onClose={() => setReading(null)} />}
    </>
  );
}

function RoomForm({ room, companions, onClose, onSaved }: { room: AdminLiveRoom | null; companions: AdminCompanion[]; onClose: () => void; onSaved: () => void }) {
  const { call } = useApp();
  const [file, setFile] = useState(room?.file ?? null);
  const [companionId, setCompanionId] = useState(room?.companion.id ?? '');
  const [title, setTitle] = useState(room?.title ?? '');
  const [from, setFrom] = useState(toTime(room?.fromMinute ?? null));
  const [to, setTo] = useState(toTime(room?.toMinute ?? null));

  async function save() {
    const body = { companionId, fileId: file!.id, title, fromMinute: toMinute(from), toMinute: toMinute(to) };
    await call(room ? `/admin/live/${room.id}` : '/admin/live', { method: room ? 'PATCH' : 'POST', body });
    onSaved();
  }
  return (
    <FormDialog title={room ? 'Edit room' : 'New room'} onClose={onClose} onSave={save} ready={!!file && !!companionId}>
      <CompanionSelect companions={companions} value={companionId} onChange={setCompanionId} />
      <Field label="Title">
        <input className={input} required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Late night on the terrace" />
      </Field>
      <FileField label="Video" kind="video" file={file} onChange={setFile} hint="It plays in a loop, so the end should look like the start." />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[0.9375rem] font-medium text-fg">Opens by itself every day (optional)</legend>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <input className={input} type="time" value={from} required={!!to} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To">
            <input className={input} type="time" value={to} required={!!from} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <p className="text-sm">India time. The switch in the list keeps it open at any hour.</p>
      </fieldset>
    </FormDialog>
  );
}

function RoomChat({ room, onClose }: { room: AdminLiveRoom; onClose: () => void }) {
  const chat = useRows<AdminLiveMessage>(`/admin/live/${room.id}/messages`);
  const muted = (m: AdminLiveMessage) => !!m.mutedUntil && new Date(m.mutedUntil) > new Date();
  return (
    <Modal title={`Chat in ${room.companion.name}’s room`} onClose={onClose} wide>
      <div className="flex flex-col gap-4">
        <h2 className="title-sm pr-12">Chat in {room.companion.name}’s room</h2>
        <button type="button" className={`${ghost} w-fit`} onClick={chat.reload}>
          Refresh
        </button>
        {chat.error && <Notice>{chat.error}</Notice>}
        {!chat.rows && !chat.error && <div className="wait h-40" />}
        {chat.rows?.length === 0 && <p>Nobody has written yet.</p>}
        <ul>
          {chat.rows?.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule py-3">
              <div className="min-w-56 flex-1">
                <p className={`break-words ${m.deleted ? 'text-muted line-through' : 'text-fg'}`}>
                  <span className="font-medium">{m.name}:</span> {m.content}
                </p>
                <p className="break-all text-sm">
                  {m.userEmail ?? 'The character'}, {clock(m.createdAt)}
                  {muted(m) && ', muted'}
                </p>
              </div>
              {!m.deleted && (
                <button type="button" className={ghost} onClick={() => void chat.change(`/admin/live-messages/${m.id}`, 'DELETE')}>
                  Take down
                </button>
              )}
              {m.userEmail && (
                <button type="button" className={ghost} onClick={() => void chat.change(`/admin/live-messages/${m.id}/mute`, 'POST', { hours: muted(m) ? 0 : 24 })}>
                  {muted(m) ? 'Let them write' : 'Mute for a day'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
