import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import { useMeetupDetail } from '@/hooks/useMeetups';
import { useMeetupRealtime } from '@/hooks/useMeetupRealtime';
import OverviewTab from '@/components/meetup/OverviewTab';
import PreferencesTab from '@/components/meetup/PreferencesTab';
import VenuesTab from '@/components/meetup/VenuesTab';
import VoteTab from '@/components/meetup/VoteTab';
import ChatTab from '@/components/meetup/ChatTab';
import WinnerView from '@/components/meetup/WinnerView';
import TopAppBar from '@/components/TopAppBar';

export default function MeetupDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: meetup, isLoading } = useMeetupDetail(id);
  useMeetupRealtime(id);

  const [activeTab, setActiveTab] = useState('overview');
  const [chatLastRead, setChatLastRead] = useState<string>(
    () => localStorage.getItem(`chat-read-${id}`) || '1970-01-01T00:00:00Z',
  );

  const chatMessages = useMemo(() => meetup?.chat_messages || [], [meetup]);

  useEffect(() => {
    if (activeTab !== 'chat') return;
    const latest = chatMessages[chatMessages.length - 1]?.created_at;
    if (latest && latest !== chatLastRead) {
      setChatLastRead(latest);
      localStorage.setItem(`chat-read-${id}`, latest);
    }
  }, [activeTab, chatMessages, chatLastRead, id]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (!meetup || !user) {
    navigate('/dashboard');
    return null;
  }

  const unreadChat = chatMessages.filter(
    (m) => m.user_id !== user.id && new Date(m.created_at) > new Date(chatLastRead),
  ).length;

  const statusColor = (status: string) => {
    if (status === 'Planning') return 'bg-surface-container-highest text-on-surface-variant';
    if (status === 'Voting') return 'bg-primary-container text-on-primary-container';
    return 'bg-tertiary-container text-on-tertiary-container';
  };

  return (
    <div className="min-h-screen bg-background">
      <TopAppBar
        leading={
          <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')} aria-label="Back to my meetups">
            <ArrowLeft />
          </Button>
        }
        title={<h1 className="truncate">{meetup.name}</h1>}
        trailing={
          <Badge variant="secondary" className={statusColor(meetup.status)}>
            {meetup.status}
          </Badge>
        }
      />

      <div className="mx-auto w-full max-w-lg md:max-w-3xl">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="sticky top-16 z-[9] flex w-full bg-surface">
            <TabsTrigger value="overview" className="px-1 sm:px-4">Overview</TabsTrigger>
            <TabsTrigger value="preferences" className="px-1 sm:px-4">Prefs</TabsTrigger>
            <TabsTrigger value="venues" className="px-1 sm:px-4">Venues</TabsTrigger>
            <TabsTrigger value="vote" className="px-1 sm:px-4">Vote</TabsTrigger>
            <TabsTrigger value="chat" className="px-1 sm:px-4">
              <span className="relative">
                Chat
                {unreadChat > 0 && (
                  <span
                    className="absolute -top-1.5 left-full ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-label-small text-on-error"
                    aria-label={`${unreadChat} unread`}
                  >
                    {unreadChat > 9 ? '9+' : unreadChat}
                  </span>
                )}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="p-4">
            <OverviewTab meetup={meetup} userId={user.id} />
          </TabsContent>

          <TabsContent value="preferences" className="p-4">
            <PreferencesTab meetup={meetup} userId={user.id} />
          </TabsContent>

          <TabsContent value="venues" className="p-4">
            <VenuesTab meetup={meetup} userId={user.id} />
          </TabsContent>

          <TabsContent value="vote" className="p-4">
            {meetup.status === 'Confirmed' && meetup.final_venue ? (
              <WinnerView meetup={meetup} onOpenChat={() => setActiveTab('chat')} />
            ) : (
              <VoteTab meetup={meetup} userId={user.id} />
            )}
          </TabsContent>

          <TabsContent value="chat" className="p-4">
            <ChatTab meetup={meetup} userId={user.id} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
