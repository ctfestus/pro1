export default function LandingLoading() {
  return (
    <main className="landing-route-skeleton min-h-screen" aria-busy="true" aria-label="Loading programmes">
      <style>{`
        .landing-route-skeleton {
          --landing-skeleton-bg: #ffffff;
          --landing-skeleton-surface: #ffffff;
          --landing-skeleton-pulse: rgba(0, 0, 0, 0.10);
          --landing-skeleton-border: rgba(0, 0, 0, 0.05);
          background: var(--landing-skeleton-bg);
        }
        html[data-theme='dark'] .landing-route-skeleton {
          --landing-skeleton-bg: #0d1117;
          --landing-skeleton-surface: #121820;
          --landing-skeleton-pulse: rgba(255, 255, 255, 0.10);
          --landing-skeleton-border: rgba(255, 255, 255, 0.07);
        }
        @media (prefers-color-scheme: dark) {
          html:not([data-theme='light']) .landing-route-skeleton {
            --landing-skeleton-bg: #0d1117;
            --landing-skeleton-surface: #121820;
            --landing-skeleton-pulse: rgba(255, 255, 255, 0.10);
            --landing-skeleton-border: rgba(255, 255, 255, 0.07);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .landing-route-skeleton .animate-pulse { animation: none; }
        }
      `}</style>
      <div style={{ background: 'var(--landing-skeleton-surface)' }}>
        <div className="mx-auto flex h-16 max-w-[1168px] items-center justify-between px-6">
          <Bar className="h-8 w-32 rounded-md" /><Bar className="h-8 w-24 rounded-md" />
        </div>
      </div>
      {/* The top of the page, the tools, then the career cards. */}
      <div className="mx-auto max-w-[1168px] px-6 pt-8">
        <Bar className="h-[420px] rounded-xl min-[900px]:h-80" />
        <div className="flex items-center justify-between gap-10 pt-11">
          <Bar className="h-6 w-72 rounded" /><Bar className="hidden h-7 w-[480px] rounded min-[900px]:block" />
        </div>
        <Bar className="mt-[76px] h-10 w-4/5 rounded min-[900px]:mt-28 min-[900px]:w-[480px]" />
        <Bar className="mt-4 h-6 w-full rounded min-[900px]:w-[620px]" />
        <div className="mt-9 grid gap-5 min-[900px]:grid-cols-3">
          {[0, 1, 2].map(item => (
            <div key={item} className="overflow-hidden rounded-xl" style={{ background: 'var(--landing-skeleton-surface)', boxShadow: '0 0 0 1px var(--landing-skeleton-border)' }}>
              <Bar className="aspect-[16/10] w-full" />
              <div className="p-6">
                <Bar className="h-7 w-1/2 rounded" /><Bar className="mt-3 h-12 rounded" />
                <Bar className="mt-4 h-7 w-3/4 rounded" /><Bar className="mt-[22px] h-12 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse ${className}`} style={{ background: 'var(--landing-skeleton-pulse)' }} />;
}
