import { cn } from "../../utils/cn";
import { usePageCrumbs } from "../../layouts/PageMeta";

export function PageContainer({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-4 w-full", className)}>
      {children}
    </div>
  );
}

/** Cabeçalho de página no estilo FM. Também define a trilha da barra superior com o título. */
export function PageHeader({ title, description, actions, crumbs }: { title: string; description?: string; actions?: React.ReactNode; crumbs?: string[] }) {
  usePageCrumbs(...(crumbs ?? [title]));
  return (
    <div className="fm-page-head">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="fm-actions">{actions}</div>}
    </div>
  );
}
