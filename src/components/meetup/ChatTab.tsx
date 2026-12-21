import { useState, useRef, useEffect } from 'react';
import { Send, AlertCircle, RotateCw, X, MapPin, CalendarClock } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MeetupRow, useSendChatMessage } from '@/hooks/useMeetups';
import MessageReactions from '@/components/meetup/MessageReactions';
import { subscribeMeetup, sendTyping } from '@/lib/realtime';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

const MAX_LEN = 2000;

interface Props {
  meetup: MeetupRow;
  userId: string;
}

interface PendingMessage {
  tempId: string;
  content: string;
  status: 'sending' | 'failed';
  created_at: string;
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function dayLabel(date: Date): string {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export default function ChatTab({ meetup, userId }: Props) {
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const sendMessage = useSendChatMessage();
  const { user } = useAuth();
  const bottomRef = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastTypingSent = useRef(0);

  const messages = meetup.chat_messages || [];
  const participants = meetup.participants || [];
  const participantMap = new Map(participants.map((p) => [p.user_id, p]));
  const displayName =
    participantMap.get(userId)?.user_name ||
    user?.user_metadata?.display_name ||
    user?.email?.split('@')[0] ||
    'User';

  // Top voted venue for sidebar
  const votes = meetup.poll_votes || [];
  const pollVenues = (meetup.venue_suggestions || []).filter((v) => v.in_poll);
  const topVenue = pollVenues.length > 0
    ? [...pollVenues].sort(
        (a, b) =>
          votes.filter((v) => v.venue_id === b.id && v.vote_type === 'up').length -
          votes.filter((v) => v.venue_id === a.id && v.vote_type === 'up').length,
      )[0]
    : null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pending.length]);

  useEffect(() => {
    const timers = typingTimers.current;
    const unsubscribe = subscribeMeetup(meetup.id, (event) => {
      if (event.type === 'changed' && event.scope === 'chat') {
        qc.invalidateQueries({ queryKey: ['meetup', meetup.id] });
        return;
      }
      if (event.type !== 'typing') return;
      const uid = event.userId;
      const name = event.name;
      if (!uid || uid === userId) return;
      setTypingUsers((prev) => ({ ...prev, [uid]: name }));
      clearTimeout(timers[uid]);
      timers[uid] = setTimeout(() => {
        setTypingUsers((prev) => {
          const next = { ...prev };
          delete next[uid];
          return next;
        });
      }, 3000);
    });
    return () => {
      Object.values(timers).forEach(clearTimeout);
      unsubscribe();
    };
  }, [meetup.id, qc, userId]);

  const broadcastTyping = () => {
    const now = Date.now();
    if (now - lastTypingSent.current < 1500) return;
    lastTypingSent.current = now;
    sendTyping(meetup.id);
  };

  const doSend = (content: string, tempId: string) => {
    setPending((p) => p.map((m) => (m.tempId === tempId ? { ...m, status: 'sending' } : m)));
    sendMessage.mutate(
      { meetupId: meetup.id, content, userName: displayName },
      {
        onSuccess: () => setPending((p) => p.filter((m) => m.tempId !== tempId)),
        onError: () => {
          setPending((p) =>
            p.map((m) => (m.tempId === tempId ? { ...m, status: 'failed' } : m)),
          );
          toast.error('Message failed to send — tap retry');
        },
      },
    );
  };

  const handleSend = () => {
    const content = message.trim();
    if (!content) return;
    if (content.length > MAX_LEN) {
      toast.error(`Messages are limited to ${MAX_LEN} characters`);
      return;
    }
    const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setPending((p) => [
      ...p,
      { tempId, content, status: 'sending', created_at: new Date().toISOString() },
    ]);
    setMessage('');
    doSend(content, tempId);
  };

  const typingNames = Object.values(typingUsers);
  const overLimit = message.length > MAX_LEN;

