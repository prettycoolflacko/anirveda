import {
  Dumbbell,
  Fuel,
  Home,
  Tag,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  home: Home,
  zap: Zap,
  wifi: Wifi,
  wrench: Wrench,
  wallet: Wallet,
  fuel: Fuel,
  utensils: Utensils,
  dumbbell: Dumbbell,
  tag: Tag,
};

export function CategoryIcon({
  name,
  className,
}: {
  name: string | null | undefined;
  className?: string;
}) {
  const Icon = (name ? ICON_MAP[name] : undefined) ?? Tag;
  return <Icon className={className ?? "h-4 w-4"} aria-hidden="true" />;
}
