type PanelType = 'welcome' | 'projects' | 'create' | 'manage' | 'profile' | 'account' | 'configure' | 'study' | 'artifacts' | 'createQuiz' | 'quizBuilder' | 'quizTaking' | 'quizzes' | 'viewParticipants' | 'tasks' | 'studyResults';
import Head from 'next/head'
import Image from 'next/image'
import logo from '../../Images/Logo.png'
import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { useAuth } from '../../contexts/AuthContext'
import { useNotification } from '../../contexts/NotificationContext'
import { useTheme } from '../../contexts/ThemeContext'
import UpdateProfileForm from '../../components/UpdateProfileForm'
import CreateStudyPanel from '../../components/CreateStudyPanel'
import InfoButton from '../../components/InfoButton'
import { useArtifacts } from '../../contexts/ArtifactsContext'
import StudyPanel from '../../components/StudyPanel'
import { useStudies } from '../../contexts/StudiesContext'
import { saveAs } from 'file-saver'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts'
import UploadArtifactModal from '../../components/UploadArtifactModal'
import BulkUploadModal from '../../components/BulkUploadModal'
import EditArtifactModal from '../../components/EditArtifactModal'
import {
  getArtifactIcon,
  getArtifactColor,
  getArtifactTypeLabel,
  getGenerationMethodIcon,
  getGenerationMethodColor,
  getGenerationMethodLabel,
  getProgrammingLanguageIcon,
  formatFileSize,
  formatDate,
} from '../../utils/artifactHelpers';
import CreateQuizPanel from '../../components/CreateQuizPanel'
import QuizBuilderPanel from '../../components/QuizBuilderPanel'
import QuizViewPanel from '../../components/QuizViewPanel'
import QuizTakingPanel from '../../components/QuizTakingPanel'
import QuizResultsPanel from '../../components/QuizResultsPanel'
import ConfigureArtifactsPanel from '../../components/ConfigureArtifactsPanel'
import ConfigureEvaluationTasksPanel from '../../components/ConfigureEvaluationTasksPanel'
import TemplateLabBuilder from '../../components/TemplateLabBuilder'
import ArtifactComparisonPanel from '../../components/ArtifactComparisonPanel'
import EvaluationTaskPreview from '../../components/EvaluationTaskPreview'
import TaskPreviewModal from '../../components/TaskPreviewModal'
import PdfAnnotationViewer from '../../components/PdfAnnotationViewer'
import MinimalCollectionsSidebar from '../../components/MinimalCollectionsSidebar'
import AddToCollectionModal from '../../components/AddToCollectionModal'
import SimpleCreateCollectionModal from '../../components/SimpleCreateCollectionModal'
import ViewParticipantsPanel from '../../components/ViewParticipantsPanel'
import EditQuizModal from '../../components/EditQuizModal'
import QuizResultsPage from '../../components/QuizResultsPage'
import QuizSelectionModal from '../../components/QuizSelectionModal'
import AddQuizModal from '../../components/AddQuizModal'
import ViewQuizModal from '../../components/ViewQuizModal'
import StudyResultsPanel from '../../components/StudyResultsPanel'
import ReviewerInvitePanel from '../../components/ReviewerInvitePanel'
import ParticipantSearchPanel from '../../components/ParticipantSearchPanel'
import { StudyStatus } from '../../types/study';
import { getStudyStatusConfig, getStudyStatusFlags, getStudyStatusDisplay } from '../../utils/studyStatusUtils';
import StudyDesignWorkspace from '../../components/StudyDesignWorkspace'
import TaskStudyGroups from '../../components/TaskStudyGroups'
import { getCollectionArtifacts } from '../../utils/collectionApi'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Quiz {
  id: number;
  title: string;
  description: string;
  type: string;
  study_id: number;
  study_title: string;
  study_description: string;
  question_count: number;
  total_participants?: number;
  completed_count?: number;
  completion_rate?: number;
  avg_score?: number;
  passing_threshold?: number;
  time_limit_minutes?: number;
  instructions?: string;
  is_active: boolean;
  created_at: string;
  is_ai_generated?: boolean;
}
// Separate GlobalAIModal component to prevent re-renders from losing cursor position
interface GlobalAIModalProps {
  show: boolean;
  description: string;
  loading: boolean;
  error: string | null;
  onDescriptionChange: (value: string) => void;
  onClose: () => void;
  onCreate: () => void;
}

