import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import PdfAnnotationViewer from './PdfAnnotationViewer';
import dynamic from 'next/dynamic';

// Dynamically import Monaco Editor
const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

// Language detection based on file extension
const getLanguageFromFilename = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const languageMap: { [key: string]: string } = {
    'js': 'javascript', 'jsx': 'javascript', 'ts': 'typescript', 'tsx': 'typescript',
    'py': 'python', 'java': 'java', 'c': 'c', 'cpp': 'cpp', 'cc': 'cpp',
    'h': 'c', 'hpp': 'cpp', 'cs': 'csharp', 'go': 'go', 'rs': 'rust',
    'rb': 'ruby', 'php': 'php', 'swift': 'swift', 'kt': 'kotlin',
    'scala': 'scala', 'r': 'r', 'sql': 'sql', 'html': 'html', 'css': 'css',
    'scss': 'scss', 'json': 'json', 'xml': 'xml', 'yaml': 'yaml', 'yml': 'yaml',
    'md': 'markdown', 'sh': 'shell', 'bash': 'shell', 'txt': 'plaintext',
  };
  return languageMap[ext] || 'plaintext';
};

// Only programming languages should use Monaco Editor
// Text files like txt, md should remain as PDF for annotation support
const isCodeFile = (filename: string): boolean => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const codeExtensions = [
    'py', 'js', 'jsx', 'ts', 'tsx', 'java', 'c', 'cpp', 'cc', 'h', 'hpp',
    'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala'
  ];
  return codeExtensions.includes(ext);
};

interface Artifact {
  id: number;
  title: string;
  filename: string;
  type: string;
  description?: string;
  file_size?: number;
}

interface EvaluationTask {
  id: number;
  title: string;
  description: string;
  task_type: string;
  comparison_mode: string;
  max_artifacts: number;
  blinded: boolean;
  rating_scale: string;
  instructions: string;
  artifacts?: Artifact[];
}

interface ArtifactComparisonProps {
  task: EvaluationTask;
  onClose: () => void;
  onUpdate: (updatedTask: EvaluationTask) => void;
  allArtifacts: Artifact[];
}

