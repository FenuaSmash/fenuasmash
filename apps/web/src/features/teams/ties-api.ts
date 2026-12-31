import { queryOptions, useQuery } from '@tanstack/react-query';
import type { Tie } from '@/api/models';
import { api } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

export const eventTiesQuery = (eventId: string) =>
  queryOptions({
    queryKey: queryKeys.ties(eventId),
    queryFn: () => api<Tie[]>(`/events/${eventId}/ties`),
  });

export function useEventTies(eventId: string, enabled = true) {
  return useQuery({ ...eventTiesQuery(eventId), enabled: enabled && eventId !== '' });
}
