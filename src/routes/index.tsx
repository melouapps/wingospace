import "../premium.css";
import { motion, MotionConfig, AnimatePresence } from "framer-motion";
import { gsap } from "gsap";
import { ArrowUpRight, Check as CheckIcon, Menu, X, Plus } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";

const WHATSAPP = "https://wa.me/213799739969";

const IMG = "https://shortformelite.com/images";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "WingoFlow — Design graphique et freelance" },
      { name: "description", content: "Un guide en arabe ou en français pour apprendre le design graphique avec des outils gratuits, créer un portfolio et préparer ses premières missions freelance grâce à un plan sur 90 jours." },
    ],
  }),
  component: Index,
});

const features = [
  {
    "tag": "Outils gratuits",
    "title": "Ton premier visuel peut commencer dans Canva",
    "img": "/wingo-canva.webp",
    "items": [
      "Crée un premier design en suivant le pas-à-pas Canva",
      "Découvre quand passer à Figma",
      "Travaille la hiérarchie, le contraste et la typographie, y compris en arabe"
    ]
  },
  {
    "tag": "IA et design",
    "title": "Explore une direction visuelle et donne-lui forme",
    "img": "/wingo-ia.webp",
    "items": [
      "Teste des pistes visuelles avec Lovart",
      "Découvre comment passer d’un design à un site avec Lovable",
      "Compare les propositions et adapte-les au brief"
    ]
  },
  {
    "tag": "Portfolio",
    "title": "Le projet qui te présente avant ton premier client",
    "img": "/wingo-portfolio.webp",
    "items": [
      "Travaille à partir de briefs fictifs, comme celui d’une pâtisserie",
      "Présente le problème, tes choix et le résultat",
      "Publie tes premiers projets sur Behance"
    ]
  },
  {
    "tag": "Premières missions",
    "title": "Du premier message au devis",
    "img": "/wingo-freelance.webp",
    "items": [
      "Commence par ton réseau et utilise les modèles de messages du guide",
      "Pose les bonnes questions avant d’annoncer un prix",
      "Chiffre le projet, précise l’acompte et fixe le nombre d’allers-retours"
    ]
  },
  {
    "tag": "Études et freelance",
    "title": "De la place pour progresser entre les cours",
    "img": "/wingo-etudes.webp",
    "items": [
      "Réserve des créneaux compatibles avec ton emploi du temps",
      "Suis le plan de progression à 30, 60 et 90 jours",
      "Mesure tes progrès à partir de tes projets et de tes prises de contact"
    ]
  }
];

const story = [
  {
    "img": "/wingo-story-1.webp", "alt": "Wingo Space",
    "text": "J’ai créé WingoFlow pour aider les étudiants à apprendre le design et à se lancer en freelance."
  },
  {
    "img": "/wingo-story-2.webp", "alt": "Comprendre et réaliser",
    "text": "Je pars d’un brief fictif, celui d’une pâtisserie, pour te montrer comment créer un projet de portfolio avant d’avoir un client."
  },
  {
    "img": "/wingo-story-3.webp", "alt": "Trouver des clients",
    "text": "Je te montre aussi comment trouver des prospects, engager la conversation et préparer un devis."
  }
];

const value = [
  {
    "label": "Design",
    "t": "Identité visuelle",
    "s": "Logo, couleurs et typographies"
  },
  {
    "label": "Pratique",
    "t": "Projet de marque",
    "s": "Du brief à la présentation"
  },
  {
    "label": "Portfolio",
    "t": "Études de cas",
    "s": "Présente ta démarche"
  },
  {
    "label": "IA",
    "t": "Exploration créative",
    "s": "Compare tes pistes"
  },
  {
    "label": "Freelance",
    "t": "Offre de services",
    "s": "Prépare tes premières missions"
  }
];