const GlobalAIModal: React.FC<GlobalAIModalProps> = ({ show, description, loading, error, onDescriptionChange, onClose, onCreate }) => {
  if (!show) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}>
      <div style={{ width: '90%', maxWidth: 700, background: 'var(--bg)', borderRadius: 8, boxShadow: '0 10px 40px rgba(0,0,0,0.3)', overflow: 'auto' }}>
        <div style={{ padding: 20, borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>✨ Create new artifact with AI</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20 }}>✕</button>
        </div>
        <div style={{ padding: 20 }}>
          <label style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>Description</label>
          <textarea autoFocus value={description} onChange={(e) => onDescriptionChange(e.target.value)} placeholder="Describe the artifact you want AI to create" style={{ width: '100%', minHeight: 140, padding: 12, borderRadius: 6, border: '1px solid var(--border)' }} />
          {error && <div style={{ marginTop: 12, color: 'var(--danger)' }}>⚠️ {error}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button onClick={onClose} style={{ padding: '8px 14px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--hover-bg)', color: 'white' }}>Cancel</button>
            <button onClick={onCreate} disabled={loading || !description.trim()} style={{ padding: '8px 14px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: 'white' }}>{loading ? 'Creating...' : '✨ Create'}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ResearcherHomeProps {
  initialPanel?: PanelType;
}

export default function ResearcherHome({ initialPanel = 'welcome' }: ResearcherHomeProps) {
  const { artifacts, refreshArtifacts } = useArtifacts();
  const { addNotification } = useNotification();
  // State to hold artifacts for all projects
  const [projectArtifacts, setProjectArtifacts] = useState<any[]>([])
  // Fetch project artifacts from backend
  useEffect(() => {
    const fetchArtifacts = async () => {
      try {
        const token = getAuthToken();

        // Fetch study-based artifacts
        const resProjects = await fetch(`${API}/api/projects/artifacts/`, {
          headers: token ? { 'X-User-Id': token } : {},
        });
        if (resProjects.ok) {
          const projectData = await resProjects.json();
          if (projectData && Array.isArray(projectData.studies)) {
            setProjectArtifacts(projectData.studies);
          }
        }

        // Fetch ALL artifacts (including standalone ones)
        const resAllArtifacts = await fetch(`${API}/api/artifacts/all/`, {
          headers: token ? { 'X-User-Id': token } : {},
        });
        if (resAllArtifacts.ok) {
          const allArtifactsData = await resAllArtifacts.json();
          if (allArtifactsData && Array.isArray(allArtifactsData.artifacts)) {
            // Map artifacts with study info
            const mappedArtifacts = allArtifactsData.artifacts.map((artifact: any) => ({
              ...artifact,
              studyTitle: Array.isArray(artifact.studies) && artifact.studies.length > 0
                ? artifact.studies[0].title
                : 'Standalone',
              studyId: Array.isArray(artifact.studies) && artifact.studies.length > 0
                ? artifact.studies[0].id
                : null
            }));
            setAllArtifacts(mappedArtifacts);
          }
        }
      } catch (e) {
        console.error('Failed to fetch artifacts:', e);
        // Keep artifacts empty on error
        setProjectArtifacts([]);
        setAllArtifacts([]);
      }
    };
    fetchArtifacts();
  }, []);
  const router = useRouter()
  const { user, clearUser } = useAuth()
  const { studies, setStudies, setArtifactsForStudy } = useStudies()
  const [selectedPanel, setSelectedPanel] = useState<PanelType>(initialPanel)
  const [openedStudy, setOpenedStudy] = useState<any | null>(null)
  const [studyViewMode, setStudyViewMode] = useState(false) // true = read-only view, false = action mode
  const [menuOpen, setMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const [projects, setProjects] = useState<Array<any>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [manageSearch, setManageSearch] = useState<string>('')
  const [manageStatusFilter, setManageStatusFilter] = useState<string>('')
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  // Artifact management state
  const [allArtifacts, setAllArtifacts] = useState<any[]>([])
  const [artifactSearch, setArtifactSearch] = useState<string>('')
  const [quizSearch, setQuizSearch] = useState<string>('')
  const [artifactTypeFilter, setArtifactTypeFilter] = useState<string>('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [artifactPage, setArtifactPage] = useState(0)
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false)
  const [editingArtifact, setEditingArtifact] = useState<any | null>(null)
  const [selectedArtifactIds, setSelectedArtifactIds] = useState<number[]>([])
  const ARTIFACTS_PER_PAGE = 10
  const [previewArtifact, setPreviewArtifact] = useState<any | null>(null)
  const [artifactPreviewContent, setArtifactPreviewContent] = useState<string | null>(null)

  // Collection state
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null)
  const [showCreateCollectionModal, setShowCreateCollectionModal] = useState(false)
  const [showAddToCollectionModal, setShowAddToCollectionModal] = useState(false)
  const [showDeleteArtifactsModal, setShowDeleteArtifactsModal] = useState(false)
  const [collectionArtifacts, setCollectionArtifacts] = useState<any[]>([])
  const [loadingCollectionArtifacts, setLoadingCollectionArtifacts] = useState(false)
  const [collectionsRefreshKey, setCollectionsRefreshKey] = useState(0)

  // Evaluation task configuration state
  const [evaluationTasks, setEvaluationTasks] = useState<any[]>([])
  const [showCreateTaskModal, setShowCreateTaskModal] = useState(false)
  const [editingTask, setEditingTask] = useState<any | null>(null)
  const [showTaskEditor, setShowTaskEditor] = useState(false)  // For TemplateLabBuilder task editing
  const [configuringStudyId, setConfiguringStudyId] = useState<number | null>(null)
  
  // Direct task creation state (for Create & Add Tasks from study creation)
  const [showDirectTaskCreator, setShowDirectTaskCreator] = useState(false)
  const [directTaskStudyId, setDirectTaskStudyId] = useState<number | null>(null)
  const [directTaskStudyTitle, setDirectTaskStudyTitle] = useState<string>('')

  // My Tasks state
  const [myTasks, setMyTasks] = useState<any[]>([])
  const [tasksLoading, setTasksLoading] = useState(false)
  const [taskSearch, setTaskSearch] = useState<string>('')
  const [taskTypeFilter, setTaskTypeFilter] = useState<string>('')
  const [taskViewMode, setTaskViewMode] = useState<'list' | 'grouped'>('grouped')
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    taskType: 'side-by-side', // side-by-side, three-way, textual-semantic
    comparisonMode: 'readability', // readability, correctness, completeness, custom
    customCriteria: [] as string[],
    maxArtifacts: 2,
    blinded: false,
    ratingScale: '1-5', // 1-5, 1-10, multiple-choice
    ratingQuestions: [] as string[],
    timeLimit: 0, // minutes, 0 = unlimited
    instructions: '',
    study_id: null as number | null
  })

  // Artifact comparison state
  const [comparisonTask, setComparisonTask] = useState<any | null>(null)
  const [showComparisonPanel, setShowComparisonPanel] = useState(false)

  // Evaluation task preview state
  const [previewTask, setPreviewTask] = useState<any | null>(null)
  const [showPreviewPanel, setShowPreviewPanel] = useState(false)
  const [showStudySelectionModal, setShowStudySelectionModal] = useState(false);
  
  // Quiz selection modal states
  const [showQuizSelectionModal, setShowQuizSelectionModal] = useState(false)
  const [selectedQuizIdForStudy, setSelectedQuizIdForStudy] = useState<number | null>(null)
  
  // Add to study modal states
  const [showAddToStudyModal, setShowAddToStudyModal] = useState(false)
  const [taskToAddToStudy, setTaskToAddToStudy] = useState<any | null>(null)
  const [selectedStudyForTask, setSelectedStudyForTask] = useState<number | null>(null)
  const [selectedStudyForQuiz, setSelectedStudyForQuiz] = useState<number | null>(null)
  
  // Invitation modal states
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [studyToInvite, setStudyToInvite] = useState<any | null>(null)
  const [invitationEmails, setInvitationEmails] = useState<string>('')
  const [allParticipants, setAllParticipants] = useState<any[]>([])
  const [selectedParticipants, setSelectedParticipants] = useState<number[]>([])
  const [participantSearch, setParticipantSearch] = useState<string>('')
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  // Reviewer invitation modal states
  const [showReviewerInviteModal, setShowReviewerInviteModal] = useState(false)
  const [studyToInviteReviewers, setStudyToInviteReviewers] = useState<any | null>(null)

  // View Participants state
  const [viewingParticipants, setViewingParticipants] = useState<any | null>(null)

  const [previewLoading, setPreviewLoading] = useState(false)
  // Quiz states

  // Add/View Quiz modal states (new modals)
  const [showAddQuizModal, setShowAddQuizModal] = useState(false)
  const [showViewQuizModal, setShowViewQuizModal] = useState(false)

  // Global AI Artifact Creator states (for Artifacts page)
  const [showGlobalAIModal, setShowGlobalAIModal] = useState(false)
  const [aiGlobalDescription, setAIGlobalDescription] = useState('')
  const [aiGlobalLoading, setAIGlobalLoading] = useState(false)
  const [aiGlobalError, setAIGlobalError] = useState<string | null>(null)

  // Create a general artifact via AI (no references)
  const handleCreateGlobalAIArtifact = async () => {
    if (!aiGlobalDescription.trim()) {
      setAIGlobalError('Please enter a description for AI to follow');
      return;
    }

    setAIGlobalLoading(true);
    setAIGlobalError(null);
    try {
      const token = localStorage.getItem('userId') || '';
      const res = await fetch(`${API}/api/ai/create-artifact/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {})
        },
        body: JSON.stringify({ description: aiGlobalDescription, artifacts: [] })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAIGlobalError(err.detail || `Failed to create AI artifact (${res.status})`);
        return;
      }

      const newArtifact = await res.json();
      
      // Map to page artifact shape - now includes proper filename and extension from backend
      const mapped = {
        id: newArtifact.id,
        title: newArtifact.title,
        filename: newArtifact.filename || newArtifact.title,
        file_extension: newArtifact.file_extension || '',
        type: newArtifact.type || 'source_code',
        description: newArtifact.description,
        file_size: newArtifact.file_size || 0,
        mime_type: newArtifact.mime_type || 'text/plain',
        programming_language: newArtifact.programming_language || null,
        generation_method: newArtifact.generation_method || 'ai_generated',
        studyTitle: 'Standalone',
        studyId: null,
        tags: []
      };

      // Prepend to allArtifacts so it shows in the artifacts page
      setAllArtifacts(prev => [mapped, ...prev]);
      setShowGlobalAIModal(false);
      setAIGlobalDescription('');
      
      // Show success with filename info
      const fileInfo = newArtifact.filename ? ` (${newArtifact.filename})` : '';
      alert(`AI artifact "${newArtifact.title}"${fileInfo} created successfully!`);
    } catch (err: any) {
      console.error('AI create error', err);
      setAIGlobalError(err?.message || 'Failed to create AI artifact');
    } finally {
      setAIGlobalLoading(false);
    }
  }
  const [currentQuiz, setCurrentQuiz] = useState<{ title: string; description: string; passing_threshold?: number; time_limit_minutes?: number } | null>(null)
  const [quizQuestions, setQuizQuestions] = useState<any[]>([])
  const [quizzes, setQuizzes] = useState<Quiz[]>([])
  const [quizLoading, setQuizLoading] = useState(false)
  const [quizError, setQuizError] = useState<string | null>(null)
  const [quizForTaking, setQuizForTaking] = useState<any | null>(null)
  const [quizQuestionsForTaking, setQuizQuestionsForTaking] = useState<any[]>([])
  const [quizToEdit, setQuizToEdit] = useState<any | null>(null)
  const [quizToShowResults, setQuizToShowResults] = useState<any | null>(null)
  const [selectedStudyQuizzes, setSelectedStudyQuizzes] = useState<any[]>([]) // Quizzes for current study
  const [showSelectQuizModal, setShowSelectQuizModal] = useState(false) // Show quiz selection modal
  // create state moved into CreateStudyPanel component

  // Load theme from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('theme') as 'light' | 'dark' | null
      if (saved) {
        setTheme(saved)
        document.documentElement.setAttribute('data-theme', saved)
      }
    } catch {}
  }, [])

  // Refresh evaluation tasks function
  const refreshEvaluationTasks = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluation-tasks/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (res.ok) {
        const tasks = await res.json();
        setEvaluationTasks(tasks);
      }
    } catch (e) {
      console.error('Failed to refresh evaluation tasks:', e);
    }
  };

  // Load evaluation tasks
  useEffect(() => {
    refreshEvaluationTasks();
  }, [])

  // Load all participants
  useEffect(() => {
    const fetchParticipants = async () => {
      try {
        const token = getAuthToken();
        const res = await fetch(`${API}/api/users/participants/`, {
          headers: token ? { 'X-User-Id': token } : {},
        });
        if (res.ok) {
          const participants = await res.json();
          setAllParticipants(participants);
        }
      } catch (e) {
        console.error('Failed to fetch participants:', e);
      }
    };
    fetchParticipants();
  }, [])

  // Load quizzes
  const fetchQuizzes = async () => {
    setQuizLoading(true)
    setQuizError(null)
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/quizzes/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (!res.ok) throw new Error(`Failed to load quizzes (${res.status})`)
      const data = await res.json()
      // Deduplicate quizzes by quiz ID to avoid showing same quiz multiple times if added to multiple studies
      const uniqueQuizzes = Array.from(new Map(data.map((q: any) => [q.id, q])).values()) as Quiz[]
      setQuizzes(uniqueQuizzes)
    } catch (e: any) {
      setQuizError(e.message || 'Failed to load quizzes')
    } finally {
      setQuizLoading(false)
    }
  }

  useEffect(() => {
    fetchQuizzes()
  }, [])

    // Toggle theme
  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light'
    setTheme(newTheme)
    document.documentElement.setAttribute('data-theme', newTheme)
    try {
      localStorage.setItem('theme', newTheme)
    } catch {}
  }

  // Chart data functions
  const getStudyTimelineData = () => {
    const monthlyData: { [key: string]: number } = {}
    
    // Use studies array for dashboard, fallback to projects
    const dataSource = studies.length > 0 ? studies : projects;
    
    dataSource.forEach((study: any) => {
      if (study.created_at) {
        const date = new Date(study.created_at)
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
        monthlyData[monthKey] = (monthlyData[monthKey] || 0) + 1
      }
    })

    // If no data with created_at, show at least current month
    if (Object.keys(monthlyData).length === 0 && dataSource.length > 0) {
      const now = new Date();
      const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      monthlyData[monthKey] = dataSource.length
    }

    return Object.entries(monthlyData)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({
        month: new Date(month + '-01').toLocaleDateString('en-US', { year: 'numeric', month: 'short' }),
        count
      }))
  }

  const getParticipantsPerStudyData = () => {
    // Use studies array for dashboard, fallback to projects
    const dataSource = studies.length > 0 ? studies : projects;
    
    return dataSource.slice(0, 10).map((study: any) => ({
      study: study.title ? (study.title.length > 15 ? study.title.substring(0, 15) + '...' : study.title) : 'Untitled',
      participants: study.total_participants || study.participants_count || 0
    }))
  }
  
  // Load collection artifacts when a collection is selected
  useEffect(() => {
    const loadCollectionArtifacts = async () => {
      if (selectedCollectionId === null) {
        // Show all artifacts when no collection is selected
        setCollectionArtifacts([]);
        return;
      }

      setLoadingCollectionArtifacts(true);
      try {
        const data = await getCollectionArtifacts(selectedCollectionId, {
          page: 1,
          page_size: 1000
        }); // Get all artifacts
        // Map to match the format of allArtifacts
        const mappedArtifacts = data.artifacts.map((artifact: any) => ({
          ...artifact,
          studyTitle: Array.isArray(artifact.studies) && artifact.studies.length > 0
            ? artifact.studies[0].title
            : 'Standalone',
          studyId: Array.isArray(artifact.studies) && artifact.studies.length > 0
            ? artifact.studies[0].id
            : null
        }));
        setCollectionArtifacts(mappedArtifacts);
      } catch (err) {
        console.error('Failed to load collection artifacts:', err);
        setCollectionArtifacts([]);
      } finally {
        setLoadingCollectionArtifacts(false);
      }
    };

    loadCollectionArtifacts();
  }, [selectedCollectionId]);

  // Determine which artifacts to display (avoid flashing empty state while loading)
  const displayArtifacts = selectedCollectionId !== null && !loadingCollectionArtifacts
    ? collectionArtifacts
    : allArtifacts;

  useEffect(() => {
    // Run once on mount: always fetch projects to get latest participant counts
    let mounted = true
    const fetchProjects = async () => {
      setLoading(true)
      try {
        const token = getAuthToken()
        const res = await fetch(`${API}/api/projects/`, {
          headers: token ? { 'X-User-Id': token } : {},
        })
        if (!res.ok) throw new Error(`Failed to load projects (${res.status})`)
        let data = await res.json()
        if (!mounted) return
        // Artifactler varsa her projede dizi olarak ekle
        data = Array.isArray(data) ? data.map(p => ({ ...p, artifacts: Array.isArray(p.artifacts) ? p.artifacts : (p.artifacts ? [p.artifacts] : []) })) : data
        setProjects(data)
        // Always update studies context with fresh data including participant counts
        setStudies(data)
      } catch (e: any) {
        if (!mounted) return
        setError(e.message || 'Failed to load projects')
      } finally {
        if (!mounted) return
        setLoading(false)
      }
    }

    // Always fetch fresh data to ensure participant counts are updated
    fetchProjects()

    return () => { mounted = false }
    // run only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // sidebar accordion state: which section keys are expanded
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ studies: true, account: false, welcome: false, quizzes: false })

  const toggleSection = (key: string) => setExpanded(s => ({ ...s, [key]: !s[key] }))

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node
      const insideMenu = menuRef.current && menuRef.current.contains(target)
      const insideNotif = notifRef.current && notifRef.current.contains(target)
      if (!insideMenu && !insideNotif) {
        setMenuOpen(false)
        setShowNotifications(false)
      }
    }
    document.addEventListener('click', onDoc)
    return () => document.removeEventListener('click', onDoc)
  }, [])

const getAuthToken = () => {
  try { return localStorage.getItem('userId') || '' } catch { return '' }
};

const clearAuth = () => {
  try { localStorage.removeItem('userId') } catch {}
  try { localStorage.removeItem('refreshToken') } catch {}
  try { localStorage.removeItem('userEmail') } catch {}
};

  // Fetch notifications
  const fetchNotifications = async () => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/notifications/`, {
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        const data = await res.json()
        setNotifications(data)
        
        // Fetch unread count
        const countRes = await fetch(`${API}/api/notifications/unread-count/`, {
          headers: token ? { 'X-User-Id': token } : {},
        })
        if (countRes.ok) {
          const countData = await countRes.json()
          setUnreadCount(countData.unread_count)
        }
      }
    } catch (e) {
      console.error('Failed to fetch notifications:', e)
    }
  }

  // Fetch notifications on mount and periodically
  useEffect(() => {
    fetchNotifications()
    const interval = setInterval(fetchNotifications, 30000) // Every 30 seconds
    return () => clearInterval(interval)
  }, [])

  // Close notification panel when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifications(false)
      }
    }
    if (showNotifications) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showNotifications])

  // Fetch tasks when tasks panel is opened
  useEffect(() => {
    if (selectedPanel === 'tasks') {
      fetchMyTasks();
    }
  }, [selectedPanel]);

  const fetchMyTasks = async () => {
    setTasksLoading(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluation-tasks/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });

      if (res.ok) {
        const data = await res.json();
        setMyTasks(data);
      } else {
        console.error('Failed to fetch tasks:', res.status);
        setMyTasks([]);
      }
    } catch (err) {
      console.error('Error fetching tasks:', err);
      setMyTasks([]);
    } finally {
      setTasksLoading(false);
    }
  };

  // Mark notification as read
  const markNotificationRead = async (notificationId: number) => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/notifications/${notificationId}/read/`, {
        method: 'POST',
        headers: token ? { 'X-User-Id': token } : {},
      })
      if (res.ok) {
        // remove the notification locally so it disappears from the UI immediately
        setNotifications(prev => prev.filter((n: any) => n.id !== notificationId))
        // update unread count
        setNotifications(prev => prev)
        // recalc unread count
        setUnreadCount(prev => Math.max(0, prev - 1))
      }
    } catch (e) {
      console.error('Failed to mark notification as read:', e)
    }
  }

  // Helpers for sidebar active styling
  const isActive = (panel: typeof selectedPanel) => selectedPanel === panel
  const subItemStyle = (panel: typeof selectedPanel): React.CSSProperties => ({
    ...sideStyles.subItem,
    ...(isActive(panel) ? { background: 'var(--accent)', color: 'white', borderColor: 'var(--accent)' } : { color: 'var(--text)'}),
  })

  // avoid TypeScript narrowing inside JSX blocks
  const isCreate = selectedPanel === 'create'

  // file handlers moved into CreateStudyPanel

  const fetchStudyQuiz = async (studyId: number) => {
    const token = getAuthToken()
    try {
        // Check if study has any quizzes
        const res = await fetch(`${API}/api/studies/${studyId}/quizzes/`, {
            headers: token ? { 'X-User-Id': token } : {},
        })
        if (res.ok) {
            const data = await res.json()
            // Backend returns {ok: true, quizzes: [...]}
            const quizzes = data.quizzes || []
            return quizzes.length > 0 ? quizzes[0] : null
        }
        return null
    } catch (err) {
        console.error('Failed to check study quizzes:', err)
        return null
    }
}

  const loadTasksForStudy = async (studyId: number) => {
    const token = getAuthToken()
    try {
        // Get the list of tasks for the study
        const res = await fetch(`${API}/api/projects/${studyId}/tasks/`, {
            headers: token ? { 'X-User-Id': token } : {},
        })
        if (!res.ok) {
            throw new Error(`Failed to get tasks (${res.status})`)
        }

        const data = await res.json()
        return data

    } catch (err) {
        console.error('Failed to load tasks:', err)
        // Show error to user
        alert('Failed to load tasks. Please try again.')
        return []
    }
}
// Open a study by id (used when arriving via direct link/query param)
const openStudyById = async (id: number, panel: PanelType = 'study', viewMode: boolean = false) => {
  if (!id) return;
  // First fetch canonical study metadata (unwrap common wrapper shapes) so we preserve status
  let studyMeta: any = studies.find((s: any) => s.id === id) || projectArtifacts.find((p: any) => p.id === id) || null;
  try {
    const token = getAuthToken();
    const sr = await fetch(`${API}/api/studies/${id}/`, {
      headers: token ? { 'X-User-Id': token } : {},
    });
    if (sr.ok) {
      const srData = await sr.json();
      // unwrap common response wrappers
      studyMeta = srData && (srData.study || srData.data || srData.result) ? (srData.study || srData.data || srData.result) : srData;
    }
  } catch (e) {
    console.warn('Could not fetch canonical study metadata:', e);
  }

  // Normalize study metadata fields to what the frontend expects (some APIs return study_status or state)
  const normalizedStudyMeta = studyMeta
    ? { ...(studyMeta as any), status: (studyMeta as any).status || (studyMeta as any).study_status || (studyMeta as any).state }
    : { id };

  // Now load participants, tasks and quiz info; if these fail we'll still have canonical metadata
  const tasks = await loadTasksForStudy(id);
  try {
    const token = getAuthToken();
    const res = await fetch(`${API}/api/studies/${id}/participants/`, {
      headers: token ? { 'X-User-Id': token } : {},
    });
    let participants: any[] = [];
    if (res.ok) participants = await res.json();
    const activeQuiz = await fetchStudyQuiz(id);

    setOpenedStudy({ ...normalizedStudyMeta, participants, hasQuiz: !!activeQuiz, activeQuiz, tasks });
    setStudyViewMode(viewMode);
    setSelectedPanel(panel);
  } catch (e) {
    console.error('Failed to open study by id (participants/quiz/tasks):', e);
    // Use canonical metadata even if participants/tasks failed so we don't accidentally show draft
    setOpenedStudy({ ...normalizedStudyMeta, tasks });
    setStudyViewMode(viewMode);
    setSelectedPanel(panel);
  }
};

// If a studyId is provided via query param, open that study automatically
useEffect(() => {
  const q = router.query?.studyId;
  if (!q) return;
  const id = Array.isArray(q) ? Number(q[0]) : Number(q);
  if (!isNaN(id)) {
    openStudyById(id);
  }
}, [router.query?.studyId]);

// Listen for postMessage from evaluation-result and check localStorage fallback
useEffect(() => {
  const handleMessage = (e: MessageEvent) => {
    try {
      if (e.origin !== window.location.origin) return;
      const d = e.data;
      if (d && d.type === 'open-study' && d.studyId) {
        const id = Number(d.studyId);
        if (!isNaN(id)) openStudyById(id);
      }
    } catch (err) {
      // ignore
    }
  };

  window.addEventListener('message', handleMessage);

  // localStorage fallback: if no query param provided but opener stored the study id
  try {
    const q = router.query?.studyId;
    if (!q && typeof window !== 'undefined') {
      const stored = localStorage.getItem('lastOpenedStudyForEval');
      if (stored) {
        const obj = JSON.parse(stored);
        if (obj && obj.id) {
          const id = Number(obj.id);
          if (!isNaN(id)) {
            openStudyById(id);
            try { localStorage.removeItem('lastOpenedStudyForEval'); } catch (e) {}
          }
        }
      }
    }
  } catch (e) {
    // ignore
  }

  return () => window.removeEventListener('message', handleMessage);
}, [router.query?.studyId]);
  // Load artifacts for a study when opened
  // Study deletion function
  const handleDeleteStudy = async (studyId: number) => {
    if (!confirm('Are you sure you want to delete this study?')) return;
    const token = getAuthToken();
    try {
      const res = await fetch(`${API}/api/projects/${studyId}/`, {
        method: 'DELETE',
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (!res.ok) throw new Error('Deletion failed!');
      // Remove study from all related states
      setProjects(prev => prev.filter(p => p.id !== studyId));
      setStudies(prev => prev.filter((p: any) => p.id !== studyId));
      setProjectArtifacts(prev => prev.filter((p: any) => p.id !== studyId));

      // If currently viewing the deleted study, close it and return to Manage panel
      setOpenedStudy(curr => {
        if (curr && curr.id === studyId) {
          setSelectedPanel('manage')
          return null
        }
        return curr
      })
      addNotification('Study deleted.', 'success');
    } catch (err: any) {
      addNotification('Deletion failed: ' + (err.message || err), 'error');
    }
  };

  // Study panel functions
  const handleInviteParticipant = async () => {
    try {
      if (!openedStudy) {
        alert('Please open a study first.');
        return;
      }
      const email = (window.prompt('Enter participant email:') || '').trim().toLowerCase();
      if (!email) return; // cancelled or empty
      // Basic validation
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        alert('Please enter a valid email address.');
        return;
      }

      const token = getAuthToken();
      const res = await fetch(`${API}/api/projects/${openedStudy.id}/invite/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({ email }),
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({} as any));
        throw new Error(d.detail || `Invite failed (${res.status})`);
      }
      const data = await res.json();

      // Do not auto-add participant to the study UI here. Invitations are pending until accepted by the user.

      addNotification('Invitation sent.', 'success');
    } catch (e: any) {
      addNotification(e.message || 'Invite failed', 'error');
    }
  };

  // Respond to PM invitation (only from notifications)
  const respondToPMInvitation = async (invitationId: number, action: 'accept' | 'reject') => {
    try {
      const token = getAuthToken()
      const res = await fetch(`${API}/api/researcher/pm-invitations/${invitationId}/respond/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({ action }),
      })
      if (res.ok) {
        addNotification(`Invitation ${action}ed successfully`, 'success')
        fetchNotifications() // Refresh notifications to update badge
      } else {
        const errData = await res.json().catch(() => ({}))
        addNotification(errData.detail || `Failed to ${action} invitation`, 'error')
      }
    } catch (e) {
      console.error(e)
      addNotification(`Error ${action}ing invitation`, 'error')
    }
  }

  const handleDeleteArtifact = async (artifactId: number | string) => {
    if (!confirm('Are you sure you want to delete this artifact?')) return;
    const token = getAuthToken();
    try {
      const res = await fetch(`${API}/api/artifacts/${artifactId}/`, {
        method: 'DELETE',
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (!res.ok) {
        if (res.status === 403) {
          const errorData = await res.json().catch(() => ({ detail: 'Artifact cannot be deleted' }));
          addNotification(errorData.detail || 'Artifact cannot be deleted', 'error');
          return;
        }
        throw new Error('Deletion failed!');
      }
      
      // Remove artifact from state
      if (openedStudy) {
        const updatedStudy = {
          ...openedStudy,
          artifacts: openedStudy.artifacts.filter((a: any) => a.id !== artifactId)
        };
        setOpenedStudy(updatedStudy);
        
        // Update projectArtifacts as well
        setProjectArtifacts(prev => prev.map(p => 
          p.id === openedStudy.id ? updatedStudy : p
        ));
      }
      
      addNotification('Artifact deleted successfully.', 'success');
    } catch (err: any) {
      addNotification('Deletion failed: ' + (err.message || err), 'error');
    }
  };

  const handleDeleteQuiz = async (quizId: number) => {
    if (!confirm('Are you sure you want to delete this quiz?')) return;
    const token = getAuthToken();
    try {
      const res = await fetch(`${API}/api/quizzes/${quizId}/`, {
        method: 'DELETE',
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (!res.ok) throw new Error('Deletion failed!');
      
      // Remove quiz from state
      setQuizzes(prev => prev.filter(q => q.id !== quizId));
      
      alert('Quiz deleted.');
    } catch (err: any) {
      addNotification('Deletion failed: ' + (err.message || err), 'error');
    }
  };

  const handleRemoveFromCollection = async () => {
    if (!selectedCollectionId || selectedArtifactIds.length === 0) return;

    if (!confirm(`Remove ${selectedArtifactIds.length} artifact(s) from this collection? (They will remain in "My Artifacts")`)) {
      return;
    }

    const token = getAuthToken();
    try {
      const res = await fetch(`${API}/api/collections/${selectedCollectionId}/artifacts`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token
        },
        body: JSON.stringify({ artifact_ids: selectedArtifactIds })
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({ detail: 'Failed to remove artifacts' }));
        throw new Error(error.detail || `HTTP ${res.status}`);
      }

      // Reload collection artifacts
      const data = await getCollectionArtifacts(selectedCollectionId, {
        page: 1,
        page_size: 1000
      });
      const mappedArtifacts = data.artifacts.map((artifact: any) => ({
        ...artifact,
        studyTitle: Array.isArray(artifact.studies) && artifact.studies.length > 0
          ? artifact.studies[0].title
          : 'Standalone',
        studyId: Array.isArray(artifact.studies) && artifact.studies.length > 0
          ? artifact.studies[0].id
          : null
      }));
      setCollectionArtifacts(mappedArtifacts);

      // Clear selection
      setSelectedArtifactIds([]);

      // Refresh collections sidebar to update counts
      setCollectionsRefreshKey(prev => prev + 1);

      addNotification(`Removed ${selectedArtifactIds.length} artifact(s) from collection`, 'success');
    } catch (err: any) {
      addNotification('Failed to remove artifacts: ' + err.message, 'error');
    }
  };

  const handleBulkDeleteArtifacts = async () => {
    if (selectedArtifactIds.length === 0) return;

    const token = getAuthToken();
    try {
      const res = await fetch(`${API}/api/artifacts/bulk-delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token
        },
        body: JSON.stringify({ artifact_ids: selectedArtifactIds })
      });

      if (!res.ok) {
        if (res.status === 403) {
          const error = await res.json().catch(() => ({ detail: 'Some artifacts cannot be deleted' }));
          addNotification(error.detail || 'Some artifacts cannot be deleted', 'info');
          return;
        }
        const error = await res.json().catch(() => ({ detail: 'Failed to delete artifacts' }));
        throw new Error(error.detail || `HTTP ${res.status}`);
      }

      // Update allArtifacts state
      setAllArtifacts(prev => prev.filter(a => !selectedArtifactIds.includes(a.id)));

      // If viewing a collection, also update collectionArtifacts
      if (selectedCollectionId !== null) {
        setCollectionArtifacts(prev => prev.filter(a => !selectedArtifactIds.includes(a.id)));
      }

      // Clear selection
      setSelectedArtifactIds([]);

      // Refresh global artifacts context
      await refreshArtifacts();

      // Refresh collections sidebar to update counts
      setCollectionsRefreshKey(prev => prev + 1);

      addNotification(`Deleted ${selectedArtifactIds.length} artifact(s) permanently`, 'success');
    } catch (err: any) {
      addNotification('Failed to delete artifacts: ' + err.message, 'error');
    }
  };

  /*const handleDeleteQuiz = async (quizId: number) => {
    if (!confirm('Are you sure you want to delete this quiz?')) return;
    const token = getAuthToken();
    try {
      const res = await fetch(`${API}/api/quizzes/${quizId}/`, {
        method: 'DELETE',
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (!res.ok) throw new Error('Deletion failed!');
      
      // Remove quiz from state
      setQuizzes(prev => prev.filter(q => q.id !== quizId));
      
      alert('Quiz deleted.');
    } catch (err: any) {
      alert('Deletion failed: ' + (err.message || err));
    }
  };*/

  const handlePreviewArtifact = async (artifact: any) => {
    setPreviewLoading(true);
    setPreviewArtifact(artifact);
    setArtifactPreviewContent(null);

    try {
      const token = getAuthToken();
      // Fetch preview once and handle based on Content-Type. Some artifacts are converted to PDF server-side.
      const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
        headers: token ? { 'X-User-Id': token } : {},
      });

      if (!res.ok) throw new Error(`Failed to load preview (${res.status})`);

      const contentType = (res.headers.get('Content-Type') || '').toLowerCase();

      if (artifact.generation_method === 'ai_generated' && contentType.startsWith('text')) {
        const text = await res.text();
        setArtifactPreviewContent(text);
        setPreviewLoading(false);
        return;
      }

      if (contentType.includes('pdf')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setArtifactPreviewContent(blobUrl);
        setPreviewLoading(false);
        return;
      }

      if (contentType.startsWith('image/')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setArtifactPreviewContent(blobUrl);
        setPreviewLoading(false);
        return;
      }

      // Otherwise, try text
      try {
        const text = await res.text();
        setArtifactPreviewContent(text);
        setPreviewLoading(false);
        return;
      } catch (e) {
        setArtifactPreviewContent('UNSUPPORTED');
        setPreviewLoading(false);
        return;
      }
    } catch (err: any) {
      console.error('Preview error:', err);
      setPreviewLoading(false);
      alert('Error loading preview: ' + (err.message || err));
      setPreviewArtifact(null);
      setArtifactPreviewContent(null);
    }
  };

  const handleDownloadArtifact = async (artifact: any) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/artifacts/${artifact.id}/download`, {
        headers: token ? { 'X-User-Id': token } : {},
      });

      if (!res.ok) throw new Error('Download failed');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${artifact.title || `artifact_${artifact.id}`}.zip`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      alert('Download failed: ' + (err.message || err));
    }
  };

  const refreshAllArtifacts = async () => {
    try {
      const token = getAuthToken();

      // Refresh study-based artifacts
      const resProjects = await fetch(`${API}/api/projects/artifacts/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (resProjects.ok) {
        const projectData = await resProjects.json();
        if (projectData && Array.isArray(projectData.studies)) {
          setProjectArtifacts(projectData.studies);
        }
      }

      // Refresh ALL artifacts (including standalone ones)
      const resAllArtifacts = await fetch(`${API}/api/artifacts/all/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (resAllArtifacts.ok) {
        const allArtifactsData = await resAllArtifacts.json();
        if (allArtifactsData && Array.isArray(allArtifactsData.artifacts)) {
          const mappedArtifacts = allArtifactsData.artifacts.map((artifact: any) => ({
            ...artifact,
            studyTitle: Array.isArray(artifact.studies) && artifact.studies.length > 0
              ? artifact.studies[0].title
              : 'Standalone',
            studyId: Array.isArray(artifact.studies) && artifact.studies.length > 0
              ? artifact.studies[0].id
              : null
          }));
          setAllArtifacts(mappedArtifacts);
        }
      }
    } catch (e) {
      console.error('Failed to refresh artifacts:', e);
    }
  };

  // Refresh studies list
  const refreshStudies = async () => {
    try {
      const token = getAuthToken();
      const resProjects = await fetch(`${API}/api/projects/artifacts/`, {
        headers: token ? { 'X-User-Id': token } : {},
      });
      if (resProjects.ok) {
        const projectData = await resProjects.json();
        if (projectData && Array.isArray(projectData.studies)) {
          setProjectArtifacts(projectData.studies);
        }
      }
    } catch (e) {
      console.error('Failed to refresh studies:', e);
    }
  };

  const handleArtifactUploaded = async (artifact: any) => {
    await refreshAllArtifacts();
    addNotification('Artifact uploaded successfully!', 'success');
  };

  const handleArtifactUpdated = async (artifact: any) => {
    await refreshAllArtifacts();
    addNotification('Artifact updated successfully!', 'success');
  };

  // Evaluation task handlers
  const handleCreateEvaluationTask = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluation-tasks/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token,
        },
        body: JSON.stringify(taskForm),
      });

      if (res.ok) {
        const newTask = await res.json();
        setEvaluationTasks(prev => [...prev, newTask]);
        setShowCreateTaskModal(false);
        setTaskForm({
          title: '',
          description: '',
          taskType: 'side-by-side',
          comparisonMode: 'readability',
          customCriteria: [],
          maxArtifacts: 2,
          blinded: false,
          ratingScale: '1-5',
          ratingQuestions: [],
          timeLimit: 0,
          instructions: '',
          study_id: null
        });
        // If task was added to a study, reload tasks for that study
        if (taskForm.study_id) {
          const updatedTasks = await loadTasksForStudy(taskForm.study_id);
          if (openedStudy && openedStudy.id === taskForm.study_id) {
            setOpenedStudy((prev: any) => ({ ...prev, tasks: updatedTasks }));
          }
        }
        addNotification('Evaluation task created successfully!', 'success');
      } else {
        const error = await res.json();
        addNotification(`Failed to create task: ${error.detail || 'Unknown error'}`, 'error');
      }
    } catch (err: any) {
      addNotification(`Error creating task: ${err.message}`, 'error');
    }
  };

  const handleUpdateEvaluationTask = async () => {
    if (!editingTask) return;

    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluation-tasks/${editingTask.id}/`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token,
        },
        body: JSON.stringify(taskForm),
      });

      if (res.ok) {
        const updatedTask = await res.json();
        setEvaluationTasks(prev => prev.map(t => t.id === editingTask.id ? updatedTask : t));
        setEditingTask(null);
        setTaskForm({
          title: '',
          description: '',
          taskType: 'side-by-side',
          comparisonMode: 'readability',
          customCriteria: [],
          maxArtifacts: 2,
          blinded: false,
          ratingScale: '1-5',
          ratingQuestions: [],
          timeLimit: 0,
          instructions: '',
          study_id: null
        });
        alert('Evaluation task updated successfully!');
      } else {
        const error = await res.json();
        alert(`Failed to update task: ${error.detail || 'Unknown error'}`);
      }
    } catch (err: any) {
      alert(`Error updating task: ${err.message}`);
    }
  };

  const handleDeleteEvaluationTask = async (taskId: number) => {
    if (!confirm('Are you sure you want to delete this evaluation task?')) return;

    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/evaluation-tasks/${taskId}/`, {
        method: 'DELETE',
        headers: token ? { 'X-User-Id': token } : {},
      });

      if (res.ok) {
        setEvaluationTasks(prev => prev.filter(t => t.id !== taskId));
        alert('Evaluation task deleted successfully!');
      } else {
        alert('Failed to delete evaluation task');
      }
    } catch (err: any) {
      alert(`Error deleting task: ${err.message}`);
    }
  };

  const handleAddTaskToStudy = (task: any) => {
    setTaskToAddToStudy(task);
    setShowAddToStudyModal(true);
  };

  const handleAddQuizToStudy = async (quizId: number) => {
    if (!openedStudy) {
      alert('No study selected');
      return;
    }

    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${openedStudy.id}/add-quiz/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Id': token,
          },
          body: JSON.stringify({
            quiz_id: quizId
          }),
        });

      if (res.ok) {
        alert(`Successfully added quiz to the study!`);
        // Refresh study data
        if (openedStudy) {
          // Reload study tasks and quizzes
          loadTasksForStudy(openedStudy.id);
          // Update hasQuiz status
          const activeQuiz = await fetchStudyQuiz(openedStudy.id);
          setOpenedStudy((prev: any) => ({ ...prev, hasQuiz: true, activeQuiz }));
        }
      } else {
        alert(`Failed to add quiz. Please try again.`);
      }
    } catch (err: any) {
      alert(`Error adding quiz to study: ${err.message}`);
    }
  };

  const confirmAddTaskToStudy = async () => {
    if (!selectedStudyForTask || !taskToAddToStudy) {
      alert('Please select a study');
      return;
    }

    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${selectedStudyForTask}/add-task/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token,
        },
        body: JSON.stringify({
          task_id: taskToAddToStudy.id
        }),
      });

      if (res.ok) {
        alert('Task added to study successfully!');
        // Refresh tasks for the study
        loadTasksForStudy(selectedStudyForTask);
        // Close modal
        setShowAddToStudyModal(false);
        setTaskToAddToStudy(null);
        setSelectedStudyForTask(null);
      } else {
        const error = await res.json();
        alert(`Failed to add task: ${error.detail || 'Unknown error'}`);
      }
    } catch (err: any) {
      alert(`Error adding task to study: ${err.message}`);
    }
  };

  const handleInviteParticipants = (study: any) => {
    setStudyToInvite(study);
    setShowInviteModal(true);
    setSelectedParticipants([]);
    setParticipantSearch('');
  };

  const confirmInviteParticipants = async () => {
    if (!studyToInvite || selectedParticipants.length === 0) {
      alert('Please select at least one participant');
      return;
    }

    // Get emails of selected participants
    const emailList = allParticipants
      .filter(p => selectedParticipants.includes(p.id))
      .map(p => p.email);

    try {
      const token = getAuthToken();
      const res = await fetch(`${API}/api/studies/${studyToInvite.id}/invite/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token,
        },
        body: JSON.stringify({
          participant_emails: emailList
        }),
      });

      if (res.ok) {
        const result = await res.json();
        let message = `Successfully invited ${result.invited_count} participant(s)!`;
        
        if (result.already_invited.length > 0) {
          message += `\n\nAlready invited: ${result.already_invited.join(', ')}`;
        }
        
        if (result.not_found.length > 0) {
          message += `\n\nNot found: ${result.not_found.join(', ')}`;
        }
        
        alert(message);
        setShowInviteModal(false);
        setStudyToInvite(null);
        setSelectedParticipants([]);
        setParticipantSearch('');
      } else {
        const error = await res.json();
        alert(`Failed to invite participants: ${error.detail || 'Unknown error'}`);
      }
    } catch (err: any) {
      alert(`Error inviting participants: ${err.message}`);
    }
  };

  const handleEditTask = (task: any) => {
    setEditingTask(task);
    setTaskForm({
      title: task.title || '',
      description: task.description || '',
      taskType: task.task_type || 'side-by-side',
      comparisonMode: task.comparison_mode || 'readability',
      customCriteria: task.custom_criteria || [],
      maxArtifacts: task.max_artifacts || 2,
      blinded: task.blinded || false,
      ratingScale: task.rating_scale || '1-5',
      ratingQuestions: task.rating_questions || [],
      timeLimit: task.time_limit || 0,
      instructions: task.instructions || '',
      study_id: task.study_id || null
    });
  };

  // Quiz handlers
  const handleCreateQuiz = () => {
    if (!openedStudy) {
      alert('Please open a study first.');
      return;
    }
    setSelectedQuizIdForStudy(null);
    setShowQuizSelectionModal(true);
  };

  const handleQuizCreated = (quizData: { title: string; description: string; passing_threshold?: number; time_limit_minutes?: number }) => {
    setCurrentQuiz(quizData);
    setQuizQuestions([]);
    setSelectedPanel('quizBuilder');
  };

  const handleQuizCreatedWithAI = async (quizData: { title: string; description: string; passing_threshold?: number; time_limit_minutes?: number }) => {
    try {
      // Set quiz data
      setCurrentQuiz(quizData);
      
      // Generate AI questions
      const aiQuestions = await generateAIQuestions(quizData);
      setQuizQuestions(aiQuestions);
      
      // Navigate to quiz builder with pre-filled questions
      setSelectedPanel('quizBuilder');
    } catch (err: any) {
      alert('Failed to generate AI quiz: ' + (err.message || err));
    }
  };

  const generateAIQuestions = async (quizData: { title: string; description: string }) => {
    try {
      const token = getAuthToken();
      
      // Call AI endpoint to generate quiz questions
      const response = await fetch(`${API}/api/ai/generate-quiz/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          description: `Quiz Title: ${quizData.title}\n\nDescription: ${quizData.description}`,
          question_count: 10
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: 'Failed to generate quiz' }));
        console.error('Backend error response:', errorData);
        throw new Error(errorData.detail || `AI generation failed (${response.status})`);
      }

      const data = await response.json();
      console.log('AI response data:', data);
      
      if (!data.ok || !data.quiz || !Array.isArray(data.quiz)) {
        console.error('Invalid AI response structure:', data);
        throw new Error('Invalid response from AI');
      }

      // Transform AI response to match frontend question format
      const transformedQuestions = data.quiz.map((q: any, index: number) => {
        const baseQuestion = {
          id: `q-${Date.now()}-${index}`,
          question: q.question || '',
        };

        if (q.type === 'multiple_choice') {
          return {
            ...baseQuestion,
            type: 'multiple-choice' as const,
            options: q.options || [],
            correctAnswer: q.correct_index ?? 0
          };
        } else if (q.type === 'true_false') {
          return {
            ...baseQuestion,
            type: 'true-false' as const,
            correctAnswer: q.answer === true ? 'true' : 'false'
          };
        } else if (q.type === 'open_ended') {
          return {
            ...baseQuestion,
            type: 'open-ended' as const,
            correctAnswer: q.answer || ''
          };
        } else {
          // Fallback for unknown types
          return {
            ...baseQuestion,
            type: 'open-ended' as const,
            correctAnswer: q.answer || ''
          };
        }
      });

      return transformedQuestions;

    } catch (error: any) {
      console.error('AI generation error:', error);
      throw new Error(error.message || 'Failed to generate AI questions');
    }
    try {
      const token = getAuthToken();
      
      // Call AI endpoint to generate quiz questions
      const response = await fetch(`${API}/api/ai/generate-quiz/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({
          description: `Quiz Title: ${quizData.title}\n\nDescription: ${quizData.description}`,
          question_count: 10
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: 'Failed to generate quiz' }));
        console.error('Backend error response:', errorData);
        throw new Error(errorData.detail || `AI generation failed (${response.status})`);
      }

      const data = await response.json();
      console.log('AI response data:', data);
      
      if (!data.ok || !data.quiz || !Array.isArray(data.quiz)) {
        console.error('Invalid AI response structure:', data);
        throw new Error('Invalid response from AI');
      }

      // Transform AI response to match frontend question format
      const transformedQuestions = data.quiz.map((q: any, index: number) => {
        const baseQuestion = {
          id: `q-${Date.now()}-${index}`,
          question: q.question || '',
        };

        if (q.type === 'multiple_choice') {
          return {
            ...baseQuestion,
            type: 'multiple-choice' as const,
            options: q.options || [],
            correctAnswer: q.correct_index ?? 0
          };
        } else if (q.type === 'true_false') {
          return {
            ...baseQuestion,
            type: 'true-false' as const,
            correctAnswer: q.answer === true ? 'true' : 'false'
          };
        } else if (q.type === 'open_ended') {
          return {
            ...baseQuestion,
            type: 'open-ended' as const,
          };
        } else {
          // Fallback for unknown types
          return {
            ...baseQuestion,
            type: 'open-ended' as const,
          };
        }
      });

      return transformedQuestions;

    } catch (error: any) {
      console.error('AI generation error:', error);
      throw new Error(error.message || 'Failed to generate AI questions');
    }
  };

  const handleSaveQuiz = async (questions: any[]) => {
    try {
      if (!currentQuiz) {
        alert('Invalid quiz data');
        return;
      }

      const token = getAuthToken();
      const quizPayload = {
        study_id: openedStudy?.id,
        title: currentQuiz.title,
        description: currentQuiz.description,
        passing_threshold: currentQuiz.passing_threshold,
        time_limit_minutes: currentQuiz.time_limit_minutes,
        questions: questions
      };

      const res = await fetch(`${API}/api/quizzes/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': token,
        },
        body: JSON.stringify(quizPayload),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.detail || 'Failed to save quiz');
      }

      const savedQuiz = await res.json();
      alert('Quiz created successfully!');

      // Refresh quizzes list
      await fetchQuizzes();

      // Add study to quiz if study_id provided
      if (openedStudy?.id && savedQuiz.id) {
        try {
          await fetch(`${API}/api/studies/${openedStudy.id}/add-quizzes/`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-User-Id': token,
            },
            body: JSON.stringify({ quiz_ids: [savedQuiz.id] }),
          });
        } catch (e) {
          console.error('Failed to add quiz to study:', e);
        }
      }

      setCurrentQuiz(null);
      setQuizQuestions([]);
      setSelectedPanel(openedStudy ? 'study' : 'quizzes');
    } catch (err: any) {
      alert('Failed to save quiz: ' + (err.message || err));
    }
  };

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: 'var(--bg)' }}>
      <Head>
        <title>Evalify - Researcher Home</title>
      </Head>

      <header style={headerStyles.root}>
        <div style={{ ...headerStyles.left, cursor: 'pointer' }} onClick={() => router.push('/researcher/home')}> 
            <Image src={logo} alt="Evalify" width={90} height={45} />
          <div style={{ marginLeft: 12 }}>
          </div>
        </div>
        <div style={headerStyles.right}>
          <button
            onClick={toggleTheme}
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              background: theme === 'light' ? 'var(--menu-bg)' : 'var(--panel-bg)',
              color: 'var(--text)',
              cursor: 'pointer',
              marginRight: 12,
              transition: 'all 0.3s ease',
              transform: 'scale(1)',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'scale(1.05)';
              e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,0,0,0.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'scale(1)';
              e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.1)';
            }}
            onMouseDown={(e) => {
              e.currentTarget.style.transform = 'scale(0.95)';
            }}
            onMouseUp={(e) => {
              e.currentTarget.style.transform = 'scale(1.05)';
            }}
            aria-label="Toggle theme"
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            <span style={{
              fontSize: 18,
              display: 'inline-block',
              transition: 'transform 0.3s ease',
              transform: theme === 'light' ? 'rotate(0deg)' : 'rotate(180deg)',
            }}>
              {theme === 'light' ? '🌙' : '☀️'}
            </span>
          </button>
          <div style={{ position: 'relative' }} ref={notifRef}>
            <button
              style={{
                ...headerStyles.iconBtn,
                position: 'relative',
              }}
              onClick={(e) => { e.stopPropagation(); setShowNotifications(s => !s) }}
              aria-label="Notifications"
            >
              🔔
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: -4,
                  right: -4,
                  background: 'var(--danger)',
                  color: 'white',
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: 10,
                  minWidth: 18,
                  height: 18,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            {showNotifications && (
              <div style={notificationStyles.panel} role="dialog" aria-label="Notifications">
                <div style={notificationStyles.header}>
                  <span>Notifications</span>
                  {unreadCount > 0 && (
                    <span style={{
                      background: 'var(--danger)',
                      color: 'white',
                      fontSize: 11,
                      padding: '3px 8px',
                      borderRadius: 12,
                      fontWeight: 700
                    }}>
                      {unreadCount}
                    </span>
                  )}
                </div>
                <div style={notificationStyles.body}>
                  {notifications.length === 0 ? (
                    <div style={{ color: 'var(--muted)', textAlign: 'center', padding: 20 }}>
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((notif: any) => (
                      <div
                        key={notif.id}
                        style={{
                          padding: 12,
                          borderBottom: '1px solid var(--border)',
                          background: notif.is_read ? 'transparent' : 'rgba(59, 130, 246, 0.05)',
                          cursor: 'pointer',
                        }}
                        onClick={() => {
                          markNotificationRead(notif.id)
                        }}
                      >
                        <div style={{ 
                          fontWeight: notif.is_read ? 400 : 600, 
                          fontSize: 14,
                          marginBottom: 4,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          color: 'var(--text)'
                        }}>
                          {!notif.is_read && (
                            <span style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: 'var(--primary)',
                              display: 'inline-block'
                            }} />
                          )}
                          {notif.title}
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 6 }}>
                          {notif.message}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                          {new Date(notif.created_at).toLocaleString()}
                        </div>
                        {notif.type === 'pm_invitation' && !notif.is_read && notif.metadata?.invitation_id && (
                          <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                respondToPMInvitation(notif.metadata.invitation_id, 'accept')
                                markNotificationRead(notif.id)
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: 6,
                                background: 'var(--primary)',
                                color: 'white',
                                border: 'none',
                                cursor: 'pointer',
                                fontSize: 12,
                                fontWeight: 600
                              }}
                            >
                              ✓ Accept
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                respondToPMInvitation(notif.metadata.invitation_id, 'reject')
                                markNotificationRead(notif.id)
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: 6,
                                background: 'var(--danger)',
                                color: 'white',
                                border: 'none',
                                cursor: 'pointer',
                                fontSize: 12,
                                fontWeight: 600
                              }}
                            >
                              ✕ Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main style={mainStyles.container}>
        <aside style={mainStyles.sidebar}>
          <nav style={sideStyles.navCard}>
            {/* Header with gradient */}
            <div style={{ 
              fontWeight: 700, 
              marginBottom: 20,
              fontSize: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              paddingBottom: 16,
              borderBottom: '1px solid var(--border)',
            }}>
              <span style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
              }}>📋</span>
              <span>Menu</span>
              <InfoButton
                title="Researcher Navigation"
                content={
                  <div>
                    <p style={{ marginTop: 0 }}><strong>Dashboard:</strong> View your study analytics and overview.</p>
                    <p><strong>Artifacts:</strong> Manage code artifacts, collections, and annotations for your studies.</p>
                    <p><strong>My Quizzes:</strong> Create and manage quizzes for participant background assessment.</p>
                    <p><strong>My Studies:</strong> Create, configure, and manage your research studies.</p>
                    <p><strong>Tasks:</strong> Create and manage evaluation tasks for participants.</p>
                    <p style={{ marginBottom: 0 }}><strong>Profile:</strong> Update your personal information and preferences.</p>
                  </div>
                }
                position="right"
              />
            </div>

            {/* Dashboard - Main analytics and overview */}
            <div>
              <div
                style={{
                  ...sideStyles.sectionTitle,
                  ...(isActive('welcome') ? { 
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary) 100%)', 
                    color: 'white',
                    boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)',
                  } : {}),
                }}
                onClick={() => { toggleSection('welcome'); setSelectedPanel('welcome') }}
                onMouseEnter={(e) => { if (!isActive('welcome')) e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                onMouseLeave={(e) => { if (!isActive('welcome')) e.currentTarget.style.background = 'var(--bg)'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>📊</span>
                  <span>Dashboard</span>
                </span>
                <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['welcome'] ? '▼' : '▶'}</span>
              </div>
            </div>

            <div style={{ height: 10 }} />

            {/* Artifacts section */}
            <div>
              <div
                style={{
                  ...sideStyles.sectionTitle,
                  ...(isActive('artifacts') ? { 
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary) 100%)', 
                    color: 'white',
                    boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)',
                  } : {}),
                }}
                onClick={() => { toggleSection('artifacts'); setSelectedPanel('artifacts') }}
                onMouseEnter={(e) => { if (!isActive('artifacts')) e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                onMouseLeave={(e) => { if (!isActive('artifacts')) e.currentTarget.style.background = 'var(--bg)'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>📁</span>
                  <span>Artifacts</span>
                </span>
                <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['artifacts'] ? '▼' : '▶'}</span>
              </div>
            </div>

            <div style={{ height: 10 }} />

            {/* My Quizzes section */}
            <div>
              <div
                style={{
                  ...sideStyles.sectionTitle,
                  ...(isActive('quizzes') ? { 
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary) 100%)', 
                    color: 'white',
                    boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)',
                  } : {}),
                }}
                onClick={() => { toggleSection('quizzes'); setSelectedPanel('quizzes') }}
                onMouseEnter={(e) => { if (!isActive('quizzes')) e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                onMouseLeave={(e) => { if (!isActive('quizzes')) e.currentTarget.style.background = 'var(--bg)'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>📝</span>
                  <span>My Quizzes</span>
                </span>
                <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['quizzes'] ? '▼' : '▶'}</span>
              </div>
            </div>

            <div style={{ height: 10 }} />

            {/* My Tasks section */}
            <div>
              <div
                style={{
                  ...sideStyles.sectionTitle,
                  ...(isActive('tasks') ? { 
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary) 100%)', 
                    color: 'white',
                    boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)',
                  } : {}),
                }}
                onClick={() => { toggleSection('tasks'); setSelectedPanel('tasks') }}
                onMouseEnter={(e) => { if (!isActive('tasks')) e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                onMouseLeave={(e) => { if (!isActive('tasks')) e.currentTarget.style.background = 'var(--bg)'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>✅</span>
                  <span>My Tasks</span>
                </span>
                <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['tasks'] ? '▼' : '▶'}</span>
              </div>
            </div>

            <div style={{ height: 10 }} />

            {/* Template Lab - Task template builder */}
            <div>
              <div
                style={{
                  ...sideStyles.sectionTitle,
                  cursor: 'pointer',
                }}
                onClick={() => router.push('/researcher/template-lab')}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(139, 92, 246, 0.1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg)'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>🧪</span>
                  <span>Template Lab</span>
                </span>
                <span style={{ 
                  fontSize: 9, 
                  background: 'linear-gradient(135deg, var(--purple), var(--purple-dark))', 
                  color: 'white', 
                  padding: '2px 6px', 
                  borderRadius: 4,
                  fontWeight: 600,
                }}>NEW</span>
              </div>
            </div>

            <div style={{ height: 10 }} />

            {/* Studies accordion */}
            <div>
              <div 
                style={{
                  ...sideStyles.sectionTitle,
                  ...(expanded['studies'] ? { 
                    background: 'rgba(59, 130, 246, 0.08)',
                    borderColor: 'rgba(59, 130, 246, 0.2)',
                  } : {}),
                }} 
                onClick={() => toggleSection('studies')}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = expanded['studies'] ? 'rgba(59, 130, 246, 0.08)' : 'var(--bg)'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>📚</span>
                  <span>Studies</span>
                </span>
                <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['studies'] ? '▼' : '▶'}</span>
              </div>
              {expanded['studies'] && (
                <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(59, 130, 246, 0.3)', paddingLeft: 12 }}>
                  <button onClick={() => setSelectedPanel('create')} style={{...subItemStyle('create'), display: 'flex', alignItems: 'center', gap: 8}}>
                    <span>➕</span> Create Study
                  </button>
                  <button onClick={() => setSelectedPanel('manage')} style={{...subItemStyle('manage'), display: 'flex', alignItems: 'center', gap: 8}}>
                    <span>⚙️</span> Manage Study
                  </button>
                  <button onClick={() => setSelectedPanel('configure')} style={{...subItemStyle('configure'), display: 'flex', alignItems: 'center', gap: 8}}>
                    <span>🔧</span> Configure Tasks
                  </button>
                  <button onClick={() => setSelectedPanel('studyResults')} style={{...subItemStyle('studyResults'), display: 'flex', alignItems: 'center', gap: 8}}>
                    <span>📈</span> Study Results
                  </button>
                </div>
              )}
            </div>

            <div style={{ height: 10 }} />

            {/* Account accordion */}
            <div>
              <div 
                style={{
                  ...sideStyles.sectionTitle,
                  ...(expanded['account'] ? { 
                    background: 'rgba(59, 130, 246, 0.08)',
                    borderColor: 'rgba(59, 130, 246, 0.2)',
                  } : {}),
                }} 
                onClick={() => toggleSection('account')}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = expanded['account'] ? 'rgba(59, 130, 246, 0.08)' : 'var(--bg)'; }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>👤</span>
                  <span>Account</span>
                </span>
                <span style={{ fontSize: 10, opacity: 0.7 }}>{expanded['account'] ? '▼' : '▶'}</span>
              </div>
              {expanded['account'] && (
                <div style={{ marginTop: 8, marginLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: '2px solid rgba(59, 130, 246, 0.3)', paddingLeft: 12 }}>
                  <button onClick={() => setSelectedPanel('profile')} style={{...subItemStyle('profile'), display: 'flex', alignItems: 'center', gap: 8}}>
                    <span>✏️</span> Update profile
                  </button>
                  <button onClick={() => { clearAuth(); clearUser(); router.push('/?logged_out=1') }} style={{ 
                    ...sideStyles.subItem, 
                    background: 'linear-gradient(135deg, var(--danger) 0%, var(--danger) 100%)', 
                    color: 'white', 
                    border: 'none',
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: 8,
                    boxShadow: '0 2px 8px rgba(239, 68, 68, 0.3)',
                  }}>
                    <span>🚪</span> Logout
                  </button>
                </div>
              )}
            </div>

            {/* Your Projects Section */}
            <div style={{ 
              marginTop: 24, 
              paddingTop: 20, 
              borderTop: '1px solid var(--border)',
            }}>
              <div style={{ 
                fontWeight: 600, 
                fontSize: 14,
                marginBottom: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--text)',
              }}>
                <span>🗂️</span>
                <span>Your Projects</span>
                <span style={{
                  fontSize: 11,
                  padding: '2px 8px',
                  borderRadius: 10,
                  background: 'rgba(59, 130, 246, 0.1)',
                  color: 'var(--primary)',
                  fontWeight: 500,
                }}>{projects.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {projects.slice(0, 8).map((r: any) => (
                  <div 
                    key={r.id} 
                    style={{ 
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--bg)',
                      fontSize: 13,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg)'; }}
                  >
                    <span style={{ fontSize: 10, color: 'var(--primary)' }}>●</span>
                    {r.title}
                  </div>
                ))}
                {projects.length === 0 && (
                  <div style={{ 
                    color: 'var(--muted)', 
                    fontSize: 13,
                    padding: '12px',
                    textAlign: 'center',
                    background: 'var(--bg)',
                    borderRadius: 8,
                  }}>
                    No projects yet
                  </div>
                )}
              </div>
            </div>
          </nav>
        </aside>

        <section style={mainStyles.content}>
          {/* Panel area: left-side small menu is the aside; this content shows the selected panel */}
          <div style={contentStyles.headerRow}>
            <h2 style={{ margin: 0 }}>
              {selectedPanel === 'projects' ? 'Projects'
                : selectedPanel === 'create' ? 'Create Study'
                : selectedPanel === 'manage' ? 'Manage Study'
                : selectedPanel === 'configure' ? 'Configure Artifact Evaluation Tasks'
                : selectedPanel === 'artifacts' ? 'Artifact Library'
                : selectedPanel === 'tasks' ? 'My Tasks'
                : selectedPanel === 'quizzes' ? 'My Quizzes'
                : selectedPanel === 'studyResults' ? 'Study Results'
                : selectedPanel === 'study' ? 'Study Details'
                : selectedPanel === 'createQuiz' ? 'Create Quiz'
                : selectedPanel === 'quizBuilder' ? 'Quiz Builder'
                : selectedPanel === 'quizTaking' ? 'Take Quiz'
                : selectedPanel === 'viewParticipants' ? 'Participants'
                : selectedPanel === 'profile' ? 'Profile'
                : selectedPanel === 'account' ? 'Account'
                : 'Welcome'}
            </h2>
            {selectedPanel === 'manage' && (
              <button
                aria-label="Create Study"
                title="Create Study"
                style={{ padding: '6px 12px', background: 'var(--accent)', color: 'var(--panel-bg)', border: 'none', borderRadius: 6, cursor: 'pointer' }}
                onClick={() => setSelectedPanel('create')}
              >
                +
              </button>
            )}
          </div>

          {/* Centered buttons for Artifacts panel: keep title left, but show actions centered */}
          {selectedPanel === 'artifacts' && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
              <div style={{ maxWidth: 920, width: '100%', display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center' }}>
                <button
                    aria-label="Upload New Artifact"
                    title="Upload New Artifact"
                    style={{ padding: '8px 16px', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
                    onClick={() => setShowUploadModal(true)}
                  >
                    + New Artifact
                  </button>
                <button
                  aria-label="Bulk Upload Artifacts"
                  title="Bulk Upload Artifacts from ZIP"
                  style={{ padding: '8px 16px', background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, marginLeft: '8px' }}
                  onClick={() => setShowBulkUploadModal(true)}
                >
                  📦 Bulk Upload
                </button>
                <button
                  aria-label="New artifact with AI"
                  title="New artifact with AI"
                  style={{ padding: '8px 16px', background: 'linear-gradient(135deg, var(--accent), var(--purple-dark))', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
                  onClick={() => { setShowGlobalAIModal(true); setAIGlobalDescription(''); setAIGlobalError(null); }}
                >
                  ✨ New artifact with AI
                </button>
              </div>
            </div>
          )}

          {/* Center-top filters for Manage panel */}
          {selectedPanel === 'manage' && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
              <div style={{ maxWidth: 920, width: '100%', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  aria-label="Search for study"
                  placeholder="Search for study..."
                  value={manageSearch}
                  onChange={(e) => setManageSearch(e.target.value)}
                  style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border)', flex: 1, minWidth: 180 }}
                />
                <select
                  aria-label="Filter by status"
                  value={manageStatusFilter}
                  onChange={(e) => setManageStatusFilter(e.target.value)}
                  style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border)', fontWeight: 500 }}
                >
                  <option value="">All Statuses</option>
                  <option value="draft">📝 Draft</option>
                  <option value="active">🟢 Active</option>
                  <option value="paused">⏸️ Paused</option>
                  <option value="completed">✅ Completed</option>
                  <option value="archived">📦 Archived</option>
                </select>
                <button 
                  onClick={() => { setManageSearch(''); setManageStatusFilter(''); }}
                  style={{ padding: '10px 16px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', cursor: 'pointer' }}
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            {selectedPanel === 'welcome' && (
              <div style={contentStyles.panelCard}>
                {/* Dashboard Header */}
                <div style={{ 
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary) 50%, var(--primary) 100%)',
                  margin: -24,
                  marginBottom: 24,
                  padding: '32px 24px',
                  borderRadius: '12px 12px 0 0',
                  color: 'white',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 16
                }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 28, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span>📊</span> Research Dashboard
                    </h2>
                    <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: 15 }}>
                      Welcome back{user?.first_name ? `, ${user.first_name}` : ''}! Monitor your studies and track progress.
                    </p>
                  </div>
                  {/* Export Buttons */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => {
                        // Export to CSV
                        const csvContent = [
                          ['Study', 'Status', 'Total Participants', 'Approved', 'Pending', 'Rejected', 'Tasks', 'Completion %'].join(','),
                          ...studies.map(s => [
                            `"${s.title}"`,
                            s.status,
                            s.total_participants || 0,
                            s.approved_participants || 0,
                            s.pending_participants || 0,
                            s.rejected_participants || 0,
                            s.task_count || 0,
                            s.total_participants ? Math.round((s.completed_participants || 0) / s.total_participants * 100) : 0
                          ].join(','))
                        ].join('\n');
                        const blob = new Blob([csvContent], { type: 'text/csv' });
                        saveAs(blob, `evalify_dashboard_${new Date().toISOString().split('T')[0]}.csv`);
                      }}
                      style={{
                        padding: '8px 16px',
                        background: 'rgba(255,255,255,0.2)',
                        border: '1px solid rgba(255,255,255,0.3)',
                        borderRadius: 8,
                        color: 'white',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6
                      }}
                    >
                      📄 Export CSV
                    </button>
                    <button
                      onClick={async () => {
                        // Export to PDF - dynamic import for client-side only
                        const jsPDF = (await import('jspdf')).default;
                        const { default: autoTable } = await import('jspdf-autotable');
                        
                        const doc = new jsPDF();
                        const pageWidth = doc.internal.pageSize.getWidth();
                        
                        // Title
                        doc.setFontSize(20);
                        doc.setTextColor(59, 130, 246);
                        doc.text('Evalify Research Dashboard', pageWidth / 2, 20, { align: 'center' });
                        
                        // Export date
                        doc.setFontSize(10);
                        doc.setTextColor(100);
                        doc.text(`Exported: ${new Date().toLocaleString()}`, pageWidth / 2, 28, { align: 'center' });
                        
                        // Summary section
                        doc.setFontSize(14);
                        doc.setTextColor(0);
                        doc.text('Summary', 14, 40);
                        
                        doc.setFontSize(11);
                        doc.text(`Total Studies: ${studies.length}`, 14, 50);
                        doc.text(`Active Studies: ${studies.filter(s => s.status === 'active' || s.status === 'in_progress').length}`, 14, 57);
                        doc.text(`Total Participants: ${studies.reduce((t, s) => t + (s.total_participants || 0), 0)}`, 14, 64);
                        doc.text(`Total Artifacts: ${allArtifacts.length}`, 14, 71);
                        doc.text(`Total Tasks: ${evaluationTasks.length}`, 14, 78);
                        
                        // Studies table
                        doc.setFontSize(14);
                        doc.text('Studies Overview', 14, 95);
                        
                        autoTable(doc, {
                          startY: 100,
                          head: [['Study', 'Status', 'Total', 'Approved', 'Pending', 'Tasks', 'Completion %']],
                          body: studies.map(s => [
                            s.title,
                            s.status,
                            s.total_participants || 0,
                            s.approved_participants || 0,
                            s.pending_participants || 0,
                            s.task_count || 0,
                            s.total_participants ? `${Math.round((s.completed_participants || 0) / s.total_participants * 100)}%` : '0%'
                          ]),
                          styles: { fontSize: 9 },
                          headStyles: { fillColor: [59, 130, 246] }
                        });
                        
                        doc.save(`evalify_dashboard_${new Date().toISOString().split('T')[0]}.pdf`);
                      }}
                      style={{
                        padding: '8px 16px',
                        background: 'rgba(255,255,255,0.2)',
                        border: '1px solid rgba(255,255,255,0.3)',
                        borderRadius: 8,
                        color: 'white',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6
                      }}
                    >
                      📕 Export PDF
                    </button>
                    <button
                      onClick={() => {
                        // Export to JSON
                        const jsonContent = JSON.stringify({
                          exportDate: new Date().toISOString(),
                          summary: {
                            totalStudies: studies.length,
                            activeStudies: studies.filter(s => s.status === 'active' || s.status === 'in_progress').length,
                            totalParticipants: studies.reduce((t, s) => t + (s.total_participants || 0), 0),
                            totalArtifacts: allArtifacts.length,
                            totalTasks: evaluationTasks.length
                          },
                          studies: studies.map(s => ({
                            title: s.title,
                            status: s.status,
                            participants: {
                              total: s.total_participants || 0,
                              approved: s.approved_participants || 0,
                              pending: s.pending_participants || 0,
                              rejected: s.rejected_participants || 0
                            },
                            tasks: s.task_count || 0
                          }))
                        }, null, 2);
                        const blob = new Blob([jsonContent], { type: 'application/json' });
                        saveAs(blob, `evalify_dashboard_${new Date().toISOString().split('T')[0]}.json`);
                      }}
                      style={{
                        padding: '8px 16px',
                        background: 'rgba(255,255,255,0.2)',
                        border: '1px solid rgba(255,255,255,0.3)',
                        borderRadius: 8,
                        color: 'white',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6
                      }}
                    >
                      📊 Export JSON
                    </button>
                  </div>
                </div>

                {/* Key Statistics Cards - Overview of Active Studies */}
                <div style={{ marginBottom: 32 }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    📈 Overview of Active Studies
                  </h4>
                  <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', 
                    gap: 16
                  }}>
                    {/* Total Studies */}
                    <div style={{ 
                      padding: 20, 
                      background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)',
                      borderRadius: 12, 
                      border: '1px solid var(--primary-border)',
                      position: 'relative',
                      overflow: 'hidden'
                    }}>
                      <div style={{ position: 'absolute', right: -10, top: -10, fontSize: 50, opacity: 0.15 }}>📊</div>
                      <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--info-text)' }}>{studies.length}</div>
                      <div style={{ fontSize: 13, color: 'var(--info-text)', fontWeight: 600, marginTop: 4 }}>Total Studies</div>
                      <div style={{ fontSize: 11, color: 'var(--info-text)', marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <span>🟢 {studies.filter(s => s.status === 'active' || s.status === 'in_progress').length} active</span>
                        <span>⏸️ {studies.filter(s => s.status === 'paused').length} paused</span>
                      </div>
                    </div>

                    {/* Total Participants */}
                    <div style={{ 
                      padding: 20, 
                      background: 'linear-gradient(135deg, var(--primary-bg) 0%, var(--info-bg) 100%)',
                      borderRadius: 12, 
                      border: '1px solid var(--primary-border)',
                      position: 'relative',
                      overflow: 'hidden'
                    }}>
                      <div style={{ position: 'absolute', right: -10, top: -10, fontSize: 50, opacity: 0.15 }}>👥</div>
                      <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--primary-text)' }}>
                        {studies.reduce((total, study) => total + (study.total_participants || 0), 0)}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--success-text)', fontWeight: 600, marginTop: 4 }}>Total Participants</div>
                      <div style={{ fontSize: 11, color: 'var(--primary-text)', marginTop: 6 }}>
                        ✅ {studies.reduce((total, study) => total + (study.approved_participants || 0), 0)} approved
                      </div>
                    </div>

                    {/* Completion Rate */}
                    <div style={{ 
                      padding: 20, 
                      background: 'linear-gradient(135deg, var(--purple-bg) 0%, var(--purple-bg) 100%)',
                      borderRadius: 12, 
                      border: '1px solid var(--primary-border)',
                      position: 'relative',
                      overflow: 'hidden'
                    }}>
                      <div style={{ position: 'absolute', right: -10, top: -10, fontSize: 50, opacity: 0.15 }}>📈</div>
                      <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--primary)' }}>
                        {(() => {
                          const totalP = studies.reduce((t, s) => t + (s.total_participants || 0), 0);
                          const completedP = studies.reduce((t, s) => t + (s.completed_participants || 0), 0);
                          return totalP > 0 ? Math.round((completedP / totalP) * 100) : 0;
                        })()}%
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--purple-text)', fontWeight: 600, marginTop: 4 }}>Completion Rate</div>
                      <div style={{ fontSize: 11, color: 'var(--primary)', marginTop: 6 }}>
                        {studies.reduce((t, s) => t + (s.completed_participants || 0), 0)} completed
                      </div>
                    </div>

                    {/* Active Tasks */}
                    <div style={{ 
                      padding: 20, 
                      background: 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)',
                      borderRadius: 12, 
                      border: '1px solid var(--warning-border)',
                      position: 'relative',
                      overflow: 'hidden'
                    }}>
                      <div style={{ position: 'absolute', right: -10, top: -10, fontSize: 50, opacity: 0.15 }}>✅</div>
                      <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--warning-text)' }}>{evaluationTasks.length}</div>
                      <div style={{ fontSize: 13, color: 'var(--warning-text)', fontWeight: 600, marginTop: 4 }}>Active Tasks</div>
                      <div style={{ fontSize: 11, color: 'var(--warning-text)', marginTop: 6 }}>
                        📝 {quizzes.length} quizzes
                      </div>
                    </div>

                    {/* Total Artifacts */}
                    <div style={{ 
                      padding: 20, 
                      background: 'linear-gradient(135deg, var(--warning-bg) 0%, var(--warning-bg) 100%)',
                      borderRadius: 12, 
                      border: '1px solid var(--warning)',
                      position: 'relative',
                      overflow: 'hidden'
                    }}>
                      <div style={{ position: 'absolute', right: -10, top: -10, fontSize: 50, opacity: 0.15 }}>📁</div>
                      <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--warning-text)' }}>{allArtifacts.length}</div>
                      <div style={{ fontSize: 13, color: 'var(--warning-text)', fontWeight: 600, marginTop: 4 }}>Artifacts</div>
                      <div style={{ fontSize: 11, color: 'var(--warning-text)', marginTop: 6 }}>
                        🤖 {allArtifacts.filter(a => a.generation_method === 'ai_generated').length} AI generated
                      </div>
                    </div>
                  </div>
                </div>

                {/* Participant Status Tracking */}
                <div style={{ marginBottom: 32 }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    👥 Participant Status Tracking
                  </h4>
                  <div style={{ 
                    background: 'var(--panel-bg)', 
                    borderRadius: 12, 
                    padding: 20,
                    boxShadow: 'var(--card-shadow)'
                  }}>
                    {/* Summary Row */}
                    <div style={{ 
                      display: 'grid', 
                      gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', 
                      gap: 12,
                      marginBottom: 20,
                      padding: 16,
                      background: 'var(--bg)',
                      borderRadius: 8
                    }}>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--purple)' }}>
                          {studies.reduce((t, s) => t + (s.invited_participants || 0), 0)}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>📨 Invited</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--muted)' }}>
                          {studies.reduce((t, s) => t + (s.not_started_participants || 0), 0)}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>⏸️ Not Started</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--warning)' }}>
                          {studies.reduce((t, s) => t + (s.in_progress_participants || 0), 0)}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>🔄 In Progress</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--success)' }}>
                          {studies.reduce((t, s) => t + (s.completed_participants || 0), 0)}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>✅ Completed</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--danger)' }}>
                          {studies.reduce((t, s) => t + (s.dropped_participants || s.rejected_participants || 0), 0)}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>❌ Dropped</div>
                      </div>
                    </div>

                    {/* Study Progress Bars */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {studies.slice(0, 6).map((study) => {
                        const completed = (study as any).completed_participants || 0;
                        const inProgress = (study as any).in_progress_participants || 0;
                        const notStarted = (study as any).not_started_participants || 0;
                        const invited = study.invited_participants || 0;
                        const dropped = (study as any).dropped_participants || study.rejected_participants || 0;
                        
                        const total = completed + inProgress + notStarted + invited + dropped;
                        if (total === 0) return null;
                        
                        const completedPct = (completed / total) * 100;
                        const inProgressPct = (inProgress / total) * 100;
                        const notStartedPct = (notStarted / total) * 100;
                        const invitedPct = (invited / total) * 100;
                        const droppedPct = (dropped / total) * 100;

                        return (
                          <div key={study.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ minWidth: 160, maxWidth: 160, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {study.title}
                            </div>
                            <div style={{ flex: 1, height: 24, background: 'var(--bg)', borderRadius: 6, overflow: 'hidden', display: 'flex' }}>
                              {completedPct > 0 && <div style={{ width: `${completedPct}%`, background: 'var(--success)' }} title={`Completed: ${completed}`} />}
                              {inProgressPct > 0 && <div style={{ width: `${inProgressPct}%`, background: 'var(--warning)' }} title={`In Progress: ${inProgress}`} />}
                              {notStartedPct > 0 && <div style={{ width: `${notStartedPct}%`, background: 'var(--muted)' }} title={`Not Started: ${notStarted}`} />}
                              {invitedPct > 0 && <div style={{ width: `${invitedPct}%`, background: 'var(--purple)' }} title={`Invited: ${invited}`} />}
                              {droppedPct > 0 && <div style={{ width: `${droppedPct}%`, background: 'var(--danger)' }} title={`Dropped: ${dropped}`} />}
                            </div>
                            <div style={{ minWidth: 50, fontSize: 12, fontWeight: 600, textAlign: 'right' }}>{total}</div>
                          </div>
                        );
                      })}
                      {studies.length > 6 && (
                        <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--muted)', paddingTop: 8, borderTop: '1px dashed var(--border)' }}>
                          + {studies.length - 6} more studies
                        </div>
                      )}
                    </div>
                    
                    {/* Legend */}
                    <div style={{ display: 'flex', gap: 12, marginTop: 16, fontSize: 11, flexWrap: 'wrap', justifyContent: 'center' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, background: 'var(--success)', borderRadius: 2 }}></span> Completed</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, background: 'var(--warning)', borderRadius: 2 }}></span> In Progress</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, background: 'var(--muted)', borderRadius: 2 }}></span> Not Started</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, background: 'var(--purple)', borderRadius: 2 }}></span> Invited</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, background: 'var(--danger)', borderRadius: 2 }}></span> Dropped</span>
                    </div>
                  </div>
                </div>

                {/* Artifact Usage Insights */}
                <div style={{ marginBottom: 32 }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    📁 Artifact Usage Insights
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
                    {/* Artifact Types Distribution */}
                    <div style={{ background: 'var(--panel-bg)', borderRadius: 12, padding: 20, boxShadow: 'var(--card-shadow)' }}>
                      <h5 style={{ margin: '0 0 16px 0', fontSize: 14, fontWeight: 600, color: 'var(--muted)' }}>Artifact Types</h5>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {(() => {
                          const typeCounts: Record<string, number> = {};
                          allArtifacts.forEach(a => {
                            const type = a.type || 'unknown';
                            typeCounts[type] = (typeCounts[type] || 0) + 1;
                          });
                          const sorted = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
                          const max = Math.max(...sorted.map(([_, c]) => c), 1);
                          const colors = ['var(--primary)', 'var(--primary)', 'var(--warning)', 'var(--primary)', 'var(--danger)'];
                          return sorted.map(([type, count], i) => (
                            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <div style={{ minWidth: 100, fontSize: 12, fontWeight: 500 }}>{type.replace(/_/g, ' ')}</div>
                              <div style={{ flex: 1, height: 20, background: 'var(--bg)', borderRadius: 4, overflow: 'hidden' }}>
                                <div style={{ width: `${(count / max) * 100}%`, height: '100%', background: colors[i % colors.length], borderRadius: 4 }} />
                              </div>
                              <div style={{ minWidth: 30, fontSize: 12, fontWeight: 600 }}>{count}</div>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>

                    {/* Generation Method */}
                    <div style={{ background: 'var(--panel-bg)', borderRadius: 12, padding: 20, boxShadow: 'var(--card-shadow)' }}>
                      <h5 style={{ margin: '0 0 16px 0', fontSize: 14, fontWeight: 600, color: 'var(--muted)' }}>Generation Method</h5>
                      <div style={{ display: 'flex', gap: 20, justifyContent: 'center', alignItems: 'center' }}>
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ 
                            width: 80, height: 80, borderRadius: '50%', 
                            background: 'linear-gradient(135deg, var(--primary), var(--primary))',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 24, fontWeight: 700, color: 'white', marginBottom: 8
                          }}>
                            {allArtifacts.filter(a => a.generation_method === 'ai_generated').length}
                          </div>
                          <div style={{ fontSize: 12, fontWeight: 600 }}>🤖 AI Generated</div>
                        </div>
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ 
                            width: 80, height: 80, borderRadius: '50%', 
                            background: 'linear-gradient(135deg, var(--primary), var(--primary-dark))',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 24, fontWeight: 700, color: 'white', marginBottom: 8
                          }}>
                            {allArtifacts.filter(a => a.generation_method !== 'ai_generated').length}
                          </div>
                          <div style={{ fontSize: 12, fontWeight: 600 }}>✍️ Manual</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Task Completion Analytics */}
                <div style={{ marginBottom: 32 }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    ✅ Task Completion Analytics
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: 16 }}>
                    {/* Study Timeline Chart */}
                    <div style={{ background: 'var(--panel-bg)', borderRadius: 12, padding: 20, boxShadow: 'var(--card-shadow)' }}>
                      <h5 style={{ margin: '0 0 16px 0', fontSize: 14, fontWeight: 600, color: 'var(--muted)' }}>Study Creation Timeline</h5>
                      <div style={{ height: 220 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={getStudyTimelineData()}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                            <XAxis dataKey="month" stroke="var(--text)" fontSize={10} />
                            <YAxis stroke="var(--text)" fontSize={10} />
                            <Tooltip 
                              contentStyle={{ background: 'var(--panel-bg)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }}
                              labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                            />
                            <Bar dataKey="count" fill="url(#blueGradient)" radius={[4, 4, 0, 0]} />
                            <defs>
                              <linearGradient id="blueGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="var(--primary-light)" />
                                <stop offset="100%" stopColor="var(--primary)" />
                              </linearGradient>
                            </defs>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Participants per Study Chart */}
                    <div style={{ background: 'var(--panel-bg)', borderRadius: 12, padding: 20, boxShadow: 'var(--card-shadow)' }}>
                      <h5 style={{ margin: '0 0 16px 0', fontSize: 14, fontWeight: 600, color: 'var(--muted)' }}>Participants per Study</h5>
                      <div style={{ height: 220 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={getParticipantsPerStudyData()}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                            <XAxis dataKey="study" stroke="var(--text)" angle={-45} textAnchor="end" height={70} fontSize={9} />
                            <YAxis stroke="var(--text)" fontSize={10} />
                            <Tooltip 
                              contentStyle={{ background: 'var(--panel-bg)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }}
                              labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                            />
                            <Bar dataKey="participants" fill="url(#greenGradient)" radius={[4, 4, 0, 0]} />
                            <defs>
                              <linearGradient id="greenGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="var(--primary-light)" />
                                <stop offset="100%" stopColor="var(--primary)" />
                              </linearGradient>
                            </defs>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: 16, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    ⚡ Quick Actions
                  </h4>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <button
                      onClick={() => setSelectedPanel('create')}
                      style={{
                        padding: '12px 20px',
                        background: 'linear-gradient(135deg, var(--primary), var(--primary))',
                        color: 'white',
                        border: 'none',
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8
                      }}
                    >
                      ➕ Create New Study
                    </button>
                    <button
                      onClick={() => setSelectedPanel('artifacts')}
                      style={{
                        padding: '12px 20px',
                        background: 'var(--panel-bg)',
                        color: 'var(--text)',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8
                      }}
                    >
                      📁 Manage Artifacts
                    </button>
                    <button
                      onClick={() => setSelectedPanel('quizzes')}
                      style={{
                        padding: '12px 20px',
                        background: 'var(--panel-bg)',
                        color: 'var(--text)',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8
                      }}
                    >
                      📋 View Quizzes
                    </button>
                    <button
                      onClick={() => setSelectedPanel('manage')}
                      style={{
                        padding: '12px 20px',
                        background: 'var(--panel-bg)',
                        color: 'var(--text)',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8
                      }}
                    >
                      📊 Manage Studies
                    </button>
                  </div>
                </div>
              </div>
            )}
            {selectedPanel === 'studyResults' && (
              <div style={contentStyles.panelCard}>
                <StudyResultsPanel getAuthToken={getAuthToken} />
              </div>
            )}

            {selectedPanel === 'create' && (
              <div style={contentStyles.panelCard}>
                <h3>Create a new study</h3>
                <p>Fill in the details and upload artifacts for your study.</p>
                <CreateStudyPanel
                  onCancel={() => setSelectedPanel('manage')}
                  onCreated={async (c, action) => {
                    if (c) setProjects(prev => [c, ...prev]);
                    
                    // Handle next action
                    if (action === 'add-tasks') {
                      // Open TemplateLabBuilder in create-task mode with study pre-selected
                      setDirectTaskStudyId(c.id);
                      setDirectTaskStudyTitle(c.title || c.name || 'New Study');
                      setShowDirectTaskCreator(true);
                      setSelectedPanel('manage');
                    } else {
                      setSelectedPanel('manage');
                    }

                    // Yeni study eklenince contextleri güncelle
                    await refreshArtifacts();
                    // Manage paneldeki projeleri de güncelle
                    try {
                      const token = typeof window !== 'undefined' ? localStorage.getItem('userId') : '';
                      const res = await fetch(`${API}/api/projects/artifacts/`, {
                        headers: token ? { 'X-User-Id': token } : {},
                      });
                      if (res.ok) {
                        const data = await res.json();
                        if (data && Array.isArray(data.studies)) {
                          setProjectArtifacts(data.studies);
                        }
                      }
                    } catch {}
                  }}
                />
              </div>
            )}

            {selectedPanel === 'manage' && (
              <div style={{ padding: 16 }}>
                <h3 style={{ margin: '0 0 16px' }}>Manage Studies</h3>
                {loading && <div>Loading studies...</div>}
                {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}
                {!loading && !error && (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
                      {/* Create New Study Card */}
                      <div
                        onClick={() => setSelectedPanel('create')}
                        style={{
                          ...contentStyles.studyCard,
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          minHeight: 160,
                          ...(isCreate
                            ? { background: 'var(--accent)', color: 'var(--panel-bg)', border: '2px solid var(--accent)' }
                            : { border: '2px dashed var(--border)' }),
                        }}
                      >
                        <div style={{ fontSize: 48, marginBottom: 8, color: 'inherit' }}>+</div>
                        <div style={{ fontWeight: 600, color: 'inherit' }}>Create Study</div>
                      </div>

                      {/* Existing Studies (filtered) */}
                      {projectArtifacts
                        .filter((p: any) => {
                          // search by title
                          const q = manageSearch.trim().toLowerCase()
                          if (q && !(p.title || '').toLowerCase().includes(q)) return false
                          // filter by status
                          if (manageStatusFilter) {
                            const studyStatus = p.status || 'draft';
                            if (studyStatus !== manageStatusFilter) return false;
                          }
                          return true
                        })
                        .map((p: any) => {
                          // Use centralized status utilities
                          const studyStatus = (p.status || 'draft') as StudyStatus;
                          const statusFlags = getStudyStatusFlags(studyStatus);
                          const { isDraft, isActive, isInProgress, isPaused, isCompleted, isArchived } = statusFlags;
                          
                          // Status badge styling using centralized config
                          const statusConfig = getStudyStatusConfig(studyStatus);
                          const statusStyle = {
                            bg: statusConfig.bg,
                            color: statusConfig.color,
                            text: `${statusConfig.icon} ${statusConfig.label}`
                          };

                          // Helper to open study with full data
                          const openStudyWithData = async (panel: PanelType, viewMode: boolean = false) => {
                            const tasks = await loadTasksForStudy(p.id);
                            try {
                              const token = getAuthToken();
                              const res = await fetch(`${API}/api/studies/${p.id}/participants/`, {
                                headers: token ? { 'X-User-Id': token } : {},
                              });
                              let participants: any[] = [];
                              if (res.ok) participants = await res.json();
                              const activeQuiz = await fetchStudyQuiz(p.id);
                              setOpenedStudy({ ...p, participants, hasQuiz: !!activeQuiz, activeQuiz, tasks });
                              setStudyViewMode(viewMode);
                              setSelectedPanel(panel);
                            } catch (e) {
                              console.error('Failed to fetch participants for study:', e);
                              setOpenedStudy({ ...p, tasks });
                              setStudyViewMode(viewMode);
                              setSelectedPanel(panel);
                            }
                          };

                          return (
                            <div key={p.id} style={contentStyles.studyCard}>
                              {/* Status Badge */}
                              <div style={{ 
                                display: 'inline-flex', 
                                alignItems: 'center',
                                padding: '4px 10px', 
                                borderRadius: 12, 
                                background: statusStyle.bg, 
                                color: statusStyle.color,
                                fontSize: 11,
                                fontWeight: 600,
                                marginBottom: 8
                              }}>
                                {statusStyle.text}
                              </div>
                              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</div>
                              <div style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                                {p.description || 'No description available'}
                              </div>
                              <div style={{ marginTop: 'auto', paddingTop: 8, fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 12 }}>
                                <span>{(p.task_count || 0)} tasks</span>
                                {p.total_participants > 0 && <span>👥 {p.total_participants}</span>}
                              </div>
                              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                                {/* View button - always shown (read-only view) */}
                                <button 
                                  className="study-action-btn"
                                  style={{ ...contentStyles.secondaryBtn, background: 'var(--muted)', color: 'white' }} 
                                  onClick={() => openStudyWithData('study', true)}
                                  title="View study details (read-only)"
                                >👁️ View</button>
                                
                                {/* Action button based on status */}
                                {isDraft ? (
                                  // Draft: Design button (edit mode)
                                  <button 
                                    className="study-action-btn"
                                    style={{ ...contentStyles.secondaryBtn, background: 'var(--accent)', color: 'white', flex: 1 }} 
                                    onClick={() => openStudyWithData('study', false)}
                                    title="Design and configure study"
                                  >🛠️ Design</button>
                                ) : isActive ? (
                                  // Active: Recruit button
                                  <button 
                                    className="study-action-btn"
                                    style={{ ...contentStyles.secondaryBtn, background: 'var(--success)', color: 'white', flex: 1 }} 
                                    onClick={() => openStudyWithData('study', false)}
                                    title="Manage participant recruitment"
                                  >👥 Recruit</button>
                                ) : isInProgress ? (
                                  // In Progress: Monitor button
                                  <button 
                                    className="study-action-btn"
                                    style={{ ...contentStyles.secondaryBtn, background: 'var(--primary)', color: 'white', flex: 1 }} 
                                    onClick={() => openStudyWithData('study', false)}
                                    title="Monitor study progress"
                                  >📊 Monitor</button>
                                ) : isPaused ? (
                                  // Paused: Manage button
                                  <button 
                                    className="study-action-btn"
                                    style={{ ...contentStyles.secondaryBtn, background: 'var(--warning)', color: 'white', flex: 1 }} 
                                    onClick={() => openStudyWithData('study', false)}
                                    title="Manage paused study"
                                  >▶️ Manage</button>
                                ) : isCompleted ? (
                                  // Completed: Results button
                                  <button 
                                    className="study-action-btn"
                                    style={{ ...contentStyles.secondaryBtn, background: 'var(--primary)', color: 'white', flex: 1 }} 
                                    onClick={() => openStudyWithData('study', false)}
                                    title="View study results"
                                  >📈 Results</button>
                                ) : isArchived ? (
                                  // Archived: No action button, only View
                                  null
                                ) : (
                                  // Fallback
                                  <button 
                                    className="study-action-btn"
                                    style={{ ...contentStyles.secondaryBtn, background: 'var(--accent)', color: 'white', flex: 1 }} 
                                    onClick={() => openStudyWithData('study', false)}
                                    title="Open study"
                                  >📂 Open</button>
                                )}
                                <button 
                                  className="study-action-btn"
                                  style={{ ...contentStyles.secondaryBtn, background: 'var(--danger)', color: 'white' }} 
                                  onClick={() => handleDeleteStudy(p.id)}
                                  title="Delete study"
                                >🗑️</button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedPanel === 'quizzes' && (
              <div style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h3 style={{ margin: 0 }}>My Quizzes</h3>
                  <button
                    onClick={() => {
                      setCurrentQuiz(null);
                      setQuizQuestions([]);
                      setSelectedPanel('createQuiz');
                    }}
                    style={{
                      padding: '10px 20px',
                      background: 'var(--accent)',
                      color: 'var(--panel-bg)',
                      border: 'none',
                      borderRadius: 8,
                      cursor: 'pointer',
                      fontWeight: 600,
                      fontSize: 14
                    }}
                  >
                    + Create Quiz
                  </button>
                </div>

                {/* Statistics Summary */}
                {quizzes.length > 0 && (
                  <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 150, padding: '16px 20px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                      <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--text)' }}>{quizzes.length}</div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Total Quizzes</div>
                    </div>
                    <div style={{ flex: 1, minWidth: 150, padding: '16px 20px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                      <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary)' }}>
                        {quizzes.reduce((sum, q) => sum + (q.question_count || 0), 0)}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>📝 Total Questions</div>
                    </div>
                    <div style={{ flex: 1, minWidth: 150, padding: '16px 20px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                      <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary)' }}>
                        {quizzes.reduce((sum, q) => sum + (q.total_participants || 0), 0)}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>👥 Total Participants</div>
                    </div>
                    <div style={{ flex: 1, minWidth: 150, padding: '16px 20px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                      <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary-dark)' }}>
                        {quizzes.reduce((sum, q) => sum + (q.completed_count || 0), 0)}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>✅ Completed Assessments</div>
                    </div>
                  </div>
                )}

                {/* Search */}
                <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                  <input
                    placeholder="Search quizzes by title..."
                    value={quizSearch}
                    onChange={(e) => setQuizSearch(e.target.value)}
                    style={{ flex: 1, padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 14 }}
                  />
                  <button
                    onClick={() => setQuizSearch('')}
                    style={{ padding: '10px 16px', borderRadius: 8, color: 'var(--text)', border: '1px solid var(--border)', background: 'var(--danger)', cursor: 'pointer', fontSize: 14, fontWeight: 500 }}
                  >
                    Clear
                  </button>
                </div>

                {/* Quizzes table */}
                {quizzes.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                    <div style={{ fontSize: 48, marginBottom: 12 }}>📋</div>
                    <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No quizzes yet</div>
                    <div style={{ fontSize: 14 }}>Create your first quiz to get started</div>
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)' }}>
                          <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Title</th>
                          <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Questions</th>
                          <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Completed</th>
                          <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Type</th>
                          <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Created</th>
                          <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {quizzes
                          .filter((quiz) => {
                            const matchesSearch = quizSearch.trim() === '' || (quiz.title || '').toLowerCase().includes(quizSearch.toLowerCase());
                            return matchesSearch;
                          })
                          .map((quiz) => (
                            <tr key={quiz.id} style={{ borderBottom: '1px solid var(--border)' }}>
                              <td style={{ padding: '12px 16px' }}>
                                <div style={{ fontWeight: 600, fontSize: 14 }}>
                                  {quiz.title || `Quiz ${quiz.id}`}
                                </div>
                                {quiz.description && (
                                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 300 }}>
                                    {quiz.description}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--text)' }}>
                                {quiz.question_count || 0}
                              </td>
                              <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--text)' }}>
                                {quiz.completed_count || 0}
                              </td>
                              <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--text)' }}>
                                {(quiz.is_ai_generated ?? (quiz.question_count === 0)) ? 'AI-Generated' : 'Self-Created'}
                              </td>
                              <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--muted)' }}>
                                {formatDate(quiz.created_at)}
                              </td>
                              <td style={{ padding: '12px 16px' }}>
                                <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
                                  <button
                                    onClick={() => {
                                      console.log('Settings button clicked, quiz:', quiz)
                                      setQuizToEdit(quiz)
                                    }}
                                    style={{ padding: '6px 10px', fontSize: 12, background: 'var(--primary)', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 500 }}
                                    title="Edit Quiz Settings"
                                  >
                                    ⚙️ Settings
                                  </button>
                                  <button
                                    onClick={async () => {
                                      try {
                                        const token = getAuthToken();
                                        const res = await fetch(`${API}/api/quizzes/${quiz.id}/questions/`, {
                                          headers: token ? { 'X-User-Id': token } : {},
                                        });
                                        
                                        if (!res.ok) {
                                          throw new Error(`Failed to load quiz questions (${res.status})`);
                                        }
                                        
                                        const questions = await res.json();
                                        setQuizQuestions(questions);
                                        setCurrentQuiz(quiz);
                                        setSelectedPanel('quizBuilder');
                                      } catch (error: any) {
                                        alert('Failed to load quiz questions: ' + (error.message || error));
                                      }
                                    }}
                                    style={{ padding: '6px 10px', fontSize: 12, background: 'var(--primary-dark)', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 500 }}
                                    title="Edit Questions"
                                  >
                                    ✏️ Questions
                                  </button>
                                  <button
                                    onClick={() => {
                                      console.log('Results button clicked, quiz:', quiz)
                                      setQuizToShowResults(quiz)
                                    }}
                                    style={{ padding: '6px 10px', fontSize: 12, background: 'var(--primary)', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 500 }}
                                    title="View Results"
                                  >
                                    📊 Results
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (confirm(`Are you sure you want to delete "${quiz.title || 'this quiz'}"? This action cannot be undone.`)) {
                                        handleDeleteQuiz(quiz.id);
                                      }
                                    }}
                                    style={{ padding: '6px 10px', fontSize: 12, background: 'var(--danger)', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 500 }}
                                    title="Delete Quiz"
                                  >
                                    🗑️ Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}


            {selectedPanel === 'profile' && (
              <div style={contentStyles.panelCard}>
                <h3>Update Profile</h3>
                <UpdateProfileForm 
                  onCancel={() => setSelectedPanel('welcome')} 
                  onSaved={() => setSelectedPanel('welcome')} 
                />
              </div>
            )}

            {selectedPanel === 'study' && openedStudy && (
              <StudyDesignWorkspace
                study={openedStudy}
                viewMode={studyViewMode}
                onClose={() => { setSelectedPanel('manage'); setOpenedStudy(null); setStudyViewMode(false); }}
                onInviteParticipant={handleInviteParticipant}
                onCreateQuiz={handleCreateQuiz}
                onAddQuiz={() => setShowAddQuizModal(true)}
                onAddTask={() => { 
                  // Open TemplateLabBuilder in create-task mode with study pre-selected
                  setDirectTaskStudyId(openedStudy.id);
                  setDirectTaskStudyTitle(openedStudy.title || openedStudy.name || 'Study');
                  setShowDirectTaskCreator(true);
                }}
                onEditTask={(taskId) => {
                  setConfiguringStudyId(openedStudy.id);
                  const task = evaluationTasks.find((t: any) => t.id === taskId);
                  if (task) setEditingTask(task);
                  setSelectedPanel('configure');
                }}
                onPreviewTask={(taskId) => {
                  const task = evaluationTasks.find((t: any) => t.id === taskId) || 
                               openedStudy.tasks?.find((t: any) => t.id === taskId);
                  if (task) {
                    setPreviewTask(task);
                    setShowPreviewPanel(true);
                  }
                }}
                onDeleteArtifact={handleDeleteArtifact}
                onPreviewArtifact={handlePreviewArtifact}
                onDownloadArtifact={handleDownloadArtifact}
                onViewQuiz={async () => {
                  try {
                    if (!openedStudy) return
                    const token = localStorage.getItem('userId')
                    const res = await fetch(`${API}/api/studies/${openedStudy.id}/quizzes/`, {
                      headers: {
                        ...(token ? { 'X-User-Id': token } : {})
                      }
                    })
                    if (!res.ok) {
                      const err = await res.json().catch(() => ({}))
                      alert('Failed to load quizzes: ' + (err.detail || res.status))
                      return
                    }
                    const data = await res.json()
                    const qlist = data?.quizzes || []
                    if (qlist.length === 0) {
                      alert('No quizzes have been created for this study yet.')
                      return
                    }
                    // Show quiz view modal
                    setShowViewQuizModal(true);
                  } catch (e:any) {
                    alert('Failed to load quizzes')
                  }
                }}
                onActivateStudy={async () => {
                  if (!openedStudy) return;
                  if (!confirm('Are you sure you want to activate this study? Once active, some configuration options will be locked.')) return;
                  
                  try {
                    const token = localStorage.getItem('userId');
                    const res = await fetch(`${API}/api/studies/${openedStudy.id}/activate/`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { 'X-User-Id': token } : {})
                      }
                    });
                    
                    if (res.ok) {
                      const data = await res.json();
                      // Update opened study with new status
                      setOpenedStudy({ ...openedStudy, status: 'active' });
                      // Refresh study list
                      const resProjects = await fetch(`${API}/api/projects/artifacts/`, {
                        headers: token ? { 'X-User-Id': token } : {},
                      });
                      if (resProjects.ok) {
                        const projectData = await resProjects.json();
                        if (projectData && Array.isArray(projectData.studies)) {
                          setProjectArtifacts(projectData.studies);
                        }
                      }
                      addNotification('Study activated successfully! You can now invite participants.', 'success');
                      // Monitor is now integrated in the study workspace navigation
                      addNotification('Use the Monitor tab in the study workspace to track participant progress.', 'info');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      alert('Failed to activate study: ' + (err.detail || res.status));
                    }
                  } catch (e: any) {
                    console.error('Failed to activate study:', e);
                    alert('Failed to activate study: ' + e.message);
                  }
                }}
                onStartStudy={async () => {
                  if (!openedStudy) return;
                  if (!confirm('Are you sure you want to start this study? Approved participants will be able to begin their evaluation tasks.')) return;
                  
                  try {
                    const token = localStorage.getItem('userId');
                    const res = await fetch(`${API}/api/studies/${openedStudy.id}/start/`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { 'X-User-Id': token } : {})
                      }
                    });
                    
                    if (res.ok) {
                      const data = await res.json();
                      // Update opened study with new status
                      setOpenedStudy({ ...openedStudy, status: 'in_progress' });
                      // Refresh study list
                      await refreshStudies();
                      addNotification(`Study started! ${data.study?.active_participants || 0} participants can now begin evaluation tasks.`, 'success');
                      // Monitor is now integrated in the study workspace navigation
                      addNotification('Use the Monitor tab in the study workspace to track participant progress.', 'info');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      alert('Failed to start study: ' + (err.detail || res.status));
                    }
                  } catch (e: any) {
                    console.error('Failed to start study:', e);
                    alert('Failed to start study: ' + e.message);
                  }
                }}
                onPauseStudy={async () => {
                  if (!openedStudy) return;
                  if (!confirm('Are you sure you want to pause this study? Participants will not be able to access it.')) return;
                  try {
                    const token = localStorage.getItem('userId');
                    const previousStatus = openedStudy.status; // Save current status before pause
                    const res = await fetch(`${API}/api/studies/${openedStudy.id}/pause/`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-User-Id': token } : {}) }
                    });
                    if (res.ok) {
                      setOpenedStudy({ ...openedStudy, status: 'paused', paused_from_status: previousStatus });
                      await refreshStudies();
                      addNotification('Study paused successfully', 'success');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      alert('Failed to pause study: ' + (err.detail || res.status));
                    }
                  } catch (e: any) {
                    alert('Failed to pause study: ' + e.message);
                  }
                }}
                onResumeStudy={async () => {
                  if (!openedStudy) return;
                  try {
                    const token = localStorage.getItem('userId');
                    const res = await fetch(`${API}/api/studies/${openedStudy.id}/resume/`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-User-Id': token } : {}) }
                    });
                    if (res.ok) {
                      const data = await res.json();
                      // Use the returned status (could be 'active' or 'in_progress')
                      const newStatus = data.study?.status || 'active';
                      setOpenedStudy({ ...openedStudy, status: newStatus, paused_from_status: null });
                      await refreshStudies();
                      addNotification('Study resumed successfully', 'success');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      alert('Failed to resume study: ' + (err.detail || res.status));
                    }
                  } catch (e: any) {
                    alert('Failed to resume study: ' + e.message);
                  }
                }}
                onCompleteStudy={async () => {
                  if (!openedStudy) return;
                  if (!confirm('Are you sure you want to mark this study as completed? This will end data collection.')) return;
                  try {
                    const token = localStorage.getItem('userId');
                    const res = await fetch(`${API}/api/studies/${openedStudy.id}/complete/`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-User-Id': token } : {}) }
                    });
                    if (res.ok) {
                      setOpenedStudy({ ...openedStudy, status: 'completed' });
                      await refreshStudies();
                      addNotification('Study completed successfully', 'success');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      alert('Failed to complete study: ' + (err.detail || res.status));
                    }
                  } catch (e: any) {
                    alert('Failed to complete study: ' + e.message);
                  }
                }}
                onArchiveStudy={async () => {
                  if (!openedStudy) return;
                  if (!confirm('Are you sure you want to archive this study?')) return;
                  try {
                    const token = localStorage.getItem('userId');
                    const res = await fetch(`${API}/api/studies/${openedStudy.id}/archive/`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-User-Id': token } : {}) }
                    });
                    if (res.ok) {
                      setOpenedStudy({ ...openedStudy, status: 'archived' });
                      await refreshStudies();
                      addNotification('Study archived successfully', 'success');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      alert('Failed to archive study: ' + (err.detail || res.status));
                    }
                  } catch (e: any) {
                    alert('Failed to archive study: ' + e.message);
                  }
                }}
                onReopenStudy={async () => {
                  if (!openedStudy) return;
                  if (!confirm('Are you sure you want to reopen this study as a draft? You will be able to edit it again.')) return;
                  try {
                    const token = localStorage.getItem('userId');
                    const res = await fetch(`${API}/api/studies/${openedStudy.id}/reopen/`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-User-Id': token } : {}) }
                    });
                    if (res.ok) {
                      setOpenedStudy({ ...openedStudy, status: 'draft' });
                      await refreshStudies();
                      addNotification('Study reopened as draft', 'success');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      alert('Failed to reopen study: ' + (err.detail || res.status));
                    }
                  } catch (e: any) {
                    alert('Failed to reopen study: ' + e.message);
                  }
                }}
              />
            )}

            {selectedPanel === 'createQuiz' && (
              <div style={contentStyles.panelCard}>
                <CreateQuizPanel
                  studyId={openedStudy?.id}
                  onClose={() => setSelectedPanel(openedStudy ? 'study' : 'quizzes')}
                  onCreateQuiz={handleQuizCreated}
                  onCreateQuizWithAI={handleQuizCreatedWithAI}
                />
              </div>
            )}

            {selectedPanel === 'quizBuilder' && currentQuiz && (
              <QuizBuilderPanel
                quizTitle={currentQuiz.title}
                quizDescription={currentQuiz.description}
                initialQuestions={quizQuestions}
                onClose={() => {
                  if (confirm('Are you sure you want to close? Unsaved changes will be lost.')) {
                    setCurrentQuiz(null);
                    setQuizQuestions([]);
                    setSelectedPanel('study');
                  }
                }}
                onSaveQuiz={handleSaveQuiz}
              />
            )}

            {selectedPanel === 'quizTaking' && quizForTaking && (
              <QuizTakingPanel
                quiz={quizForTaking}
                questions={quizQuestionsForTaking}
                isResearcher={true}
                onClose={() => {
                  setQuizForTaking(null)
                  setQuizQuestionsForTaking([])
                  setSelectedPanel('study')
                }}
                onSubmit={() => {
                  alert('Quiz submitted successfully!')
                  setQuizForTaking(null)
                  setQuizQuestionsForTaking([])
                  setSelectedPanel('study')
                }}
              />
            )}

            {selectedPanel === 'configure' && (
              <ConfigureEvaluationTasksPanel
                studies={projects}
                editingTask={editingTask}
                initialStudyId={configuringStudyId}
                onCloseEditing={() => {
                  setEditingTask(null);
                  setConfiguringStudyId(null);
                }}
                onTaskCreated={() => {
                  // Refresh evaluation tasks if needed
                  fetchMyTasks();
                }}
                onBulkUploadComplete={() => {
                  // Refresh collections sidebar to show new collection
                  setCollectionsRefreshKey(prev => prev + 1);
                }}
              />
            )}


            {selectedPanel === 'artifacts' && (
              <div style={{ display: 'flex', height: 'calc(100vh - 64px)', overflow: 'hidden' }}>
                {/* Collections Sidebar */}
                <MinimalCollectionsSidebar
                  key={collectionsRefreshKey}
                  selectedCollectionId={selectedCollectionId}
                  onSelectCollection={(id) => {
                    setSelectedCollectionId(id);
                    setSelectedArtifactIds([]); // Clear selection when switching collections
                    setArtifactPage(0); // Reset to first page
                  }}
                  onCreateClick={() => setShowCreateCollectionModal(true)}
                />

                {/* Main Content Area */}
                <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
                  {/* Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <h3 style={{ margin: 0 }}>
                      {selectedCollectionId ? 'Collection Artifacts' : 'My Artifacts'}
                    </h3>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {selectedArtifactIds.length > 0 && (
                        <>
                          {selectedCollectionId !== null && (
                            <>
                              <button
                                onClick={() => handleRemoveFromCollection()}
                                style={{
                                  padding: '8px 16px',
                                  borderRadius: 8,
                                  color: 'white',
                                  border: 'none',
                                  background: 'var(--warning)',
                                  cursor: 'pointer',
                                  fontSize: 14,
                                  fontWeight: 600
                                }}
                              >
                                ✂️ Remove from Collection ({selectedArtifactIds.length})
                              </button>
                              <button
                                onClick={() => setShowDeleteArtifactsModal(true)}
                                style={{
                                  padding: '8px 16px',
                                  borderRadius: 8,
                                  color: 'white',
                                  border: 'none',
                                  background: 'var(--danger)',
                                  cursor: 'pointer',
                                  fontSize: 14,
                                  fontWeight: 600
                                }}
                              >
                                🗑️ Delete Artifacts ({selectedArtifactIds.length})
                              </button>
                            </>
                          )}
                          {selectedCollectionId === null && (
                            <button
                              onClick={() => setShowAddToCollectionModal(true)}
                              style={{
                                padding: '8px 16px',
                                borderRadius: 8,
                                color: 'white',
                                border: 'none',
                                background: 'var(--primary)',
                                cursor: 'pointer',
                                fontSize: 14,
                                fontWeight: 600
                              }}
                            >
                              📁 Add to Collection ({selectedArtifactIds.length})
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                {/* Statistics Summary */}
                {displayArtifacts.length > 0 && (
                  <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 150, padding: '16px 20px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                      <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--text)' }}>
                        {displayArtifacts.length}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                        {selectedCollectionId !== null ? 'Collection Items' : 'Total Artifacts'}
                      </div>
                    </div>
                    <div style={{ flex: 1, minWidth: 150, padding: '16px 20px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                      <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary)' }}>
                        {displayArtifacts.filter(a => a.type === 'source_code').length}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>💻 Source Code</div>
                    </div>
                    <div style={{ flex: 1, minWidth: 150, padding: '16px 20px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                      <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary)' }}>
                        {displayArtifacts.filter(a => a.type === 'test_case').length}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>✅ Test Cases</div>
                    </div>
                    <div style={{ flex: 1, minWidth: 150, padding: '16px 20px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                      <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary-dark)' }}>
                        {displayArtifacts.filter(a => a.generation_method === 'ai_generated').length}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>🤖 AI Generated</div>
                    </div>
                  </div>
                )}

                {/* Search and filter */}
                <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                  <input
                    placeholder="Search artifacts by name..."
                    value={artifactSearch}
                    onChange={(e) => setArtifactSearch(e.target.value)}
                    style={{ flex: 1, padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 14 }}
                  />
                  <select
                    value={artifactTypeFilter}
                    onChange={(e) => setArtifactTypeFilter(e.target.value)}
                    style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 14, minWidth: 180 }}
                  >
                    <option value="">All Types</option>
                    <option value="source_code">Source Code</option>
                    <option value="test_case">Test Case</option>
                    <option value="uml_diagram">UML Diagram</option>
                    <option value="requirements_doc">Requirements Document</option>
                    <option value="bug_report">Bug Report</option>
                    <option value="documentation">Documentation</option>
                    <option value="design_diagram">Design Diagram</option>
                    <option value="user_story">User Story</option>
                  </select>
                  <button
                    onClick={() => { setArtifactSearch(''); setArtifactTypeFilter(''); setSelectedTags([]); setArtifactPage(0); }}
                    style={{ padding: '10px 16px', borderRadius: 8, color: 'var(--text)', border: '1px solid var(--border)', background: 'var(--danger)', cursor: 'pointer', fontSize: 14, fontWeight: 500 }}
                  >
                    Clear All
                  </button>
                </div>

                {/* Render Global AI Modal */}
                <GlobalAIModal 
                  show={showGlobalAIModal}
                  description={aiGlobalDescription}
                  loading={aiGlobalLoading}
                  error={aiGlobalError}
                  onDescriptionChange={setAIGlobalDescription}
                  onClose={() => setShowGlobalAIModal(false)}
                  onCreate={handleCreateGlobalAIArtifact}
                />

                {/* Tag Filter */}
                {allArtifacts.length > 0 && (() => {
                  const allTagsSet = new Set<string>()
                  allArtifacts.forEach(a => {
                    if (Array.isArray(a.tags)) {
                      a.tags.forEach((t: any) => allTagsSet.add(t.tag_name || t))
                    }
                  })
                  const allTags = Array.from(allTagsSet).sort()

                  if (allTags.length > 0) {
                    return (
                      <div style={{ marginBottom: 20, padding: '12px 16px', background: 'var(--panel-bg)', borderRadius: 8, boxShadow: 'var(--card-shadow)' }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          Filter by Tags
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {allTags.map(tag => (
                            <button
                              key={tag}
                              onClick={() => {
                                if (selectedTags.includes(tag)) {
                                  setSelectedTags(selectedTags.filter(t => t !== tag))
                                } else {
                                  setSelectedTags([...selectedTags, tag])
                                }
                                setArtifactPage(0)
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: 6,
                                border: selectedTags.includes(tag) ? '2px solid var(--primary)' : '1px solid var(--border)',
                                background: selectedTags.includes(tag) ? 'var(--primary)' : 'var(--bg)',
                                color: selectedTags.includes(tag) ? 'white' : 'var(--text)',
                                fontSize: 12,
                                fontWeight: 500,
                                cursor: 'pointer',
                                transition: 'all 0.2s'
                              }}
                            >
                              🏷️ {tag}
                            </button>
                          ))}
                        </div>
                        {selectedTags.length > 0 && (
                          <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>
                            Filtering by {selectedTags.length} tag{selectedTags.length > 1 ? 's' : ''}: {selectedTags.join(', ')}
                          </div>
                        )}
                      </div>
                    )
                  }
                  return null
                })()}

                {/* Bulk Actions Bar */}
                {selectedArtifactIds.length > 0 && (
                  <div style={{
                    padding: '12px 16px',
                    marginBottom: 12,
                    background: 'var(--info-bg)',
                    border: '2px solid var(--primary)',
                    borderRadius: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12
                  }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--primary-text)' }}>
                      {selectedArtifactIds.length} artifact{selectedArtifactIds.length > 1 ? 's' : ''} selected
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        onClick={() => setSelectedArtifactIds([])}
                        style={{
                          padding: '8px 14px',
                          fontSize: 13,
                          fontWeight: 600,
                          borderRadius: 6,
                          border: '1px solid var(--primary)',
                          background: 'white',
                          color: 'var(--primary)',
                          cursor: 'pointer'
                        }}
                      >
                        Clear Selection
                      </button>
                      <button
                        onClick={async () => {
                          if (confirm(`Are you sure you want to delete ${selectedArtifactIds.length} artifact(s)? This action cannot be undone.`)) {
                            try {
                              const token = getAuthToken();
                              const res = await fetch(`${API}/api/artifacts/bulk-delete`, {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  'X-User-Id': token,
                                },
                                body: JSON.stringify({ artifact_ids: selectedArtifactIds }),
                              });

                              if (res.ok) {
                                const result = await res.json();
                                alert(`Successfully deleted ${result.deleted_count} artifact(s)`);
                                setSelectedArtifactIds([]);
                                await refreshAllArtifacts();
                              } else {
                                const error = await res.json();
                                alert(`Failed to delete artifacts: ${error.detail || 'Unknown error'}`);
                              }
                            } catch (err: any) {
                              alert(`Error deleting artifacts: ${err.message}`);
                            }
                          }
                        }}
                        style={{
                          padding: '8px 14px',
                          fontSize: 13,
                          fontWeight: 600,
                          borderRadius: 6,
                          border: 'none',
                          background: 'var(--danger)',
                          color: 'white',
                          cursor: 'pointer'
                        }}
                      >
                        🗑️ Delete Selected
                      </button>
                    </div>
                  </div>
                )}

                {/* Artifacts Table */}
                {allArtifacts.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
                    <div style={{ fontSize: 48, marginBottom: 12 }}>📦</div>
                    <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No artifacts yet</div>
                    <div style={{ fontSize: 14 }}>Upload your first artifact to get started</div>
                  </div>
                ) : (
                  <>
                    {/* Table View */}
                    <div style={{
                      background: 'var(--panel-bg)',
                      borderRadius: '12px',
                      border: '1px solid var(--border)',
                      overflow: 'hidden',
                      marginBottom: '24px'
                    }}>
                      {/* Table Header */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: '32px 1fr 110px 80px 80px 70px 90px 140px',
                        padding: '10px 12px',
                        background: 'var(--bg)',
                        borderBottom: '2px solid var(--border)',
                        fontWeight: 600,
                        fontSize: '11px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--muted)',
                        alignItems: 'center',
                        gap: '6px'
                      }}>
                        <div>
                          <input
                            type="checkbox"
                            checked={selectedArtifactIds.length === displayArtifacts.filter((a) => {
                              const matchesSearch = artifactSearch.trim() === '' || (a.title || '').toLowerCase().includes(artifactSearch.toLowerCase());
                              const matchesType = artifactTypeFilter === '' || a.type === artifactTypeFilter;
                              const matchesTags = selectedTags.length === 0 || (
                                Array.isArray(a.tags) && a.tags.some((t: any) =>
                                  selectedTags.includes(t.tag_name || t)
                                )
                              );
                              return matchesSearch && matchesType && matchesTags;
                            }).length && displayArtifacts.length > 0}
                            onChange={(e) => {
                              if (e.target.checked) {
                                const allIds = displayArtifacts.filter((a) => {
                                  const matchesSearch = artifactSearch.trim() === '' || (a.title || '').toLowerCase().includes(artifactSearch.toLowerCase());
                                  const matchesType = artifactTypeFilter === '' || a.type === artifactTypeFilter;
                                  const matchesTags = selectedTags.length === 0 || (
                                    Array.isArray(a.tags) && a.tags.some((t: any) =>
                                      selectedTags.includes(t.tag_name || t)
                                    )
                                  );
                                  return matchesSearch && matchesType && matchesTags;
                                }).map(a => a.id);
                                setSelectedArtifactIds(allIds);
                              } else {
                                setSelectedArtifactIds([]);
                              }
                            }}
                            style={{ cursor: 'pointer', width: 16, height: 16 }}
                          />
                        </div>
                        <div>Name</div>
                        <div>Type</div>
                        <div>Generation</div>
                        <div>Study</div>
                        <div>Size</div>
                        <div>Uploaded</div>
                        <div>Actions</div>
                      </div>

                      {/* Table Body */}
                      {displayArtifacts
                        .filter((a) => {
                          const matchesSearch = artifactSearch.trim() === '' || (a.title || '').toLowerCase().includes(artifactSearch.toLowerCase());
                          const matchesType = artifactTypeFilter === '' || a.type === artifactTypeFilter;
                          const matchesTags = selectedTags.length === 0 || (
                            Array.isArray(a.tags) && a.tags.some((t: any) =>
                              selectedTags.includes(t.tag_name || t)
                            )
                          );
                          return matchesSearch && matchesType && matchesTags;
                        })
                        .slice(artifactPage * ARTIFACTS_PER_PAGE, (artifactPage + 1) * ARTIFACTS_PER_PAGE)
                        .map((artifact) => {
                          const typeColor = getArtifactColor(artifact.type || 'other')
                          const genMethodColor = getGenerationMethodColor(artifact.generation_method || 'human')
                          const isSelected = selectedArtifactIds.includes(artifact.id)
                          
                          return (
                            <div 
                              key={artifact.id}
                              style={{
                                display: 'grid',
                                gridTemplateColumns: '32px 1fr 110px 80px 80px 70px 90px 140px',
                                padding: '10px 12px',
                                borderBottom: '1px solid var(--border)',
                                alignItems: 'center',
                                gap: '6px',
                                background: isSelected ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                                transition: 'background 0.15s'
                              }}
                              onMouseEnter={(e) => {
                                if (!isSelected) e.currentTarget.style.background = 'var(--bg)';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background = isSelected ? 'rgba(59, 130, 246, 0.08)' : 'transparent';
                              }}
                            >
                              {/* Checkbox */}
                              <div>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedArtifactIds(prev => [...prev, artifact.id]);
                                    } else {
                                      setSelectedArtifactIds(prev => prev.filter(id => id !== artifact.id));
                                    }
                                  }}
                                  style={{ cursor: 'pointer', width: 14, height: 14 }}
                                />
                              </div>

                              {/* Name */}
                              <div style={{ minWidth: 0 }}>
                                <div style={{
                                  fontWeight: 600,
                                  fontSize: '14px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  color: 'var(--text)'
                                }}>
                                  {artifact.title || artifact.name || `Artifact ${artifact.id}`}
                                </div>
                                {artifact.description && (
                                  <div style={{
                                    fontSize: '12px',
                                    color: 'var(--muted)',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    marginTop: '2px'
                                  }}>
                                    {artifact.description}
                                  </div>
                                )}
                              </div>

                              {/* Type Badge */}
                              <div>
                                <span style={{
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  fontWeight: 500,
                                  background: typeColor.bg,
                                  color: typeColor.text,
                                  display: 'inline-block',
                                  whiteSpace: 'nowrap'
                                }}>
                                  {artifact.type?.replace(/_/g, ' ').split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                                </span>
                              </div>

                              {/* Generation Method */}
                              <div>
                                <span style={{
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  fontWeight: 500,
                                  background: genMethodColor.bg,
                                  color: genMethodColor.text,
                                  display: 'inline-block',
                                  whiteSpace: 'nowrap'
                                }}>
                                  {artifact.generation_method === 'ai_generated' ? 'AI' : 
                                   artifact.generation_method === 'human' ? 'Human' : 
                                   'Modified'}
                                </span>
                              </div>

                              {/* Study */}
                              <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                                {artifact.study_title || 'Standalone'}
                              </div>

                              {/* Size */}
                              <div style={{ fontSize: '13px', color: 'var(--muted)' }}>
                                {artifact.file_size ? formatFileSize(artifact.file_size) : '-'}
                              </div>

                              {/* Uploaded Date */}
                              <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                                {artifact.created_at ? new Date(artifact.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'}
                              </div>

                              {/* Actions - Apple UI Style */}
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePreviewArtifact(artifact);
                                  }}
                                  style={{
                                    width: '28px',
                                    height: '28px',
                                    fontSize: '13px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    background: 'linear-gradient(180deg, var(--primary-light) 0%, var(--primary) 100%)',
                                    color: 'white',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 1px 2px rgba(59, 130, 246, 0.3)',
                                    transition: 'transform 0.1s, box-shadow 0.1s'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.transform = 'scale(1.05)';
                                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(59, 130, 246, 0.4)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.transform = 'scale(1)';
                                    e.currentTarget.style.boxShadow = '0 1px 2px rgba(59, 130, 246, 0.3)';
                                  }}
                                  title="View Artifact"
                                >
                                  👁
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingArtifact(artifact);
                                  }}
                                  style={{
                                    width: '28px',
                                    height: '28px',
                                    fontSize: '13px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    background: 'linear-gradient(180deg, var(--primary-border) 0%, var(--primary-light) 100%)',
                                    color: 'white',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 1px 2px rgba(96, 165, 250, 0.3)',
                                    transition: 'transform 0.1s, box-shadow 0.1s'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.transform = 'scale(1.05)';
                                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(96, 165, 250, 0.4)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.transform = 'scale(1)';
                                    e.currentTarget.style.boxShadow = '0 1px 2px rgba(96, 165, 250, 0.3)';
                                  }}
                                  title="Edit Artifact"
                                >
                                  ✎
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (confirm('Delete this artifact?')) {
                                      handleDeleteArtifact(artifact.id);
                                    }
                                  }}
                                  style={{
                                    width: '28px',
                                    height: '28px',
                                    fontSize: '13px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    background: 'linear-gradient(180deg, var(--danger-light) 0%, var(--danger) 100%)',
                                    color: 'white',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 1px 2px rgba(239, 68, 68, 0.3)',
                                    transition: 'transform 0.1s, box-shadow 0.1s'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.transform = 'scale(1.05)';
                                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(239, 68, 68, 0.4)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.transform = 'scale(1)';
                                    e.currentTarget.style.boxShadow = '0 1px 2px rgba(239, 68, 68, 0.3)';
                                  }}
                                  title="Delete Artifact"
                                >
                                  🗑
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedArtifactIds([artifact.id]);
                                    setShowAddToCollectionModal(true);
                                  }}
                                  style={{
                                    width: '28px',
                                    height: '28px',
                                    fontSize: '13px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    background: 'linear-gradient(180deg, var(--indigo-light) 0%, var(--indigo) 100%)',
                                    color: 'var(--text)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 1px 2px rgba(99, 102, 241, 0.3)',
                                    transition: 'transform 0.1s, box-shadow 0.1s'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.transform = 'scale(1.05)';
                                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(99, 102, 241, 0.4)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.transform = 'scale(1)';
                                    e.currentTarget.style.boxShadow = '0 1px 2px rgba(99, 102, 241, 0.3)';
                                  }}
                                  title="Add to Collection"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {/* Pagination */}
                    {displayArtifacts.filter((a) => {
                      const matchesSearch = artifactSearch.trim() === '' || (a.title || '').toLowerCase().includes(artifactSearch.toLowerCase());
                      const matchesType = artifactTypeFilter === '' || a.type === artifactTypeFilter;
                      return matchesSearch && matchesType;
                    }).length > ARTIFACTS_PER_PAGE && (
                      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 20 }}>
                        <button
                          disabled={artifactPage === 0}
                          onClick={() => setArtifactPage(p => Math.max(0, p - 1))}
                          style={{
                            padding: '8px 14px',
                            borderRadius: 6,
                            border: '1px solid var(--border)',
                            background: artifactPage === 0 ? 'var(--bg)' : 'var(--panel-bg)',
                            cursor: artifactPage === 0 ? 'not-allowed' : 'pointer',
                            fontSize: 14,
                            fontWeight: 500
                          }}
                        >
                          Previous
                        </button>
                        <span style={{ fontSize: 14, color: 'var(--text)' }}>
                          Page {artifactPage + 1} of {Math.ceil(displayArtifacts.filter((a) => {
                            const matchesSearch = artifactSearch.trim() === '' || (a.title || '').toLowerCase().includes(artifactSearch.toLowerCase());
                            const matchesType = artifactTypeFilter === '' || a.type === artifactTypeFilter;
                            return matchesSearch && matchesType;
                          }).length / ARTIFACTS_PER_PAGE)}
                        </span>
                        <button
                          disabled={artifactPage >= Math.floor(displayArtifacts.filter((a) => {
                            const matchesSearch = artifactSearch.trim() === '' || (a.title || '').toLowerCase().includes(artifactSearch.toLowerCase());
                            const matchesType = artifactTypeFilter === '' || a.type === artifactTypeFilter;
                            return matchesSearch && matchesType;
                          }).length / ARTIFACTS_PER_PAGE)}
                          onClick={() => setArtifactPage(p => p + 1)}
                          style={{
                            padding: '8px 14px',
                            borderRadius: 6,
                            border: '1px solid var(--border)',
                            background: artifactPage >= Math.floor(displayArtifacts.filter((a) => {
                              const matchesSearch = artifactSearch.trim() === '' || (a.title || '').toLowerCase().includes(artifactSearch.toLowerCase());
                              const matchesType = artifactTypeFilter === '' || a.type === artifactTypeFilter;
                              return matchesSearch && matchesType;
                            }).length / ARTIFACTS_PER_PAGE) ? 'var(--bg)' : 'var(--panel-bg)',
                            cursor: artifactPage >= Math.floor(displayArtifacts.filter((a) => {
                              const matchesSearch = artifactSearch.trim() === '' || (a.title || '').toLowerCase().includes(artifactSearch.toLowerCase());
                              const matchesType = artifactTypeFilter === '' || a.type === artifactTypeFilter;
                              return matchesSearch && matchesType;
                            }).length / ARTIFACTS_PER_PAGE) ? 'not-allowed' : 'pointer',
                            fontSize: 14,
                            fontWeight: 500
                          }}
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </>
                )}

                  {/* Upload Modal */}
                  {showUploadModal && (
                    <UploadArtifactModal
                      onClose={() => setShowUploadModal(false)}
                      onUploaded={handleArtifactUploaded}
                    />
                  )}

                  {/* Bulk Upload Modal */}
                  {showBulkUploadModal && (
                    <BulkUploadModal
                      onClose={() => setShowBulkUploadModal(false)}
                      onUploaded={async (result) => {
                        // Immediately add new artifacts to the list for instant UI update
                        if (result.artifacts && result.artifacts.length > 0) {
                          const newArtifacts = result.artifacts.map((artifact: any) => ({
                            ...artifact,
                            studyTitle: 'Standalone', // Assuming new uploads are standalone
                            studyId: null
                          }));
                          setAllArtifacts(prev => [...newArtifacts, ...prev]);
                        }
                        // Refresh all artifacts in background
                        await refreshArtifacts();
                        await refreshAllArtifacts();
                        // Refresh collections sidebar
                        setCollectionsRefreshKey(prev => prev + 1);
                        // If viewing a collection, add new artifacts immediately and reload
                        if (selectedCollectionId !== null) {
                          if (result.artifacts && result.artifacts.length > 0) {
                            const newArtifacts = result.artifacts.map((artifact: any) => ({
                              ...artifact,
                              studyTitle: artifact.studies?.[0]?.title || 'Standalone',
                              studyId: artifact.studies?.[0]?.id || null
                            }));
                            setCollectionArtifacts(prev => [...newArtifacts, ...prev]);
                          }
                          const data = await getCollectionArtifacts(selectedCollectionId, {
                            page: 1,
                            page_size: 1000
                          });
                          const mappedArtifacts = data.artifacts.map((artifact: any) => ({
                            ...artifact,
                            studyTitle: artifact.studies?.[0]?.title || 'Standalone',
                            studyId: artifact.studies?.[0]?.id || null
                          }));
                          setCollectionArtifacts(mappedArtifacts);
                        }
                        addNotification(`Successfully uploaded ${result.successful_uploads} artifacts!`, 'success');
                      }}
                      existingCollectionId={selectedCollectionId}
                    />
                  )}

                  {/* Edit Modal */}
                  {editingArtifact && (
                    <EditArtifactModal
                      artifact={editingArtifact}
                      onClose={() => setEditingArtifact(null)}
                      onUpdated={handleArtifactUpdated}
                    />
                  )}



                  {/* Add to Collection Modal */}
                  <AddToCollectionModal
                    isOpen={showAddToCollectionModal}
                    onClose={() => {
                      setShowAddToCollectionModal(false);
                      // Don't clear selectedArtifactIds here - let user keep selections
                    }}
                    artifactIds={selectedArtifactIds}
                    onSuccess={() => {
                      // Refresh collection artifacts if viewing a collection
                      if (selectedCollectionId !== null) {
                        const loadCollectionArtifacts = async () => {
                          try {
                            const data = await getCollectionArtifacts(selectedCollectionId, {
                              page: 1,
                              page_size: 1000
                            });
                            const mappedArtifacts = data.artifacts.map((artifact: any) => ({
                              ...artifact,
                              studyTitle: Array.isArray(artifact.studies) && artifact.studies.length > 0
                                ? artifact.studies[0].title
                                : 'Standalone',
                              studyId: Array.isArray(artifact.studies) && artifact.studies.length > 0
                                ? artifact.studies[0].id
                                : null
                            }));
                            setCollectionArtifacts(mappedArtifacts);
                          } catch (err) {
                            console.error('Failed to refresh collection artifacts:', err);
                          }
                        };
                        loadCollectionArtifacts();
                      }
                      // Refresh collections sidebar to update counts
                      setCollectionsRefreshKey(prev => prev + 1);
                      setSelectedArtifactIds([]); // Clear selections after successful add
                    }}
                  />

                  {/* Create Collection Modal */}
                  <SimpleCreateCollectionModal
                    isOpen={showCreateCollectionModal}
                    onClose={() => setShowCreateCollectionModal(false)}
                    onSuccess={() => {
                      // Force sidebar to refresh by changing key
                      setCollectionsRefreshKey(prev => prev + 1);
                    }}
                  />

                  {/* Delete Artifacts Confirmation Modal */}
                  {showDeleteArtifactsModal && (
                    <div style={{
                      position: 'fixed',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      background: 'rgba(0, 0, 0, 0.5)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: 1000
                    }}>
                      <div style={{
                        background: 'var(--panel-bg)',
                        borderRadius: 12,
                        padding: 24,
                        width: '90%',
                        maxWidth: 500,
                        boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)'
                      }}>
                        <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 700, color: 'var(--danger)' }}>
                          ⚠️ Permanently Delete Artifacts?
                        </h3>

                        <div style={{
                          padding: 16,
                          background: 'var(--danger-bg)',
                          border: '1px solid var(--danger-border)',
                          borderRadius: 8,
                          marginBottom: 20
                        }}>
                          <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--danger-text)', fontWeight: 600 }}>
                            You are about to <strong>permanently delete {selectedArtifactIds.length} artifact(s)</strong>.
                          </p>
                          <p style={{ margin: 0, fontSize: 13, color: 'var(--danger-text)' }}>
                            This action <strong>CANNOT be undone</strong>. The artifacts will be removed from:
                          </p>
                          <ul style={{ margin: '8px 0 0 20px', fontSize: 13, color: 'var(--danger-text)' }}>
                            <li>All collections</li>
                            <li>All studies</li>
                            <li>The system database</li>
                          </ul>
                        </div>

                        <div style={{
                          padding: 12,
                          background: 'var(--bg)',
                          borderRadius: 8,
                          marginBottom: 20
                        }}>
                          <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                            💡 Did you mean to just remove from this collection?
                          </p>
                          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                            Use the "✂️ Remove from Collection" button instead to keep the artifacts in "My Artifacts".
                          </p>
                        </div>

                        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => setShowDeleteArtifactsModal(false)}
                            style={{
                              padding: '10px 20px',
                              borderRadius: 8,
                              border: '1px solid var(--border)',
                              background: 'var(--bg)',
                              color: 'var(--text)',
                              cursor: 'pointer',
                              fontSize: 14,
                              fontWeight: 500
                            }}
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => {
                              setShowDeleteArtifactsModal(false);
                              handleBulkDeleteArtifacts();
                            }}
                            style={{
                              padding: '10px 20px',
                              borderRadius: 8,
                              border: 'none',
                              background: 'var(--danger)',
                              color: 'white',
                              cursor: 'pointer',
                              fontSize: 14,
                              fontWeight: 600
                            }}
                          >
                            🗑️ Yes, Delete Permanently
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {selectedPanel === 'tasks' && (
              <div style={{ padding: 24, maxWidth: 1400, margin: '0 auto' }}>
                {tasksLoading ? (
                  <div style={{ textAlign: 'center', padding: 40 }}>
                    <div style={{ fontSize: 18, color: 'var(--muted)' }}>Loading tasks...</div>
                  </div>
                ) : myTasks.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 40 }}>
                    <div style={{ fontSize: 18, color: 'var(--muted)', marginBottom: 16 }}>No tasks created yet</div>
                    <p style={{ color: 'var(--muted)', marginBottom: 24 }}>
                      Create evaluation tasks using the "Configure Study Evaluation Task" menu
                    </p>
                    <button
                      onClick={() => setSelectedPanel('configure')}
                      style={{
                        padding: '12px 24px',
                        borderRadius: 8,
                        background: 'var(--accent)',
                        color: 'white',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: 14,
                        fontWeight: 600
                      }}
                    >
                      Go to Task Configuration
                    </button>
                  </div>
                ) : (
                  <div>
                    {/* Header with View Toggle */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                      <h3 style={{ margin: 0 }}>My Evaluation Tasks ({myTasks.length})</h3>
                      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                        {/* View Mode Toggle */}
                        <div style={{ 
                          display: 'flex', 
                          borderRadius: 8, 
                          overflow: 'hidden',
                          border: '1px solid var(--border)'
                        }}>
                          <button
                            onClick={() => setTaskViewMode('list')}
                            style={{
                              padding: '8px 16px',
                              background: taskViewMode === 'list' ? 'var(--accent)' : 'var(--panel-bg)',
                              color: taskViewMode === 'list' ? 'white' : 'var(--text)',
                              border: 'none',
                              cursor: 'pointer',
                              fontSize: 13,
                              fontWeight: 500,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            📋 List
                          </button>
                          <button
                            onClick={() => setTaskViewMode('grouped')}
                            style={{
                              padding: '8px 16px',
                              background: taskViewMode === 'grouped' ? 'var(--accent)' : 'var(--panel-bg)',
                              color: taskViewMode === 'grouped' ? 'white' : 'var(--text)',
                              border: 'none',
                              borderLeft: '1px solid var(--border)',
                              cursor: 'pointer',
                              fontSize: 13,
                              fontWeight: 500,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            📁 By Study
                          </button>
                        </div>
                        <button
                          onClick={() => setSelectedPanel('configure')}
                          style={{
                            padding: '10px 20px',
                            borderRadius: 8,
                            background: 'var(--accent)',
                            color: 'white',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: 14,
                            fontWeight: 600
                          }}
                        >
                          + Create New Task
                        </button>
                      </div>
                    </div>

                    {/* Filters (shared by both views) */}
                    <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
                      <input
                        type="text"
                        placeholder="Search tasks..."
                        value={taskSearch}
                        onChange={(e) => setTaskSearch(e.target.value)}
                        style={{
                          flex: 1,
                          padding: '10px 16px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--panel-bg)',
                          color: 'var(--text)',
                          fontSize: 14
                        }}
                      />
                      <select
                        value={taskTypeFilter}
                        onChange={(e) => setTaskTypeFilter(e.target.value)}
                        style={{
                          padding: '10px 16px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--panel-bg)',
                          color: 'var(--text)',
                          fontSize: 14,
                          cursor: 'pointer'
                        }}
                      >
                        <option value="">All Task Types</option>
                        <option value="side_by_side">Side by Side</option>
                        <option value="three_way">Three Way</option>
                        <option value="single_artifact">Single Artifact</option>
                        <option value="sequential">Sequential</option>
                        <option value="comparative">Comparative</option>
                      </select>
                    </div>

                    {/* Grouped View */}
                    {taskViewMode === 'grouped' ? (
                      <TaskStudyGroups
                        tasks={myTasks}
                        onPreviewTask={(task) => {
                          setPreviewTask(task);
                          setShowPreviewPanel(true);
                        }}
                        onEditTask={(task) => {
                          // Open TemplateLabBuilder in edit-task mode
                          setEditingTask(task);
                          setShowTaskEditor(true);
                        }}
                        searchTerm={taskSearch}
                        taskTypeFilter={taskTypeFilter}
                      />
                    ) : (
                      <>
                        {/* Tasks List */}
                        <div style={{ display: 'grid', gap: 16 }}>
                          {myTasks
                            .filter(task => {
                              const matchesSearch = !taskSearch ||
                                task.title?.toLowerCase().includes(taskSearch.toLowerCase()) ||
                                task.study_title?.toLowerCase().includes(taskSearch.toLowerCase()) ||
                                task.description?.toLowerCase().includes(taskSearch.toLowerCase());
                              const matchesType = !taskTypeFilter || task.task_type === taskTypeFilter;
                              return matchesSearch && matchesType;
                            })
                            .map(task => (
                              <div
                                key={task.id}
                                style={{
                                  background: 'var(--panel-bg)',
                                  borderRadius: 12,
                                  padding: 20,
                                  boxShadow: 'var(--card-shadow)',
                                  border: '1px solid var(--border)',
                                  cursor: 'pointer',
                                  transition: 'all 0.2s ease'
                                }}
                                onClick={() => {
                                  setPreviewTask(task);
                                  setShowPreviewPanel(true);
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.transform = 'translateY(-2px)';
                                  e.currentTarget.style.boxShadow = '0 8px 16px rgba(0, 0, 0, 0.15)';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.transform = 'translateY(0)';
                                  e.currentTarget.style.boxShadow = 'var(--card-shadow)';
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                                  <div style={{ flex: 1 }}>
                                    <h4 style={{ margin: 0, marginBottom: 8, fontSize: 16, fontWeight: 600 }}>
                                      {task.title}
                                    </h4>
                                    <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>
                                      Study: <span style={{ fontWeight: 500, color: 'var(--accent)' }}>{task.study_title}</span>
                                      {task.study_status && (
                                        <span style={{
                                          marginLeft: 8,
                                          padding: '2px 8px',
                                          borderRadius: 4,
                                          fontSize: 11,
                                          fontWeight: 600,
                                          background: task.study_status === 'draft' ? 'var(--hover-bg)' :
                                                      task.study_status === 'active' ? 'var(--info-bg)' :
                                                      task.study_status === 'in_progress' ? 'var(--info-bg)' :
                                                      task.study_status === 'paused' ? 'var(--warning-bg)' :
                                                      task.study_status === 'completed' ? 'var(--success-bg)' : 'var(--purple-bg)',
                                          color: task.study_status === 'draft' ? 'var(--text-secondary)' :
                                                 task.study_status === 'active' ? 'var(--primary-text)' :
                                                 task.study_status === 'in_progress' ? 'var(--primary-text)' :
                                                 task.study_status === 'paused' ? 'var(--warning-text)' :
                                                 task.study_status === 'completed' ? 'var(--success-text)' : 'var(--primary-dark)'
                                        }}>
                                          {task.study_status === 'in_progress' ? 'In Progress' : 
                                           task.study_status.charAt(0).toUpperCase() + task.study_status.slice(1)}
                                        </span>
                                      )}
                                    </div>
                                    {task.description && (
                                      <p style={{ margin: 0, fontSize: 14, color: 'var(--text)', lineHeight: 1.5 }}>
                                        {task.description}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                                  <div
                                    style={{
                                      display: 'inline-block',
                                      padding: '4px 12px',
                                      borderRadius: 6,
                                      background: task.task_type === 'side_by_side' ? 'var(--info-bg)' :
                                                 task.task_type === 'three_way' ? 'var(--warning-bg)' :
                                                 task.task_type === 'single_artifact' ? 'var(--success-bg)' :
                                                 task.task_type === 'comparative' ? 'var(--purple-bg)' : 'var(--purple-bg)',
                                      color: task.task_type === 'side_by_side' ? 'var(--primary-text)' :
                                             task.task_type === 'three_way' ? 'var(--warning-text)' :
                                             task.task_type === 'single_artifact' ? 'var(--success-text)' :
                                             task.task_type === 'comparative' ? 'var(--primary-dark)' : 'var(--indigo)',
                                      fontSize: 12,
                                      fontWeight: 600
                                    }}
                                  >
                                    {task.task_type === 'side_by_side' ? 'Side by Side' :
                                     task.task_type === 'three_way' ? 'Three Way' :
                                     task.task_type === 'single_artifact' ? 'Single Artifact' :
                                     task.task_type === 'sequential' ? 'Sequential' :
                                     task.task_type === 'comparative' ? 'Comparative' : task.task_type}
                                  </div>

                                  <div
                                    style={{
                                      display: 'inline-block',
                                      padding: '4px 12px',
                                      borderRadius: 6,
                                      background: 'var(--hover-bg)',
                                      color: 'var(--text-secondary)',
                                      fontSize: 12,
                                      fontWeight: 500
                                    }}
                                  >
                                    {task.artifacts?.length || 0} artifact{task.artifacts?.length !== 1 ? 's' : ''}
                                  </div>

                                  {task.time_limit != null && task.time_limit > 0 && (
                                    <div
                                      style={{
                                        display: 'inline-block',
                                        padding: '4px 12px',
                                        borderRadius: 6,
                                        background: 'var(--danger-bg)',
                                        color: 'var(--danger-text)',
                                        fontSize: 12,
                                        fontWeight: 500
                                      }}
                                    >
                                      ⏱️ {task.time_limit} min
                                    </div>
                                  )}
                                </div>

                                {task.created_at && (
                                  <div style={{ marginTop: 12, fontSize: 12, color: 'var(--muted)' }}>
                                    Created: {new Date(task.created_at).toLocaleDateString()}
                                  </div>
                                )}
                              </div>
                            ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Preview Modal */}
      {previewArtifact && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 20,
          }}
          onClick={() => {
            setPreviewArtifact(null);
            // Blob URL'lerini temizle
            if (artifactPreviewContent && typeof artifactPreviewContent === 'string' && artifactPreviewContent.startsWith('blob:')) {
              URL.revokeObjectURL(artifactPreviewContent);
            }
            setArtifactPreviewContent(null);
          }}
        >
          <div
            style={{
              background: 'var(--panel-bg)',
              borderRadius: 12,
              maxWidth: '90%',
              maxHeight: '90%',
              overflow: 'auto',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '2px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'var(--bg)',
                borderTopLeftRadius: 12,
                borderTopRightRadius: 12,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                  {previewArtifact.title || previewArtifact.name || `Artifact ${previewArtifact.id}`}
                </h3>
                <div style={{ marginTop: 4, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 8px',
                    borderRadius: 4,
                    fontSize: 11,
                    fontWeight: 600,
                    background: getArtifactColor(previewArtifact.type || 'other').bg,
                    color: getArtifactColor(previewArtifact.type || 'other').text
                  }}>
                    {getArtifactIcon(previewArtifact.type || 'other')} {getArtifactTypeLabel(previewArtifact.type || 'other')}
                  </span>
                  {previewArtifact.programming_language && (
                    <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {getProgrammingLanguageIcon(previewArtifact.programming_language)} {previewArtifact.programming_language}
                    </span>
                  )}
                  {previewArtifact.file_size && (
                    <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                      📦 {formatFileSize(previewArtifact.file_size)}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => {
                  setPreviewArtifact(null);
                  // Blob URL'lerini temizle
                  if (artifactPreviewContent && typeof artifactPreviewContent === 'string' && artifactPreviewContent.startsWith('blob:')) {
                    URL.revokeObjectURL(artifactPreviewContent);
                  }
                  setArtifactPreviewContent(null);
                }}
                style={{
                  padding: '8px 12px',
                  background: 'transparent',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 20,
                  color: 'var(--text)',
                }}
                title="Close"
              >
                ✕
              </button>
            </div>

            {/* Artifact Info */}
            {previewArtifact.description && (
              <div style={{ padding: '12px 20px', background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>{previewArtifact.description}</div>
              </div>
            )}

            {/* Tags */}
            {Array.isArray(previewArtifact.tags) && previewArtifact.tags.length > 0 && (
              <div style={{ padding: '12px 20px', background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {previewArtifact.tags.map((tag: any) => (
                    <span
                      key={tag.id || tag.tag_name || tag}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 4,
                        background: 'var(--info-bg)',
                        color: 'var(--primary-text)',
                        fontSize: 11,
                        fontWeight: 500,
                      }}
                    >
                      🏷️ {tag.tag_name || tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Preview Content */}
            <div style={{ padding: 20, minWidth: 600, maxWidth: 1200 }}>
              {/* Loading State */}
              {previewLoading && (
                <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>⏳</div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>Loading preview...</div>
                </div>
              )}

              {/* Unsupported File Type */}
              {!previewLoading && artifactPreviewContent === 'UNSUPPORTED' && (
                <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>📄</div>
                  <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Preview not available</div>
                  <div style={{ fontSize: 14 }}>This file type cannot be previewed. Please download to view.</div>
                </div>
              )}

              {/* PDF Preview - handles all files converted to PDF including images */}
              {!previewLoading && (() => {
                const filename = previewArtifact.file_path?.split('/').pop() || previewArtifact.filename || previewArtifact.title || '';
                const fileExt = filename.split('.').pop()?.toLowerCase() || '';
                const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt);
                
                if (typeof artifactPreviewContent === 'string' && artifactPreviewContent.startsWith('blob:')) {
                  return (
                    <div style={{ textAlign: 'center', minHeight: '60vh' }}>
                      <div style={{ width: '100%' }}>
                        <PdfAnnotationViewer 
                          artifactId={previewArtifact.id} 
                          fileUrl={artifactPreviewContent} 
                          initialPage={1} 
                          mode="viewer" 
                        />
                      </div>
                      <div style={{ marginTop: 12, fontSize: 13, color: 'var(--muted)' }}>
                        {isImage ? '🖼️ Image Preview (converted to PDF for annotations)' : '📄 PDF Document Preview'}
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Text/Code Preview */}
              {!previewLoading && artifactPreviewContent && typeof artifactPreviewContent === 'string' && !artifactPreviewContent.startsWith('blob:') && artifactPreviewContent !== 'UNSUPPORTED' && (
                <div
                  style={{
                    background: 'var(--code-bg)',
                    color: 'var(--code-text)',
                    padding: 16,
                    borderRadius: 8,
                    fontSize: 13,
                    fontFamily: "'Monaco', 'Menlo', 'Ubuntu Mono', monospace",
                    lineHeight: 1.6,
                    maxHeight: '60vh',
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--muted)', borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
                    📄 {previewArtifact.file_path?.split('/').pop() || previewArtifact.filename || 'Text File'} - Preview Mode
                  </div>
                  {artifactPreviewContent}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div
              style={{
                padding: '16px 20px',
                borderTop: '2px solid var(--border)',
                display: 'flex',
                gap: 12,
                justifyContent: 'flex-end',
                background: 'var(--bg)',
                borderBottomLeftRadius: 12,
                borderBottomRightRadius: 12,
              }}
            >
              <button
                onClick={() => {
                  setEditingArtifact(previewArtifact);
                  setPreviewArtifact(null);
                  // Blob URL'lerini temizle
                  if (artifactPreviewContent && typeof artifactPreviewContent === 'string' && artifactPreviewContent.startsWith('blob:')) {
                    URL.revokeObjectURL(artifactPreviewContent);
                  }
                  setArtifactPreviewContent(null);
                }}
                style={{
                  padding: '8px 16px',
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 500,
                  fontSize: 13,
                }}
              >
                ✏️ Edit
              </button>
              <button
                onClick={() => handleDownloadArtifact(previewArtifact)}
                style={{
                  padding: '8px 16px',
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 500,
                  fontSize: 13,
                }}
              >
                ⬇️ Download
              </button>
              <button
                onClick={() => {
                  if (confirm('Are you sure you want to delete this artifact?')) {
                    handleDeleteArtifact(previewArtifact.id);
                    setPreviewArtifact(null);
                    // Blob URL'lerini temizle
                    if (artifactPreviewContent && typeof artifactPreviewContent === 'string' && artifactPreviewContent.startsWith('blob:')) {
                      URL.revokeObjectURL(artifactPreviewContent);
                    }
                    setArtifactPreviewContent(null);
                  }
                }}
                style={{
                  padding: '8px 16px',
                  background: 'var(--danger)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 500,
                  fontSize: 13,
                }}
              >
                🗑️ Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Artifact Comparison Panel */}
      {showComparisonPanel && comparisonTask && (
        <ArtifactComparisonPanel
          task={comparisonTask}
          onClose={() => {
            setShowComparisonPanel(false);
            setComparisonTask(null);
          }}
          onUpdate={(updatedTask) => {
            setComparisonTask(updatedTask);
            // Update the task in the evaluationTasks list
            setEvaluationTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));
          }}
          allArtifacts={allArtifacts}
        />
      )}

      {/* Add Task to Study Modal */}
      {showAddToStudyModal && taskToAddToStudy && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: 12,
            padding: 24,
            maxWidth: 500,
            width: '90%',
            boxShadow: '0 10px 40px rgba(0,0,0,0.3)'
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 20 }}>
              Add Task to Study
            </h3>
            
            <div style={{ marginBottom: 20 }}>
              <p style={{ margin: '0 0 12px 0', color: 'var(--muted)', fontSize: 14 }}>
                Task: <strong>{taskToAddToStudy.title}</strong>
              </p>
              
              <label style={{
                display: 'block',
                fontSize: 14,
                fontWeight: 600,
                marginBottom: 8,
                color: 'var(--text)'
              }}>
                Select Study:
              </label>
              
              <select
                value={selectedStudyForTask || ''}
                onChange={(e) => setSelectedStudyForTask(Number(e.target.value))}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  fontSize: 14,
                  background: 'var(--bg)',
                  color: 'var(--text)'
                }}
              >
                <option value="">Choose a study...</option>
                {studies.map((study: any) => (
                  <option key={study.id} value={study.id}>
                    {study.title}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button
                onClick={() => {
                  setShowAddToStudyModal(false);
                  setTaskToAddToStudy(null);
                  setSelectedStudyForTask(null);
                }}
                style={{
                  padding: '8px 16px',
                  background: 'transparent',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 14
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmAddTaskToStudy}
                disabled={!selectedStudyForTask}
                style={{
                  padding: '8px 16px',
                  background: selectedStudyForTask ? 'var(--primary)' : 'var(--disabled-bg)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: selectedStudyForTask ? 'pointer' : 'not-allowed',
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                Add to Study
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Study Selection Modal for Quiz Creation */}
      {showStudySelectionModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: 12,
            padding: 24,
            maxWidth: 500,
            width: '90%',
            boxShadow: '0 10px 40px rgba(0,0,0,0.3)'
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 20 }}>
              Select Study for Quiz Creation
            </h3>
            
            <div style={{ marginBottom: 20 }}>
              <label style={{
                display: 'block',
                fontSize: 14,
                fontWeight: 600,
                marginBottom: 8,
                color: 'var(--text)'
              }}>
                Select Study:
              </label>
              
              <select
                value={selectedStudyForQuiz || ''}
                onChange={(e) => setSelectedStudyForQuiz(Number(e.target.value))}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  fontSize: 14,
                  background: 'var(--bg)',
                  color: 'var(--text)'
                }}
              >
                <option value="">Choose a study...</option>
                {studies.map((study: any) => (
                  <option key={study.id} value={study.id}>
                    {study.title}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button
                onClick={() => {
                  setShowStudySelectionModal(false);
                  setSelectedStudyForQuiz(null);
                }}
                style={{
                  padding: '8px 16px',
                  background: 'transparent',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 14
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (selectedStudyForQuiz) {
                    const selectedStudy = studies.find(s => s.id === selectedStudyForQuiz);
                    setOpenedStudy(selectedStudy || null);
                    setCurrentQuiz(null);
                    setQuizQuestions([]);
                    setSelectedPanel('createQuiz');
                    setShowStudySelectionModal(false);
                    setSelectedStudyForQuiz(null);
                  }
                }}
                disabled={!selectedStudyForQuiz}
                style={{
                  padding: '8px 16px',
                  background: selectedStudyForQuiz ? 'var(--primary)' : 'var(--disabled-bg)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: selectedStudyForQuiz ? 'pointer' : 'not-allowed',
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                Create Quiz
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quiz Selection Modal for Study */}
      {showQuizSelectionModal && openedStudy && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: 12,
            padding: 24,
            maxWidth: 600,
            width: '90%',
            maxHeight: '80vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 10px 40px rgba(0,0,0,0.3)'
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 20 }}>
              Add Quiz to Study: {openedStudy.title}
            </h3>
            
            <div style={{ marginBottom: 20 }}>
              <p style={{ margin: '0 0 12px 0', color: 'var(--muted)', fontSize: 14 }}>
                Select a quiz to add to this study (only one quiz can be active at a time):
              </p>
              
              <div style={{
                maxHeight: '300px',
                overflowY: 'auto',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '8px'
              }}>
                {quizzes.map((quiz: Quiz) => (
                  <div key={quiz.id} style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '8px',
                    borderBottom: '1px solid var(--border)',
                    background: selectedQuizIdForStudy === quiz.id ? 'var(--accent-light)' : 'transparent'
                  }}>
                    <input
                      type="radio"
                      name="quizSelection"
                      id={`quiz-${quiz.id}`}
                      checked={selectedQuizIdForStudy === quiz.id}
                      onChange={() => setSelectedQuizIdForStudy(quiz.id)}
                      style={{ marginRight: '12px' }}
                    />
                    <label htmlFor={`quiz-${quiz.id}`} style={{
                      flex: 1,
                      cursor: 'pointer',
                      margin: 0,
                      display: 'flex',
                      flexDirection: 'column'
                    }}>
                      <span style={{ fontWeight: 600, color: 'var(--text)' }}>{quiz.title}</span>
                      <span style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                        {quiz.description} • {quiz.question_count} questions
                      </span>
                    </label>
                  </div>
                ))}
                {quizzes.length === 0 && (
                  <div style={{ textAlign: 'center', color: 'var(--muted)', padding: '20px' }}>
                    No quizzes available. Create your first quiz below.
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 'auto' }}>
              <button
                onClick={() => {
                  setShowQuizSelectionModal(false);
                  setSelectedQuizIdForStudy(null);
                }}
                style={{
                  padding: '8px 16px',
                  background: 'transparent',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 14
                }}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (selectedQuizIdForStudy) {
                    await handleAddQuizToStudy(selectedQuizIdForStudy);
                  }
                  setShowQuizSelectionModal(false);
                  setSelectedQuizIdForStudy(null);
                }}
                disabled={!selectedQuizIdForStudy}
                style={{
                  padding: '8px 16px',
                  background: selectedQuizIdForStudy ? 'var(--primary)' : 'var(--disabled-bg)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: selectedQuizIdForStudy ? 'pointer' : 'not-allowed',
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                Add Selected Quiz
              </button>
              <button
                onClick={() => {
                  setShowQuizSelectionModal(false);
                  setSelectedQuizIdForStudy(null);
                  setSelectedPanel('createQuiz');
                }}
                style={{
                  padding: '8px 16px',
                  background: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                + Create New Quiz
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Participants Panel */}
      {viewingParticipants && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.3)',
          zIndex: 1100,
          overflow: 'auto'
        }}>
          <ViewParticipantsPanel
            studyId={viewingParticipants.id}
            studyTitle={viewingParticipants.title}
            onClose={() => setViewingParticipants(null)}
          />
        </div>
      )}

      {/* Task Preview Modal - with Participant Preview */}
      {showPreviewPanel && previewTask && (
        <TaskPreviewModal
          task={previewTask}
          onClose={() => {
            setShowPreviewPanel(false);
            setPreviewTask(null);
          }}
          onEdit={(task) => {
            // Open TemplateLabBuilder in edit-task mode
            setShowPreviewPanel(false);
            setPreviewTask(null);
            setEditingTask(task);
            setShowTaskEditor(true);
          }}
          allArtifacts={allArtifacts}
        />
      )}

      {/* Task Editor Modal - Full screen TemplateLabBuilder for editing tasks */}
      {showTaskEditor && editingTask && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'var(--bg)',
          zIndex: 1000,
          overflow: 'auto',
          padding: '24px'
        }}>
          <TemplateLabBuilder
            existingTask={editingTask}
            mode="edit-task"
            onSaved={() => {
              setShowTaskEditor(false);
              setEditingTask(null);
              // Refresh studies and tasks to update data
              refreshStudies();
              refreshEvaluationTasks();
            }}
            onCancel={() => {
              setShowTaskEditor(false);
              setEditingTask(null);
            }}
          />
        </div>
      )}

      {/* Direct Task Creator Modal - Full screen TemplateLabBuilder for creating new tasks with study pre-selected */}
      {showDirectTaskCreator && directTaskStudyId && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'var(--bg)',
          zIndex: 1000,
          overflow: 'auto',
          padding: '24px'
        }}>
          <TemplateLabBuilder
            mode="create-task"
            studyId={directTaskStudyId}
            studyTitle={directTaskStudyTitle}
            onSaved={() => {
              setShowDirectTaskCreator(false);
              setDirectTaskStudyId(null);
              setDirectTaskStudyTitle('');
              // Refresh studies and tasks to update data
              refreshStudies();
              refreshEvaluationTasks();
            }}
            onCancel={() => {
              setShowDirectTaskCreator(false);
              setDirectTaskStudyId(null);
              setDirectTaskStudyTitle('');
            }}
          />
        </div>
      )}

      {/* Edit Quiz Modal - moved outside of selectedPanel condition */}
      {quizToEdit && (
        <EditQuizModal
          quiz={quizToEdit}
          onClose={() => setQuizToEdit(null)}
          onSave={async (updated) => {
            // Update quiz in the list
            setQuizzes(prev => prev.map(q => q.id === quizToEdit.id ? { ...q, ...updated } : q));
          }}
        />
      )}

      {/* Quiz Results Modal - moved outside of selectedPanel condition */}
      {quizToShowResults && (
        <QuizResultsPage
          quizId={quizToShowResults.id}
          quizTitle={quizToShowResults.title}
          quizDescription={quizToShowResults.description}
          studyTitle={quizToShowResults.study_title}
          passingThreshold={quizToShowResults.passing_threshold || 70}
          onClose={() => setQuizToShowResults(null)}
        />
      )}

      {/* Add Quiz Modal */}
      {showAddQuizModal && openedStudy && (
        <AddQuizModal
          isOpen={showAddQuizModal}
          studyId={openedStudy.id}
          onClose={() => setShowAddQuizModal(false)}
          onQuizAdded={() => {
            setShowAddQuizModal(false)
            // Optionally refresh the study or show a success message
          }}
        />
      )}

      {/* View Quiz Modal */}
      {showViewQuizModal && openedStudy && (
        <ViewQuizModal
          isOpen={showViewQuizModal}
          studyId={openedStudy.id}
          onClose={() => setShowViewQuizModal(false)}
        />
      )}

      {/* Reviewer Invite Modal */}
      {showReviewerInviteModal && studyToInviteReviewers && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: 12,
            maxWidth: 900,
            width: '90%',
            maxHeight: '90vh',
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>👨‍🏫 Invite Reviewers to {studyToInviteReviewers.title}</h2>
              <button
                onClick={() => {
                  setShowReviewerInviteModal(false);
                  setStudyToInviteReviewers(null);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: 24,
                  cursor: 'pointer',
                  color: 'var(--text)',
                  padding: '0 8px'
                }}
              >
                ×
              </button>
            </div>
            <div style={{ padding: 20, background: 'var(--panel-bg)' }}>
              <ReviewerInvitePanel
                studyId={Number(studyToInviteReviewers.id)}
                onCancel={() => {
                  setShowReviewerInviteModal(false);
                  setStudyToInviteReviewers(null);
                }}
                onInvited={(count) => {
                  setShowReviewerInviteModal(false);
                  setStudyToInviteReviewers(null);
                  addNotification(`Successfully invited ${count} reviewer(s)!`, 'success');
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Participant Invite Modal with Advanced Search */}
      {showInviteModal && studyToInvite && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'var(--panel-bg)',
            borderRadius: 12,
            maxWidth: 1000,
            width: '95%',
            height: '90vh',
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexShrink: 0
            }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>👥 Invite Participants to {studyToInvite.title}</h2>
              <button
                onClick={() => {
                  setShowInviteModal(false);
                  setStudyToInvite(null);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: 24,
                  cursor: 'pointer',
                  color: 'var(--text)',
                  padding: '0 8px'
                }}
              >
                ×
              </button>
            </div>
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <ParticipantSearchPanel
                studyId={studyToInvite.id}
                onSelect={(participants) => {
                  setSelectedParticipants(participants.map(p => p.user_id));
                }}
                selectedParticipants={selectedParticipants}
                onInvite={async (emails) => {
                  try {
                    const token = getAuthToken();
                    const res = await fetch(`${API}/api/studies/${studyToInvite.id}/invite/`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        'X-User-Id': token,
                      },
                      body: JSON.stringify({ participant_emails: emails }),
                    });

                    if (res.ok) {
                      const result = await res.json();
                      let message = `Successfully invited ${result.invited_count} participant(s)!`;
                      if (result.already_invited?.length > 0) {
                        message += `\n\nAlready invited: ${result.already_invited.join(', ')}`;
                      }
                      addNotification(message, 'success');
                      setShowInviteModal(false);
                      setStudyToInvite(null);
                      setSelectedParticipants([]);
                    } else {
                      const error = await res.json();
                      addNotification(`Failed: ${error.detail || 'Unknown error'}`, 'error');
                    }
                  } catch (err: any) {
                    addNotification(`Error: ${err.message}`, 'error');
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Quiz Selection Modal */}
      <QuizSelectionModal
        isOpen={showSelectQuizModal}
        quizzes={selectedStudyQuizzes}
        onSelect={(quiz) => {
          setShowSelectQuizModal(false)
          setQuizForTaking(quiz)
          // Optionally fetch questions if needed
          setSelectedPanel('quizTaking')
        }}
        onClose={() => setShowSelectQuizModal(false)}
        studyId={openedStudy?.id || 0}
      />
    </div>
  )
}

const headerStyles = {
  root: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 18px',
    background: 'var(--menu-bg)',
    color: 'var(--menu-text)',
  } as React.CSSProperties,
  left: { display: 'flex', alignItems: 'center' } as React.CSSProperties,
  center: { flex: 1, display: 'flex', justifyContent: 'center' } as React.CSSProperties,
  right: { display: 'flex', gap: 12, alignItems: 'center' } as React.CSSProperties,
  search: { width: 480, padding: 8, borderRadius: 6, border: 'none' } as React.CSSProperties,
  newBtn: { background: 'var(--success)', color: 'var(--panel-bg)', padding: '6px 10px', borderRadius: 6, border: 'none' } as React.CSSProperties,
  avatar: { width: 32, height: 32, borderRadius: 6, background: 'rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' } as React.CSSProperties,
  iconBtn: { background: 'transparent', border: 'none', color: 'var(--menu-text)', fontSize: 18, cursor: 'pointer' } as React.CSSProperties,
}

const mainStyles = {
  container: { display: 'flex', gap: 20, padding: 20 } as React.CSSProperties,
  sidebar: { width: 260, minWidth: 260, flexShrink: 0 } as React.CSSProperties,
  content: { flex: 1, minWidth: 0, overflow: 'hidden' } as React.CSSProperties,
}

const sideStyles = {
  navCard: { 
    background: 'var(--panel-bg)', 
    padding: 20, 
    borderRadius: 16, 
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)',
    border: '1px solid var(--border)',
  } as React.CSSProperties,
  navBtn: { 
    padding: '10px 14px', 
    borderRadius: 10, 
    border: '1px solid var(--border)', 
    background: 'var(--panel-bg)', 
    cursor: 'pointer', 
    textAlign: 'left',
    transition: 'all 0.2s ease',
  } as React.CSSProperties,
  sectionTitle: { 
    display: 'flex', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    padding: '12px 14px', 
    cursor: 'pointer', 
    borderRadius: 10, 
    background: 'var(--bg)',
    fontWeight: 500,
    fontSize: 14,
    transition: 'all 0.2s ease',
    border: '1px solid transparent',
  } as React.CSSProperties,
  subItem: { 
    padding: '10px 14px', 
    borderRadius: 8, 
    background: 'var(--panel-bg)', 
    border: '1px solid var(--border)', 
    textAlign: 'left', 
    cursor: 'pointer',
    fontSize: 13,
    transition: 'all 0.2s ease',
  } as React.CSSProperties,
}

const contentStyles = {
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as React.CSSProperties,
  filterBtn: { marginLeft: 8, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--panel-bg)' } as React.CSSProperties,
  repoCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, marginBottom: 12, boxShadow: 'var(--card-shadow)' } as React.CSSProperties,
  panelCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)', marginBottom: 12 } as React.CSSProperties,
  primaryBtn: { padding: '8px 12px', background: 'var(--link)', color: 'var(--panel-bg)', border: 'none', borderRadius: 8, cursor: 'pointer' } as React.CSSProperties,
  secondaryBtn: { padding: '8px 12px', background: 'var(--bg)', color: 'var(--link)', border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer' } as React.CSSProperties,
  studyCard: { background: 'var(--panel-bg)', padding: 16, borderRadius: 8, boxShadow: 'var(--card-shadow)', cursor: 'pointer', display: 'flex', flexDirection: 'column', minHeight: 160, transition: 'box-shadow 0.2s, transform 0.2s' } as React.CSSProperties,
}

const profileMenuStyles = {
  menu: {
    position: 'absolute',
    right: 0,
    top: 40,
    background: 'var(--panel-bg)',
    borderRadius: 8,
    boxShadow: 'var(--card-shadow)',
    padding: 8,
    minWidth: 180,
    zIndex: 40,
  } as React.CSSProperties,
  item: {
    display: 'block',
    width: '100%',
    textAlign: 'left',
    padding: '8px 10px',
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
  } as React.CSSProperties,
}

const notificationStyles = {
  panel: {
    position: 'absolute',
    right: 20,
    top: 64,
    width: 400,
    maxHeight: 600,
    background: 'var(--panel-bg)',
    borderRadius: 12,
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
    border: '1px solid var(--border)',
    zIndex: 50,
    overflow: 'hidden',
  } as React.CSSProperties,
  header: { 
    padding: '14px 16px', 
    borderBottom: '1px solid var(--border)', 
    fontWeight: 700,
    fontSize: 16,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.05) 0%, rgba(59, 130, 246, 0.05) 100%)',
    color: 'var(--text)'
  } as React.CSSProperties,
  body: { 
    maxHeight: 540,
    overflowY: 'auto',
  } as React.CSSProperties,
}
