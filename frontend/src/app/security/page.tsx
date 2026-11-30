import Link from "next/link";
import { Waves, Shield, Lock, Eye, Server, AlertTriangle } from "lucide-react";
import { routeMetadata } from "@/lib/seo";

export const metadata = routeMetadata({
  title: "Security",
  description:
    "DeepSea Guardian security — enterprise-grade encryption, HTTPS, authentication, RBAC, cloud security, incident response, and responsible disclosure program.",
  path: "/security",
});

// These descriptions describe what the code in this repository ACTUALLY does.
// They previously claimed TLS 1.3 ***REMOVED*** AES-256 at rest, MFA/SSO (SAML 2.0, OAuth
// 2.0), five RBAC roles including "Super Admin", SOC 2 Type II certification and
// a 99.9% uptime SLA — none of which exist here. Stating unverified compliance
// controls in a security page is a misrepresentation to the reader, so each
// claim below is matched to a file that implements it.
const pillars = [
  { icon: Lock, title: "Transport & secrets", desc: "Session cookies are httpOnly and SameSite=Lax, marked Secure in production. Signing secrets come from the environment and the server refuses to start without them; no credential is baked into the image or the repository." },
  { icon: Eye, title: "Authentication", desc: "Email/password sign-in with bcrypt hashes and HMAC-SHA256 session tokens that must carry a valid expiry and identity, verified in constant time. There is no MFA or SSO in this build." },
  { icon: Shield, title: "Authorisation", desc: "Two roles only — user and admin. Admin-only routes are gated server-side, devices are bound to the single sensor id they are authorised to report for, and profile/settings writes always target the caller's own row." },
  { icon: Server, title: "Infrastructure", desc: "Reference deployment is Docker Compose: one backend container, one frontend container, a persistent SQLite volume. No cloud SLA, managed backup, or geo-redundancy is in place or claimed." },
  { icon: AlertTriangle, title: "Incident Response", desc: "No automated 24/7 monitoring or dedicated incident response team is in place. The reference deployment is a single Docker Compose stack; outages are detected manually. Structured logging and Prometheus metrics are available to aid investigation when an operator is present." },
  { icon: Shield, title: "Responsible Disclosure", desc: "Security issues can be reported by opening a GitHub issue or contacting the repository owner directly. There is no formal bug-bounty programme or guaranteed response SLA at this stage of the project." },
];

export default function SecurityPage() {
  return (
    <main id="main-content" className="overflow-hidden">
      <header className="absolute inset-x-0 top-0 z-50">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ocean-500/20 text-ocean-300">
              <Waves className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold text-white">DeepSea Guardian</span>
          </Link>
        </div>
      </header>

      <section className="relative px-6 pb-20 pt-36">
        <div className="absolute inset-0 bg-radial-glow" />
        <div className="relative mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-ocean-500/30 bg-ocean-500/10 px-4 py-1.5 text-xs font-medium text-ocean-200">
            <Shield className="h-3.5 w-3.5" /> Security
          </span>
          <h1 className="mt-6 text-4xl font-bold text-white sm:text-5xl">
            Built-in{" "}
            <span className="gradient-text">security</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-ocean-200/70">
            Protecting ocean data and research infrastructure with real, verifiable security controls.
          </p>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {pillars.map((p) => (
              <div key={p.title} className="glass rounded-2xl p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ocean-500/15 text-ocean-300">
                  <p.icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 font-semibold text-white">{p.title}</h2>
                <p className="mt-2 text-sm text-ocean-200/60">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="mx-auto max-w-4xl glass rounded-3xl p-10 text-center">
          <h2 className="text-2xl font-bold text-white">Report a Security Issue</h2>
          <p className="mx-auto mt-3 max-w-xl text-ocean-200/70">
            Found a vulnerability? Please open an issue on the project&apos;s GitHub repository or contact the repository owner directly.
          </p>
          <a
            href="https://github.com/tiwariraman884/DeepSee/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-ocean-500 px-6 py-3 text-sm font-semibold text-white hover:bg-ocean-400"
          >
            <Shield className="h-4 w-4" /> Open a GitHub issue
          </a>
        </div>
      </section>
    </main>
  );
}
