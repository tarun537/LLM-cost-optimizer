import * as React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';

export function AppLayout() {
  const location = useLocation();

  React.useEffect(() => {
    if (!location.hash) {
      return;
    }
    const targetId = location.hash.slice(1);
    const element = document.getElementById(targetId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.pathname, location.hash]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <Outlet />
      </main>

      <footer className="border-t bg-card/80">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-foreground">LLM Cost Optimizer</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Structured AI workload modeling and transparent API spend analysis for engineering
              teams.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Navigation
            </p>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              <li>
                <Link to="/#features" className="hover:text-foreground">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/#how-it-works" className="hover:text-foreground">
                  How it works
                </Link>
              </li>
              <li>
                <Link to="/workloads" className="hover:text-foreground">
                  Workload Input
                </Link>
              </li>
              <li>
                <Link to="/workloads/review" className="hover:text-foreground">
                  Workload Review
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Privacy
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Privacy policy placeholder: Phase 2 stores entered workloads locally in your browser
              and never requests production API keys.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Contact
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Contact placeholder: Team contact and support channels will be published in a future
              release.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
