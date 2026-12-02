import { Mail, Pencil, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, CheckCheck, ChevronDown, Sun, ChevronLeft, ChevronRight, ChevronUp, GripVertical, CircleHelp, Clock3, Coffee, CookingPot, DoorOpen, Eye, EyeOff, Euro, FileText, Heart, Inbox, LayoutDashboard, Leaf, MapPin, Menu, MessageCircle, MoreHorizontal, Palette, Plus, Search, Send, Settings2, Sofa, Sparkles, Target, Trash2, Users, X } from 'lucide-react';

const icons = { mail: Mail, edit: Pencil, download: ArrowDownToLine, back: ArrowLeft, arrow: ArrowRight, diagonal: ArrowUpRight, calendar: CalendarDays, check: Check, checks: CheckCheck, left: ChevronLeft, right: ChevronRight, up: ChevronUp, sun: Sun, down: ChevronDown, grip: GripVertical, help: CircleHelp, clock: Clock3, coffee: Coffee, cooking: CookingPot, space: DoorOpen, eye: Eye, eyeOff: EyeOff, euro: Euro, file: FileText, heart: Heart, inbox: Inbox, dashboard: LayoutDashboard, leaf: Leaf, pin: MapPin, menu: Menu, chat: MessageCircle, more: MoreHorizontal, palette: Palette, plus: Plus, search: Search, send: Send, settings: Settings2, sofa: Sofa, sparkles: Sparkles, target: Target, trash: Trash2, users: Users, close: X };
export default function Icon({ name, size = 18, ...props }) {
  const Glyph = icons[name] || Leaf;
  return <Glyph size={size} strokeWidth={1.7} aria-hidden="true" {...props} />;
}
