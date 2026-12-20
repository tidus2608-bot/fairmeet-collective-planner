import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useAddFavorite, useFavorites, useRemoveFavorite, type NewFavorite } from '@/hooks/useFavorites';
import { toast } from 'sonner';

// Heart toggle that saves a venue to the signed-in user's favourite places.
// Shows nothing for people who aren't signed in.
export default function FavoriteButton({ place }: { place: NewFavorite }) {
  const { user } = useAuth();
  const { data: favorites } = useFavorites();
  const add = useAddFavorite();
  const remove = useRemoveFavorite();
  if (!user) return null;

  const saved = favorites?.find((f) => f.place_ref === place.place_ref);
  const busy = add.isPending || remove.isPending;

  const toggle = () => {
    if (saved) {
      remove.mutate(saved.id, {
        onSuccess: () => toast.success(`Removed ${place.name} from saved places`),
        onError: () => toast.error('Could not remove the place'),
      });
    } else {
      add.mutate(place, {
        onSuccess: () => toast.success(`Saved ${place.name}`),
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save the place'),
      });
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      className="shrink-0 [&_svg]:size-5"
      onClick={toggle}
      disabled={busy}
      aria-pressed={!!saved}
      aria-label={saved ? `Remove ${place.name} from saved places` : `Save ${place.name}`}
      title={saved ? 'Saved — tap to remove' : 'Save this place'}
    >
      <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-rose-500 text-rose-500' : 'text-on-surface-variant'}`} />
    </Button>
  );
}
