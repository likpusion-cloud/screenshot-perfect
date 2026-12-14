import { createFileRoute } from "@tanstack/react-router";
import { HomeSidebar } from "@/components/discore/HomeSidebar";
import { FriendsPanel } from "@/components/discore/FriendsPanel";

export const Route = createFileRoute("/_authenticated/app/")({
  component: () => (
    <>
      <HomeSidebar className="flex flex-1 md:w-72 md:flex-none" />
      <FriendsPanel className="hidden md:flex" />
    </>
  ),
});
