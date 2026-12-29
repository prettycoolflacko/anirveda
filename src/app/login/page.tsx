import { LoginForm } from "@/components/login-form";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
      <p className="logo-kosweb text-[34px]">KOSWEB</p>

      <section className="rw w-full max-w-sm" aria-label="login.exe">
        <div className="rw-title">
          <span>login.exe</span>
          <span className="rw-x mr-1" aria-hidden="true">
            X
          </span>
        </div>
        <div className="rw-body">
          <h1 className="px-heading mb-1 text-[13px]">owner access</h1>
          <p className="mb-5 text-center text-sm text-muted-foreground">
            Kos Putra Fahrin &amp; Kos Karmel
          </p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