const ArtifactComparison: React.FC<ArtifactComparisonProps> = ({
  task,
  onClose,
  onUpdate,
  allArtifacts
}) => {
  const [editingTask, setEditingTask] = useState<EvaluationTask>(task);
  const [selectedArtifacts, setSelectedArtifacts] = useState<Artifact[]>(task.artifacts || []);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [comparisonView, setComparisonView] = useState<number>(1); // 1, 2, or 3 way comparison
  const [artifactContents, setArtifactContents] = useState<{[key: number]: string}>({});
  const [isEditing, setIsEditing] = useState(false);
  const scrollRefs = useRef<(HTMLDivElement | null)[]>([]);

  const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  // Get auth token
  const getAuthToken = () => {
    try { return localStorage.getItem('userId') || '' } catch { return '' }
  };

  // Update task when editingTask changes
  useEffect(() => {
    onUpdate(editingTask);
  }, [editingTask, onUpdate]);

  // Load artifact content
  const loadArtifactContent = async (artifact: Artifact) => {
    if (artifactContents[artifact.id]) return; // Already loaded

    try {
      const token = getAuthToken();
      const filename = artifact.filename || artifact.title || '';
      const fileExt = filename.split('.').pop()?.toLowerCase() || '';

      // For images, we don't need to load content
      // Fetch preview and decide based on content-type (server may convert files to PDF)
      const res = await fetch(`${API}/api/artifacts/${artifact.id}/preview`, {
        headers: token ? { 'X-User-Id': token } : {},
      });

      if (!res.ok) return;

      const contentType = (res.headers.get('Content-Type') || '').toLowerCase();

      if (contentType.includes('pdf')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }));
        return;
      }

      if (contentType.startsWith('image/')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setArtifactContents(prev => ({ ...prev, [artifact.id]: blobUrl }));
        return;
      }

      try {
        const text = await res.text();
        setArtifactContents(prev => ({ ...prev, [artifact.id]: text }));
      } catch (e) {
        // ignore
      }
    } catch (err) {
      console.error('Error loading artifact content:', err);
    }
  };

  // Load content for selected artifacts
  useEffect(() => {
    selectedArtifacts.forEach(artifact => loadArtifactContent(artifact));
  }, [selectedArtifacts]);

  // Handle artifact selection
  const handleArtifactSelect = (artifact: Artifact) => {
    setSelectedArtifacts(prev => {
      const isSelected = prev.some(a => a.id === artifact.id);
      if (isSelected) {
        return prev.filter(a => a.id !== artifact.id);
      } else {
        if (prev.length < editingTask.max_artifacts) {
          return [...prev, artifact];
        }
        return prev;
      }
    });
  };

  // Filter artifacts
  const filteredArtifacts = allArtifacts.filter(artifact => {
    const matchesSearch = artifact.title.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter ? artifact.type === typeFilter : true;
    return matchesSearch && matchesType;
  });

  // Handle synchronized scrolling
  const handleScroll = (index: number) => {
    const ref = scrollRefs.current[index];
    if (ref) {
      const { scrollTop } = ref;
      scrollRefs.current.forEach((otherRef, i) => {
        if (i !== index && otherRef) {
          otherRef.scrollTop = scrollTop;
        }
      });
    }
  };

  // Render artifact content
  const renderArtifactContent = (artifact: Artifact) => {
    const filename = artifact.filename || artifact.title || '';
    const fileExt = filename.split('.').pop()?.toLowerCase() || '';
    const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].includes(fileExt);
    const isCode = isCodeFile(filename);
    const language = getLanguageFromFilename(filename);
    const content = artifactContents[artifact.id];

    if (isImage) {
      return (
        <div className="relative w-full h-full">
          <Image
            src={`${API}/api/artifacts/${artifact.id}/preview`}
            alt={artifact.title}
            layout="fill"
            objectFit="contain"
          />
        </div>
      );
    }

    if (content && typeof content === 'string' && content.startsWith('blob:')) {
      // Blob URL from server (likely a PDF) — render with PDF viewer
      return (
        <div style={{ width: '100%', minHeight: 400 }}>
          <PdfAnnotationViewer artifactId={artifact.id} fileUrl={content} initialPage={1} />
        </div>
      );
    }

    // Code file - use Monaco Editor
    if (content && isCode) {
      return (
        <div style={{ height: '100%', minHeight: '400px' }}>
          <MonacoEditor
            height="100%"
            language={language}
            value={content}
            theme="vs-dark"
            options={{
              readOnly: true,
              minimap: { enabled: true },
              fontSize: 13,
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              wordWrap: 'on',
              automaticLayout: true,
              folding: true,
            }}
          />
        </div>
      );
    }

    // Plain text content
    if (content) {
      return (
        <pre style={{
          margin: 0,
          fontSize: '13px',
          fontFamily: 'Monaco, Menlo, "Courier New", monospace',
          background: 'var(--code-bg)',
          color: 'var(--code-text)',
          padding: '16px',
          borderRadius: '4px',
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
          lineHeight: '1.5'
        }}>
          {content}
        </pre>
      );
    }

    return (
      <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)', fontSize: '14px' }}>
        ⏳ Loading content...
      </div>
    );
  };

  // Handle form input changes
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEditingTask(prev => ({ ...prev, [name]: value }));
  };

  // Handle checkbox changes
  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = e.target;
    setEditingTask(prev => ({ ...prev, [name]: checked }));
  };

  // Save changes
  const handleSaveChanges = () => {
    onUpdate({ ...editingTask, artifacts: selectedArtifacts });
    setIsEditing(false);
  };

  const getGridCols = () => {
    switch (comparisonView) {
      case 1: return 'grid-cols-1';
      case 2: return 'grid-cols-2';
      case 3: return 'grid-cols-3';
      default: return 'grid-cols-1';
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-gray-800 text-white rounded-lg shadow-lg w-full max-w-6xl h-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-gray-700 flex justify-between items-center">
          <h2 className="text-2xl font-bold">{isEditing ? 'Edit Evaluation Task' : 'Preview Comparison Task'}</h2>
          <div className="flex items-center space-x-4">
            {isEditing ? (
              <>
                <button onClick={handleSaveChanges} className="bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-4 rounded">
                  Save Changes
                </button>
                <button onClick={() => setIsEditing(false)} className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded">
                  Cancel
                </button>
              </>
            ) : (
              <button onClick={() => setIsEditing(true)} className="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded">
                Edit Task
              </button>
            )}
            <button onClick={onClose} className="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded">
              Close
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-grow flex overflow-hidden">
          {/* Left Panel: Task Details & Artifacts */}
          <div className="w-1/3 p-4 overflow-y-auto border-r border-gray-700">
            {isEditing ? (
              <div>
                <h3 className="text-xl font-semibold mb-4">Task Details</h3>
                <div className="mb-4">
                  <label className="block text-sm font-medium mb-1">Title</label>
                  <input
                    type="text"
                    name="title"
                    value={editingTask.title}
                    onChange={handleInputChange}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium mb-1">Description</label>
                  <textarea
                    name="description"
                    value={editingTask.description}
                    onChange={handleInputChange}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                    rows={3}
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium mb-1">Instructions</label>
                  <textarea
                    name="instructions"
                    value={editingTask.instructions}
                    onChange={handleInputChange}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                    rows={3}
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium mb-1">Comparison Mode</label>
                  <select
                    name="comparison_mode"
                    value={editingTask.comparison_mode}
                    onChange={handleInputChange}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  >
                    <option value="1-way">1-way</option>
                    <option value="2-way">2-way</option>
                    <option value="3-way">3-way</option>
                  </select>
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium mb-1">Max Artifacts</label>
                  <input
                    type="number"
                    name="max_artifacts"
                    value={editingTask.max_artifacts}
                    onChange={handleInputChange}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium mb-1">Rating Scale</label>
                  <select
                    name="rating_scale"
                    value={editingTask.rating_scale}
                    onChange={handleInputChange}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  >
                    <option value="1-5">1-5</option>
                    <option value="1-10">1-10</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div className="flex items-center mb-4">
                  <input
                    type="checkbox"
                    name="blinded"
                    checked={editingTask.blinded}
                    onChange={handleCheckboxChange}
                    className="h-4 w-4 text-blue-500 bg-gray-700 border-gray-600 rounded"
                  />
                  <label className="ml-2 text-sm">Blinded Evaluation</label>
                </div>

                <h3 className="text-xl font-semibold mb-4 mt-6">Select Artifacts</h3>
                <div className="mb-4">
                  <input
                    type="text"
                    placeholder="Search artifacts..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  />
                </div>
                <div className="mb-4">
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  >
                    <option value="">All Types</option>
                    {/* Populate with actual artifact types */}
                    <option value="image">Image</option>
                    <option value="text">Text</option>
                    <option value="pdf">PDF</option>
                  </select>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {filteredArtifacts.map(artifact => (
                    <div
                      key={artifact.id}
                      className={`p-2 rounded cursor-pointer ${selectedArtifacts.some(a => a.id === artifact.id) ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-600'}`}
                      onClick={() => handleArtifactSelect(artifact)}
                    >
                      {artifact.title}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <h3 className="text-xl font-semibold mb-2">Task Details</h3>
                <p><strong>Title:</strong> {editingTask.title}</p>
                <p><strong>Description:</strong> {editingTask.description}</p>
                <p><strong>Instructions:</strong> {editingTask.instructions}</p>
                <p><strong>Comparison Mode:</strong> {editingTask.comparison_mode}</p>
                <p><strong>Max Artifacts:</strong> {editingTask.max_artifacts}</p>
                <p><strong>Rating Scale:</strong> {editingTask.rating_scale}</p>
                <p><strong>Blinded:</strong> {editingTask.blinded ? 'Yes' : 'No'}</p>
                
                <h3 className="text-xl font-semibold mt-4 mb-2">Selected Artifacts</h3>
                <div className="space-y-2">
                  {selectedArtifacts.map(artifact => (
                    <div key={artifact.id} className="p-2 rounded bg-gray-700">
                      {artifact.title}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Artifact Comparison View */}
          <div className="w-2/3 p-4 flex flex-col overflow-hidden">
            <div className="mb-4 flex justify-center items-center space-x-4">
              <span className="font-semibold">Comparison View:</span>
              <button onClick={() => setComparisonView(1)} className={`px-3 py-1 rounded ${comparisonView === 1 ? 'bg-blue-600' : 'bg-gray-600'}`}>1-way</button>
              <button onClick={() => setComparisonView(2)} className={`px-3 py-1 rounded ${comparisonView === 2 ? 'bg-blue-600' : 'bg-gray-600'}`}>2-way</button>
              <button onClick={() => setComparisonView(3)} className={`px-3 py-1 rounded ${comparisonView === 3 ? 'bg-blue-600' : 'bg-gray-600'}`}>3-way</button>
            </div>
            <div className={`flex-grow grid ${getGridCols()} gap-4 overflow-hidden`}>
              {selectedArtifacts.slice(0, comparisonView).map((artifact, index) => (
                <div key={artifact.id} className="bg-gray-900 rounded-lg flex flex-col overflow-hidden">
                  <div className="p-2 border-b border-gray-700">
                    <h4 className="font-bold text-center">{editingTask.blinded ? `Artifact ${index + 1}` : artifact.title}</h4>
                  </div>
                  <div
                    ref={el => scrollRefs.current[index] = el}
                    onScroll={() => handleScroll(index)}
                    className="p-4 overflow-auto flex-grow"
                  >
                    {renderArtifactContent(artifact)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ArtifactComparison;
