import { ArrowLeft } from 'lucide-react';
import { POLICY_DOCUMENTS, POLICY_FOOTER_LINKS, type PolicySlug } from '../lib/policies';

interface PolicyPageProps {
  slug: PolicySlug;
  onNavigate: (path: string) => void;
}

export function PolicyPage({ slug, onNavigate }: PolicyPageProps) {
  const doc = POLICY_DOCUMENTS[slug];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-20 space-y-8">
      <nav className="flex items-center gap-2 text-xs text-zinc-500" aria-label="Breadcrumb">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1 text-zinc-600 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Home</span>
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-900 font-medium">{doc.title}</span>
      </nav>

      <article className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-10 space-y-8">
        <header className="pb-6 border-b border-zinc-200">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-2">
            Kova Goods Policy · Updated {doc.lastUpdated}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
            {doc.title}
          </h1>
          <p className="text-sm text-zinc-600 mt-2 leading-relaxed">{doc.subtitle}</p>
        </header>

        <div className="space-y-7">
          {doc.sections.map((section) => (
            <section key={section.heading} className="space-y-2.5">
              <h2 className="font-display text-base sm:text-lg font-semibold text-zinc-900">
                {section.heading}
              </h2>
              {section.paragraphs.map((para, idx) => (
                <p key={idx} className="text-sm text-zinc-700 leading-relaxed">
                  {para}
                </p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-zinc-700 pt-1">
                  {section.bullets.map((item) => (
                    <li key={item} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <footer className="pt-6 border-t border-zinc-200 flex flex-wrap items-center gap-3 text-xs">
          <span className="text-zinc-500 font-medium">Related pages:</span>
          {POLICY_FOOTER_LINKS.filter((link) => link.path !== `/${doc.slug}`).map((link) => (
            <a
              key={link.path}
              href={link.path}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(link.path);
              }}
              className="text-blue-700 hover:text-blue-800 font-medium hover:underline"
            >
              {link.label}
            </a>
          ))}
        </footer>
      </article>
    </div>
  );
}
