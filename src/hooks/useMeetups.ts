import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useAuth } from './useAuth';
import type { UserPreferences } from './useUserPreferences';

export interface FinalVenue {
  name: string;
  address: string;
  location: { lat: number; lng: number };
}

export interface MeetupRow {
  id: string;
  name: string;
  organizer_id: string;
  status: string;
  invite_code: string;
  final_venue: FinalVenue | null;
  scheduled_at: string | null;
  created_at: string;
  participants: ParticipantRow[];
  venue_suggestions: VenueRow[];
  poll_votes: PollVoteRow[];
  chat_messages: ChatMessageRow[];
}

export interface ParticipantRow {
  id: string;
  meetup_id: string;
  user_id: string;
  user_name: string;
  avatar_url: string | null;
  location: { lat: number; lng: number } | null;
  address: string | null;
  transport_mode: string;
  status: string;
  max_travel_time: number | null;
  fairness_importance: number | null;
  venue_types: string[] | null;
  venue_prefs: UserPreferences | null;
}

export interface VenueOpeningHours {
  open_now?: boolean;
  weekday_text?: string[];
}

export interface VenueRow {
  id: string;
  meetup_id: string;
  name: string;
  category: string;
  rating: number;
  address: string;
  location: { lat: number; lng: number };
  travel_times: Record<string, number> | null;
  ai_theme: string | null;
  in_poll: boolean;
  photo_reference: string | null;
  price_level: number | null;
  website: string | null;
  phone: string | null;
  opening_hours: VenueOpeningHours | null;
  google_place_id: string | null;
  worst_minutes: number | null;
  added_by: string | null;
}

// Fields accepted when inserting a venue suggestion (anything not a DB column is dropped).
export type NewVenue = Partial<Omit<VenueRow, 'id' | 'meetup_id'>> & {
  name: string;
  category: string;
  address: string;
  location: { lat: number; lng: number };
};

export interface PollVoteRow {
  id: string;
  meetup_id: string;
  venue_id: string;
  user_id: string;
  vote_type: string;
}

export interface MessageReactionRow {
  id: string;
  message_id: string;
  meetup_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface ChatMessageRow {
  id: string;
  meetup_id: string;
  user_id: string;
  user_name: string;
  content: string;
  created_at: string;
  message_reactions?: MessageReactionRow[];
}

// Fetch all meetups for current user (where they are a participant)
export function useMeetupsList() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['meetups', user?.id],
    queryFn: () => api<MeetupRow[]>('/meetups'),
    enabled: !!user,
  });
}

// Fetch single meetup with all relations
export function useMeetupDetail(meetupId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['meetup', meetupId],
    queryFn: () => api<MeetupRow>(`/meetups/${meetupId}`),
    enabled: !!meetupId && !!user,
  });
}

export function useCreateMeetup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api<MeetupRow>('/meetups', { body: { name } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meetups'] }),
  });
}

// Deleting or leaving a meetup takes it off the cached dashboard list straight
// away, so the dashboard the user lands on never shows it. If the server call
// fails, the list is fetched again and the meetup comes back. The error toast
// lives here, not in the caller, because the caller has already navigated away
// and TanStack Query skips per-call callbacks once their component unmounts.
function dropMeetupFromLists(qc: ReturnType<typeof useQueryClient>, meetupId: string) {
  qc.setQueriesData<MeetupRow[]>({ queryKey: ['meetups'] }, (list) =>
    list?.filter((m) => m.id !== meetupId),
  );
  qc.removeQueries({ queryKey: ['meetup', meetupId] });
}

export function useDeleteMeetup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (meetupId: string) => {
      await api(`/meetups/${meetupId}`, { method: 'DELETE' });
    },
    onMutate: async (meetupId) => {
      await qc.cancelQueries({ queryKey: ['meetups'] });
      dropMeetupFromLists(qc, meetupId);
    },
    onError: () => toast.error('Could not delete the meetup. Please try again.'),
    onSettled: () => qc.invalidateQueries({ queryKey: ['meetups'] }),
  });
}

