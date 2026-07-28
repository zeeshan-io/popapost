import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <h1 className="text-4xl font-bold">PopaPost</h1>
      <p className="mt-4 text-lg text-gray-600">
        Create Once, Publish Everywhere
      </p>
      <p className="mt-2 text-sm text-gray-400">
        Scheduling platform for non-profits
      </p>
      <Link
        href="/login"
        className="mt-8 rounded-md bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        Get Started
      </Link>
    </main>
  );
}
