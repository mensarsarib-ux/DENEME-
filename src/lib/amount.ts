/** Ekrandaki metinden tutar üretir ("12,50" ya da "12.50"); geçersizse null */
export function parseAmount(text: string): number | null {
  // Arap-Hint (٠-٩), Farsça (۰-۹) ve Devanagari (०-९) rakamları Latin rakamlara, Arapça ondalık ayırıcı (٫) virgüle çevrilir
  text = text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/٫/g, ",")
    .replace(/٬/g, "");
  const value = Number(text.replace(",", "."));
  return text && Number.isFinite(value) ? value : null;
}
