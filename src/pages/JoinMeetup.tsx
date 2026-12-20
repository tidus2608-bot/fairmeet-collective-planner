import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Loader2, MapPin, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useJoinMeetup } from '@/hooks/useMeetups';
import { api } from '@/lib/api';

export const PENDING_JOIN_KEY = 'fairmeet-pending-join';

interface MeetupPreview {
  name: string;
  organizer_name: string;
  participant_count: number;
}

export default function JoinMeetup() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { user, loading, signInAsGuest } = useAuth();
  const joinMeetup = useJoinMeetup();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState<MeetupPreview | null>(null);
  const attempted = useRef(false);

  // Fetch a small public preview (name, organizer, head count) for the invite code.
  useEffect(() => {
    if (!code) return;
    api<MeetupPreview>(`/invite/${encodeURIComponent(code)}`)
      .then(setPreview)
      .catch(() => undefined);
  }, [code]);

  const runJoin = (guestName?: string) => {
    if (!code) return;
    joinMeetup.mutate(
      { code, name: guestName },
      {
        onSuccess: (meetupId) => {
          sessionStorage.removeItem(PENDING_JOIN_KEY);
          navigate(`/meetup/${meetupId}`, { replace: true });
        },
        onError: () => setError('This invite link is invalid or has expired.'),
      },
    );
  };

  useEffect(() => {
    if (loading || !code || !user || attempted.current) return;
    attempted.current = true;
    runJoin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user, code]);

  const handleGuestJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setError(null);
    setSubmitting(true);
    attempted.current = true;
    const { error: authError } = await signInAsGuest(trimmed);
    setSubmitting(false);
    if (authError) {
      attempted.current = false;
      const disabled = /disabled|not enabled/i.test(authError.message);
      setError(
        disabled
          ? 'Guest joining isn\'t enabled for this app yet. Please log in instead.'
          : 'Could not start a guest session. Please try again or log in.',
      );
      return;
    }
    runJoin(trimmed);
  };

  const loginFallback = () => {
    if (code) sessionStorage.setItem(PENDING_JOIN_KEY, code);
    navigate('/', { replace: true });
  };

  if (error) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-4 p-6 text-center">
        <MapPin className="w-10 h-10 text-on-surface-variant" />
        <h1 className="text-headline-small text-on-surface">Can't join this meetup</h1>
        <p className="text-body-medium text-on-surface-variant max-w-xs">{error}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={loginFallback}>Log in</Button>
          <Button onClick={() => navigate('/dashboard')}>Go to dashboard</Button>
        </div>
      </div>
    );
  }

  if (!loading && !user) {
    return (
      <div className="min-h-screen bg-surface text-on-surface flex flex-col items-center justify-center p-6 relative overflow-hidden">
        {/* Dot pattern background */}
        <div className="pattern-bg fixed inset-0 pointer-events-none" />

        {/* Invitation card */}
        <div className="relative z-10 w-full max-w-md space-y-6 rounded-extra-large bg-surface-container-low p-6 shadow-elevation-1 sm:p-8">
          {/* Header logo */}
          <div className="flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-large bg-primary-container">
              <MapPin className="h-8 w-8 text-on-primary-container" />
            </div>
          </div>

          <div className="text-center space-y-3">
            <h1 className="text-headline-small text-on-surface">
              You're invited to{' '}
              <span className="text-primary">{preview?.name ?? 'a Meetup'}!</span>
            </h1>

            {/* Host chip */}
            {preview && (
              <div className="inline-flex h-8 items-center gap-2 rounded-small border border-outline-variant pl-1 pr-3">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-container text-label-medium text-on-primary-container">
                  {preview.organizer_name[0].toUpperCase()}
                </div>
                <span className="text-label-large text-on-surface-variant">
                  Hosted by{' '}
                  <span className="text-on-surface">{preview.organizer_name}</span>
                </span>
              </div>
            )}
          </div>

          {/* Join form */}
          <form onSubmit={handleGuestJoin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="guest-name">
                Enter your name to join
              </Label>
              <div className="relative">
                <Input
                  id="guest-name"
                  autoFocus
                  placeholder="E.g. Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  className="pr-12"
                />
                <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none text-on-surface-variant">
                  <Users className="h-6 w-6" />
                </div>
              </div>
            </div>
            <Button
              type="submit"
              size="lg"
              disabled={!name.trim() || submitting || joinMeetup.isPending}
              className="w-full"
            >
              {(submitting || joinMeetup.isPending) && (
                <Loader2 className="animate-spin" />
              )}
              Get Started
            </Button>
          </form>

          {/* Features grid */}
          <div className="grid grid-cols-2 gap-4 border-t border-outline-variant pt-4">
            <div className="flex flex-col items-center text-center p-3 gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tertiary-container text-on-tertiary-container">
                <MapPin className="w-5 h-5" />
              </div>
              <span className="text-label-medium text-on-surface-variant">Fairest Locations</span>
            </div>
            <div className="flex flex-col items-center text-center p-3 gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
                <Users className="w-5 h-5" />
              </div>
              <span className="text-label-medium text-on-surface-variant">Group Voting</span>
            </div>
          </div>

          <Button variant="text" onClick={loginFallback} className="w-full">
            Have an account? Log in instead
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
      <p className="text-body-medium text-on-surface-variant">Joining meetup…</p>
    </div>
  );
}
