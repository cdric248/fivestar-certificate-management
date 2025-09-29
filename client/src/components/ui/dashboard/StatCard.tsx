import { Card, CardContent } from "@/components/ui/card";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  variant?: "default" | "success" | "warning" | "danger";
}

export default function StatCard({
  title,
  value,
  icon: Icon,
  variant = "default",
}: StatCardProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between space-x-4">
          <div className="flex flex-col space-y-1">
            <span className="text-sm font-medium text-muted-foreground">
              {title}
            </span>
            <span className="text-2xl font-bold">
              {value}
            </span>
          </div>
          <div
            className={cn(
              "p-3 rounded-full",
              variant === "success" && "bg-green-100",
              variant === "warning" && "bg-yellow-100",
              variant === "danger" && "bg-red-100",
              variant === "default" && "bg-primary/10"
            )}
          >
            <Icon
              className={cn(
                "h-5 w-5",
                variant === "success" && "text-green-600",
                variant === "warning" && "text-yellow-600",
                variant === "danger" && "text-red-600",
                variant === "default" && "text-primary"
              )}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
