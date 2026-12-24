/**
 * Otomatik testler için: tarayıcıda telefon uygulaması gibi davranmayı sağlayan sahte cihaz.
 * Yalnızca VITE_PUSH_TEST=1 ile derlenen test paketinde okunur; mağaza ve web derlemelerinde her zaman null döner.
 */
export interface TestDevice {
  platform: "ios" | "android";
  check(): Promise<"granted" | "denied" | "prompt">;
  request(): Promise<"granted" | "denied" | "prompt">;
  token(): Promise<string>;
}

export function testDevice(): TestDevice | null {
  if (import.meta.env.VITE_PUSH_TEST !== "1") return null;
  return (window as unknown as { __pushTest?: TestDevice }).__pushTest ?? null;
}
