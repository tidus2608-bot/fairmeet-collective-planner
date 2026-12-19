import { Heart, Trash2, ExternalLink, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useFavorites, useRemoveFavorite } from '@/hooks/useFavorites';
import { toast } from 'sonner';

// The signed-in user's saved favourite meeting places.
export default function SavedPlaces() {
  const { data: favorites, isLoading } = useFavorites();
  const remove = useRemoveFavorite();

  return (
    <section className="space-y-3 pt-4" aria-label="Saved places">
      <h2 className="text-base font-semibold flex items-center gap-2">
        <Heart className="w-4 h-4 text-rose-500" /> Saved places
      </h2>
      {isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : !favorites?.length ? (
        <p className="text-sm text-muted-foreground">
          Tap the heart on any venue to save it here for next time.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {favorites.map((f) => (
            <Card key={f.id}>
              <CardContent className="p-3 flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium truncate">{f.name}</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="secondary" className="text-xs">{f.category}</Badge>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${f.location.lat},${f.location.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" /> Open in maps
                    </a>
                  </div>
                  {f.address && <p className="text-xs text-muted-foreground truncate">{f.address}</p>}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${f.name} from saved places`}
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(f.id, {
                      onSuccess: () => toast.success(`Removed ${f.name}`),
                      onError: () => toast.error('Could not remove the place'),
                    })
                  }
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
