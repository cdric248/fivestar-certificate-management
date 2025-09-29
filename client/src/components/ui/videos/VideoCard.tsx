import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Play, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Video } from "@db/schema";

interface VideoCardProps {
  video: Video;
}

export default function VideoCard({ video }: VideoCardProps) {
  const handlePlay = () => {
    window.open(video.url, "_blank");
  };

  return (
    <Card className="overflow-hidden">
      <div
        className="aspect-video bg-cover bg-center bg-slate-100"
        style={{
          backgroundImage: video.thumbnail
            ? `url(${video.thumbnail})`
            : "none",
        }}
      />
      <CardHeader>
        <div className="flex items-start justify-between">
          <CardTitle className="text-lg">{video.title}</CardTitle>
          <Badge variant={video.access === "all" ? "secondary" : "default"}>
            {video.access === "all"
              ? "Free"
              : video.access === "subscribers"
              ? "Subscribers"
              : "Selected"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {video.description && (
          <p className="text-sm text-muted-foreground line-clamp-2">
            {video.description}
          </p>
        )}
        <div className="flex items-center justify-between">
          {video.price ? (
            <div className="flex items-center text-sm font-medium">
              <DollarSign className="h-4 w-4 mr-1" />
              {video.price}
            </div>
          ) : (
            <span />
          )}
          <Button size="sm" onClick={handlePlay}>
            <Play className="h-4 w-4 mr-2" />
            Watch Video
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
