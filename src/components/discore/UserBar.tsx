import { Link } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { useUserId } from "@/hooks/use-user";
import { useProfile } from "@/lib/data";
import { STATUS_LABEL } from "@/lib/presence";
import { UserAvatar } from "./UserAvatar";

export function UserBar() {
  const me = useUserId();
  const { data: profile } = useProfile(me);
  if (!profile) return <div className="h-16" />;
  return (
    <Link
      to="/app/settings"
      className="m-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-elevated px-3 py-2.5 transition-colors hover:bg-accent"
    >
      <UserAvatar
        profile={profile}
        size={40}
        showStatus
        forceStatus={profile.status === "invisible" ? "offline" : profile.status}
      />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{profile.display_name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {profile.custom_status || STATUS_LABEL[profile.status]}
        </span>
      </span>
      <Settings className="size-5 shrink-0 text-muted-foreground" aria-label="Настройки" />
    </Link>
  );
}
