export function AdminPageHeader({ title, description, action }: any) {
    return <div className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <h1 className="page-title text-text-primary">{title}</h1>
        <p className="body-text mt-3 max-w-[68ch] text-text-secondary">{description}</p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>;
}
