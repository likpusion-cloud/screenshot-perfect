import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, LogOut } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { UserAvatar } from "@/components/discore/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { keys, useProfile, type Profile } from "@/lib/data";
import { errorText } from "@/lib/errors";
import { STATUS_LABEL } from "@/lib/presence";
import { USERNAME_RE } from "@/lib/username";

export const Route = createFileRoute("/_authenticated/app/settings")({
  head: () => ({
    meta: [
      { title: "Настройки — Discore" },
      { name: "description", content: "Профиль и настройки аккаунта Discore." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Настройки — Discore" },
      { property: "og:description", content: "Профиль и настройки аккаунта Discore." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { userId, email } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile(userId);

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col rounded-tl-3xl bg-background md:rounded-none">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
        <Link
          to="/app"
          aria-label="Назад"
          className="flex size-10 items-center justify-center rounded-full hover:bg-elevated"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-bold">Настройки</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-xl space-y-6 p-4 pb-10">
          {profile && <ProfileForm profile={profile} />}
          <PasswordForm />
          <div className="rounded-2xl bg-panel p-5">
            <h2 className="font-bold">Аккаунт</h2>
            <p className="mt-1 text-sm break-all text-muted-foreground">Почта: {email}</p>
            <Button variant="destructive" className="mt-4" onClick={signOut}>
              <LogOut className="size-4" /> Выйти из аккаунта
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(profile);
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm(profile), [profile]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const username = form.username.trim().toLowerCase();
    if (!USERNAME_RE.test(username))
      return void toast.error(errorText(new Error("profiles_username_format")));
    if (!form.display_name.trim()) return void toast.error("Укажите отображаемое имя");
    setBusy(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        username,
        display_name: form.display_name.trim(),
        bio: form.bio,
        custom_status: form.custom_status,
        status: form.status,
      })
      .eq("id", profile.id);
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    toast.success("Профиль сохранён");
    await queryClient.invalidateQueries({ queryKey: keys.me(profile.id) });
  };

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl bg-panel p-5">
      <div className="flex items-center gap-4">
        <UserAvatar profile={form} size={64} />
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold">{form.display_name || "Без имени"}</h2>
          <p className="truncate text-sm text-muted-foreground">@{form.username}</p>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="s-display">Отображаемое имя</Label>
        <Input
          id="s-display"
          maxLength={40}
          value={form.display_name}
          onChange={(e) => setForm({ ...form, display_name: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="s-username">Имя пользователя</Label>
        <Input
          id="s-username"
          maxLength={24}
          autoCapitalize="none"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label>Статус</Label>
        <Select
          value={form.status}
          onValueChange={(v) => setForm({ ...form, status: v as Profile["status"] })}
        >
          <SelectTrigger aria-label="Статус">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(STATUS_LABEL).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="s-custom">Свой статус</Label>
        <Input
          id="s-custom"
          maxLength={80}
          value={form.custom_status}
          onChange={(e) => setForm({ ...form, custom_status: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="s-bio">О себе</Label>
        <Textarea
          id="s-bio"
          maxLength={300}
          rows={3}
          value={form.bio}
          onChange={(e) => setForm({ ...form, bio: e.target.value })}
        />
      </div>
      <Button type="submit" disabled={busy}>
        Сохранить профиль
      </Button>
    </form>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return void toast.error("Пароль должен быть не короче 8 символов");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: next, current_password: current });
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    toast.success("Пароль изменён");
    setCurrent("");
    setNext("");
  };

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl bg-panel p-5">
      <h2 className="font-bold">Смена пароля</h2>
      <div className="space-y-2">
        <Label htmlFor="p-current">Текущий пароль</Label>
        <Input
          id="p-current"
          type="password"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="p-next">Новый пароль</Label>
        <Input
          id="p-next"
          type="password"
          autoComplete="new-password"
          required
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </div>
      <Button type="submit" variant="secondary" disabled={busy}>
        Изменить пароль
      </Button>
    </form>
  );
}
