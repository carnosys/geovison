import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Compass,
  Database,
  FileDown,
  LandPlot,
  Layers3,
  LogIn,
  MapPinned,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UsersRound,
} from 'lucide-react';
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

const WORKFLOW_STEPS = [
  {
    icon: Database,
    step: '01',
    title: 'Load planning data',
    description: 'Bring parcel layers, zoning attributes, constraints, and environmental indicators into one workspace.',
  },
  {
    icon: Layers3,
    step: '02',
    title: 'Generate AI scenarios',
    description: 'Create alternative land-use plans using suitability, risk, target mix, and spatial compatibility logic.',
  },
  {
    icon: FileDown,
    step: '03',
    title: 'Compare and export',
    description: 'Review tradeoffs, inspect parcel-level explanations, and export planner-ready decisions.',
  },
];

const VALUE_POINTS = [
  {
    icon: CheckCircle2,
    title: 'Reduce manual planning effort',
    description: 'Automate repetitive scenario preparation while keeping planners in control of decisions.',
  },
  {
    icon: BarChart3,
    title: 'Compare impacts faster',
    description: 'Evaluate risk, land-use mix, spatial conflicts, and optimization scores side by side.',
  },
  {
    icon: LandPlot,
    title: 'Explain parcel decisions',
    description: 'Translate algorithmic assignments into readable planning reasons and warnings.',
  },
];

const AUDIENCES = [
  'Urban Planners',
  'GIS Analysts',
  'Policy Teams',
  'Municipal Decision Makers',
];

export function WelcomePage({ onEnterWorkspace }: WelcomePageProps) {
  return (
    <div className="welcome-shell">
      <div className="welcome-grid-overlay" />
      <div className="welcome-glow welcome-glow-a" />
      <div className="welcome-glow welcome-glow-b" />
      <div className="welcome-glow welcome-glow-c" />

      <main className="welcome-page">
        <section className="welcome-content" aria-labelledby="welcome-title">
          <article className="welcome-hero-card">
            <div className="welcome-pill">
              <Sparkles className="h-3.5 w-3.5" />
              GeoVision Planner Suite
            </div>

            <h1 id="welcome-title" className="welcome-title">
              Welcome to smarter
              <span className="welcome-title-accent"> urban land-use planning</span>
            </h1>

            <p className="welcome-description">
              Turn planning goals into clear alternatives, visualize impacts instantly, and produce
              stakeholder-ready outputs with confidence.
            </p>

            <div className="welcome-actions" aria-label="Welcome actions">
              <Link to="/login" className="welcome-primary-btn">
                <LogIn className="h-4 w-4" />
                Sign In
              </Link>
              <Link to="/register" className="welcome-secondary-btn">
                <UserPlus className="h-4 w-4" />
                Create Account
              </Link>
              <a href="#how-it-works" className="welcome-ghost-btn" onClick={onEnterWorkspace}>
                <PlayCircle className="h-4 w-4" />
                Explore Workflow
              </a>
            </div>

            <p className="welcome-trust-line">
              AI-assisted urban planning for faster, explainable, data-backed land-use decisions.
            </p>
          </article>

          <section className="welcome-highlights" aria-label="Product highlights">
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
        </section>

        <section id="how-it-works" className="welcome-section welcome-section--workflow">
          <div className="welcome-section-heading">
            <span className="welcome-section-kicker">How it works</span>
            <h2>From GIS data to explainable planning scenarios.</h2>
            <p>
              GeoVision keeps the workflow simple for demos and serious enough for planning review.
            </p>
          </div>

          <div className="welcome-workflow-grid">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.step} className="welcome-workflow-card">
                  <div className="welcome-workflow-topline">
                    <span>{item.step}</span>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="welcome-section welcome-value-layout">
          <div className="welcome-section-heading welcome-section-heading--left">
            <span className="welcome-section-kicker">Why GeoVision?</span>
            <h2>Built to make planning decisions easier to compare and defend.</h2>
            <p>
              Instead of only displaying GIS layers, GeoVision helps planners move from data to
              scenario generation, impact review, and explainable recommendations.
            </p>
          </div>

          <div className="welcome-value-grid">
            {VALUE_POINTS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="welcome-value-card">
                  <div className="welcome-value-icon">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="welcome-section welcome-audience-section">
          <div className="welcome-audience-card">
            <div className="welcome-audience-copy">
              <span className="welcome-section-kicker">Built for</span>
              <h2>Planning teams that need clarity, speed, and accountability.</h2>
              <p>
                GeoVision is designed for FYP demos, planning simulations, and GIS-assisted
                decision-support workflows where every recommendation needs a reason.
              </p>
            </div>

            <div className="welcome-audience-list" aria-label="Target users">
              {AUDIENCES.map((audience) => (
                <div key={audience} className="welcome-audience-pill">
                  {audience === 'Urban Planners' && <Building2 className="h-4 w-4" />}
                  {audience === 'GIS Analysts' && <MapPinned className="h-4 w-4" />}
                  {audience === 'Policy Teams' && <UsersRound className="h-4 w-4" />}
                  {audience === 'Municipal Decision Makers' && <ShieldCheck className="h-4 w-4" />}
                  <span>{audience}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="welcome-final-cta" aria-label="Start using GeoVision">
          <div>
            <span className="welcome-section-kicker">Ready for review</span>
            <h2>Explore the workflow or sign in to open your planning dashboard.</h2>
          </div>
          <div className="welcome-final-actions">
            <Link to="/login" className="welcome-primary-btn">
              Open Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/register" className="welcome-secondary-btn">
              Create Account
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
