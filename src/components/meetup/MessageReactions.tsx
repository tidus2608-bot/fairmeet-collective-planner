import { SmilePlus } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MessageReactionRow, useToggleReaction } from '@/hooks/useMeetups';

const EMOJIS = ['👍', '❤️', '😂', '🎉', '👀', '🙏'];

interface Props {
  messageId: string;
  meetupId: string;
  userId: string;
  reactions: MessageReactionRow[];
  align: 'start' | 'end';
}

export default function MessageReactions({ messageId, meetupId, userId, reactions, align }: Props) {
  const toggle = useToggleReaction();

  const grouped = reactions.reduce<Record<string, MessageReactionRow[]>>((acc, r) => {
    (acc[r.emoji] ||= []).push(r);
    return acc;
  }, {});

  const handle = (emoji: string) => {
    const mine = reactions.some((r) => r.emoji === emoji && r.user_id === userId);
    toggle.mutate({ messageId, meetupId, emoji, active: mine });
  };

  return (
    <div className={`flex items-center gap-1 flex-wrap ${align === 'end' ? 'justify-end' : 'justify-start'}`}>
      {Object.entries(grouped).map(([emoji, rs]) => {
        const mine = rs.some((r) => r.user_id === userId);
        return (
          <button
            key={emoji}
            type="button"
            onClick={() => handle(emoji)}
            aria-pressed={mine}
            className={`state-layer focus-ring inline-flex h-6 items-center gap-1 rounded-small border px-2 text-label-medium transition-colors ${mine ? 'border-transparent bg-secondary-container text-on-secondary-container' : 'border-outline-variant text-on-surface-variant'}`}
          >
            {emoji} {rs.length}
          </button>
        );
      })}
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className="state-layer focus-ring inline-flex h-6 w-6 items-center justify-center rounded-full text-on-surface-variant" aria-label="Add reaction">
            <SmilePlus className="h-4 w-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto rounded-full p-1" align={align}>
          <div className="flex gap-1">
            {EMOJIS.map((e) => (
              <button key={e} type="button" onClick={() => handle(e)} aria-label={`React with ${e}`}
                className="state-layer focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full text-[1.25rem] leading-none">
                {e}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
