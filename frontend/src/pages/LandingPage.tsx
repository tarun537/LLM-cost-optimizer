import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Coins,
  DatabaseZap,
  GitBranch,
  Layers,
  Scale,
  SlidersHorizontal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiStatusBadge } from '@/components/ApiStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useApiHealth } from '@/hooks/useApiHealth';

const problems = [
  {
    icon: Coins,
    title: 'Expensive premium models',
    description:
      'Teams often default to flagship reasoning models for classification, extraction, or simple routing where smaller models meet quality bars.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Unoptimized token usage',
    description:
      'Verbose system prompts, oversized retrieved context, and unconstrained output lengths silently multiply monthly token bills.',
  },
  {
    icon: GitBranch,
    title: 'Lack of model routing',
    description:
      'Without task-level separation, high-volume low-complexity endpoints pay the same per-token rate as critical reasoning workflows.',
  },
  {
    icon: DatabaseZap,
    title: 'Missed caching opportunities',
    description:
      'Repeated instruction prefixes and static context blocks are sent uncached even when providers support prompt caching or batch tiers.',
  },
];

const workflowSteps = [
  {
    step: '01',
    title: 'Describe your workloads',
    description:
      'Capture each LLM-powered feature with its current provider, model identifier, request volume, token averages, and latency constraints.',
  },
  {
    step: '02',
    title: 'Analyze your spending',
    description:
      'Review structured usage profiles across all workloads to see where token volume, caching potential, and batch eligibility concentrate.',
  },
  {
    step: '03',
    title: 'Discover optimization opportunities',
    description:
      'Prepare clean workload inputs for cross-provider model comparison, tier matching, and transparent cost calculations in upcoming phases.',
  },
];

const features = [
  {
    icon: Layers,
    title: 'Multi-workload analysis',
    description:
      'Model every AI feature independently—from customer support chat to background data extraction—with its own volume and quality requirements.',
  },
  {
    icon: Scale,
    title: 'Model comparison',
    description:
      'Organize provider, model identifier, and quality-tier constraints so alternatives can be evaluated against real workload requirements.',
  },
  {
    icon: BarChart3,
    title: 'Cost optimization',
    description:
      'Identify prompt caching percentages and asynchronous batch eligibility before locking into expensive real-time inference.',
  },
  {
    icon: CheckCircle2,
    title: 'Transparent calculations',
    description:
      'Built around explicit token math, verifiable official provider pricing, and auditable assumptions rather than opaque black-box estimates.',
  },
];

export function LandingPage() {
  const { status, health, errorMessage, refresh } = useApiHealth();

  return (
    <div className="space-y-16 pb-8">
      {/* Hero Section */}
      <section className="space-y-8 rounded-2xl border bg-card p-6 shadow-sm sm:p-10 lg:p-12">
        <div className="max-w-3xl space-y-5">
          <span className="inline-flex items-center rounded-full border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
            Developer-first LLM FinOps &amp; Workload Modeling
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Stop Overpaying for Your AI Workloads.
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
            Understand your LLM spending, compare model alternatives, and discover opportunities to
            reduce API costs without sacrificing quality.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link to="/workloads">
            <Button size="lg" variant="primary">
              Analyze My LLM Costs
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          <a
            href="#how-it-works"
            className="inline-flex h-11 items-center justify-center rounded-md border border-input bg-background px-6 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            How It Works
          </a>
        </div>

        <ApiStatusBadge
          status={status}
          health={health}
          errorMessage={errorMessage}
          onRetry={() => void refresh()}
        />
      </section>

      {/* Problem Section */}
      <section aria-labelledby="problem-heading" className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">The Problem</p>
          <h2 id="problem-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Why LLM API bills grow faster than expected
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Most teams ship AI features quickly using a single flagship model and never revisit the
            token economics underneath.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {problems.map((problem) => {
            const Icon = problem.icon;
            return (
              <Card key={problem.title} className="transition-shadow hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <CardTitle>{problem.title}</CardTitle>
                  <CardDescription className="leading-relaxed">
                    {problem.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" aria-labelledby="how-it-works-heading" className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Workflow</p>
          <h2
            id="how-it-works-heading"
            className="text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            How it works
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            A structured three-step workflow designed around real production usage parameters.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {workflowSteps.map((item) => (
            <Card key={item.step} className="transition-shadow hover:shadow-md">
              <CardHeader>
                <span className="text-xs font-bold uppercase tracking-widest text-primary">
                  Step {item.step}
                </span>
                <CardTitle className="pt-1">{item.title}</CardTitle>
                <CardDescription className="leading-relaxed">{item.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      {/* Features Section */}
      <section id="features" aria-labelledby="features-heading" className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Capabilities
          </p>
          <h2 id="features-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Built for engineering-grade cost clarity
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Capture exact workload profiles today so downstream pricing and routing decisions stay
            grounded in your actual constraints.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} className="transition-shadow hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-foreground">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <CardTitle>{feature.title}</CardTitle>
                  <CardDescription className="leading-relaxed">
                    {feature.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </section>

      {/* About Section */}
      <section
        id="about"
        aria-labelledby="about-heading"
        className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">About</p>
            <h2 id="about-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
              Transparent workload modeling before optimization
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              LLM Cost Optimizer separates workload capture from deterministic cost modeling. Start
              by mapping your active AI tasks—your entries stay saved in your browser without
              connecting any production API keys.
            </p>
          </div>
          <Link to="/workloads" className="shrink-0">
            <Button size="lg" variant="primary">
              Start Entering Workloads
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
