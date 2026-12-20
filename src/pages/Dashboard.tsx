import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, LogOut, ChevronRight, Loader2, Settings as SettingsIcon, CalendarClock, ArrowRight, MapPin, Calendar, Users, Zap } from 'lucide-react';
import SavedPlaces from '@/components/SavedPlaces';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, textFieldClasses } from '@/components/ui/input';
import TopAppBar from '@/components/TopAppBar';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAuth } from '@/hooks/useAuth';
import { useMeetupsList, useCreateMeetup } from '@/hooks/useMeetups';
import { toast } from 'sonner';

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { data: meetups = [], isLoading } = useMeetupsList();
  const createMeetup = useCreateMeetup();
  const [newMeetupName, setNewMeetupName] = useState('');
  const [newMeetupDesc, setNewMeetupDesc] = useState('');
  const [newMeetupDate, setNewMeetupDate] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'User';

  const handleCreate = async () => {
    if (!newMeetupName.trim()) return;
    try {
      const meetup = await createMeetup.mutateAsync(newMeetupName.trim());
      setNewMeetupName('');
      setNewMeetupDesc('');
      setNewMeetupDate('');
      setCreateOpen(false);
      navigate(`/meetup/${meetup.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not create meetup');
    }
  };

  const handleJoin = () => {
    const code = joinCode.trim();
    if (!code) return;
    navigate(`/join/${encodeURIComponent(code)}`);
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      toast.error('Could not sign out — please try again');
      return;
    }
    navigate('/');
  };

  const statusColor = (status: string) => {
    if (status === 'Planning') return 'bg-surface-container-highest text-on-surface-variant';
    if (status === 'Voting') return 'bg-primary-container text-on-primary-container';
    return 'bg-tertiary-container text-on-tertiary-container';
  };

  // Live preview for the create dialog
  const previewDate = newMeetupDate ? new Date(newMeetupDate) : null;

  return (
    <div className="min-h-screen bg-background">
      <TopAppBar
        title={<h1 className="text-primary">FairMeet</h1>}
        trailing={
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate('/settings')}
              aria-label="Preferences"
            >
              <SettingsIcon />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sign out">
              <LogOut />
            </Button>
            <Avatar className="ml-1 h-8 w-8">
              <AvatarFallback className="text-label-large">{displayName[0]}</AvatarFallback>
            </Avatar>
          </>
        }
      />

      <div className="mx-auto w-full max-w-lg space-y-4 px-4 py-4 sm:px-6 md:max-w-3xl">
        <div className="flex gap-3">
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button className="flex-1 gap-2">
                <Plus className="w-4 h-4" /> Create New Meetup
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Create a Meetup</DialogTitle>
              </DialogHeader>
              <div className="grid gap-6 sm:grid-cols-2 pt-2">
                {/* Form column */}
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="meetup-name">Meetup Name</Label>
                    <Input
                      id="meetup-name"
                      placeholder="e.g., Weekend Coffee Catch-up"
                      value={newMeetupName}
                      onChange={(e) => setNewMeetupName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="meetup-desc">Description (optional)</Label>
                    <textarea
                      id="meetup-desc"
                      placeholder="What's this meetup about?"
                      value={newMeetupDesc}
                      onChange={(e) => setNewMeetupDesc(e.target.value)}
                      rows={3}
                      className={cn(textFieldClasses, 'flex resize-none py-4')}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="meetup-date">Date &amp; Time (optional)</Label>
                    <Input
                      id="meetup-date"
                      type="datetime-local"
                      value={newMeetupDate}
                      onChange={(e) => setNewMeetupDate(e.target.value)}
                    />
                  </div>
                  <Button
                    onClick={handleCreate}
                    className="w-full gap-2"
                    disabled={!newMeetupName.trim() || createMeetup.isPending}
                  >
                    {createMeetup.isPending && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    Next: Invite Friends
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>

                {/* Live preview column */}
                <div className="hidden sm:block">
                  <p className="mb-2 text-label-medium text-on-surface-variant">
                    Preview
                  </p>
                  <Card variant="outlined" className="border-dashed border-primary/40 bg-surface-container-lowest">
                    <CardContent className="p-4 space-y-3">
                      <div className="text-center space-y-1">
                        <p className="text-body-small text-muted-foreground">You're Invited!</p>
                        <h3 className="text-title-medium">
                          {newMeetupName || 'Your Meetup Name'}
                        </h3>
                        {newMeetupDesc && (
                          <p className="text-body-small text-muted-foreground line-clamp-2">
                            {newMeetupDesc}
                          </p>
                        )}
                      </div>
                      {previewDate && !isNaN(previewDate.getTime()) && (
                        <div className="flex items-center gap-1.5 text-body-small text-muted-foreground">
                          <Calendar className="w-3.5 h-3.5" />
                          {format(previewDate, 'EEE, MMM d · h:mm a')}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 text-body-small text-muted-foreground">
                        <MapPin className="w-3.5 h-3.5" />
                        Venue TBD
                      </div>
                      <div className="flex items-center gap-1.5 text-body-small text-muted-foreground">
                        <Users className="w-3.5 h-3.5" />
                        Hosted by {displayName}
                      </div>
                      <div className="flex gap-2 pt-1">
                        <div className="flex-1 rounded-full bg-primary py-1.5 text-center text-label-medium text-on-primary">
                          Accept
                        </div>
                        <div className="flex-1 rounded-full border border-outline py-1.5 text-center text-label-medium text-primary">
                          Decline
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <Button variant="tonal" className="gap-2" onClick={() => navigate('/plan')}>
            <Zap className="w-4 h-4" /> Quick plan
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Input
            placeholder="Have an invite code? Paste it here"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
          />
          <Button
            variant="outline"
            className="gap-1.5 shrink-0"
            onClick={handleJoin}
            disabled={!joinCode.trim()}
          >
            Join <ArrowRight className="w-4 h-4" />
          </Button>
        </div>

        {isLoading ? (
          <div className="text-center py-16">
            <Loader2 className="w-6 h-6 animate-spin mx-auto" />
          </div>
        ) : meetups.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <p className="text-title-large text-on-surface">No meetups yet</p>
            <p className="mt-1 text-body-medium">Create one or join with an invite code!</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {meetups.map((m) => {
              const locSet =
                m.participants?.filter((p) => p.status === 'location_set').length || 0;
              const total = m.participants?.length || 0;
              return (
                <Card
                  key={m.id}
                  className="state-layer cursor-pointer transition-shadow duration-200 ease-standard hover:shadow-elevation-2"
                  onClick={() => navigate(`/meetup/${m.id}`)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="truncate text-title-medium">{m.name}</h3>
                      <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    </div>
                    <div className="flex items-center gap-2 mb-3 flex-wrap">
                      <Badge variant="secondary" className={statusColor(m.status)}>
                        {m.status}
                      </Badge>
                      <span className="text-body-small text-muted-foreground">
                        {total} participant{total !== 1 ? 's' : ''}
                      </span>
                      {m.scheduled_at && (
                        <span className="text-body-small text-muted-foreground flex items-center gap-1">
                          <CalendarClock className="w-3 h-3" />
                          {format(new Date(m.scheduled_at), 'EEE, MMM d · h:mm a')}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-body-small text-muted-foreground">
                        <span>Responses</span>
                        <span>
                          {locSet}/{total}
                        </span>
                      </div>
                      <Progress
                        value={total > 0 ? (locSet / total) * 100 : 0}
                        aria-label="Share of people who have set a location"
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <SavedPlaces />
      </div>
    </div>
  );
}
