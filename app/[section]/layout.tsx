import type { ReactNode } from 'react';
import WorkspaceRoute from '../workspace-route';

export default function SectionLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <WorkspaceRoute />
      {children}
    </>
  );
}
