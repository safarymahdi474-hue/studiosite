import type { ReactNode } from "react";

// WorkspaceHost in the root layout owns the only workspace, including on
// upgrades from the older patch that mounted WorkspaceRoute here as well.
export default function SectionLayout({ children }: { children: ReactNode }) {
  return children;
}
