import { createFileRoute } from "@tanstack/react-router";
import { Hash } from "lucide-react";

export const Route = createFileRoute("/_authenticated/app/s/$serverId/")({
  component: () => (
    <section className="hidden min-w-0 flex-1 flex-col items-center justify-center gap-3 bg-background text-muted-foreground md:flex">
      <Hash className="size-10" />
      <p>Выберите канал слева</p>
    </section>
  ),
});
