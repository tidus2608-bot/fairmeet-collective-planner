import { useState } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { PENDING_JOIN_KEY } from '@/pages/JoinMeetup';

function postAuthDestination(): string {
  const code = sessionStorage.getItem(PENDING_JOIN_KEY);
  return code ? `/join/${code}` : '/dashboard';
}

export default function Login() {
  const { user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) {
    navigate(postAuthDestination(), { replace: true });
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    if (isSignUp) {
      const { error } = await signUp(email, password, name);
      if (error) { toast.error(error.message); }
      else { navigate(postAuthDestination()); }
    } else {
      const { error } = await signIn(email, password);
      if (error) { toast.error(error.message); }
      else { navigate(postAuthDestination()); }
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-large bg-primary-container">
            <MapPin className="h-8 w-8 text-on-primary-container" />
          </div>
          <h1 className="text-headline-large text-on-surface">FairMeet</h1>
          <p className="text-body-large text-on-surface-variant">Find the fairest meeting spot for everyone</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignUp && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Display Name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
            </div>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isSignUp ? "At least 8 characters" : "••••••••"} required minLength={isSignUp ? 8 : 1} />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="animate-spin" />}
            {isSignUp ? 'Create Account' : 'Sign In'}
          </Button>
        </form>

        <p className="text-center text-body-medium text-on-surface-variant">
          {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
          <Button variant="text" className="-mx-1 h-auto px-1 py-0.5" onClick={() => setIsSignUp(!isSignUp)}>
            {isSignUp ? 'Sign in' : 'Sign up'}
          </Button>
        </p>

        <div className="space-y-3 rounded-medium border border-outline-variant p-4 text-center">
          <p className="text-body-medium text-on-surface-variant">Just want a quick answer for your group?</p>
          <Button variant="tonal" className="w-full" onClick={() => navigate('/plan')}>
            Try a quick plan without an account
          </Button>
        </div>
      </div>
    </div>
  );
}