  type Item =
    | {
        kind: 'real';
        id: string;
        authorId: string;
        authorName: string;
        content: string;
        createdAt: string;
        reactions: typeof messages[number]['message_reactions'];
      }
    | {
        kind: 'pending';
        id: string;
        authorId: string;
        authorName: string;
        content: string;
        createdAt: string;
        status: PendingMessage['status'];
      };

  const items: Item[] = [
    ...messages.map((m) => ({
      kind: 'real' as const,
      id: m.id,
      authorId: m.user_id,
      authorName: participantMap.get(m.user_id)?.user_name || m.user_name,
      content: m.content,
      createdAt: m.created_at,
      reactions: m.message_reactions,
    })),
    ...pending.map((p) => ({
      kind: 'pending' as const,
      id: p.tempId,
      authorId: userId,
      authorName: displayName,
      content: p.content,
      createdAt: p.created_at,
      status: p.status,
    })),
  ];

  return (
    <div className="flex gap-4 h-[calc(100dvh-13rem)]">
      {/* Message area */}
      <div className="flex flex-col flex-1 min-w-0">
        <div className="flex-1 overflow-y-auto space-y-1 pb-4">
          {items.length === 0 && (
            <div className="text-center py-16 text-on-surface-variant">
              <p className="text-body-large">No messages yet. Say hello! 👋</p>
            </div>
          )}
          {items.map((item, i) => {
            const prev = items[i - 1];
            const date = new Date(item.createdAt);
            const showDay = !prev || !sameDay(new Date(prev.createdAt), date);
            const startGroup = showDay || !prev || prev.authorId !== item.authorId;
            const isMe = item.authorId === userId;
            const participant = participantMap.get(item.authorId);
            const failed = item.kind === 'pending' && item.status === 'failed';
            const sending = item.kind === 'pending' && item.status === 'sending';

            return (
              <div key={item.id}>
                {showDay && (
                  <div className="flex items-center justify-center my-3">
                    <span className="rounded-full bg-surface-container px-3 py-1 text-label-small text-on-surface-variant">
                      {dayLabel(date)}
                    </span>
                  </div>
                )}
                <div
                  className={`flex gap-2 ${isMe ? 'justify-end' : 'justify-start'} ${startGroup ? 'mt-2' : 'mt-0.5'}`}
                >
                  {!isMe && (
                    <div className="w-7 shrink-0">
                      {startGroup && (
                        <Avatar className="w-7 h-7">
                          <AvatarImage src={participant?.avatar_url || undefined} />
                          <AvatarFallback className="text-label-small">
                            {initials(item.authorName)}
                          </AvatarFallback>
                        </Avatar>
                      )}
                    </div>
                  )}
                  <div
                    className={`max-w-[78%] md:max-w-[68%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`px-4 py-2.5 ${
                        isMe
                          ? `bg-primary-container text-on-primary-container rounded-[16px_16px_4px_16px] ${sending ? 'opacity-70' : ''} ${failed ? 'ring-1 ring-destructive' : ''}`
                          : 'bg-surface-container-high text-on-surface rounded-[16px_16px_16px_4px]'
                      }`}
                    >
                      {!isMe && startGroup && (
                        <p className="mb-0.5 text-label-medium text-on-surface-variant">{item.authorName}</p>
                      )}
                      <p className="whitespace-pre-wrap break-words text-body-large">{item.content}</p>
                      <p
                        className={`mt-1 flex items-center gap-1 text-label-small ${isMe ? 'text-on-primary-container/60' : 'text-on-surface-variant/60'}`}
                      >
                        {sending ? 'Sending…' : timeLabel(item.createdAt)}
                        {failed && <AlertCircle className="w-3 h-3 text-destructive" />}
                      </p>
                    </div>
                    {failed && item.kind === 'pending' && (
                      <div className="flex gap-2 mt-0.5">
                        <button
                          type="button"
                          onClick={() => doSend(item.content, item.id)}
                          className="flex items-center gap-0.5 text-label-medium text-primary hover:underline"
                        >
                          <RotateCw className="w-3 h-3" /> Retry
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPending((p) => p.filter((m) => m.tempId !== item.id))
                          }
                          className="flex items-center gap-0.5 text-label-medium text-on-surface-variant hover:underline"
                        >
                          <X className="w-3 h-3" /> Discard
                        </button>
                      </div>
                    )}
                    {item.kind === 'real' && (
                      <div className="mt-0.5">
                        <MessageReactions
                          messageId={item.id}
                          meetupId={meetup.id}
                          userId={userId}
                          reactions={item.reactions || []}
                          align={isMe ? 'end' : 'start'}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {typingNames.length > 0 && (
          <p className="text-body-small text-muted-foreground px-1 pb-1">
            {typingNames.length === 1
              ? `${typingNames[0]} is typing…`
              : `${typingNames.length} people are typing…`}
          </p>
        )}

        <div className="border-t border-outline-variant pt-2">
          <div className="flex items-center gap-2">
            <input
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                broadcastTyping();
              }}
              placeholder="Type a message..."
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
              aria-label="Message"
              className="h-12 flex-1 rounded-full border-none bg-surface-container-high px-5 text-body-large text-on-surface caret-primary outline-none transition-shadow duration-150 ease-standard placeholder:text-on-surface-variant focus-visible:shadow-[inset_0_0_0_2px_var(--md-sys-color-primary)]"
              aria-invalid={overLimit}
            />
            <Button
              size="icon"
              onClick={handleSend}
              disabled={!message.trim() || overLimit}
              aria-label="Send message"
              className="h-12 w-12 rounded-[24px]"
            >
              <Send />
            </Button>
          </div>
          {message.length > MAX_LEN - 200 && (
            <p
              className={`text-label-small mt-1 text-right ${overLimit ? 'text-destructive' : 'text-on-surface-variant'}`}
            >
              {message.length}/{MAX_LEN}
            </p>
          )}
        </div>
      </div>

      {/* Meetup Summary sidebar (hidden on small screens) */}
      <div className="hidden md:flex flex-col w-56 shrink-0 gap-3">
        <Card>
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-title-small text-on-surface-variant">
              Meetup Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 space-y-4">
            {topVenue ? (
              <div className="space-y-1">
                <p className="text-label-small text-muted-foreground font-medium">
                  Top Voted Venue
                </p>
                <p className="text-body-medium font-medium leading-snug">{topVenue.name}</p>
                <p className="text-body-small text-muted-foreground flex items-start gap-1">
                  <MapPin className="w-3 h-3 mt-0.5 flex-shrink-0" />
                  <span className="line-clamp-2">{topVenue.address}</span>
                </p>
              </div>
            ) : (
              <div>
                <p className="text-label-small text-muted-foreground font-medium mb-1">
                  Top Voted Venue
                </p>
                <p className="text-body-small text-muted-foreground">No venues in poll yet</p>
              </div>
            )}

            <div className="space-y-1">
              <p className="text-label-small text-muted-foreground font-medium">
                Date
              </p>
              {meetup.scheduled_at ? (
                <p className="text-body-small font-medium flex items-center gap-1">
                  <CalendarClock className="w-3 h-3 text-muted-foreground" />
                  {format(new Date(meetup.scheduled_at), 'MMM d · h:mm a')}
                </p>
              ) : (
                <p className="text-body-small text-muted-foreground">Not set yet</p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-label-small text-muted-foreground font-medium">
                Attendees ({participants.length})
              </p>
              <div className="flex flex-wrap gap-1">
                {participants.slice(0, 8).map((p) => (
                  <Avatar key={p.id} className="w-6 h-6">
                    <AvatarFallback className="text-label-small bg-primary/10 text-primary">
                      {p.user_name[0].toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {participants.length > 8 && (
                  <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-label-small text-muted-foreground font-medium">
                    +{participants.length - 8}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
