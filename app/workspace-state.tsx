'use client';

import {createContext, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction} from 'react';
import {usePathname} from 'next/navigation';

type WorkspaceDataContextValue = {
  data: any;
  setData: Dispatch<SetStateAction<any>>;
};

const WorkspaceDataContext = createContext<WorkspaceDataContextValue | null>(null);

export function WorkspaceDataProvider({children}: {children: ReactNode}) {
  const [data, setData] = useState<any>(null);
  const pathname = usePathname();

  // Never carry a previous account's workspace data onto the login screen.
  useEffect(() => {
    if (pathname === '/login') setData(null);
  }, [pathname]);

  return (
    <WorkspaceDataContext.Provider value={{data, setData}}>
      {children}
    </WorkspaceDataContext.Provider>
  );
}

export function useWorkspaceData() {
  const value = useContext(WorkspaceDataContext);
  if (!value) throw new Error('useWorkspaceData must be used inside WorkspaceDataProvider');
  return value;
}
