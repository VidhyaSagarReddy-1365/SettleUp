import {
  ArrowLeftRight,
  Bell,
  Briefcase,
  Car,
  CheckCircle2,
  Film,
  Heart,
  HeartPulse,
  Home,
  Mail,
  Package,
  PartyPopper,
  Pencil,
  Plane,
  Receipt,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserX,
  Users,
  Utensils,
  Wallet,
  XCircle,
  Zap,
  Building2,
} from "lucide-react";

const CATEGORY_ICON_MAP = {
  TRIP: Plane,
  HOME: Home,
  FRIENDS: Users,
  COUPLE: Heart,
  WORK: Briefcase,
  EVENT: PartyPopper,
  FOOD: Utensils,
  TRAVEL: Car,
  RENT: Home,
  ACCOMMODATION: Building2,
  UTILITIES: Zap,
  SHOPPING: ShoppingBag,
  ENTERTAINMENT: Film,
  HEALTH: HeartPulse,
  OTHER: Receipt,
};

const NOTIFICATION_ICON_MAP = {
  GROUP_INVITATION: Mail,
  INVITATION_ACCEPTED: UserCheck,
  INVITATION_REJECTED: UserX,
  EXPENSE_ADDED: Receipt,
  EXPENSE_UPDATED: Pencil,
  EXPENSE_DELETED: Trash2,
  SETTLEMENT_REQUESTED: Wallet,
  SETTLEMENT_CONFIRMED: CheckCircle2,
  SETTLEMENT_REJECTED: XCircle,
  MEMBER_REMOVED: UserMinus,
  GROUP_ARCHIVED: Package,
};

export function CategoryIcon({ category, size = 18, strokeWidth = 2 }) {
  const Icon = CATEGORY_ICON_MAP[category] || Receipt;
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}

export function NotificationIcon({ type, size = 18, strokeWidth = 2 }) {
  const Icon = NOTIFICATION_ICON_MAP[type] || Bell;
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}

export { ArrowLeftRight, Sparkles };
