import "../premium.css";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  CircleCheckBig,
  CircleX,
  Clock,
  Copy,
  Download,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";

const WHATSAPP = "https://wa.me/213799739969";
const SUPPORT_NOTE = "Un souci avec le paiement ? Écris-moi sur WhatsApp.";

type GuideLang = "fr" | "ar";
type OrderState =
  | "paid"
  | "test"
  | "missing"
  | "pending"
  | "failed"
  | "expired"
  | "invalid"
  | "unavailable";
type StatusResponse = { state: OrderState; lang?: GuideLang };

export const Route = createFileRoute("/achat")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { order: string | undefined; result: string | undefined } => ({
    order: typeof search["order"] === "string" ? search["order"] : undefined,
    result: typeof search["result"] === "string" ? search["result"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Payer le guide WingoFlow — 2 500 DA" },
      {
        name: "description",
        content:
          "Paie le guide WingoFlow en ligne avec Chargily Pay et télécharge le PDF juste après le paiement.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AchatPage,
});

function whatsappLink(message: string) {
  return WHATSAPP + "?text=" + encodeURIComponent(message);
}

function AchatPage() {
  const { order, result } = Route.useSearch();

  return (
    <div className="wf checkout min-h-screen bg-background font-sans text-foreground">
      <header>
        <div className="bar">
          <a className="logo" href="/">
            <svg
              width="34"
              height="30"
              viewBox="0 0 34 30"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 5l7 20L17 5l7 20 7-20"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinejoin="round"
              />
            </svg>
            WingoFlow
          </a>
          <a className="topOrder" href="/">
            <ArrowLeft size={16} /> Retour à l’accueil
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl px-5 pb-20 pt-10 sm:pt-14">
        {order ? <OrderStatus order={order} result={result} /> : <OrderForm />}
      </main>

      <footer className="border-t border-border py-8 text-center text-xs text-muted-foreground">
        © 2026 WingoFlow · Paiement sécurisé par Chargily Pay
      </footer>
    </div>
  );
}

// Clipboard API writes are blocked in cross-origin preview frames, so the
// selection-based copy is kept as a fallback for that case.
function legacyCopy(text: string) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  return ok;
}

const fieldClass =
  "mt-2 block w-full rounded-xl border border-border bg-background p-3 text-foreground";

const FIELD_ERRORS: Record<string, string> = {
  name: "Indique ton nom complet (2 caractères minimum).",
  email: "L’adresse e-mail saisie n’est pas valide.",
  phone:
    "Le numéro de téléphone n’est pas valide : 9 à 15 chiffres, par exemple 0555 12 34 56.",
  lang: "Choisis la version française ou arabe du guide.",
};

function checkoutError(
  payload: { state?: string; field?: string } | null,
): string {
  if (payload?.state === "unavailable") {
    return "Le paiement en ligne est momentanément indisponible. Réessaie dans un instant ou écris-moi sur WhatsApp.";
  }
  const fieldMessage = payload?.field ? FIELD_ERRORS[payload.field] : undefined;
  if (fieldMessage) return fieldMessage;
  return "Le paiement n’a pas pu démarrer depuis cette page. Recharge la page puis réessaie, ou écris-moi sur WhatsApp.";
}

function OrderForm() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function copyPayLink(url: string) {
    let copiedNow = false;
    try {
      await navigator.clipboard.writeText(url);
      copiedNow = true;
    } catch {
      copiedNow = legacyCopy(url);
    }
    setCopied(copiedNow);
    if (copiedNow) window.setTimeout(() => setCopied(false), 2500);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/ebook/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          phone: data.get("phone"),
          lang: data.get("lang"),
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        state?: string;
        field?: string;
        url?: string;
      } | null;

      if (response.ok && typeof payload?.url === "string") {
        if (window.self !== window.top) {
          setPayUrl(payload.url);
          setSubmitting(false);
          window.scrollTo({ top: 0 });
        } else {
          window.location.assign(payload.url);
        }
        return;
      }

      setError(checkoutError(payload));
    } catch {
      setError("Connexion impossible. Vérifie ton réseau puis réessaie.");
    }
    setSubmitting(false);
  }

  if (payUrl) {
    return (
      <section
        aria-labelledby="paiement-titre"
        className="rounded-3xl border border-border bg-card p-6 text-center sm:p-8"
      >
        <h1 id="paiement-titre">Dernière étape</h1>
        <p className="mt-4 text-muted-foreground">
          Ouvre la page de paiement sécurisée Chargily Pay dans un nouvel
          onglet. Le téléchargement t’est proposé dès que le paiement est
          confirmé.
        </p>
        <a
          className="wfPrimary mt-6"
          href={payUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            // Inside an embedded preview the new tab can be blocked; fall back
            // to opening the payment page in the top-level window.
            if (window.self === window.top) return;
            event.preventDefault();
            const opened = window.open(payUrl, "_blank");
            if (opened) {
              opened.opener = null;
              return;
            }
            try {
              window.top!.location.href = payUrl;
            } catch {
              window.location.href = payUrl;
            }
          }}
        >
          <ShieldCheck size={18} /> Ouvrir la page de paiement
        </a>
        <button
          type="button"
          onClick={() => void copyPayLink(payUrl)}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border border-border px-5 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-background"
        >
          {copied ? <Check size={18} /> : <Copy size={18} />}
          {copied ? "Lien copié" : "Copier le lien de paiement"}
        </button>
        <span role="status" className="sr-only">
          {copied ? "Lien de paiement copié" : ""}
        </span>
        <p className="mt-4 text-sm text-muted-foreground">
          Un message « Échec de la validation de ReCaptcha » s’affiche sur la
          page Chargily ? Colle ce lien dans un onglet normal de ton navigateur,
          sans VPN ni bloqueur de publicité.
        </p>
        <p className="mt-3 break-all font-mono text-xs text-muted-foreground">
          {payUrl}
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="commande-titre">
      <p className="text-center text-xs font-semibold uppercase tracking-[0.15em] text-brand">
        Paiement en ligne
      </p>
      <h1 id="commande-titre" className="mt-2 text-center">
        Commander le guide <em>WingoFlow</em>
      </h1>
      <p className="mx-auto mt-4 max-w-md text-center text-sm text-muted-foreground">
        Un guide pratique en arabe ou en français pour apprendre le design,
        bâtir ton portfolio et décrocher tes premières missions.
      </p>

      <div className="mt-8 rounded-3xl border border-border bg-card p-6 sm:p-8">
        <div className="flex items-baseline justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="font-semibold">Guide WingoFlow · PDF</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Téléchargement immédiat après paiement
            </p>
          </div>
          <p className="text-2xl font-bold text-brand">2 500 DA</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">
            Nom complet
            <input
              name="name"
              autoComplete="name"
              className={fieldClass}
              minLength={2}
              maxLength={120}
              required
            />
          </label>
          <label className="block text-sm font-medium">
            Adresse e-mail
            <input
              name="email"
              type="email"
              autoComplete="email"
              className={fieldClass}
              maxLength={200}
              required
            />
          </label>
          <label className="block text-sm font-medium">
            Téléphone
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0555 12 34 56"
              className={fieldClass}
              maxLength={30}
              required
            />
          </label>
          <label className="block text-sm font-medium">
            Version du guide
            <select name="lang" defaultValue="fr" className={fieldClass}>
              <option value="fr">Français</option>
              <option value="ar">Arabe (العربية)</option>
            </select>
          </label>

          {error && (
            <p
              role="alert"
              className="flex gap-2 rounded-xl border border-brand/40 bg-brand/10 p-3 text-sm"
            >
              <CircleAlert size={18} className="mt-0.5 shrink-0 text-brand" />
              {error}
            </p>
          )}

          <button type="submit" className="wfPrimary" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 size={18} className="animate-spin" /> Redirection vers
                Chargily…
              </>
            ) : (
              <>
                <ShieldCheck size={18} /> Payer 2 500 DA en ligne
              </>
            )}
          </button>

          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            Paiement sécurisé par Chargily Pay : carte Edahabia, CIB ou
            application Chargily. Le lien de téléchargement apparaît sur cette
            page dès que le paiement est confirmé.
          </p>
        </form>
      </div>

      <p className="mt-5 text-center text-sm text-muted-foreground">
        {SUPPORT_NOTE}{" "}
        <a
          href={whatsappLink(
            "Bonjour Louenes, j’ai une question sur le paiement du guide WingoFlow.",
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand underline underline-offset-4"
        >
          Contacter
        </a>
      </p>
    </section>
  );
}

