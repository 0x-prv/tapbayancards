import { Bed, Briefcase, CalendarDays, Camera, CheckCircle2, Clock3, Coffee, Dumbbell, GraduationCap, Heart, Headphones, Home, Laptop, MessageCircle, Moon, Plane, Smile, Star } from "lucide-react";
export const PROFILE_STATUS_ICON_COMPONENTS = { briefcase: Briefcase, "circle-check": CheckCircle2, laptop: Laptop, calendar: CalendarDays, moon: Moon, plane: Plane, coffee: Coffee, dumbbell: Dumbbell, bed: Bed, headphones: Headphones, "message-circle": MessageCircle, heart: Heart, camera: Camera, "graduation-cap": GraduationCap, home: Home, clock: Clock3, star: Star, smile: Smile };
export function ProfileStatusIconView({ name, size = 16 }: any) {
    const Icon = PROFILE_STATUS_ICON_COMPONENTS[name as keyof typeof PROFILE_STATUS_ICON_COMPONENTS];
    return <Icon aria-hidden="true" size={size} strokeWidth={2} />;
}
