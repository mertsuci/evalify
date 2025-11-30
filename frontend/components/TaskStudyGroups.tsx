import React, { useState, useMemo } from 'react';

// Types
export type StudyStatus = 'draft' | 'active' | 'in_progress' | 'paused' | 'completed' | 'archived';

export interface TaskArtifact {
  id: number;
  title: string;
  filename: string;
  type: string;
  description?: string;
  file_size?: number;
}

export interface EvaluationTask {
  id: number;
  study_id: number;
  study_title: string;
  study_status?: StudyStatus;
  title: string;
  description: string;
  task_type: 'side_by_side' | 'three_way' | 'single_artifact' | 'sequential' | 'comparative';
  evaluation_method?: string;
  comparison_mode?: string;
  time_limit?: number;
  instructions?: string;
  artifacts?: TaskArtifact[];
  created_at?: string;
  updated_at?: string;
}

export interface StudyGroup {
  study_id: number;
  study_title: string;
  study_status: StudyStatus;
  tasks: EvaluationTask[];
}

interface TaskStudyGroupsProps {
  tasks: EvaluationTask[];
  onPreviewTask: (task: EvaluationTask) => void;
  onEditTask: (task: EvaluationTask) => void;
  searchTerm: string;
  taskTypeFilter: string;
}

// Helper function to get status badge styling
const getStatusBadge = (status: StudyStatus) => {
  const statusConfig: Record<StudyStatus, { bg: string; color: string; text: string; icon: string }> = {
    draft: { bg: '#f3f4f6', color: '#4b5563', text: 'Draft', icon: '📝' },
    active: { bg: '#dcfce7', color: '#166534', text: 'Active', icon: '🟢' },
    in_progress: { bg: '#dbeafe', color: '#1e40af', text: 'In Progress', icon: '🔄' },
    paused: { bg: '#fef3c7', color: '#92400e', text: 'Paused', icon: '⏸️' },
    completed: { bg: '#e0e7ff', color: '#4338ca', text: 'Completed', icon: '✅' },
    archived: { bg: '#f3f4f6', color: '#6b7280', text: 'Archived', icon: '📦' },
  };
  return statusConfig[status] || statusConfig.draft;
};

// Helper function to get task type badge styling
const getTaskTypeBadge = (taskType: string) => {
  const typeConfig: Record<string, { bg: string; color: string; text: string; icon: string }> = {
    'side_by_side': { bg: '#dbeafe', color: '#1e40af', text: 'Side by Side', icon: '🔄' },
    'three_way': { bg: '#fef3c7', color: '#92400e', text: 'Three Way', icon: '🔺' },
    'single_artifact': { bg: '#d1fae5', color: '#065f46', text: 'Single Artifact', icon: '📄' },
    'sequential': { bg: '#e0e7ff', color: '#4338ca', text: 'Sequential', icon: '➡️' },
    'comparative': { bg: '#fce7f3', color: '#9d174d', text: 'Comparative', icon: '📊' },
  };
  return typeConfig[taskType] || { bg: '#f3f4f6', color: '#4b5563', text: taskType, icon: '📋' };
};

// Check if task can be edited (study not in progress/completed and task belongs only to that study)
const canEditTask = (task: EvaluationTask): boolean => {
  const editableStatuses: StudyStatus[] = ['draft', 'active', 'paused'];
  return editableStatuses.includes(task.study_status || 'draft');
};

