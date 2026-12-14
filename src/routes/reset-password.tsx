import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogoMark } from "@/components/discore/Logo";
import { errorText } from "@/lib/errors";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Новый пароль — Discore" },
      { name: "description", content: "Задайте новый пароль для аккаунта Discore." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Новый пароль — Discore" },
      { property: "og:description", content: "Задайте новый пароль для аккаунта Discore." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Пароль должен быть не короче 8 символов");
      return;
    }
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Ссылка устарела. Запросите восстановление пароля ещё раз.");
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Пароль изменён");
      void navigate({ to: "/app", replace: true });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-rail px-4 text-foreground">
      <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-3xl bg-panel p-8">
        <div className="flex flex-col items-center text-center">
          <LogoMark className="size-14" />
          <h1 className="mt-4 text-2xl font-bold">Новый пароль</h1>
        </div>
        <div className="space-y-2">
          <Label htmlFor="new-password">Придумайте пароль</Label>
          <Input id="new-password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          Сохранить пароль
        </Button>
      </form>
    </main>
  );
}
