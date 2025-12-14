import React, { useState } from 'react';

export interface NavItem {
  id: string;
  label: string;
  icon: string;
  type: 'section' | 'item';
  count?: number;
  children?: NavItem[];
  badge?: { text: string; color: string };
}

export interface StudyHierarchyNavProps {
  studyTitle: string;
  items: NavItem[];
  activeItemId: string;
  onItemSelect: (itemId: string) => void;
  /** Collapsed state for sidebar mode */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

/**
 * Collapsible tree-view navigation for study monitoring.
 * Displays hierarchy: Study → Tasks → Artifacts → Quizzes → Invitations
 * Role-agnostic: adapts based on which items are provided.
 */
const StudyHierarchyNav: React.FC<StudyHierarchyNavProps> = ({
  studyTitle,
  items,
  activeItemId,
  onItemSelect,
  collapsed = false,
  onToggleCollapse,
}) => {
  // Track which sections are expanded
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(items.filter(i => i.type === 'section').map(i => i.id))
  );

  const toggleSection = (sectionId: string) => {
    setExpandedSections(prev => {
      const next = new Set(prev);
      if (next.has(sectionId)) {
        next.delete(sectionId);
      } else {
        next.add(sectionId);
      }
      return next;
    });
  };

  const renderNavItem = (item: NavItem, depth: number = 0) => {
    const isActive = activeItemId === item.id;
    const isExpanded = expandedSections.has(item.id);
    const hasChildren = item.children && item.children.length > 0;
    const isSection = item.type === 'section';

    return (
      <div key={item.id}>
        <div
          onClick={() => {
            if (isSection && hasChildren) {
              toggleSection(item.id);
            }
            onItemSelect(item.id);
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: collapsed ? '10px 8px' : '10px 14px',
            paddingLeft: collapsed ? 8 : 14 + depth * 16,
            cursor: 'pointer',
            borderRadius: 8,
            margin: '2px 8px',
            background: isActive ? 'var(--accent)' : 'transparent',
            color: isActive ? 'white' : 'var(--text)',
            fontWeight: isActive ? 600 : isSection ? 600 : 400,
            fontSize: isSection ? 13 : 13,
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => {
            if (!isActive) {
              e.currentTarget.style.background = 'var(--hover-bg)';
            }
          }}
          onMouseLeave={(e) => {
            if (!isActive) {
              e.currentTarget.style.background = 'transparent';
            }
          }}
        >
          {/* Icon */}
          <span style={{ fontSize: 16, flexShrink: 0 }}>{item.icon}</span>

          {/* Label and count - hidden when collapsed */}
          {!collapsed && (
            <>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.label}
              </span>

              {/* Count badge */}
              {item.count !== undefined && (
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 6px',
                    borderRadius: 10,
                    background: isActive ? 'rgba(255,255,255,0.2)' : 'var(--hover-bg)',
                    color: isActive ? 'white' : 'var(--muted)',
                    fontWeight: 600,
                  }}
                >
                  {item.count}
                </span>
              )}

              {/* Custom badge */}
              {item.badge && (
                <span
                  style={{
                    fontSize: 10,
                    padding: '2px 6px',
                    borderRadius: 4,
                    background: item.badge.color + '20',
                    color: item.badge.color,
                    fontWeight: 600,
                  }}
                >
                  {item.badge.text}
                </span>
              )}

              {/* Expand/collapse indicator for sections */}
              {isSection && hasChildren && (
                <span
                  style={{
                    fontSize: 10,
                    color: isActive ? 'rgba(255,255,255,0.7)' : 'var(--muted)',
                    transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s',
                  }}
                >
                  ▼
                </span>
              )}
            </>
          )}
        </div>

        {/* Children - render if expanded and not collapsed */}
        {!collapsed && isExpanded && hasChildren && (
          <div>
            {item.children!.map(child => renderNavItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      style={{
        width: collapsed ? 56 : 260,
        height: '100%',
        background: 'var(--panel-bg)',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: collapsed ? '16px 8px' : '16px 16px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <span style={{ fontSize: 20 }}>📊</span>
        {!collapsed && (
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>
              Study Monitor
            </div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: 'var(--text)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={studyTitle}
            >
              {studyTitle}
            </div>
          </div>
        )}
        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            style={{
              padding: 6,
              borderRadius: 6,
              border: 'none',
              background: 'var(--menu-bg)',
              cursor: 'pointer',
              fontSize: 12,
              color: 'var(--muted)',
            }}
            title={collapsed ? 'Expand' : 'Collapse'}
          >
            {collapsed ? '→' : '←'}
          </button>
        )}
      </div>

      {/* Navigation items */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
        {items.map(item => renderNavItem(item))}
      </div>

      {/* Quick actions footer */}
      {!collapsed && (
        <div
          style={{
            padding: 12,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            gap: 8,
          }}
        >
          <button
            onClick={() => onItemSelect('refresh')}
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--text)',
              fontSize: 12,
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            🔄 Refresh
          </button>
        </div>
      )}
    </div>
  );
};

export default StudyHierarchyNav;

/**
 * Helper function to build navigation items from study progress data
 */
export function buildStudyNavItems(progressData: {
  summary: { total_participants: number; total_tasks: number };
  tasks: Array<{ id: number; title: string; completion_pct: number }>;
}): NavItem[] {
  const items: NavItem[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: '📈',
      type: 'item',
    },
    {
      id: 'participants',
      label: 'Participants',
      icon: '👥',
      type: 'section',
      count: progressData.summary.total_participants,
      children: [
        { id: 'participants-active', label: 'Active', icon: '✅', type: 'item' },
        { id: 'participants-pending', label: 'Pending', icon: '⏳', type: 'item' },
        { id: 'participants-invited', label: 'Invited', icon: '📧', type: 'item' },
      ],
    },
    {
      id: 'tasks',
      label: 'Evaluation Tasks',
      icon: '📋',
      type: 'section',
      count: progressData.summary.total_tasks,
      children: progressData.tasks.map(task => ({
        id: `task-${task.id}`,
        label: task.title,
        icon: task.completion_pct >= 100 ? '✅' : task.completion_pct > 0 ? '🔄' : '⭕',
        type: 'item' as const,
        badge: task.completion_pct >= 100 
          ? { text: 'Done', color: 'var(--primary)' }
          : task.completion_pct > 0 
            ? { text: `${Math.round(task.completion_pct)}%`, color: 'var(--warning)' }
            : undefined,
      })),
    },
    {
      id: 'quizzes',
      label: 'Quizzes',
      icon: '❓',
      type: 'item',
    },
    {
      id: 'invitations',
      label: 'Invitations',
      icon: '📧',
      type: 'item',
    },
    {
      id: 'settings',
      label: 'Study Settings',
      icon: '⚙️',
      type: 'item',
    },
  ];

  return items;
}
