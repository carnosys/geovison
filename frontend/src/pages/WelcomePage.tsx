import { ArrowRight, Compass, Sparkles, ShieldCheck, MapPinned, LogIn, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import './WelcomePage.css';

interface WelcomePageProps {
  onEnterWorkspace?: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Compass,
    title: 'Scenario Exploration',
    description: 'Build and compare planning alternatives in one guided workflow.',
  },
  {
    icon: ShieldCheck,
    title: 'Risk-Aware Decisions',
    description: 'Overlay environmental signals before approving final land-use direction.',
  },
  {
    icon: MapPinned,
    title: 'Parcel-Level Precision',
    description: 'Move from high-level targets to parcel assignments with transparent tradeoffs.',
  },
];

export function WelcomePage({ onEnterWorkspace }: WelcomePageProps) {
  return (
    <div className="welcome-shell">
      <div className="welcome-grid-overlay" />
      <div className="welcome-glow welcome-glow-a" />
      <div className="welcome-glow welcome-glow-b" />
      <div className="welcome-glow welcome-glow-c" />

      <main className="welcome-content">
        <section className="welcome-hero-card">
          <div className="welcome-pill">
            <Sparkles className="h-3.5 w-3.5" />
            Geovision Planner Suite
          </div>

          <h1 className="welcome-title">
            Welcome to smarter
            <span className="welcome-title-accent"> urban land-use planning</span>
          </h1>

          <p className="welcome-description">
            Turn planning goals into clear alternatives, visualize impacts instantly, and produce
            stakeholder-ready outputs with confidence.
          </p>

          <div className="welcome-actions" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <Link to="/login" className="welcome-primary-btn" style={{ textDecoration: 'none' }}>
              <LogIn className="h-4 w-4" />
              Sign In
            </Link>
            <Link 
              to="/register" 
              className="welcome-primary-btn" 
              style={{ 
                textDecoration: 'none', 
                background: 'transparent',
                border: '2px solid var(--color-accent-primary)',
                color: 'var(--color-accent-primary, #4fffa7)'
              }}
            >
              <UserPlus className="h-4 w-4" />
              Create Account
            </Link>
          </div>
        </section>

        <section className="welcome-highlights">
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.title} className="welcome-highlight-card">
                <div className="welcome-highlight-icon">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="welcome-highlight-title">{item.title}</h2>
                <p className="welcome-highlight-description">{item.description}</p>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