function OrderStatus({
  order,
  result,
}: {
  order: string;
  result?: string | undefined;
}) {
  const query = useQuery<StatusResponse>({
    queryKey: ["ebook-status", order],
    queryFn: async () => {
      const response = await fetch(
        "/api/ebook/status?order=" + encodeURIComponent(order),
      );
      const payload = (await response
        .json()
        .catch(() => null)) as StatusResponse | null;
      return payload ?? { state: "unavailable" };
    },
    enabled: order.length > 0,
    retry: false,
    refetchInterval: (q) => (q.state.data?.state === "pending" ? 3000 : false),
  });

  const state = query.data?.state;
  const shown: OrderState =
    result === "failed" && (!state || state === "pending")
      ? "failed"
      : result === "nopdf" && state === "paid"
        ? "missing"
        : (state ?? (query.isError ? "unavailable" : "pending"));
  const lang = query.data?.lang;
  const displayOrder = order.slice(0, 8).toUpperCase();

  if (query.isPending && !query.data) {
    return (
      <StatusCard
        icon={<Loader2 size={26} className="animate-spin" />}
        title="Vérification du paiement…"
      >
        <p className="text-muted-foreground">
          Un instant, nous vérifions ta commande auprès de Chargily.
        </p>
      </StatusCard>
    );
  }

  if (shown === "paid") {
    return (
      <StatusCard
        icon={<CircleCheckBig size={28} />}
        title="Merci ! Ton paiement est confirmé"
      >
        <p className="text-muted-foreground">
          Ton guide WingoFlow en PDF (version{" "}
          {lang === "ar" ? "arabe" : "française"}) est prêt à être téléchargé.
        </p>
        <a
          className="wfPrimary mt-6"
          href={"/api/ebook/download?order=" + encodeURIComponent(order)}
        >
          <Download size={18} /> Télécharger le guide en PDF
        </a>
        <p className="mt-4 text-xs text-muted-foreground">
          Le téléchargement reste disponible 7 jours depuis ce navigateur. Une
          copie de ta facture t’est envoyée par Chargily.
        </p>
        <OrderReference code={displayOrder} />
      </StatusCard>
    );
  }

  if (shown === "test") {
    return (
      <StatusCard
        icon={<CircleCheckBig size={28} />}
        title="Paiement de test confirmé"
      >
        <p className="text-muted-foreground">
          Le mode test de Chargily fonctionne. Le téléchargement du PDF s’active
          avec les clés de production et les liens PDF du guide.
        </p>
        <OrderReference code={displayOrder} />
      </StatusCard>
    );
  }

  if (shown === "missing") {
    return (
      <StatusCard
        icon={<CircleCheckBig size={28} />}
        title="Merci ! Ton paiement est confirmé"
      >
        <p className="text-muted-foreground">
          Le lien de téléchargement de ton PDF n’est pas encore disponible.
          Envoie-moi ta référence de commande sur WhatsApp pour recevoir ton
          guide tout de suite.
        </p>
        <OrderReference code={displayOrder} />
        <a
          className="wfPrimary mt-6"
          href={whatsappLink(
            "Bonjour Louenes, j’ai payé le guide WingoFlow. Référence de commande : " +
              displayOrder,
          )}
          target="_blank"
          rel="noopener noreferrer"
        >
          Recevoir mon guide sur WhatsApp
        </a>
      </StatusCard>
    );
  }

  if (shown === "failed") {
    return (
      <StatusCard
        icon={<CircleX size={28} />}
        title="Le paiement n’a pas abouti"
      >
        <p className="text-muted-foreground">
          Aucun montant ne t’a été prélevé. Tu peux relancer le paiement quand
          tu veux.
        </p>
        <a className="wfPrimary mt-6" href="/achat">
          Réessayer
        </a>
        <p className="mt-4 text-sm text-muted-foreground">
          {SUPPORT_NOTE}{" "}
          <a
            className="text-brand underline underline-offset-4"
            href={whatsappLink(
              "Bonjour Louenes, mon paiement du guide WingoFlow n’a pas abouti.",
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            Contacter
          </a>
        </p>
      </StatusCard>
    );
  }

  if (shown === "pending") {
    return (
      <StatusCard
        icon={<Clock size={28} />}
        title="En attente de la confirmation"
      >
        <p className="text-muted-foreground">
          Si tu viens de payer sur Chargily, la confirmation arrive en quelques
          secondes. Cette page se met à jour toute seule.
        </p>
        <button
          type="button"
          className="wfPrimary mt-6"
          onClick={() => query.refetch()}
        >
          {query.isFetching ? (
            <>
              <Loader2 size={18} className="animate-spin" /> Vérification…
            </>
          ) : (
            "Actualiser"
          )}
        </button>
        <OrderReference code={displayOrder} />
      </StatusCard>
    );
  }

  if (shown === "expired" || shown === "invalid") {
    return (
      <StatusCard icon={<CircleAlert size={28} />} title="Commande introuvable">
        <p className="text-muted-foreground">
          Cette commande a expiré ou n’est pas reconnue depuis ce navigateur. Si
          tu as bien été débité, contacte-moi avec ton numéro de facture
          Chargily.
        </p>
        <OrderReference code={displayOrder} />
        <a
          className="wfPrimary mt-6"
          href={whatsappLink(
            "Bonjour Louenes, j’ai un souci avec ma commande du guide WingoFlow.",
          )}
          target="_blank"
          rel="noopener noreferrer"
        >
          Contacter sur WhatsApp
        </a>
        <a
          className="mt-4 block text-center text-sm text-brand underline underline-offset-4"
          href="/achat"
        >
          Recommencer une commande
        </a>
      </StatusCard>
    );
  }

  return (
    <StatusCard
      icon={<CircleAlert size={28} />}
      title="Vérification momentanément indisponible"
    >
      <p className="text-muted-foreground">
        Impossible de vérifier ta commande pour le moment. Réessaie dans un
        instant.
      </p>
      <button
        type="button"
        className="wfPrimary mt-6"
        onClick={() => query.refetch()}
      >
        Réessayer
      </button>
      <OrderReference code={displayOrder} />
    </StatusCard>
  );
}

function StatusCard({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-live="polite"
      className="rounded-3xl border border-border bg-card p-6 text-center sm:p-8"
    >
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand/15 text-brand">
        {icon}
      </span>
      <h1 className="mt-5">{title}</h1>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function OrderReference({ code }: { code: string }) {
  return (
    <p className="mt-6 text-xs text-muted-foreground">
      Référence de commande :{" "}
      <span className="font-mono font-semibold text-foreground">{code}</span>
    </p>
  );
}
