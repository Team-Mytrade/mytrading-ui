import { useEffect, useState } from "react";
import axios from "axios";
import { t } from "../i18n/i18n";

/**
 * Search in plain words (smart check portal.product-search): products the typed words find in any order or spelling, under
 * those a screen finds by itself. The answer holds product numbers; a screen shows only the products it already has.
 */
/** "100 m" typed with the product: 100, METER, m. */
export interface TypedAmount { quantity: number; unit: string; word: string }
/** learned: those of the ids these words meant in an earlier request for a quotation. */
export interface CloseProducts { ids: string[]; leftOut: string[]; missing: string[]; learned: string[]; amounts: TypedAmount[] }
interface View { on: boolean; ids: number[]; leftOut: string[]; missing: string[]; learned?: number[]; amounts?: TypedAmount[] }

const NONE: CloseProducts = { ids: [], leftOut: [], missing: [], learned: [], amounts: [] };
/** Once the typing stops */
const WAIT = 300;
const LEAST_TYPED = 3;
/** With this many of its own a screen needs no others */
const ENOUGH = 5;
/** Close ones shown at most */
export const MOST_CLOSE = 8;
/** A company that has it switched off isn't asked on every letter */
const ASK_AGAIN = 5 * 60 * 1000;
let offFor = "";
let offAt = 0;
const company = () => `${localStorage.getItem("accessToken") ?? ""}|${localStorage.getItem("selectedTenantId") ?? ""}`;

/** For what is typed now; nothing while the check is off, the answer is on its way, or it can't be had. */
export const useCloseProducts = (typed: string, own: number, customerId?: number | string | null): CloseProducts => {
  const [found, setFound] = useState<CloseProducts & { typed: string }>({ ...NONE, typed: "" });
  const text = typed.trim();
  const customer = Number(customerId) > 0 ? Number(customerId) : undefined;
  const asked = `${customer ?? ""}|${text}`;
  const ask = text.length >= LEAST_TYPED && own < ENOUGH;
  useEffect(() => {
    if (!ask || (offFor === company() && Date.now() - offAt < ASK_AGAIN)) return undefined;
    let live = true;
    const timer = window.setTimeout(() => {
      axios.get<View>("/v1/api/sales/product-search", { params: { text, customerId: customer }, quiet: true } as object)
        .then(({ data }) => {
          if (!data?.on) {
            offFor = company();
            offAt = Date.now();
          } else if (live) {
            setFound({
              typed: asked, ids: (data.ids ?? []).map(String), leftOut: data.leftOut ?? [], missing: data.missing ?? [],
              learned: (data.learned ?? []).map(String), amounts: data.amounts ?? [],
            });
          }
        })
        .catch(() => undefined);
    }, WAIT);
    return () => { live = false; window.clearTimeout(timer); };
  }, [ask, text, customer, asked]);

  if (!ask || found.typed !== asked) return NONE;
  // Products with only a part of the words are for when the screen itself has none
  return own > 0 && (found.leftOut.length > 0 || found.missing.length > 0) ? NONE : found;
};

/** An amount typed, in a unit the product is sold in. */
export interface AmountOffer { quantity: number; unit: string }

/** The first amount typed that the product is sold in; null when there is none ("5 rolls" of something sold by the metre). */
export const amountFor = (
  product: { uom?: string | null; units?: { unitCode: string }[] | null } | null | undefined, amounts?: TypedAmount[] | null,
): AmountOffer | null => {
  const codes = [product?.uom, ...(product?.units ?? []).map((u) => u.unitCode)].filter((code): code is string => !!code);
  for (const amount of amounts ?? []) {
    const unit = codes.find((code) => [amount.unit, amount.word].some((word) => word?.toLowerCase() === code.toLowerCase()));
    if (unit) return { quantity: Number(amount.quantity), unit };
  }
  return null;
};

/** Each keeps its own direction: "100 m" stays 100 m in an Arabic sentence. */
const list = (words: string[]): string => words.map((word) => `\u2068${word}\u2069`).join(", ");

/** What of the words the products shown don't have; "" when they have them all. */
export const closeNote = ({ leftOut, missing }: { leftOut?: string[] | null; missing?: string[] | null }): string =>
  [
    missing?.length ? t("Nothing with: {words}. These are close.", { words: list(missing) }) : "",
    leftOut?.length ? t("Not used in the search: {words}", { words: list(leftOut) }) : "",
  ].filter(Boolean).join(" ");
