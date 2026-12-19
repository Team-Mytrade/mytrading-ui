// The design of a document template, section by section: page, header, content area, footer, watermark and the
// quotation layout.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlignCenter, AlignLeft, AlignRight, Eraser, FileText, ImageUp, LayoutTemplate, PanelBottom, PanelTop, Stamp, Square, Trash2, Type } from "lucide-react";
import { CARD, CARD_TITLE } from "../../Payroll/hrmsUi";
import { t } from "../../../i18n/i18n";
import {
  LETTER_PLACEHOLDERS, LIMITS, PAGE_HEIGHT, PAGE_WIDTH, PLACEHOLDERS, contentArea, contentAreaProblems,
  type Align, type Band, type Picture, type QuotationLayout, type Rule, type TemplateDesign, type TextBlock,
} from "../../../documents/templateDesign";
import { templateApi } from "../../../documents/templateApi";

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:bg-slate-50 disabled:text-slate-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const HINT = "mt-1 text-[11px] text-slate-500 dark:text-gray-400";

/** The template draws nothing over a full-page letterhead picture; the header and footer heights stay as spacing. */
const leaveToPicture = (d: TemplateDesign): TemplateDesign => ({
  ...d,
  header: {
    ...d.header,
    logo: { ...d.header.logo, show: false },
    text: { ...d.header.text, text: "" },
    band: { ...d.header.band, show: false },
    rule: { ...d.header.rule, show: false },
    image: { ...d.header.image, assetId: null },
  },
  footer: {
    ...d.footer,
    text: { ...d.footer.text, text: "" },
    band: { ...d.footer.band, show: false },
    rule: { ...d.footer.rule, show: false },
    image: { ...d.footer.image, assetId: null },
  },
});

interface FormProps {
  design: TemplateDesign;
  /** Applies a change to the latest design (a copy: the change may edit it in place) */
  onChange: (change: (design: TemplateDesign) => TemplateDesign) => void;
  /** Uploads a picture to the template and gives its id (null when it didn't upload) */
  onUpload: (file: File) => Promise<number | null>;
  hasLogo: boolean;
  disabled?: boolean;
}

const Section = ({ icon: Icon, title, children, open, onToggle }: {
  icon: React.ComponentType<{ className?: string }>; title: string; children: ReactNode; open: boolean; onToggle: () => void;
}) => (
  <section className={CARD}>
    <button type="button" onClick={onToggle} className="flex w-full items-center gap-2 px-4 py-3 text-left" aria-expanded={open}>
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-[rgb(var(--brand-50,224_247_250))] text-[rgb(var(--brand-600,0_151_167))] dark:bg-cyan-950/40 dark:text-cyan-300">
        <Icon className="h-4 w-4" />
      </span>
      <span className={`${CARD_TITLE} flex-1`}>{t(title)}</span>
      <span className="text-xs text-slate-400">{open ? "−" : "+"}</span>
    </button>
    {open && <div className="space-y-3 border-t border-slate-100 px-4 py-3 dark:border-gray-800">{children}</div>}
  </section>
);

const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{children}</div>;

const NumberField = ({ label, value, onChange, min, max, step = 0.5, unit = "mm", disabled }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string; disabled?: boolean;
}) => {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <label className="block">
      <span className={LABEL}>{t(label)}{unit ? ` (${t(unit)})` : ""}</span>
      <input
        type="number" className={INPUT} value={text} min={min} max={max} step={step} disabled={disabled}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value.trim() && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  );
};

const Slider = ({ label, value, onChange, min, max, unit = "%", disabled }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; unit?: string; disabled?: boolean;
}) => (
  <label className="block">
    <span className={LABEL}>{t(label)}: {value}{unit}</span>
    <input type="range" className="w-full accent-cyan-600" min={min} max={max} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
  </label>
);

