import React, { createContext, useContext, useMemo, useState } from 'react'

export type Artifact = {
  id: number | string
  name?: string
  filename?: string
  url?: string
}

export type Study = {
  id: number | string
  title: string
  description?: string
  status?: 'draft' | 'active' | 'in_progress' | 'paused' | 'completed' | 'archived'
  artifacts_count?: number
  participants_count?: number
  total_participants?: number
  approved_participants?: number
  pending_participants?: number
  invited_participants?: number
  rejected_participants?: number
  completed_participants?: number
  in_progress_participants?: number
  not_started_participants?: number
  dropped_participants?: number
  task_count?: number
  artifacts?: Artifact[]
}

type StudiesContextType = {
  studies: Study[]
  // accept direct array or functional updater (like React's setState)
  setStudies: React.Dispatch<React.SetStateAction<Study[]>>
  setArtifactsForStudy: (studyId: Study['id'], artifacts: Artifact[]) => void
  clear: () => void
}

const StudiesContext = createContext<StudiesContextType | undefined>(undefined)

export const StudiesProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [studies, setStudies] = useState<Study[]>([])

  const setArtifactsForStudy = (studyId: Study['id'], artifacts: Artifact[]) => {
    setStudies(prev => prev.map(s => s.id === studyId ? { ...s, artifacts } : s))
  }

  const clear = () => setStudies([])

  const value = useMemo(() => ({ studies, setStudies, setArtifactsForStudy, clear }), [studies])

  return (
    <StudiesContext.Provider value={value}>
      {children}
    </StudiesContext.Provider>
  )
}

export const useStudies = () => {
  const ctx = useContext(StudiesContext)
  if (!ctx) throw new Error('useStudies must be used within a StudiesProvider')
  return ctx
}
