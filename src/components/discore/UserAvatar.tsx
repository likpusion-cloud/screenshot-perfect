import { cn } from "@/lib/utils";
import { presenceOf, type Presence } from "@/lib/presence";
import type { Profile } from "@/lib/data";

const DOT: Record<Presence, string> = {
  online: "bg-online",
  idle: "bg-idle",
  dnd: "bg-dnd",
  offline: "bg-offline",
};

function hue(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

export function InitialsBadge({
  seed,
  label,
  src,
  className,
}: {
  seed: string;
  label: string;
  src?: string | null;
  className?: string;
}) {
  const initials = label
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden font-semibold text-primary-foreground",
        className,
      )}
      style={{ background: `oklch(0.52 0.13 ${hue(seed)})` }}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials || "?"}
    </span>
  );
}

export function UserAvatar({
  profile,
  size = 40,
  showStatus = false,
  forceStatus,
}: {
  profile: Pick<Profile, "id" | "display_name" | "avatar_url" | "status" | "last_seen_at">;
  size?: number;
  showStatus?: boolean;
  forceStatus?: Presence;
}) {
  const presence = forceStatus ?? presenceOf(profile);
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <InitialsBadge
        seed={profile.id}
        label={profile.display_name}
        src={profile.avatar_url}
        className="size-full rounded-full"
      />
      {showStatus && (
        <span
          className={cn(
            "absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-[3px] border-panel",
            DOT[presence],
          )}
        />
      )}
    </span>
  );
}
