import { site } from "@/content/site";
import type { Copy } from "@/content/i18n";
import { DownloadLink, Eyebrow, Lines } from "./ui";
import { Icon } from "./icons";
import { HeroSymbol } from "./hero-symbol";

export function Hero({ t: { hero: t } }: { t: Copy }) {
  return (
    <section className="hero container" aria-labelledby="hero-heading">
      <div className="hero-topline">
        <span>{t.year}</span>
        <span className="hero-based">{t.based}</span>
        <a className="release-badge" href={site.release}>
          <span className="status-dot" />
          {t.badge}
          <span className="badge-divider" />
          {site.version}
          <Icon name="arrow" />
        </a>
      </div>
      <div className="hero-copy">
        <Eyebrow>{t.eyebrow}</Eyebrow>
        <h1 id="hero-heading">
          <Lines lines={t.title} />
        </h1>
        <p className="hero-description">{t.description}</p>
        <div className="hero-actions">
          <DownloadLink href="#download">{t.download}</DownloadLink>
          <a className="button button-secondary" href={site.repository}>
            <Icon name="github" />
            {t.github}
          </a>
        </div>
        <ul className="hero-meta">
          {t.meta.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <HeroSymbol caption={t.artCaption} />
      <div className="hero-bottom">
        <a href="#product">
          {t.discover}
          <Icon name="arrow" />
        </a>
        <span>{t.motto}</span>
      </div>
    </section>
  );
}
