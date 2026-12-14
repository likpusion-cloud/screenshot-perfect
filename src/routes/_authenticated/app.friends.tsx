import { createFileRoute } from "@tanstack/react-router";
import { HomeSidebar } from "@/components/discore/HomeSidebar";
import { FriendsPanel } from "@/components/discore/FriendsPanel";

export const Route = createFileRoute("/_authenticated/app/friends")({
  head: () => ({
    meta: [
      { title: "Друзья — Discore" },
      { name: "description", content: "Ваши друзья и запросы в друзья в Discore." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Друзья — Discore" },
      { property: "og:description", content: "Ваши друзья и запросы в друзья в Discore." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <>
      <HomeSidebar className="hidden w-72 md:flex" />
      <FriendsPanel className="flex" />
    </>
  ),
});
