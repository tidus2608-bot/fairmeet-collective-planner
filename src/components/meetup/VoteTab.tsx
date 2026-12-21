import { ThumbsUp, ThumbsDown, Crown, Clock, MapPin, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MeetupRow, useVoteVenue, useConfirmVenue, useSetMeetupStatus } from '@/hooks/useMeetups';
import { venuePhotoUrl, venueWorstMinutes, sortByFairness } from '@/lib/venue';
import { toast } from 'sonner';

interface Props {
  meetup: MeetupRow;
  userId: string;
}

export default function VoteTab({ meetup, userId }: Props) {
  const voteVenue = useVoteVenue();
  const confirmVenue = useConfirmVenue();
  const setStatus = useSetMeetupStatus();
  const isOrganizer = meetup.organizer_id === userId;
  const votes = meetup.poll_votes || [];

  const pollVenues = sortByFairness((meetup.venue_suggestions || []).filter((v) => v.in_poll));

  const getUpvotes = (venueId: string) =>
    votes.filter((v) => v.venue_id === venueId && v.vote_type === 'up').length;
  const getDownvotes = (venueId: string) =>
    votes.filter((v) => v.venue_id === venueId && v.vote_type === 'down').length;
  const getMyVoteType = (venueId: string) =>
    votes.find((v) => v.venue_id === venueId && v.user_id === userId)?.vote_type ?? null;

  const totalUpvotes = pollVenues.reduce((sum, v) => sum + getUpvotes(v.id), 0);
  const sortedByVotes = [...pollVenues].sort((a, b) => getUpvotes(b.id) - getUpvotes(a.id));

  if (pollVenues.length === 0) {
    return (
      <div className="text-center py-16 text-on-surface-variant">
        <MapPin className="w-10 h-10 mx-auto opacity-30 mb-3" />
        <p className="text-title-large text-on-surface">No venues in poll yet</p>
        <p className="text-body-medium mt-1">The organizer can add venues from the Venues tab</p>
        {isOrganizer && meetup.status === 'Planning' && (meetup.venue_suggestions?.length || 0) > 0 && (
          <Button
            className="mt-4"
            onClick={() => setStatus.mutate({ meetupId: meetup.id, status: 'Voting' })}
          >
            Start Voting Phase
          </Button>
        )}
      </div>
    );
  }

  const handleVote = (venueId: string, voteType: 'up' | 'down') => {
    voteVenue.mutate(
      { meetupId: meetup.id, venueId, voteType, currentVoteType: getMyVoteType(venueId) },
      { onError: () => toast.error('Could not record vote') },
    );
  };

  return (
    <div className="space-y-5">
      {isOrganizer && meetup.status === 'Planning' && (
        <Button
          className="w-full"
          onClick={() => setStatus.mutate({ meetupId: meetup.id, status: 'Voting' })}
        >
          Start Voting Phase
        </Button>
      )}

      {/* Live Leaderboard */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-title-medium">Live Leaderboard</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {sortedByVotes.map((v, idx) => {
            const upvotes = getUpvotes(v.id);
            const pct = totalUpvotes > 0 ? (upvotes / totalUpvotes) * 100 : 0;
            return (
              <div key={v.id} className="space-y-1">
                <div className="flex items-center justify-between text-body-medium">
                  <span className="flex items-center gap-2 min-w-0">
                    <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-label-large
                      ${idx === 0
                        ? 'bg-tertiary-container text-on-tertiary-container'
                        : 'bg-primary-container text-on-primary-container'}`}>
                      {idx + 1}
                    </div>
                    <span className="font-medium truncate text-on-surface">{v.name}</span>
                  </span>
                  <span className="text-on-surface-variant font-medium ml-2 flex-shrink-0">
                    {upvotes} vote{upvotes !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className={`h-1 w-full overflow-hidden rounded-full ${idx === 0 ? 'bg-tertiary-container' : 'bg-secondary-container'}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-standard ${idx === 0 ? 'bg-tertiary' : 'bg-primary'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Venue Cards */}
      <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {pollVenues.map((v) => {
          const upvotes = getUpvotes(v.id);
          const downvotes = getDownvotes(v.id);
          const myVoteType = getMyVoteType(v.id);
          const photo = venuePhotoUrl(v.photo_reference);
          const worst = venueWorstMinutes(v);
          const rating = v.rating ? Number(v.rating) : null;
          return (
            <Card
              key={v.id}
              className={`overflow-hidden border-2
                ${myVoteType === 'up'
                  ? 'border-primary'
                  : myVoteType === 'down'
                    ? 'border-error'
                    : 'border-transparent'}`}
            >
              <CardContent className="p-0">
                {/* Image with overlay badges */}
                <div className="relative h-48 w-full bg-surface-container-high">
                  {photo ? (
                    <img
                      src={photo}
                      alt={v.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-on-surface-variant/30">
                      <MapPin className="w-8 h-8" />
                    </div>
                  )}
                  {rating != null && (
                    <div className="absolute left-3 top-3 flex h-8 items-center gap-1 rounded-small bg-surface-container-low px-3 text-label-large text-on-surface shadow-elevation-2">
                      <Star className="w-3 h-3 fill-current" />
                      {rating.toFixed(1)}
                    </div>
                  )}
                  {worst != null && (
                    <div className="absolute bottom-3 left-3 flex h-8 items-center gap-1.5 rounded-small bg-surface-container-low px-3 text-label-large text-on-surface shadow-elevation-2">
                      <Clock className="w-3 h-3 text-primary" />
                      Worst: {worst}m
                    </div>
                  )}
                </div>

                {/* Card body */}
                <div className="p-4 space-y-3">
                  <div>
                    <h4 className="truncate text-title-medium text-on-surface">{v.name}</h4>
                    {v.address && (
                      <p className="text-body-medium text-on-surface-variant truncate mt-0.5">{v.address}</p>
                    )}
                  </div>

                  {/* Vote buttons */}
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleVote(v.id, 'up')}
                        disabled={voteVenue.isPending}
                        aria-label={`Vote for ${v.name}`}
                        aria-pressed={myVoteType === 'up'}
                        className={`state-layer focus-ring shape-morph flex h-10 w-10 items-center justify-center active:rounded-small disabled:text-on-surface/38
                          ${myVoteType === 'up'
                            ? 'rounded-medium bg-primary text-on-primary'
                            : 'rounded-[20px] bg-surface-container-highest text-on-surface-variant'}`}
                      >
                        <ThumbsUp className="h-5 w-5" />
                      </button>
                      <span className="text-body-medium font-medium text-on-surface-variant min-w-[1ch]">{upvotes}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleVote(v.id, 'down')}
                        disabled={voteVenue.isPending}
                        aria-label={`Vote against ${v.name}`}
                        aria-pressed={myVoteType === 'down'}
                        className={`state-layer focus-ring shape-morph flex h-10 w-10 items-center justify-center active:rounded-small disabled:text-on-surface/38
                          ${myVoteType === 'down'
                            ? 'rounded-medium bg-error text-on-error'
                            : 'rounded-[20px] bg-surface-container-highest text-on-surface-variant'}`}
                      >
                        <ThumbsDown className="h-5 w-5" />
                      </button>
                      <span className="text-body-medium font-medium text-on-surface-variant min-w-[1ch]">{downvotes}</span>
                    </div>
                    {isOrganizer && meetup.status === 'Voting' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="ml-auto gap-1.5"
                        onClick={() =>
                          confirmVenue.mutate({
                            meetupId: meetup.id,
                            venue: { name: v.name, address: v.address, location: v.location },
                          })
                        }
                        disabled={confirmVenue.isPending}
                      >
                        <Crown className="w-3.5 h-3.5" /> Confirm
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
