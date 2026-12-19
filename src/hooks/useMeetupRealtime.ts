import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { subscribeMeetup } from '@/lib/realtime';

// Keep the meetup detail view live for every participant: venue searches,
// joins, votes, chat and status/schedule changes refetch in place instead of
// requiring a manual reload.
export function useMeetupRealtime(meetupId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!meetupId) return;
    return subscribeMeetup(meetupId, (event) => {
      if (event.type === 'changed') qc.invalidateQueries({ queryKey: ['meetup', meetupId] });
    });
  }, [meetupId, qc]);
}