const TaskStudyGroups: React.FC<TaskStudyGroupsProps> = ({
  tasks,
  onPreviewTask,
  onEditTask,
  searchTerm,
  taskTypeFilter,
}) => {
  const [expandedStudies, setExpandedStudies] = useState<Set<number>>(new Set());
  const [expandAll, setExpandAll] = useState(true);

  // Filter tasks first
  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      const matchesSearch = !searchTerm ||
        task.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.study_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.description?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = !taskTypeFilter || task.task_type === taskTypeFilter;
      return matchesSearch && matchesType;
    });
  }, [tasks, searchTerm, taskTypeFilter]);

  // Group tasks by study
  const studyGroups = useMemo((): StudyGroup[] => {
    const groupMap = new Map<number, StudyGroup>();
    
    filteredTasks.forEach(task => {
      const studyId = task.study_id;
      if (!groupMap.has(studyId)) {
        groupMap.set(studyId, {
          study_id: studyId,
          study_title: task.study_title || 'Unknown Study',
          study_status: task.study_status || 'draft',
          tasks: [],
        });
      }
      groupMap.get(studyId)!.tasks.push(task);
    });

    // Sort groups by study title
    return Array.from(groupMap.values()).sort((a, b) => 
      a.study_title.localeCompare(b.study_title)
    );
  }, [filteredTasks]);

  // Initialize expanded state when groups change
  React.useEffect(() => {
    if (expandAll) {
      setExpandedStudies(new Set(studyGroups.map(g => g.study_id)));
    }
  }, [studyGroups, expandAll]);

  const toggleStudy = (studyId: number) => {
    setExpandedStudies(prev => {
      const newSet = new Set(prev);
      if (newSet.has(studyId)) {
        newSet.delete(studyId);
      } else {
        newSet.add(studyId);
      }
      return newSet;
    });
  };

  const toggleExpandAll = () => {
    if (expandAll) {
      setExpandedStudies(new Set());
    } else {
      setExpandedStudies(new Set(studyGroups.map(g => g.study_id)));
    }
    setExpandAll(!expandAll);
  };

  if (studyGroups.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>📋</div>
        <div style={{ fontSize: 16 }}>No tasks match your filters</div>
      </div>
    );
  }

  return (
    <div>
      {/* Expand/Collapse All Control */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        marginBottom: 16,
        padding: '8px 0'
      }}>
        <div style={{ fontSize: 14, color: 'var(--muted)' }}>
          {studyGroups.length} {studyGroups.length === 1 ? 'study' : 'studies'} • {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
        </div>
        <button
          onClick={toggleExpandAll}
          style={{
            padding: '6px 12px',
            background: 'var(--panel-bg)',
            border: '1px solid var(--border)',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: 13,
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          {expandAll ? '➖ Collapse All' : '➕ Expand All'}
        </button>
      </div>

      {/* Study Groups */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {studyGroups.map(group => {
          const isExpanded = expandedStudies.has(group.study_id);
          const statusBadge = getStatusBadge(group.study_status);

          return (
            <div
              key={group.study_id}
              style={{
                background: 'var(--panel-bg)',
                borderRadius: 12,
                border: '1px solid var(--border)',
                overflow: 'hidden',
              }}
            >
              {/* Study Header */}
              <div
                onClick={() => toggleStudy(group.study_id)}
                style={{
                  padding: '16px 20px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  background: isExpanded ? 'var(--bg)' : 'transparent',
                  borderBottom: isExpanded ? '1px solid var(--border)' : 'none',
                  transition: 'background 0.2s',
                }}
                onMouseEnter={(e) => {
                  if (!isExpanded) e.currentTarget.style.background = 'var(--bg)';
                }}
                onMouseLeave={(e) => {
                  if (!isExpanded) e.currentTarget.style.background = 'transparent';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
                  <span style={{ 
                    fontSize: 18, 
                    transition: 'transform 0.2s',
                    transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                  }}>
                    ▶
                  </span>
                  <div style={{ flex: 1 }}>
                    <div style={{ 
                      fontWeight: 600, 
                      fontSize: 16, 
                      marginBottom: 4,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}>
                      📚 {group.study_title}
                      <span
                        style={{
                          padding: '3px 10px',
                          borderRadius: 12,
                          background: statusBadge.bg,
                          color: statusBadge.color,
                          fontSize: 11,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        {statusBadge.icon} {statusBadge.text}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                      {group.tasks.length} {group.tasks.length === 1 ? 'task' : 'tasks'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Tasks List */}
              {isExpanded && (
                <div style={{ padding: '12px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {group.tasks.map(task => {
                      const typeBadge = getTaskTypeBadge(task.task_type);
                      const editable = canEditTask(task);

                      return (
                        <div
                          key={task.id}
                          style={{
                            background: 'var(--bg)',
                            borderRadius: 10,
                            padding: '14px 16px',
                            border: '1px solid var(--border)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            transition: 'all 0.2s',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = 'var(--accent)';
                            e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = 'var(--border)';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        >
                          {/* Task Info */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ 
                              fontWeight: 600, 
                              fontSize: 15,
                              marginBottom: 6,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}>
                              {task.title}
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                              <span
                                style={{
                                  padding: '3px 10px',
                                  borderRadius: 6,
                                  background: typeBadge.bg,
                                  color: typeBadge.color,
                                  fontSize: 11,
                                  fontWeight: 600,
                                }}
                              >
                                {typeBadge.icon} {typeBadge.text}
                              </span>
                              <span style={{ 
                                fontSize: 12, 
                                color: 'var(--muted)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                              }}>
                                📎 {task.artifacts?.length || 0} artifacts
                              </span>
                              {task.time_limit && task.time_limit > 0 && (
                                <span style={{ 
                                  fontSize: 12, 
                                  color: 'var(--muted)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}>
                                  ⏱️ {task.time_limit} min
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div style={{ display: 'flex', gap: 8, marginLeft: 16 }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onPreviewTask(task);
                              }}
                              style={{
                                padding: '8px 14px',
                                background: 'var(--panel-bg)',
                                border: '1px solid var(--border)',
                                borderRadius: 6,
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 500,
                                color: 'var(--text)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                transition: 'all 0.2s',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.background = 'var(--accent)';
                                e.currentTarget.style.color = 'white';
                                e.currentTarget.style.borderColor = 'var(--accent)';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background = 'var(--panel-bg)';
                                e.currentTarget.style.color = 'var(--text)';
                                e.currentTarget.style.borderColor = 'var(--border)';
                              }}
                            >
                              👁️ Preview
                            </button>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (editable) {
                                    onEditTask(task);
                                  }
                                }}
                                disabled={!editable}
                                title={editable ? 'Edit this task' : `Cannot edit: Study is ${group.study_status === 'in_progress' ? 'In Progress' : group.study_status}`}
                                style={{
                                  padding: '8px 14px',
                                  background: editable ? 'var(--accent)' : '#d1d5db',
                                  border: 'none',
                                  borderRadius: 6,
                                  cursor: editable ? 'pointer' : 'not-allowed',
                                  fontSize: 13,
                                  fontWeight: 500,
                                  color: editable ? 'white' : '#6b7280',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  opacity: editable ? 1 : 0.7,
                                  transition: 'all 0.2s',
                                }}
                                onMouseEnter={(e) => {
                                  if (editable) {
                                    e.currentTarget.style.transform = 'scale(1.02)';
                                  }
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.transform = 'scale(1)';
                                }}
                              >
                                {editable ? '✏️ Edit' : '🔒 Edit'}
                              </button>
                              {!editable && (
                                <span style={{
                                  fontSize: 10,
                                  color: '#9ca3af',
                                  fontStyle: 'italic',
                                  whiteSpace: 'nowrap',
                                }}>
                                  {group.study_status === 'in_progress' ? 'Study is in progress' :
                                   group.study_status === 'completed' ? 'Study is completed' :
                                   group.study_status === 'archived' ? 'Study is archived' :
                                   `Study is ${group.study_status}`}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TaskStudyGroups;
