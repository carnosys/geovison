/**
 * Sidebar Navigation Component
 * ============================
 * Vertical navigation sidebar with icon buttons for main views.
 * Allows users to switch between Home, Layers, Plans, and Settings.
 * 
 * @component
 * @example
 * ```tsx
 * <Sidebar activeView="home" onViewChange={handleViewChange} />
 * ```
 */

import { Home, Layers, LayoutGrid, Settings, LogOut, BotMessageSquare } from 'lucide-react';
import { ViewType } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import './Sidebar.css';

/** Navigation item configuration */
interface NavItem {
  /** View identifier */
  id: ViewType;
  /** Lucide icon component */
  icon: typeof Home;
  /** Accessibility label */
  label: string;
}

/** Props for the Sidebar component */
interface SidebarProps {
  /** Currently active view */
  activeView: ViewType;
  /** Callback when a view is selected */
  onViewChange: (view: ViewType) => void;
}

/** Navigation items configuration */
const NAV_ITEMS: NavItem[] = [
  { id: 'home', icon: Home, label: 'Home' },
  { id: 'layers', icon: Layers, label: 'Layers' },
  { id: 'plans', icon: LayoutGrid, label: 'Plan Gallery' },
  { id: 'copilot', icon: BotMessageSquare, label: "Planner's Copilot" },
  { id: 'settings', icon: Settings, label: 'Settings' },
];

/**
 * Sidebar navigation component.
 * Renders vertical navigation with icons for main app views.
 */
export function Sidebar({ activeView, onViewChange }: SidebarProps) {
  const { logout } = useAuth();

  return (
    <nav className="sidebar" aria-label="Main navigation">
      <div className="sidebar-nav-items">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              className={`sidebar-nav-btn ${isActive ? 'sidebar-nav-btn--active' : ''}`}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon
                className={`sidebar-nav-btn__icon ${
                  isActive ? 'sidebar-nav-btn__icon--active' : 'sidebar-nav-btn__icon--inactive'
                }`}
              />
              {isActive && <span className="sidebar-nav-btn__indicator" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      
      <button
        onClick={logout}
        className="sidebar-nav-btn sidebar-nav-btn--logout"
        aria-label="Logout"
        title="Logout"
      >
        <LogOut className="sidebar-nav-btn__icon sidebar-nav-btn__icon--inactive" />
      </button>
    </nav>
  );
}
