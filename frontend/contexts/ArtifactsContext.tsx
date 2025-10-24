import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type Artifact = {
  id: number | string;
  title?: string;
  type?: string;
  file_path?: string;
  file_size?: number;
  mime_type?: string;
  created_at?: string;
};

export type ArtifactsContextType = {
  artifacts: Artifact[];
  setArtifacts: (artifacts: Artifact[]) => void;
  refreshArtifacts: () => Promise<void>;
};

const ArtifactsContext = createContext<ArtifactsContextType | undefined>(undefined);

export const useArtifacts = () => {
  const ctx = useContext(ArtifactsContext);
  if (!ctx) throw new Error('useArtifacts must be used within ArtifactsProvider');
  return ctx;
};

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export const ArtifactsProvider = ({ children }: { children: ReactNode }) => {
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);

  const refreshArtifacts = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : '';
      const res = await fetch(`${API}/api/projects/artifacts/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Failed to load artifacts');
      const data = await res.json();
      // Tüm projelerin artifactlerini tek bir diziye topla
      if (data && Array.isArray(data.studies)) {
        const allArtifacts = data.studies.flatMap((s: any) => Array.isArray(s.artifacts) ? s.artifacts : []);
        setArtifacts(allArtifacts);
      }
    } catch {
      setArtifacts([]);
    }
  };

  useEffect(() => {
    refreshArtifacts();
  }, []);

  return (
    <ArtifactsContext.Provider value={{ artifacts, setArtifacts, refreshArtifacts }}>
      {children}
    </ArtifactsContext.Provider>
  );
};
