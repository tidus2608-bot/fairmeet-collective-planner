import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from './useAuth';

export interface FavoritePlace {
  id: string;
  place_ref: string;
  name: string;
  category: string;
  address: string;
  location: { lat: number; lng: number };
  created_at: string;
}

export type NewFavorite = Pick<FavoritePlace, 'place_ref' | 'name' | 'category' | 'address' | 'location'>;

const KEY = ['favorites'];

export function useFavorites() {
  const { user } = useAuth();
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<FavoritePlace[]>('/favorites'),
    enabled: !!user,
  });
}

export function useAddFavorite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (place: NewFavorite) => api<{ id: string }>('/favorites', { body: place }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRemoveFavorite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/favorites/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
