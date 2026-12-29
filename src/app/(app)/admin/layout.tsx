import type { ReactNode } from "react";
import { exigirAdmin } from "@/lib/auth";
import { MenuAdmin } from "./menu";

export default async function LayoutAdmin({ children }: { children: ReactNode }) {
  await exigirAdmin();
  return (
    <div className="lg:flex lg:gap-8">
      <MenuAdmin />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