const faq = [
  [
    "Faut-il savoir dessiner pour commencer ?",
    "Le guide part de la composition, de la typographie et de la couleur. Les exercices t’aident à apprendre comment un visuel transmet une idée."
  ],
  [
    "Dois-je acheter des logiciels ?",
    "Tu peux commencer avec Canva et découvrir Figma. Le guide explique quelle option choisir pour tes premiers projets."
  ],
  [
    "Que montrer si je n’ai encore jamais travaillé avec un client ?",
    "Le guide propose des briefs fictifs et une étude de cas autour d’une pâtisserie. Indique qu’il s’agit d’un projet d’exercice et montre comment tu as répondu au brief."
  ],
  [
    "Le guide contient-il des modèles réutilisables ?",
    "Oui. Tu y trouveras notamment un modèle de brief, des messages de prospection, un devis simple et un modèle d’accord pour les petits projets."
  ],
  [
    "Quand puis-je espérer décrocher ma première mission ?",
    "Le plan sur 90 jours organise la pratique, le portfolio et la prospection. Le délai dépend notamment de ton niveau, du temps que tu y consacres et des réponses que tu reçois."
  ],
  [
    "Comment avancer pendant les études ?",
    "Le guide propose des créneaux réguliers et un exemple de semaine de cours chargée pour t’aider à choisir des missions compatibles avec tes études."
  ],
  [
    "Quelle place l’IA prend-elle dans le guide ?",
    "Un chapitre présente Lovart pour explorer des pistes visuelles et Lovable pour passer d’un design à un site. Tu apprends à intégrer ces outils à ton processus de création."
  ]
];

function Cta({ href = "#tarif", children = "Découvrir le guide" }: { href?: string; children?: string }) {
  return (
    <motion.a whileHover={{y:-3}} whileTap={{scale:.97}} href={href} className="wfPrimary">
      {children} <ArrowUpRight size={18}/>
    </motion.a>
  );
}

function Check() {
  return <CheckIcon className="tick" size={17}/>;
}

