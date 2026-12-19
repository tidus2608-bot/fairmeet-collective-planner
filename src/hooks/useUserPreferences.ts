import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from './useAuth';

export interface UserPreferences {
  categories: string[];
  min_rating: number;
  max_travel_minutes: number;
  price_levels: number[];
  keyword: string;
  open_now: boolean;
  cuisine: string;
}

export const DEFAULT_PREFS: UserPreferences = {
  categories: ['Food', 'Coffee', 'Drinks'],
  min_rating: 0,
  max_travel_minutes: 60,
  price_levels: [1, 2, 3, 4],
  keyword: '',
  open_now: false,
  cuisine: '',
};

export function useUserPreferences() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['user_preferences', user?.id],
    queryFn: () => api<UserPreferences>('/preferences'),
    enabled: !!user,
  });
}

export function useSaveUserPreferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (prefs: UserPreferences) => {
      await api('/preferences', { method: 'PUT', body: prefs });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['user_preferences', user?.id] }),
  });
}
