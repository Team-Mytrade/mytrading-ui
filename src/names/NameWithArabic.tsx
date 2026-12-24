/** A list's name cell: the usual name, with the Arabic one under it when there is one (COM-1). */
export default function NameWithArabic({ name, arabic }: { name?: string | null; arabic?: string | null }) {
  if (!arabic) return <>{name || "--"}</>;
  return (
    <span className="flex min-w-0 flex-col">
      <span>{name || "--"}</span>
      <span dir="rtl" lang="ar" className="self-start text-xs font-normal text-slate-500 dark:text-gray-400">{arabic}</span>
    </span>
  );
}
