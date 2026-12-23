"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import Workspace from "./workspace";

const ActiveSection = createContext<(section: string | null) => void>(() => {});

// The server page publishes a section only after its session and route checks.
export function Section({ name }: { name: string }) {
  const select = useContext(ActiveSection);
  useLayoutEffect(() => {
    select(name);
    return () => select(null);
  }, [name, select]);
  return null;
}

export function WorkspaceHost({ children }: { children: ReactNode }) {
  const [section, select] = useState<string | null>(null);
  return (
    <ActiveSection.Provider value={select}>
      {children}
      {section && <Workspace section={section} />}
    </ActiveSection.Provider>
  );
}
