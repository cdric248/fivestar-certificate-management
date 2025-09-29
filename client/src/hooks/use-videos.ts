import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Video, InsertVideo } from '@db/schema';
import { useToast } from '@/hooks/use-toast';

async function fetchVideos(): Promise<Video[]> {
  const response = await fetch('/api/videos', {
    credentials: 'include'
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.json();
}

export function useVideos(options?: { enabled?: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: videos, isLoading, error } = useQuery({
    queryKey: ['videos'],
    queryFn: fetchVideos,
    enabled: options?.enabled !== false,
  });

  const createVideo = useMutation({
    mutationFn: async (data: InsertVideo) => {
      const response = await fetch('/api/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['videos'] });
      toast({
        title: 'Success',
        description: 'Video created successfully',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  return {
    videos,
    isLoading,
    error,
    createVideo: createVideo.mutateAsync,
  };
}
