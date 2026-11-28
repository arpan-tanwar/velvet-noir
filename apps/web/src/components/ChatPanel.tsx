'use client';

/** A compact table-talk drawer: collapsed to a pill until wanted. */
import { FormEvent, useEffect, useRef, useState } from 'react';
import { casinoStore, MAX_CHAT_LENGTH, useCasinoStore } from '../store/useCasinoStore';

const QUICK = ['Nice hand', 'Good luck', 'Well played'] as const;

export function ChatPanel() {
  const log = useCasinoStore((s) => s.chatLog);
  const myId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const tableId = useCasinoStore((s) => s.table?.tableId);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [seen, setSeen] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);

  // At a table I hear that table and the open floor; on foot, everything sent my way.
  const messages = log.filter((m) => !m.tableId || !tableId || m.tableId === tableId);
  const lastId = messages.at(-1)?.id ?? null;
  const unread = open
    ? 0
    : messages.length - (messages.findIndex((m) => m.id === seen) + 1);

  useEffect(() => {
    if (!open) return;
    setSeen(lastId);
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [open, lastId]);

  const send = (text: string) => casinoStore.getState().sendChat(text);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(draft);
    setDraft('');
  };

  return (
    <div className="chat">
      <button
        type="button"
        className="pill"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>
          Chat
          {unread > 0 && <span className="chat__badge">{Math.min(unread, 99)}</span>}
        </span>
      </button>
      {open && (
        <div
          className="chat__drawer"
          role="group"
          aria-label="Table chat"
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <ul className="chat__log" ref={list} aria-live="polite">
            {messages.length === 0 && <li className="chat__empty">Nobody has spoken yet.</li>}
            {messages.map((m) => (
              <li key={m.id} className={m.playerId === myId ? 'chat__mine' : undefined}>
                <strong>
                  {m.displayName}
                  {m.isBot ? ' (house)' : ''}
                </strong>{' '}
                {m.message}
              </li>
            ))}
          </ul>
          <div className="chat__quick">
            {QUICK.map((phrase) => (
              <button type="button" key={phrase} className="btn btn--small" onClick={() => send(phrase)}>
                {phrase}
              </button>
            ))}
          </div>
          <form className="chat__form" onSubmit={submit}>
            <input
              value={draft}
              maxLength={MAX_CHAT_LENGTH}
              placeholder="Say something"
              aria-label="Message"
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="btn btn--small btn--primary" disabled={!draft.trim()}>
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