export function useLeaveMeetup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (meetupId: string) => {
      await api(`/meetups/${meetupId}/participants/me`, { method: 'DELETE' });
    },
    onMutate: async (meetupId) => {
      await qc.cancelQueries({ queryKey: ['meetups'] });
      dropMeetupFromLists(qc, meetupId);
    },
    onError: () => toast.error('Could not leave the meetup. Please try again.'),
    onSettled: () => qc.invalidateQueries({ queryKey: ['meetups'] }),
  });
}

// Update the signed-in user's own participant row in a meetup.
function patchMe(meetupId: string, patch: Record<string, unknown>) {
  return api(`/meetups/${meetupId}/participants/me`, { method: 'PATCH', body: patch });
}

export function useUpdateParticipantLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetupId, location, address }: { meetupId: string; location: { lat: number; lng: number }; address: string }) => {
      await patchMe(meetupId, { location, address });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useUpdateTransportMode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetupId, mode }: { meetupId: string; mode: string }) => {
      await patchMe(meetupId, { transport_mode: mode });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useAddVenues() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetupId, venues, replace }: { meetupId: string; venues: NewVenue[]; replace?: boolean }) => {
      // The server keeps known columns only, so extra fields from venue search
      // (such as place_id) are ignored.
      await api(`/meetups/${meetupId}/venues`, { body: { venues, replace: !!replace } });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useDeleteVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ venueId }: { venueId: string; meetupId: string }) => {
      await api(`/venues/${venueId}`, { method: 'DELETE' });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useToggleVenuePoll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ venueId, inPoll }: { venueId: string; inPoll: boolean; meetupId: string }) => {
      await api(`/venues/${venueId}`, { method: 'PATCH', body: { in_poll: inPoll } });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useVoteVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ venueId, voteType, currentVoteType }: {
      meetupId: string;
      venueId: string;
      voteType: 'up' | 'down';
      currentVoteType?: string | null;
    }) => {
      // Toggle: the same vote again removes it; otherwise it replaces any earlier vote.
      await api(`/venues/${venueId}/vote`, { body: { vote_type: currentVoteType === voteType ? null : voteType } });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useUpdatePreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetupId, maxTravelTime, fairnessImportance }: {
      meetupId: string;
      maxTravelTime: number | null;
      fairnessImportance: number;
    }) => {
      await patchMe(meetupId, { max_travel_time: maxTravelTime, fairness_importance: fairnessImportance });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useUpdateVenuePrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetupId, venuePrefs }: { meetupId: string; venuePrefs: UserPreferences }) => {
      await patchMe(meetupId, { venue_prefs: venuePrefs });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useConfirmVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetupId, venue }: { meetupId: string; venue: FinalVenue }) => {
      await api(`/meetups/${meetupId}`, { method: 'PATCH', body: { status: 'Confirmed', final_venue: venue } });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useUpdateMeetup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetupId, name, scheduledAt }: { meetupId: string; name?: string; scheduledAt?: string | null }) => {
      const patch: { name?: string; scheduled_at?: string | null } = {};
      if (name !== undefined) patch.name = name;
      if (scheduledAt !== undefined) patch.scheduled_at = scheduledAt;
      await api(`/meetups/${meetupId}`, { method: 'PATCH', body: patch });
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] });
      qc.invalidateQueries({ queryKey: ['meetups'] });
    },
  });
}

export function useJoinMeetup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ code, name }: { code: string; name?: string }) => {
      // The explicitly supplied name wins (a guest who just joined); otherwise
      // the server uses the account's display name.
      const r = await api<{ meetup_id: string }>('/join', { body: { code, name: name?.trim() || undefined } });
      return r.meetup_id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meetups'] }),
  });
}

export function useSetMeetupStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetupId, status }: { meetupId: string; status: string }) => {
      await api(`/meetups/${meetupId}`, { method: 'PATCH', body: { status } });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useSendChatMessage() {
  const qc = useQueryClient();
  return useMutation({
    // The server stamps the sender's name from their participant row.
    mutationFn: async ({ meetupId, content }: { meetupId: string; content: string; userName?: string }) => {
      await api(`/meetups/${meetupId}/messages`, { body: { content } });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}

export function useToggleReaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ messageId, emoji, active }: { messageId: string; meetupId: string; emoji: string; active: boolean }) => {
      await api(`/messages/${messageId}/reactions`, { body: { emoji, active } });
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['meetup', v.meetupId] }),
  });
}
