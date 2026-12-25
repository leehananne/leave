import {
  ArrowDownRight, ArrowUp, ArrowUpRight, BadgeCheck, Bell, Building2, CalendarDays, CalendarMinus, Check, ChevronDown,
  ChevronLeft, ChevronRight, ChevronUp, CirclePause, Clock, CloudOff, Copy, Flag, Gift, LogOut, Mail, MapPin, Footprints, Globe, House, Info, Leaf, Luggage, MessageCircle, Minus, MountainSnow,
  Pencil, PiggyBank, Plane, Plus, RefreshCw, Repeat, Route, Scale, Search, Settings, Snowflake, Sparkles, Sun, Trash2, TrendingDown, TrendingUp,
  Users, Utensils, Waves, X, type LucideIcon,
} from "lucide-react";

/**
 * Lucide icons by their kebab-case names, as the design system specifies them (README → Iconography).
 * Sizes come from `sdw-ic` / `--sm` / `--lg`; stroke and colour inherit.
 */
const ICONS = {
  "arrow-down-right": ArrowDownRight, "arrow-up": ArrowUp, "arrow-up-right": ArrowUpRight, "badge-check": BadgeCheck, bell: Bell,
  "building-2": Building2, "calendar-days": CalendarDays, "calendar-minus": CalendarMinus, check: Check,
  "chevron-down": ChevronDown, "chevron-left": ChevronLeft, "chevron-right": ChevronRight, "chevron-up": ChevronUp, "circle-pause": CirclePause, clock: Clock, "cloud-off": CloudOff, copy: Copy,
  flag: Flag, footprints: Footprints, gift: Gift, globe: Globe, house: House, info: Info, leaf: Leaf, "log-out": LogOut, luggage: Luggage, mail: Mail, "map-pin": MapPin, "message-circle": MessageCircle,
  minus: Minus, "mountain-snow": MountainSnow, pencil: Pencil, "piggy-bank": PiggyBank, plane: Plane, plus: Plus,
  "refresh-cw": RefreshCw, repeat: Repeat, route: Route, scale: Scale, search: Search, settings: Settings, snowflake: Snowflake, sparkles: Sparkles,
  sun: Sun, "trash-2": Trash2, "trending-down": TrendingDown, "trending-up": TrendingUp, users: Users, utensils: Utensils, waves: Waves, x: X,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size, className = "", style }: {
  name: IconName | string;
  size?: "sm" | "lg";
  className?: string;
  style?: React.CSSProperties;
}) {
  const C = ICONS[name as IconName] ?? Info;
  const cls = ["sdw-ic", size ? `sdw-ic--${size}` : "", className].filter(Boolean).join(" ");
  return <C className={cls} style={style} aria-hidden="true" strokeWidth={undefined} />;
}
