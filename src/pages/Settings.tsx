import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Save, User } from 'lucide-react';
import TopAppBar from '@/components/TopAppBar';
import { FilterChip } from '@/components/ui/chip';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import {
  DEFAULT_PREFS,
  UserPreferences,
  useUserPreferences,
  useSaveUserPreferences,
} from '@/hooks/useUserPreferences';

const ALL_CATEGORIES = ['Food', 'Coffee', 'Drinks'] as const;
const PRICE_LABELS: Record<number, string> = { 1: '$', 2: '$$', 3: '$$$', 4: '$$$$' };

export default function Settings() {
  const navigate = useNavigate();
  const { user, updateDisplayName } = useAuth();
  const { data, isLoading } = useUserPreferences();
  const save = useSaveUserPreferences();
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFS);
  const [displayName, setDisplayName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (data) setPrefs(data);
  }, [data]);

  useEffect(() => {
    if (user) setDisplayName(user.user_metadata?.display_name || user.email?.split('@')[0] || '');
  }, [user]);

  const toggleCategory = (cat: string) => {
    setPrefs((p) => ({
      ...p,
      categories: p.categories.includes(cat)
        ? p.categories.filter((c) => c !== cat)
        : [...p.categories, cat],
    }));
  };

  const togglePrice = (lvl: number) => {
    setPrefs((p) => ({
      ...p,
      price_levels: p.price_levels.includes(lvl)
        ? p.price_levels.filter((l) => l !== lvl)
        : [...p.price_levels, lvl].sort(),
    }));
  };

  const handleSave = async () => {
    try {
      await save.mutateAsync(prefs);
      toast.success('Preferences saved');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save preferences');
    }
  };

  const handleSaveProfile = async () => {
    if (!displayName.trim()) { toast.error('Display name cannot be empty'); return; }
    setSavingProfile(true);
    const { error } = await updateDisplayName(displayName.trim());
    setSavingProfile(false);
    if (error) toast.error(error.message);
    else toast.success('Profile updated');
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <TopAppBar
        innerClassName="md:max-w-2xl"
        leading={
          <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')} aria-label="Back to my meetups">
            <ArrowLeft />
          </Button>
        }
        title={<h1>Settings</h1>}
      />

      <div className="mx-auto w-full max-w-lg space-y-4 px-4 py-4 sm:px-6 md:max-w-2xl">
        <Card>
          <CardContent className="p-4 space-y-3">
            <h2 className="flex items-center gap-2 text-title-medium text-on-surface"><User className="h-5 w-5 text-on-surface-variant" /> Profile</h2>
            <div className="space-y-1.5">
              <Label htmlFor="display-name">Display name</Label>
              <Input id="display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" />
            </div>
            <Button size="sm" className="gap-1.5" onClick={handleSaveProfile} disabled={savingProfile}>
              {savingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save profile
            </Button>
            {user && !user.is_anonymous && (
              <Button size="sm" variant="outline" className="ml-2" onClick={() => navigate('/change-password')}>
                Change password
              </Button>
            )}
          </CardContent>
        </Card>

        <p className="text-body-medium text-on-surface-variant">
          The preferences below narrow venue searches before they hit the map — fewer, better matches.
        </p>

        <Card>
          <CardContent className="p-4 space-y-3">
            <h2 className="text-title-medium text-on-surface">Categories</h2>
            <div className="grid grid-cols-2 gap-2">
              {ALL_CATEGORIES.map((c) => (
                <label
                  key={c}
                  className="state-layer flex h-12 cursor-pointer items-center gap-3 rounded-small border border-outline-variant px-3"
                >
                  <Checkbox
                    checked={prefs.categories.includes(c)}
                    onCheckedChange={() => toggleCategory(c)}
                  />
                  <span className="text-body-large">{c}</span>
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex justify-between">
              <h2 className="text-title-medium text-on-surface">Minimum rating</h2>
              <span className="text-label-large tabular-nums text-primary">{prefs.min_rating.toFixed(1)} ★</span>
            </div>
            <Slider
              min={0}
              max={5}
              step={0.5}
              value={[prefs.min_rating]}
              onValueChange={(v) => setPrefs((p) => ({ ...p, min_rating: v[0] }))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex justify-between">
              <h2 className="text-title-medium text-on-surface">Max travel time (worst person)</h2>
              <span className="text-label-large tabular-nums text-primary">{prefs.max_travel_minutes} min</span>
            </div>
            <Slider
              min={10}
              max={120}
              step={5}
              value={[prefs.max_travel_minutes]}
              onValueChange={(v) => setPrefs((p) => ({ ...p, max_travel_minutes: v[0] }))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-3">
            <h2 className="text-title-medium text-on-surface">Price range</h2>
            <div className="flex gap-2 flex-wrap">
              {[1, 2, 3, 4].map((lvl) => (
                <FilterChip
                  key={lvl}
                  selected={prefs.price_levels.includes(lvl)}
                  onClick={() => togglePrice(lvl)}
                >
                  {PRICE_LABELS[lvl]}
                </FilterChip>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-3">
            <Label htmlFor="keyword" className="text-title-medium text-on-surface">
              Keyword (optional)
            </Label>
            <Input
              id="keyword"
              placeholder="e.g. vegan, rooftop, quiet"
              value={prefs.keyword}
              onChange={(e) => setPrefs((p) => ({ ...p, keyword: e.target.value }))}
            />
            <p className="text-body-small text-on-surface-variant">
              Used to narrow the venue search.
            </p>
          </CardContent>
        </Card>

        <Button onClick={handleSave} className="w-full gap-2" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Preferences
        </Button>
      </div>
    </div>
  );
}
