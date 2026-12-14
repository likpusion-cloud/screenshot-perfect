import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      const invite = /^\/invite\/([^/]+)/.exec(location.pathname)?.[1];
      if (invite) sessionStorage.setItem("discore:invite-after-login", invite);
      throw redirect({ to: "/auth" });
    }
    return { userId: data.user.id, email: data.user.email ?? "" };
  },
  component: () => <Outlet />,
});
