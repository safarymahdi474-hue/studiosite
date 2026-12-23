'use client';

import { usePathname } from 'next/navigation';
import { SECTIONS } from '../lib/sections';
import Workspace from './workspace';

export default function WorkspaceRoute() {
  const pathname = usePathname() || '/dashboard';
  const parts = pathname.split('/').filter(Boolean);
  const section = parts[parts.length - 1] || 'dashboard';

  if (!SECTIONS.includes(section)) return null;
  return <Workspace section={section} />;
}