function Index() {
  const [open, setOpen] = useState<number | null>(0);
  const [showCoaching, setShowCoaching] = useState(false);
  const [menu, setMenu] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from(".intro > *", {y:18,opacity:0,duration:.55,stagger:.075,ease:"power3.out",clearProps:"transform,opacity"});
    }, root);
    return () => media.revert();
  }, []);
  return (
    <MotionConfig reducedMotion="user"><div ref={root} className="wf min-h-screen bg-background font-sans text-foreground">
      <header>
        <div className="bar">
          <a className="logo" href="#" onClick={()=>setMenu(false)}><svg width="34" height="30" viewBox="0 0 34 30" fill="none" aria-hidden="true"><path d="M3 5l7 20L17 5l7 20 7-20" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"/></svg>WingoFlow</a>
          <nav id="navigation" className={menu?"expanded":""} onClick={()=>setMenu(false)}>
            <a href="#formation">Programme</a><a href="#parcours">À propos</a><a href="#tarif">Offres</a><a href="#faq">FAQ</a>
          </nav>
          <a className="topOrder" href="#tarif" onClick={()=>setMenu(false)}>Voir les offres <ArrowUpRight size={16}/></a>
          <button className="hamb" aria-controls="navigation" aria-expanded={menu} aria-label={menu?"Fermer le menu":"Ouvrir le menu"} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
        </div>
      </header>
      <section className="hero">
        <div className="heroInner">
          <div className="intro">
            <div className="eyebrow"><span/> Guide en arabe ou en français · 90 jours</div>
            <h1>Apprends le design. <em>Décroche ta première mission.</em></h1>
            <p>En 90 jours, crée ton premier projet sur Canva, publie-le sur Behance et contacte des clients potentiels avec les modèles de messages du guide.</p>
          </div>
          <div className="vsl">
            <iframe src="https://player.vimeo.com/video/1199915067?app_id=122963" title="Présentation vidéo" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen />
          </div>
          <a href="https://vimeo.com/1199915067" className="vimeoLink" target="_blank" rel="noopener noreferrer">Regarder sur Vimeo ↗</a>
          <div className="heroActions">
            <Cta href="#tarif">Voir le guide · 2 500 DA</Cta>
            <a href="#formation">Découvrir le programme ↓</a>
          </div>
        </div>
      </section>
      <section id="formation" className="mx-auto max-w-6xl px-6 py-24">
        <p className="text-center text-sm font-medium uppercase tracking-widest text-brand">Du design au freelance</p>
        <h2 className="mt-3 text-center text-3xl font-semibold md:text-5xl">De tes premiers visuels à tes <em>premières missions</em></h2>
        <div className="mt-16 space-y-24">
          {features.map((f, i) => (
            <motion.div initial={{y:24}} whileInView={{y:0}} viewport={{once:true,amount:.15}} transition={{duration:.55,ease:"easeOut"}} key={f.tag} id={i === 0 ? "design" : i === 3 ? "freelance" : undefined} className={`grid scroll-mt-28 items-center gap-10 md:grid-cols-2 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}>
              <div>
                <p className="text-sm font-medium text-brand"><span className="stepNo">0{i+1}</span>{f.tag}</p>
                <h3 className="mt-2 text-2xl font-semibold md:text-3xl">{f.title}</h3>
                <ul className="mt-6 space-y-3 text-muted-foreground">
                  {f.items.map((it) => <li key={it} className="flex gap-3"><Check />{it}</li>)}
                </ul>
              </div>
              <img src={f.img.startsWith("/") ? f.img : `${IMG}/${f.img}`} alt={f.title} loading="lazy" className="w-full rounded-3xl border border-border" />
            </motion.div>
          ))}
        </div>
        <div className="mt-20 text-center"><Cta /></div>
      </section>

      <section id="parcours" className="mx-auto max-w-6xl px-6 py-24">
        <p className="text-center text-sm font-medium uppercase tracking-widest text-brand">À propos</p>
        <h2 className="mt-3 text-center text-3xl font-semibold md:text-5xl">Moi, c’est Louenes ABBAS</h2>
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {story.map((s) => (
            <figure key={s.img} className="overflow-hidden rounded-3xl border border-border bg-card">
              <img src={s.img} alt={s.alt} loading="lazy" className="aspect-[4/3] w-full object-cover" />
              <figcaption className="p-6 text-muted-foreground">{s.text}</figcaption>
            </figure>
          ))}
        </div>
        <p className="mx-auto mt-12 max-w-2xl text-center text-xl">
          Une <strong className="text-brand">feuille de route sur 90 jours</strong>, du premier exercice à la prospection.
        </p>
      </section>

      <section id="tarif" className="scroll-mt-20 bg-hero-glow px-6 py-24">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-sm font-medium uppercase tracking-widest text-brand">Les offres</p>
          <h2 className="mx-auto mt-3 max-w-3xl text-center text-3xl font-semibold md:text-5xl">
            Trois façons <span className="text-brand">d’avancer avec WingoFlow</span>
          </h2>
          <div className="summary mt-14 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {value.map((v) => (
              <div key={v.t} className="rounded-2xl border border-border bg-card p-5">
                <div className="text-sm text-muted-foreground">{v.label}</div>
                <div className="mt-2 font-semibold">{v.t}</div>
                <div className="text-xs text-muted-foreground">{v.s}</div>
              </div>
            ))}
          </div>

          <div className="pricing mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center">
            <div className="min-w-0 rounded-3xl border-2 border-brand bg-card p-5 sm:col-span-2 sm:p-7 lg:order-2 lg:col-span-1 lg:p-8">
              <span className="rounded-full bg-brand/20 px-3 py-1 text-xs font-semibold text-brand">Parcours complet</span>
              <p className="mt-6 text-sm text-muted-foreground">Design graphique, freelance et IA</p>
              <h3 className="mt-2 text-xl font-semibold">Le guide WingoFlow</h3>
              <p className="mt-1 text-4xl font-bold sm:text-5xl">2 500 DA</p>
              <p className="mt-2 text-sm text-muted-foreground">Un guide en arabe ou en français à suivre à ton rythme, à côté des études ou du travail.</p>
              <ul className="mt-6 space-y-3 text-sm">
                {["Outils gratuits et bases du design", "Briefs fictifs et publication du portfolio", "Prospection, devis et accord écrit", "Plan sur 90 jours et usages de l’IA"].map((x) => <li key={x} className="flex gap-3"><Check />{x}</li>)}
              </ul>
              <div className="mt-8">
                <Cta href="/achat">Payer en ligne · 2 500 DA</Cta>
                <p className="mt-3 text-center text-xs text-muted-foreground">Paiement sécurisé par Chargily Pay · Téléchargement immédiat après paiement.</p>
              </div>
            </div>
            <Plan className="lg:order-1" name="Coaching individuel" items={["Fais le point sur ton niveau et tes objectifs", "Échange avec moi sur tes prochaines étapes"]} note="Présente-moi ta situation pour que je puisse comprendre ce dont tu as besoin." onClick={() => setShowCoaching((visible) => !visible)} expanded={showCoaching} cta="Remplir le formulaire" />
            <Plan className="lg:order-3" name="Travailler avec moi" items={["Présente-moi ton idée ou ton projet", "Explique-moi ce que tu aimerais réaliser ensemble"]} note="On en parle directement sur WhatsApp." href={whatsappLink("Bonjour Louenes, j’aimerais discuter d’un projet avec toi.")} cta="Discuter sur WhatsApp" />
          </div>
          <div id="coaching" hidden={!showCoaching}>{showCoaching && <CoachingForm />}</div>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl px-6 py-24">
        <p className="text-center text-sm font-medium uppercase tracking-widest text-brand">FAQ</p>
        <h2 className="mt-3 text-center text-3xl font-semibold md:text-5xl">Questions fréquentes</h2>
        <div className="mt-12 space-y-3">
          {faq.map(([q, a], i) => (
            <div key={q} className="rounded-2xl border border-border bg-card">
              <button aria-expanded={open===i} aria-controls={`answer-${i}`} onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 p-5 text-left font-medium">
                {q}<motion.span animate={{rotate:open===i?45:0}}><Plus size={20}/></motion.span>
              </button>
              <div id={`answer-${i}`}><AnimatePresence initial={false}>{open===i && <motion.div style={{overflow:"hidden"}} initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}} transition={{duration:.24}}><p className="px-5 pb-5 text-muted-foreground">{a}</p></motion.div>}</AnimatePresence></div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-hero-glow px-6 py-24 text-center">
        <h2 className="text-3xl font-semibold md:text-5xl">Quel service pourrais-tu proposer en ligne ?</h2>
        <p className="mx-auto mt-4 max-w-lg text-muted-foreground">Du premier brief au premier devis, avance à ton rythme.</p>
        <div className="mt-8"><Cta /></div>
      </section>

      <footer className="border-t border-border py-8 text-center text-xs text-muted-foreground">© 2026 WingoFlow</footer>
    </div></MotionConfig>
  );
}

function Plan(p: { className: string; name: string; items: string[]; note: string; cta: string } & ({ href: string } | { onClick: () => void; expanded: boolean })) {
  return (
    <div className={`flex min-w-0 flex-col rounded-3xl border border-border bg-card p-5 sm:p-6 ${p.className}`}>
      <h3 className="text-lg font-semibold">{p.name}</h3>
      <ul className="mt-6 flex-1 space-y-3 text-sm">{p.items.map((x) => <li key={x} className="flex gap-3"><Check />{x}</li>)}</ul>
      <p className="mt-6 text-xs text-muted-foreground">{p.note}</p>
      {"href" in p ? (
        <a href={p.href} className="mt-6 rounded-full border border-border py-3 text-center font-semibold hover:bg-secondary">{p.cta}</a>
      ) : (
        <button type="button" onClick={p.onClick} aria-expanded={p.expanded} aria-controls="coaching" className="mt-6 rounded-full border border-border py-3 text-center font-semibold hover:bg-secondary">{p.cta}</button>
      )}
    </div>
  );
}

function whatsappLink(message: string) {
  return WHATSAPP + "?text=" + encodeURIComponent(message);
}

function CoachingForm() {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  const fieldClass = "mt-2 block w-full rounded-xl border border-border bg-background p-3 text-foreground";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const message = [
      "Bonjour Louenes, je souhaite postuler au coaching individuel WingoFlow.",
      "Nom : " + data.get("name"),
      "E-mail : " + data.get("email"),
      "Statut : " + data.get("status"),
      "Pourquoi je veux me lancer : " + data.get("motivation"),
    ].join("\n");
    window.location.assign(whatsappLink(message));
  }

  return (
    <div className="mx-auto mt-12 max-w-2xl scroll-mt-28 rounded-3xl border border-border bg-card p-6 sm:p-8">
      <h3 ref={heading} tabIndex={-1} className="scroll-mt-28 text-2xl font-semibold">Candidature au coaching individuel</h3>
      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">
          Nom complet
          <input name="name" autoComplete="name" className={fieldClass} maxLength={100} required />
        </label>
        <label className="block text-sm font-medium">
          Adresse e-mail
          <input name="email" type="email" autoComplete="email" className={fieldClass} maxLength={200} required />
        </label>
        <label className="block text-sm font-medium">
          Statut actuel
          <select name="status" className={fieldClass} defaultValue="" required>
            <option value="" disabled>Choisis ton statut</option>
            <option>Étudiant ou étudiante</option>
            <option>Salarié ou salariée</option>
            <option>Freelance</option>
            <option>En recherche d’emploi</option>
            <option>Autre</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Pourquoi veux-tu te lancer ?
          <textarea name="motivation" rows={5} maxLength={1200} className={fieldClass} required />
        </label>
        <p className="text-sm text-muted-foreground">Tes réponses préremplissent un message que tu peux vérifier dans WhatsApp avant de l’envoyer.</p>
        <button type="submit" className="w-full rounded-full bg-brand-gradient px-6 py-3 sm:w-auto font-semibold text-primary-foreground hover:brightness-110">
          Continuer sur WhatsApp
        </button>
      </form>
    </div>
  );
}