const ColorField = ({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) => {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="block">
      <span className={LABEL}>{t(label)}</span>
      <span className="flex items-center gap-2">
        <input type="color" className="h-9 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5 dark:border-gray-700" value={value} disabled={disabled}
          onChange={(e) => onChange(e.target.value.toUpperCase())} />
        <input className={INPUT} value={text} maxLength={7} disabled={disabled}
          onChange={(e) => {
            setText(e.target.value);
            if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value.toUpperCase());
          }}
          onBlur={() => setText(value)} />
      </span>
    </label>
  );
};

const Check = ({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
    <input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-cyan-600" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    {t(label)}
  </label>
);

const Choice = <T extends string>({ label, value, options, onChange, disabled }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean;
}) => (
  <label className="block">
    <span className={LABEL}>{t(label)}</span>
    <select className={INPUT} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
    </select>
  </label>
);

const AlignButtons = ({ label, value, onChange, disabled }: { label: string; value: Align; onChange: (v: Align) => void; disabled?: boolean }) => (
  <div>
    <span className={LABEL}>{t(label)}</span>
    {/* Left stays on the left on Arabic screens too: these are positions on the page */}
    <div dir="ltr" className="inline-flex overflow-hidden rounded-lg border border-slate-200 dark:border-gray-700">
      {([["left", AlignLeft, "Align left"], ["center", AlignCenter, "Align centre"], ["right", AlignRight, "Align right"]] as const).map(([v, Icon, name]) => (
        <button key={v} type="button" title={t(name)} aria-label={t(name)} disabled={disabled} onClick={() => onChange(v)}
          className={`grid h-9 w-10 place-items-center ${value === v ? "bg-cyan-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50 dark:bg-[#222222] dark:text-gray-300"}`}>
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  </div>
);

/** A picture slot: thumbnail, upload and remove. */
const PictureField = ({ label, assetId, onPick, onRemove, hint, disabled }: {
  label: string; assetId: number | null; onPick: (file: File) => Promise<void>; onRemove: () => void; hint?: string; disabled?: boolean;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setUrl(null);
    if (assetId) templateApi.assetUrl(assetId).then((u) => live && setUrl(u)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [assetId]);
  return (
    <div>
      <span className={LABEL}>{t(label)}</span>
      <div className="flex items-center gap-3">
        <div className="grid h-14 w-20 place-items-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 dark:border-gray-700 dark:bg-[#222222]">
          {url ? <img src={url} alt="" className="max-h-full max-w-full object-contain" /> : <ImageUp className="h-5 w-5 text-slate-300" />}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={disabled || busy} onClick={() => input.current?.click()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-200">
            <ImageUp className="h-3.5 w-3.5" />
            {t(busy ? "Uploading..." : assetId ? "Change picture" : "Upload picture")}
          </button>
          {assetId && (
            <button type="button" disabled={disabled || busy} onClick={onRemove}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-gray-700 dark:bg-[#222222]">
              <Trash2 className="h-3.5 w-3.5" />
              {t("Remove")}
            </button>
          )}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            try {
              await onPick(file);
            } finally {
              setBusy(false);
            }
          }} />
      </div>
      <p className={HINT}>{t(hint ?? "PNG, JPEG or WebP. Big pictures are made smaller for you.")}</p>
    </div>
  );
};

const PICTURE_ALIGN: { value: Picture["align"]; label: string }[] = [
  { value: "stretch", label: "Fill the whole area" },
  { value: "left", label: "Left, inside the margins" },
  { value: "center", label: "Centre, inside the margins" },
  { value: "right", label: "Right, inside the margins" },
];

export default function TemplateDesignForm({ design, onChange, onUpload, hasLogo, disabled }: FormProps) {
  const [open, setOpen] = useState<Record<string, boolean>>({ header: true, body: true });
  const toggle = (key: string) => setOpen((o) => ({ ...o, [key]: !o[key] }));
  const set = (change: (d: TemplateDesign) => TemplateDesign) => onChange(change);
  const pick = (apply: (d: TemplateDesign, id: number) => void) => async (file: File) => {
    const id = await onUpload(file);
    if (id) set((d) => {
      apply(d, id);
      return d;
    });
  };

  const area = contentArea(design);
  const problems = contentAreaProblems(design);
  const quote = design.quotation;
  const letter = quote.layout === "letter";
  const setQuote = (change: Partial<QuotationLayout>) => set((d) => ({ ...d, quotation: { ...d.quotation, ...change } }));

  const textFields = (block: TextBlock, apply: (change: Partial<TextBlock>) => void) => (
    <>
      <label className="block">
        <span className={LABEL}>{t("Text")}</span>
        <textarea className={`${INPUT} min-h-[84px] font-mono text-xs`} value={block.text} disabled={disabled} maxLength={1000}
          onChange={(e) => apply({ text: e.target.value })} />
        <p className={HINT}>{t("One line per row. These fill in from Company Settings:")} {PLACEHOLDERS.join(" ")}</p>
      </label>
      <Grid>
        <AlignButtons label="Text alignment" value={block.align} onChange={(align) => apply({ align })} disabled={disabled} />
        <NumberField label="Text size" unit="pt" value={block.size} min={5} max={24} step={0.5} onChange={(size) => apply({ size })} disabled={disabled} />
        <ColorField label="Text colour" value={block.color} onChange={(color) => apply({ color })} disabled={disabled} />
        <Choice label="Bold" value={block.bold} disabled={disabled} onChange={(bold) => apply({ bold })}
          options={[{ value: "first", label: "First line" }, { value: "all", label: "All lines" }, { value: "none", label: "None" }]} />
      </Grid>
    </>
  );

  const bandAndRule = (band: Band, rule: Rule, applyBand: (b: Partial<Band>) => void, applyRule: (r: Partial<Rule>) => void, ruleLabel: string) => (
    <Grid>
      <div className="space-y-2">
        <Check label="Colour band" checked={band.show} onChange={(show) => applyBand({ show })} disabled={disabled} />
        {band.show && <ColorField label="Band colour" value={band.color} onChange={(color) => applyBand({ color })} disabled={disabled} />}
      </div>
      <div className="space-y-2">
        <Check label={ruleLabel} checked={rule.show} onChange={(show) => applyRule({ show })} disabled={disabled} />
        {rule.show && <ColorField label="Line colour" value={rule.color} onChange={(color) => applyRule({ color })} disabled={disabled} />}
      </div>
      {rule.show && <NumberField label="Line thickness" value={rule.thickness} min={0.1} max={3} step={0.1} onChange={(thickness) => applyRule({ thickness })} disabled={disabled} />}
    </Grid>
  );

  return (
    <div className="space-y-3">
      <Section icon={Square} title="Page" open={!!open.page} onToggle={() => toggle("page")}>
        <Grid>
          <ColorField label="Page colour" value={design.background.color} disabled={disabled}
            onChange={(color) => set((d) => ({ ...d, background: { ...d.background, color } }))} />
        </Grid>
        <PictureField label="Background picture" assetId={design.background.assetId} disabled={disabled}
          hint="A full-page design (letterhead artwork, a frame, a light pattern). Best at A4 shape, 1654 × 2339 pixels or more."
          onPick={pick((d, id) => { d.background.assetId = id; })}
          onRemove={() => set((d) => ({ ...d, background: { ...d.background, assetId: null } }))} />
        {design.background.assetId && (
          <>
            <Grid>
              <Choice label="Fit" value={design.background.fit} disabled={disabled}
                onChange={(fit) => set((d) => ({ ...d, background: { ...d.background, fit } }))}
                options={[{ value: "cover", label: "Fill the page" }, { value: "contain", label: "Whole picture" }, { value: "stretch", label: "Stretch to the page" }]} />
              <Slider label="Strength" value={design.background.opacity} min={5} max={100} disabled={disabled}
                onChange={(opacity) => set((d) => ({ ...d, background: { ...d.background, opacity } }))} />
            </Grid>
            <div>
              <button type="button" disabled={disabled} onClick={() => set(leaveToPicture)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-200">
                <Eraser className="h-3.5 w-3.5" />
                {t("My picture already has the header and footer")}
              </button>
              <p className={HINT}>
                {t("Takes away the logo, text, bands and lines the template draws over your picture. Then set the header and footer heights so documents stay clear of your artwork.")}
              </p>
            </div>
          </>
        )}
      </Section>

      <Section icon={PanelTop} title="Header" open={!!open.header} onToggle={() => toggle("header")}>
        <Grid>
          <NumberField label="Header height" value={design.header.height} min={0} max={LIMITS.maxHeader} disabled={disabled}
            onChange={(height) => set((d) => ({ ...d, header: { ...d.header, height } }))} />
        </Grid>
        <div className="space-y-2">
          <Check label="Company logo" checked={design.header.logo.show} disabled={disabled}
            onChange={(show) => set((d) => ({ ...d, header: { ...d.header, logo: { ...d.header.logo, show } } }))} />
          {design.header.logo.show && !hasLogo && <p className={HINT}>{t("The company has no logo yet: upload one in Company Settings.")}</p>}
          {design.header.logo.show && (
            <Grid>
              <AlignButtons label="Logo position" value={design.header.logo.align} disabled={disabled}
                onChange={(align) => set((d) => ({ ...d, header: { ...d.header, logo: { ...d.header.logo, align } } }))} />
              <NumberField label="Logo height" value={design.header.logo.height} min={4} max={60} disabled={disabled}
                onChange={(height) => set((d) => ({ ...d, header: { ...d.header, logo: { ...d.header.logo, height } } }))} />
            </Grid>
          )}
        </div>
        {textFields(design.header.text, (change) => set((d) => ({ ...d, header: { ...d.header, text: { ...d.header.text, ...change } } })))}
        <PictureField label="Header picture" assetId={design.header.image.assetId} disabled={disabled}
          hint="A banner or letterhead strip. PNG, JPEG or WebP."
          onPick={pick((d, id) => { d.header.image.assetId = id; })}
          onRemove={() => set((d) => ({ ...d, header: { ...d.header, image: { ...d.header.image, assetId: null } } }))} />
        {design.header.image.assetId && (
          <Choice label="Picture placement" value={design.header.image.align} options={PICTURE_ALIGN} disabled={disabled}
            onChange={(align) => set((d) => ({ ...d, header: { ...d.header, image: { ...d.header.image, align } } }))} />
        )}
        {bandAndRule(design.header.band, design.header.rule,
          (b) => set((d) => ({ ...d, header: { ...d.header, band: { ...d.header.band, ...b } } })),
          (r) => set((d) => ({ ...d, header: { ...d.header, rule: { ...d.header.rule, ...r } } })), "Line under the header")}
      </Section>

      <Section icon={LayoutTemplate} title="Content area" open={!!open.body} onToggle={() => toggle("body")}>
        <p className="text-xs text-slate-600 dark:text-gray-300">
          {t("Documents print inside the dashed frame: below the header, above the footer and between the side margins.")}
        </p>
        <Grid>
          <NumberField label="Left margin" value={design.body.left} min={LIMITS.minSide} max={LIMITS.maxSide} disabled={disabled}
            onChange={(left) => set((d) => ({ ...d, body: { ...d.body, left } }))} />
          <NumberField label="Right margin" value={design.body.right} min={LIMITS.minSide} max={LIMITS.maxSide} disabled={disabled}
            onChange={(right) => set((d) => ({ ...d, body: { ...d.body, right } }))} />
          <NumberField label="Space below the header" value={design.body.gapTop} min={0} max={40} disabled={disabled}
            onChange={(gapTop) => set((d) => ({ ...d, body: { ...d.body, gapTop } }))} />
          <NumberField label="Space above the footer" value={design.body.gapBottom} min={0} max={40} disabled={disabled}
            onChange={(gapBottom) => set((d) => ({ ...d, body: { ...d.body, gapBottom } }))} />
        </Grid>
        <p className="text-xs text-slate-600 dark:text-gray-300">
          {t("Content area: {w} × {h} mm, starting {top} mm from the top.", {
            w: Math.round((PAGE_WIDTH - area.left - area.right) * 10) / 10,
            h: Math.round((PAGE_HEIGHT - area.top - area.bottom) * 10) / 10,
            top: area.top,
          })}
        </p>
        {problems.map((p) => <p key={p} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{t(p)}</p>)}
      </Section>

      <Section icon={PanelBottom} title="Footer" open={!!open.footer} onToggle={() => toggle("footer")}>
        <Grid>
          <NumberField label="Footer height" value={design.footer.height} min={0} max={LIMITS.maxFooter} disabled={disabled}
            onChange={(height) => set((d) => ({ ...d, footer: { ...d.footer, height } }))} />
        </Grid>
        {textFields(design.footer.text, (change) => set((d) => ({ ...d, footer: { ...d.footer, text: { ...d.footer.text, ...change } } })))}
        <PictureField label="Footer picture" assetId={design.footer.image.assetId} disabled={disabled}
          hint="Certification marks, a branch strip or a bank details banner. PNG, JPEG or WebP."
          onPick={pick((d, id) => { d.footer.image.assetId = id; })}
          onRemove={() => set((d) => ({ ...d, footer: { ...d.footer, image: { ...d.footer.image, assetId: null } } }))} />
        {design.footer.image.assetId && (
          <Choice label="Picture placement" value={design.footer.image.align} options={PICTURE_ALIGN} disabled={disabled}
            onChange={(align) => set((d) => ({ ...d, footer: { ...d.footer, image: { ...d.footer.image, align } } }))} />
        )}
        {bandAndRule(design.footer.band, design.footer.rule,
          (b) => set((d) => ({ ...d, footer: { ...d.footer, band: { ...d.footer.band, ...b } } })),
          (r) => set((d) => ({ ...d, footer: { ...d.footer, rule: { ...d.footer.rule, ...r } } })), "Line above the footer")}
      </Section>

      <Section icon={Stamp} title="Watermark" open={!!open.watermark} onToggle={() => toggle("watermark")}>
        <Grid>
          <Choice label="Watermark" value={design.body.watermark.kind} disabled={disabled}
            onChange={(kind) => set((d) => ({ ...d, body: { ...d.body, watermark: { ...d.body.watermark, kind } } }))}
            options={[{ value: "none", label: "None" }, { value: "logo", label: "Company logo" }, { value: "text", label: "Text" }, { value: "image", label: "Picture" }]} />
        </Grid>
        {design.body.watermark.kind === "text" && (
          <label className="block">
            <span className={LABEL}>{t("Watermark text")}</span>
            <input className={INPUT} value={design.body.watermark.text} maxLength={60} disabled={disabled}
              onChange={(e) => set((d) => ({ ...d, body: { ...d.body, watermark: { ...d.body.watermark, text: e.target.value } } }))} />
          </label>
        )}
        {design.body.watermark.kind === "image" && (
          <PictureField label="Watermark picture" assetId={design.body.watermark.assetId} disabled={disabled}
            onPick={pick((d, id) => { d.body.watermark.assetId = id; })}
            onRemove={() => set((d) => ({ ...d, body: { ...d.body, watermark: { ...d.body.watermark, assetId: null } } }))} />
        )}
        {design.body.watermark.kind !== "none" && (
          <Grid>
            <Slider label="Strength" value={design.body.watermark.opacity} min={1} max={60} disabled={disabled}
              onChange={(opacity) => set((d) => ({ ...d, body: { ...d.body, watermark: { ...d.body.watermark, opacity } } }))} />
            <Slider label="Size" value={design.body.watermark.size} min={10} max={100} disabled={disabled}
              onChange={(size) => set((d) => ({ ...d, body: { ...d.body, watermark: { ...d.body.watermark, size } } }))} />
            <Slider label="Angle" unit="°" value={design.body.watermark.angle} min={-90} max={90} disabled={disabled}
              onChange={(angle) => set((d) => ({ ...d, body: { ...d.body, watermark: { ...d.body.watermark, angle } } }))} />
          </Grid>
        )}
        <p className={HINT}>{t("Keep it light: the document's tables print over it.")}</p>
      </Section>

      <Section icon={FileText} title="Quotation layout" open={!!open.quotation} onToggle={() => toggle("quotation")}>
        <Grid>
          <Choice label="Layout" value={quote.layout} disabled={disabled} onChange={(layout) => setQuote({ layout })}
            options={[{ value: "standard", label: "Standard (boxes and tables)" }, { value: "letter", label: "Letter" }]} />
          {letter && (
            <Choice label="Font" value={quote.font} disabled={disabled} onChange={(font) => setQuote({ font })}
              options={[{ value: "serif", label: "Serif (like Times)" }, { value: "sans", label: "The app's font" }]} />
          )}
        </Grid>
        <p className={HINT}>
          {t(letter
            ? "Ref and date, the customer and Attn, the subject, your opening lines, one plain table, the total in words, terms and validity, then your closing and signature."
            : "Seller and customer boxes, the quote details, totals and the item table.")}
        </p>
        {letter && (
          <>
            <label className="block">
              <span className={LABEL}>{t("Opening lines")}</span>
              <textarea className={`${INPUT} min-h-[68px] text-xs`} value={quote.opening} maxLength={600} disabled={disabled}
                onChange={(e) => setQuote({ opening: e.target.value })} />
              <p className={HINT}>{t("The first line is the greeting. These fill in:")} {LETTER_PLACEHOLDERS.slice(0, 2).join(" ")}</p>
            </label>
            <label className="block">
              <span className={LABEL}>{t("Closing words")}</span>
              <input className={INPUT} value={quote.closing} maxLength={120} disabled={disabled} onChange={(e) => setQuote({ closing: e.target.value })} />
            </label>
            <PictureField label="Signature" assetId={quote.signature.assetId} disabled={disabled}
              hint="A scanned signature or stamp, best on a transparent background."
              onPick={pick((d, id) => { d.quotation.signature.assetId = id; })}
              onRemove={() => setQuote({ signature: { ...quote.signature, assetId: null } })} />
            {quote.signature.assetId && (
              <Grid>
                <NumberField label="Signature height" value={quote.signature.height} min={6} max={40} disabled={disabled}
                  onChange={(height) => setQuote({ signature: { ...quote.signature, height } })} />
              </Grid>
            )}
            <label className="block">
              <span className={LABEL}>{t("Under the signature")}</span>
              <textarea className={`${INPUT} min-h-[60px] text-xs`} value={quote.signer} maxLength={300} disabled={disabled}
                onChange={(e) => setQuote({ signer: e.target.value })} />
              <p className={HINT}>{t("One line per row, such as a job title and a mobile number. These fill in:")} {LETTER_PLACEHOLDERS.slice(2).join(" ")}</p>
            </label>
            <p className={HINT}>{t("Use Preview a document to see a sample quotation in this layout.")}</p>
          </>
        )}
        <p className={HINT}>{t("Proforma invoices, invoices and the other documents keep their own layout.")}</p>
      </Section>

      <p className="flex items-start gap-2 px-1 text-[11px] text-slate-500 dark:text-gray-400">
        <Type className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {t("Arabic and other languages print as typed. Header and footer text uses the app's font.")}
      </p>
    </div>
  );
}
