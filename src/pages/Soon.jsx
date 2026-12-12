import { useI18n } from "../i18n";

export default function Soon({ titleKey }) {
  const { t } = useI18n();
  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow">{t("proximo")}</p>
          <h1>{t(titleKey)}</h1>
        </div>
      </header>
      <section className="panel">
        <h2>{t("noDisponible")}</h2>
        <p className="muted">{t("noDisponibleNota")}</p>
      </section>
    </div>
  );
}
