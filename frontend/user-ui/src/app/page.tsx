import Link from 'next/link';
import { ArrowRight, Palette, Search, Shirt, Sparkles, Truck } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { Category, Design, Product, Template } from '@/lib/types';
import { TemplateCard } from '@/components/catalog/TemplateCard';
import { ProductCard } from '@/components/catalog/ProductCard';
import { SectionHeading } from '@/components/ui';
import { STORE_NAME } from '@/lib/format';

/** Home is server rendered and revalidated, so the first paint is instant. */
export const revalidate = 60;

async function fetchJson<T>(path: string, fallback: T): Promise<T> {
  try {
    const response = await fetch(`${API_URL}${path}`, { next: { revalidate: 60 } });
    if (!response.ok) return fallback;
    const payload = await response.json();
    return (payload.data ?? fallback) as T;
  } catch {
    // The storefront still renders if the API is briefly unavailable.
    return fallback;
  }
}

const STEPS = [
  {
    icon: Shirt,
    title: 'Pick your tee',
    body: 'Choose a fit, fabric and colour — classic, oversized, crop, polo or kids.',
  },
  {
    icon: Search,
    title: 'Find your artwork',
    body: 'Search thousands of designs by keyword, or upload your own image.',
  },
  {
    icon: Palette,
    title: 'Place it your way',
    body: 'Drag, resize, rotate and layer. Add text. Front and back, both printable.',
  },
  {
    icon: Truck,
    title: 'We print and ship',
    body: 'Made to order in a day or two, then tracked all the way to your door.',
  },
];

export default async function HomePage() {
  const [templates, products, categories, designs] = await Promise.all([
    fetchJson<Template[]>('/api/templates?limit=8&sort=curated', []),
    fetchJson<Product[]>('/api/products?limit=4&sort=popular', []),
    fetchJson<Category[]>('/api/categories', []),
    fetchJson<Design[]>('/api/designs?limit=12&sort=popular', []),
  ]);

  const hero = templates[0];

  return (
    <>
      {/* ------------------------------- hero ------------------------------ */}
      <section className="border-b border-paper-line bg-paper">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-20 lg:px-8">
          <div className="animate-fade-up">
            <span className="chip border-brand-200 bg-brand-50 text-brand-700">
              <Sparkles className="h-3.5 w-3.5" /> Printed to order in India
            </span>
            <h1 className="mt-5 font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              Put <span className="text-brand-500">anything</span> you imagine on a t-shirt.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
              Start from one of our ready-made looks and buy it as is, or open the editor and make it
              yours — swap the artwork, add text, move it around, print the back too.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/customize" className="btn-accent">
                <Palette className="h-4 w-4" /> Start designing
              </Link>
              <Link href="/shop" className="btn-outline">
                Browse t-shirts <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-paper-line pt-6">
              {[
                ['Free shipping', 'on orders over ₹999'],
                ['Made to order', 'no minimum quantity'],
                ['Live tracking', 'from press to door'],
              ].map(([title, body]) => (
                <div key={title}>
                  <dt className="text-sm font-semibold">{title}</dt>
                  <dd className="mt-0.5 text-xs text-ink-muted">{body}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative">
            {hero ? (
              <div className="mx-auto max-w-md">
                <div className="rounded-3xl border border-paper-line bg-paper-sunk p-6 shadow-lift">
                  <TemplateCard template={hero} />
                </div>
                <div className="pointer-events-none absolute -right-4 -top-4 hidden rounded-2xl border border-paper-line bg-paper px-4 py-3 shadow-card lg:block">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                    Fully editable
                  </p>
                  <p className="text-sm font-bold">Swap any design</p>
                </div>
              </div>
            ) : (
              <div className="mx-auto grid aspect-[5/6] max-w-md place-items-center rounded-3xl border border-dashed border-paper-line bg-paper-sunk p-8 text-center">
                <div>
                  <Shirt className="mx-auto h-10 w-10 text-ink-faint" />
                  <p className="mt-3 text-sm font-medium">No designs published yet</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Add products and templates from the admin panel to fill this space.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* --------------------------- how it works -------------------------- */}
      <section className="border-b border-paper-line bg-paper-soft">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="How it works"
            title="Four steps from idea to doorstep"
            subtitle="No design skills needed — if you can drag a photo around, you can make a t-shirt."
          />
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="card p-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink text-white">
                    <step.icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-faint">
                    Step {index + 1}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------ featured templates ----------------------- */}
      {templates.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Ready to wear"
            title="Designs people are buying"
            subtitle="Buy as is, or hit Customise on any of them and make it your own."
            href="/shop"
          />
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {templates.slice(0, 8).map((template) => (
              <TemplateCard key={template.id} template={template} />
            ))}
          </div>
        </section>
      )}

      {/* --------------------------- design library ------------------------ */}
      {designs.length > 0 && (
        <section className="border-y border-paper-line bg-paper">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow="Design library"
              title="Flowers, skies, homes, rockets — search it, place it"
              subtitle="Looking for something specific? Type a word in the editor and the matching artwork appears instantly."
              href="/designs"
              linkLabel="Browse the library"
            />
            <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
              {designs.slice(0, 12).map((design) => (
                <Link
                  key={design.id}
                  href={`/designs?search=${encodeURIComponent(design.name)}`}
                  className="group flex flex-col items-center gap-2 rounded-2xl border border-paper-line bg-paper-soft p-4 transition hover:border-ink hover:shadow-card"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={design.imageUrl}
                    alt={design.name}
                    className="h-16 w-16 object-contain transition group-hover:scale-110"
                  />
                  <span className="line-clamp-1 text-center text-[11px] font-medium text-ink-muted">
                    {design.name}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------ blanks ----------------------------- */}
      {products.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Start from scratch"
            title="Our blank tees"
            subtitle="Pick the fit and fabric first, then bring your own artwork."
            href="/shop"
          />
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* ---------------------------- categories --------------------------- */}
      {categories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
          <div className="flex flex-wrap gap-3">
            {categories.map((category) => (
              <Link
                key={category.id}
                href={`/shop?category=${category.slug}`}
                className="group flex items-center gap-3 rounded-2xl border border-paper-line bg-paper px-5 py-4 transition hover:border-ink hover:shadow-card"
              >
                <Shirt className="h-5 w-5 text-ink-faint transition group-hover:text-brand-500" />
                <div>
                  <p className="text-sm font-semibold">{category.name}</p>
                  <p className="text-xs text-ink-muted">{category.productCount} styles</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------- CTA ------------------------------- */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-ink px-6 py-14 text-center text-white sm:px-12">
          <h2 className="font-display text-3xl font-bold sm:text-4xl">Got something in mind?</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
            Open the editor, search for a design or upload your own file, and see it on a real tee in
            seconds. Nothing to install, nothing to pay until you are happy.
          </p>
          <Link href="/customize" className="btn-accent mt-8">
            Design your t-shirt <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="mt-4 text-xs text-white/50">
            Printed and shipped by {STORE_NAME} · Secure payments via Razorpay
          </p>
        </div>
      </section>
    </>
  );
}
