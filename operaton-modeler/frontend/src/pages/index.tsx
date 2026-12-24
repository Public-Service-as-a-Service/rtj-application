import Link from 'next/link';

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 via-white to-blue-50 p-8">
      <div className="w-full max-w-3xl">
        <div className="mb-10 text-center">
          <h1 className="mb-3 text-4xl font-semibold tracking-tight text-gray-900">Operaton Modeler</h1>
          <p className="mx-auto max-w-2xl text-base text-gray-600">
            Author and publish BPMN processes and DMN decisions for the Sundsvall Operaton engine. Templates for the
            registered workers — messaging, errands, decisions — are wired in automatically.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/editor"
            className="group block rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
          >
            <h2 className="mb-1 text-xl font-semibold text-gray-900">BPMN Editor</h2>
            <p className="mb-4 text-sm text-gray-600">
              Model executable processes. Drop service tasks, apply worker templates, and publish straight to{' '}
              <code className="rounded bg-gray-100 px-1 py-0.5 text-xs">api-service-operaton</code>.
            </p>
            <span className="inline-block text-sm font-medium text-blue-700 group-hover:text-blue-800">Open editor →</span>
          </Link>

          <Link
            href="/dmn"
            className="group block rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
          >
            <h2 className="mb-1 text-xl font-semibold text-gray-900">DMN Editor</h2>
            <p className="mb-4 text-sm text-gray-600">
              Author decision tables. Reference them from BPMN business-rule tasks and publish alongside processes to
              the same engine.
            </p>
            <span className="inline-block text-sm font-medium text-blue-700 group-hover:text-blue-800">Open editor →</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
