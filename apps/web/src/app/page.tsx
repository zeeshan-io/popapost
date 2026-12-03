import {ProductBrand} from "@/components/product-brand";
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <h1><ProductBrand className="h-16"/></h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Create Once, Publish Everywhere
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Scheduling platform for non-profits
      </p>
      <Link
        href="/login"
        className="mt-8 rounded-md bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        Sign in
      </Link>
    </main>
  );
}
