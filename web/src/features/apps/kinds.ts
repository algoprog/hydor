import { Bot, Briefcase, ChartColumn, Clapperboard, Code, CreditCard, HeartPulse, House, Landmark, Mail, Palette, Plane, Receipt, Shapes, ShoppingCart, Telescope, type LucideIcon } from 'lucide-react';

const TOPIC_ICONS: Record<string, LucideIcon> = {
  work: Briefcase,
  mail: Mail,
  travel: Plane,
  home: ShoppingCart,
  fun: Clapperboard,
  research: Telescope,
  data: ChartColumn,
  design: Palette,
  business: CreditCard,
  code: Code,
  ai: Bot,
};

/** The icon a topic of the Apps page has (topics.ts). */
export const topicIcon = (id: string): LucideIcon => TOPIC_ICONS[id] ?? Shapes;

/** The icon of a category a person gave an app of theirs, where it is no topic; one they made up gets the general one. */
const ICONS: Record<string, LucideIcon> = {
  Housing: House,
  Health: HeartPulse,
  Debt: Landmark,
  Bills: Receipt,
};

export const kindIcon = (kind: string): LucideIcon => ICONS[kind] ?? Shapes;
